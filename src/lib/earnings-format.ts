import type { AdminEarningsWindow } from "@/types/api";

// Earnings months are UTC "YYYY-MM" (M5).
const monthDate = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1));
};

export const monthName = (month: string, opts: { short?: boolean; year?: boolean } = {}) =>
  monthDate(month).toLocaleDateString("en-GB", {
    month: opts.short ? "short" : "long",
    ...(opts.year ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });

export const currentUtcMonth = (now = new Date()) => now.toISOString().slice(0, 7);

// Months from `first` to `last` (inclusive), newest first.
export const monthsBetween = (first: string, last: string) => {
  const out: string[] = [];
  const end = monthDate(first).getTime();
  for (let d = monthDate(last); d.getTime() >= end; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1))) {
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
};

// What the change chip compares with: "Oct", or "Nov 1–6" when the current
// month is compared with the same elapsed time of the previous one.
export const comparisonLabel = (previous: AdminEarningsWindow) => {
  const short = monthName(previous.month, { short: true });
  if (!previous.partial) return short;
  const lastDay = new Date(Date.parse(previous.to) - 1).getUTCDate();
  return lastDay === 1 ? `${short} 1` : `${short} 1–${lastDay}`;
};
