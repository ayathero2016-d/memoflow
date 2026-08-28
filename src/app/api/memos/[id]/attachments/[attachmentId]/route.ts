import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";
import { removeStoredFile } from "@/lib/uploads";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string; attachmentId: string }> };

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { id, attachmentId } = await params;

    const memo = await prisma.memo.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!memo) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (memo.authorId !== user.id) {
      return NextResponse.json({ error: "Only the author can edit this memo." }, { status: 403 });
    }

    const attachment = await prisma.attachment.findFirst({
      where: { id: attachmentId, memoId: memo.id },
    });
    if (!attachment) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (memo.status === "DRAFT" || memo.status === "CHANGES_REQUESTED") {
      await removeStoredFile(attachment.fileUrl);
    }

    await prisma.attachment.delete({ where: { id: attachment.id } });

    await writeAuditLog({
      organizationId: user.organizationId,
      eventType: AUDIT.ATTACHMENT_DELETED,
      actorUserId: user.id,
      targetEntity: "Memo",
      targetEntityId: memo.id,
      description: `deleted attachment “${attachment.fileName}” from ${memo.referenceNumber}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}