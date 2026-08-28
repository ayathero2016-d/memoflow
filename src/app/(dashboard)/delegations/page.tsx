import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { DelegationsManager } from "@/components/delegations/delegations-manager";

export const dynamic = "force-dynamic";

export default async function DelegationsPage() {
  const user = await requireUser();
  const now = new Date();

  const [made, received, candidates] = await prisma.$transaction([
    prisma.delegation.findMany({
      where: { delegatingUserId: user.id },
      include: { delegate: { select: { id: true, name: true, designation: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.delegation.findMany({
      where: {
        delegateUserId: user.id,
        status: "ACTIVE",
        endDate: { gte: now },
      },
      include: { delegator: { select: { id: true, name: true, designation: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.user.findMany({
      where: { organizationId: user.organizationId, isActive: true, id: { not: user.id } },
      select: { id: true, name: true, designation: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Authority delegation</h1>
        <p className="text-sm text-muted-foreground">
          Temporarily hand your approval authority to a colleague while you&apos;re away.
        </p>
      </div>
      <DelegationsManager
        made={made.map((d) => ({
          ...d,
          startDate: d.startDate.toISOString(),
          endDate: d.endDate.toISOString(),
          createdAt: d.createdAt.toISOString(),
        }))}
        received={received.map((d) => ({
          ...d,
          startDate: d.startDate.toISOString(),
          endDate: d.endDate.toISOString(),
          createdAt: d.createdAt.toISOString(),
        }))}
        candidates={candidates}
        now={now.toISOString()}
      />
    </div>
  );
}