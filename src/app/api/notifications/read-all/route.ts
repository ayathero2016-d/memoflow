import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

export async function POST(_req: Request) {
  try {
    const user = await requireUser();
    const result = await prisma.notification.updateMany({
      where: { userId: user.id, isRead: false },
      data: { isRead: true },
    });
    return NextResponse.json({ updated: result.count });
  } catch (err) {
    return apiError(err);
  }
}