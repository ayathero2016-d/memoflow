import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { departmentSchema } from "@/lib/validations";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  try {
    const user = await requireOrgAdmin();
    const { id } = await params;

    const department = await prisma.department.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!department) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = departmentSchema
      .extend({
        name: departmentSchema.shape.name.optional(),
        description: departmentSchema.shape.description.optional(),
        isActive: z.boolean().optional(),
      })
      .safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const { name, description, isActive } = parsed.data;

    if (name && name !== department.name) {
      const clash = await prisma.department.findUnique({
        where: {
          organizationId_name: {
            organizationId: user.organizationId,
            name,
          },
        },
      });
      if (clash) {
        return NextResponse.json(
          { error: "A department with that name already exists." },
          { status: 409 }
        );
      }
    }

    const updated = await prisma.department.update({
      where: { id: department.id },
      data: {
        name: name ?? undefined,
        description: description === undefined ? undefined : description || null,
        isActive: isActive ?? undefined,
      },
    });

    if (isActive === false) {
      await writeAuditLog({
        organizationId: user.organizationId,
        eventType: "department.deactivated",
        actorUserId: user.id,
        targetEntity: "Department",
        targetEntityId: updated.id,
        description: `deactivated the “${updated.name}” department`,
      });
    } else if (isActive === true) {
      await writeAuditLog({
        organizationId: user.organizationId,
        eventType: "department.activated",
        actorUserId: user.id,
        targetEntity: "Department",
        targetEntityId: updated.id,
        description: `reactivated the “${updated.name}” department`,
      });
    } else {
      await writeAuditLog({
        organizationId: user.organizationId,
        eventType: AUDIT.DEPARTMENT_UPDATED,
        actorUserId: user.id,
        targetEntity: "Department",
        targetEntityId: updated.id,
        description: `updated the “${updated.name}” department`,
      });
    }

    return NextResponse.json({ department: updated });
  } catch (err) {
    return apiError(err);
  }
}
