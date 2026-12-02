"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { Section, Eyebrow } from "./Section";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/provider";
import { useTrackCta } from "./site-tracker";

const TIERS = [
  { key: "solo", price: "$0", featured: false },
  { key: "studio", price: "$24", featured: true },
  { key: "agency", price: "$79", featured: false },
] as const;

export function Pricing() {
  const c = useT().landing.pricing;
  const trackCta = useTrackCta();
  return (
    <Section id="pricing" className="reveal">
      <div className="mx-auto max-w-2xl text-center">
        <div className="flex justify-center">
          <Eyebrow>{c.eyebrow}</Eyebrow>
        </div>
        <h2 className="mt-4 text-4xl sm:text-5xl">{c.title}</h2>
        <p className="mt-4 text-lg text-muted-foreground">{c.body}</p>
      </div>

      <div className="mt-12 grid items-start gap-6 lg:grid-cols-3">
        {TIERS.map((tier, i) => (
          <Card
            key={tier.key}
            className={cn(
              "reveal relative gap-0 p-7 shadow-[var(--shadow-soft)]",
              tier.featured
                ? "border-brand/40 shadow-[var(--shadow-lift)] lg:-translate-y-3"
                : "border-border/60",
            )}
            style={{ ["--d" as string]: `${0.07 * i}s` }}
          >
            {tier.featured && (
              <Badge className="absolute -top-3 left-7 bg-brand text-brand-foreground">
                {c.popular}
              </Badge>
            )}
            <h3 className="text-2xl">{c.tiers[tier.key].name}</h3>
            <p className="mt-1.5 text-sm text-muted-foreground">{c.tiers[tier.key].blurb}</p>

            <div className="mt-6 flex items-baseline gap-1">
              <span className="font-display text-4xl font-semibold">{tier.price}</span>
              <span className="text-sm text-muted-foreground">{c.perMonth}</span>
            </div>

            <Button
              asChild
              className={cn(
                "mt-6 w-full",
                tier.featured
                  ? "bg-brand text-brand-foreground hover:bg-brand/90"
                  : "",
              )}
              variant={tier.featured ? "default" : "outline"}
            >
              <Link href="/dashboard" onClick={() => trackCta("pricing")}>{c.tiers[tier.key].cta}</Link>
            </Button>

            <ul className="mt-7 space-y-3">
              {c.tiers[tier.key].features.map((f) => (
                <li key={f} className="flex gap-2.5 text-sm">
                  <Check className="mt-0.5 size-4 shrink-0 text-brand" />
                  <span className="text-muted-foreground">{f}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </Section>
  );
}
