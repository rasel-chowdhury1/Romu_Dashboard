"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Download, ChevronDown, Search, Info, Lock } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { LoadingScreen } from "@/components/layout/loading-screen";
import { ChangeChip, formatPct } from "@/components/romu/change-chip";
import { useApiQuery } from "@/hooks/use-api-query";
import { earningsApi } from "@/lib/api/earnings";
import { errorMessage } from "@/lib/api/errors";
import { comparisonLabel, currentUtcMonth, monthName, monthsBetween } from "@/lib/earnings-format";
import { formatMoney } from "@/lib/money";
import { INITIAL_PAYMENTS, PaymentItem } from "@/lib/romu-data";
import { cn } from "@/lib/utils";
import type { AdminEarningsSummary, AdminEarningsTotals } from "@/types/api";

// Revenue → Earnings. KPI cards + month picker + other currencies are real
// (M5 GET /admin/earnings/summary, owner only). The payments table and
// Export CSV are still MOCK until M4 / M6b (step 7b).

// ---- URL state: ?month=YYYY-MM (UTC). The current month is the default and
// is left out. Anything malformed, before 2020-01 or in the future is dropped
// (the API answers 400 to those).
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const readMonth = (raw: string | null, current: string) =>
  raw && MONTH_RE.test(raw) && raw >= "2020-01" && raw < current ? raw : current;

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
  const rawMonth = searchParams.get("month");
  const month = readMonth(rawMonth, current);

  // A bad or non-canonical URL is replaced once by its sanitized form.
  const currentQuery = searchParams.toString();
  useEffect(() => {
    const canonical = month === current ? "" : `month=${month}`;
    if (currentQuery !== canonical) router.replace(canonical ? `${pathname}?${canonical}` : pathname, { scroll: false });
  }, [month, current, currentQuery, pathname, router]);

  const selectMonth = useCallback(
    (m: string) => router.push(m === current ? pathname : `${pathname}?month=${m}`, { scroll: false }),
    [current, pathname, router]
  );

  const summary = useApiQuery((signal) => earningsApi.summary(month === current ? undefined : month, signal), [month]);
  // useApiQuery keeps the previous result while another month loads, so the
  // picker's range stays put.
  const firstMonth = summary.data?.firstMonth ?? null;
  const data = summary.data && summary.data.month === month ? summary.data : undefined;

  // MOCK payments table (M4, step 7b).
  const [payments] = useState<PaymentItem[]>(INITIAL_PAYMENTS);
  const [storeFilter, setStoreFilter] = useState("all");
  const [storeDropdownOpen, setStoreDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      const matchesSearch =
        p.customer.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.customerEmail.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStore = storeFilter === "all" || p.store.toLowerCase() === storeFilter.toLowerCase();
      return matchesSearch && matchesStore;
    });
  }, [payments, searchQuery, storeFilter]);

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

          {/* MOCK: the payments CSV comes with M6b (step 7b). */}
          <button
            type="button"
            disabled
            title="Available with the payments list"
            className="inline-flex items-center gap-1.5 bg-white border border-[#E2DDD5] text-stone-400 px-4 py-2 rounded-full text-xs font-semibold shadow-2xs cursor-not-allowed"
          >
            <Download className="size-3.5" />
            Export CSV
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

      {/* 3. Payments Table Card: MOCK until M4 (step 7b) */}
      <div className="bg-white rounded-2xl border border-[#EAE5DD] shadow-2xs overflow-hidden">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#F0ECE5]">
          <div>
            <h2 className="text-base font-bold text-stone-900 leading-tight">Payments</h2>
            <p className="text-xs text-amber-700 mt-0.5">Sample data · the payments list arrives in the next update</p>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative w-64">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-stone-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer"
                className="w-full bg-[#FAF8F5] border border-[#E2DDD5] rounded-full pl-9 pr-4 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 outline-none focus:border-[#D4704B] focus:bg-white transition-colors"
              />
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setStoreDropdownOpen(!storeDropdownOpen)}
                className="inline-flex items-center gap-2 bg-[#FAF8F5] border border-[#E2DDD5] rounded-full px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
              >
                <span>{storeFilter === "all" ? "All stores" : storeFilter}</span>
                <ChevronDown className="size-3.5 text-stone-400" />
              </button>
              {storeDropdownOpen && (
                <div className="absolute right-0 mt-2 w-36 bg-white border border-[#EAE5DD] rounded-xl shadow-lg py-1.5 z-20">
                  {["all", "Apple", "Google"].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setStoreFilter(s);
                        setStoreDropdownOpen(false);
                      }}
                      className={cn(
                        "w-full text-left px-3.5 py-1.5 text-xs capitalize transition-colors",
                        storeFilter === s ? "bg-[#F3EFEA] font-semibold text-stone-900" : "text-stone-600 hover:bg-stone-50"
                      )}
                    >
                      {s === "all" ? "All stores" : s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#F0ECE5] text-[11px] font-semibold tracking-wider text-stone-400 uppercase bg-[#FAF8F5]/50">
                <th className="py-3 px-5 font-semibold">CUSTOMER</th>
                <th className="py-3 px-4 font-semibold">DATE</th>
                <th className="py-3 px-4 font-semibold">PLAN</th>
                <th className="py-3 px-4 font-semibold">STORE</th>
                <th className="py-3 px-4 font-semibold">TYPE</th>
                <th className="py-3 px-5 text-right font-semibold">AMOUNT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3EFE9]">
              {filteredPayments.map((p) => (
                <tr key={p.id} className="hover:bg-[#FAF8F5]/80 transition-colors group">
                  <td className="py-3.5 px-5">
                    <div className="flex items-center gap-3">
                      <div className="size-9 rounded-full bg-[#EBDCCB] text-[#574A3D] flex items-center justify-center font-semibold text-xs shrink-0 shadow-2xs">
                        {p.initials}
                      </div>
                      <div>
                        <p className="font-semibold text-stone-900 leading-tight">{p.customer}</p>
                        <p className="text-xs text-stone-400 mt-0.5">{p.customerEmail}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap text-stone-600 text-xs">{p.date}</td>
                  <td className="py-3.5 px-4 whitespace-nowrap text-stone-600 text-xs font-medium">{p.plan}</td>
                  <td className="py-3.5 px-4 whitespace-nowrap text-stone-600 text-xs">{p.store}</td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <TypeBadge type={p.type} />
                  </td>
                  <td className="py-3.5 px-5 text-right whitespace-nowrap font-mono font-semibold text-xs">
                    <span className={p.isRefund ? "text-[#D44333]" : "text-stone-900"}>{p.amount}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-4 border-t border-[#F0ECE5] text-xs text-stone-400">Sample rows, not real payments</div>
      </div>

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

function TypeBadge({ type }: { type: PaymentItem["type"] }) {
  switch (type) {
    case "Renewal":
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EFECE6] text-[#78716C]">
          Renewal
        </span>
      );
    case "New":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EBF5EE] text-[#2D7A58] border border-[#D0EAD9]">
          <span className="size-1.5 rounded-full bg-[#2D7A58]" />
          New
        </span>
      );
    case "Refund":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#FDECE7] text-[#D44333] border border-[#F7D2C7]">
          <span className="size-1.5 rounded-full bg-[#D44333]" />
          Refund
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-stone-100 text-stone-700">
          {type}
        </span>
      );
  }
}
