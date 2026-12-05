import type { BulkSkipReason, PracticePlacement } from "@/types/api";

// 860 → "14:20"; null → "—".
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "—";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

// [1, 3, 5] → "1 · 3 · 5 min".
export const formatSessionLengths = (minutes: number[] | null | undefined): string =>
  minutes?.length ? `${minutes.join(" · ")} min` : "—";

export const placementLabel = (placement: PracticePlacement): string | undefined =>
  placement === "featured" ? "Featured" : placement === "recommended" ? "Recommended" : undefined;

// Stable per-id choice, so a row keeps its fallback colours across reloads.
const pick = <T,>(items: readonly T[], id: string): T => {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return items[hash % items.length];
};

// Shown when a meditation has no cover yet (the design's gradient tiles).
const GRADIENTS = [
  { from: "#E59F71", to: "#F3D5B5" },
  { from: "#B8B57F", to: "#DBD8A8" },
  { from: "#7A9AA8", to: "#A7C2CF" },
  { from: "#D48B77", to: "#EDBEB2" },
  { from: "#BDB09B", to: "#DCD4C7" },
  { from: "#8D9DA8", to: "#B3C3CF" },
  { from: "#E29D74", to: "#F5CEB2" },
  { from: "#ABA478", to: "#D3CC9E" },
] as const;

export const fallbackGradient = (id: string) => {
  const g = pick(GRADIENTS, id);
  return `linear-gradient(135deg, ${g.from}, ${g.to})`;
};

// Shown behind the default breathing glyph when there's no icon yet.
const ICON_THEMES = [
  { bg: "#E3EFE9", color: "#2A7253" },
  { bg: "#EAE6DE", color: "#78716C" },
  { bg: "#FDECE7", color: "#D4704B" },
] as const;

export const fallbackIconTheme = (id: string) => pick(ICON_THEMES, id);

// Why a bulk action skipped a row (POST /admin/practices/bulk).
const SKIP_REASON_LABELS: Record<BulkSkipReason, string> = {
  needs_audio: "needs audio",
  needs_cover: "needs a cover",
  already_published: "already published",
  already_draft: "already a draft",
  not_found: "no longer exists",
};

export const skipReasonLabel = (reason: BulkSkipReason): string => SKIP_REASON_LABELS[reason] ?? reason;
