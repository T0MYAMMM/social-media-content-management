import type { Metadata } from "next";
import { Parkinsans, Rubik } from "next/font/google";
import { ConvexClientProvider } from "@/components/convex-provider";
import { ThemeProvider } from "@/components/theme-provider";
import { BrandHead } from "@/components/brand-head";
import { Toaster } from "sonner";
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

export const metadata: Metadata = {
  title: { default: "Cadence — The social content OS for Instagram & Threads", template: "%s — Cadence" },
  description: "Cadence runs your content end-to-end — ideation, production, and release — for Instagram and Threads, with an AI copilot that learns your voice.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${display.variable}`} suppressHydrationWarning>
      <body className="font-sans antialiased">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <ConvexClientProvider>
            <BrandHead />
            {children}
          </ConvexClientProvider>
          <Toaster position="bottom-right" />
        </ThemeProvider>
      </body>
    </html>
  );
}
