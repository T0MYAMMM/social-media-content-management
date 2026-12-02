"use client";

import { Layers, Clock, ShieldCheck, Compass } from "lucide-react";
import { Section, Eyebrow } from "./Section";
import { useT } from "@/lib/i18n/provider";

const POINTS = [
  { icon: Layers, key: "oneSystem" },
  { icon: Clock, key: "context" },
  { icon: ShieldCheck, key: "ship" },
  { icon: Compass, key: "rhythm" },
] as const;

export function Problem() {
  const c = useT().landing.problem;
  return (
    <Section className="reveal">
      <div className="max-w-2xl">
        <Eyebrow>{c.eyebrow}</Eyebrow>
        <h2 className="mt-4 text-4xl sm:text-5xl">{c.title}</h2>
        <p className="mt-4 text-lg text-muted-foreground">{c.body}</p>
      </div>

      <div className="mt-12 grid gap-6 sm:grid-cols-2">
        {POINTS.map(({ icon: Icon, key }, i) => (
          <div
            key={key}
            className="reveal flex gap-4"
            style={{ ["--d" as string]: `${0.06 * i}s` }}
          >
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-card text-brand shadow-[var(--shadow-soft)]">
              <Icon className="size-5" />
            </div>
            <div>
              <h3 className="text-lg font-medium">{c.points[key].title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{c.points[key].body}</p>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}
