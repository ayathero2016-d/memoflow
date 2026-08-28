import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/access";
import { memoSearch } from "@/lib/memo-search";
import { MemoList } from "@/components/memos/memo-list";

export const dynamic = "force-dynamic";

export default async function MemosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getSessionUser();
  if (!user) return null;

  const now = new Date();
  const params = await searchParams;
  const view = String(params.view ?? "inbox");
  const search = String(params.search ?? "").trim();
  const status = String(params.status ?? "");
  const departmentId = String(params.departmentId ?? "");
  const categoryId = String(params.categoryId ?? "");
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = 12;

  const searchFilter: Prisma.MemoWhereInput = memoSearch(search);
  const relFilter = {
    ...(departmentId ? { departmentId } : {}),
    ...(categoryId ? { categoryId } : {}),
  };

  const statusFilter = status
    ? { status: { equals: status as never } }
    : view === "completed"
      ? { status: { in: ["APPROVED", "REJECTED", "CANCELLED"] as never } }
      : view === "inbox"
        ? { status: { in: ["SUBMITTED", "PENDING_REVIEW", "PENDING_APPROVAL"] as never } }
        : {};

  const baseScope: Prisma.MemoWhereInput = {
    ...searchFilter,
    ...relFilter,
    ...statusFilter,
  };

  const where: Prisma.MemoWhereInput =
    view === "mine"
      ? { ...baseScope, authorId: user.id }
      : view === "inbox"
        ? {
            ...baseScope,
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
          }
        : view === "completed"
          ? {
              ...baseScope,
              OR: [
                { authorId: user.id },
                { workflowSteps: { some: { assignedUserId: user.id } } },
              ],
            }
          : {
              ...baseScope,
              OR: [
                { authorId: user.id },
                { workflowSteps: { some: { assignedUserId: user.id } } },
              ],
            };

  const [total, memos, departments, categories] = await prisma.$transaction([
    prisma.memo.count({ where: where }),
    prisma.memo.findMany({
      where: where,
      orderBy: { createdAt: "desc" },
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
    prisma.department.findMany({
      where: { organizationId: user.organizationId, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.memoCategory.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Memos</h1>
        <p className="text-sm text-muted-foreground">
          Browse, search and review memos in your workspace.
        </p>
      </div>
      <MemoList
        initial={{
          memos: memos.map((m) => ({
            ...m,
            createdAt: m.createdAt.toISOString(),
            submittedAt: m.submittedAt?.toISOString() ?? null,
            finalizedAt: m.finalizedAt?.toISOString() ?? null,
          })),
          total,
          page,
          pageSize,
        }}
        entities={{ departments, categories }}
        currentUserId={user.id}
      />
    </div>
  );
}