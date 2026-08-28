import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { DepartmentsManager } from "@/components/admin/departments-manager";

export const dynamic = "force-dynamic";

export default async function AdminDepartmentsPage() {
  const admin = await requireOrgAdmin();

  const departments = await prisma.department.findMany({
    where: { organizationId: admin.organizationId },
    select: {
      id: true,
      name: true,
      description: true,
      isActive: true,
      createdAt: true,
      _count: { select: { users: true, memos: true } },
    },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });

  return (
    <DepartmentsManager
      initial={departments.map((d) => ({
        ...d,
        createdAt: d.createdAt.toISOString(),
      }))}
    />
  );
}