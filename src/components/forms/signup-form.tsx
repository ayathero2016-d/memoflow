"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function SignupForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    organizationName: "",
    orgSlug: "",
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not create your organization.");
        return;
      }
      router.push(`/login?org=${encodeURIComponent(payload.orgSlug)}&registered=1`);
    } catch {
      setError("Could not reach the service. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md space-y-6">
      <div className="space-y-2 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground text-lg font-bold">
          M
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">Create your MemoFlow workspace</h1>
        <p className="text-sm text-muted-foreground">Set up your organization and its first administrator account.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border bg-card p-6 shadow-sm">
        <div className="space-y-2">
          <Label htmlFor="organizationName">Organization name</Label>
          <Input id="organizationName" value={form.organizationName} onChange={(e) => update("organizationName", e.target.value)} disabled={loading} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="orgSlug">Organization identifier</Label>
          <Input id="orgSlug" placeholder="e.g. northsouth" autoCapitalize="none" value={form.orgSlug} onChange={(e) => update("orgSlug", e.target.value.toLowerCase())} disabled={loading} required />
          <p className="text-xs text-muted-foreground">Use lowercase letters, numbers, and hyphens. Your team will use this to sign in.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="name">Your name</Label>
          <Input id="name" autoComplete="name" value={form.name} onChange={(e) => update("name", e.target.value)} disabled={loading} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" placeholder="you@organization.com" value={form.email} onChange={(e) => update("email", e.target.value)} disabled={loading} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" autoComplete="new-password" value={form.password} onChange={(e) => update("password", e.target.value)} disabled={loading} required />
          <p className="text-xs text-muted-foreground">At least 8 characters, including uppercase, lowercase, number, and symbol.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirmPassword">Confirm password</Label>
          <Input id="confirmPassword" type="password" autoComplete="new-password" value={form.confirmPassword} onChange={(e) => update("confirmPassword", e.target.value)} disabled={loading} required />
        </div>
        {error && <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
        <Button type="submit" className="w-full" disabled={loading}>
          {loading && <Loader2 className="size-4 animate-spin" />}
          {loading ? "Creating workspace…" : "Create workspace"}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Already have a workspace? <a href="/login" className="font-medium text-primary hover:underline">Sign in</a>
      </p>
    </div>
  );
}
