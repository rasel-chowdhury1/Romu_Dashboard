"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useApiQuery } from "@/hooks/use-api-query";
import { paymentsApi } from "@/lib/api/payments";
import { errorMessage } from "@/lib/api/errors";
import { monthName } from "@/lib/earnings-format";
import { formatMoney } from "@/lib/money";
import { pageItems } from "@/lib/page-items";
import { cn } from "@/lib/utils";
import type { AdminPaymentRow, AdminPaymentStore, AdminPaymentType } from "@/types/api";

// M4 payments list on the Earnings page: production payments (D2) of the
// selected UTC month, newest first, each in its own currency (D3). Search
// matches the customer email. Owner only (the page checks; the API too).

export const PAYMENT_STORES: readonly AdminPaymentStore[] = ["apple", "google"];
export const PAYMENT_TYPES: readonly AdminPaymentType[] = ["new", "renewal", "refund"];

export interface PaymentsFilterState {
  q: string;
  store: "all" | AdminPaymentStore;
  type: "all" | AdminPaymentType;
  page: number;
}

const STORE_OPTIONS: { value: PaymentsFilterState["store"]; label: string }[] = [
  { value: "all", label: "All stores" },
  { value: "apple", label: "App Store" },
  { value: "google", label: "Google Play" },
];
const TYPE_OPTIONS: { value: PaymentsFilterState["type"]; label: string }[] = [
  { value: "all", label: "All types" },
  { value: "new", label: "New" },
  { value: "renewal", label: "Renewal" },
  { value: "refund", label: "Refund" },
];
const STORE_NAME: Record<AdminPaymentStore, string> = { apple: "App Store", google: "Google Play" };
const PLAN_NAME: Record<AdminPaymentRow["plan"], string> = { monthly: "Monthly", yearly: "Yearly" };

const PAGE_SIZE = 20;
const SEARCH_MAX = 100;
const SEARCH_DELAY_MS = 300;

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const formatUtc = (iso: string) =>
  `${new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  })} UTC`;

const initialsOf = (text: string) => {
  const base = text.includes("@") ? text.split("@")[0] : text;
  const parts = base.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
};

interface PaymentsTableProps {
  month: string;
  filters: PaymentsFilterState;
  onChange: (patch: Partial<PaymentsFilterState>, mode?: "push" | "replace") => void;
  eurNetCents: number | undefined; // the month's EUR est. net from the summary (M5)
}

export function PaymentsTable({ month, filters, onChange, eurNetCents }: PaymentsTableProps) {
  const { q, store, type, page } = filters;

  // ---- Search: local input, pushed to ?q after a pause ----
  const [searchInput, setSearchInput] = useState(q);
  const [syncedQ, setSyncedQ] = useState(q);
  if (q !== syncedQ) {
    // ?q changed from outside the box (back/forward, clear filters)
    setSyncedQ(q);
    setSearchInput(q);
  }
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The timer fires after later renders: it must use the props as they are then.
  const latest = useRef({ q, onChange });
  useEffect(() => {
    latest.current = { q, onChange };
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
      latest.current.onChange({ q: next, page: 1 }, "replace");
    }, SEARCH_DELAY_MS);
  };

  const hasFilters = !!q || store !== "all" || type !== "all";
  const clearFilters = () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    onChange({ q: "", store: "all", type: "all", page: 1 });
  };

  // ---- Data ----
  const queryKey = JSON.stringify([month, q, store, type, page]);
  const list = useApiQuery(
    async (signal) => ({
      key: queryKey,
      ...(await paymentsApi.list(
        {
          month,
          searchTerm: q,
          store: store === "all" ? undefined : store,
          type: type === "all" ? undefined : type,
          page,
          limit: PAGE_SIZE,
        },
        signal
      )),
    }),
    [queryKey]
  );
  const data = list.data;
  const current = data?.key === queryKey ? data : undefined;
  const meta = data?.meta;
  const totalPage = meta?.totalPage ?? 0;
  const rows = data?.payments ?? [];

  // Past the last page (an edited URL, or another filter shrank the list).
  const pageOverflow = current ? (current.meta.total === 0 ? page > 1 : page > current.meta.totalPage) : false;
  const lastPage = current ? Math.max(1, current.meta.totalPage) : 1;
  useEffect(() => {
    if (pageOverflow) onChange({ page: lastPage }, "replace");
  }, [pageOverflow, lastPage, onChange]);

  const from = meta && meta.total ? (meta.page - 1) * meta.limit + 1 : 0;
  const to = meta ? Math.min(meta.page * meta.limit, meta.total) : 0;

  return (
    <div className="bg-white rounded-2xl border border-[#EAE5DD] shadow-2xs overflow-hidden">
      {/* Header + filters */}
      <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#F0ECE5]">
        <div>
          <h2 className="text-base font-bold text-stone-900 leading-tight">Payments</h2>
          <p className="text-xs text-stone-400 mt-0.5">
            {monthName(month, { year: true })} · newest first · each in its own currency
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-stone-400" />
            <input
              type="search"
              value={searchInput}
              maxLength={SEARCH_MAX}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search customer email"
              aria-label="Search customer email"
              className="w-full bg-[#FAF8F5] border border-[#E2DDD5] rounded-full pl-9 pr-4 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 outline-none focus:border-[#D4704B] focus:bg-white transition-colors"
            />
          </div>
          <FilterDropdown
            label="Store"
            value={store}
            options={STORE_OPTIONS}
            onSelect={(v) => onChange({ store: v, page: 1 })}
          />
          <FilterDropdown label="Type" value={type} options={TYPE_OPTIONS} onSelect={(v) => onChange({ type: v, page: 1 })} />
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-semibold text-[#D4704B] hover:text-[#b85b37] cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      {list.error && !current ? (
        <div className="p-6 space-y-2">
          <p className="text-sm text-stone-600">{errorMessage(list.error, "Couldn't load the payments.")}</p>
          <button
            type="button"
            onClick={list.refetch}
            className="text-xs font-semibold text-[#D4704B] hover:text-[#b85b37] cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#F0ECE5] text-[11px] font-semibold tracking-wider text-stone-400 uppercase bg-[#FAF8F5]/50">
                <th className="py-3 px-5 font-semibold">Customer</th>
                <th className="py-3 px-4 font-semibold">Date</th>
                <th className="py-3 px-4 font-semibold">Plan</th>
                <th className="py-3 px-4 font-semibold">Store</th>
                <th className="py-3 px-4 font-semibold">Type</th>
                <th className="py-3 px-5 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody className={cn("divide-y divide-[#F3EFE9]", list.isLoading && current && "opacity-60")}>
              {!current && !data ? (
                Array.from({ length: 6 }, (_, i) => <SkeletonRow key={i} />)
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-stone-500">
                    {hasFilters ? "No payments match these filters." : `No payments in ${monthName(month, { year: true })}.`}
                  </td>
                </tr>
              ) : (
                rows.map((p) => <PaymentRow key={p.id} p={p} />)
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Footer: count, pagination, the month's EUR est. net */}
      {!(list.error && !current) && (
        <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 border-t border-[#F0ECE5] text-xs text-stone-500">
          <div>
            {!meta ? (
              <span className="inline-block h-3 w-28 rounded bg-stone-100 animate-pulse align-middle" />
            ) : meta.total === 0 ? (
              "0 payments"
            ) : (
              `Showing ${from}–${to} of ${meta.total.toLocaleString("en-GB")} ${meta.total === 1 ? "payment" : "payments"}`
            )}
          </div>

          {totalPage > 1 && (
            <nav className="flex items-center gap-1.5" aria-label="Pagination">
              <button
                type="button"
                onClick={() => onChange({ page: page - 1 })}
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
                    onClick={() => item !== page && onChange({ page: item })}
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
                onClick={() => onChange({ page: page + 1 })}
                disabled={page >= totalPage}
                aria-label="Next page"
                className="size-7 rounded-md border border-[#E2DDD5] text-stone-700 hover:bg-stone-50 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronRight className="size-3.5" />
              </button>
            </nav>
          )}

          {eurNetCents !== undefined && (
            <div className="flex items-baseline gap-2" title="All EUR payments of the month, whatever the table's filters">
              <span className="text-stone-500 font-medium">Est. net for {monthName(month)}</span>
              <span className="text-base font-bold text-stone-900 font-mono">{formatMoney(eurNetCents, "EUR")}</span>
              <span className="text-stone-400">EUR only</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PaymentRow({ p }: { p: AdminPaymentRow }) {
  const { email, name, deleted } = p.customer;
  const primary = name ?? email ?? "Unknown customer";
  const refund = p.type === "refund";
  return (
    <tr className="hover:bg-[#FAF8F5]/80 transition-colors">
      <td className="py-3.5 px-5">
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "size-9 rounded-full flex items-center justify-center font-semibold text-xs shrink-0 shadow-2xs",
              deleted ? "bg-stone-100 text-stone-400" : "bg-[#EBDCCB] text-[#574A3D]"
            )}
          >
            {initialsOf(name ?? email ?? "?")}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className={cn("font-semibold leading-tight truncate", deleted ? "text-stone-500" : "text-stone-900")}>
                {primary}
              </p>
              {deleted && (
                <span
                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-stone-100 text-stone-500 shrink-0"
                  title={email ? "The account was deleted; the payment is kept with the email it was made with" : "No account is linked to this payment"}
                >
                  Deleted user
                </span>
              )}
            </div>
            {name && email && <p className="text-xs text-stone-400 mt-0.5 truncate">{email}</p>}
          </div>
        </div>
      </td>
      <td className="py-3.5 px-4 whitespace-nowrap text-stone-600 text-xs" title={formatUtc(p.occurredAt)}>
        {formatDay(p.occurredAt)}
      </td>
      <td className="py-3.5 px-4 whitespace-nowrap text-stone-600 text-xs font-medium">{PLAN_NAME[p.plan]}</td>
      <td className="py-3.5 px-4 whitespace-nowrap text-stone-600 text-xs">{STORE_NAME[p.store]}</td>
      <td className="py-3.5 px-4 whitespace-nowrap">
        <TypeBadge type={p.type} />
      </td>
      <td
        className="py-3.5 px-5 text-right whitespace-nowrap font-mono font-semibold text-xs"
        title={`Est. store fee ${formatMoney(p.storeFeeCents, p.currency)} · est. net ${formatMoney(p.netCents, p.currency)}`}
      >
        <span className={refund ? "text-[#D44333]" : "text-stone-900"}>{formatMoney(p.grossCents, p.currency)}</span>
      </td>
    </tr>
  );
}

function TypeBadge({ type }: { type: AdminPaymentType }) {
  if (type === "new") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EBF5EE] text-[#2D7A58] border border-[#D0EAD9]">
        <span className="size-1.5 rounded-full bg-[#2D7A58]" />
        New
      </span>
    );
  }
  if (type === "refund") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#FDECE7] text-[#D44333] border border-[#F7D2C7]">
        <span className="size-1.5 rounded-full bg-[#D44333]" />
        Refund
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EFECE6] text-[#78716C]">
      Renewal
    </span>
  );
}

function SkeletonRow() {
  return (
    <tr aria-busy="true">
      <td className="py-3.5 px-5">
        <div className="flex items-center gap-3">
          <div className="size-9 rounded-full bg-stone-100 animate-pulse" />
          <div className="space-y-1.5">
            <div className="h-3 w-28 rounded bg-stone-100 animate-pulse" />
            <div className="h-2.5 w-36 rounded bg-stone-100 animate-pulse" />
          </div>
        </div>
      </td>
      {Array.from({ length: 5 }, (_, i) => (
        <td key={i} className="py-3.5 px-4">
          <div className="h-3 w-14 rounded bg-stone-100 animate-pulse" />
        </td>
      ))}
    </tr>
  );
}

// Small dropdown with outside-click / Escape to close.
function FilterDropdown<T extends string>({
  label,
  value,
  options,
  onSelect,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onSelect: (v: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  const selected = options.find((o) => o.value === value) ?? options[0];
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${selected.label}`}
        className="inline-flex items-center gap-2 bg-[#FAF8F5] border border-[#E2DDD5] rounded-full px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
      >
        <span>{selected.label}</span>
        <ChevronDown className="size-3.5 text-stone-400" />
      </button>
      {open && (
        <div role="listbox" className="absolute right-0 mt-2 w-40 bg-white border border-[#EAE5DD] rounded-xl shadow-lg py-1.5 z-20">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={o.value === value}
              onClick={() => {
                setOpen(false);
                if (o.value !== value) onSelect(o.value);
              }}
              className={cn(
                "w-full text-left px-3.5 py-1.5 text-xs transition-colors",
                o.value === value ? "bg-[#F3EFEA] font-semibold text-stone-900" : "text-stone-600 hover:bg-stone-50"
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
