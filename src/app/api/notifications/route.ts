import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const all = url.searchParams.get("all") === "1";
    const take = all ? 50 : 20;

    const [notifications, unread] = await prisma.$transaction([
      prisma.notification.findMany({
        where: { userId: user.id },
        include: {
          memo: { select: { id: true, referenceNumber: true, subject: true } },
        },
        orderBy: { createdAt: "desc" },
        take,
      }),
      prisma.notification.count({ where: { userId: user.id, isRead: false } }),
    ]);

    return NextResponse.json({
      notifications: notifications.map((n) => ({
        ...n,
        createdAt: n.createdAt.toISOString(),
      })),
      unread,
    });
  } catch (err) {
    return apiError(err);
  }
}