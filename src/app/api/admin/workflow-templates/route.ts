import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

const PositionSchema = z.object({
  orderIndex: z.number().int().min(0),
  positionLabel: z.string().trim().min(2, "Position label is required").max(100, "Too long"),
});

const positionsSchema = z
  .array(PositionSchema)
  .min(1, "Add at least one approval position")
  .refine(
    (positions) => new Set(positions.map((position) => position.orderIndex)).size === positions.length,
    "Each workflow position must have a unique order."
  );

const createTemplateSchema = z.object({
  name: z.string().trim().min(3, "Name must be at least 3 characters").max(100, "Name is too long"),
  description: z.string().trim().max(500, "Description is too long").optional(),
  positions: positionsSchema,
});

export async function GET() {
  try {
    const admin = await requireOrgAdmin();
    const templates = await prisma.workflowTemplate.findMany({
      where: { organizationId: admin.organizationId },
      include: { positions: { orderBy: { orderIndex: "asc" } } },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ templates });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireOrgAdmin();
    const parsed = createTemplateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }
    const { name, description, positions } = parsed.data;

    const template = await prisma.workflowTemplate.create({
      data: {
        organizationId: admin.organizationId,
        name,
        description: description || null,
        positions: { create: positions },
      },
      include: { positions: { orderBy: { orderIndex: "asc" } } },
    });

    await writeAuditLog({
      organizationId: admin.organizationId,
      eventType: AUDIT.TEMPLATE_CREATED,
      actorUserId: admin.id,
      targetEntity: "WorkflowTemplate",
      targetEntityId: template.id,
      description: `created workflow template '${template.name}' (${template.positions.length} positions)`,
    });

    return NextResponse.json({ template }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}
