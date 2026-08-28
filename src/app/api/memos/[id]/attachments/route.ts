import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";
import { MEMO_MAX_FILES } from "@/lib/memo";
import { prepareUpload, persistUpload, UploadError } from "@/lib/uploads";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const memo = await prisma.memo.findFirst({
      where: { id, organizationId: user.organizationId },
      include: { _count: { select: { attachments: true } } },
    });
    if (!memo) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (memo.authorId !== user.id) {
      return NextResponse.json({ error: "Only the author can edit this memo." }, { status: 403 });
    }
    if (memo.status !== "DRAFT" && memo.status !== "CHANGES_REQUESTED") {
      return NextResponse.json(
        { error: "Attachments can only be added to drafts." },
        { status: 400 }
      );
    }

    const form = await req.formData();
    const files = form.getAll("files").filter((f): f is File => f instanceof File);
    if (files.length === 0) {
      return NextResponse.json({ error: "No files were provided." }, { status: 400 });
    }

    const remaining = MEMO_MAX_FILES - memo._count.attachments;
    if (files.length > remaining) {
      return NextResponse.json(
        { error: `A memo can have at most ${MEMO_MAX_FILES} attachments (${remaining} remaining).` },
        { status: 400 }
      );
    }

    const created = [];
    for (const file of files) {
      const prepared = await prepareUpload(file, memo._count.attachments + created.length);
      let fileUrl: string;
      try {
        fileUrl = await persistUpload(user.organizationId, prepared);
      } catch {
        return NextResponse.json(
          {
            error:
              "Attachment storage is unavailable on this host. Deploy with an object store (S3/R2) to enable file uploads.",
          },
          { status: 500 }
        );
      }
      const row = await prisma.attachment.create({
        data: {
          memoId: memo.id,
          fileName: prepared.filename,
          fileUrl,
          fileSize: prepared.size,
          mimeType: prepared.mimeType,
          uploadedById: user.id,
        },
        select: {
          id: true,
          fileName: true,
          fileUrl: true,
          fileSize: true,
          mimeType: true,
          uploadedAt: true,
        },
      });
      created.push(row);
    }

    await writeAuditLog({
      organizationId: user.organizationId,
      eventType: AUDIT.ATTACHMENT_UPLOADED,
      actorUserId: user.id,
      targetEntity: "Memo",
      targetEntityId: memo.id,
      description: `uploaded ${created.length} attachment(s) to ${memo.referenceNumber}`,
    });

    return NextResponse.json({ attachments: created }, { status: 201 });
  } catch (err) {
    if (err instanceof UploadError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return apiError(err);
  }
}