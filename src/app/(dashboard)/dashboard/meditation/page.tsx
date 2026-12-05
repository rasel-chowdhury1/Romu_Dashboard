"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Search,
  Plus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Check,
  RotateCw,
} from "lucide-react";
import { CategoryBadge } from "@/components/romu/category-badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { PlacementBadge } from "@/components/romu/placement-badge";
import { BulkActionBar } from "@/components/romu/bulk-action-bar";
import { LoadingScreen } from "@/components/layout/loading-screen";
import { useApiQuery } from "@/hooks/use-api-query";
import { categoriesApi } from "@/lib/api/categories";
import { practicesApi } from "@/lib/api/practices";
import { errorMessage, toastApiError } from "@/lib/api/errors";
import { formatRelativeTime } from "@/lib/format-relative-time";
import {
  fallbackGradient,
  fallbackIconTheme,
  formatDuration,
  formatSessionLengths,
  placementLabel,
  skipReasonLabel,
} from "@/lib/practice-format";
import { cn } from "@/lib/utils";
import type {
  BulkAction,
  BulkResult,
  BulkSkipReason,
  PracticeStatusFilter,
  PracticeType,
  StudioBreathingRow,
  StudioMeditationRow,
} from "@/types/api";

// ---- URL state: ?tab=breathing&q=…&category=<id>&status=draft&page=2 ----
// Defaults are left out. Values are sanitized here because the API answers
// 400 to an unknown status, a malformed categoryId or a page outside 1–10000.

const STATUS_FILTERS: PracticeStatusFilter[] = ["all", "published", "draft"];
const OBJECT_ID = /^[a-f0-9]{24}$/i;
const SEARCH_MAX = 100;
const PAGE_MAX = 10_000;
const SEARCH_DELAY_MS = 300;

interface ListState {
  tab: PracticeType;
  q: string;
  category: string; // "" = all categories (meditation only)
  status: PracticeStatusFilter;
  page: number;
}

function readState(params: URLSearchParams): ListState {
  const tab: PracticeType = params.get("tab") === "breathing" ? "breathing" : "meditation";
  const rawStatus = params.get("status") as PracticeStatusFilter | null;
  const rawCategory = params.get("category") ?? "";
  const rawPage = Number(params.get("page"));
  return {
    tab,
    q: (params.get("q") ?? "").trim().slice(0, SEARCH_MAX),
    category: tab === "meditation" && OBJECT_ID.test(rawCategory) ? rawCategory : "",
    status: rawStatus && STATUS_FILTERS.includes(rawStatus) ? rawStatus : "all",
    page: Number.isInteger(rawPage) && rawPage >= 1 ? Math.min(rawPage, PAGE_MAX) : 1,
  };
}

function toQueryString(s: ListState): string {
  const params = new URLSearchParams();
  if (s.tab !== "meditation") params.set("tab", s.tab);
  if (s.q) params.set("q", s.q);
  if (s.category) params.set("category", s.category);
  if (s.status !== "all") params.set("status", s.status);
  if (s.page > 1) params.set("page", String(s.page));
  return params.toString();
}

// 1 … 4 5 6 … 12
function pageItems(current: number, total: number): (number | "gap")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const from = Math.max(2, Math.min(current - 1, total - 4));
  const to = Math.min(total - 1, Math.max(current + 1, 5));
  const items: (number | "gap")[] = [1];
  if (from > 2) items.push("gap");
  for (let p = from; p <= to; p++) items.push(p);
  if (to < total - 1) items.push("gap");
  items.push(total);
  return items;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const BULK_DONE: Record<BulkAction, { done: string; notDone: string }> = {
  publish: { done: "Published", notDone: "not published" },
  unpublish: { done: "Unpublished", notDone: "not unpublished" },
  delete: { done: "Deleted", notDone: "not deleted" },
};

// "Published 3 practices", then a warning for the skipped rows grouped by
// reason: "2 not published · “TEST A”, “TEST B”: needs audio".
function announceBulkResult(result: BulkResult, titles: Map<string, string>) {
  const words = BULK_DONE[result.action];
  if (result.updated.length) {
    toast.success(`${words.done} ${plural(result.updated.length, "practice", "practices")}`);
  }
  if (!result.skipped.length) return;

  const groups = new Map<BulkSkipReason, string[]>();
  for (const { id, reason } of result.skipped) {
    const title = titles.get(id);
    groups.set(reason, [...(groups.get(reason) ?? []), title ? `“${title}”` : "1 practice"]);
  }
  const details = [...groups].map(([reason, names]) => `${names.join(", ")}: ${skipReasonLabel(reason)}`);
  toast.warning(`${result.skipped.length} ${words.notDone}`, { description: details.join(" · ") });
}

export default function MeditationAndBreathingPage() {
  // useSearchParams needs a Suspense boundary in Next 16.
  return (
    <Suspense fallback={<LoadingScreen />}>
      <PracticeListPage />
    </Suspense>
  );
}

function PracticeListPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentQuery = searchParams.toString();
  const state = useMemo(() => readState(new URLSearchParams(currentQuery)), [currentQuery]);
  const { tab, q, category, status, page } = state;

  const navigate = useCallback(
    (patch: Partial<ListState>, mode: "push" | "replace" = "push") => {
      const qs = toQueryString({ ...readState(new URLSearchParams(currentQuery)), ...patch });
      const href = qs ? `${pathname}?${qs}` : pathname;
      if (mode === "push") router.push(href, { scroll: false });
      else router.replace(href, { scroll: false });
    },
    [currentQuery, pathname, router]
  );

  // A bad or non-canonical URL is replaced once by its sanitized form.
  useEffect(() => {
    const canonical = toQueryString(state);
    if (canonical !== currentQuery) router.replace(canonical ? `${pathname}?${canonical}` : pathname, { scroll: false });
  }, [state, currentQuery, pathname, router]);

  // ---- Search: local input, pushed to ?q after a pause ----
  const [searchInput, setSearchInput] = useState(q);
  const [syncedQ, setSyncedQ] = useState(q);
  if (q !== syncedQ) {
    // ?q changed from outside the box (back/forward, tab switch, clear filters)
    setSyncedQ(q);
    setSearchInput(q);
  }
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The timer fires after later renders: it must use the URL as it is then
  // (a filter may have been clicked meanwhile), not the one it was set in.
  const latest = useRef({ q, navigate });
  useEffect(() => {
    latest.current = { q, navigate };
  });
  useEffect(() => {
    const timer = searchTimer;
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const onSearchChange = (value: string) => {
    setSearchInput(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      const next = value.trim().slice(0, SEARCH_MAX);
      if (next === latest.current.q) return;
      setSyncedQ(next); // ours: don't overwrite what's being typed
      latest.current.navigate({ q: next, page: 1 }, "replace");
    }, SEARCH_DELAY_MS);
  };

  const cancelPendingSearch = () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
  };

  const switchTab = (next: PracticeType) => {
    if (next === tab) return;
    cancelPendingSearch();
    navigate({ tab: next, q: "", category: "", page: 1 });
  };

  const clearFilters = () => {
    cancelPendingSearch();
    navigate({ q: "", category: "", status: "all", page: 1 });
  };

  // ---- Data ----
  const queryKey = toQueryString(state);
  const list = useApiQuery(
    async (signal) => ({
      key: queryKey,
      tab,
      ...(await practicesApi.list(
        { type: tab, search: q, categoryId: category || undefined, status, page },
        signal
      )),
    }),
    [queryKey]
  );
  const categories = useApiQuery((signal) => categoriesApi.list(signal));

  const data = list.data;
  const current = data?.key === queryKey ? data : undefined;
  // Rows of the other tab must never show in this table: skeleton instead.
  const sameTab = data?.tab === tab ? data : undefined;
  const counts = data?.counts;
  const meta = sameTab?.meta;
  const totalPage = meta?.totalPage ?? 0;

  // A category that no longer exists (deleted) is dropped from the URL.
  const categoryList = categories.data;
  const unknownCategory = !!category && !!categoryList && !categoryList.some((c) => c.id === category);
  useEffect(() => {
    if (unknownCategory) navigate({ category: "", page: 1 }, "replace");
  }, [unknownCategory, navigate]);

  // Past the last page (e.g. an edited URL, or rows deleted elsewhere).
  const pageOverflow = current ? (current.meta.total === 0 ? page > 1 : page > current.meta.totalPage) : false;
  const lastPage = current ? Math.max(1, current.meta.totalPage) : 1;
  useEffect(() => {
    if (pageOverflow) navigate({ page: lastPage }, "replace");
  }, [pageOverflow, lastPage, navigate]);

  // ---- Selection: real ids on this page only; cleared when the query changes ----
  const [selection, setSelection] = useState<{ key: string; ids: string[] }>({ key: queryKey, ids: [] });
  const selectedIds = selection.key === queryKey ? selection.ids : [];
  const setSelectedIds = (ids: string[]) => setSelection({ key: queryKey, ids });

  const meditationRows = (sameTab?.practices ?? []).filter((p): p is StudioMeditationRow => p.type === "meditation");
  const breathingRows = (sameTab?.practices ?? []).filter((p): p is StudioBreathingRow => p.type === "breathing");
  const rowIds = (tab === "meditation" ? meditationRows : breathingRows).map((r) => r.id);

  const handleToggleSelect = (id: string) =>
    setSelectedIds(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  const allSelected = rowIds.length > 0 && rowIds.every((id) => selectedIds.includes(id));
  const handleToggleSelectAll = () => setSelectedIds(allSelected ? [] : rowIds);

  // ---- Bulk actions (P6): one request for the selected rows of this page ----
  const [bulkBusy, setBulkBusy] = useState<BulkAction | null>(null);
  // The delete confirmation belongs to the selection it was opened for: any
  // change to the selection (or a query change that hides it) closes it.
  const [confirmFor, setConfirmFor] = useState<typeof selection | null>(null);
  const confirmDelete = confirmFor === selection && selectedIds.length > 0;

  const runBulk = async (action: BulkAction) => {
    const ids = selectedIds;
    if (!ids.length || bulkBusy) return;
    // Titles now, for the skipped-rows message after the refetch.
    const titles = new Map((sameTab?.practices ?? []).map((p) => [p.id, p.title]));
    setBulkBusy(action);
    try {
      const result = await practicesApi.bulk(action, ids);
      announceBulkResult(result, titles);
      setConfirmFor(null);
      setSelectedIds([]);
    } catch (err) {
      // One transaction: on an error nothing changed, so the selection stays.
      toastApiError(err);
    } finally {
      setBulkBusy(null);
      list.refetch();
    }
  };

  // ---- Category dropdown ----
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const categoryLabel = !category
    ? "All categories"
    : (categoryList?.find((c) => c.id === category)?.name ?? "Category…");

  const showSkeleton = !sameTab && !list.error;
  const isRefreshing = list.isLoading && !!sameTab;
  const hasFilters = !!q || !!category || status !== "all";
  const rowCount = rowIds.length;
  const from = meta && meta.total > 0 ? (meta.page - 1) * meta.limit + 1 : 0;
  const to = meta ? from + rowCount - (rowCount > 0 ? 1 : 0) : 0;

  const tabButton = (value: PracticeType, label: string, count: number | undefined) => (
    <button
      type="button"
      onClick={() => switchTab(value)}
      className={cn(
        "pb-3 text-sm font-semibold transition-colors flex items-center gap-2 relative cursor-pointer",
        tab === value
          ? "text-stone-900 border-b-2 border-[#D4704B] -mb-[1px]"
          : "text-stone-400 hover:text-stone-700"
      )}
    >
      <span>{label}</span>
      <span className="text-xs font-medium text-stone-400">{count ?? "—"}</span>
    </button>
  );

  const checkboxHeader = (
    <th className="py-3 px-4 w-10 text-center">
      <input
        type="checkbox"
        checked={allSelected}
        disabled={rowCount === 0 || !!bulkBusy}
        onChange={handleToggleSelectAll}
        aria-label="Select all on this page"
        className="size-4 accent-[#22201E] rounded cursor-pointer disabled:cursor-default"
      />
    </th>
  );

  const rowCheckbox = (id: string, title: string) => (
    <td className="py-3.5 px-4 text-center">
      <input
        type="checkbox"
        checked={selectedIds.includes(id)}
        disabled={!!bulkBusy}
        onChange={() => handleToggleSelect(id)}
        aria-label={`Select ${title}`}
        className="size-4 accent-[#22201E] rounded cursor-pointer disabled:cursor-default"
      />
    </td>
  );

  const rowActions = (
    <td className="py-3.5 px-4 text-right whitespace-nowrap">
      <button
        type="button"
        className="p-1 rounded-md text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
      >
        <MoreHorizontal className="size-4" />
      </button>
    </td>
  );

  const statusCell = (row: { status: "published" | "draft" }) => (
    <td className="py-3.5 px-4 whitespace-nowrap">
      <StatusBadge status={row.status}>{row.status === "published" ? "Published" : "Draft"}</StatusBadge>
    </td>
  );

  const placementCell = (row: StudioMeditationRow | StudioBreathingRow) => (
    <td className="py-3.5 px-4 whitespace-nowrap">
      <PlacementBadge placement={placementLabel(row.placement)} />
    </td>
  );

  const updatedCell = (row: StudioMeditationRow | StudioBreathingRow) => (
    <td
      className="py-3.5 px-4 whitespace-nowrap text-xs text-stone-400"
      title={row.updatedAt ? new Date(row.updatedAt).toLocaleString() : undefined}
    >
      {row.updatedAt ? formatRelativeTime(row.updatedAt) : "—"}
    </td>
  );

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* 1. Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold tracking-wider text-stone-400">
            Content / Meditation & Breathing
          </span>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-stone-900 mt-0.5">
            Meditation & Breathing
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            {counts ? (
              <>
                {plural(counts.meditations, "meditation", "meditations")}
                <span className="mx-1">·</span>
                {plural(counts.breathing, "breathing exercise", "breathing exercises")}
                <span className="mx-1">·</span>
                {counts.published} published
              </>
            ) : (
              <span className="inline-block h-4 w-64 rounded bg-stone-200/70 animate-pulse align-middle" />
            )}
          </p>
        </div>

        {/* Top Right Action Button (create flow comes with P2–P5) */}
        <div>
          {tab === "meditation" ? (
            <Link
              href="/dashboard/meditation/edit/1"
              className="inline-flex items-center gap-1.5 bg-[#22201E] text-white px-4 py-2 rounded-full text-xs font-medium hover:bg-[#33302C] transition-colors shadow-2xs cursor-pointer"
            >
              <Plus className="size-3.5" />
              New meditation
            </Link>
          ) : (
            <Link
              href="/dashboard/breathing/edit/b1"
              className="inline-flex items-center gap-1.5 bg-[#22201E] text-white px-4 py-2 rounded-full text-xs font-medium hover:bg-[#33302C] transition-colors shadow-2xs cursor-pointer"
            >
              <Plus className="size-3.5" />
              New breathing exercise
            </Link>
          )}
        </div>
      </div>

      {/* 2. Navigation Tabs */}
      <div className="border-b border-[#EAE5DD] flex items-center gap-8">
        {tabButton("meditation", "Meditation", counts?.meditations)}
        {tabButton("breathing", "Breathing", counts?.breathing)}
      </div>

      {/* 3. Search and Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Left: Search input */}
        <div className="relative w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-stone-400" />
          <input
            type="search"
            value={searchInput}
            maxLength={SEARCH_MAX}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={tab === "meditation" ? "Search by title or narrator" : "Search breathing exercises"}
            className="w-full bg-white border border-[#E2DDD5] rounded-full pl-9 pr-4 py-2 text-xs text-stone-900 placeholder:text-stone-400 outline-none focus:border-[#D4704B] transition-colors shadow-2xs"
          />
        </div>

        {/* Right: Dropdowns & Status Pills */}
        <div className="flex items-center gap-3">
          {/* Category Dropdown (Meditation tab only) */}
          {tab === "meditation" && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setCategoryDropdownOpen(!categoryDropdownOpen)}
                aria-expanded={categoryDropdownOpen}
                className="inline-flex items-center gap-2 bg-white border border-[#E2DDD5] rounded-full px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors shadow-2xs cursor-pointer"
              >
                <span>{categoryLabel}</span>
                <ChevronDown className="size-3.5 text-stone-400" />
              </button>

              {categoryDropdownOpen && (
                <>
                  {/* Click outside closes the menu */}
                  <button
                    type="button"
                    aria-label="Close menu"
                    tabIndex={-1}
                    className="fixed inset-0 z-10 cursor-default"
                    onClick={() => setCategoryDropdownOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-52 max-h-72 overflow-y-auto bg-white border border-[#EAE5DD] rounded-xl shadow-lg py-1.5 z-20">
                    {[{ id: "", name: "All categories" }, ...(categoryList ?? [])].map((cat) => (
                      <button
                        key={cat.id || "all"}
                        type="button"
                        onClick={() => {
                          setCategoryDropdownOpen(false);
                          if (cat.id !== category) navigate({ category: cat.id, page: 1 });
                        }}
                        className={cn(
                          "w-full text-left px-3.5 py-2 text-xs transition-colors flex items-center justify-between cursor-pointer",
                          category === cat.id
                            ? "bg-[#F3EFEA] font-semibold text-stone-900"
                            : "text-stone-600 hover:bg-stone-50"
                        )}
                      >
                        <span className="truncate">{cat.name}</span>
                        {category === cat.id && <Check className="size-3 text-[#D4704B] shrink-0" />}
                      </button>
                    ))}
                    {categories.isLoading && !categoryList && (
                      <p className="px-3.5 py-2 text-xs text-stone-400">Loading categories…</p>
                    )}
                    {!!categories.error && !categoryList && (
                      <button
                        type="button"
                        onClick={categories.refetch}
                        className="w-full text-left px-3.5 py-2 text-xs text-[#C2553A] hover:bg-stone-50 cursor-pointer"
                      >
                        Couldn&apos;t load categories. Retry
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Status Pills Segmented Control */}
          <div className="flex items-center bg-[#F1ECE5] p-0.5 rounded-full border border-stone-200/50">
            {STATUS_FILTERS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => value !== status && navigate({ status: value, page: 1 })}
                aria-pressed={status === value}
                className={cn(
                  "px-3 py-1 rounded-full text-xs font-medium capitalize transition-all cursor-pointer",
                  status === value
                    ? "bg-white text-stone-900 shadow-2xs font-semibold"
                    : "text-stone-500 hover:text-stone-800"
                )}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4. Bulk actions (P6) for the selected rows of this page */}
      <BulkActionBar
        selectedCount={selectedIds.length}
        busy={bulkBusy}
        onPublish={() => void runBulk("publish")}
        onUnpublish={() => void runBulk("unpublish")}
        onDelete={() => setConfirmFor(selection)}
        onClear={() => setSelectedIds([])}
      />
      {confirmDelete && (
        <ConfirmBulkDelete
          count={selectedIds.length}
          busy={bulkBusy === "delete"}
          onCancel={() => setConfirmFor(null)}
          onConfirm={() => void runBulk("delete")}
        />
      )}

      {/* 5. Main Table Container */}
      <div className="bg-white rounded-2xl border border-[#EAE5DD] shadow-2xs overflow-hidden">
        {list.error ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-stone-900">
              Couldn&apos;t load {tab === "meditation" ? "meditations" : "breathing exercises"}
            </p>
            <p className="text-xs text-stone-500">{errorMessage(list.error)}</p>
            <button
              type="button"
              onClick={list.refetch}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
            >
              <RotateCw className="size-3.5" />
              Retry
            </button>
          </div>
        ) : (
          <div className={cn("overflow-x-auto transition-opacity", isRefreshing && "opacity-60")} aria-busy={list.isLoading}>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#F0ECE5] text-[11px] font-semibold tracking-wider text-stone-400 uppercase bg-[#FAF8F5]/50">
                  {checkboxHeader}
                  {tab === "meditation" ? (
                    <>
                      <th className="py-3 px-4 font-semibold">MEDITATION</th>
                      <th className="py-3 px-4 font-semibold">CATEGORY</th>
                      <th className="py-3 px-4 font-semibold">DURATION</th>
                    </>
                  ) : (
                    <>
                      <th className="py-3 px-4 font-semibold">EXERCISE</th>
                      <th className="py-3 px-4 font-semibold">PATTERN</th>
                      <th className="py-3 px-4 font-semibold">DURATIONS</th>
                    </>
                  )}
                  <th className="py-3 px-4 font-semibold">STATUS</th>
                  <th className="py-3 px-4 font-semibold">PLACEMENT</th>
                  <th className="py-3 px-4 font-semibold">UPDATED</th>
                  <th className="py-3 px-4 text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EFE9]">
                {showSkeleton &&
                  Array.from({ length: 5 }, (_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="py-3.5 px-4" />
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="size-9 rounded-lg bg-stone-200/70" />
                          <div className="space-y-1.5">
                            <div className="h-3 w-40 rounded bg-stone-200/70" />
                            <div className="h-2.5 w-24 rounded bg-stone-100" />
                          </div>
                        </div>
                      </td>
                      {Array.from({ length: 5 }, (_, j) => (
                        <td key={j} className="py-3.5 px-4">
                          <div className="h-3 w-16 rounded bg-stone-100" />
                        </td>
                      ))}
                      <td className="py-3.5 px-4" />
                    </tr>
                  ))}

                {tab === "meditation" &&
                  meditationRows.map((row) => (
                    <tr
                      key={row.id}
                      className={cn(
                        "hover:bg-[#FAF8F5]/80 transition-colors group",
                        selectedIds.includes(row.id) && "bg-[#FAF8F5]/60"
                      )}
                    >
                      {rowCheckbox(row.id, row.title)}

                      {/* Meditation details */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <CoverTile key={row.coverUrl ?? "none"} id={row.id} url={row.coverUrl} />
                          <div>
                            <Link
                              href={`/dashboard/meditation/edit/${row.id}`}
                              className="font-semibold text-stone-900 hover:text-[#D4704B] transition-colors leading-tight line-clamp-1 cursor-pointer"
                            >
                              {row.title}
                            </Link>
                            <p className="text-xs text-stone-400 mt-0.5">{row.narratorName || "—"}</p>
                          </div>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {row.category ? (
                          <CategoryBadge category={row.category.name} />
                        ) : (
                          <span className="text-stone-400 font-medium">—</span>
                        )}
                      </td>

                      {/* Duration */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-stone-600 text-xs font-mono">
                        {formatDuration(row.durationSeconds)}
                      </td>

                      {statusCell(row)}
                      {placementCell(row)}
                      {updatedCell(row)}
                      {rowActions}
                    </tr>
                  ))}

                {tab === "breathing" &&
                  breathingRows.map((row) => (
                    <tr
                      key={row.id}
                      className={cn(
                        "hover:bg-[#FAF8F5]/80 transition-colors group",
                        selectedIds.includes(row.id) && "bg-[#FAF8F5]/60"
                      )}
                    >
                      {rowCheckbox(row.id, row.title)}

                      {/* Exercise info */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <BreathingIconTile key={row.iconUrl ?? "none"} id={row.id} url={row.iconUrl} />
                          <div>
                            <Link
                              href={`/dashboard/breathing/edit/${row.id}`}
                              className="font-semibold text-stone-900 hover:text-[#D4704B] transition-colors leading-tight line-clamp-1 cursor-pointer"
                            >
                              {row.title}
                            </Link>
                            <p className="text-xs text-stone-400 mt-0.5">{row.subtitle || "—"}</p>
                          </div>
                        </div>
                      </td>

                      {/* Pattern pill */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {row.pattern ? (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-[#F1ECE6] text-[#44403C]">
                            {row.pattern.text}
                          </span>
                        ) : (
                          <span className="text-stone-400 font-medium">—</span>
                        )}
                      </td>

                      {/* Durations */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-stone-600 text-xs">
                        {formatSessionLengths(row.sessionLengthsMinutes)}
                      </td>

                      {statusCell(row)}
                      {placementCell(row)}
                      {updatedCell(row)}
                      {rowActions}
                    </tr>
                  ))}
              </tbody>
            </table>

            {/* Empty state */}
            {sameTab && rowCount === 0 && !list.isLoading && (
              <div className="p-10 text-center space-y-2 border-t border-[#F0ECE5]">
                {hasFilters ? (
                  <>
                    <p className="text-sm font-semibold text-stone-900">No results match these filters</p>
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="text-xs font-semibold text-[#D4704B] hover:underline cursor-pointer"
                    >
                      Clear filters
                    </button>
                  </>
                ) : (
                  <p className="text-sm font-semibold text-stone-900">
                    {tab === "meditation" ? "No meditations yet" : "No breathing exercises yet"}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* 6. Pagination Footer */}
        {!list.error && (
          <div className="p-4 flex items-center justify-between border-t border-[#F0ECE5] text-xs text-stone-500">
            <div>
              {!meta ? (
                <span className="inline-block h-3 w-28 rounded bg-stone-100 animate-pulse align-middle" />
              ) : meta.total === 0 ? (
                "0 results"
              ) : (
                `Showing ${from}–${to} of ${meta.total}`
              )}
            </div>

            {totalPage > 1 && (
              <nav className="flex items-center gap-1.5" aria-label="Pagination">
                <button
                  type="button"
                  onClick={() => navigate({ page: page - 1 })}
                  disabled={page <= 1}
                  aria-label="Previous page"
                  className="size-7 rounded-md border border-[#E2DDD5] text-stone-700 hover:bg-stone-50 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="size-3.5" />
                </button>
                {pageItems(page, totalPage).map((item, i) =>
                  item === "gap" ? (
                    <span key={`gap-${i}`} className="px-1 text-stone-400">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => item !== page && navigate({ page: item })}
                      aria-current={item === page ? "page" : undefined}
                      className={cn(
                        "size-7 rounded-md flex items-center justify-center text-xs transition-colors cursor-pointer",
                        item === page
                          ? "bg-[#22201E] text-white font-semibold shadow-2xs"
                          : "border border-[#E2DDD5] text-stone-700 hover:bg-stone-50 font-medium"
                      )}
                    >
                      {item}
                    </button>
                  )
                )}
                <button
                  type="button"
                  onClick={() => navigate({ page: page + 1 })}
                  disabled={page >= totalPage}
                  aria-label="Next page"
                  className="size-7 rounded-md border border-[#E2DDD5] text-stone-700 hover:bg-stone-50 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronRight className="size-3.5" />
                </button>
              </nav>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Cover image, or the design's gradient tile when there's none (or it fails to load).
function CoverTile({ id, url }: { id: string; url: string | null }) {
  const [failed, setFailed] = useState(false);
  if (url && !failed) {
    return (
      // Media storage URL (any origin), so no next/image.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className="size-9 rounded-lg shrink-0 shadow-2xs object-cover bg-stone-100"
      />
    );
  }
  return <div className="size-9 rounded-lg shrink-0 shadow-2xs" style={{ background: fallbackGradient(id) }} />;
}

// Bulk delete is a soft delete with no restore in the Studio, so it asks first.
function ConfirmBulkDelete({
  count,
  busy,
  onCancel,
  onConfirm,
}: {
  count: number;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-2xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="bulk-delete-title"
        aria-describedby="bulk-delete-desc"
        className="bg-white rounded-2xl border border-[#EAE5DD] shadow-xl w-full max-w-sm p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150"
      >
        <div>
          <h2 id="bulk-delete-title" className="text-lg font-bold text-stone-900 leading-tight">
            Delete {plural(count, "practice", "practices")}?
          </h2>
          <p id="bulk-delete-desc" className="text-xs text-stone-500 mt-1.5 leading-relaxed">
            {count === 1 ? "It" : "They"}&apos;ll be removed from the app and the Studio. This can&apos;t be undone here.
          </p>
        </div>
        <div className="pt-3 border-t border-[#F0ECE5] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            autoFocus
            className="px-4 py-2 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="px-5 py-2 rounded-full bg-[#E56B55] text-white text-xs font-semibold hover:bg-[#d65c47] transition-colors shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {busy ? "Deleting…" : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Uploaded icon, or the default concentric-rings glyph.
function BreathingIconTile({ id, url }: { id: string; url: string | null }) {
  const [failed, setFailed] = useState(false);
  const theme = fallbackIconTheme(id);
  return (
    <div
      className="size-9 rounded-lg flex items-center justify-center shrink-0 shadow-2xs overflow-hidden"
      style={{ backgroundColor: theme.bg, color: theme.color }}
    >
      {url && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} className="size-6 object-contain" />
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-5"
        >
          <circle cx="12" cy="12" r="9" opacity="0.3" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" />
        </svg>
      )}
    </div>
  );
}
