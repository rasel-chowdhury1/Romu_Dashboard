import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { CategoryBadge } from "./category-badge";
import { PlacementBadge } from "./placement-badge";
import { BreathingIconTile, CoverTile } from "./practice-tiles";
import { StatusBadge } from "@/components/ui/status-badge";
import { errorMessage } from "@/lib/api/errors";
import { formatRelativeTime } from "@/lib/format-relative-time";
import { formatDuration, placementLabel } from "@/lib/practice-format";
import type { AuditLogItem, StudioPracticeRow } from "@/types/api";

export const RECENT_ROWS = 6;

interface Props {
  rows: StudioPracticeRow[] | undefined; // newest update first, both types
  // Newest audit entry per practice id (M2): undefined while loading, null
  // when it couldn't be loaded (rows still show, without text).
  activity: Map<string, AuditLogItem> | null | undefined;
  error: unknown;
  onRetry: () => void;
}

const editHref = (row: StudioPracticeRow) => `/dashboard/${row.type}/edit/${row.id}`;

// "Rasel updated the cover" above the relative time; a short bar while the
// audit log loads; nothing when the practice has no entry or it failed.
function ActivityLine({ entry }: { entry: AuditLogItem | null | undefined }) {
  if (entry === undefined) return <div className="h-2.5 w-28 mb-1 rounded bg-stone-100 animate-pulse" />;
  if (!entry) return null;
  return (
    <p
      className="font-medium text-stone-600 max-w-[14rem] truncate"
      title={`${entry.text} · ${new Date(entry.createdAt).toLocaleString()}`}
    >
      {entry.text}
    </p>
  );
}

// The latest edited practices from the practice list (P1, B7), each with its
// newest audit entry as the activity line ("Rasel updated the cover", M2).
export function RecentlyUpdatedTable({ rows, activity, error, onRetry }: Props) {
  return (
    <div className="bg-white rounded-2xl border border-[#EAE5DD] shadow-2xs overflow-hidden">
      <div className="p-5 flex items-center justify-between border-b border-[#F0ECE5]">
        <div>
          <h2 className="text-base font-bold text-stone-900 leading-tight">Recently updated</h2>
          <p className="text-xs text-stone-400 mt-0.5">The last changes made to the library</p>
        </div>

        <Link
          href="/dashboard/meditation"
          className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600 hover:text-stone-900 transition-colors"
        >
          View all
          <ChevronRight className="size-3.5" />
        </Link>
      </div>

      {!rows && error ? (
        <div className="p-10 text-center space-y-2">
          <p className="text-sm text-stone-600">{errorMessage(error, "Couldn't load the recent changes.")}</p>
          <button
            type="button"
            onClick={onRetry}
            className="text-xs font-semibold text-[#D4704B] hover:text-[#b85b37] cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : rows && rows.length === 0 ? (
        <div className="p-10 text-center space-y-2">
          <p className="text-sm text-stone-600">No practices yet.</p>
          <Link href="/dashboard/meditation/new" className="text-xs font-semibold text-[#D4704B] hover:text-[#b85b37]">
            New meditation
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#F0ECE5] text-[11px] font-semibold tracking-wider text-stone-400 uppercase bg-[#FAF8F5]/50">
                <th className="py-3 px-5 font-semibold">PRACTICE</th>
                <th className="py-3 px-4 font-semibold">CATEGORY</th>
                <th className="py-3 px-4 font-semibold">DURATION</th>
                <th className="py-3 px-4 font-semibold">STATUS</th>
                <th className="py-3 px-4 font-semibold">PLACEMENT</th>
                <th className="py-3 px-5 font-semibold">UPDATED</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3EFE9]" aria-busy={!rows}>
              {rows
                ? rows.map((row) => (
                    <tr key={row.id} className="hover:bg-[#FAF8F5]/80 transition-colors group">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          {row.type === "meditation" ? (
                            <CoverTile key={row.coverUrl ?? "none"} id={row.id} url={row.coverUrl} />
                          ) : (
                            <BreathingIconTile key={row.iconUrl ?? "none"} id={row.id} url={row.iconUrl} />
                          )}
                          <div className="min-w-0">
                            <Link
                              href={editHref(row)}
                              className="font-semibold text-stone-900 hover:text-[#D4704B] transition-colors leading-tight line-clamp-1 cursor-pointer"
                            >
                              {row.title}
                            </Link>
                            <p className="text-xs text-stone-400 mt-0.5 line-clamp-1">
                              {(row.type === "meditation" ? row.narratorName : row.subtitle) || "—"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {row.type === "meditation" ? (
                          row.category ? (
                            <CategoryBadge category={row.category.name} />
                          ) : (
                            <span className="text-stone-400">—</span>
                          )
                        ) : (
                          <CategoryBadge category="Breathing" />
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap text-stone-600 text-xs font-mono">
                        {row.type === "meditation" ? formatDuration(row.durationSeconds) : (row.pattern?.text ?? "—")}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusBadge status={row.status}>{row.status === "published" ? "Published" : "Draft"}</StatusBadge>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <PlacementBadge placement={placementLabel(row.placement)} />
                      </td>

                      <td className="py-3.5 px-5 whitespace-nowrap text-xs">
                        <ActivityLine entry={activity === undefined ? undefined : (activity?.get(row.id) ?? null)} />
                        <span className="text-stone-400" title={new Date(row.updatedAt).toLocaleString()}>
                          {formatRelativeTime(row.updatedAt)}
                        </span>
                      </td>
                    </tr>
                  ))
                : Array.from({ length: RECENT_ROWS }, (_, i) => (
                    <tr key={i}>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <div className="size-9 rounded-lg bg-stone-100 animate-pulse shrink-0" />
                          <div className="space-y-1.5">
                            <div className="h-3 w-40 rounded bg-stone-100 animate-pulse" />
                            <div className="h-2.5 w-24 rounded bg-stone-100 animate-pulse" />
                          </div>
                        </div>
                      </td>
                      {[20, 12, 16, 20, 16].map((w, j) => (
                        <td key={j} className="py-3.5 px-4">
                          <div className="h-3 rounded bg-stone-100 animate-pulse" style={{ width: `${w * 4}px` }} />
                        </td>
                      ))}
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
