"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Plus,
  Loader2,
  Pencil,
  Power,
  PowerOff,
  ArrowUp,
  ArrowDown,
  Trash2,
  GitBranch,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Position = { id: string; orderIndex: number; positionLabel: string };
type Template = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  positions: Position[];
};

export function WorkflowTemplatesManager({ templates }: { templates: Template[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Template | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [positions, setPositions] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  function openCreate() {
    setEditing(null);
    setName("");
    setDescription("");
    setPositions(["Department Head"]);
    setOpen(true);
  }

  function openEdit(t: Template) {
    setEditing(t);
    setName(t.name);
    setDescription(t.description ?? "");
    setPositions(t.positions.map((p) => p.positionLabel));
    setOpen(true);
  }

  function move(idx: number, delta: number) {
    const target = idx + delta;
    if (target < 0 || target >= positions.length) return;
    setPositions((prev) => {
      const next = [...prev];
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      return next;
    });
  }

  async function save() {
    if (name.trim().length < 3) {
      toast.error("Enter a workflow name.");
      return;
    }
    const labels = positions.map((p) => p.trim()).filter(Boolean);
    if (labels.length === 0) {
      toast.error("Add at least one approval position.");
      return;
    }
    const payload = {
      name: name.trim(),
      description: description.trim() || null,
      positions: labels.map((label, i) => ({ orderIndex: i, positionLabel: label })),
    };
    setBusy(true);
    try {
      const path = editing
        ? `/api/admin/workflow-templates/${editing.id}`
        : "/api/admin/workflow-templates";
      const res = await fetch(path, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error ?? "Could not save the workflow.");
        return;
      }
      toast.success(editing ? "Workflow updated" : "Workflow created");
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(t: Template) {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/workflow-templates/${t.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !t.isActive }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        toast.error(data?.error ?? "Could not update the workflow.");
        return;
      }
      toast.success(t.isActive ? "Workflow deactivated" : "Workflow reactivated");
      router.refresh();
    } catch {
      toast.error("Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{templates.length} templates</p>
        <Button onClick={openCreate} size="sm">
          <Plus className="size-4" /> New workflow
        </Button>
      </div>

      {templates.length === 0 ? (
        <Card className="py-16 text-center text-sm text-muted-foreground">
          No workflows yet. Create one to start submitting memos.
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {templates.map((t) => (
            <li key={t.id}>
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{t.name}</p>
                        {!t.isActive && <Badge variant="secondary">Deactivated</Badge>}
                      </div>
                      {t.description && (
                        <p className="mt-0.5 text-sm text-muted-foreground">{t.description}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button variant="outline" size="sm" onClick={() => openEdit(t)}>
                        <Pencil className="size-4" />
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => toggle(t)} disabled={busy}>
                        {t.isActive ? (
                          <PowerOff className="size-4" />
                        ) : (
                          <Power className="size-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                  <Separator className="my-3" />
                  <ol className="space-y-1">
                    {t.positions.map((p, i) => (
                      <li key={p.id} className="flex items-center gap-2 text-sm">
                        <Badge variant="outline" className="w-6 shrink-0 justify-center">
                          {i + 1}
                        </Badge>
                        <span className="truncate">{p.positionLabel}</span>
                      </li>
                    ))}
                  </ol>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit workflow" : "New workflow"}</DialogTitle>
            <DialogDescription>
              Positions are resolved to users by designation at submission time.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Standard Approval Chain" />
            </div>
            <div className="space-y-2">
              <Label>Description (optional)</Label>
              <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Approval positions</Label>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  onClick={() => setPositions((p) => [...p, ""])}
                >
                  <Plus className="size-4" /> Add position
                </Button>
              </div>
              <div className="space-y-2">
                {positions.map((p, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Badge variant="outline" className="w-7 shrink-0 justify-center">
                      {i + 1}
                    </Badge>
                    <Input
                      value={p}
                      onChange={(e) =>
                        setPositions((prev) => prev.map((x, xi) => (xi === i ? e.target.value : x)))
                      }
                      placeholder="e.g. Finance Manager"
                    />
                    <Button variant="outline" size="sm" onClick={() => move(i, -1)} disabled={i === 0}>
                      <ArrowUp className="size-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => move(i, 1)}
                      disabled={i === positions.length - 1}
                    >
                      <ArrowDown className="size-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive"
                      onClick={() => setPositions((prev) => prev.filter((_, xi) => xi !== i))}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <GitBranch className="size-3" /> The first position receives the memo on submission.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" />}
              {editing ? "Save changes" : "Create workflow"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}