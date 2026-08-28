import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { adminCreateUserSchema } from "@/lib/validations";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { generateTemporaryPassword } from "@/lib/password";
import { hashPassword } from "@/lib/password";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const user = await requireOrgAdmin();
    const url = new URL(req.url);

    const search = url.searchParams.get("search")?.trim() ?? "";
    const departmentId = url.searchParams.get("department")?.trim() || undefined;
    const role = url.searchParams.get("role")?.trim() || undefined;
    const status = url.searchParams.get("status")?.trim() || undefined;
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit")) || 20));
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = { organizationId: user.organizationId };
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { email: { contains: search.toLowerCase() } },
        { designation: { contains: search } },
      ];
    }
    if (departmentId) where.departmentId = departmentId;
    if (role) where.role = role;
    if (status === "active") where.isActive = true;
    if (status === "inactive") where.isActive = false;

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          designation: true,
          role: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          department: { select: { id: true, name: true, isActive: true } },
          _count: {
            select: {
              authoredMemos: true,
              assignedSteps: { where: { status: { in: ["ACTIVE", "PENDING"] } } },
            },
          },
        },
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
        skip,
        take: limit,
      }),
      prisma.user.count({ where }),
    ]);

    return NextResponse.json({
      users,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireOrgAdmin();
    const body = await req.json();
    const parsed = adminCreateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const { name, email, designation, departmentId, role, isActive } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    const clash = await prisma.user.findFirst({
      where: { organizationId: user.organizationId, email: normalizedEmail },
    });
    if (clash) {
      return NextResponse.json(
        { error: "A user with that email already exists in your organization." },
        { status: 409 }
      );
    }

    if (departmentId) {
      const dept = await prisma.department.findFirst({
        where: { id: departmentId, organizationId: user.organizationId },
      });
      if (!dept) {
        return NextResponse.json(
          { error: "The selected department is not valid." },
          { status: 400 }
        );
      }
    }

    const tempPassword = generateTemporaryPassword();
    const created = await prisma.user.create({
      data: {
        organizationId: user.organizationId,
        name,
        email: normalizedEmail,
        designation: designation || null,
        departmentId: departmentId || null,
        role,
        isActive,
        passwordHash: await hashPassword(tempPassword),
      },
      select: {
        id: true,
        name: true,
        email: true,
        designation: true,
        role: true,
        isActive: true,
        department: { select: { name: true } },
      },
    });

    await writeAuditLog({
      organizationId: user.organizationId,
      eventType: AUDIT.USER_CREATED,
      actorUserId: user.id,
      targetEntity: "User",
      targetEntityId: created.id,
      description: `created user “${created.name}” (${created.email})`,
    });

    console.log(
      `[create-user] Temporary credentials for ${created.email} → password: ${tempPassword}`
    );

    return NextResponse.json(
      {
        user: created,
        tempPassword,
        message:
          "User created. A temporary password was generated — share it securely with the user; they should change it after first login.",
      },
      { status: 201 }
    );
  } catch (err) {
    return apiError(err);
  }
}