import React from "react";

// ↑ green / ↓ red / → neutral chip with a label ("↑ 12% vs Oct").
export function ChangeChip({
  value,
  text,
  label,
  title,
}: {
  value: number; // sign decides the colour and arrow
  text: string; // e.g. "12%" or "9"
  label?: string; // e.g. "vs Oct"
  title?: string;
}) {
  const tone =
    value > 0 ? "bg-[#EBF5EE] text-[#2D7A58]" : value < 0 ? "bg-[#FDECE7] text-[#D44333]" : "bg-[#F1ECE6] text-[#6E645A]";
  const arrow = value > 0 ? "↑" : value < 0 ? "↓" : "→";
  return (
    <span className="inline-flex items-center gap-1.5" title={title}>
      <span className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-semibold ${tone}`}>
        {arrow} {text}
      </span>
      {label && <span className="text-xs text-stone-400">{label}</span>}
    </span>
  );
}

export const formatPct = (pct: number) =>
  `${Math.abs(pct).toLocaleString("en-GB", { maximumFractionDigits: 1 })}%`;
