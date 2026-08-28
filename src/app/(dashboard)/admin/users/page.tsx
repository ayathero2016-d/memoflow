import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { UsersManager } from "@/components/admin/users-manager";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const admin = await requireOrgAdmin();

  const [departments, total] = await Promise.all([
    prisma.department.findMany({
      where: { organizationId: admin.organizationId },
      select: { id: true, name: true, isActive: true },
      orderBy: { name: "asc" },
    }),
    prisma.user.count({ where: { organizationId: admin.organizationId } }),
  ]);

  return (
    <UsersManager
      currentAdminId={admin.id}
      departments={departments}
      initialTotal={total}
    />
  );
}