import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/access";
import { redirect } from "next/navigation";
import { MemoComposer } from "@/components/memos/memo-composer";

export const dynamic = "force-dynamic";

export default async function NewMemoPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const [categories, departments, templates] = await Promise.all([
    prisma.memoCategory.findMany({
      where: { organizationId: user.organizationId, isActive: true },
      select: { id: true, name: true, description: true },
      orderBy: { name: "asc" },
    }),
    prisma.department.findMany({
      where: { organizationId: user.organizationId, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.workflowTemplate.findMany({
      where: { organizationId: user.organizationId, isActive: true },
      select: {
        id: true,
        name: true,
        description: true,
        positions: {
          select: { orderIndex: true, positionLabel: true },
          orderBy: { orderIndex: "asc" },
        },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <MemoComposer
      mode="new"
      initial={null}
      categories={categories}
      departments={departments}
      templates={templates}
      defaultDepartmentId={user.departmentId}
    />
  );
}