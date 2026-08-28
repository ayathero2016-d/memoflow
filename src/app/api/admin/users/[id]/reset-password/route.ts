import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { generateTemporaryPassword, hashPassword } from "@/lib/password";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: Params) {
  try {
    const admin = await requireOrgAdmin();
    const { id } = await params;

    const target = await prisma.user.findFirst({
      where: { id, organizationId: admin.organizationId },
    });
    if (!target) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (!target.isActive) {
      return NextResponse.json(
        { error: "Cannot reset the password of a deactivated user." },
        { status: 400 }
      );
    }

    const tempPassword = generateTemporaryPassword();
    await prisma.user.update({
      where: { id: target.id },
      data: { passwordHash: await hashPassword(tempPassword) },
    });

    await writeAuditLog({
      organizationId: admin.organizationId,
      eventType: "user.password_reset",
      actorUserId: admin.id,
      targetEntity: "User",
      targetEntityId: target.id,
      description: `reset the password for “${target.name}”`,
    });

    console.log(
      `[reset-password] Temporary credentials for ${target.email} → password: ${tempPassword}`
    );

    return NextResponse.json({
      tempPassword,
      message:
        "Password reset. A temporary password was generated — share it securely; it expires on next use.",
    });
  } catch (err) {
    return apiError(err);
  }
}