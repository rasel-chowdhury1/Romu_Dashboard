"use client";

// Pieces shared by the meditation and breathing editors (same look and
// behaviour on both pages).

import type { ReactNode } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, Info } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatRelativeTime } from "@/lib/format-relative-time";
import { cn } from "@/lib/utils";
import type { PracticeStatus, StudioPracticeDetail } from "@/types/api";

export const card = "bg-white rounded-2xl border border-[#EAE5DD] shadow-2xs";

export const inputClass = (invalid?: boolean) =>
  cn(
    "w-full bg-[#FAF8F5] border rounded-xl px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:bg-white transition-colors",
    invalid ? "border-[#E56B55] focus:border-[#E56B55]" : "border-[#E2DDD5] focus:border-[#D4704B]",
  );

export const formatBytes = (bytes: number | null) => {
  if (bytes == null) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export const announceReplaced = (replaced: { title: string } | null) =>
  replaced ? `Replaced “${replaced.title}” as featured.` : null;

// A save error the server words as "… before publishing …".
export const isPublishBlocker = (message: string | null) => !!message && /before publishing/i.test(message);

export function FormHeader({
  crumb,
  backHref,
  title,
  practice,
  dirty,
}: {
  crumb: string;
  backHref: string;
  title: string;
  practice: StudioPracticeDetail | null;
  dirty: boolean;
}) {
  return (
    <div>
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-900 transition-colors mb-2 cursor-pointer"
      >
        <ArrowLeft className="size-3.5" />
        {crumb}
      </Link>
      <div className="flex items-center gap-3 min-w-0">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-stone-900 truncate">{title}</h1>
        <StatusBadge status={practice?.status ?? "draft"}>
          {practice?.status === "published" ? "Published" : "Draft"}
        </StatusBadge>
      </div>
      <p className="text-xs text-stone-400 mt-1" title={practice ? new Date(practice.updatedAt).toLocaleString() : undefined}>
        {practice ? `Last saved ${formatRelativeTime(practice.updatedAt).toLowerCase()}` : "Not saved yet"}
        {dirty && <span className="text-[#B4682F]"> · Unsaved changes</span>}
      </p>
    </div>
  );
}

// Draft / Published. In create mode Published is locked.
export function StatusCard({
  value,
  onChange,
  lockPublished,
  blocked,
  hint,
}: {
  value: PracticeStatus;
  onChange: (value: PracticeStatus) => void;
  lockPublished: boolean;
  blocked: boolean;
  hint: string;
}) {
  return (
    <div className={cn(card, "p-5 space-y-3", blocked && "border-[#E56B55]")}>
      <h2 className="text-sm font-bold text-stone-900">Status</h2>
      <div className="flex items-center bg-[#F1ECE5] p-1 rounded-full" role="radiogroup" aria-label="Status">
        {(["draft", "published"] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={value === s}
            disabled={lockPublished && s === "published"}
            onClick={() => onChange(s)}
            className={cn(
              "flex-1 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer text-center disabled:cursor-not-allowed disabled:opacity-50",
              value === s ? "bg-[#22201E] text-white shadow-2xs font-semibold" : "text-stone-600 hover:text-stone-900",
            )}
          >
            {s === "draft" ? "Draft" : "Published"}
          </button>
        ))}
      </div>
      <p className="text-xs text-stone-400 leading-relaxed">{hint}</p>
    </div>
  );
}

export function PlacementCard({
  isFeatured,
  isRecommended,
  savedFeatured,
  replacedNotice,
  onChange,
}: {
  isFeatured: boolean;
  isRecommended: boolean;
  savedFeatured: boolean;
  replacedNotice: string | null;
  onChange: (key: "isFeatured" | "isRecommended", value: boolean) => void;
}) {
  return (
    <div className={cn(card, "p-5 space-y-4")}>
      <h2 className="text-sm font-bold text-stone-900">Placement</h2>
      <Toggle
        label="Featured"
        hint="Hero card on the Home screen"
        checked={isFeatured}
        onChange={(v) => onChange("isFeatured", v)}
      />
      <Toggle
        label="Recommended"
        hint="Shown in “Recommended for you”"
        checked={isRecommended}
        onChange={(v) => onChange("isRecommended", v)}
      />
      {(replacedNotice || (isFeatured && !savedFeatured)) && (
        <div className="flex items-start gap-2.5 bg-[#FEF7E8] border border-[#FCE3B4] rounded-xl p-3 text-xs text-[#7A4E15]">
          <Info className="size-4 shrink-0 text-[#9E641B] mt-0.5" />
          <p className="leading-snug">
            {replacedNotice ??
              "Only one session can be featured. Saving takes the spot from the current featured session, if there is one."}
          </p>
        </div>
      )}
    </div>
  );
}

// Created / Updated / plays.
export function PracticeDetailsCard({ practice, playsLabel }: { practice: StudioPracticeDetail; playsLabel: string }) {
  return (
    <div className={cn(card, "p-5 space-y-3")}>
      <h2 className="text-sm font-bold text-stone-900">Details</h2>
      <div className="space-y-2 text-xs">
        <div className="flex items-center justify-between text-stone-500">
          <span>Created</span>
          <span className="font-medium text-stone-800">{formatDate(practice.createdAt)}</span>
        </div>
        <div className="flex items-center justify-between text-stone-500">
          <span>Updated</span>
          <span className="font-medium text-stone-800" title={new Date(practice.updatedAt).toLocaleString()}>
            {formatRelativeTime(practice.updatedAt)}
          </span>
        </div>
        <div className="flex items-center justify-between text-stone-500">
          <span>{playsLabel}</span>
          <span className="font-semibold text-stone-800">{practice.playCount.toLocaleString()}</span>
        </div>
      </div>
    </div>
  );
}

// A 400 from save (publish blocked, a limit, …), shown above the action bar.
export function SaveErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="md:col-span-12 flex items-start gap-2.5 bg-[#FDF0ED] border border-[#F4C7BD] rounded-xl p-3 text-xs text-[#9A3B28]"
    >
      <AlertCircle className="size-4 shrink-0 mt-0.5" />
      <p className="leading-snug">{message}</p>
    </div>
  );
}

export function ActionBar({
  deleteLabel,
  onDelete,
  onCancel,
  saveLabel,
  canDelete,
  actionsLocked,
  busy,
  saveDisabled,
  lockedTitle,
}: {
  deleteLabel: string;
  onDelete: () => void;
  onCancel: () => void;
  saveLabel: ReactNode;
  canDelete: boolean;
  actionsLocked: boolean;
  busy: boolean;
  saveDisabled: boolean;
  lockedTitle?: string;
}) {
  return (
    <div className="md:col-span-12 pt-4 border-t border-[#EAE5DD] flex items-center justify-between">
      {canDelete ? (
        <button
          type="button"
          onClick={onDelete}
          disabled={actionsLocked}
          title={lockedTitle}
          className="text-xs font-semibold text-[#E56B55] hover:text-[#d45842] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {deleteLabel}
        </button>
      ) : (
        <span />
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="px-5 py-2 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saveDisabled}
          title={lockedTitle}
          className="px-5 py-2 rounded-full bg-[#22201E] text-white text-xs font-semibold hover:bg-[#383430] transition-colors shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saveLabel}
        </button>
      </div>
    </div>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-xs font-semibold text-stone-800">{label}</p>
        <p className="text-[11px] text-stone-400">{hint}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          "w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0",
          checked ? "bg-[#22201E]" : "bg-stone-200",
        )}
      >
        <span
          className={cn(
            "size-4 rounded-full bg-white absolute top-1 transition-transform shadow-2xs",
            checked ? "left-6" : "left-1",
          )}
        />
      </button>
    </div>
  );
}
