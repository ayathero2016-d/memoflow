"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Check,
  XCircle,
  MessageSquareWarning,
  X,
  Loader2,
  Send,
  FileText,
  History,
  PencilLine,
  RotateCcw,
  Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Textarea } from "@/components/ui/textarea";
import { STATUS_META, PRIORITY_META, STEP_STATUS_META } from "@/lib/constants";

type Step = {
  id: string;
  orderIndex: number;
  positionLabel: string;
  status: string;
  comment: string | null;
  actionAt: string | null;
  assignee: {
    id: string;
    name: string;
    designation: string | null;
    department: { name: string } | null;
  };
};

type Comment = {
  id: string;
  text: string;
  type: string;
  createdAt: string;
  author: { id: string; name: string };
};

type Attachment = {
  id: string;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
  uploader: { name: string };
};

type Version = {
  id: string;
  version: number;
  note: string | null;
  modifiedAt: string;
};

type Memo = {
  id: string;
  referenceNumber: string;
  subject: string;
  body: string;
  priority: "NORMAL" | "HIGH" | "URGENT";
  status: string;
  authorId: string;
  createdAt: string;
  submittedAt: string | null;
  finalizedAt: string | null;
  author: { id: string; name: string; designation: string | null };
  department: { name: string } | null;
  category: { name: string } | null;
  workflowSteps: Step[];
  comments: Comment[];
  versions: Version[];
  attachments: Attachment[];
};

const COMMENT_TYPE_LABEL: Record<string, string> = {
  GENERAL: "Comment",
  APPROVAL: "Approved",
  REJECTION: "Rejected",
  CHANGE_REQUEST: "Changes requested",
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function MemoDetail({
  memo,
  currentUserId,
  currentUserCanAct,
}: {
  memo: Memo;
  currentUserId: string;
  currentUserCanAct: boolean;
}) {
  const router = useRouter();
  const isAuthor = memo.authorId === currentUserId;
  const activeStep = memo.workflowSteps.find((s) => s.status === "ACTIVE");

  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [comments, setComments] = useState<Comment[]>(memo.comments);
  const [memoStatus, setMemoStatus] = useState(memo.status);

  const canAct =
    currentUserCanAct &&
    !!activeStep &&
    !["APPROVED", "REJECTED", "CANCELLED", "DRAFT"].includes(memoStatus);
  const canCancel = isAuthor && ["DRAFT", "SUBMITTED", "PENDING_REVIEW", "PENDING_APPROVAL", "CHANGES_REQUESTED"].includes(memoStatus);
  const canEdit = isAuthor && (memoStatus === "DRAFT" || memoStatus === "CHANGES_REQUESTED");

  async function doAction(action: "approve" | "reject" | "request_changes") {
    if (action !== "approve" && !comment.trim()) {
      toast.error("Please write a comment explaining your decision.");
      return;
    }
    setBusy(true);
    setBusyAction(action);
    setError(null);
    try {
      const res = await fetch(`/api/memos/${memo.id}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, comment: comment.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Unable to process the action.");
        return;
      }
      setMemoStatus(data.memo.status);
      setComment("");
      toast.success(
        action === "approve"
          ? "Approved"
          : action === "reject"
            ? "Rejected"
            : "Changes requested"
      );
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
      setBusyAction(null);
    }
  }

  async function cancelMemo() {
    if (!window.confirm(`Cancel ${memo.referenceNumber}? This cannot be undone.`)) return;
    setBusy(true);
    setBusyAction("cancel");
    try {
      const res = await fetch(`/api/memos/${memo.id}/cancel`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Unable to cancel the memo.");
        return;
      }
      setMemoStatus(data.memo.status);
      toast.success("Memo cancelled");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
      setBusyAction(null);
    }
  }

  async function addComment(e: React.FormEvent) {
    e.preventDefault();
    if (!comment.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/memos/${memo.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: comment.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Unable to add comment.");
        return;
      }
      setComments((prev) => [...prev, data.comment]);
      setComment("");
      toast.success("Comment added");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{memo.subject}</h1>
            <Badge variant={STATUS_META[memoStatus as keyof typeof STATUS_META]?.variant ?? "outline"}>
              {STATUS_META[memoStatus as keyof typeof STATUS_META]?.label ?? memoStatus}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {memo.referenceNumber} · {memo.author.name}
            {memo.author.designation ? ` · ${memo.author.designation}` : ""}
            {" · "}
            {memo.department?.name ?? "No department"} ·{" "}
            {memo.category?.name ?? "No category"} ·{" "}
            <Badge variant={PRIORITY_META[memo.priority].variant}>
              {PRIORITY_META[memo.priority].label}
            </Badge>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <a href={`/api/memos/${memo.id}/export`}>
              <Download className="size-4" /> Export PDF
            </a>
          </Button>
          {canEdit && (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/memos/${memo.id}/edit`}>
                {memoStatus === "CHANGES_REQUESTED" ? (
                  <>
                    <RotateCcw /> Edit & resubmit
                  </>
                ) : (
                  <>
                    <PencilLine /> Edit
                  </>
                )}
              </Link>
            </Button>
          )}
          {canCancel && (
            <Button
              variant="outline"
              size="sm"
              onClick={cancelMemo}
              disabled={busy}
              className="text-destructive"
            >
              {busy && busyAction === "cancel" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <X className="size-4" />
              )}
              Cancel memo
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardContent className="pt-6">
              <div className="whitespace-pre-wrap text-sm leading-relaxed">
                {memo.body}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="size-4" /> Attachments ({memo.attachments.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {memo.attachments.length === 0 ? (
                <p className="text-sm text-muted-foreground">No attachments.</p>
              ) : (
                <ul className="divide-y rounded-md border">
                  {memo.attachments.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-center justify-between gap-3 px-3 py-2"
                    >
                      <a
                        href={a.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex min-w-0 items-center gap-2 text-sm font-medium hover:underline"
                      >
                        <FileText className="size-4 shrink-0 text-muted-foreground" />
                        <span className="truncate">{a.fileName}</span>
                      </a>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {(a.fileSize / 1024).toFixed(0)} KB · by {a.uploader.name}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Discussion</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {comments.length === 0 ? (
                <p className="text-sm text-muted-foreground">No comments yet.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="flex gap-3">
                    <Avatar className="mt-0.5 size-8">
                      <AvatarFallback>{initials(c.author.name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium">{c.author.name}</span>
                        {c.type !== "GENERAL" && (
                          <Badge variant="secondary">
                            {COMMENT_TYPE_LABEL[c.type] ?? c.type}
                          </Badge>
                        )}
                        <span className="text-xs text-muted-foreground">
                          {format(new Date(c.createdAt), "MMM d, HH:mm")}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                        {c.text}
                      </p>
                    </div>
                  </div>
                ))
              )}

              <form onSubmit={addComment} className="space-y-2 border-t pt-3">
                <Textarea
                  rows={2}
                  placeholder="Write a comment…"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  disabled={busy}
                />
                <Button type="submit" size="sm" disabled={busy || !comment.trim()}>
                  {busy && busyAction === null ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Send className="size-4" />
                  )}
                  Post comment
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Approval chain</CardTitle>
            </CardHeader>
            <CardContent className="space-y-0">
              {memo.workflowSteps.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No workflow steps yet. Submit the memo to start the chain.
                </p>
              ) : (
                <ol className="relative space-y-5 border-l pl-4">
                  {memo.workflowSteps.map((s) => (
                    <li key={s.id} className="relative">
                      <span
                        className={`absolute -left-[22px] top-1 flex size-3 items-center justify-center rounded-full ${
                          s.status === "APPROVED"
                            ? "bg-emerald-500"
                            : s.status === "ACTIVE"
                              ? "bg-amber-500 ring-4 ring-amber-500/20"
                              : s.status === "REJECTED" || s.status === "CHANGES_REQUESTED"
                                ? "bg-destructive"
                                : "bg-muted-foreground/40"
                        }`}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium">{s.positionLabel}</p>
                          <p className="text-xs text-muted-foreground">
                            {s.assignee.name}
                            {s.assignee.designation ? ` · ${s.assignee.designation}` : ""}
                          </p>
                        </div>
                        <Badge variant={STEP_STATUS_META[s.status as keyof typeof STEP_STATUS_META]?.variant ?? "outline"}>
                          {STEP_STATUS_META[s.status as keyof typeof STEP_STATUS_META]?.label ?? s.status}
                        </Badge>
                      </div>
                      {s.comment && (
                        <p className="mt-1 rounded-md bg-muted/50 px-2 py-1.5 text-xs text-muted-foreground">
                          {s.comment}
                        </p>
                      )}
                      {s.actionAt && (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {format(new Date(s.actionAt), "MMM d, HH:mm")}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>

          {memo.versions.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <History className="size-4" /> Versions
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {memo.versions.map((v) => (
                  <div key={v.id} className="text-sm">
                    <span className="font-medium">v{v.version}</span>{" "}
                    <span className="text-muted-foreground">{v.note ?? ""}</span>
                    <span className="ml-1 text-xs text-muted-foreground">
                      {format(new Date(v.modifiedAt), "MMM d, HH:mm")}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {error && (
            <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          {canAct && activeStep && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Your decision — {activeStep.positionLabel}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea
                  rows={3}
                  placeholder="Add a comment (required for reject / request changes)…"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  disabled={busy}
                />
                <div className="grid gap-2">
                  <Button
                    onClick={() => doAction("approve")}
                    disabled={busy}
                    className="w-full"
                  >
                    {busy && busyAction === "approve" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Check className="size-4" />
                    )}
                    Approve and forward
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      onClick={() => doAction("request_changes")}
                      disabled={busy}
                      className="w-full text-amber-700"
                    >
                      {busy && busyAction === "request_changes" ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <MessageSquareWarning className="size-4" />
                      )}
                      Request changes
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => doAction("reject")}
                      disabled={busy}
                      className="w-full"
                    >
                      {busy && busyAction === "reject" ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <XCircle className="size-4" />
                      )}
                      Reject
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="text-xs text-muted-foreground">
            Created {format(new Date(memo.createdAt), "MMM d, yyyy")}
            {memo.submittedAt
              ? ` · Submitted ${format(new Date(memo.submittedAt), "MMM d, yyyy")}`
              : ""}
            {memo.finalizedAt
              ? ` · Finalized ${format(new Date(memo.finalizedAt), "MMM d, yyyy")}`
              : ""}
          </div>
        </div>
      </div>
    </div>
  );
}
