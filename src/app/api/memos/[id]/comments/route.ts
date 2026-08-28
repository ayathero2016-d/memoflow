import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";
import { notify } from "@/lib/memo";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const commentSchema = z.object({
  text: z.string().trim().min(1, "Comment is required").max(2000, "Comment is too long"),
});

export async function POST(req: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const body = await req.json();
    const parsed = commentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const memo = await prisma.memo.findFirst({
      where: { id, organizationId: user.organizationId },
      include: {
        workflowSteps: {
          where: {},
          select: { assignedUserId: true },
        },
      },
    });
    if (!memo) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    // Only the author and workflow participants may comment.
    const participantIds = new Set([
      memo.authorId,
      ...memo.workflowSteps.map((s) => s.assignedUserId),
    ]);
    if (!participantIds.has(user.id)) {
      return NextResponse.json(
        { error: "Only the author and reviewers can comment on this memo." },
        { status: 403 }
      );
    }

    const comment = await prisma.comment.create({
      data: {
        memoId: memo.id,
        authorId: user.id,
        text: parsed.data.text,
        type: "GENERAL",
      },
      select: {
        id: true,
        text: true,
        type: true,
        createdAt: true,
        author: { select: { id: true, name: true } },
      },
    });

    await writeAuditLog({
      organizationId: user.organizationId,
      eventType: AUDIT.COMMENT_ADDED,
      actorUserId: user.id,
      targetEntity: "Memo",
      targetEntityId: memo.id,
      description: `commented on ${memo.referenceNumber}`,
    });

    for (const uid of participantIds) {
      if (uid !== user.id) {
        await notify(uid, {
          type: "COMMENT_ADDED",
          message: `${user.name} commented on ${memo.referenceNumber} (“${memo.subject}”).`,
          relatedMemoId: memo.id,
        });
      }
    }

    return NextResponse.json(
      { comment: { ...comment, createdAt: comment.createdAt.toISOString() } },
      { status: 201 }
    );
  } catch (err) {
    return apiError(err);
  }
}