import { ConvexError } from "convex/values";
import { sanitizeError } from "@/lib/shared/error";

/**
 * The message to show for a failed Convex call: the server's own ConvexError
 * text when it sent one (those are written for users), otherwise a sanitized
 * generic message so raw stacks never reach the UI.
 */
export function errorMessage(e: unknown): string {
  if (e instanceof ConvexError && typeof e.data === "string") return e.data;
  return sanitizeError(e).message;
}
