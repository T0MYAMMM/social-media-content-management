// DOM helpers for the tour engine (browser only).

import { anchorSelector } from "@/lib/onboarding/tours";

/** The first visible element marked with `data-tour="<anchor>"`. */
export function findAnchor(anchor: string): HTMLElement | null {
  const matches = document.querySelectorAll<HTMLElement>(anchorSelector(anchor));
  for (const el of matches) {
    if (el.getClientRects().length > 0) return el;
  }
  return null;
}

/**
 * True while something else owns the screen: the setup wizard or welcome dialog
 * (Lane B marks the body), the mobile sidebar sheet, or any open dialog.
 */
export function tourBlocked(): boolean {
  if (document.body.dataset.onboardingOverlay === "open") return true;
  if (document.querySelector('[data-slot="sidebar"][data-mobile="true"]')) return true;
  return document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]') !== null;
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Space the sticky top bar takes, so a scrolled target is not hidden under it. */
const TOP_INSET = 72;

/**
 * Scroll `el` into view when it is not fully visible. On mobile the step sheet
 * covers the bottom of the screen, so the target goes to the top instead.
 */
export function revealTarget(el: HTMLElement, { mobile }: { mobile: boolean }) {
  const rect = el.getBoundingClientRect();
  const viewH = window.innerHeight;
  const bottomLimit = mobile ? viewH * 0.5 : viewH - 16;
  if (rect.top >= TOP_INSET && rect.bottom <= bottomLimit) return;
  const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
  const tall = rect.height > bottomLimit - TOP_INSET;
  const previous = el.style.scrollMarginTop;
  el.style.scrollMarginTop = `${TOP_INSET}px`;
  el.scrollIntoView({ block: mobile || tall ? "start" : "center", inline: "nearest", behavior });
  el.style.scrollMarginTop = previous;
}
