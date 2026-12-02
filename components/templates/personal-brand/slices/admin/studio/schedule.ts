// Date helpers for the schedule control. The picker is an <input type="datetime-local">,
// whose value is a wall-clock time in the BROWSER's timezone; we always show
// that timezone next to it and store an absolute epoch-ms timestamp.

const pad = (n: number) => String(n).padStart(2, "0");

/** Epoch ms -> "YYYY-MM-DDTHH:mm" in the local timezone (what datetime-local expects). */
export function toLocalInputValue(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "YYYY-MM-DDTHH:mm" (local) -> epoch ms, or null when empty/invalid. */
export function parseLocalInput(value: string): number | null {
  if (!value) return null;
  const ts = new Date(value).getTime();
  return Number.isNaN(ts) ? null : ts;
}

/** e.g. "Asia/Jakarta (UTC+07:00)" for the given instant. */
export function timezoneLabel(at: Date = new Date(), fallbackName = "local time"): string {
  const name = Intl.DateTimeFormat().resolvedOptions().timeZone || fallbackName;
  const offsetMin = -at.getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMin);
  return `${name} (UTC${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)})`;
}

/** e.g. "Wed, 28 Oct 2026, 14:30 GMT+7" for `locale` (a BCP 47 tag such as "id-ID"). */
export function formatWhen(ts: number, locale?: string): string {
  return new Date(ts).toLocaleString(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
}
