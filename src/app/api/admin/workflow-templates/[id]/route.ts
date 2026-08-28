import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const updateTemplateSchema = z.object({
  name: z.string().trim().min(3, "Name must be at least 3 characters").max(100, "Name is too long").optional(),
  description: z.string().trim().max(500, "Description is too long").nullable().optional(),
  isActive: z.boolean().optional(),
  positions: z
    .array(
      z.object({
        orderIndex: z.number().int().min(0),
        positionLabel: z.string().trim().min(2, "Position label is required").max(100, "Too long"),
      })
    )
    .min(1, "Add at least one approval position")
    .refine(
      (positions) => new Set(positions.map((position) => position.orderIndex)).size === positions.length,
      "Each workflow position must have a unique order."
    )
    .optional(),
});

export async function PATCH(req: Request, { params }: Params) {
  try {
    const admin = await requireOrgAdmin();
    const { id } = await params;
    const parsed = updateTemplateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const existing = await prisma.workflowTemplate.findFirst({
      where: { id, organizationId: admin.organizationId },
      include: { _count: { select: { positions: true } } },
    });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) data.name = parsed.data.name;
    if (parsed.data.description !== undefined) data.description = parsed.data.description;
    if (parsed.data.isActive !== undefined) data.isActive = parsed.data.isActive;
    if (parsed.data.positions !== undefined) {
      data.positions = { deleteMany: {}, create: parsed.data.positions };
    }

    const template = await prisma.workflowTemplate.update({
      where: { id: existing.id },
      data,
      include: { positions: { orderBy: { orderIndex: "asc" } } },
    });

    await writeAuditLog({
      organizationId: admin.organizationId,
      eventType: AUDIT.TEMPLATE_UPDATED,
      actorUserId: admin.id,
      targetEntity: "WorkflowTemplate",
      targetEntityId: template.id,
      description: `updated workflow template '${template.name}'`,
    });

    return NextResponse.json({ template });
  } catch (err) {
    return apiError(err);
  }
}
