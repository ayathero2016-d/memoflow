import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { updateOrgSchema } from "@/lib/validations";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await requireOrgAdmin();
    const organization = await prisma.organization.findUnique({
      where: { id: user.organizationId },
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        contactInfo: true,
        createdAt: true,
        _count: { select: { departments: true, users: true, memos: true } },
      },
    });
    if (!organization) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ organization });
  } catch (err) {
    return apiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireOrgAdmin();
    const body = await req.json();
    const parsed = updateOrgSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const { name, contactInfo, logoUrl } = parsed.data;

    const organization = await prisma.organization.update({
      where: { id: user.organizationId },
      data: {
        name,
        contactInfo: contactInfo || null,
        logoUrl: logoUrl || null,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        contactInfo: true,
        createdAt: true,
        _count: { select: { departments: true, users: true, memos: true } },
      },
    });

    await writeAuditLog({
      organizationId: user.organizationId,
      eventType: AUDIT.ORG_UPDATED,
      actorUserId: user.id,
      targetEntity: "Organization",
      targetEntityId: organization.id,
      description: `updated organization settings`,
    });

    return NextResponse.json({ organization });
  } catch (err) {
    return apiError(err);
  }
}