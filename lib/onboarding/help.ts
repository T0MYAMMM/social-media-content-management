// Help hub helpers: which tours a member sees, a tour's state, and how an
// article body (flat i18n keys, leaves must be strings) becomes blocks.
// Pure (no React), tested in tests/help.test.ts.

import { ARTICLE_IDS, type ArticleId, type TourId } from "@/convex/lib/onboarding";
import { hasRole, type Role } from "@/convex/lib/roles";
import { TOURS, TOUR_IDS, type TourDef } from "./tours";

export { ARTICLE_IDS, type ArticleId };

/** Base path of the help hub; an article lives at `${HELP_BASE}/<id>`. */
export const HELP_BASE = "/dashboard/admin/help";

export const articleHref = (id: ArticleId): string => `${HELP_BASE}/${id}`;

/** A pathname without its trailing slash ("/" stays "/"). */
export function normalizePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export function isArticleId(value: unknown): value is ArticleId {
  return typeof value === "string" && (ARTICLE_IDS as readonly string[]).includes(value);
}

/** The tours a role may take, in registry order. */
export function toursForRole(role: Role, tours: Record<TourId, TourDef> = TOURS): TourDef[] {
  return TOUR_IDS.map((id) => tours[id]).filter((tour) => hasRole(role, tour.minRole));
}

/** The tour for the page at `pathname`, when the role may take it. */
export function tourForPath(
  pathname: string,
  role: Role,
  tours: Record<TourId, TourDef> = TOURS,
): TourId | null {
  const path = normalizePath(pathname);
  return toursForRole(role, tours).find((tour) => tour.route === path)?.id ?? null;
}

export type TourState = "done" | "skipped" | "new";

/** Done wins over skipped: a skipped tour that was replayed to the end is done. */
export function tourState(id: TourId, progress: { toursDone: string[]; toursSkipped: string[] }): TourState {
  if (progress.toursDone.includes(id)) return "done";
  if (progress.toursSkipped.includes(id)) return "skipped";
  return "new";
}

export type ArticleBlock =
  | { kind: "p"; text: string }
  | { kind: "h"; text: string }
  | { kind: "tip"; text: string }
  | { kind: "steps"; items: string[] };

const BLOCK_KEY = /^(p|h|s|tip)\d+$/;

/**
 * Turns an article body into blocks, in key order. Keys are `p1` (paragraph),
 * `h1` (subheading), `s1` (step; consecutive steps form one numbered list) and
 * `tip1` (a callout). Other keys are ignored.
 */
export function articleBlocks(body: Record<string, string>): ArticleBlock[] {
  const blocks: ArticleBlock[] = [];
  for (const [key, text] of Object.entries(body)) {
    const kind = BLOCK_KEY.exec(key)?.[1];
    if (!kind) continue;
    if (kind === "s") {
      const last = blocks[blocks.length - 1];
      if (last?.kind === "steps") last.items.push(text);
      else blocks.push({ kind: "steps", items: [text] });
    } else {
      blocks.push({ kind: kind as "p" | "h" | "tip", text });
    }
  }
  return blocks;
}

/** The articles before and after `id` in reading order. */
export function adjacentArticles(id: ArticleId): { prev: ArticleId | null; next: ArticleId | null } {
  const i = ARTICLE_IDS.indexOf(id);
  return {
    prev: i > 0 ? ARTICLE_IDS[i - 1] : null,
    next: i >= 0 && i < ARTICLE_IDS.length - 1 ? ARTICLE_IDS[i + 1] : null,
  };
}
