"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Download, ChevronDown, Info, Loader2, Lock } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { LoadingScreen } from "@/components/layout/loading-screen";
import { ChangeChip, formatPct } from "@/components/romu/change-chip";
import {
  PaymentsTable,
  PAYMENT_STORES,
  PAYMENT_TYPES,
  type PaymentsFilterState,
} from "@/components/romu/payments-table";
import { useApiQuery } from "@/hooks/use-api-query";
import { earningsApi } from "@/lib/api/earnings";
import { errorMessage, toastApiError } from "@/lib/api/errors";
import { paymentsApi } from "@/lib/api/payments";
import { downloadBlob } from "@/lib/download";
import { comparisonLabel, currentUtcMonth, monthName, monthsBetween } from "@/lib/earnings-format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { AdminEarningsSummary, AdminEarningsTotals } from "@/types/api";

// Revenue → Earnings (owner only). KPI cards, month picker and other
// currencies: M5 GET /admin/earnings/summary. Payments table: M4
// GET /admin/payments. Export CSV: M6b GET /admin/payments/export.csv.

// ---- URL state: ?month=2026-11&q=…&store=apple&type=refund&page=2 ----
// Defaults are left out (the current UTC month, no filters, page 1). Values
// are sanitized here because the API answers 400 to an unknown value, a
// search over 100 characters, a month before 2020-01 or in the future, or a
// page outside 1–10000.
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const SEARCH_MAX = 100;
const PAGE_MAX = 10_000;

interface EarningsState extends PaymentsFilterState {
  month: string;
}

function readState(params: URLSearchParams, current: string): EarningsState {
  const rawMonth = params.get("month");
  const rawStore = params.get("store");
  const rawType = params.get("type");
  const rawPage = Number(params.get("page"));
  return {
    month: rawMonth && MONTH_RE.test(rawMonth) && rawMonth >= "2020-01" && rawMonth < current ? rawMonth : current,
    q: (params.get("q") ?? "").trim().slice(0, SEARCH_MAX),
    store: PAYMENT_STORES.find((s) => s === rawStore) ?? "all",
    type: PAYMENT_TYPES.find((t) => t === rawType) ?? "all",
    page: Number.isInteger(rawPage) && rawPage >= 1 ? Math.min(rawPage, PAGE_MAX) : 1,
  };
}

function toQueryString(s: EarningsState, current: string): string {
  const params = new URLSearchParams();
  if (s.month !== current) params.set("month", s.month);
  if (s.q) params.set("q", s.q);
  if (s.store !== "all") params.set("store", s.store);
  if (s.type !== "all") params.set("type", s.type);
  if (s.page > 1) params.set("page", String(s.page));
  return params.toString();
}

const cardClass = "bg-white rounded-2xl border border-[#EAE5DD] p-5 shadow-2xs space-y-3";
const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
const eur = (minor: number) => formatMoney(minor, "EUR");

export default function EarningsPage() {
  const { admin } = useAuth();
  // Owner only (2026-12-06): editors get no link and no request.
  if (admin && admin.role !== "owner") return <OwnerOnlyNotice />;
  // useSearchParams needs a Suspense boundary in Next 16.
  return (
    <Suspense fallback={<LoadingScreen />}>
      <EarningsContent />
    </Suspense>
  );
}

function OwnerOnlyNotice() {
  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="bg-white rounded-2xl border border-[#EAE5DD] p-8 shadow-2xs flex items-start gap-3">
        <Lock className="size-5 text-stone-400 shrink-0 mt-0.5" />
        <div>
          <h1 className="text-base font-bold text-stone-900">Earnings</h1>
          <p className="text-sm text-stone-500 mt-1">Only the owner can see earnings.</p>
        </div>
      </div>
    </div>
  );
}

function EarningsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = currentUtcMonth();
  const currentQuery = searchParams.toString();
  const state = useMemo(() => readState(new URLSearchParams(currentQuery), current), [currentQuery, current]);
  const { month } = state;

  const navigate = useCallback(
    (patch: Partial<EarningsState>, mode: "push" | "replace" = "push") => {
      const qs = toQueryString({ ...readState(new URLSearchParams(currentQuery), current), ...patch }, current);
      const href = qs ? `${pathname}?${qs}` : pathname;
      if (mode === "push") router.push(href, { scroll: false });
      else router.replace(href, { scroll: false });
    },
    [currentQuery, current, pathname, router]
  );

  // A bad or non-canonical URL is replaced once by its sanitized form.
  useEffect(() => {
    const canonical = toQueryString(state, current);
    if (canonical !== currentQuery) router.replace(canonical ? `${pathname}?${canonical}` : pathname, { scroll: false });
  }, [state, current, currentQuery, pathname, router]);

  // The month drives the cards and the table; filters stay, the page resets.
  const selectMonth = useCallback((m: string) => navigate({ month: m, page: 1 }), [navigate]);

  const summary = useApiQuery((signal) => earningsApi.summary(month === current ? undefined : month, signal), [month]);
  // useApiQuery keeps the previous result while another month loads, so the
  // picker's range stays put.
  const firstMonth = summary.data?.firstMonth ?? null;
  const data = summary.data && summary.data.month === month ? summary.data : undefined;

  // ---- CSV export (M6b): the table's filters and month, every page ----
  const [exporting, setExporting] = useState(false);
  const exportAbort = useRef<AbortController | null>(null);
  useEffect(() => () => exportAbort.current?.abort(), []);

  const onExport = async () => {
    if (exporting) return;
    const controller = new AbortController();
    exportAbort.current = controller;
    setExporting(true);
    try {
      const blob = await paymentsApi.exportCsv(
        {
          month,
          searchTerm: state.q,
          store: state.store === "all" ? undefined : state.store,
          type: state.type === "all" ? undefined : state.type,
        },
        controller.signal
      );
      downloadBlob(blob, `romu-payments-${month}.csv`);
      toast.success("Payments exported");
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return; // left the page
      toastApiError(err);
    } finally {
      if (exportAbort.current === controller) {
        exportAbort.current = null;
        setExporting(false);
      }
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* 1. Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold tracking-wider text-stone-400">Revenue / Earnings</span>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-stone-900 mt-0.5">Earnings</h1>
          <p className="text-sm text-stone-500 mt-1">
            Payments collected by Apple and Google. Store fees and net are estimates.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <MonthPicker month={month} current={current} firstMonth={firstMonth} onSelect={selectMonth} />

          <button
            type="button"
            onClick={onExport}
            disabled={exporting}
            title={`Payments for ${monthName(month, { year: true })} with the table's filters`}
            className="inline-flex items-center gap-1.5 bg-white border border-[#E2DDD5] text-stone-700 px-4 py-2 rounded-full text-xs font-semibold hover:bg-stone-50 transition-colors shadow-2xs cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {exporting ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
            {exporting ? "Exporting…" : "Export CSV"}
          </button>
        </div>
      </div>

      {/* 2. Four € cards (D3: EUR payments only) */}
      {data ? (
        <SummaryCards data={data} />
      ) : summary.error && !summary.isLoading ? (
        <div className="bg-white rounded-2xl border border-[#EAE5DD] p-5 shadow-2xs space-y-2">
          <p className="text-sm text-stone-600">{errorMessage(summary.error, "Couldn't load the earnings.")}</p>
          <button
            type="button"
            onClick={summary.refetch}
            className="text-xs font-semibold text-[#D4704B] hover:text-[#b85b37] cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : (
        <SummarySkeleton />
      )}

      {/* 3. Payments (M4): the month above plus the table's own filters */}
      <PaymentsTable
        month={month}
        filters={state}
        onChange={navigate}
        eurNetCents={data?.eur.current.netCents}
      />

      {/* 4. Bottom Notice Banner */}
      <div className="flex items-start sm:items-center gap-3 px-4 py-3 rounded-xl border border-[#F0DFD3] bg-[#FBF1EB] text-xs text-[#7A4427]">
        <Info className="size-4 shrink-0 text-[#C86843] mt-0.5 sm:mt-0" />
        <p className="leading-relaxed">
          Figures come from Apple and Google and can take up to 48 hours to appear. Payouts follow each store&apos;s own schedule.
        </p>
      </div>
    </div>
  );
}

// ---- Month picker: from the first payment month (or the selected one) to
// the current month, newest first. Months are UTC.
function MonthPicker({
  month,
  current,
  firstMonth,
  onSelect,
}: {
  month: string;
  current: string;
  firstMonth: string | null;
  onSelect: (m: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const earliest = [firstMonth ?? current, month].sort()[0];
  const months = monthsBetween(earliest, current);
  const label = (m: string) => `${monthName(m, { year: true })}${m === current ? " (so far)" : ""}`;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="inline-flex items-center gap-2 bg-white border border-[#E2DDD5] text-stone-800 px-4 py-2 rounded-full text-xs font-semibold hover:bg-stone-50 transition-colors shadow-2xs cursor-pointer"
      >
        <span>{label(month)}</span>
        <ChevronDown className="size-3.5 text-stone-400" />
      </button>
      {open && (
        <div
          role="listbox"
          className="absolute right-0 mt-2 w-52 max-h-72 overflow-y-auto bg-white border border-[#EAE5DD] rounded-xl shadow-lg py-1.5 z-20"
        >
          {months.map((m) => (
            <button
              key={m}
              type="button"
              role="option"
              aria-selected={m === month}
              onClick={() => {
                setOpen(false);
                if (m !== month) onSelect(m);
              }}
              className={cn(
                "w-full text-left px-3.5 py-1.5 text-xs transition-colors",
                m === month ? "bg-[#F3EFEA] font-semibold text-stone-900" : "text-stone-600 hover:bg-stone-50"
              )}
            >
              {label(m)}
            </button>
          ))}
          <p className="px-3.5 pt-1.5 mt-1 border-t border-[#F3EFE9] text-[11px] text-stone-400">Months in UTC</p>
        </div>
      )}
    </div>
  );
}

// ---- The four € cards, the estimate note and the other currencies ----
function SummaryCards({ data }: { data: AdminEarningsSummary }) {
  const { current, previous, change } = data.eur;
  const vs = comparisonLabel(data.previous);
  const ratePct = `${Math.round(data.feeRate * 1000) / 10}%`;
  const chargesGross = current.new.grossCents + current.renewals.grossCents;
  const empty = current.payments === 0 && current.refunds.count === 0;
  const periodLabel = data.isCurrentMonth
    ? `${monthName(data.month)} so far, compared with ${vs}`
    : `${monthName(data.month, { year: true })}, compared with ${monthName(data.previous.month)}`;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {/* Est. net */}
        <div className={cardClass}>
          <span className="text-xs font-medium text-stone-500">Est. net earnings</span>
          <p className="text-3xl font-bold tracking-tight text-stone-900">{eur(current.netCents)}</p>
          <div className="flex items-center gap-2 pt-0.5 flex-wrap">
            {change.netPct != null && (
              <ChangeChip
                value={change.netPct}
                text={`${formatPct(change.netPct)} vs ${vs}`}
                title={`${eur(current.netCents)} vs ${eur(previous.netCents)} in ${vs}`}
              />
            )}
            <span className="text-xs text-stone-400">Estimated, after store fees</span>
          </div>
        </div>

        {/* Gross */}
        <div className={cardClass}>
          <span className="text-xs font-medium text-stone-500">Gross</span>
          <p
            className="text-3xl font-bold tracking-tight text-stone-900"
            title={
              current.refunds.count
                ? `${eur(chargesGross)} in charges − ${eur(-current.refunds.grossCents)} refunded`
                : "Charges in this period"
            }
          >
            {eur(current.grossCents)}
          </p>
          <p className="text-xs text-stone-400 pt-1">
            {eur(current.storeFeeCents)} est. store fees ({ratePct})
            {current.refunds.count > 0 && " · after refunds"}
          </p>
        </div>

        {/* Payments */}
        <div className={cardClass}>
          <span className="text-xs font-medium text-stone-500">Payments</span>
          <p className="text-3xl font-bold tracking-tight text-stone-900">{current.payments.toLocaleString("en-GB")}</p>
          <div className="flex items-center gap-2 pt-0.5 flex-wrap">
            {(previous.payments > 0 || current.payments > 0) && (
              <ChangeChip
                value={change.paymentsDiff}
                text={`${Math.abs(change.paymentsDiff).toLocaleString("en-GB")} vs ${vs}`}
                title={`${plural(current.payments, "payment", "payments")} vs ${previous.payments.toLocaleString("en-GB")} in ${vs}`}
              />
            )}
            <span className="text-xs text-stone-400">
              {plural(current.renewals.count, "renewal", "renewals")} · {current.new.count.toLocaleString("en-GB")} new
            </span>
          </div>
        </div>

        {/* Refunds (negative, as the stores report them) */}
        <div className={cardClass}>
          <span className="text-xs font-medium text-stone-500">Refunds</span>
          <p
            className={cn(
              "text-3xl font-bold tracking-tight",
              current.refunds.count ? "text-[#D44333]" : "text-stone-900"
            )}
          >
            {eur(current.refunds.grossCents)}
          </p>
          <div className="flex items-center gap-2 pt-0.5">
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[#F1ECE6] text-[#6E645A]">
              {plural(current.refunds.count, "refund", "refunds")}
            </span>
            <span className="text-xs text-stone-400 truncate">Issued by Apple / Google</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-400">
        <span>
          {empty ? `No € payments in ${monthName(data.month)}${data.isCurrentMonth ? " yet" : ""}. ` : ""}
          {periodLabel}. € cards count EUR payments only; sandbox purchases are never counted.
        </span>
        <span title="STORE_FEE_RATE: the App Store and Google Play small business rate">
          Store fees and net are estimates ({ratePct} rate). Real payouts are in the store reports.
        </span>
      </div>

      <OtherCurrencies list={data.otherCurrencies} />
    </div>
  );
}

// D3: each currency with its own totals, never converted or added to the €.
function OtherCurrencies({ list }: { list: AdminEarningsSummary["otherCurrencies"] }) {
  const rows = list.filter((c) => c.current.payments > 0 || c.current.refunds.count > 0);
  if (!rows.length) return null;
  const money = (t: AdminEarningsTotals, cur: string, key: "grossCents" | "storeFeeCents" | "netCents") =>
    formatMoney(t[key], cur);

  return (
    <div className="bg-white rounded-2xl border border-[#EAE5DD] shadow-2xs overflow-hidden">
      <div className="px-5 py-4 border-b border-[#F0ECE5]">
        <h2 className="text-sm font-bold text-stone-900">Other currencies</h2>
        <p className="text-xs text-stone-400 mt-0.5">Not converted and not included in the € totals above.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[#F0ECE5] text-[11px] font-semibold tracking-wider text-stone-400 uppercase bg-[#FAF8F5]/50">
              <th className="py-2.5 px-5 font-semibold">Currency</th>
              <th className="py-2.5 px-4 font-semibold">Payments</th>
              <th className="py-2.5 px-4 text-right font-semibold">Gross</th>
              <th className="py-2.5 px-4 text-right font-semibold">Est. fees</th>
              <th className="py-2.5 px-4 text-right font-semibold">Est. net</th>
              <th className="py-2.5 px-5 text-right font-semibold">Refunds</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3EFE9]">
            {rows.map(({ currency, current: t }) => (
              <tr key={currency}>
                <td className="py-3 px-5 font-semibold text-stone-900 text-xs">{currency}</td>
                <td className="py-3 px-4 text-xs text-stone-600">
                  {t.payments.toLocaleString("en-GB")}
                  <span className="text-stone-400">
                    {" "}
                    ({t.renewals.count} renewal{t.renewals.count === 1 ? "" : "s"} · {t.new.count} new)
                  </span>
                </td>
                <td className="py-3 px-4 text-right font-mono text-xs text-stone-900">{money(t, currency, "grossCents")}</td>
                <td className="py-3 px-4 text-right font-mono text-xs text-stone-500">{money(t, currency, "storeFeeCents")}</td>
                <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-stone-900">
                  {money(t, currency, "netCents")}
                </td>
                <td className={cn("py-3 px-5 text-right font-mono text-xs", t.refunds.count ? "text-[#D44333]" : "text-stone-400")}>
                  {t.refunds.count ? `${formatMoney(t.refunds.grossCents, currency)} (${t.refunds.count})` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SummarySkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4" aria-busy="true">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className={cardClass}>
          <div className="h-3 w-24 rounded bg-stone-100 animate-pulse" />
          <div className="h-8 w-32 rounded bg-stone-100 animate-pulse" />
          <div className="h-3 w-36 rounded bg-stone-100 animate-pulse" />
        </div>
      ))}
    </div>
  );
}
