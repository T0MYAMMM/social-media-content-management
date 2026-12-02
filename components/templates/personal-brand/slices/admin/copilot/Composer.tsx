"use client";

import * as React from "react";
import { ArrowUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { useT } from "@/lib/i18n/provider";

/** Tallest the composer grows before it scrolls (about 8 lines). */
const MAX_HEIGHT_PX = 200;

/**
 * The message box: grows with its text up to a limit, Enter sends and
 * Shift+Enter adds a line. The hint under it says so.
 */
export function Composer({
  value,
  onChange,
  onSend,
  pending,
  textareaRef,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  pending: boolean;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const c = useT().copilot;
  const hintId = React.useId();

  // Fit the height to the text on every change (and after a send clears it).
  React.useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`;
    el.style.overflowY = el.scrollHeight > MAX_HEIGHT_PX ? "auto" : "hidden";
  }, [value, textareaRef]);

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Leave Enter alone while an input method is composing text.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onSend();
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="flex items-end gap-2 rounded-2xl border-[1.5px] border-input bg-card p-2 pl-4 transition-colors focus-within:border-ring">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={c.composerPlaceholder}
          aria-label={c.composerPlaceholder}
          aria-describedby={hintId}
          rows={1}
          className="min-h-11 flex-1 resize-none bg-transparent py-2.5 text-sm leading-relaxed outline-none placeholder:text-muted-foreground"
        />
        <Button
          size="icon"
          className="size-11 shrink-0 rounded-xl"
          onClick={onSend}
          disabled={pending || !value.trim()}
          aria-label={c.send}
        >
          {pending ? <Loader2 className="animate-spin" /> : <ArrowUp />}
        </Button>
      </div>
      <p id={hintId} className="mt-1.5 hidden px-1 text-xs text-muted-foreground sm:block">
        <Kbd>{c.enterKey}</Kbd> {c.toSend}, <Kbd>{c.shiftKey}</Kbd>+<Kbd>{c.enterKey}</Kbd> {c.forNewLine}
      </p>
    </div>
  );
}
