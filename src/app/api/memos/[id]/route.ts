import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const user = await requireUser();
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
        createdAt: true,
        updatedAt: true,
        submittedAt: true,
        finalizedAt: true,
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
        author: { select: { id: true, name: true } },
      },
    });

    if (!memo) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json({ memo });
  } catch (err) {
    return apiError(err);
  }
}