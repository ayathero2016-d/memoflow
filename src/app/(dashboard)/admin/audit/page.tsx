import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { AUDIT_LABELS } from "@/lib/constants";
import { AuditManager } from "@/components/admin/audit-manager";

export const dynamic = "force-dynamic";

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireOrgAdmin();
  const params = await searchParams;
  const eventType = String(params.eventType ?? "");
  const actorId = String(params.actorId ?? "");
  const search = String(params.search ?? "").trim();
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = 20;

  const searchFilter: Prisma.AuditLogWhereInput = search
    ? {
        OR: [
          { description: { contains: search } },
          { targetEntity: { contains: search } },
          { actor: { is: { name: { contains: search } } } },
        ],
      }
    : {};

  const where: Prisma.AuditLogWhereInput = {
    organizationId: admin.organizationId,
    ...searchFilter,
    ...(eventType ? { eventType } : {}),
    ...(actorId ? { actorUserId: actorId } : {}),
  };

  const [total, entries, users] = await prisma.$transaction([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { actor: { select: { id: true, name: true } } },
    }),
    prisma.user.findMany({
      where: { organizationId: admin.organizationId, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Audit log</h2>
        <p className="text-sm text-muted-foreground">
          Tamper-evident, organization-scoped trail of every material action.
        </p>
      </div>
      <AuditManager
        initial={{
          entries: entries.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
          total,
          page,
          pageSize,
        }}
        users={users}
        eventTypes={Object.entries(AUDIT_LABELS).map(([value, label]) => ({ value, label }))}
      />
    </div>
  );
}