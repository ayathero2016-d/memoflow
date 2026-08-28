import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

const categorySchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100, "Name is too long"),
  description: z.string().trim().max(500, "Description is too long").optional(),
});

export async function GET() {
  try {
    const admin = await requireOrgAdmin();
    const categories = await prisma.memoCategory.findMany({
      where: { organizationId: admin.organizationId },
      include: { _count: { select: { memos: true } } },
      orderBy: { name: "asc" },
    });
    return NextResponse.json({ categories });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireOrgAdmin();
    const parsed = categorySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }
    const nameLower = parsed.data.name.toLowerCase();
    const duplicates = await prisma.memoCategory.findMany({
      where: { organizationId: admin.organizationId },
      select: { name: true },
    });
    if (duplicates.some((c) => c.name.toLowerCase() === nameLower)) {
      return NextResponse.json({ error: "A category with this name already exists." }, { status: 400 });
    }

    const category = await prisma.memoCategory.create({
      data: {
        organizationId: admin.organizationId,
        name: parsed.data.name,
        description: parsed.data.description || null,
      },
    });
    await writeAuditLog({
      organizationId: admin.organizationId,
      eventType: AUDIT.CATEGORY_CREATED,
      actorUserId: admin.id,
      targetEntity: "MemoCategory",
      targetEntityId: category.id,
      description: `created category '${category.name}'`,
    });
    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}