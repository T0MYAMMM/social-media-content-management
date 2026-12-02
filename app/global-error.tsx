"use client";

// Root error boundary — replaces the whole document if the root layout itself
// throws. Must render its own <html>/<body> and avoid app providers/themes, so
// it reads the language straight from the cookie and the browser.
import { useSyncExternalStore } from "react";
import { DEFAULT_LOCALE, readBrowserLocale } from "@/lib/i18n/config";
import { getDictionaryFor } from "@/lib/i18n/dictionaries";
import { fmt } from "@/lib/i18n/format";

const noSubscribe = () => () => {};

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // English on the server pass, then the browser's choice after hydration.
  const locale = useSyncExternalStore(noSubscribe, readBrowserLocale, () => DEFAULT_LOCALE);
  const t = getDictionaryFor(locale);
  return (
    <html lang={locale}>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#0b0b0c",
          color: "#e7e7e7",
        }}
      >
        <div style={{ textAlign: "center", padding: "2rem", maxWidth: 420 }}>
          <h1 style={{ fontSize: "1.25rem", margin: 0 }}>{t.errorPages.globalTitle}</h1>
          <p style={{ color: "#9a9a9a", marginTop: 8, fontSize: ".9rem" }}>
            {t.errorPages.globalBody}
          </p>
          {error?.digest && (
            <p style={{ color: "#6a6a6a", fontSize: ".75rem", marginTop: 8 }}>
              {fmt(t.common.ref, { digest: error.digest })}
            </p>
          )}
          <button
            onClick={reset}
            style={{
              marginTop: 24,
              padding: "0.55rem 1.1rem",
              borderRadius: 8,
              border: "none",
              cursor: "pointer",
              background: "#e7e7e7",
              color: "#0b0b0c",
              fontWeight: 600,
            }}
          >
            {t.common.reload}
          </button>
        </div>
      </body>
    </html>
  );
}
