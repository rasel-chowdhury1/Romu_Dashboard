"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Search, Plus } from "lucide-react";
import { StatCardsGroup, type OverviewLibrary } from "@/components/romu/stat-cards-group";
import { RECENT_ROWS, RecentlyUpdatedTable } from "@/components/romu/recently-updated-table";
import { CalloutBanner } from "@/components/romu/callout-banner";
import { useAuth } from "@/components/auth/auth-provider";
import { useApiQuery } from "@/hooks/use-api-query";
import { categoriesApi } from "@/lib/api/categories";
import { overviewApi } from "@/lib/api/overview";
import { practicesApi } from "@/lib/api/practices";
import { auditLogsApi } from "@/lib/api/audit-logs";
import type { AuditLogItem } from "@/types/api";

// Interim library data until M1 (GET /admin/overview): the practice list
// returns one type per call (8 per page, newest update first) plus counts
// for both types. The newest RECENT_ROWS of both types are always within each
// type's first page, so merging the two first pages is exact.
async function loadPractices(signal: AbortSignal) {
  const [meditations, breathing, meditationDrafts] = await Promise.all([
    practicesApi.list({ type: "meditation" }, signal),
    practicesApi.list({ type: "breathing" }, signal),
    practicesApi.list({ type: "meditation", status: "draft" }, signal),
  ]);
  const recent = [...meditations.practices, ...breathing.practices]
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, RECENT_ROWS);
  return { counts: meditations.counts, drafts: meditationDrafts.meta.total, recent };
}

// M2: the newest audit entry of each row's practice, by practice id. Rows
// without an entry (data seeded outside the Studio) just show no text.
async function loadActivity(ids: string[], signal: AbortSignal): Promise<Map<string, AuditLogItem>> {
  if (!ids.length) return new Map();
  const { items } = await auditLogsApi.list(
    { entityType: "practice", entityIds: ids, latest: true, limit: ids.length },
    signal,
  );
  return new Map(items.map((item) => [item.entity.id, item]));
}

// "Good morning, Amanda" from the signed-in admin's first name and the
// browser clock; "Welcome back" when the admin has no name.
function greetingFor(name: string | undefined, now = new Date()) {
  const first = name?.trim().split(/\s+/)[0];
  if (!first) return "Welcome back";
  const hour = now.getHours();
  const part = hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 18 ? "afternoon" : "evening";
  return `Good ${part}, ${first}`;
}

export default function OverviewPage() {
  // The page renders only on the client behind AuthGate, so the clock can't
  // differ between server and client.
  const { admin } = useAuth();
  const greeting = greetingFor(admin?.name);

  // MOCK: the header search box isn't wired to anything yet.
  const [searchQuery, setSearchQuery] = useState("");

  const practices = useApiQuery(loadPractices, []);
  const categories = useApiQuery((signal) => categoriesApi.list(signal), []);
  const overview = useApiQuery((signal) => overviewApi.get(signal), []);
  // Re-runs whenever the rows change (a refetch of the same rows reloads the
  // text too, through the practices' updatedAt).
  const recentKey = practices.data?.recent.map((r) => `${r.id}@${r.updatedAt}`).join(",") ?? "";
  const activity = useApiQuery(
    (signal) => loadActivity(practices.data?.recent.map((r) => r.id) ?? [], signal),
    [recentKey],
  );

  const library: OverviewLibrary | undefined =
    practices.data && (categories.data || categories.error)
      ? {
          meditations: practices.data.counts.meditations,
          drafts: practices.data.drafts,
          published: Math.max(0, practices.data.counts.meditations - practices.data.drafts),
          breathing: practices.data.counts.breathing,
          categories: categories.data ? categories.data.length : null,
        }
      : undefined;

  const retryLibrary = () => {
    practices.refetch();
    categories.refetch();
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold tracking-wider text-stone-400 uppercase">Overview</span>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-stone-900 mt-0.5">{greeting}</h1>
          <p className="text-sm text-stone-500 mt-1">Here&apos;s what&apos;s live in the app today.</p>
        </div>

        {/* Search & Action Button */}
        <div className="flex items-center gap-3">
          {/* MOCK: search box (no search behind it yet) */}
          <div className="relative w-64">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-stone-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search meditations..."
              className="w-full bg-white border border-[#E2DDD5] rounded-full pl-9 pr-4 py-2 text-xs text-stone-900 placeholder:text-stone-400 outline-none focus:border-[#D4704B] transition-colors shadow-2xs"
            />
          </div>

          <Link
            href="/dashboard/meditation/new"
            className="inline-flex items-center gap-1.5 bg-[#22201E] text-white px-4 py-2 rounded-full text-xs font-medium hover:bg-[#33302C] transition-colors shrink-0 shadow-2xs cursor-pointer"
          >
            <Plus className="size-3.5" />
            New meditation
          </Link>
        </div>
      </div>

      {/* Users (M1) and Earnings (M5, owners only) from /admin/overview; Library is real (interim) */}
      <StatCardsGroup
        users={{ users: overview.data?.users, error: overview.error, onRetry: overview.refetch }}
        earnings={
          admin?.role === "owner"
            ? { earnings: overview.data?.earnings, error: overview.error, onRetry: overview.refetch }
            : null
        }
        library={library}
        error={practices.error}
        onRetry={retryLibrary}
      />

      {/* Activity text (M2) is optional: if it fails, the rows still show. */}
      <RecentlyUpdatedTable
        rows={practices.data?.recent}
        activity={activity.isLoading ? undefined : (activity.data ?? null)}
        error={practices.error}
        onRetry={practices.refetch}
      />

      <CalloutBanner type="tip">
        Changes publish to the app instantly. Use Draft to prepare a session before it goes live.
      </CalloutBanner>
    </div>
  );
}
