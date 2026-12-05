const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

// "Last sign-in today at 08:02 from Vilnius" (local time). null when unknown.
export function formatLastSignIn(iso: string | null | undefined, city?: string | null, now = new Date()): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;

  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  const day = sameDay(date, now)
    ? "today"
    : sameDay(date, yesterday)
      ? "yesterday"
      : `on ${date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;

  return `Last sign-in ${day} at ${time}${city ? ` from ${city}` : ""}`;
}
