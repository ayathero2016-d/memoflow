import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { adminUpdateUserSchema } from "@/lib/validations";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  try {
    const admin = await requireOrgAdmin();
    const { id } = await params;

    const target = await prisma.user.findFirst({
      where: { id, organizationId: admin.organizationId },
    });
    if (!target) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = adminUpdateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const { name, email, designation, departmentId, role, isActive } = parsed.data;

    // Cannot disable your own account.
    if (id === admin.id && isActive === false) {
      return NextResponse.json(
        { error: "You cannot deactivate your own account." },
        { status: 400 }
      );
    }

    // Last-admin protection.
    if (
      id === admin.id &&
      target.role === "ORG_ADMIN" &&
      role === "USER"
    ) {
      const activeAdmins = await prisma.user.count({
        where: {
          organizationId: admin.organizationId,
          role: "ORG_ADMIN",
          isActive: true,
          NOT: { id: target.id },
        },
      });
      if (activeAdmins === 0) {
        return NextResponse.json(
          { error: "You are the only active admin. Assign another admin first." },
          { status: 400 }
        );
      }
    }

    const normalizedEmail = email.toLowerCase();
    const clash = await prisma.user.findFirst({
      where: {
        organizationId: admin.organizationId,
        email: normalizedEmail,
        NOT: { id: target.id },
      },
    });
    if (clash) {
      return NextResponse.json(
        { error: "Another user already uses that email in your organization." },
        { status: 409 }
      );
    }

    if (departmentId) {
      const dept = await prisma.department.findFirst({
        where: { id: departmentId, organizationId: admin.organizationId },
      });
      if (!dept) {
        return NextResponse.json(
          { error: "The selected department is not valid." },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        name,
        email: normalizedEmail,
        designation: designation || null,
        departmentId: departmentId || null,
        role,
        isActive,
      },
      select: {
        id: true,
        name: true,
        email: true,
        designation: true,
        role: true,
        isActive: true,
        department: { select: { id: true, name: true, isActive: true } },
      },
    });

    const changes: string[] = [];
    if (target.role !== role) changes.push(`role → ${role}`);
    if (target.isActive !== isActive)
      changes.push(isActive ? "account activated" : "account deactivated");
    if (target.departmentId !== (departmentId || null)) changes.push("department changed");
    if (target.name !== name) changes.push("name changed");

    await writeAuditLog({
      organizationId: admin.organizationId,
      eventType:
        target.isActive !== isActive
          ? isActive
            ? AUDIT.USER_ACTIVATED
            : AUDIT.USER_DEACTIVATED
          : AUDIT.USER_UPDATED,
      actorUserId: admin.id,
      targetEntity: "User",
      targetEntityId: target.id,
      description: `updated user “${updated.name}”${changes.length ? ` (${changes.join(", ")})` : ""}`,
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    return apiError(err);
  }
}