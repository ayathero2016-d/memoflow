import Link from "next/link";
import { format } from "date-fns";
import {
  Inbox,
  Send,
  CheckCircle2,
  Clock,
  FileText,
  TrendingUp,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/access";
import { redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { STATUS_META, PRIORITY_META } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const now = new Date();

  const [
    orgMemos,
    myMemos,
    awaitingActionCount,
    completedCount,
    awaitingAction,
    recentActivity,
    userCount,
    activeUserCount,
    deptCount,
  ] = await Promise.all([
      prisma.memo.count({ where: { organizationId: user.organizationId } }),
      prisma.memo.count({ where: { authorId: user.id } }),
      prisma.memo.count({
        where: {
          organizationId: user.organizationId,
          workflowSteps: {
            some: { assignedUserId: user.id, status: "ACTIVE" },
          },
        },
      }),
      prisma.memo.count({
        where: {
          organizationId: user.organizationId,
          status: { in: ["APPROVED", "REJECTED", "CANCELLED"] },
        },
      }),
      prisma.memoWorkflowStep.findMany({
        where: { assignedUserId: user.id, status: "ACTIVE" },
        include: {
          memo: {
            select: {
              id: true,
              referenceNumber: true,
              subject: true,
              status: true,
              priority: true,
              submittedAt: true,
              author: { select: { name: true } },
            },
          },
        },
        orderBy: { memo: { submittedAt: "desc" } },
        take: 5,
      }),
      prisma.auditLog.findMany({
        where: { organizationId: user.organizationId },
        include: {
          actor: { select: { id: true, name: true } },
          organization: { select: { id: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.user.count({ where: { organizationId: user.organizationId } }),
      prisma.user.count({
        where: { organizationId: user.organizationId, isActive: true },
      }),
      prisma.department.count({ where: { organizationId: user.organizationId } }),
    ]);

  const orgStatusCounts = await prisma.memo.groupBy({
    by: ["status"],
    where: { organizationId: user.organizationId },
    _count: { _all: true },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Welcome back, {user.name?.split(" ")[0]}
          </h1>
          <p className="text-sm text-muted-foreground">
            Here&apos;s what&apos;s happening across your organization today.
          </p>
        </div>
        <Button asChild>
          <Link href="/memos/new">
            <FileText /> New Memo
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          icon={<Inbox className="size-4" />}
          label="Awaiting my action"
          value={awaitingActionCount}
        />
        <StatCard
          icon={<Send className="size-4" />}
          label="Submitted by me"
          value={myMemos}
        />
        <StatCard
          icon={<CheckCircle2 className="size-4" />}
          label="Completed"
          value={completedCount}
        />
        <StatCard
          icon={<TrendingUp className="size-4" />}
          label="Org total memos"
          value={orgMemos}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {awaitingAction.length > 0 && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Needs your action</CardTitle>
                  <div className="flex items-center gap-2">
                    <Badge variant="warning">
                      <Clock /> {awaitingAction.length} pending
                    </Badge>
                    <Link
                      href="/memos"
                      className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {awaitingAction.map((step) => {
                  const m = step.memo;
                  const days = m.submittedAt
                    ? Math.max(0, Math.floor((now.getTime() - m.submittedAt.getTime()) / 86400000))
                    : 0;
                  return (
                    <Link
                      key={step.id}
                      href={`/memos/${m.id}`}
                      className="flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors hover:bg-accent/50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{m.subject}</p>
                        <p className="text-xs text-muted-foreground">
                          {m.referenceNumber} · {m.author.name} ·{" "}
                          {PRIORITY_META[m.priority].label}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge variant={PRIORITY_META[m.priority].variant}>
                          {PRIORITY_META[m.priority].label}
                        </Badge>
                        <Badge variant="info">
                          {days}d pending
                        </Badge>
                      </div>
                    </Link>
                  );
                })}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent activity</CardTitle>
            </CardHeader>
            <CardContent>
              {recentActivity.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No activity recorded yet.
                </p>
              ) : (
                <ol className="relative space-y-4 border-l pl-4">
                  {recentActivity.map((entry) => (
                    <li key={entry.id} className="relative">
                      <span className="absolute -left-[21px] top-1 flex size-2 rounded-full bg-primary" />
                      <p className="text-sm leading-snug">
                        <span className="font-medium">{entry.actor?.name ?? "System"}</span>{" "}
                        <span className="text-muted-foreground">{entry.description}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {format(entry.createdAt, "MMM d, HH:mm")}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Organization</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Row label="Total users" value={userCount} />
              <Row label="Active users" value={activeUserCount} />
              <Row label="Departments" value={deptCount} />
              <Row label="Total memos" value={orgMemos} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Memos by status</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {orgStatusCounts.length === 0 ? (
                <p className="text-sm text-muted-foreground">No memos yet.</p>
              ) : (
                orgStatusCounts.map((row) => (
                  <div
                    key={row.status}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="flex items-center gap-2">
                      <Badge variant={STATUS_META[row.status].variant}>
                        {STATUS_META[row.status].label}
                      </Badge>
                    </span>
                    <span className="font-medium">{row._count._all}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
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
  value: number;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
          {icon}
        </div>
        <div>
          <p className="text-2xl font-semibold leading-none">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}