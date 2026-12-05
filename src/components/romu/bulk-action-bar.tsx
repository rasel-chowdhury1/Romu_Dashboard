import React from "react";
import { cn } from "@/lib/utils";
import type { BulkAction } from "@/types/api";

interface BulkActionBarProps {
  selectedCount: number;
  onPublish?: () => void;
  onUnpublish?: () => void;
  onDelete?: () => void;
  onClear?: () => void;
  // The action that's running: every button is disabled and that one shows "…ing".
  busy?: BulkAction | null;
  className?: string;
}

const LABELS: Record<BulkAction, { idle: string; busy: string }> = {
  publish: { idle: "Publish", busy: "Publishing…" },
  unpublish: { idle: "Unpublish", busy: "Unpublishing…" },
  delete: { idle: "Delete", busy: "Deleting…" },
};

export function BulkActionBar({
  selectedCount,
  onPublish,
  onUnpublish,
  onDelete,
  onClear,
  busy = null,
  className,
}: BulkActionBarProps) {
  if (selectedCount <= 0) return null;

  const isBusy = busy !== null;
  const label = (action: BulkAction) => (busy === action ? LABELS[action].busy : LABELS[action].idle);
  const disabledStyle = "disabled:opacity-40 disabled:cursor-not-allowed";
  const neutral = cn("text-stone-300 enabled:hover:text-white transition-colors cursor-pointer", disabledStyle);

  return (
    <div
      className={cn(
        "w-full bg-[#242220] text-stone-100 rounded-xl px-4 py-2.5 flex items-center justify-between shadow-sm animate-in fade-in duration-150",
        className
      )}
      aria-busy={isBusy}
    >
      <div className="flex items-center gap-6 text-sm">
        <span className="font-medium text-stone-200">
          {selectedCount} selected
        </span>

        <button type="button" onClick={onPublish} disabled={isBusy} className={neutral}>
          {label("publish")}
        </button>

        <button type="button" onClick={onUnpublish} disabled={isBusy} className={neutral}>
          {label("unpublish")}
        </button>

        <button
          type="button"
          onClick={onDelete}
          disabled={isBusy}
          className={cn("text-[#E56B55] enabled:hover:text-[#f07b66] transition-colors cursor-pointer", disabledStyle)}
        >
          {label("delete")}
        </button>
      </div>

      <button
        type="button"
        onClick={onClear}
        disabled={isBusy}
        className={cn("text-xs text-stone-400 enabled:hover:text-stone-200 transition-colors cursor-pointer", disabledStyle)}
      >
        Clear selection
      </button>
    </div>
  );
}
