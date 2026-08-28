import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { memoSubmitSchema } from "@/lib/validations";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";
import { createWorkflowSteps } from "@/lib/memo";
import { notifyAssignee } from "@/lib/delegation";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const body = await req.json();
    const parsed = memoSubmitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const memo = await prisma.memo.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!memo) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (memo.authorId !== user.id) {
      return NextResponse.json(
        { error: "Only the author can submit this memo." },
        { status: 403 }
      );
    }
    if (memo.status !== "DRAFT" && memo.status !== "CHANGES_REQUESTED") {
      return NextResponse.json(
        { error: `This memo cannot be submitted (current status: ${memo.status}).` },
        { status: 400 }
      );
    }

    const template = await prisma.workflowTemplate.findFirst({
      where: {
        id: parsed.data.workflowTemplateId,
        organizationId: user.organizationId,
        isActive: true,
      },
      include: { positions: { orderBy: { orderIndex: "asc" } } },
    });
    if (!template || template.positions.length === 0) {
      return NextResponse.json(
        { error: "The selected approval workflow is not available." },
        { status: 400 }
      );
    }

    if (parsed.data.departmentId) {
      const dept = await prisma.department.findFirst({
        where: { id: parsed.data.departmentId, organizationId: user.organizationId },
      });
      if (!dept) {
        return NextResponse.json(
          { error: "The selected department is not valid." },
          { status: 400 }
        );
      }
    }
    if (parsed.data.categoryId) {
      const cat = await prisma.memoCategory.findFirst({
        where: { id: parsed.data.categoryId, organizationId: user.organizationId },
      });
      if (!cat) {
        return NextResponse.json(
          { error: "The selected category is not valid." },
          { status: 400 }
        );
      }
    }

    const isResubmission = memo.status === "CHANGES_REQUESTED";

    const result = await prisma.$transaction(async (tx) => {
      // Reset any previous workflow steps (resubmission) and clear version data.
      if (isResubmission) {
        await tx.memoWorkflowStep.deleteMany({ where: { memoId: memo.id } });
      }

      const updated = await tx.memo.update({
        where: { id: memo.id },
        data: {
          subject: parsed.data.subject,
          body: parsed.data.body,
          departmentId: parsed.data.departmentId || null,
          categoryId: parsed.data.categoryId || null,
          priority: parsed.data.priority,
          status: "SUBMITTED",
          submittedAt: memo.submittedAt ?? new Date(),
          finalizedAt: null,
        },
      });

      const assignees = await createWorkflowSteps(
        tx,
        {
          id: updated.id,
          organizationId: updated.organizationId,
          departmentId: updated.departmentId,
          authorId: updated.authorId,
        },
        template.positions.map((p) => ({ orderIndex: p.orderIndex, positionLabel: p.positionLabel }))
      );

      const lastVersion = await tx.memoVersion.findFirst({
        where: { memoId: updated.id },
        orderBy: { version: "desc" },
      });
      await tx.memoVersion.create({
        data: {
          memoId: updated.id,
          version: (lastVersion?.version ?? 0) + 1,
          contentSnapshot: updated.body,
          editorId: user.id,
          note: isResubmission ? "Resubmission after changes requested" : "Initial submission",
        },
      });

      return { updated, assignees };
    });

    const firstAssigneeId = await prisma.memoWorkflowStep.findFirst({
      where: { memoId: memo.id, orderIndex: 0 },
    });

    await writeAuditLog({
      organizationId: user.organizationId,
      eventType: isResubmission ? AUDIT.RESUBMISSION : AUDIT.MEMO_SUBMITTED,
      actorUserId: user.id,
      targetEntity: "Memo",
      targetEntityId: memo.id,
      description: `${isResubmission ? "resubmitted" : "submitted"} memo ${memo.referenceNumber} — ${template.positions.length} approval steps`,
    });

    if (firstAssigneeId) {
      await notifyAssignee(
        firstAssigneeId.assignedUserId,
        `Action required: ${result.updated.subject} (${memo.referenceNumber}) is awaiting your review.`,
        memo.id
      );
    }

    return NextResponse.json({
      memo: {
        id: result.updated.id,
        referenceNumber: memo.referenceNumber,
        status: result.updated.status,
      },
      workflow: {
        name: template.name,
        positions: template.positions.map((p) => p.positionLabel),
        firstAssignee: result.assignees[0]?.assigneeName ?? null,
      },
    });
  } catch (err) {
    return apiError(err);
  }
}