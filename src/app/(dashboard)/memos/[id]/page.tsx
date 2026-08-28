import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/access";
import { MemoDetail } from "@/components/memos/memo-detail";

export const dynamic = "force-dynamic";

export default async function MemoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  const { id } = await params;

  const memo = await prisma.memo.findFirst({
    where: { id, organizationId: user?.organizationId },
    select: {
      id: true,
      referenceNumber: true,
      subject: true,
      body: true,
      priority: true,
      status: true,
      authorId: true,
      createdAt: true,
      submittedAt: true,
      finalizedAt: true,
      author: { select: { id: true, name: true, designation: true } },
      department: { select: { name: true } },
      category: { select: { name: true } },
      workflowSteps: {
        select: {
          id: true,
          orderIndex: true,
          positionLabel: true,
          status: true,
          comment: true,
          actionAt: true,
          assignee: {
            select: { id: true, name: true, designation: true, department: { select: { name: true } } },
          },
        },
        orderBy: { orderIndex: "asc" },
      },
      comments: {
        select: {
          id: true,
          text: true,
          type: true,
          createdAt: true,
          author: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      versions: {
        select: { id: true, version: true, note: true, modifiedAt: true },
        orderBy: { version: "desc" },
      },
      attachments: {
        select: {
          id: true,
          fileName: true,
          fileUrl: true,
          fileSize: true,
          mimeType: true,
          uploadedAt: true,
          uploader: { select: { name: true } },
        },
        orderBy: { uploadedAt: "asc" },
      },
    },
  });

  if (!memo) notFound();

  const activeStep = memo.workflowSteps.find((s) => s.status === "ACTIVE");
  const canAct =
    !!activeStep &&
    (activeStep.assignee.id === user?.id ||
      (await prisma.delegation.count({
        where: {
          delegatingUserId: activeStep.assignee.id,
          delegateUserId: user?.id,
          status: "ACTIVE",
          startDate: { lte: new Date() },
          endDate: { gte: new Date() },
        },
      })) > 0);

  return (
    <MemoDetail
      memo={{
        ...memo,
        createdAt: memo.createdAt.toISOString(),
        submittedAt: memo.submittedAt?.toISOString() ?? null,
        finalizedAt: memo.finalizedAt?.toISOString() ?? null,
        workflowSteps: memo.workflowSteps.map((s) => ({
          ...s,
          actionAt: s.actionAt?.toISOString() ?? null,
        })),
        comments: memo.comments.map((c) => ({
          ...c,
          createdAt: c.createdAt.toISOString(),
        })),
        versions: memo.versions.map((v) => ({
          ...v,
          modifiedAt: v.modifiedAt.toISOString(),
        })),
        attachments: memo.attachments.map((a) => ({
          ...a,
          uploadedAt: a.uploadedAt.toISOString(),
        })),
      }}
      currentUserId={user?.id ?? ""}
      currentUserCanAct={canAct}
    />
  );
}