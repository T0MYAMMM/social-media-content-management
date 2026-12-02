"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { DEFAULT_LOCALE, type Locale } from "./config";
import { getDictionaryFor, type Dictionary } from "./dictionaries";
import { createFormatter, fmt, type Formatter } from "./format";
import { setLocaleCookie } from "./actions";

type I18nContextValue = {
  locale: Locale;
  t: Dictionary;
  f: Formatter;
  fmt: typeof fmt;
  setLocale: (locale: Locale) => void;
};

function buildValue(locale: Locale, setLocale: (locale: Locale) => void): I18nContextValue {
  return { locale, t: getDictionaryFor(locale), f: createFormatter(locale), fmt, setLocale };
}

// Without a provider (unit tests, isolated renders) the UI falls back to English.
const I18nContext = React.createContext<I18nContextValue>(buildValue(DEFAULT_LOCALE, () => {}));

/**
 * Supplies the dictionary and formatters to Client Components. The root layout
 * resolves the locale on the server and passes it in, so the first render already
 * matches the server HTML.
 */
export function I18nProvider({ locale: initial, children }: { locale: Locale; children: React.ReactNode }) {
  const router = useRouter();
  const [locale, setLocaleState] = React.useState<Locale>(initial);

  // A server refresh can hand down a new locale; adopt it during render.
  const [seen, setSeen] = React.useState<Locale>(initial);
  if (seen !== initial) {
    setSeen(initial);
    setLocaleState(initial);
  }

  React.useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = React.useCallback(
    (next: Locale) => {
      setLocaleState(next);
      void setLocaleCookie(next).then(() => router.refresh());
    },
    [router],
  );

  const value = React.useMemo(() => buildValue(locale, setLocale), [locale, setLocale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Locale, dictionary, formatters and the language switch. */
export function useI18n(): I18nContextValue {
  return React.useContext(I18nContext);
}

/** The dictionary for the active locale. */
export function useT(): Dictionary {
  return React.useContext(I18nContext).t;
}
