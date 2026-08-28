"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Plus, PencilLine, Power, PowerOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Department = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  _count: { users: number; memos: number };
};

export function DepartmentsManager({ initial }: { initial: Department[] }) {
  const [departments, setDepartments] = useState<Department[]>(initial);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", description: "" });

  function openCreate() {
    setEditing(null);
    setForm({ name: "", description: "" });
    setError(null);
    setOpen(true);
  }

  function openEdit(d: Department) {
    setEditing(d);
    setForm({ name: d.name, description: d.description ?? "" });
    setError(null);
    setOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      if (editing) {
        const res = await fetch(`/api/admin/departments/${editing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data?.error ?? "Unable to update department.");
          return;
        }
        setDepartments((prev) =>
          prev.map((d) => (d.id === editing.id ? { ...d, ...data.department } : d))
        );
        toast.success("Department updated");
      } else {
        const res = await fetch("/api/admin/departments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data?.error ?? "Unable to create department.");
          return;
        }
        setDepartments((prev) => [
          ...prev,
          { ...data.department, _count: { users: 0, memos: 0 } },
        ]);
        toast.success("Department created");
      }
      setOpen(false);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(d: Department) {
    const next = !d.isActive;
    if (!next && !window.confirm(`Deactivate the “${d.name}” department?`)) return;
    setTogglingId(d.id);
    try {
      const res = await fetch(`/api/admin/departments/${d.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: next }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error ?? "Unable to update department.");
        return;
      }
      setDepartments((prev) =>
        prev.map((x) => (x.id === d.id ? { ...x, isActive: next } : x))
      );
      toast.success(next ? "Department reactivated" : "Department deactivated");
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {departments.length} department{departments.length === 1 ? "" : "s"}
        </p>
        <Button size="sm" onClick={openCreate}>
          <Plus /> New department
        </Button>
      </div>

      <Card>
        <CardContent className="divide-y p-0">
          {departments.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">
              No departments yet. Create one to organize your members.
            </div>
          ) : (
            departments.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-medium">{d.name}</p>
                    {!d.isActive && <Badge variant="outline">Inactive</Badge>}
                  </div>
                  {d.description && (
                    <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                      {d.description}
                    </p>
                  )}
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {d._count.users} member{d._count.users === 1 ? "" : "s"} · {d._count.memos}{" "}
                    memo{d._count.memos === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button variant="ghost" size="sm" onClick={() => openEdit(d)}>
                    <PencilLine /> Edit
                  </Button>
                  <Button
                    variant={d.isActive ? "ghost" : "outline"}
                    size="sm"
                    onClick={() => toggleActive(d)}
                    disabled={togglingId === d.id}
                  >
                    {togglingId === d.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : d.isActive ? (
                      <>
                        <Power /> Deactivate
                      </>
                    ) : (
                      <>
                        <PowerOff /> Reactivate
                      </>
                    )}
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit department" : "New department"}</DialogTitle>
            <DialogDescription>
              Departments group your members. Deactivated departments are hidden from new
              selections but keep their history.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="dept-name">Name</Label>
              <Input
                id="dept-name"
                placeholder="e.g. Marketing"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dept-desc">Description (optional)</Label>
              <Textarea
                id="dept-desc"
                placeholder="What does this department do?"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                disabled={saving}
                rows={3}
              />
            </div>
            {error && (
              <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !form.name.trim()}>
                {saving && <Loader2 className="size-4 animate-spin" />}
                {editing ? "Save changes" : "Create department"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}