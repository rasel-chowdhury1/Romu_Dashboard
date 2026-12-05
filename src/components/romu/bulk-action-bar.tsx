import React from "react";
import { cn } from "@/lib/utils";

interface BulkActionBarProps {
  selectedCount: number;
  onPublish?: () => void;
  onUnpublish?: () => void;
  onDelete?: () => void;
  onClear?: () => void;
  // Actions are shown but not clickable ("Coming soon"); Clear selection still works.
  disabled?: boolean;
  className?: string;
}

export function BulkActionBar({
  selectedCount,
  onPublish,
  onUnpublish,
  onDelete,
  onClear,
  disabled = false,
  className,
}: BulkActionBarProps) {
  if (selectedCount <= 0) return null;

  const actionProps = disabled ? { disabled: true, title: "Coming soon" } : {};
  const disabledStyle = "disabled:opacity-40 disabled:cursor-not-allowed";

  return (
    <div
      className={cn(
        "w-full bg-[#242220] text-stone-100 rounded-xl px-4 py-2.5 flex items-center justify-between shadow-sm animate-in fade-in duration-150",
        className
      )}
    >
      <div className="flex items-center gap-6 text-sm">
        <span className="font-medium text-stone-200">
          {selectedCount} selected
        </span>

        <button
          type="button"
          onClick={onPublish}
          {...actionProps}
          className={cn("text-stone-300 enabled:hover:text-white transition-colors cursor-pointer", disabledStyle)}
        >
          Publish
        </button>

        <button
          type="button"
          onClick={onUnpublish}
          {...actionProps}
          className={cn("text-stone-300 enabled:hover:text-white transition-colors cursor-pointer", disabledStyle)}
        >
          Unpublish
        </button>

        <button
          type="button"
          onClick={onDelete}
          {...actionProps}
          className={cn("text-[#E56B55] enabled:hover:text-[#f07b66] transition-colors cursor-pointer", disabledStyle)}
        >
          Delete
        </button>
      </div>

      <button
        type="button"
        onClick={onClear}
        className="text-xs text-stone-400 hover:text-stone-200 transition-colors cursor-pointer"
      >
        Clear selection
      </button>
    </div>
  );
}
