"use client";

import { Button } from "@/components/ui/button";
import { LOCALES, LOCALE_NAMES } from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n/provider";

/**
 * Compact language switch for the public site, where visitors have no user
 * menu. Shows the other language's code ("ID" on the English page, "EN" on the
 * Indonesian one) and names it in full for screen readers.
 */
export function LanguageToggle() {
  const { locale, setLocale, t } = useI18n();
  const next = LOCALES.find((l) => l !== locale) ?? locale;
  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-11 min-w-11 rounded-full px-3 text-xs font-semibold"
      onClick={() => setLocale(next)}
      aria-label={`${t.landing.language}: ${LOCALE_NAMES[next]}`}
      title={LOCALE_NAMES[next]}
      lang={next}
    >
      {next.toUpperCase()}
    </Button>
  );
}
