"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Save,
  Send,
  Loader2,
  Paperclip,
  X,
  Trash2,
  FileText,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Category = { id: string; name: string; description: string | null };
type Department = { id: string; name: string };
type Template = {
  id: string;
  name: string;
  description: string | null;
  positions: { orderIndex: number; positionLabel: string }[];
};
type Attachment = {
  id: string;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
};

type Initial = {
  id: string;
  referenceNumber: string;
  subject: string;
  body: string;
  priority: "NORMAL" | "HIGH" | "URGENT";
  status: string;
  departmentId: string | null;
  categoryId: string | null;
  attachments: Attachment[];
} | null;

const MAX_SIZE = 10 * 1024 * 1024;
const MAX_FILES = 5;

export function MemoComposer({
  mode,
  initial,
  categories,
  departments,
  templates,
  defaultDepartmentId,
}: {
  mode: "new" | "edit";
  initial: Initial;
  categories: Category[];
  departments: Department[];
  templates: Template[];
  defaultDepartmentId: string | null;
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [memoId, setMemoId] = useState(initial?.id ?? null);
  const [referenceNumber, setReferenceNumber] = useState(
    initial?.referenceNumber ?? null
  );
  const [form, setForm] = useState({
    subject: initial?.subject ?? "",
    body: initial?.body ?? "",
    priority: (initial?.priority ?? "NORMAL") as "NORMAL" | "HIGH" | "URGENT",
    departmentId: initial?.departmentId ?? defaultDepartmentId ?? "",
    categoryId: initial?.categoryId ?? "",
    workflowTemplateId: templates[0]?.id ?? "",
  });
  const [attachments, setAttachments] = useState<Attachment[]>(
    initial?.attachments ?? []
  );
  const [submitted, setSubmitted] = useState<{
    referenceNumber: string;
  } | null>(null);

  const isChangesRequested = initial?.status === "CHANGES_REQUESTED";
  const selectedTemplate = templates.find(
    (t) => t.id === form.workflowTemplateId
  );

  async function saveDraft(): Promise<string | null> {
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...(memoId ? { id: memoId } : {}),
        subject: form.subject,
        body: form.body,
        departmentId: form.departmentId || "",
        categoryId: form.categoryId || "",
        priority: form.priority,
      };
      const res = await fetch("/api/memos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Unable to save the memo.");
        return null;
      }
      if (!memoId) {
        setMemoId(data.memo.id);
        setReferenceNumber(data.memo.referenceNumber);
      }
      toast.success(
        memoId ? "Draft updated" : `Draft saved (${data.memo.referenceNumber})`
      );
      return data.memo.id as string;
    } catch {
      setError("Something went wrong. Please try again.");
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.subject.trim() || form.subject.trim().length < 3) {
      setError("Subject must be at least 3 characters.");
      return;
    }
    if (!form.body.trim()) {
      setError("Memo body is required.");
      return;
    }
    if (!form.workflowTemplateId) {
      setError("Choose an approval workflow.");
      return;
    }

    setSubmitting(true);
    try {
      const id = memoId ?? (await saveDraft());
      if (!id) return;

      const res = await fetch(`/api/memos/${id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: form.subject,
          body: form.body,
          departmentId: form.departmentId || "",
          categoryId: form.categoryId || "",
          priority: form.priority,
          workflowTemplateId: form.workflowTemplateId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Unable to submit the memo.");
        return;
      }
      setSubmitted({
        referenceNumber: data.memo?.referenceNumber ?? referenceNumber ?? "",
      });
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function uploadFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    if (!memoId) {
      toast.error("Save the draft first — then attach files.");
      return;
    }
    if (attachments.length + files.length > MAX_FILES) {
      toast.error(`A memo can have at most ${MAX_FILES} attachments.`);
      return;
    }
    for (const f of Array.from(files)) {
      if (f.size > MAX_SIZE) {
        toast.error(`“${f.name}” exceeds the 10 MB limit.`);
        return;
      }
    }

    setUploading(true);
    try {
      const fd = new FormData();
      for (const f of Array.from(files)) fd.append("files", f);
      const res = await fetch(`/api/memos/${memoId}/attachments`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Upload failed.");
        toast.error(data?.error ?? "Upload failed.");
        return;
      }
      setAttachments((prev) => [...prev, ...data.attachments]);
      toast.success("Files uploaded");
    } catch {
      toast.error("Upload failed. Please try again.");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function deleteAttachment(attachmentId: string) {
    if (!memoId) return;
    try {
      const res = await fetch(`/api/memos/${memoId}/attachments/${attachmentId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data?.error ?? "Unable to remove file.");
        return;
      }
      setAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
      toast.success("File removed");
    } catch {
      toast.error("Something went wrong.");
    }
  }

  if (submitted) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="size-8" />
          </div>
          <div>
            <h2 className="text-xl font-semibold">Memo submitted</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">
                {submitted.referenceNumber}
              </span>{" "}
              is now moving through the approval chain. The first reviewer has been
              notified.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href="/dashboard">
                <ArrowLeft /> Back to dashboard
              </Link>
            </Button>
            <Button asChild>
              <Link href="/memos/new">
                Write another <ArrowRight />
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          {mode === "edit" ? (
            referenceNumber ?? "Edit memo"
          ) : (
            <>
              New memo <Badge variant="warning">Draft</Badge>
            </>
          )}
        </h1>
        {isChangesRequested && (
          <p className="mt-1 text-sm text-amber-800">
            This memo had changes requested. Update it and resubmit to restart the
            approval chain.
          </p>
        )}
      </div>

      <Card>
        <CardContent className="space-y-5 pt-6">
          <div className="space-y-2">
            <Label htmlFor="subject">Subject</Label>
            <Input
              id="subject"
              placeholder="e.g. Request: Budget for Q3 Hiring"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              disabled={saving || submitting}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>Priority</Label>
              <Select
                value={form.priority}
                onValueChange={(v) =>
                  setForm({ ...form, priority: v as "NORMAL" | "HIGH" | "URGENT" })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Priority" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NORMAL">Normal</SelectItem>
                  <SelectItem value="HIGH">High</SelectItem>
                  <SelectItem value="URGENT">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Department</Label>
              <Select
                value={form.departmentId}
                onValueChange={(v) => setForm({ ...form, departmentId: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="No department" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">No department</SelectItem>
                  {departments.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Category</Label>
              <Select
                value={form.categoryId}
                onValueChange={(v) => setForm({ ...form, categoryId: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="No category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">No category</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="body">Body</Label>
            <Textarea
              id="body"
              rows={14}
              placeholder="Write the memo content here…"
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              disabled={saving || submitting}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Approval workflow</CardTitle>
          <CardDescription>
            Choose the chain of reviewers this memo must pass through.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Select
            value={form.workflowTemplateId}
            onValueChange={(v) => setForm({ ...form, workflowTemplateId: v })}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select a workflow" />
            </SelectTrigger>
            <SelectContent>
              {templates.length === 0 && (
                <div className="px-2 py-1.5 text-sm text-muted-foreground">
                  No workflows available.
                </div>
              )}
              {templates.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selectedTemplate ? (
            <div className="rounded-md border bg-muted/40 p-3">
              <p className="text-sm font-medium">{selectedTemplate.name}</p>
              {selectedTemplate.description && (
                <p className="text-xs text-muted-foreground">
                  {selectedTemplate.description}
                </p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-1 text-xs">
                {selectedTemplate.positions.map((p, i) => (
                  <span key={p.orderIndex} className="flex items-center gap-1">
                    <Badge variant="outline">{p.positionLabel}</Badge>
                    {i < selectedTemplate.positions.length - 1 && (
                      <span className="text-muted-foreground">→</span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No workflow selected.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Paperclip className="size-4" /> Attachments
          </CardTitle>
          <CardDescription>
            Up to {MAX_FILES} files, {MAX_SIZE / 1024 / 1024} MB each (PDF, Office
            docs, images, zip).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!memoId && (
            <p className="text-sm text-amber-800">
              Save the draft first — then you can attach files.
            </p>
          )}
          {attachments.length > 0 && (
            <ul className="divide-y rounded-md border">
              {attachments.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="size-4 shrink-0 text-muted-foreground" />
                    <a
                      href={a.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate text-sm font-medium hover:underline"
                    >
                      {a.fileName}
                    </a>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      {(a.fileSize / 1024).toFixed(0)} KB
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      onClick={() => deleteAttachment(a.id)}
                      disabled={!memoId}
                      title="Remove file"
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <input
            ref={fileInput}
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp,.gif,.zip"
            className="hidden"
            onChange={(e) => uploadFiles(e.target.files)}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!memoId || uploading}
            onClick={() => fileInput.current?.click()}
          >
            {uploading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Paperclip className="size-4" />
            )}
            {uploading ? "Uploading…" : "Attach files"}
          </Button>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => router.push("/memos")}
          disabled={saving || submitting}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={saveDraft}
          disabled={saving || submitting || !form.subject.trim() || !form.body.trim()}
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          {saving ? "Saving…" : memoId ? "Save draft" : "Save as draft"}
        </Button>
        <Button type="submit" variant="default" disabled={submitting || saving}>
          {submitting ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
          {submitting ? "Submitting…" : "Submit for approval"}
        </Button>
      </div>
    </form>
  );
}