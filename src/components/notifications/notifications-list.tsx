"use client";

import { useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { toast } from "sonner";
import { Bell, Inbox, CheckCheck, BellRing } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Notification = {
  id: string;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  memo: { id: string; referenceNumber: string; subject: string } | null;
};

const TYPE_BADGE: Record<string, { label: string; className: string }> = {
  ASSIGNED_ACTION_NEEDED: {
    label: "Action needed",
    className: "bg-amber-500/10 text-amber-700",
  },
  APPROVED: { label: "Approved", className: "bg-emerald-500/10 text-emerald-700" },
  REJECTED: { label: "Rejected", className: "bg-destructive/10 text-destructive" },
  CHANGES_REQUESTED: {
    label: "Changes requested",
    className: "bg-amber-500/10 text-amber-700",
  },
  COMMENT_ADDED: { label: "Comment", className: "bg-blue-500/10 text-blue-700" },
  RESUBMITTED: { label: "Resubmitted", className: "bg-blue-500/10 text-blue-700" },
  WORKFLOW_COMPLETED: {
    label: "Workflow complete",
    className: "bg-emerald-500/10 text-emerald-700",
  },
  MEMO_SUBMITTED: { label: "Submitted", className: "bg-slate-500/10 text-slate-700" },
};

export function NotificationsList({
  initialNotifications,
  initialUnread,
}: {
  initialNotifications: Notification[];
  initialUnread: number;
}) {
  const [items, setItems] = useState(initialNotifications);
  const [unread, setUnread] = useState(initialUnread);
  const [busy, setBusy] = useState(false);

  async function markAllRead() {
    setBusy(true);
    try {
      const res = await fetch("/api/notifications/read-all", { method: "POST" });
      if (res.ok) {
        setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnread(0);
        toast.success("All notifications marked as read");
      }
    } catch {
      toast.error("Could not update notifications");
    } finally {
      setBusy(false);
    }
  }

  async function openNotification(n: Notification) {
    if (n.isRead) return;
    try {
      await fetch(`/api/notifications/${n.id}`, { method: "POST" });
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
      setUnread((u) => Math.max(0, u - 1));
    } catch {
      // non-blocking
    }
  }

  if (items.length === 0) {
    return (
      <Card className="flex flex-col items-center gap-2 py-16 text-center">
        <Bell className="size-8 text-muted-foreground" />
        <p className="text-sm font-medium">No notifications yet</p>
        <p className="text-sm text-muted-foreground">
          Workflow events will appear here.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <BellRing className="size-4" />
          {unread > 0 ? `${unread} unread` : "All caught up"}
        </p>
        {unread > 0 && (
          <Button variant="outline" size="sm" onClick={markAllRead} disabled={busy}>
            <CheckCheck className="size-4" /> Mark all as read
          </Button>
        )}
      </div>

      <ul className="space-y-2">
        {items.map((n) => {
          const badge = TYPE_BADGE[n.type] ?? {
            label: n.type,
            className: "bg-muted text-muted-foreground",
          };
          const body = n.memo ? (
            <Link
              href={`/memos/${n.memo.id}`}
              className="group"
              onClick={() => openNotification(n)}
            >
              <Card className={cn("transition-colors group-hover:bg-muted/40", !n.isRead && "border-primary/30")}>
                <CardContent className="flex items-start gap-3 p-4">
                  {!n.isRead && (
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-medium",
                          badge.className
                        )}
                      >
                        {badge.label}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(n.createdAt), "MMM d, HH:mm")}
                      </span>
                    </div>
                    <p className={cn("mt-1 text-sm", !n.isRead && "font-medium")}>
                      {n.message}
                    </p>
                    {n.memo && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {n.memo.referenceNumber} · {n.memo.subject}
                      </p>
                    )}
                  </div>
                  <Inbox className="mt-1 size-4 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
          ) : (
            <Card className={!n.isRead ? "border-primary/30" : undefined}>
              <CardContent className="flex items-start gap-3 p-4">
                {!n.isRead && (
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-medium",
                        badge.className
                      )}
                    >
                      {badge.label}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {format(new Date(n.createdAt), "MMM d, HH:mm")}
                    </span>
                  </div>
                  <p className={cn("mt-1 text-sm", !n.isRead && "font-medium")}>
                    {n.message}
                  </p>
                </div>
              </CardContent>
            </Card>
          );
          return <li key={n.id}>{body}</li>;
        })}
      </ul>
    </div>
  );
}