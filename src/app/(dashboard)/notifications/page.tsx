import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/access";
import { NotificationsList } from "@/components/notifications/notifications-list";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const user = await requireUser();

  const [notifications, unread] = await prisma.$transaction([
    prisma.notification.findMany({
      where: { userId: user.id },
      include: {
        memo: { select: { id: true, referenceNumber: true, subject: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.notification.count({ where: { userId: user.id, isRead: false } }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
          <p className="text-sm text-muted-foreground">
            Updates on memos and approval workflows.
          </p>
        </div>
      </div>
      <NotificationsList
        initialNotifications={notifications.map((n) => ({
          ...n,
          createdAt: n.createdAt.toISOString(),
        }))}
        initialUnread={unread}
      />
    </div>
  );
}