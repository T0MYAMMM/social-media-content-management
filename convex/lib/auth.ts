import { ConvexError } from "convex/values";
import type { Auth } from "convex/server";
import { getAuthUserId } from "@convex-dev/auth/server";

// Signup is closed once an owner exists (unless the owner configured
// ADMIN_SIGNUP_KEY to invite editors), so "authenticated" == "admin".
// Every admin-only query/mutation/action starts with `await requireAdmin(ctx)`.
export const NOT_ADMIN_MESSAGE = "Harus login sebagai admin.";

/** Throw unless the caller is signed in; returns the caller's user id. */
export async function requireAdmin(ctx: { auth: Auth }) {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new ConvexError(NOT_ADMIN_MESSAGE);
  return userId;
}
