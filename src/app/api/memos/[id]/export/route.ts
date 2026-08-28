import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { buildMemoPdf } from "@/lib/memo-pdf";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const now = new Date();
    const memo = await prisma.memo.findFirst({
      where: { id, organizationId: user.organizationId },
      include: {
        organization: { select: { name: true, slug: true, contactInfo: true } },
        author: { select: { name: true, designation: true } },
        department: { select: { name: true } },
        category: { select: { name: true } },
        attachments: { select: { fileName: true, fileUrl: true, uploadedAt: true }, orderBy: { uploadedAt: "asc" } },
        workflowSteps: {
          select: {
            orderIndex: true, positionLabel: true, status: true, actionAt: true, comment: true,
            assignee: { select: { id: true, name: true, delegationsMade: { where: { delegateUserId: user.id, status: "ACTIVE", startDate: { lte: now }, endDate: { gte: now } }, select: { id: true } } } },
          },
          orderBy: { orderIndex: "asc" },
        },
        comments: { select: { type: true, text: true, createdAt: true, author: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
      },
    });
    if (!memo) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const isParticipant = memo.workflowSteps.some(
      (step) => step.assignee.id === user.id || step.assignee.delegationsMade.length > 0,
    );
    if (user.role !== "ORG_ADMIN" && memo.authorId !== user.id && !isParticipant) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const pdf = buildMemoPdf(memo.organization, memo);
    const body = new ArrayBuffer(pdf.byteLength);
    new Uint8Array(body).set(pdf);
    const filename = `${memo.referenceNumber.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;
    return new NextResponse(body, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return apiError(err);
  }
}
