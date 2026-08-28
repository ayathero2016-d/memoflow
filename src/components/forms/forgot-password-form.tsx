"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";

export function ForgotPasswordForm() {
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ orgSlug: "", email: "" });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.orgSlug.trim() || !form.email.trim()) {
      setError("Organization and email are required.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      // Always show the same success message to avoid user enumeration.
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        console.error("Forgot password request failed", res.status);
      }
      setDevResetUrl(typeof data?.devResetUrl === "string" ? data.devResetUrl : null);
      setSent(true);
    } catch {
      setSent(true);
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="w-full max-w-md space-y-4">
        <div className="space-y-2 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Check your email</h1>
          <p className="text-sm text-muted-foreground">
            If an account matches, a password reset link has been sent. The link
            expires in 1 hour.
          </p>
        </div>
        {devResetUrl && <div className="space-y-3 rounded-xl border p-4 text-sm">
          <p className="text-muted-foreground">
            In development, the reset link is printed to the server console and
            shown below for convenience.
          </p>
          <div className="rounded-md bg-muted p-3 font-mono text-xs break-all">
            {devResetUrl}
          </div>
        </div>}
        <a href="/login" className="block text-center text-sm text-primary hover:underline">
          Back to sign in
        </a>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Forgot password</h1>
        <p className="text-sm text-muted-foreground">
          Enter your organization and email and we&apos;ll send a reset link.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border bg-card p-6 shadow-sm">
        <div className="space-y-2">
          <Label htmlFor="orgSlug">Organization</Label>
          <Input
            id="orgSlug"
            placeholder="e.g. acme"
            value={form.orgSlug}
            onChange={(e) => setForm({ ...form, orgSlug: e.target.value })}
            disabled={loading}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            disabled={loading}
          />
        </div>

        {error && (
          <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}

        <Button type="submit" className="w-full" disabled={loading}>
          {loading && <Loader2 className="size-4 animate-spin" />}
          {loading ? "Sending…" : "Send reset link"}
        </Button>
      </form>

      <a href="/login" className="block text-center text-sm text-primary hover:underline">
        Back to sign in
      </a>
    </div>
  );
}
