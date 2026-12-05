"use client";

// Row thumbnails for practice tables (list page, Overview).

import { useState } from "react";
import { fallbackGradient, fallbackIconTheme } from "@/lib/practice-format";

// Cover image, or the design's gradient tile when there's none (or it fails to load).
export function CoverTile({ id, url }: { id: string; url: string | null }) {
  const [failed, setFailed] = useState(false);
  if (url && !failed) {
    return (
      // Media storage URL (any origin), so no next/image.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className="size-9 rounded-lg shrink-0 shadow-2xs object-cover bg-stone-100"
      />
    );
  }
  return <div className="size-9 rounded-lg shrink-0 shadow-2xs" style={{ background: fallbackGradient(id) }} />;
}

// Uploaded icon, or the default concentric-rings glyph.
export function BreathingIconTile({ id, url }: { id: string; url: string | null }) {
  const [failed, setFailed] = useState(false);
  const theme = fallbackIconTheme(id);
  return (
    <div
      className="size-9 rounded-lg flex items-center justify-center shrink-0 shadow-2xs overflow-hidden"
      style={{ backgroundColor: theme.bg, color: theme.color }}
    >
      {url && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} className="size-6 object-contain" />
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-5"
        >
          <circle cx="12" cy="12" r="9" opacity="0.3" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" />
        </svg>
      )}
    </div>
  );
}
