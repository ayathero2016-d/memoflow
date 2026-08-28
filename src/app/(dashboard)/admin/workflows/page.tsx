import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { WorkflowTemplatesManager } from "@/components/admin/workflow-templates-manager";

export const dynamic = "force-dynamic";

export default async function AdminWorkflowsPage() {
  const admin = await requireOrgAdmin();
  const templates = await prisma.workflowTemplate.findMany({
    where: { organizationId: admin.organizationId },
    include: { positions: { orderBy: { orderIndex: "asc" } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Approval workflows</h2>
        <p className="text-sm text-muted-foreground">
          Define the ordered chain of positions a memo must pass through.
        </p>
      </div>
      <WorkflowTemplatesManager templates={templates} />
    </div>
  );
}