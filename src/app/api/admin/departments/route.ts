import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { departmentSchema } from "@/lib/validations";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await requireOrgAdmin();
    const departments = await prisma.department.findMany({
      where: { organizationId: user.organizationId },
      select: {
        id: true,
        name: true,
        description: true,
        isActive: true,
        createdAt: true,
        _count: { select: { users: true, memos: true } },
      },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    });
    return NextResponse.json({ departments });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireOrgAdmin();
    const body = await req.json();
    const parsed = departmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const { name, description } = parsed.data;

    const existing = await prisma.department.findUnique({
      where: {
        organizationId_name: {
          organizationId: user.organizationId,
          name,
        },
      },
    });
    if (existing) {
      return NextResponse.json(
        { error: "A department with that name already exists." },
        { status: 409 }
      );
    }

    const department = await prisma.department.create({
      data: {
        organizationId: user.organizationId,
        name,
        description: description || null,
      },
    });

    await writeAuditLog({
      organizationId: user.organizationId,
      eventType: "department.created",
      actorUserId: user.id,
      targetEntity: "Department",
      targetEntityId: department.id,
      description: `created the “${department.name}” department`,
    });

    return NextResponse.json({ department }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}