"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { Plus, Loader2, ShieldOff, ShieldCheck, CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Person = { id: string; name: string; designation: string | null };
type Delegation = {
  id: string;
  delegatingUserId: string;
  delegateUserId: string;
  startDate: string;
  endDate: string;
  reason: string | null;
  status: "ACTIVE" | "ENDED";
  createdAt: string;
  delegate?: Person;
  delegator?: Person;
};

export function DelegationsManager({
  made,
  received,
  candidates,
  now,
}: {
  made: Delegation[];
  received: Delegation[];
  candidates: Person[];
  now: string;
}) {
  const router = useRouter();
  const [delegateUserId, setDelegateUserId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState(made);

  const activeMade = useMemo(
    () => items.filter((d) => d.status === "ACTIVE" && new Date(d.endDate) >= new Date(now)),
    [items, now]
  );
  const pastMade = useMemo(
    () => items.filter((d) => !activeMade.includes(d)),
    [items, activeMade]
  );

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!delegateUserId || !startDate || !endDate) {
      toast.error("Choose a delegate and dates.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/delegations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          delegateUserId,
          startDate: new Date(startDate).toISOString(),
          endDate: new Date(endDate).toISOString(),
          reason: reason.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error ?? "Could not create the delegation.");
        return;
      }
      toast.success("Delegation created");
      setDelegateUserId("");setStartDate("");setEndDate("");setReason("");
      router.refresh();
    } catch {
      toast.error("Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function endDelegation(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/delegations/${id}/end`, { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        toast.error(data?.error ?? "Could not end the delegation.");
        return;
      }
      toast.success("Delegation ended");
      router.refresh();
    } catch {
      toast.error("Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4" /> Active — authority I&apos;ve given
            </CardTitle>
          </CardHeader>
          <CardContent>
            {activeMade.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No active delegations. Create one using the form.
              </p>
            ) : (
              <ul className="divide-y rounded-md border">
                {activeMade.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {d.delegate?.name}
                        {d.delegate?.designation ? ` · ${d.delegate.designation}` : ""}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {format(new Date(d.startDate), "MMM d")} –{" "}
                        {format(new Date(d.endDate), "MMM d, yyyy")}
                        {d.reason ? ` · ${d.reason}` : ""}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => endDelegation(d.id)}
                      disabled={busy}
                      className="shrink-0"
                    >
                      <ShieldOff className="size-4" /> End now
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="size-4" /> History
            </CardTitle>
          </CardHeader>
          <CardContent>
            {pastMade.length === 0 ? (
              <p className="text-sm text-muted-foreground">No past delegations.</p>
            ) : (
              <ul className="divide-y rounded-md border">
                {pastMade.map((d) => (
                  <li key={d.id} className="flex items-center justify-between px-3 py-2">
                    <p className="text-sm">
                      {d.delegate?.name}{" "}
                      <span className="text-muted-foreground">
                        · {format(new Date(d.startDate), "MMM d")} –{" "}
                        {format(new Date(d.endDate), "MMM d, yyyy")}
                      </span>
                    </p>
                    <Badge variant={d.status === "ACTIVE" ? "default" : "secondary"}>
                      {d.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {received.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4" /> Delegated to me
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {received.map((d) => (
                  <li
                    key={d.id}
                    className="flex items-center justify-between rounded-md border px-3 py-2"
                  >
                    <p className="text-sm">
                      <span className="font-medium">{d.delegator?.name}</span>{" "}
                      <span className="text-muted-foreground">
                        granted you approval authority until{" "}
                        {format(new Date(d.endDate), "MMM d, yyyy")}
                      </span>
                    </p>
                    <Badge variant="warning">Active</Badge>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>

      <form onSubmit={create} className="h-fit space-y-4 rounded-lg border bg-card p-4">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Plus className="size-4" /> New delegation
        </h2>
        <div className="space-y-2">
          <Label>Delegate</Label>
          <Select value={delegateUserId} onValueChange={setDelegateUserId}>
            <SelectTrigger>
              <SelectValue placeholder="Choose a colleague" />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                  {c.designation ? ` — ${c.designation}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label>Starts</Label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Ends</Label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </div>
        <div className="space-y-2">
          <Label>Reason (optional)</Label>
          <Textarea
            rows={3}
            placeholder="e.g. Out of office Aug 10–14"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : null}
          Create delegation
        </Button>
        <p className="text-xs text-muted-foreground">
          While active, the delegate can approve, reject or request changes on memos assigned
          to you.
        </p>
      </form>
    </div>
  );
}