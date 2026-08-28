import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { Prisma, MemoStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { memoDraftSchema } from "@/lib/validations";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";
import { nextReferenceNumber } from "@/lib/memo";
import { memoSearch } from "@/lib/memo-search";

export const runtime = "nodejs";

/**
 * Search + filter a user's memos. Visibility is restricted to memos the caller
 * either wrote or participates in (author or workflow assignee).
 */
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const now = new Date();
    const url = new URL(req.url);
    const view = url.searchParams.get("view") ?? "all";
    const search = url.searchParams.get("search")?.trim() || undefined;
    const status = url.searchParams.get("status") || undefined;
    const departmentId = url.searchParams.get("departmentId") || undefined;
    const categoryId = url.searchParams.get("categoryId") || undefined;
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(url.searchParams.get("pageSize")) || 12));
    const sort = url.searchParams.get("sort") || "created";

    const searchFilter = memoSearch(search ?? "");
    const relFilter = {
      ...(departmentId ? { departmentId } : {}),
      ...(categoryId ? { categoryId } : {}),
    };

    let statusFilter: Prisma.EnumMemoStatusFilter | undefined;
    if (status) statusFilter = { equals: status as MemoStatus };

    const baseScope: Prisma.MemoWhereInput = {
      ...searchFilter,
      ...relFilter,
      ...(statusFilter ? { status: statusFilter } : {}),
    };

    let scope: Prisma.MemoWhereInput;
    switch (view) {
      case "inbox": {
        statusFilter = statusFilter ?? { in: ["SUBMITTED", "PENDING_REVIEW", "PENDING_APPROVAL"] };
        scope = {
          ...baseScope,
          status: statusFilter,
          workflowSteps: {
            some: {
              status: "ACTIVE",
              OR: [
                { assignedUserId: user.id },
                {
                  assignee: {
                    delegationsMade: {
                      some: {
                        delegateUserId: user.id,
                        status: "ACTIVE",
                        startDate: { lte: now },
                        endDate: { gte: now },
                      },
                    },
                  },
                },
              ],
            },
          },
        };
        break;
      }
      case "mine":
        scope = { ...baseScope, authorId: user.id };
        break;
      case "completed": {
        statusFilter = statusFilter ?? { in: ["APPROVED", "REJECTED", "CANCELLED"] };
        scope = {
          ...baseScope,
          status: statusFilter,
          OR: [
            { authorId: user.id },
            { workflowSteps: { some: { assignedUserId: user.id } } },
          ],
        };
        break;
      }
      default:
        scope = {
          ...baseScope,
          OR: [{ authorId: user.id }, { workflowSteps: { some: { assignedUserId: user.id } } }],
        };
        break;
    }

    const orderBy: Prisma.MemoOrderByWithRelationInput =
      sort === "submitted"
        ? { submittedAt: "desc" }
        : sort === "finalized"
          ? { finalizedAt: "desc" }
          : sort === "updated"
            ? { updatedAt: "desc" }
            : { createdAt: "desc" };

    const [total, memos] = await prisma.$transaction([
      prisma.memo.count({ where: { organizationId: user.organizationId, ...scope } }),
      prisma.memo.findMany({
        where: { organizationId: user.organizationId, ...scope },
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          referenceNumber: true,
          subject: true,
          priority: true,
          status: true,
          createdAt: true,
          submittedAt: true,
          finalizedAt: true,
          author: { select: { id: true, name: true } },
          department: { select: { name: true } },
          category: { select: { name: true } },
          workflowSteps: {
            select: {
              status: true,
              positionLabel: true,
              assignee: { select: { id: true, name: true } },
            },
            orderBy: { orderIndex: "asc" },
          },
        },
      }),
    ]);

    return NextResponse.json({
      memos: memos.map((m) => ({
        ...m,
        createdAt: m.createdAt.toISOString(),
        submittedAt: m.submittedAt?.toISOString() ?? null,
        finalizedAt: m.finalizedAt?.toISOString() ?? null,
      })),
      total,
      page,
      pageSize,
    });
  } catch (err) {
    return apiError(err);
  }
}

/**
 * Create a memo draft, or update an existing draft.
 * An existing memo may only be edited by its author while it is still a DRAFT
 * (or CHANGES_REQUESTED for resubmission — handled by the submit route).
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const parsed = memoDraftSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const { id, subject, body: memoBody, departmentId, categoryId, priority } = parsed.data;

    // IDs supplied by the browser are untrusted. Verify related records belong
    // to this organization before storing them on either a draft or submission.
    const [department, category] = await Promise.all([
      departmentId
        ? prisma.department.findFirst({
            where: { id: departmentId, organizationId: user.organizationId },
            select: { id: true },
          })
        : null,
      categoryId
        ? prisma.memoCategory.findFirst({
            where: { id: categoryId, organizationId: user.organizationId },
            select: { id: true },
          })
        : null,
    ]);
    if (departmentId && !department) {
      return NextResponse.json({ error: "The selected department is not valid." }, { status: 400 });
    }
    if (categoryId && !category) {
      return NextResponse.json({ error: "The selected category is not valid." }, { status: 400 });
    }

    if (id) {
      const existing = await prisma.memo.findFirst({
        where: { id, organizationId: user.organizationId },
      });
      if (!existing) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      if (existing.authorId !== user.id) {
        return NextResponse.json(
          { error: "Only the author can edit this memo." },
          { status: 403 }
        );
      }
      if (existing.status !== "DRAFT" && existing.status !== "CHANGES_REQUESTED") {
        return NextResponse.json(
          { error: "Only drafts can be edited." },
          { status: 400 }
        );
      }

      const updated = await prisma.memo.update({
        where: { id: existing.id },
        data: {
          subject,
          body: memoBody,
          departmentId: departmentId || null,
          categoryId: categoryId || null,
          priority,
        },
        select: { id: true, referenceNumber: true, status: true },
      });

      await writeAuditLog({
        organizationId: user.organizationId,
        eventType: AUDIT.MEMO_UPDATED,
        actorUserId: user.id,
        targetEntity: "Memo",
        targetEntityId: updated.id,
        description: `updated draft ${updated.referenceNumber}`,
      });

      return NextResponse.json({ memo: updated });
    }

    let memo = await prisma.memo.create({
      data: {
        organizationId: user.organizationId,
        // A temporary reference must be unique too, otherwise two concurrent
        // draft requests for the same organization can hit the unique index.
        referenceNumber: `TEMP-${randomUUID()}`,
        subject,
        body: memoBody,
        authorId: user.id,
        departmentId: departmentId || null,
        categoryId: categoryId || null,
        priority,
        status: "DRAFT",
      },
      select: { id: true, referenceNumber: true, status: true },
    });

    // Allocate the real reference number with a race-safe retry.
    for (let attempt = 0; ; attempt++) {
      const referenceNumber = await nextReferenceNumber(user.organizationId);
      try {
        memo = await prisma.memo.update({
          where: { id: memo.id },
          data: { referenceNumber },
          select: { id: true, referenceNumber: true, status: true },
        });
        break;
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002" &&
          attempt < 3
        ) {
          continue;
        }
        throw err;
      }
    }

    await writeAuditLog({
      organizationId: user.organizationId,
      eventType: AUDIT.MEMO_CREATED,
      actorUserId: user.id,
      targetEntity: "Memo",
      targetEntityId: memo.id,
      description: `created draft ${memo.referenceNumber}`,
    });

    return NextResponse.json({ memo }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
