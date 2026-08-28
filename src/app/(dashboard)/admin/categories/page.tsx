import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { CategoriesManager } from "@/components/admin/categories-manager";

export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage() {
  const admin = await requireOrgAdmin();
  const categories = await prisma.memoCategory.findMany({
    where: { organizationId: admin.organizationId },
    include: { _count: { select: { memos: true } } },
    orderBy: { name: "asc" },
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Memo categories</h2>
        <p className="text-sm text-muted-foreground">
          Organize memos by type so reviewers and authors can filter easily.
        </p>
      </div>
      <CategoriesManager categories={categories} />
    </div>
  );
}