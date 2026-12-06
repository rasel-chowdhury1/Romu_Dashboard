"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  MoreHorizontal,
  X,
  Mail,
  Ban,
  Info,
  RotateCw,
  ShieldCheck,
  Trash2,
  AlertTriangle,
  Download,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { downloadBlob, localDateStamp } from "@/lib/download";
import { ConfirmDeleteDialog } from "@/components/romu/confirm-delete-dialog";
import { LoadingScreen } from "@/components/layout/loading-screen";
import { useApiQuery } from "@/hooks/use-api-query";
import { usersApi } from "@/lib/api/users";
import { ApiError, errorMessage, toastApiError } from "@/lib/api/errors";
import { formatRelativeTime } from "@/lib/format-relative-time";
import { pageItems } from "@/lib/page-items";
import { cn } from "@/lib/utils";
import type {
  AdminSubscriptionStatus,
  AdminUserCounts,
  AdminUserCurrentSubscription,
  AdminUserDetail,
  AdminUserDevice,
  AdminUserFirstPayment,
  AdminUserPlan,
  AdminUserRow,
  AdminUsersJoined,
  AdminUsersSort,
  AdminUserStatus,
  AdminUserSubscription,
} from "@/types/api";

// Users (U1 list, U2 block/unblock, M7 delete, M3 subscription status,
// counts, filters and detail, M6a CSV export for owners).

const STORE_LABEL: Record<AdminUserSubscription["store"], string> = { apple: "the App Store", google: "Google Play" };
const STORE_NAME: Record<AdminUserSubscription["store"], string> = { apple: "App Store", google: "Google Play" };
const PLAN_NAME: Record<AdminUserPlan, string> = { monthly: "Monthly", yearly: "Yearly", trial: "Free trial" };

// ---- URL state: ?q=…&card=on_trial&plan=monthly&joined=30d&sort=name&page=2 ----
// Defaults are left out. Values are sanitized here because the API answers
// 400 to an unknown value, a search over 100 characters or a page outside
// 1–10000.

// The status cards. "expired" also covers users whose subscription cancels
// at the end of its period (as in the design); the others are one status.
type CardFilter = "all" | "subscribed" | "on_trial" | "expired" | "blocked";
const CARD_VALUES: readonly CardFilter[] = ["subscribed", "on_trial", "expired", "blocked"];
const CARD_STATUSES: Record<Exclude<CardFilter, "all">, AdminSubscriptionStatus[]> = {
  subscribed: ["subscribed"],
  on_trial: ["on_trial"],
  expired: ["expired", "cancels"],
  blocked: ["blocked"],
};

type PlanFilter = "all" | AdminUserPlan;
const PLAN_OPTIONS: { value: PlanFilter; label: string }[] = [
  { value: "all", label: "All plans" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
  { value: "trial", label: "Free trial" },
];

type JoinedFilter = "any" | AdminUsersJoined;
const JOINED_OPTIONS: { value: JoinedFilter; label: string }[] = [
  { value: "any", label: "Any time" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "year", label: "This year" },
];

const DEFAULT_SORT: AdminUsersSort = "-createdAt";
const SORT_OPTIONS: { value: AdminUsersSort; label: string }[] = [
  { value: "-createdAt", label: "Newest joined" },
  { value: "createdAt", label: "Oldest joined" },
  { value: "-lastActiveAt", label: "Recently active" },
  { value: "lastActiveAt", label: "Least recently active" },
  { value: "name", label: "Name A–Z" },
  { value: "-name", label: "Name Z–A" },
  { value: "email", label: "Email A–Z" },
  { value: "-email", label: "Email Z–A" },
];

const SEARCH_MAX = 100;
const PAGE_MAX = 10_000;
const PAGE_SIZE = 10;
const SEARCH_DELAY_MS = 300;

interface ListState {
  q: string;
  card: CardFilter;
  plan: PlanFilter;
  joined: JoinedFilter;
  sort: AdminUsersSort;
  page: number;
}

function readState(params: URLSearchParams): ListState {
  const rawCard = params.get("card");
  const rawPlan = params.get("plan");
  const rawJoined = params.get("joined");
  const rawSort = params.get("sort");
  const rawPage = Number(params.get("page"));
  // Before M3 the page had ?status=active|blocked: blocked is now a card.
  const legacyBlocked = params.get("status") === "blocked";
  return {
    q: (params.get("q") ?? "").trim().slice(0, SEARCH_MAX),
    card: CARD_VALUES.find((c) => c === rawCard) ?? (legacyBlocked ? "blocked" : "all"),
    plan: PLAN_OPTIONS.find((o) => o.value === rawPlan && o.value !== "all")?.value ?? "all",
    joined: JOINED_OPTIONS.find((o) => o.value === rawJoined && o.value !== "any")?.value ?? "any",
    sort: SORT_OPTIONS.find((o) => o.value === rawSort)?.value ?? DEFAULT_SORT,
    page: Number.isInteger(rawPage) && rawPage >= 1 ? Math.min(rawPage, PAGE_MAX) : 1,
  };
}

function toQueryString(s: ListState): string {
  const params = new URLSearchParams();
  if (s.q) params.set("q", s.q);
  if (s.card !== "all") params.set("card", s.card);
  if (s.plan !== "all") params.set("plan", s.plan);
  if (s.joined !== "any") params.set("joined", s.joined);
  if (s.sort !== DEFAULT_SORT) params.set("sort", s.sort);
  if (s.page > 1) params.set("page", String(s.page));
  return params.toString();
}

// ---- formatting ----

const DASH = "—";

const initialsOf = (u: AdminUserRow) => {
  const parts = u.name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length ? parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "") : u.email[0];
  return (letters ?? "?").toUpperCase();
};

const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : DASH;

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const formatShortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

const formatMinutes = (seconds: number) => `${Math.round(seconds / 60).toLocaleString("en-GB")} min`;

// Payments are integer minor units: divide by the currency's own digits.
const formatMoney = (minor: number, currency: string) => {
  try {
    const fmt = new Intl.NumberFormat("en-GB", { style: "currency", currency });
    return fmt.format(minor / 10 ** (fmt.resolvedOptions().maximumFractionDigits ?? 2));
  } catch {
    return `${(minor / 100).toFixed(2)} ${currency}`;
  }
};

const formatFirstPayment = (p: AdminUserFirstPayment) =>
  `${formatMoney(p.grossCents, p.currency)} on ${formatDate(p.occurredAt)}`;

const formatDevice = (d: AdminUserDevice) => {
  const os = [d.platform === "ios" ? "iOS" : "Android", d.osVersion].filter(Boolean).join(" ");
  return d.model ? `${d.model} · ${os}` : os;
};

const deviceTitle = (d: AdminUserDevice) =>
  [d.appVersion && `App ${d.appVersion}`, d.lastSeenAt && `seen ${formatRelativeTime(d.lastSeenAt)}`]
    .filter(Boolean)
    .join(" · ") || undefined;

// The Renews / Ends column and the modal's third cell.
function renewalOf(sub: AdminUserCurrentSubscription): { label: string; date: string } {
  if (sub.trial) return { label: "Trial ends", date: sub.trial.endsAt };
  if (sub.renewsAt) return { label: "Renews", date: sub.renewsAt };
  const end = sub.endsAt ?? sub.trialEndsAt ?? "";
  return { label: sub.isLive ? "Ends" : "Ended", date: end };
}

const regionNames = (() => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    return null;
  }
})();
const countryName = (code: string | null) => {
  if (!code) return DASH;
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
};

export default function UsersPage() {
  // useSearchParams needs a Suspense boundary in Next 16.
  return (
    <Suspense fallback={<LoadingScreen />}>
      <UsersListPage />
    </Suspense>
  );
}

function UserAvatar({ user, size }: { user: AdminUserRow; size: "sm" | "lg" }) {
  const [failed, setFailed] = useState(false);
  const box = size === "sm" ? "size-9 text-xs" : "size-14 text-lg";
  if (user.avatarUrl && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.avatarUrl}
        alt=""
        onError={() => setFailed(true)}
        className={cn(box, "rounded-full object-cover shrink-0 shadow-2xs bg-[#EBDCCB]")}
      />
    );
  }
  return (
    <div
      className={cn(
        box,
        "rounded-full bg-[#EBDCCB] text-[#574A3D] flex items-center justify-center font-semibold shrink-0 shadow-2xs"
      )}
    >
      {initialsOf(user)}
    </div>
  );
}

const BADGE_TONE: Record<AdminSubscriptionStatus, { pill: string; dot: string }> = {
  subscribed: { pill: "bg-[#EBF5EE] text-[#2D7A58] border-[#D0EAD9]", dot: "bg-[#2D7A58]" },
  on_trial: { pill: "bg-[#FDF6E3] text-[#A06C1C] border-[#F6E6BC]", dot: "bg-[#DEB065]" },
  cancels: { pill: "bg-[#EFECE6] text-[#78716C] border-[#E3DDD3]", dot: "bg-[#8C857B]" },
  expired: { pill: "bg-[#EFECE6] text-[#78716C] border-[#E3DDD3]", dot: "bg-[#8C857B]" },
  blocked: { pill: "bg-[#FDECE7] text-[#D44333] border-[#F7D2C7]", dot: "bg-[#D44333]" },
};

// One status per user (M3); blocked wins over any subscription.
function SubscriptionStatusBadge({ user }: { user: AdminUserRow }) {
  const sub = user.currentSubscription;
  let label: string;
  let title: string | undefined;
  switch (user.subscriptionStatus) {
    case "subscribed":
      label = "Subscribed";
      if (sub?.status === "grace_period") title = "The last renewal failed; the store is retrying";
      break;
    case "on_trial":
      label = sub?.trial ? `Trial day ${sub.trial.day} of ${sub.trial.days}` : "On trial";
      break;
    case "cancels":
      label = sub?.endsAt ? `Cancels ${formatShortDate(sub.endsAt)}` : "Cancels";
      title = "Auto-renew is off: premium until the end of the period";
      break;
    case "expired":
      label = "Expired";
      break;
    case "blocked":
      label = "Blocked";
      break;
  }
  const tone = BADGE_TONE[user.subscriptionStatus];
  return (
    <span
      title={title}
      className={cn("inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border", tone.pill)}
    >
      <span className={cn("size-1.5 rounded-full", tone.dot)} />
      {label}
    </span>
  );
}

// A status card above the list: shows a count and filters the list.
function StatusCard({
  label,
  dot,
  count,
  loading,
  selected,
  title,
  onClick,
}: {
  label: string;
  dot?: string;
  count: number | undefined;
  loading: boolean;
  selected: boolean;
  title?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      title={title}
      className={cn(
        "bg-white rounded-2xl border p-4.5 text-left cursor-pointer transition-all shadow-2xs",
        selected ? "border-stone-900 ring-1 ring-stone-900" : "border-[#EAE5DD] hover:border-stone-400"
      )}
    >
      <div className="flex items-center gap-1.5">
        {dot && <span className={cn("size-2 rounded-full", dot)} />}
        <p className="text-xs font-semibold text-stone-700">{label}</p>
      </div>
      {loading ? (
        <div className="h-7 w-14 rounded bg-stone-100 animate-pulse mt-1.5" />
      ) : (
        <p className="text-2xl font-bold tracking-tight text-stone-900 mt-1.5">
          {count !== undefined ? count.toLocaleString("en-GB") : DASH}
        </p>
      )}
    </button>
  );
}

// A value in the modal that only the detail request has.
function DetailValue({
  loading,
  failed,
  children,
}: {
  loading: boolean;
  failed: boolean;
  children: React.ReactNode;
}) {
  if (loading) return <span className="inline-block h-3 w-20 rounded bg-stone-200/70 animate-pulse align-middle" />;
  if (failed) return <span className="text-stone-400">{DASH}</span>;
  return <>{children}</>;
}

// A pill button with a menu, as on the practice list.
function FilterDropdown<T extends string>({
  label,
  value,
  options,
  onSelect,
  widthClass = "w-44",
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onSelect: (value: T) => void;
  widthClass?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="inline-flex items-center gap-2 bg-white border border-[#E2DDD5] rounded-full px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors shadow-2xs cursor-pointer"
      >
        <span>{label}</span>
        <ChevronDown className="size-3.5 text-stone-400" />
      </button>
      {open && (
        <>
          {/* Click outside closes the menu */}
          <button
            type="button"
            aria-label="Close menu"
            tabIndex={-1}
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className={cn("absolute left-0 mt-2 bg-white border border-[#EAE5DD] rounded-xl shadow-lg py-1.5 z-20", widthClass)}>
            {options.map((o) => (
              <button
                key={o.value}
                type="button"
                onClick={() => {
                  setOpen(false);
                  if (o.value !== value) onSelect(o.value);
                }}
                className={cn(
                  "w-full text-left px-3.5 py-2 text-xs transition-colors flex items-center justify-between cursor-pointer",
                  value === o.value ? "bg-[#F3EFEA] font-semibold text-stone-900" : "text-stone-600 hover:bg-stone-50"
                )}
              >
                <span>{o.label}</span>
                {value === o.value && <Check className="size-3 text-[#D4704B] shrink-0" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function UsersListPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentQuery = searchParams.toString();
  const state = useMemo(() => readState(new URLSearchParams(currentQuery)), [currentQuery]);
  const { q, card, plan, joined, sort, page } = state;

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
    // ?q changed from outside the box (back/forward, clear filters)
    setSyncedQ(q);
    setSearchInput(q);
  }
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The timer fires after later renders: it must use the URL as it is then.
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

  const clearFilters = () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    navigate({ q: "", card: "all", plan: "all", joined: "any", page: 1 });
  };

  // ---- Data ----
  const queryKey = toQueryString(state);
  const list = useApiQuery(
    async (signal) => ({
      key: queryKey,
      ...(await usersApi.list(
        {
          searchTerm: q,
          subscriptionStatus: card === "all" ? undefined : CARD_STATUSES[card],
          plan: plan === "all" ? undefined : plan,
          joined: joined === "any" ? undefined : joined,
          sort,
          page,
          limit: PAGE_SIZE,
        },
        signal
      )),
    }),
    [queryKey]
  );
  // ---- CSV export (M6a): owners only; the server checks the role too ----
  // Same filters and sort as the list above, no paging.
  const { admin } = useAuth();
  const canExport = admin?.role === "owner";
  const [exporting, setExporting] = useState(false);
  const exportAbort = useRef<AbortController | null>(null);
  useEffect(() => () => exportAbort.current?.abort(), []);

  const onExport = async () => {
    if (exporting) return;
    const controller = new AbortController();
    exportAbort.current = controller;
    setExporting(true);
    try {
      const blob = await usersApi.exportCsv(
        {
          searchTerm: q,
          subscriptionStatus: card === "all" ? undefined : CARD_STATUSES[card],
          plan: plan === "all" ? undefined : plan,
          joined: joined === "any" ? undefined : joined,
          sort,
        },
        controller.signal
      );
      downloadBlob(blob, `romu-users-${localDateStamp()}.csv`);
      toast.success("Users exported");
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

  // Status cards and the header count: every user, whatever the filters.
  const counts = useApiQuery((signal) => usersApi.counts(signal));
  const countsData: AdminUserCounts | undefined = counts.data;
  const totalAccounts = countsData?.total;

  const data = list.data;
  const current = data?.key === queryKey ? data : undefined;
  const meta = data?.meta;
  const totalPage = meta?.totalPage ?? 0;
  const rows = data?.users ?? [];

  // Past the last page (e.g. an edited URL, or users removed meanwhile).
  const pageOverflow = current ? (current.meta.total === 0 ? page > 1 : page > current.meta.totalPage) : false;
  const lastPage = current ? Math.max(1, current.meta.totalPage) : 1;
  useEffect(() => {
    if (pageOverflow) navigate({ page: lastPage }, "replace");
  }, [pageOverflow, lastPage, navigate]);

  // ---- Detail modal + block/unblock (U2) + delete (M7) ----
  // The modal keeps its own copy, so it stays open when a status filter
  // drops the row from the list after a block.
  const [selected, setSelected] = useState<AdminUserRow | null>(null);
  const [confirmAction, setConfirmAction] = useState<AdminUserStatus | "delete" | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);

  // Live production subscription of the open user, for the delete warning
  // (D5). undefined while loading or after an error.
  const selectedId = selected?.id ?? null;
  const detail = useApiQuery(
    (signal) => (selectedId ? usersApi.get(selectedId, signal) : Promise.resolve(null)),
    [selectedId]
  );
  const detailReady = !detail.isLoading && !detail.error && !!selectedId && detail.data?.id === selectedId;
  const liveSub = detailReady ? detail.data!.subscription : undefined;
  // The modal shows the detail once it's in, else the clicked row (so the
  // row's subscription fields appear at once).
  const fullDetail: AdminUserDetail | undefined = detailReady ? detail.data! : undefined;
  const shown: AdminUserRow | null = fullDetail ?? selected;
  const detailLoading = !!selectedId && !detailReady && !detail.error;
  const detailFailed = !!selectedId && !detailReady && !!detail.error;

  const closeModal = useCallback(() => {
    if (statusBusy) return;
    setConfirmAction(null);
    setSelected(null);
  }, [statusBusy]);

  // Escape closes the modal (the confirm dialog handles its own Escape).
  useEffect(() => {
    if (!selected || confirmAction) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selected, confirmAction, closeModal]);

  const applyStatus = async () => {
    const user = selected;
    const next = confirmAction;
    if (!user || !next || next === "delete" || statusBusy) return;
    setStatusBusy(true);
    try {
      const result = await usersApi.setStatus(user.id, next);
      const merge = (u: AdminUserRow): AdminUserRow =>
        u.id === user.id ? { ...u, status: result.status, blockedAt: result.blockedAt } : u;
      setSelected((s) => (s ? merge(s) : s));
      list.setData((d) => (d ? { ...d, users: d.users.map(merge) } : d));
      setConfirmAction(null);
      toast.success(`${result.status === "blocked" ? "Blocked" : "Unblocked"} ${user.email}`);
      // The subscription status is worked out on the server (blocked wins),
      // so the row, the cards and the modal reload.
      list.refetch();
      counts.refetch();
      detail.refetch();
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        toast.error("This user no longer exists");
        setConfirmAction(null);
        setSelected(null);
        list.refetch();
        counts.refetch();
      } else {
        toastApiError(err);
      }
    } finally {
      setStatusBusy(false);
    }
  };

  // M7. The store subscription isn't cancelled: the dialog warns first (D5).
  const deleteUser = async () => {
    const user = selected;
    if (!user || confirmAction !== "delete" || statusBusy) return;
    setStatusBusy(true);
    try {
      await usersApi.remove(user.id);
      toast.success(`Deleted ${user.email}`);
      setConfirmAction(null);
      setSelected(null);
      list.refetch();
      counts.refetch();
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        toast.error("This user was already deleted");
        setConfirmAction(null);
        setSelected(null);
        list.refetch();
        counts.refetch();
      } else {
        toastApiError(err);
      }
    } finally {
      setStatusBusy(false);
    }
  };

  const showSkeleton = !data && !list.error;
  const isRefreshing = list.isLoading && !!data;
  const hasFilters = !!q || card !== "all" || plan !== "all" || joined !== "any";
  const from = meta && meta.total > 0 ? (meta.page - 1) * meta.limit + 1 : 0;
  const to = meta ? from + rows.length - (rows.length > 0 ? 1 : 0) : 0;
  const planLabel = PLAN_OPTIONS.find((o) => o.value === plan)?.label ?? "All plans";
  const joinedLabel = JOINED_OPTIONS.find((o) => o.value === joined)?.label ?? "Any time";
  const countsLoading = !countsData && !counts.error;
  const sortLabel = SORT_OPTIONS.find((o) => o.value === sort)?.label ?? "Newest joined";
  const displayName = (u: AdminUserRow) => u.name || DASH;

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* 1. Page Header (+ Export CSV for owners, M6a) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold tracking-wider text-stone-400">People / Users</span>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-stone-900 mt-0.5">Users</h1>
          <p className="text-sm text-stone-500 mt-1">
            {totalAccounts !== undefined ? (
              <>
                {`${totalAccounts.toLocaleString("en-GB")} ${totalAccounts === 1 ? "account" : "accounts"}`}
                <span className="mx-1">·</span>
              </>
            ) : countsLoading ? (
              <>
                <span className="inline-block h-4 w-20 rounded bg-stone-200/70 animate-pulse align-middle" />
                <span className="mx-1">·</span>
              </>
            ) : null}
            read-only, subscriptions are managed by Apple and Google
          </p>
        </div>
        {canExport && (
          <button
            type="button"
            onClick={onExport}
            disabled={exporting}
            aria-busy={exporting}
            title="Download the users matching the current filters as a CSV file"
            className="inline-flex items-center gap-1.5 self-start md:self-auto bg-white border border-[#E2DDD5] text-stone-700 px-4 py-2 rounded-full text-xs font-semibold hover:bg-stone-50 transition-colors shadow-2xs cursor-pointer disabled:cursor-wait disabled:opacity-70 disabled:hover:bg-white"
          >
            {exporting ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
            {exporting ? "Exporting…" : "Export CSV"}
          </button>
        )}
      </div>

      {/* 2. Status cards (M3): counts over all users; a click filters the list */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5">
          <StatusCard
            label="All users"
            count={countsData?.total}
            loading={countsLoading}
            selected={card === "all"}
            onClick={() => card !== "all" && navigate({ card: "all", page: 1 })}
          />
          <StatusCard
            label="Subscribed"
            dot="bg-[#2D7A58]"
            count={countsData?.subscribed}
            loading={countsLoading}
            selected={card === "subscribed"}
            onClick={() => card !== "subscribed" && navigate({ card: "subscribed", page: 1 })}
          />
          <StatusCard
            label="On trial"
            dot="bg-[#DEB065]"
            count={countsData?.on_trial}
            loading={countsLoading}
            selected={card === "on_trial"}
            onClick={() => card !== "on_trial" && navigate({ card: "on_trial", page: 1 })}
          />
          <StatusCard
            label="Expired"
            dot="bg-[#8C857B]"
            count={countsData ? countsData.expired + countsData.cancels : undefined}
            loading={countsLoading}
            selected={card === "expired"}
            title={
              countsData && countsData.cancels > 0
                ? `Includes ${countsData.cancels.toLocaleString("en-GB")} that ${countsData.cancels === 1 ? "cancels" : "cancel"} at the end of the period`
                : "Includes subscriptions that cancel at the end of the period"
            }
            onClick={() => card !== "expired" && navigate({ card: "expired", page: 1 })}
          />
          <StatusCard
            label="Blocked"
            dot="bg-[#D44333]"
            count={countsData?.blocked}
            loading={countsLoading}
            selected={card === "blocked"}
            onClick={() => card !== "blocked" && navigate({ card: "blocked", page: 1 })}
          />
        </div>
        {!!counts.error && !countsData && (
          <p className="text-xs text-stone-500">
            Couldn&apos;t load the counts: {errorMessage(counts.error)}{" "}
            <button
              type="button"
              onClick={counts.refetch}
              className="font-semibold text-[#D4704B] hover:underline cursor-pointer"
            >
              Retry
            </button>
          </p>
        )}
      </div>

      {/* 3. Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-72">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-stone-400" />
            <input
              type="search"
              value={searchInput}
              maxLength={SEARCH_MAX}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by name or email"
              className="w-full bg-white border border-[#E2DDD5] rounded-full pl-9 pr-4 py-2 text-xs text-stone-900 placeholder:text-stone-400 outline-none focus:border-[#D4704B] transition-colors shadow-2xs"
            />
          </div>

          <FilterDropdown
            label={planLabel}
            value={plan}
            options={PLAN_OPTIONS}
            onSelect={(value) => navigate({ plan: value, page: 1 })}
            widthClass="w-40"
          />

          <FilterDropdown
            label={`Joined: ${joinedLabel.toLowerCase()}`}
            value={joined}
            options={JOINED_OPTIONS}
            onSelect={(value) => navigate({ joined: value, page: 1 })}
            widthClass="w-40"
          />

          <FilterDropdown
            label={`Sort: ${sortLabel}`}
            value={sort}
            options={SORT_OPTIONS}
            onSelect={(value) => navigate({ sort: value, page: 1 })}
            widthClass="w-48"
          />
        </div>

        {meta && (
          <span className="text-xs text-stone-400">
            {hasFilters ? `${meta.total.toLocaleString("en-GB")} matching` : `${meta.total.toLocaleString("en-GB")} users`}
          </span>
        )}
      </div>

      {/* 3. Users Table */}
      <div className="bg-white rounded-2xl border border-[#EAE5DD] shadow-2xs overflow-hidden">
        {list.error && !data ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-stone-900">Couldn&apos;t load users</p>
            <p className="text-xs text-stone-500">{errorMessage(list.error)}</p>
            <button
              type="button"
              onClick={list.refetch}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
            >
              <RotateCw className="size-3.5" />
              Retry
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className={cn("w-full text-left text-sm transition-opacity", isRefreshing && "opacity-60")}>
              <thead>
                <tr className="border-b border-[#F0ECE5] text-[11px] font-semibold tracking-wider text-stone-400 uppercase bg-[#FAF8F5]/50">
                  <th className="py-3 px-5 font-semibold">USER</th>
                  <th className="py-3 px-4 font-semibold">PLAN</th>
                  <th className="py-3 px-4 font-semibold">STATUS</th>
                  <th className="py-3 px-4 font-semibold">RENEWS / ENDS</th>
                  <th className="py-3 px-4 font-semibold">SESSIONS</th>
                  <th className="py-3 px-4 font-semibold">LAST ACTIVE</th>
                  <th className="py-3 px-4 text-right font-semibold">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EFE9]">
                {showSkeleton &&
                  Array.from({ length: PAGE_SIZE }, (_, i) => (
                    <tr key={`skeleton-${i}`}>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <div className="size-9 rounded-full bg-stone-100 animate-pulse" />
                          <div className="space-y-1.5">
                            <div className="h-3 w-32 rounded bg-stone-100 animate-pulse" />
                            <div className="h-2.5 w-44 rounded bg-stone-100 animate-pulse" />
                          </div>
                        </div>
                      </td>
                      {Array.from({ length: 5 }, (_, j) => (
                        <td key={j} className="py-3.5 px-4">
                          <div className="h-3 w-14 rounded bg-stone-100 animate-pulse" />
                        </td>
                      ))}
                      <td />
                    </tr>
                  ))}

                {rows.map((user) => (
                  <tr
                    key={user.id}
                    onClick={() => setSelected(user)}
                    className="hover:bg-[#FAF8F5]/80 transition-colors group cursor-pointer"
                  >
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3">
                        <UserAvatar key={user.avatarUrl ?? "none"} user={user} size="sm" />
                        <div className="min-w-0">
                          <p className="font-semibold text-stone-900 group-hover:text-[#D4704B] transition-colors leading-tight truncate">
                            {displayName(user)}
                          </p>
                          <p className="text-xs text-stone-400 mt-0.5 truncate">{user.email}</p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap text-xs font-medium">
                      {user.plan ? (
                        <span className="text-stone-600">{PLAN_NAME[user.plan]}</span>
                      ) : (
                        <span className="text-stone-400">No plan</span>
                      )}
                    </td>

                    {/* Subscription status (M3); blocked wins */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <SubscriptionStatusBadge user={user} />
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                      {user.currentSubscription ? (
                        (() => {
                          const r = renewalOf(user.currentSubscription);
                          return (
                            <span className="text-stone-600">
                              {r.label} {formatDate(r.date || null)}
                            </span>
                          );
                        })()
                      ) : (
                        <span className="text-stone-400">No subscription</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap text-stone-800 text-xs font-semibold">
                      {user.stats.totalSessions.toLocaleString("en-GB")}
                    </td>

                    <td
                      className="py-3.5 px-4 whitespace-nowrap text-xs text-stone-400"
                      title={user.lastActiveAt ? formatDateTime(user.lastActiveAt) : undefined}
                    >
                      {user.lastActiveAt ? formatRelativeTime(user.lastActiveAt) : "Never"}
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        aria-label={`Open ${user.email}`}
                        className="p-1 rounded-md text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelected(user);
                        }}
                      >
                        <MoreHorizontal className="size-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Empty state */}
            {data && rows.length === 0 && !list.isLoading && (
              <div className="p-10 text-center space-y-2 border-t border-[#F0ECE5]">
                {hasFilters ? (
                  <>
                    <p className="text-sm font-semibold text-stone-900">No users match these filters</p>
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="text-xs font-semibold text-[#D4704B] hover:underline cursor-pointer"
                    >
                      Clear filters
                    </button>
                  </>
                ) : (
                  <p className="text-sm font-semibold text-stone-900">No users yet</p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Pagination footer */}
        {!(list.error && !data) && (
          <div className="p-4 flex items-center justify-between border-t border-[#F0ECE5] text-xs text-stone-500">
            <div>
              {!meta ? (
                <span className="inline-block h-3 w-28 rounded bg-stone-100 animate-pulse align-middle" />
              ) : meta.total === 0 ? (
                "0 results"
              ) : (
                `Showing ${from}–${to} of ${meta.total.toLocaleString("en-GB")}`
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

      {/* 4. User Detail Modal */}
      {selected && shown && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-2xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`User ${selected.email}`}
            className="bg-white rounded-3xl border border-[#EAE5DD] shadow-2xl w-full max-w-lg p-7 space-y-6 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <UserAvatar key={selected.avatarUrl ?? "none"} user={selected} size="lg" />
                <div className="min-w-0">
                  <h2 className="text-xl font-bold text-stone-900 leading-tight truncate">{displayName(selected)}</h2>
                  <p className="text-xs text-stone-500 mt-0.5 truncate">{selected.email}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <SubscriptionStatusBadge user={shown} />
                    {shown.plan && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[#EFECE6] text-[#78716C]">
                        {PLAN_NAME[shown.plan]}
                      </span>
                    )}
                    {fullDetail?.hasSandboxSubscription && (
                      <span
                        title="Has a sandbox (test) purchase. Sandbox purchases aren't counted anywhere."
                        className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[#EEF1F7] text-[#4B5B7A] border border-[#DCE2EE]"
                      >
                        Sandbox
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={statusBusy}
                aria-label="Close"
                className="size-8 rounded-full bg-stone-100 text-stone-400 hover:text-stone-700 flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Section 1: SUBSCRIPTION (M3, production only, D2) */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold tracking-wider text-stone-400 uppercase">SUBSCRIPTION</span>
              <div className="bg-[#FAF7F2] border border-[#EAE5DD] rounded-2xl p-4.5 space-y-3.5">
                <SubscriptionGrid
                  user={shown}
                  firstPayment={fullDetail?.firstPayment}
                  detailLoading={detailLoading}
                  detailFailed={detailFailed}
                />

                {detailFailed && (
                  <div className="flex items-start gap-2 rounded-xl border border-[#F2D9A6] bg-[#FFF8EB] p-2.5 text-xs text-[#8A5A12]">
                    <AlertTriangle className="size-4 shrink-0 mt-px" />
                    <p>
                      Couldn&apos;t load all details: {errorMessage(detail.error)}{" "}
                      <button type="button" onClick={detail.refetch} className="font-semibold underline cursor-pointer">
                        Retry
                      </button>
                    </p>
                  </div>
                )}

                <div className="flex items-center gap-2 bg-[#F6F3EE] p-2.5 rounded-xl border border-stone-200/50 text-xs text-stone-600">
                  <Info className="size-4 shrink-0 text-stone-400" />
                  <span>Plans can only be changed by the user in their App Store account.</span>
                </div>
              </div>
            </div>

            {/* Section 2: ACTIVITY */}
            <div className="space-y-2.5">
              <span className="text-[11px] font-bold tracking-wider text-stone-400 uppercase">ACTIVITY</span>
              <div className="grid grid-cols-4 gap-2.5">
                {[
                  { value: shown.stats.totalSessions.toLocaleString("en-GB"), label: "Sessions" },
                  { value: formatMinutes(shown.stats.totalSeconds), label: "Total time" },
                  { value: shown.stats.currentStreak.toLocaleString("en-GB"), label: "Day streak" },
                  {
                    value: (
                      <DetailValue loading={detailLoading} failed={detailFailed}>
                        {fullDetail?.favouritesCount.toLocaleString("en-GB")}
                      </DetailValue>
                    ),
                    label: "Favourites",
                  },
                ].map((box) => (
                  <div key={box.label} className="bg-[#FAF8F5] border border-[#EAE5DD] rounded-xl p-3 text-center">
                    <p className="text-lg font-bold text-stone-900">{box.value}</p>
                    <p className="text-[11px] text-stone-400 mt-0.5">{box.label}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 pt-1 text-xs text-stone-500">
                <div className="flex items-center justify-between">
                  <span>Joined</span>
                  <span className="font-medium text-stone-800">{formatDate(selected.createdAt)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Last active</span>
                  <span
                    className="font-medium text-stone-800"
                    title={selected.lastActiveAt ? formatDateTime(selected.lastActiveAt) : undefined}
                  >
                    {selected.lastActiveAt ? formatRelativeTime(selected.lastActiveAt) : "Never"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Device</span>
                  <span
                    className="font-medium text-stone-800"
                    title={fullDetail?.lastDevice ? deviceTitle(fullDetail.lastDevice) : undefined}
                  >
                    <DetailValue loading={detailLoading} failed={detailFailed}>
                      {fullDetail?.lastDevice ? formatDevice(fullDetail.lastDevice) : "No device yet"}
                    </DetailValue>
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Country</span>
                  <span className="font-medium text-stone-800">{countryName(selected.country)}</span>
                </div>
              </div>
            </div>

            {/* Section 3: ACCOUNT ACTIONS (block/unblock U2, delete M7) */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold tracking-wider text-stone-400 uppercase">ACCOUNT ACTIONS</span>
              {selected.status === "active" ? (
                <div className="flex items-center justify-between gap-3 border border-[#EAE5DD] rounded-2xl p-3.5 bg-white">
                  <div className="flex items-start gap-2.5">
                    <Ban className="size-4 text-[#D44333] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-semibold text-stone-900">Block account</p>
                      <p className="text-[11px] text-stone-400">Signs them out and blocks sign-in. Billing is unaffected.</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmAction("blocked")}
                    disabled={statusBusy}
                    className="px-3.5 py-1.5 rounded-full border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    Block
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 border border-[#F7D2C7] rounded-2xl p-3.5 bg-[#FFF9F7]">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="size-4 text-[#2D7A58] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-semibold text-stone-900">Unblock account</p>
                      <p className="text-[11px] text-stone-400">
                        {selected.blockedAt ? `Blocked on ${formatDateTime(selected.blockedAt)}. ` : ""}
                        They can sign in again after this.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmAction("active")}
                    disabled={statusBusy}
                    className="px-3.5 py-1.5 rounded-full border border-stone-200 bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    Unblock
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 border border-[#F7D2C7] rounded-2xl p-3.5 bg-white">
                <div className="flex items-start gap-2.5">
                  <Trash2 className="size-4 text-[#D44333] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-stone-900">Delete account</p>
                    <p className="text-[11px] text-stone-400">
                      Permanently removes the account and its data. Doesn&apos;t cancel a store subscription.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmAction("delete")}
                  disabled={statusBusy}
                  className="px-3.5 py-1.5 rounded-full border border-[#F7D2C7] text-xs font-semibold text-[#D44333] hover:bg-[#FFF5F2] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Delete
                </button>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="pt-3 border-t border-[#F0ECE5] flex items-center justify-between">
              <a
                href={`mailto:${selected.email}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
              >
                <Mail className="size-3.5 text-stone-500" />
                Email user
              </a>

              <button
                type="button"
                onClick={closeModal}
                disabled={statusBusy}
                className="px-6 py-2 rounded-full bg-[#22201E] text-white text-xs font-semibold hover:bg-[#383430] transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Block / unblock confirmation (B5) */}
      {selected && confirmAction && confirmAction !== "delete" && (
        <ConfirmDeleteDialog
          title={confirmAction === "blocked" ? "Block this account?" : "Unblock this account?"}
          description={
            <>
              <p className="font-semibold text-stone-800 break-words">
                {selected.name ? `${selected.name} · ` : ""}
                {selected.email}
              </p>
              <p className="mt-1.5">
                {confirmAction === "blocked"
                  ? "They are signed out on every device right away and can't sign in until unblocked. Their App Store or Google Play subscription is not affected."
                  : "They can sign in again. They were signed out when blocked, so they need to sign in once more."}
              </p>
            </>
          }
          busy={statusBusy}
          onCancel={() => setConfirmAction(null)}
          onConfirm={applyStatus}
          confirmLabel={confirmAction === "blocked" ? "Block" : "Unblock"}
          busyLabel={confirmAction === "blocked" ? "Blocking…" : "Unblocking…"}
          tone={confirmAction === "blocked" ? "danger" : "neutral"}
        />
      )}

      {/* 6. Delete confirmation (M7). Warns about a renewing store subscription (D5). */}
      {selected && confirmAction === "delete" && (
        <ConfirmDeleteDialog
          title="Delete this account?"
          description={
            <>
              <p className="font-semibold text-stone-800 break-words">
                {selected.name ? `${selected.name} · ` : ""}
                {selected.email}
              </p>
              <p className="mt-1.5">
                Deletes the account, sign-ins, favourites and practice history, and signs them out everywhere. This
                can&apos;t be undone. Payment records are kept without the user.
              </p>
              <DeleteSubscriptionNote
                loading={!detailReady && !detail.error}
                failed={!!detail.error}
                onRetry={detail.refetch}
                subscription={liveSub}
              />
            </>
          }
          busy={statusBusy}
          confirmDisabled={!detailReady && !detail.error}
          onCancel={() => setConfirmAction(null)}
          onConfirm={deleteUser}
          confirmLabel="Delete account"
          busyLabel="Deleting…"
        />
      )}
    </div>
  );
}

// Modal: Plan, Store, Renews/ends (from the row) and First charge (detail).
function SubscriptionGrid({
  user,
  firstPayment,
  detailLoading,
  detailFailed,
}: {
  user: AdminUserRow;
  firstPayment: AdminUserFirstPayment | null | undefined;
  detailLoading: boolean;
  detailFailed: boolean;
}) {
  const sub = user.currentSubscription;
  const renewal = sub ? renewalOf(sub) : null;
  const planText = !sub ? "No subscription" : sub.trial ? `Free trial → ${PLAN_NAME[sub.plan]}` : PLAN_NAME[sub.plan];
  const cell = (label: string, value: React.ReactNode, muted = false, extra?: React.ReactNode) => (
    <div>
      <span className="text-stone-400 block">{label}</span>
      <span className={cn("font-semibold mt-0.5 block", muted ? "text-stone-400" : "text-stone-900")}>{value}</span>
      {extra}
    </div>
  );
  return (
    <div className="grid grid-cols-2 gap-4 text-xs">
      {cell("Plan", planText, !sub)}
      {cell("Store", sub ? STORE_NAME[sub.store] : DASH, !sub)}
      {renewal
        ? cell(
            renewal.label,
            formatDate(renewal.date || null),
            false,
            sub?.trial && (
              <span className="text-stone-400 block mt-0.5">
                Day {sub.trial.day} of {sub.trial.days}
              </span>
            )
          )
        : cell("Renews / ends", DASH, true)}
      {cell(
        "First charge",
        <DetailValue loading={detailLoading} failed={detailFailed}>
          {firstPayment ? formatFirstPayment(firstPayment) : "No charge yet"}
        </DetailValue>,
        !detailLoading && !detailFailed && !firstPayment
      )}
    </div>
  );
}

// What happens to the user's store subscription. Never silent: while the
// check loads, Delete waits; if it failed, the dialog says so (D5).
function DeleteSubscriptionNote({
  loading,
  failed,
  onRetry,
  subscription,
}: {
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  subscription: AdminUserSubscription | null | undefined;
}) {
  if (loading) {
    return <p className="mt-3 text-stone-400">Checking for a store subscription…</p>;
  }
  if (failed) {
    return (
      <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#F2D9A6] bg-[#FFF8EB] p-2.5 text-[#8A5A12]">
        <AlertTriangle className="size-4 shrink-0 mt-px" />
        <p>
          Couldn&apos;t check whether this user has a renewing subscription. If they do, the store keeps charging
          after the delete.{" "}
          <button type="button" onClick={onRetry} className="font-semibold underline cursor-pointer">
            Retry
          </button>
        </p>
      </div>
    );
  }
  if (!subscription) return null;

  const store = STORE_LABEL[subscription.store];
  if (!subscription.autoRenew) {
    return (
      <p className="mt-3">
        Their {subscription.plan} subscription ({store}) is cancelled and ends on{" "}
        {formatDate(subscription.currentPeriodEnd)}.
      </p>
    );
  }
  return (
    <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#F7D2C7] bg-[#FFF5F2] p-2.5 text-[#A3362A]">
      <AlertTriangle className="size-4 shrink-0 mt-px" />
      <p>
        This user has a <strong>renewing {subscription.plan} subscription</strong> on {store}
        {subscription.renewsAt ? ` (renews ${formatDate(subscription.renewsAt)})` : ""}. Deleting the account does{" "}
        <strong>not</strong> cancel it: the store keeps charging until the user cancels it in {store}.
      </p>
    </div>
  );
}
