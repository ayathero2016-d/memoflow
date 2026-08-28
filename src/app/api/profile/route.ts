import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { updateProfileSchema } from "@/lib/validations";
import { writeAuditLog, AUDIT } from "@/lib/audit";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await requireUser();
    const profile = await prisma.user.findFirst({
      where: { id: user.id, organizationId: user.organizationId },
      select: {
        id: true,
        name: true,
        email: true,
        designation: true,
        role: true,
        isActive: true,
        createdAt: true,
        department: {
          select: { id: true, name: true },
        },
      },
    });
    if (!profile) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ user: profile });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const { name, email, designation } = parsed.data;

    const existing = await prisma.user.findFirst({
      where: {
        organizationId: user.organizationId,
        email: email.toLowerCase(),
        NOT: { id: user.id },
      },
    });
    if (existing) {
      return NextResponse.json(
        { error: "That email is already in use in your organization." },
        { status: 409 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        name,
        email: email.toLowerCase(),
        designation: designation || null,
      },
    });

    await writeAuditLog({
      organizationId: user.organizationId,
      eventType: AUDIT.USER_UPDATED,
      actorUserId: user.id,
      targetEntity: "User",
      targetEntityId: user.id,
      description: `updated their own profile`,
    });

    return NextResponse.json({
      user: { id: updated.id, name: updated.name, email: updated.email, designation: updated.designation },
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}