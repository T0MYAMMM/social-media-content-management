"use client";

import Link from "next/link";
import { ArrowRight, Bot, Instagram, AtSign, Images, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppMock } from "./AppMock";
import { useT } from "@/lib/i18n/provider";
import { useTrackCta } from "./site-tracker";

const TRUST = [
  { icon: Instagram, key: "instagram" },
  { icon: AtSign, key: "threads" },
  { icon: Bot, key: "ai" },
  { icon: Images, key: "media" },
] as const;

export function Hero() {
  const h = useT().landing.hero;
  const trackCta = useTrackCta();
  return (
    <section className="relative overflow-hidden">
      {/* warm radial wash behind the hero */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(60% 50% at 50% 0%, color-mix(in oklch, var(--brand) 12%, transparent), transparent 70%)",
        }}
      />
      <div className="mx-auto w-full max-w-6xl px-6 pt-28 pb-12 sm:pt-36">
        <div className="mx-auto max-w-3xl text-center">
          <div className="reveal flex justify-center" style={{ ["--d" as string]: "0s" }}>
            <span className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-card px-3 py-1 text-xs text-muted-foreground shadow-[var(--shadow-soft)]">
              <Sparkles className="size-3.5 text-brand" />
              {h.badge}
            </span>
          </div>

          <h1
            className="reveal mt-6 text-balance text-5xl sm:text-6xl md:text-7xl"
            style={{ ["--d" as string]: "0.06s" }}
          >
            {h.title}
          </h1>

          <p
            className="reveal mx-auto mt-6 max-w-2xl text-pretty text-lg text-muted-foreground"
            style={{ ["--d" as string]: "0.12s" }}
          >
            {h.body}
          </p>

          <div
            className="reveal mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row"
            style={{ ["--d" as string]: "0.18s" }}
          >
            <Button asChild size="lg" className="bg-brand text-brand-foreground hover:bg-brand/90">
              <Link href="/dashboard" onClick={() => trackCta("hero")}>
                {h.primary}
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="#pipeline">{h.secondary}</Link>
            </Button>
          </div>

          <ul
            className="reveal mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-sm text-muted-foreground"
            style={{ ["--d" as string]: "0.24s" }}
          >
            {TRUST.map(({ icon: Icon, key }) => (
              <li key={key} className="inline-flex items-center gap-2">
                <Icon className="size-4 text-brand" />
                {h.trust[key]}
              </li>
            ))}
          </ul>
        </div>

        <div className="reveal mt-16" style={{ ["--d" as string]: "0.3s" }}>
          <AppMock />
        </div>
      </div>
    </section>
  );
}
