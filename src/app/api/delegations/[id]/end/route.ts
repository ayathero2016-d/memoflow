import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";
import { notify } from "@/lib/memo";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const delegation = await prisma.delegation.findFirst({
      where: { id, delegatingUserId: user.id },
    });
    if (!delegation) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (delegation.status !== "ACTIVE") {
      return NextResponse.json({ error: "This delegation has already ended." }, { status: 400 });
    }

    const ended = await prisma.delegation.update({
      where: { id: delegation.id },
      data: { status: "ENDED" },
    });

    void notify(delegation.delegateUserId, {
      type: "COMMENT_ADDED",
      message: "Your delegated approval authority has been revoked.",
    });

    await writeAuditLog({
      organizationId: user.organizationId,
      eventType: AUDIT.DELEGATION_ENDED,
      actorUserId: user.id,
      targetEntity: "Delegation",
      targetEntityId: delegation.id,
      description: "ended a delegation",
    });

    return NextResponse.json({ delegation: ended });
  } catch (err) {
    return apiError(err);
  }
}