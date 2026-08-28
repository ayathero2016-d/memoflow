import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";
import { notify } from "@/lib/memo";
import { isActiveDelegate, notifyAssignee } from "@/lib/delegation";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const actionSchema = z.object({
  action: z.enum(["approve", "reject", "request_changes"]),
  comment: z.string().trim().max(2000, "Comment is too long").optional(),
});

export async function POST(req: Request, { params }: Params) {
  try {
    const actor = await requireUser();
    const { id } = await params;

    const body = await req.json();
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }
    const { action, comment } = parsed.data;

    const memo = await prisma.memo.findFirst({
      where: { id, organizationId: actor.organizationId },
      include: { workflowSteps: { orderBy: { orderIndex: "asc" } } },
    });
    if (!memo) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    // The actor must be the current assignee of an ACTIVE step — or their
    // active delegate (delegation covers an assignee's approval authority).
    const activeStep = memo.workflowSteps.find((s) => s.status === "ACTIVE");
    if (!activeStep) {
      return NextResponse.json(
        { error: "Memo is not awaiting a reviewer action right now." },
        { status: 400 }
      );
    }
    const isAssignee = activeStep.assignedUserId === actor.id;
    const isDelegate = !isAssignee && (await isActiveDelegate(activeStep.assignedUserId, actor.id));
    if (!isAssignee && !isDelegate) {
      return NextResponse.json(
        { error: "You are not the current reviewer of this memo." },
        { status: 403 }
      );
    }

    if (action !== "approve" && !comment) {
      return NextResponse.json(
        { error: "Please provide a comment explaining your decision." },
        { status: 400 }
      );
    }

    const isLastStep = activeStep.orderIndex === memo.workflowSteps.length - 1;

    const result = await prisma.$transaction(async (tx) => {
      if (action === "approve") {
        await tx.memoWorkflowStep.update({
          where: { id: activeStep.id },
          data: {
            status: "APPROVED",
            actionAt: new Date(),
            comment: comment || null,
          },
        });

        if (isLastStep) {
          const updated = await tx.memo.update({
            where: { id: memo.id },
            data: { status: "APPROVED", finalizedAt: new Date() },
          });
          return { updated, nextAssigneeId: null, completed: true };
        }

        const next = memo.workflowSteps.find(
          (s) => s.orderIndex > activeStep.orderIndex && s.status === "PENDING"
        );
        if (next) {
          await tx.memoWorkflowStep.update({
            where: { id: next.id },
            data: { status: "ACTIVE", actionAt: new Date(), comment: "Awaiting action" },
          });
          const newStatus =
            next.orderIndex === memo.workflowSteps.length - 1
              ? "PENDING_APPROVAL"
              : "PENDING_REVIEW";
          const updated = await tx.memo.update({
            where: { id: memo.id },
            data: { status: newStatus },
          });
          return { updated, nextAssigneeId: next.assignedUserId, completed: false };
        }

        const updated = await tx.memo.update({
          where: { id: memo.id },
          data: { status: "APPROVED", finalizedAt: new Date() },
        });
        return { updated, nextAssigneeId: null, completed: true };
      }

      if (action === "reject") {
        await tx.memoWorkflowStep.update({
          where: { id: activeStep.id },
          data: {
            status: "REJECTED",
            actionAt: new Date(),
            comment: comment,
          },
        });
        const updated = await tx.memo.update({
          where: { id: memo.id },
          data: { status: "REJECTED", finalizedAt: new Date() },
        });
        return { updated, nextAssigneeId: null, completed: true };
      }

      // request_changes
      await tx.memoWorkflowStep.update({
        where: { id: activeStep.id },
        data: {
          status: "CHANGES_REQUESTED",
          actionAt: new Date(),
          comment: comment,
        },
      });
      const updated = await tx.memo.update({
        where: { id: memo.id },
        data: { status: "CHANGES_REQUESTED" },
      });
      return { updated, nextAssigneeId: null, completed: true };
    });

    // Post-transaction effects: audit + notifications.
    const target = `memo ${memo.referenceNumber}`;
    if (action === "approve") {
      await writeAuditLog({
        organizationId: actor.organizationId,
        eventType: AUDIT.APPROVAL,
        actorUserId: actor.id,
        targetEntity: "Memo",
        targetEntityId: memo.id,
        description: `approved step '${activeStep.positionLabel}' on ${target}`,
      });
      if (result.completed) {
        await writeAuditLog({
          organizationId: actor.organizationId,
          eventType: AUDIT.WORKFLOW_COMPLETED,
          actorUserId: actor.id,
          targetEntity: "Memo",
          targetEntityId: memo.id,
          description: `approved ${target} — workflow complete`,
        });
        await notify(memo.authorId, {
          type: "WORKFLOW_COMPLETED",
          message: `Your memo ${memo.referenceNumber} (“${memo.subject}”) has been fully approved.`,
          relatedMemoId: memo.id,
        });
        // Also mark the memo's last step's comment explicitly.
        if (comment) {
          await prisma.comment.create({
            data: {
              memoId: memo.id,
              authorId: actor.id,
              text: comment,
              type: "APPROVAL",
            },
          });
        }
      } else if (result.nextAssigneeId) {
        await notifyAssignee(
          result.nextAssigneeId,
          `${memo.subject} (${memo.referenceNumber}) awaits your review.`,
          memo.id
        );
        if (comment) {
          await prisma.comment.create({
            data: {
              memoId: memo.id,
              authorId: actor.id,
              text: comment,
              type: "APPROVAL",
            },
          });
        }
      }
    } else if (action === "reject") {
      await writeAuditLog({
        organizationId: actor.organizationId,
        eventType: AUDIT.REJECTION,
        actorUserId: actor.id,
        targetEntity: "Memo",
        targetEntityId: memo.id,
        description: `rejected ${target}`,
      });
      await notify(memo.authorId, {
        type: "REJECTED",
        message: `Your memo ${memo.referenceNumber} (“${memo.subject}”) was rejected.`,
        relatedMemoId: memo.id,
      });
      await prisma.comment.create({
        data: {
          memoId: memo.id,
          authorId: actor.id,
          text: comment ?? "",
          type: "REJECTION",
        },
      });
    } else {
      await writeAuditLog({
        organizationId: actor.organizationId,
        eventType: AUDIT.CHANGE_REQUEST,
        actorUserId: actor.id,
        targetEntity: "Memo",
        targetEntityId: memo.id,
        description: `requested changes on ${target}`,
      });
      await notify(memo.authorId, {
        type: "CHANGES_REQUESTED",
        message: `Changes were requested on ${memo.referenceNumber} (“${memo.subject}”).`,
        relatedMemoId: memo.id,
      });
      await prisma.comment.create({
        data: {
          memoId: memo.id,
          authorId: actor.id,
          text: comment ?? "",
          type: "CHANGE_REQUEST",
        },
      });
    }

    return NextResponse.json({ memo: result.updated });
  } catch (err) {
    return apiError(err);
  }
}