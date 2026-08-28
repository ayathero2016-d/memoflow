"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { format } from "date-fns";
import { Search, Inbox, Send, ClipboardCheck, Clock, Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { STATUS_META, PRIORITY_META } from "@/lib/constants";

type ListMemo = {
  id: string;
  referenceNumber: string;
  subject: string;
  priority: "NORMAL" | "HIGH" | "URGENT";
  status: string;
  createdAt: string;
  submittedAt: string | null;
  finalizedAt: string | null;
  author: { id: string; name: string };
  department: { name: string } | null;
  category: { name: string } | null;
  workflowSteps: {
    status: string;
    positionLabel: string;
    assignee: { id: string; name: string };
  }[];
};

type Filters = {
  view: string;
  search: string;
  status: string;
  departmentId: string;
  categoryId: string;
  page: number;
};

const TABS = [
  { value: "inbox", label: "Needs your action", icon: Inbox },
  { value: "all", label: "All memos", icon: Send },
  { value: "mine", label: "My memos", icon: ClipboardCheck },
  { value: "completed", label: "Completed", icon: Clock },
];

export function MemoList({
  initial,
  entities,
  currentUserId,
}: {
  initial: { memos: ListMemo[]; total: number; page: number; pageSize: number };
  entities: {
    departments: { id: string; name: string }[];
    categories: { id: string; name: string }[];
  };
  currentUserId: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [filters, setFilters] = useState<Filters>({
    view: searchParams.get("view") ?? "inbox",
    search: searchParams.get("search") ?? "",
    status: searchParams.get("status") ?? "",
    departmentId: searchParams.get("departmentId") ?? "",
    categoryId: searchParams.get("categoryId") ?? "",
    page: Number(searchParams.get("page")) || 1,
  });

  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const syncUrl = useCallback(
    (f: Filters) => {
      const sp = new URLSearchParams();
      if (f.view && f.view !== "inbox") sp.set("view", f.view);
      if (f.search) sp.set("search", f.search);
      if (f.status) sp.set("status", f.status);
      if (f.departmentId) sp.set("departmentId", f.departmentId);
      if (f.categoryId) sp.set("categoryId", f.categoryId);
      if (f.page > 1) sp.set("page", String(f.page));
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router]
  );

  const fetchList = useCallback(
    async (f: Filters, silent = false) => {
      if (!silent) setLoading(true);
      const sp = new URLSearchParams({
        view: f.view,
        page: String(f.page),
      });
      if (f.search) sp.set("search", f.search);
      if (f.status) sp.set("status", f.status);
      if (f.departmentId) sp.set("departmentId", f.departmentId);
      if (f.categoryId) sp.set("categoryId", f.categoryId);
      try {
        const res = await fetch(`/api/memos?${sp.toString()}`);
        const json = await res.json();
        if (res.ok) {
          setData(json);
        }
      } catch {
        // keep previous data
      } finally {
        if (!silent) setLoading(false);
      }
    },
    []
  );

  const update = (patch: Partial<Filters>, fetchOpt: "now" | "debounced" = "now") => {
    const next = { ...filters, ...patch, page: patch.page ?? 1 };
    setFilters(next);
    syncUrl(next);
    if (fetchOpt === "now") {
      fetchList(next);
    }
  };

  const onSearch = (value: string) => {
    const next = { ...filters, search: value, page: 1 };
    setFilters(next);
    syncUrl(next);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchList(next), 350);
  };

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  const activeAssignee = (steps: ListMemo["workflowSteps"]) =>
    steps.find((s) => s.status === "ACTIVE");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {TABS.map((t) => (
            <button
              key={t.value}
              onClick={() => update({ view: t.value })}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                filters.view === t.value
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <t.icon className="size-4" />
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search subject, body or reference…"
            value={filters.search}
            onChange={(e) => onSearch(e.target.value)}
            className="w-72 pl-9"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={filters.status}
          onValueChange={(v) => update({ status: v === "all" ? "" : v })}
        >
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {Object.entries(STATUS_META).map(([key, meta]) => (
              <SelectItem key={key} value={key}>
                {meta.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.departmentId}
          onValueChange={(v) => update({ departmentId: v === "all" ? "" : v })}
        >
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Department" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All departments</SelectItem>
            {entities.departments.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.categoryId}
          onValueChange={(v) => update({ categoryId: v === "all" ? "" : v })}
        >
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {entities.categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {loading && <Loader2 className="ml-auto size-4 animate-spin text-muted-foreground" />}
      </div>

      {data.memos.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-2 py-16 text-center">
          <p className="text-sm font-medium">No memos found</p>
          <p className="text-sm text-muted-foreground">Try adjusting your search or filters.</p>
        </Card>
      ) : (
        <ul className="space-y-2">
          {data.memos.map((m) => {
            const active = activeAssignee(m.workflowSteps);
            const meta = STATUS_META[m.status as keyof typeof STATUS_META] ?? {
              label: m.status,
              variant: "outline",
            };
            return (
              <li key={m.id}>
                <Link
                  href={`/memos/${m.id}`}
                  className="block rounded-lg border bg-card p-4 transition-colors hover:bg-muted/40"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        {m.referenceNumber}
                      </span>
                      <Badge variant={meta.variant as "default" | "outline" | "secondary" | "destructive" | "success"}>
                        {meta.label}
                      </Badge>
                      <Badge variant={PRIORITY_META[m.priority].variant}>
                        {PRIORITY_META[m.priority].label}
                      </Badge>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {format(
                        new Date(m.finalizedAt ?? m.submittedAt ?? m.createdAt),
                        "MMM d, yyyy"
                      )}
                    </span>
                  </div>
                  <p className="mt-1.5 truncate font-medium">{m.subject}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span>{m.author.name}</span>
                    {m.department && <span>· {m.department.name}</span>}
                    {m.category && <span>· {m.category.name}</span>
                    }
                    {active && (
                      <span>
                        · Waiting on{" "}
                        <span className="font-medium text-amber-700">
                          {active.assignee.name}
                        </span>{" "}
                        ({active.positionLabel})
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {data.total > data.pageSize && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Page {data.page} of {totalPages} · {data.total} memo{data.total === 1 ? "" : "s"}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={data.page <= 1 || loading}
              onClick={() => update({ page: data.page - 1 })}
            >
              <ChevronLeft className="size-4" /> Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={data.page >= totalPages || loading}
              onClick={() => update({ page: data.page + 1 })}
            >
              Next <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}