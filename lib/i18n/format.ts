import { INTL_LOCALE, type Locale } from "./config";

type Vars = Record<string, string | number>;

/** Fill `{name}` placeholders in a dictionary string. Unknown names stay as they are. */
export function fmt(template: string, vars: Vars = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

/** A count-dependent string. Indonesian has one form, so `one` and `other` can match. */
export type PluralForms = { one: string; other: string };

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Locale-bound formatters for dates, numbers and relative times, all via `Intl`. */
export function createFormatter(locale: Locale) {
  const tag = INTL_LOCALE[locale];
  const plural = new Intl.PluralRules(tag);
  const compactNf = new Intl.NumberFormat(tag, { notation: "compact", maximumFractionDigits: 1 });
  const nf = new Intl.NumberFormat(tag);
  const rtf = new Intl.RelativeTimeFormat(tag, { numeric: "auto", style: "short" });

  const date = (value: number | Date, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) =>
    new Date(value).toLocaleDateString(tag, options);

  return {
    locale,
    tag,
    /** "3 Dec 2026" / "3 Des 2026" by default. */
    date,
    time: (value: number | Date, options: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" }) =>
      new Date(value).toLocaleTimeString(tag, options),
    dateTime: (value: number | Date, options: Intl.DateTimeFormatOptions) =>
      new Date(value).toLocaleString(tag, options),
    number: (value: number, options?: Intl.NumberFormatOptions) =>
      options ? new Intl.NumberFormat(tag, options).format(value) : nf.format(value),
    compact: (value: number) => compactNf.format(value),
    percent: (value: number, digits = 1) =>
      new Intl.NumberFormat(tag, { style: "percent", maximumFractionDigits: digits }).format(value),
    plural: (count: number, forms: PluralForms, vars: Vars = {}) =>
      fmt(plural.select(count) === "one" ? forms.one : forms.other, { count: nf.format(count), ...vars }),
    /** "5 min ago", "in 2 hr", "yesterday"; past a week it falls back to the date. */
    relative: (ts: number, now: number = Date.now()) => {
      const diff = ts - now;
      const abs = Math.abs(diff);
      if (abs < MINUTE) return rtf.format(0, "second");
      if (abs < HOUR) return rtf.format(Math.round(diff / MINUTE), "minute");
      if (abs < DAY) return rtf.format(Math.round(diff / HOUR), "hour");
      if (abs < 7 * DAY) return rtf.format(Math.round(diff / DAY), "day");
      return date(ts, diff < 0 ? { day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "short" });
    },
  };
}

export type Formatter = ReturnType<typeof createFormatter>;
