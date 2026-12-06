import React from "react";
import Link from "next/link";
import { Users, CreditCard, Music } from "lucide-react";
import { errorMessage } from "@/lib/api/errors";
import type { AdminOverviewUsers } from "@/types/api";
import { SparklineChart } from "./sparkline-chart";

// Library numbers for the Overview (interim, from P1 + C1 until M1 exists).
export interface OverviewLibrary {
  meditations: number;
  published: number; // meditations only
  drafts: number; // meditations only
  breathing: number;
  categories: number | null; // null when the category list failed to load
}

interface LibraryCardProps {
  library: OverviewLibrary | undefined;
  error: unknown;
  onRetry: () => void;
}

interface UsersCardProps {
  users: AdminOverviewUsers | undefined;
  error: unknown;
  onRetry: () => void;
}

interface StatCardsGroupProps extends LibraryCardProps {
  users: UsersCardProps;
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const cardClass = "bg-white rounded-2xl border border-[#EAE5DD] p-5 flex flex-col justify-between shadow-2xs";
const chipClass = "inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-semibold";

export function StatCardsGroup({ users, ...library }: StatCardsGroupProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
      <UsersCard {...users} />
      <EarningsCard />
      <LibraryCard {...library} />
    </div>
  );
}

// Real (M1 GET /admin/overview, D1): verified users (blocked included), new
// users in the last 30 UTC days vs the 30 before, running total per day.
function UsersCard({ users, error, onRetry }: UsersCardProps) {
  const header = (
    <div className="flex items-center justify-between text-stone-500 mb-3">
      <div className="flex items-center gap-2">
        <Users className="size-4 text-stone-500" />
        <span className="text-sm font-medium text-stone-700">Users</span>
      </div>
      <span className="text-xs text-stone-400">Last 30 days</span>
    </div>
  );

  if (!users) {
    if (error) {
      return (
        <div className={cardClass}>
          <div className="space-y-3">
            {header}
            <p className="text-xs text-stone-500">{errorMessage(error, "Couldn't load the user numbers.")}</p>
            <button
              type="button"
              onClick={onRetry}
              className="text-xs font-semibold text-[#D4704B] hover:text-[#b85b37] cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className={cardClass} aria-busy="true">
        <div>
          {header}
          <div className="h-8 w-40 rounded bg-stone-100 animate-pulse mb-4" />
          <div className="h-12 w-full rounded bg-stone-100 animate-pulse mb-2" />
        </div>
        <div className="pt-3 border-t border-[#F3EFE9]">
          <div className="h-3 w-32 rounded bg-stone-100 animate-pulse" />
        </div>
      </div>
    );
  }

  const { total, newLast30Days, newPrevious30Days, changePct, daily, subscriptions } = users;
  const comparison = `${plural(newLast30Days, "new user", "new users")} vs ${newPrevious30Days.toLocaleString()} in the previous 30 days`;

  let chip: React.ReactNode = null;
  if (changePct != null) {
    const tone =
      changePct > 0 ? "bg-[#EBF5EE] text-[#2D7A58]" : changePct < 0 ? "bg-[#FDECE7] text-[#D44333]" : "bg-[#F1ECE6] text-[#6E645A]";
    const arrow = changePct > 0 ? "↑" : changePct < 0 ? "↓" : "→";
    chip = (
      <div className="flex items-center gap-1.5" title={comparison}>
        <span className={`${chipClass} ${tone}`}>
          {arrow} {Math.abs(changePct).toLocaleString(undefined, { maximumFractionDigits: 1 })}%
        </span>
        <span className="text-xs text-stone-400">vs previous 30 days</span>
      </div>
    );
  } else if (newLast30Days > 0) {
    // Nothing to compare with in the previous window.
    chip = (
      <span className={`${chipClass} bg-[#F1ECE6] text-[#6E645A]`} title={comparison}>
        +{newLast30Days.toLocaleString()} new
      </span>
    );
  }

  return (
    <div className={cardClass}>
      <div>
        {header}

        <div className="flex items-baseline gap-2 mb-3 flex-wrap">
          <span className="text-3xl font-bold tracking-tight text-stone-900">{total.toLocaleString()}</span>
          {chip}
        </div>

        <div className="pt-1 pb-2">
          <SparklineChart data={daily.map((d) => d.total)} variant="users" height={48} />
        </div>
      </div>

      {/* M3: production only (D2); blocked users are in neither number. */}
      <div
        className="pt-3 border-t border-[#F3EFE9] text-xs text-stone-500"
        title={
          subscriptions.cancels > 0
            ? `Plus ${plural(subscriptions.cancels, "subscriber who cancels", "subscribers who cancel")} at the end of their period`
            : undefined
        }
      >
        <span className="font-medium text-stone-700">{subscriptions.onTrial.toLocaleString()}</span> on free trial
        {" · "}
        <span className="font-medium text-stone-700">{subscriptions.subscribed.toLocaleString()}</span> subscribed
      </div>
    </div>
  );
}

// MOCK (Phase 4: M5 GET /admin/earnings/summary) — every value in this card is hardcoded.
function EarningsCard() {
  // MOCK: monthly earnings trend
  const earningsSparkline = [2100, 2250, 2080, 2400, 2300, 2550, 2420, 2680, 2590, 2750, 2680, 2840];

  return (
    <div className={cardClass}>
      <div>
        <div className="flex items-center justify-between text-stone-500 mb-3">
          <div className="flex items-center gap-2">
            <CreditCard className="size-4 text-stone-500" />
            <span className="text-sm font-medium text-stone-700">Earnings</span>
          </div>
          <span className="text-xs text-stone-400">September</span>
        </div>

        <div className="flex items-baseline gap-2 mb-3">
          <span className="text-3xl font-bold tracking-tight text-stone-900">€2,840</span>
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-semibold bg-[#EBF5EE] text-[#2D7A58]">
              ↑ 12%
            </span>
            <span className="text-xs text-stone-400">vs Aug</span>
          </div>
        </div>

        <div className="pt-1 pb-2">
          <SparklineChart data={earningsSparkline} variant="earnings" height={48} />
        </div>
      </div>

      <div className="pt-3 border-t border-[#F3EFE9] text-xs text-stone-400">
        Net of App Store & Google Play fees
      </div>
    </div>
  );
}

// Real (interim): meditation/breathing counts from P1, category count from C1.
// "+N this month" needs M1 and isn't shown until then.
function LibraryCard({ library, error, onRetry }: LibraryCardProps) {
  const header = (
    <div className="flex items-center gap-2">
      <Music className="size-4 text-stone-500" />
      <span className="text-sm font-medium text-stone-700">Library</span>
    </div>
  );

  if (!library) {
    if (error) {
      return (
        <div className={cardClass}>
          <div className="space-y-3">
            {header}
            <p className="text-xs text-stone-500">{errorMessage(error, "Couldn't load the library numbers.")}</p>
            <button
              type="button"
              onClick={onRetry}
              className="text-xs font-semibold text-[#D4704B] hover:text-[#b85b37] cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className={cardClass} aria-busy="true">
        <div>
          <div className="flex items-center justify-between mb-3">
            {header}
            <div className="h-3 w-28 rounded bg-stone-100 animate-pulse" />
          </div>
          <div className="h-8 w-40 rounded bg-stone-100 animate-pulse mb-4" />
          <div className="h-2 w-full rounded-full bg-stone-100 animate-pulse mb-3" />
          <div className="h-3 w-36 rounded bg-stone-100 animate-pulse" />
        </div>
        <div className="pt-3 border-t border-[#F3EFE9]">
          <div className="h-3 w-32 rounded bg-stone-100 animate-pulse" />
        </div>
      </div>
    );
  }

  const { meditations, published, drafts, breathing, categories } = library;
  const publishedPct = meditations ? (published / meditations) * 100 : 0;
  const draftsPct = meditations ? (drafts / meditations) * 100 : 0;

  return (
    <div className={cardClass}>
      <div>
        <div className="flex items-center justify-between text-stone-500 mb-3">
          {header}
          <span className="text-xs text-stone-400">
            {categories == null ? "— categories" : plural(categories, "category", "categories")}
            {" · "}
            {breathing.toLocaleString()} breathing
          </span>
        </div>

        <div className="flex items-baseline gap-2 mb-4">
          <span className="text-3xl font-bold tracking-tight text-stone-900">{meditations.toLocaleString()}</span>
          <span className="text-sm text-stone-500">{meditations === 1 ? "meditation" : "meditations"}</span>
        </div>

        <div className="mb-3">
          <div className="h-2 w-full rounded-full overflow-hidden flex bg-stone-100 gap-1">
            {published > 0 && (
              <div
                className="h-full bg-[#5B9B78] rounded-full"
                style={{ width: `${publishedPct}%` }}
                title={`${published.toLocaleString()} published`}
              />
            )}
            {drafts > 0 && (
              <div
                className="h-full bg-[#DEB065] rounded-full"
                style={{ width: `${draftsPct}%` }}
                title={plural(drafts, "draft", "drafts")}
              />
            )}
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#5B9B78]" />
            <span className="font-semibold text-stone-800">{published.toLocaleString()}</span>
            <span className="text-stone-500">Published</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#DEB065]" />
            <span className="font-semibold text-stone-800">{drafts.toLocaleString()}</span>
            <span className="text-stone-500">{drafts === 1 ? "Draft" : "Drafts"}</span>
          </div>
        </div>
      </div>

      <div className="pt-3 border-t border-[#F3EFE9] text-xs font-medium text-stone-700">
        {drafts > 0 ? (
          <Link href="/dashboard/meditation?status=draft" className="hover:text-[#D4704B] transition-colors">
            {plural(drafts, "draft", "drafts")} not published yet
          </Link>
        ) : meditations > 0 ? (
          "Everything is published"
        ) : (
          "No meditations yet"
        )}
      </div>
    </div>
  );
}
