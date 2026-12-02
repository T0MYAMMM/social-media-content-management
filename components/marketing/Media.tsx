"use client";

import { Upload, ImageIcon, HardDrive, Link2, Camera } from "lucide-react";
import { Section, Eyebrow } from "./Section";
import { Card } from "@/components/ui/card";
import { useT } from "@/lib/i18n/provider";

const SOURCES = [
  { icon: Upload, key: "upload" },
  { icon: Camera, key: "photos" },
  { icon: HardDrive, key: "drive" },
  { icon: Link2, key: "url" },
  { icon: ImageIcon, key: "unsplash" },
] as const;

export function Media() {
  const c = useT().landing.media;
  return (
    <Section className="reveal">
      <div className="max-w-2xl">
        <Eyebrow>{c.eyebrow}</Eyebrow>
        <h2 className="mt-4 text-4xl sm:text-5xl">{c.title}</h2>
        <p className="mt-4 text-lg text-muted-foreground">{c.body}</p>
      </div>

      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {SOURCES.map(({ icon: Icon, key }, i) => (
          <Card
            key={key}
            className="reveal items-start gap-3 border-border/60 p-5 shadow-[var(--shadow-soft)]"
            style={{ ["--d" as string]: `${0.05 * i}s` }}
          >
            <span className="flex size-10 items-center justify-center rounded-lg bg-brand/10 text-brand">
              <Icon className="size-5" />
            </span>
            <h3 className="text-base font-medium">{c.sources[key].name}</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">{c.sources[key].note}</p>
          </Card>
        ))}
      </div>
    </Section>
  );
}
