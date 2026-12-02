import type { Metadata } from "next";
import { Parkinsans, Rubik } from "next/font/google";
import { ConvexClientProvider } from "@/components/convex-provider";
import { ThemeProvider } from "@/components/theme-provider";
import { BrandHead } from "@/components/brand-head";
import { Toaster } from "sonner";
import { I18nProvider } from "@/lib/i18n/provider";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import "./globals.css";

// Seed to Bloom pairing (tokens-b.json): Parkinsans' round, open shapes for titles
// and big numbers; Rubik's softened corners and sturdy numerals for the UI.
// next/font has no fallback metrics for Parkinsans, so skip the size-adjusted fallback.
const display = Parkinsans({
  subsets: ["latin"],
  variable: "--font-parkinsans",
  display: "swap",
  adjustFontFallback: false,
});
const ui = Rubik({ subsets: ["latin"], variable: "--font-rubik", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return {
    title: { default: t.meta.appTitle, template: "%s · Cadence" },
    description: t.meta.appDescription,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`${ui.variable} ${display.variable}`} suppressHydrationWarning>
      <body className="font-sans antialiased">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <I18nProvider locale={locale}>
            <ConvexClientProvider>
              <BrandHead />
              {children}
            </ConvexClientProvider>
            <Toaster position="bottom-right" />
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
