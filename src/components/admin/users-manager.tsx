"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Plus,
  PencilLine,
  Power,
  PowerOff,
  RotateCcw,
  Search,
  KeyRound,
  Loader2,
  Copy,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ManagedUser = {
  id: string;
  name: string;
  email: string;
  designation: string | null;
  role: "ORG_ADMIN" | "USER";
  isActive: boolean;
  createdAt: string;
  department: { id: string; name: string; isActive: boolean } | null;
  _count: { authoredMemos: number; assignedSteps: number };
};

type Department = { id: string; name: string; isActive: boolean };

const LIMIT = 20;

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

const emptyForm = {
  name: "",
  email: "",
  designation: "",
  departmentId: "none",
  role: "USER" as "ORG_ADMIN" | "USER",
  isActive: true,
};

export function UsersManager({
  currentAdminId,
  departments,
  initialTotal,
}: {
  currentAdminId: string;
  departments: Department[];
  initialTotal: number;
}) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("all");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ManagedUser | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  const [credential, setCredential] = useState<{
    name: string;
    email: string;
    password: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const totalPages = Math.max(1, Math.ceil(total / LIMIT));

  const load = useCallback(
    async (p: number, opts?: { search?: string; department?: string; role?: string; status?: string }) => {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ page: String(p), limit: String(LIMIT) });
      if ((opts?.search ?? search).trim()) params.set("search", (opts?.search ?? search).trim());
      if ((opts?.department ?? department) !== "all") params.set("department", opts?.department ?? department);
      if ((opts?.role ?? role) !== "all") params.set("role", opts?.role ?? role);
      if ((opts?.status ?? status) !== "all") params.set("status", opts?.status ?? status);
      try {
        const res = await fetch(`/api/admin/users?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error ?? "Unable to load users.");
        setUsers(data.users);
        setTotal(data.meta.total);
        setPage(data.meta.page);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to load users.");
      } finally {
        setLoading(false);
      }
    },
    [search, department, role, status]
  );

  useEffect(() => {
    const timer = setTimeout(() => load(1), 250);
    return () => clearTimeout(timer);
  }, [search, department, role, status, load]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setCreating(true);
  }

  function openEdit(u: ManagedUser) {
    setEditing(u);
    setForm({
      name: u.name,
      email: u.email,
      designation: u.designation ?? "",
      departmentId: u.department?.id ?? "none",
      role: u.role,
      isActive: u.isActive,
    });
    setFormError(null);
    setCreating(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        designation: form.designation || "",
        departmentId: form.departmentId === "none" ? "" : form.departmentId,
        role: form.role,
        isActive: form.isActive,
      };
      if (editing) {
        const res = await fetch(`/api/admin/users/${editing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          setFormError(data?.error ?? "Unable to update user.");
          return;
        }
        toast.success("User updated");
      } else {
        const res = await fetch("/api/admin/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          setFormError(data?.error ?? "Unable to create user.");
          return;
        }
        toast.success("User created");
        if (data.tempPassword) {
          setCredential({
            name: data.user.name,
            email: data.user.email,
            password: data.tempPassword,
          });
        }
      }
      setCreating(false);
      load(page);
    } catch {
      setFormError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(u: ManagedUser) {
    if (u.id === currentAdminId) {
      toast.error("You cannot deactivate your own account.");
      return;
    }
    const next = !u.isActive;
    if (!next && !window.confirm(`Deactivate ${u.name}? They will no longer be able to sign in.`)) return;
    setBusyId(u.id);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: u.name,
          email: u.email,
          designation: u.designation ?? "",
          departmentId: u.department?.id ?? "",
          role: u.role,
          isActive: next,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error ?? "Unable to update user.");
        return;
      }
      load(page);
      toast.success(next ? `${u.name} activated` : `${u.name} deactivated`);
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function resetPassword(u: ManagedUser) {
    if (!window.confirm(`Reset the password for ${u.name}? A new temporary password will be generated.`)) return;
    setBusyId(u.id);
    try {
      const res = await fetch(`/api/admin/users/${u.id}/reset-password`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error ?? "Unable to reset password.");
        return;
      }
      setCredential({ name: u.name, email: u.email, password: data.tempPassword });
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  function resetFilters() {
    setSearch("");
    setDepartment("all");
    setRole("all");
    setStatus("all");
    load(1, { search: "", department: "all", role: "all", status: "all" });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{total} user{total === 1 ? "" : "s"}</p>
        <Button size="sm" onClick={openCreate}>
          <Plus /> New user
        </Button>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search name, email, designation…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={department} onValueChange={setDepartment}>
            <SelectTrigger>
              <SelectValue placeholder="Department" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All departments</SelectItem>
              {departments.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                  {!d.isActive ? " (inactive)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={role} onValueChange={setRole}>
            <SelectTrigger>
              <SelectValue placeholder="Role" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All roles</SelectItem>
              <SelectItem value="ORG_ADMIN">Admins</SelectItem>
              <SelectItem value="USER">Members</SelectItem>
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger>
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="ghost"
            size="sm"
            className="sm:self-start sm:justify-self-end"
            onClick={resetFilters}
          >
            <RotateCcw /> Reset
          </Button>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      <Card>
        <CardContent className="divide-y p-0">
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading users…
            </div>
          ) : users.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">
              No users match. {total > 0 ? "Try adjusting the filters." : "Create your first user."}
            </div>
          ) : (
            users.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar className="size-9">
                    <AvatarFallback>{initials(u.name)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium">{u.name}</p>
                      {u.id === currentAdminId && (
                        <Badge variant="info">You</Badge>
                      )}
                      {!u.isActive && <Badge variant="outline">Inactive</Badge>}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                      {[u.designation, u.department?.name].filter(Boolean).join(" · ") || "No department"}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge variant={u.role === "ORG_ADMIN" ? "default" : "secondary"}>
                    {u.role === "ORG_ADMIN" ? "Admin" : "Member"}
                  </Badge>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(u)}>
                      <PencilLine /> Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => resetPassword(u)}
                      disabled={busyId === u.id || !u.isActive}
                      title={!u.isActive ? "Deactivated users cannot sign in" : undefined}
                    >
                      {busyId === u.id ? <Loader2 className="size-4 animate-spin" /> : <KeyRound />}
                      Reset
                    </Button>
                    <Button
                      variant={u.isActive ? "ghost" : "outline"}
                      size="sm"
                      onClick={() => toggleActive(u)}
                      disabled={busyId === u.id}
                    >
                      {u.isActive ? <Power /> : <PowerOff />}
                      {u.isActive ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => load(page - 1)}
            >
              <ChevronLeft /> Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => load(page + 1)}
            >
              Next <ChevronRight />
            </Button>
          </div>
        </div>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit user" : "New user"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Update this member's details and permissions."
                : "Create a member account. A temporary password is generated automatically."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="u-name">Full name</Label>
              <Input
                id="u-name"
                placeholder="e.g. Samira Islam"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="u-email">Email</Label>
              <Input
                id="u-email"
                type="email"
                placeholder="name@company.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="u-designation">Designation</Label>
              <Input
                id="u-designation"
                placeholder="e.g. Marketing Lead"
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                disabled={saving}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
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
                    <SelectItem value="none">No department</SelectItem>
                    {departments
                      .filter((d) => d.isActive)
                      .map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Role</Label>
                <Select
                  value={form.role}
                  onValueChange={(v) => setForm({ ...form, role: v as "ORG_ADMIN" | "USER" })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="USER">Member</SelectItem>
                    <SelectItem value="ORG_ADMIN">Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={form.isActive}
                onCheckedChange={(v) => setForm({ ...form, isActive: v === true })}
                disabled={saving || (editing?.id === currentAdminId && form.isActive)}
              />
              Account is active (can sign in)
            </label>
            {formError && (
              <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {formError}
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreating(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !form.name.trim() || !form.email.trim()}>
                {saving && <Loader2 className="size-4 animate-spin" />}
                {editing ? "Save changes" : "Create user"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!credential}
        onOpenChange={(o) => {
          if (!o) setCredential(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Temporary credentials</DialogTitle>
            <DialogDescription>
              Share these once with {credential?.name}. They should change the password at
              their next sign-in.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">{credential?.email}</p>
                <p className="font-mono text-base">{credential?.password}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (credential) navigator.clipboard?.writeText(credential.password);
                  toast.success("Password copied");
                }}
              >
                <Copy /> Copy
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCredential(null)}>
              <X /> Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}