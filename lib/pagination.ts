/** A slot in a numbered page bar: a page number or a gap ("…"). */
export type PageSlot = number | "gap";

/**
 * The page numbers to show for `page` of `totalPages`: always the first and
 * last page, `siblings` pages either side of the current one, and a gap where
 * pages are skipped. A gap never hides a single page (that page is shown).
 */
export function pageSlots(page: number, totalPages: number, siblings = 1): PageSlot[] {
  const total = Math.max(1, Math.floor(totalPages));
  const current = Math.min(Math.max(1, Math.floor(page)), total);
  const wanted = new Set<number>([1, total]);
  for (let p = current - siblings; p <= current + siblings; p++) {
    if (p >= 1 && p <= total) wanted.add(p);
  }
  const sorted = [...wanted].sort((a, b) => a - b);
  const slots: PageSlot[] = [];
  let prev = 0;
  for (const p of sorted) {
    if (p - prev === 2) slots.push(prev + 1);
    else if (p - prev > 2) slots.push("gap");
    slots.push(p);
    prev = p;
  }
  return slots;
}

/** 1-based index of the first and last row on `page` (0 and 0 when empty). */
export function pageRange(page: number, pageSize: number, total: number): { start: number; end: number } {
  if (total <= 0) return { start: 0, end: 0 };
  const start = (page - 1) * pageSize + 1;
  return { start: Math.min(start, total), end: Math.min(page * pageSize, total) };
}
