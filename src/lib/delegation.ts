import { prisma } from "@/lib/prisma";
import type { Delegation, User } from "@prisma/client";

/** The currently active delegation for a delegating user at a given time. */
export async function getActiveDelegationFor(
  delegatingUserId: string,
  at: Date = new Date()
): Promise<{ id: string; delegate: Pick<User, "id" | "name"> } | null> {
  const delegation = await prisma.delegation.findFirst({
    where: {
      delegatingUserId,
      status: "ACTIVE",
      startDate: { lte: at },
      endDate: { gte: at },
    },
    select: { id: true, delegate: { select: { id: true, name: true } } },
    orderBy: { startDate: "desc" },
  });
  return delegation;
}

/** True if `userId` is the active delegate of `assigneeId` right now. */
export async function isActiveDelegate(
  assigneeId: string,
  userId: string,
  at: Date = new Date()
): Promise<boolean> {
  const count = await prisma.delegation.count({
    where: {
      delegatingUserId: assigneeId,
      delegateUserId: userId,
      status: "ACTIVE",
      startDate: { lte: at },
      endDate: { gte: at },
    },
  });
  return count > 0;
}

/** Notify the assignee of a fresh step, plus their active delegate (if any). */
export async function notifyAssignee(
  userId: string,
  message: string,
  relatedMemoId?: string | null
) {
  const { notify } = await import("@/lib/memo");
  await notify(userId, {
    type: "ASSIGNED_ACTION_NEEDED",
    message,
    relatedMemoId,
  });
  const delegation = await getActiveDelegationFor(userId);
  if (delegation) {
    await notify(delegation.delegate.id, {
      type: "ASSIGNED_ACTION_NEEDED",
      message,
      relatedMemoId,
    });
  }
}

export type { Delegation };