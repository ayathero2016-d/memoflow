import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/access";
import { MemoComposer } from "@/components/memos/memo-composer";

export const dynamic = "force-dynamic";

export default async function EditMemoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { id } = await params;

  const memo = await prisma.memo.findFirst({
    where: { id, organizationId: user.organizationId },
    select: {
      id: true,
      referenceNumber: true,
      subject: true,
      body: true,
      priority: true,
      status: true,
      departmentId: true,
      categoryId: true,
      authorId: true,
      attachments: {
        select: {
          id: true,
          fileName: true,
          fileUrl: true,
          fileSize: true,
          mimeType: true,
          uploadedAt: true,
        },
        orderBy: { uploadedAt: "asc" },
      },
    },
  });

  if (!memo) redirect("/memos");
  if (memo.authorId !== user.id) redirect(`/memos/${memo.id}`);
  if (memo.status !== "DRAFT" && memo.status !== "CHANGES_REQUESTED") {
    redirect(`/memos/${memo.id}`);
  }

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
      mode="edit"
      initial={{
        id: memo.id,
        referenceNumber: memo.referenceNumber,
        subject: memo.subject,
        body: memo.body,
        priority: memo.priority,
        status: memo.status,
        departmentId: memo.departmentId,
        categoryId: memo.categoryId,
        attachments: memo.attachments.map((a) => ({
          ...a,
          uploadedAt: a.uploadedAt.toISOString(),
        })),
      }}
      categories={categories}
      departments={departments}
      templates={templates}
      defaultDepartmentId={user.departmentId}
    />
  );
}