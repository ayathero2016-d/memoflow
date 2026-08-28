"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { format } from "date-fns";
import { Loader2, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Entry = {
  id: string;
  eventType: string;
  description: string;
  targetEntity: string | null;
  targetEntityId: string | null;
  createdAt: string;
  actor: { id: string; name: string } | null;
};

export function AuditManager({
  initial,
  users,
  eventTypes,
}: {
  initial: { entries: Entry[]; total: number; page: number; pageSize: number };
  users: { id: string; name: string }[];
  eventTypes: { value: string; label: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [data, setData] = useState(initial);
  const [search, setSearch] = useState(searchParams.get("search") ?? "");
  const [eventType, setEventType] = useState(searchParams.get("eventType") ?? "");
  const [actorId, setActorId] = useState(searchParams.get("actorId") ?? "");
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const syncUrl = useCallback(
    (s: string, et: string, ai: string, p: number) => {
      const sp = new URLSearchParams();
      if (s) sp.set("search", s);
      if (et) sp.set("eventType", et);
      if (ai) sp.set("actorId", ai);
      if (p > 1) sp.set("page", String(p));
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router]
  );

  const fetchData = useCallback(
    async (s: string, et: string, ai: string, p: number) => {
      setLoading(true);
      const sp = new URLSearchParams({ page: String(p) });
      if (s) sp.set("search", s);
      if (et) sp.set("eventType", et);
      if (ai) sp.set("actorId", ai);
      try {
        const res = await fetch(`/api/admin/audit?${sp.toString()}`);
        if (res.ok) setData(await res.json());
      } catch {
        // keep previous
      } finally {
        setLoading(false);
      }
    },
    []
  );

  function update(s: string, et: string, ai: string, p: number) {
    setSearch(s);
    setEventType(et);
    setActorId(ai);
    syncUrl(s, et, ai, p);
    fetchData(s, et, ai, p);
  }

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search description, entity…"
            className="w-64 pl-9"
            value={search}
            onChange={(e) => {
              const v = e.target.value;
              setSearch(v);
              if (debounceRef.current) clearTimeout(debounceRef.current);
              debounceRef.current = setTimeout(() => {
                syncUrl(v, eventType, actorId, 1);
                fetchData(v, eventType, actorId, 1);
              }, 350);
            }}
          />
        </div>
        <Select value={eventType} onValueChange={(v) => update(search, v === "all" ? "" : v, actorId, 1)}>
          <SelectTrigger className="w-52">
            <SelectValue placeholder="Event type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All event types</SelectItem>
            {eventTypes.map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={actorId} onValueChange={(v) => update(search, eventType, v === "all" ? "" : v, 1)}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Actor" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All users</SelectItem>
            {users.map((u) => (
              <SelectItem key={u.id} value={u.id}>
                {u.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {loading && (
          <Loader2 className="ml-auto size-4 animate-spin text-muted-foreground" />
        )}
      </div>

      {data.entries.length === 0 ? (
        <Card className="py-16 text-center text-sm text-muted-foreground">
          No audit entries match your filters.
        </Card>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {data.entries.map((e) => {
            return (
              <li key={e.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm">
                    <span className="font-medium">{e.actor?.name ?? "System"}</span>{" "}
                    <span className="text-muted-foreground">{e.description}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {e.eventType}
                    {e.targetEntity ? ` · ${e.targetEntity}` : ""}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(e.createdAt), "MMM d, yyyy")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(e.createdAt), "HH:mm:ss")}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {data.total > data.pageSize && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Page {data.page} of {totalPages} · {data.total} entries
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={data.page <= 1 || loading}
              onClick={() => update(search, eventType, actorId, data.page - 1)}
            >
              <ChevronLeft className="size-4" /> Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={data.page >= totalPages || loading}
              onClick={() => update(search, eventType, actorId, data.page + 1)}
            >
              Next <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Audit entries are immutable — append-only records keyed to the organization.
      </p>
    </div>
  );
}