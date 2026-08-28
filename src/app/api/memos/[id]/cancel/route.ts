import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const CANCELLABLE = new Set([
  "DRAFT",
  "SUBMITTED",
  "PENDING_REVIEW",
  "PENDING_APPROVAL",
  "CHANGES_REQUESTED",
]);

export async function POST(_req: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const memo = await prisma.memo.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!memo) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (memo.authorId !== user.id) {
      return NextResponse.json(
        { error: "Only the author can cancel this memo." },
        { status: 403 }
      );
    }
    if (!CANCELLABLE.has(memo.status)) {
      return NextResponse.json(
        { error: `A memo with status ${memo.status} cannot be cancelled.` },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.memoWorkflowStep.updateMany({
        where: { memoId: memo.id, status: "ACTIVE" },
        data: { status: "SKIPPED", actionAt: new Date(), comment: "Memo cancelled" },
      });
      return tx.memo.update({
        where: { id: memo.id },
        data: { status: "CANCELLED", finalizedAt: new Date() },
      });
    });

    await writeAuditLog({
      organizationId: user.organizationId,
      eventType: AUDIT.MEMO_CANCELLED,
      actorUserId: user.id,
      targetEntity: "Memo",
      targetEntityId: memo.id,
      description: `cancelled memo ${memo.referenceNumber}`,
    });

    return NextResponse.json({ memo: result });
  } catch (err) {
    return apiError(err);
  }
}