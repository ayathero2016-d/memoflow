import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/access";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const admin = await requireOrgAdmin();
    const url = new URL(req.url);
    const eventType = url.searchParams.get("eventType") || undefined;
    const actorId = url.searchParams.get("actorId") || undefined;
    const search = url.searchParams.get("search")?.trim() || undefined;
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(url.searchParams.get("pageSize")) || 20));

    const searchFilter: Prisma.AuditLogWhereInput = search
      ? {
          OR: [
            { description: { contains: search } },
            { targetEntity: { contains: search } },
            { actor: { is: { name: { contains: search } } } },
          ],
        }
      : {};

    const where: Prisma.AuditLogWhereInput = {
      organizationId: admin.organizationId,
      ...searchFilter,
      ...(eventType ? { eventType } : {}),
      ...(actorId ? { actorUserId: actorId } : {}),
    };

    const [total, entries, users] = await prisma.$transaction([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { actor: { select: { id: true, name: true } } },
      }),
      prisma.user.findMany({
        where: { organizationId: admin.organizationId, isActive: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return NextResponse.json({
      entries: entries.map((e) => ({
        ...e,
        createdAt: e.createdAt.toISOString(),
      })),
      total,
      page,
      pageSize,
      users,
    });
  } catch (err) {
    return apiError(err);
  }
}