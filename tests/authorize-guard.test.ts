import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ConvexError } from "convex/values";
import { Password } from "@convex-dev/auth/providers/Password";
import { withAuthorizeGuard, type AuthorizeCtx } from "../convex/lib/authorizeGuard";

// The guard is attached to an internal field of the library's provider object;
// pin the version it was checked against so an upgrade makes us look again.
const AUTH_VERSION = JSON.parse(
  readFileSync(new URL("../node_modules/@convex-dev/auth/package.json", import.meta.url), "utf8"),
).version;

type Options = { authorize: (p: Record<string, unknown>, c: unknown) => Promise<unknown>; crypto?: unknown };
const optionsOf = (p: unknown) => (p as { options: Options }).options;

function fakeCtx() {
  const runMutation = vi.fn(async () => ({ account: { _id: "a1" }, user: { _id: "u1" } }));
  return { ctx: { runMutation } as unknown as AuthorizeCtx, runMutation };
}

describe("withAuthorizeGuard", () => {
  it("was checked against @convex-dev/auth 0.0.96", () => {
    expect(AUTH_VERSION).toBe("0.0.96");
  });

  it("puts the guarded authorize where convexAuth reads it and keeps the hashing", () => {
    const base = Password({});
    const wrapped = withAuthorizeGuard(base, async (p) => p);
    expect(optionsOf(wrapped).authorize).not.toBe(optionsOf(base).authorize);
    expect(optionsOf(wrapped).crypto).toBe(optionsOf(base).crypto);
    expect(wrapped.id).toBe(base.id);
  });

  it("stops a refused signup before any account is created or password checked", async () => {
    const wrapped = withAuthorizeGuard(Password({}), async () => {
      throw new ConvexError("Setup key salah.");
    });
    const { ctx, runMutation } = fakeCtx();
    await expect(
      optionsOf(wrapped).authorize({ flow: "signUp", email: "a@b.co", password: "password123" }, ctx),
    ).rejects.toThrow(ConvexError);
    expect(runMutation).not.toHaveBeenCalled();
  });

  it("hands the provider the params the guard returns", async () => {
    const wrapped = withAuthorizeGuard(Password({}), async (p) => ({ ...p, email: "foo@example.com" }));
    const { ctx, runMutation } = fakeCtx();
    const result = await optionsOf(wrapped).authorize(
      { flow: "signUp", email: "Foo@Example.com", password: "password123" },
      ctx,
    );
    expect(result).toEqual({ userId: "u1" });
    expect(runMutation).toHaveBeenCalledWith(
      "auth:store",
      expect.objectContaining({ args: expect.objectContaining({ account: expect.objectContaining({ id: "foo@example.com" }) }) }),
    );
  });
});
