"use client";

import { Bot, Sparkles, Check } from "lucide-react";
import { Section, Eyebrow } from "./Section";
import { useT } from "@/lib/i18n/provider";

const FEATURES = ["voice", "library", "sketch"] as const;

export function Copilot() {
  const c = useT().landing.copilot;
  return (
    <Section id="copilot" className="reveal">
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <div>
          <Eyebrow>{c.eyebrow}</Eyebrow>
          <h2 className="mt-4 text-4xl sm:text-5xl">{c.title}</h2>
          <p className="mt-4 text-lg text-muted-foreground">{c.body}</p>

          <ul className="mt-8 space-y-5">
            {FEATURES.map((key) => (
              <li key={key} className="flex gap-3">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
                  <Check className="size-3.5" />
                </span>
                <div>
                  <p className="font-medium">{c.features[key].title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{c.features[key].body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <ChatMock />
      </div>
    </Section>
  );
}

function ChatMock() {
  const c = useT().landing.copilot.chat;
  return (
    <div className="overflow-hidden rounded-xl border border-border/60 bg-card shadow-[var(--shadow-lift)]">
      <div className="flex items-center gap-2 border-b border-border/60 bg-muted/40 px-4 py-3 text-sm font-medium">
        <Bot className="size-4 text-brand" />
        {c.title}
        <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground">
          <Sparkles className="size-3 text-brand" />
          {c.voiceOn}
        </span>
      </div>

      <div className="space-y-4 p-5">
        <div className="flex justify-end">
          <p className="max-w-[80%] rounded-2xl rounded-br-sm bg-brand px-4 py-2.5 text-sm text-brand-foreground">
            {c.prompt}
          </p>
        </div>

        <div className="flex justify-start">
          <div className="max-w-[88%] space-y-2.5 rounded-2xl rounded-bl-sm border border-border/60 bg-background px-4 py-3 text-sm">
            <p className="text-muted-foreground">
              {c.reply}
            </p>
            <ol className="space-y-2 text-foreground">
              {(["one", "two", "three"] as const).map((k) => (
                <li key={k}>
                  <span className="font-medium">{c.angles[k].title}</span> {c.angles[k].body}
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="rounded-md bg-brand/10 px-2 py-1 text-xs font-medium text-brand">
                {c.send}
              </span>
              <span className="rounded-md border border-border/60 px-2 py-1 text-xs text-muted-foreground">
                {c.draft}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
