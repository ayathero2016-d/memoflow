import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const updateCategorySchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100, "Name is too long").optional(),
  description: z.string().trim().max(500, "Description is too long").nullable().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(req: Request, { params }: Params) {
  try {
    const admin = await requireOrgAdmin();
    const { id } = await params;
    const parsed = updateCategorySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const existing = await prisma.memoCategory.findFirst({
      where: { id, organizationId: admin.organizationId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (parsed.data.name !== undefined && parsed.data.name.toLowerCase() !== existing.name.toLowerCase()) {
      const duplicates = await prisma.memoCategory.findMany({
        where: { organizationId: admin.organizationId, id: { not: existing.id } },
        select: { name: true },
      });
      if (duplicates.some((c) => c.name.toLowerCase() === parsed.data.name!.toLowerCase())) {
        return NextResponse.json({ error: "A category with this name already exists." }, { status: 400 });
      }
    }

    const data: { name?: string; description?: string | null; isActive?: boolean } = {};
    if (parsed.data.name !== undefined) data.name = parsed.data.name;
    if (parsed.data.description !== undefined) data.description = parsed.data.description;
    if (parsed.data.isActive !== undefined) data.isActive = parsed.data.isActive;

    const category = await prisma.memoCategory.update({
      where: { id: existing.id },
      data,
    });

    await writeAuditLog({
      organizationId: admin.organizationId,
      eventType: AUDIT.CATEGORY_UPDATED,
      actorUserId: admin.id,
      targetEntity: "MemoCategory",
      targetEntityId: category.id,
      description: `updated category '${category.name}'${category.isActive ? "" : " (deactivated)"}`,
    });

    return NextResponse.json({ category });
  } catch (err) {
    return apiError(err);
  }
}