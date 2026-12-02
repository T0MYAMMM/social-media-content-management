import { ConvexError } from "convex/values";
import { sanitizeError, type ErrorCategory } from "@/lib/shared/error";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { translateServerMessage } from "@/lib/i18n/server-messages";

const CATEGORY_KEY: Record<ErrorCategory, keyof Dictionary["errors"]> = {
  chunk: "chunk",
  network: "network",
  auth: "auth",
  permission: "permission",
  validation: "validation",
  "not-found": "notFound",
  "rate-limit": "rateLimit",
  server: "server",
  convex: "convex",
  unknown: "unknown",
};

/**
 * The message to show for a failed Convex call, in the active language: the
 * server's own ConvexError text when it sent one (mapped to the dictionary when
 * it is a known message), otherwise a generic message for the error's category
 * so raw stacks never reach the UI.
 */
export function errorMessage(e: unknown, t: Dictionary): string {
  if (e instanceof ConvexError && typeof e.data === "string") return translateServerMessage(e.data, t);
  return t.errors[CATEGORY_KEY[sanitizeError(e).category]];
}
