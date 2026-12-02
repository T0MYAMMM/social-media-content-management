import { convexAuth } from "@convex-dev/auth/server";
import { Password } from "@convex-dev/auth/providers/Password";
import { ConvexError } from "convex/values";
import type { MutationCtx } from "./_generated/server";
import { guardAuthParams } from "./authGuard";
import { acceptInviteOnSignup } from "./invites";
import { writeAudit } from "./lib/auditWrite";
import { withAuthorizeGuard } from "./lib/authorizeGuard";

// Zero-config admin onboarding:
// - Fresh clone (no admin yet, no ADMIN_SIGNUP_KEY set): the FIRST signup claims
//   ownership with no secret. After that, signups are closed automatically.
// - If the owner sets ADMIN_SIGNUP_KEY (Convex env): every signup must pass the
//   matching key — works both as a first-owner lock and as a shared token for
//   adding editors later.
// - Invites (invites.ts): a signup with a valid `inviteCode` param for the
//   invited email joins with the invited role, key or not.
// There is no other way in. Existing members can always sign in.
//
// authGuard.ts checks every signup first (key, invite, lockout, existing
// account), so `profile` below only shapes the user.
export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [
    withAuthorizeGuard(
      Password({
        profile(params): { email: string; name: string } | { email: string; name: string; inviteCode: string } {
          const email = params.email as string;
          const name = (params.name as string | undefined) || email;
          if (params.flow !== "signUp") return { email, name };
          const inviteCode = typeof params.inviteCode === "string" ? params.inviteCode : "";
          return inviteCode ? { email, name, inviteCode } : { email, name };
        },
      }),
      guardAuthParams,
    ),
  ],
  callbacks: {
    async createOrUpdateUser(rawCtx, args) {
      // The library types ctx with a generic data model; it is this app's.
      const ctx = rawCtx as unknown as MutationCtx;
      // Existing user signing in / linking → allow untouched.
      if (args.existingUserId) return args.existingUserId;

      const email = args.profile.email as string | undefined;
      // Dedupe by email so re-signup doesn't create a twin.
      if (email) {
        const existing = await ctx.db
          .query("users")
          .withIndex("email", (q) => q.eq("email", email))
          .first();
        if (existing) return existing._id;
      }

      const name = (args.profile.name as string | undefined) ?? email;
      const inviteCode = args.profile.inviteCode as string | undefined;
      if (inviteCode) return await acceptInviteOnSignup(ctx, { code: inviteCode, email, name });

      // New account: the first one claims ownership; after that only a signup
      // key (already checked in authGuard.ts) lets someone in, as an editor.
      const firstUser = await ctx.db.query("users").first();
      const keyConfigured = !!process.env.ADMIN_SIGNUP_KEY;
      if (firstUser && !keyConfigured) {
        throw new ConvexError("Pendaftaran admin sudah ditutup.");
      }

      const role = firstUser ? "editor" : "owner";
      const userId = await ctx.db.insert("users", { email, name, role });
      await writeAudit(ctx, { userId, role }, {
        action: "member.join",
        targetType: "user",
        targetId: userId,
        targetLabel: name,
        summary: { key: firstUser ? "joinedWithKey" : "claimedOwnership", params: {} },
      });
      return userId;
    },
  },
});
