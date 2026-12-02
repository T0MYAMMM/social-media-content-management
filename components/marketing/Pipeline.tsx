"use client";

import { Lightbulb, PenSquare, CalendarDays, Check, ArrowRight } from "lucide-react";
import { Section, Eyebrow } from "./Section";
import { Card } from "@/components/ui/card";
import { useT } from "@/lib/i18n/provider";

const STAGES = [
  { icon: Lightbulb, key: "ideation" },
  { icon: PenSquare, key: "production" },
  { icon: CalendarDays, key: "scheduled" },
  { icon: Check, key: "published" },
] as const;

export function Pipeline() {
  const c = useT().landing.pipeline;
  return (
    <Section id="pipeline" className="reveal">
      <div className="max-w-2xl">
        <Eyebrow>{c.eyebrow}</Eyebrow>
        <h2 className="mt-4 text-4xl sm:text-5xl">{c.title}</h2>
        <p className="mt-4 text-lg text-muted-foreground">{c.body}</p>
      </div>

      <div className="mt-12 grid gap-4 lg:grid-cols-4">
        {STAGES.map(({ icon: Icon, key }, i) => (
          <div key={key} className="relative">
            <Card
              className="reveal h-full gap-0 border-border/60 p-6 shadow-[var(--shadow-soft)]"
              style={{ ["--d" as string]: `${0.06 * i}s` }}
            >
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-lg bg-brand/10 text-brand">
                  <Icon className="size-5" />
                </span>
                <span className="font-display text-sm text-muted-foreground">
                  0{i + 1}
                </span>
              </div>
              <h3 className="mt-4 text-xl">{c.stages[key].name}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{c.stages[key].line}</p>
              <p className="mt-3 text-xs font-medium text-brand">{c.stages[key].detail}</p>
            </Card>
            {i < STAGES.length - 1 && (
              <ArrowRight
                aria-hidden
                className="absolute -right-3 top-1/2 hidden size-5 -translate-y-1/2 text-border lg:block"
              />
            )}
          </div>
        ))}
      </div>
    </Section>
  );
}
