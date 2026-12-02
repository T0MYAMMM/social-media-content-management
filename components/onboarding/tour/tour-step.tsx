"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Dialog as DialogPrimitive, Popover as PopoverPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/provider";
import { fmt } from "@/lib/i18n/format";
import { isSidebarAnchor, type TourId, type TourStep, type TourStepKey } from "@/lib/onboarding/tours";
import { pickSide } from "@/lib/onboarding/tour-placement";
import { findAnchor, revealTarget } from "./dom";
import { useTargetRect, type TargetRect } from "./use-target-rect";

export type TourStepViewProps = {
  tourId: TourId;
  step: TourStep;
  index: number;
  total: number;
  mobile: boolean;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
};

/** Space between the target and the spotlight's edge. */
const PAD = 6;

/** One tour step: a spotlight and popover on desktop, a bottom sheet on mobile. */
export function TourStepView(props: TourStepViewProps) {
  // The mobile sheet does not point at the target, so it skips the tracking.
  const { rect, elRef } = useTargetRect(props.step.anchor, { enabled: !props.mobile });
  const found = rect !== null;

  // Bring each new target into view (looked up directly: elRef still holds
  // the previous step's element until the next frame).
  const { anchor } = props.step;
  React.useEffect(() => {
    const el = findAnchor(anchor);
    if (el) revealTarget(el, { mobile: props.mobile });
  }, [found, anchor, props.mobile]);

  return props.mobile ? <SheetStep {...props} /> : <SpotlightStep {...props} rect={rect} elRef={elRef} />;
}

function useStepText({ tourId, step, index, total }: TourStepViewProps) {
  const t = useT();
  // Tours have different step counts, so index by key through a wider type.
  const steps = t.tours[tourId] as unknown as Partial<Record<TourStepKey, { title: string; body: string }>>;
  const copy = steps[step.key] ?? { title: "", body: "" };
  return {
    title: copy.title,
    body: copy.body,
    counter: fmt(t.tours.ui.stepOf, { current: String(index + 1), total: String(total) }),
    label: fmt(t.tours.ui.label, { name: t.tours[tourId].name }),
  };
}

function SpotlightStep(
  props: TourStepViewProps & { rect: TargetRect | null; elRef: React.RefObject<HTMLElement | null> },
) {
  const { rect, elRef, step } = props;
  const text = useStepText(props);
  const ids = useStepIds();
  const nextRef = React.useRef<HTMLButtonElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);

  // The popover anchors to the target's padded, on-screen box, read live.
  const virtualRef = React.useRef({
    getBoundingClientRect: () => {
      const r = elRef.current?.getBoundingClientRect();
      if (!r) return new DOMRect(window.innerWidth / 2, window.innerHeight / 2, 0, 0);
      const top = Math.max(r.top - PAD, 0);
      const bottom = Math.min(r.bottom + PAD, window.innerHeight);
      return new DOMRect(r.left - PAD, top, r.width + PAD * 2, Math.max(bottom - top, 0));
    },
  });

  // Keep keyboard focus inside the step as buttons come and go.
  React.useEffect(() => {
    if (!contentRef.current?.contains(document.activeElement)) nextRef.current?.focus();
  }, [props.index]);

  const side = rect
    ? pickSide(rect, { width: window.innerWidth, height: window.innerHeight }, { sidebar: isSidebarAnchor(step.anchor) })
    : "bottom";

  return (
    <>
      {createPortal(<Spotlight rect={rect} />, document.body)}
      <PopoverPrimitive.Root open modal>
        <PopoverPrimitive.Anchor virtualRef={virtualRef} />
        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            ref={contentRef}
            side={side}
            align="start"
            sideOffset={10}
            collisionPadding={12}
            updatePositionStrategy="always"
            aria-labelledby={ids.title}
            aria-describedby={ids.body}
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              nextRef.current?.focus();
            }}
            onCloseAutoFocus={(e) => e.preventDefault()}
            onEscapeKeyDown={(e) => {
              e.preventDefault();
              props.onSkip();
            }}
            // Clicks outside do nothing; the tour ends with Skip, Esc or Done.
            onInteractOutside={(e) => e.preventDefault()}
            onKeyDown={(e) => onArrowKeys(e, props)}
            className={cn(
              "z-[70] w-[min(22rem,calc(100vw-2rem))] rounded-lg border border-border bg-popover p-4 text-popover-foreground shadow-lg outline-hidden",
              "motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in-0 motion-safe:data-[state=open]:zoom-in-95",
            )}
          >
            <StepBody {...props} text={text} ids={ids} nextRef={nextRef} />
            <PopoverPrimitive.Arrow className="fill-popover" width={14} height={7} />
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
    </>
  );
}

/** A ring around the target; its huge shadow dims the rest of the page. */
function Spotlight({ rect }: { rect: TargetRect | null }) {
  if (!rect) {
    return <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] bg-black/55 dark:bg-black/70" />;
  }
  return (
    <div
      aria-hidden
      data-tour-spotlight=""
      className={cn(
        "pointer-events-none fixed z-[60] rounded-lg ring-2 ring-brand ring-offset-2 ring-offset-transparent",
        "shadow-[0_0_0_9999px_rgb(0_0_0/0.55)] dark:shadow-[0_0_0_9999px_rgb(0_0_0/0.7)]",
        "motion-safe:transition-[top,left,width,height] motion-safe:duration-200 motion-safe:ease-out",
      )}
      style={{
        top: rect.top - PAD,
        left: rect.left - PAD,
        width: rect.width + PAD * 2,
        height: rect.height + PAD * 2,
      }}
    />
  );
}

function SheetStep(props: TourStepViewProps) {
  const text = useStepText(props);
  const ids = useStepIds();
  const nextRef = React.useRef<HTMLButtonElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!contentRef.current?.contains(document.activeElement)) nextRef.current?.focus();
  }, [props.index]);

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && props.onSkip()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/25 dark:bg-black/45" />
        <DialogPrimitive.Content
          ref={contentRef}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            nextRef.current?.focus();
          }}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className={cn(
            "fixed inset-x-0 bottom-0 z-[70] rounded-t-xl border-t border-border bg-popover p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-popover-foreground shadow-lg outline-hidden",
            "motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:slide-in-from-bottom",
          )}
        >
          <StepBody {...props} text={text} ids={ids} nextRef={nextRef} sheet />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function useStepIds() {
  const base = React.useId();
  return { title: `${base}-title`, body: `${base}-body` };
}

function onArrowKeys(e: React.KeyboardEvent, { index, onNext, onBack }: TourStepViewProps) {
  if (e.key === "ArrowRight") {
    e.preventDefault();
    onNext();
  } else if (e.key === "ArrowLeft" && index > 0) {
    e.preventDefault();
    onBack();
  }
}

function StepBody({
  index,
  total,
  onNext,
  onBack,
  onSkip,
  text,
  ids,
  nextRef,
  sheet = false,
}: TourStepViewProps & {
  text: ReturnType<typeof useStepText>;
  ids: ReturnType<typeof useStepIds>;
  nextRef: React.RefObject<HTMLButtonElement | null>;
  sheet?: boolean;
}) {
  const ui = useT().tours.ui;
  const last = index === total - 1;
  const titleClass = "text-base font-semibold leading-snug";
  const bodyClass = "text-sm leading-relaxed text-muted-foreground";
  return (
    <div className="space-y-3">
      {/* Polite live region: screen readers hear each new step. */}
      <div aria-live="polite" className="space-y-1.5">
        <p className="flex items-center justify-between gap-3 text-xs font-semibold text-muted-foreground">
          <span className="truncate">{text.label}</span>
          <span className="shrink-0 tabular-nums">{text.counter}</span>
        </p>
        {/* The sheet's Radix title and description wire up their own ids. */}
        {sheet ? (
          <>
            <DialogPrimitive.Title className={titleClass}>{text.title}</DialogPrimitive.Title>
            <DialogPrimitive.Description className={bodyClass}>{text.body}</DialogPrimitive.Description>
          </>
        ) : (
          <>
            <h2 id={ids.title} className={titleClass}>
              {text.title}
            </h2>
            <p id={ids.body} className={bodyClass}>
              {text.body}
            </p>
          </>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 pt-1">
        <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={onSkip}>
          {ui.skip}
        </Button>
        <div className="flex items-center gap-2">
          {index > 0 && (
            <Button variant="outline" size="sm" onClick={onBack}>
              {ui.back}
            </Button>
          )}
          <Button ref={nextRef} size="sm" onClick={onNext}>
            {last ? ui.done : ui.next}
          </Button>
        </div>
      </div>
    </div>
  );
}
