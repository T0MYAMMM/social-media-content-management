/** Supported UI languages. English is the source of truth; Indonesian mirrors it. */
export const LOCALES = ["en", "id"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

/** Cookie that remembers the user's language choice. */
export const LOCALE_COOKIE = "cadence-locale";

/** One year, in seconds. */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** BCP 47 tag handed to `Intl` for dates, numbers and relative times. */
export const INTL_LOCALE: Record<Locale, string> = { en: "en", id: "id-ID" };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** Map one Accept-Language tag ("id-ID", "in", "en-GB") to a supported locale. */
function localeOfTag(tag: string): Locale | null {
  const primary = tag.trim().toLowerCase().split("-")[0];
  if (primary === "id" || primary === "in") return "id";
  if (primary === "en") return "en";
  return null;
}

/**
 * Parse an Accept-Language header into tags ordered by preference (highest q
 * first, header order breaking ties). Tags with q=0 are dropped.
 */
export function parseAcceptLanguage(header: string | null | undefined): string[] {
  if (!header) return [];
  return header
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      const qParam = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const q = qParam ? Number.parseFloat(qParam.slice(2)) : 1;
      return { tag: tag.trim(), q: Number.isFinite(q) ? q : 0, index };
    })
    .filter((entry) => entry.tag && entry.tag !== "*" && entry.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index)
    .map((entry) => entry.tag);
}

/**
 * Pick the UI language: a valid cookie wins, then the first supported language
 * in Accept-Language, then English.
 */
export function resolveLocale({
  cookie,
  acceptLanguage,
}: {
  cookie?: string | null;
  acceptLanguage?: string | null;
}): Locale {
  if (isLocale(cookie)) return cookie;
  for (const tag of parseAcceptLanguage(acceptLanguage)) {
    const locale = localeOfTag(tag);
    if (locale) return locale;
  }
  return DEFAULT_LOCALE;
}

/** Language names, each written in its own language for the switcher. */
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", id: "Bahasa Indonesia" };

/**
 * Locale in the browser without a provider (the global error page renders
 * outside the root layout): the cookie, then the browser languages.
 */
export function readBrowserLocale(): Locale {
  if (typeof document === "undefined") return DEFAULT_LOCALE;
  const cookie = document.cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${LOCALE_COOKIE}=`))
    ?.slice(LOCALE_COOKIE.length + 1);
  const acceptLanguage = typeof navigator === "undefined" ? null : navigator.languages?.join(",") ?? navigator.language;
  return resolveLocale({ cookie, acceptLanguage });
}
