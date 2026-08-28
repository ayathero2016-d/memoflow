import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { delegationSchema } from "@/lib/validations";
import { writeAuditLog, AUDIT } from "@/lib/audit";
import { apiError } from "@/lib/api";
import { notify } from "@/lib/memo";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await requireUser();
    const now = new Date();

    const [made, received] = await prisma.$transaction([
      prisma.delegation.findMany({
        where: { delegatingUserId: user.id },
        include: { delegate: { select: { id: true, name: true, designation: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.delegation.findMany({
        where: {
          delegateUserId: user.id,
          status: "ACTIVE",
          endDate: { gte: now },
        },
        include: {
          delegator: { select: { id: true, name: true, designation: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({
      made: made.map((d) => ({
        ...d,
        startDate: d.startDate.toISOString(),
        endDate: d.endDate.toISOString(),
        createdAt: d.createdAt.toISOString(),
      })),
      received: received.map((d) => ({
        ...d,
        startDate: d.startDate.toISOString(),
        endDate: d.endDate.toISOString(),
        createdAt: d.createdAt.toISOString(),
      })),
      now: now.toISOString(),
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const parsed = delegationSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }
    const { delegateUserId, startDate, endDate, reason } = parsed.data;
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (delegateUserId === user.id) {
      return NextResponse.json(
        { error: "You cannot delegate approvals to yourself." },
        { status: 400 }
      );
    }
    if (end.getTime() <= Date.now()) {
      return NextResponse.json(
        { error: "The delegation must end in the future." },
        { status: 400 }
      );
    }

    const delegate = await prisma.user.findFirst({
      where: { id: delegateUserId, organizationId: user.organizationId, isActive: true },
    });
    if (!delegate) {
      return NextResponse.json({ error: "Delegate not found." }, { status: 400 });
    }

    // No overlapping active delegation for the same delegator.
    const overlap = await prisma.delegation.findFirst({
      where: {
        delegatingUserId: user.id,
        status: "ACTIVE",
        startDate: { lte: end },
        endDate: { gte: start },
      },
    });
    if (overlap) {
      return NextResponse.json(
        { error: "You already have an active delegation that overlaps these dates." },
        { status: 400 }
      );
    }

    const delegation = await prisma.delegation.create({
      data: {
        delegatingUserId: user.id,
        delegateUserId,
        startDate: start,
        endDate: end,
        reason: reason || null,
        status: "ACTIVE",
      },
    });

    await writeAuditLog({
      organizationId: user.organizationId,
      eventType: AUDIT.DELEGATION_CREATED,
      actorUserId: user.id,
      targetEntity: "Delegation",
      targetEntityId: delegation.id,
      description: `delegated approvals to ${delegate.name} until ${end.toISOString().slice(0, 10)}`,
    });

    await notify(delegateUserId, {
      type: "COMMENT_ADDED",
      message: `${user.name} delegated their approval authority to you until ${end.toISOString().slice(0, 10)}.`,
    });

    return NextResponse.json(
      { delegation: { ...delegation, startDate: delegation.startDate.toISOString(), endDate: delegation.endDate.toISOString() } },
      { status: 201 }
    );
  } catch (err) {
    return apiError(err);
  }
}