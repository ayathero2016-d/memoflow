import Link from "next/link";
import { format } from "date-fns";
import {
  Users,
  Building2,
  FileText,
  UserCheck,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AUDIT_LABELS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const admin = await requireOrgAdmin();

  const [
    userCount,
    activeUserCount,
    deptCount,
    activeDeptCount,
    memoCount,
    activeAdminCount,
    pendingMemos,
    recentAudit,
    deptList,
  ] = await Promise.all([
    prisma.user.count({ where: { organizationId: admin.organizationId } }),
    prisma.user.count({
      where: { organizationId: admin.organizationId, isActive: true },
    }),
    prisma.department.count({ where: { organizationId: admin.organizationId } }),
    prisma.department.count({
      where: { organizationId: admin.organizationId, isActive: true },
    }),
    prisma.memo.count({ where: { organizationId: admin.organizationId } }),
    prisma.user.count({
      where: {
        organizationId: admin.organizationId,
        role: "ORG_ADMIN",
        isActive: true,
      },
    }),
    prisma.memo.count({
      where: {
        organizationId: admin.organizationId,
        status: { in: ["SUBMITTED", "PENDING_REVIEW", "PENDING_APPROVAL"] },
      },
    }),
    prisma.auditLog.findMany({
      where: { organizationId: admin.organizationId },
      include: { actor: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
    prisma.department.findMany({
      where: { organizationId: admin.organizationId },
      select: { id: true, name: true, isActive: true, _count: { select: { users: true } } },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    }),
  ]);

  const org = await prisma.organization.findUnique({
    where: { id: admin.organizationId },
    select: { name: true, slug: true },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            Organization <span className="font-medium text-foreground">{org?.name}</span> (
            {org?.slug})
          </p>
          <p className="text-sm text-muted-foreground">
            {activeAdminCount} active admin{activeAdminCount === 1 ? "" : "s"} ·{" "}
            {activeUserCount} active users
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/departments">
              <Building2 /> Departments
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/users">
              <Users /> Users
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={<Users />} label="Total users" value={userCount} />
        <StatCard icon={<UserCheck />} label="Active users" value={activeUserCount} />
        <StatCard icon={<Building2 />} label="Departments" value={`${activeDeptCount}/${deptCount} active`} />
        <StatCard icon={<FileText />} label="Total memos" value={memoCount} />
      </div>

      {pendingMemos > 0 && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {pendingMemos} memo{pendingMemos === 1 ? "" : "s"} currently in flight.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Departments</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {deptList.length === 0 && (
              <p className="text-sm text-muted-foreground">No departments yet.</p>
            )}
            {deptList.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{d.name}</span>
                  {!d.isActive && <Badge variant="outline">Inactive</Badge>}
                </div>
                <span className="text-xs text-muted-foreground">
                  {d._count.users} member{d._count.users === 1 ? "" : "s"}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent audit activity</CardTitle>
          </CardHeader>
          <CardContent>
            {recentAudit.length === 0 ? (
              <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
            ) : (
              <ol className="space-y-3">
                {recentAudit.map((entry) => (
                  <li key={entry.id} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm">
                        <span className="font-medium">{entry.actor?.name ?? "System"}</span>{" "}
                        <span className="text-muted-foreground">{entry.description}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {format(entry.createdAt, "MMM d, HH:mm")}
                      </p>
                    </div>
                    <Badge variant="secondary" className="shrink-0">
                      {AUDIT_LABELS[entry.eventType] ?? entry.eventType}
                    </Badge>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/settings">
            <ShieldCheck /> Organization settings <ArrowRight />
          </Link>
        </Button>
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
          {icon}
        </div>
        <div>
          <p className="text-xl font-semibold leading-none">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}