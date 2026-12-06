"use client";

import type React from "react";
import { useEffect, useId } from "react";
import { cn } from "@/lib/utils";

// Asks before a destructive or account-level action (practice delete, user
// block/unblock). Escape and the backdrop cancel, except while the request
// runs. Defaults keep the original "Delete" wording.
export function ConfirmDeleteDialog({
  title,
  description,
  busy,
  onCancel,
  onConfirm,
  confirmLabel = "Delete",
  busyLabel = "Deleting…",
  tone = "danger",
  confirmDisabled = false,
}: {
  title: string;
  description: React.ReactNode;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  confirmLabel?: string;
  busyLabel?: string;
  tone?: "danger" | "neutral";
  // Holds only the confirm button (e.g. while a check loads); Cancel still works.
  confirmDisabled?: boolean;
}) {
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-2xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="bg-white rounded-2xl border border-[#EAE5DD] shadow-xl w-full max-w-sm p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150"
      >
        <div>
          <h2 id={titleId} className="text-lg font-bold text-stone-900 leading-tight break-words">
            {title}
          </h2>
          <div id={descId} className="text-xs text-stone-500 mt-1.5 leading-relaxed">
            {description}
          </div>
        </div>
        <div className="pt-3 border-t border-[#F0ECE5] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            autoFocus
            className="px-4 py-2 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy || confirmDisabled}
            className={cn(
              "px-5 py-2 rounded-full text-white text-xs font-semibold transition-colors shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
              tone === "danger" ? "bg-[#E56B55] hover:bg-[#d65c47]" : "bg-[#22201E] hover:bg-[#383430]"
            )}
          >
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
