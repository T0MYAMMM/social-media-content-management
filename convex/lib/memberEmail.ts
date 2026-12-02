import type { QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { normalizeEmail } from "./invites";
import { emailCandidates } from "./signupGuard";

// Emails are stored lowercased since signup normalises them; older rows may be
// mixed-case. Lookups try the indexed spellings first, then a bounded scan
// that compares lowercased (workspaces have a handful of members).

const MEMBER_SCAN_CAP = 500;
const PROVIDER = "password";

export async function findUserByEmail(db: QueryCtx["db"], email: string): Promise<Doc<"users"> | null> {
  for (const candidate of emailCandidates(email)) {
    const hit = await db
      .query("users")
      .withIndex("email", (q) => q.eq("email", candidate))
      .first();
    if (hit) return hit;
  }
  const wanted = normalizeEmail(email);
  if (!wanted) return null;
  const users = await db.query("users").take(MEMBER_SCAN_CAP);
  return users.find((u) => u.email !== undefined && normalizeEmail(u.email) === wanted) ?? null;
}

/** The password account for `email`, whatever case it was stored in. */
export async function findPasswordAccount(db: QueryCtx["db"], email: string): Promise<Doc<"authAccounts"> | null> {
  for (const candidate of emailCandidates(email)) {
    const hit = await db
      .query("authAccounts")
      .withIndex("providerAndAccountId", (q) => q.eq("provider", PROVIDER).eq("providerAccountId", candidate))
      .first();
    if (hit) return hit;
  }
  const user = await findUserByEmail(db, email);
  if (!user) return null;
  return await db
    .query("authAccounts")
    .withIndex("userIdAndProvider", (q) => q.eq("userId", user._id).eq("provider", PROVIDER))
    .first();
}
