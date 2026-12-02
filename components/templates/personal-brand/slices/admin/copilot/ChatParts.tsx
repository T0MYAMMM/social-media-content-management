"use client";

import { Database } from "lucide-react";
import { SproutGlyph } from "@/components/shared/stage-glyph";
import { pillarDot } from "@/components/shared/pillar-label";
import { useI18n, useT } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

/** Copilot's mark: the sprout from the stage motif, on a soft grape tile. */
export function CopilotMark({ size = "sm" }: { size?: "sm" | "lg" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center bg-primary/12 text-accent-ink",
        size === "lg" ? "size-14 rounded-2xl" : "size-7 rounded-lg",
      )}
    >
      <SproutGlyph size={size === "lg" ? 28 : 16} />
    </span>
  );
}

/**
 * One turn. Copilot's replies read as the page (mark, name, open text);
 * the member's own turns sit in a quiet bubble on the right.
 */
export function MessageRow({
  role,
  content,
  sourceCount,
}: {
  role: "user" | "assistant";
  content: string;
  sourceCount: number;
}) {
  const { t, f } = useI18n();
  const c = t.copilot;
  if (role === "user") {
    return (
      <div className="flex justify-end">
        <p className="sr-only">{c.you}:</p>
        <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-surface-2 px-4 py-2.5 text-sm leading-relaxed text-foreground">
          {content}
        </div>
      </div>
    );
  }
  return (
    <div className="flex gap-3">
      <CopilotMark />
      <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
        <p className="text-xs font-semibold text-accent-ink">{c.title}</p>
        <div className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{content}</div>
        {sourceCount > 0 ? (
          <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Database className="size-3" aria-hidden />
            {f.plural(sourceCount, c.grounded)}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Copilot is writing: its mark with a breathing "Thinking…". */
export function ThinkingRow() {
  const c = useT().copilot;
  return (
    <div className="flex items-center gap-3" role="status">
      <CopilotMark />
      <span className="text-sm text-muted-foreground motion-safe:animate-pulse">{c.thinking}</span>
    </div>
  );
}

/**
 * A fresh chat: what Copilot can do and prompts to start from, built from
 * the brand's content pillars. Viewers get a reading note instead.
 */
export function EmptyChat({
  readOnly,
  starters,
  indexedCount,
  onPick,
}: {
  readOnly: boolean;
  starters: { text: string; pillarIndex?: number }[];
  /** Items in the knowledge index, when known. */
  indexedCount: number | null;
  onPick: (prompt: string) => void;
}) {
  const { t, f } = useI18n();
  const c = t.copilot;
  return (
    <div className="flex flex-col items-center py-10 text-center sm:py-16">
      <CopilotMark size="lg" />
      <h2 className="mt-5 font-display text-2xl leading-tight font-bold tracking-tight text-balance sm:text-3xl">
        {readOnly ? c.viewerEmptyTitle : c.emptyTitle}
      </h2>
      <p className="mt-2 max-w-md text-sm text-pretty text-muted-foreground">
        {readOnly ? c.viewerEmptyBody : c.emptyBody}
      </p>
      {!readOnly && indexedCount != null && indexedCount > 0 ? (
        <p className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
          <Database className="size-3 text-accent-ink" aria-hidden />
          {f.plural(indexedCount, c.grounded)}
        </p>
      ) : null}
      {!readOnly && starters.length > 0 ? (
        <ul className="mt-8 grid w-full max-w-xl gap-2 sm:grid-cols-2">
          {starters.map((s) => (
            <li key={s.text}>
              <button
                type="button"
                onClick={() => onPick(s.text)}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left text-sm text-foreground transition-colors outline-none hover:border-primary/50 hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
              >
                {s.pillarIndex != null ? (
                  <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", pillarDot(s.pillarIndex))} />
                ) : null}
                <span className="min-w-0 flex-1">{s.text}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
