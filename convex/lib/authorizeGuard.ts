import type { ConvexCredentialsConfig } from "@convex-dev/auth/server";

// Run a check before a credentials provider's own `authorize` (the only hook
// of @convex-dev/auth's Password provider that gets a ctx and may be async).
// No Convex runtime imports, so tests/authorize-guard.test.ts wraps the real
// Password provider.

type Authorize = ConvexCredentialsConfig["authorize"];
export type AuthorizeParams = Parameters<Authorize>[0];
export type AuthorizeCtx = Parameters<Authorize>[1];
export type ParamsGuard = (params: AuthorizeParams, ctx: AuthorizeCtx) => Promise<AuthorizeParams>;

/**
 * `provider` with `guard` run first; the provider then sees the params the
 * guard returns, and a guard that throws stops the attempt. ConvexCredentials
 * keeps the provider's real config on an internal `options` field, which
 * convexAuth merges over the outer object, so the wrapped `authorize` goes
 * there (checked against v0.0.96 by the test).
 */
export function withAuthorizeGuard(provider: ConvexCredentialsConfig, guard: ParamsGuard): ConvexCredentialsConfig {
  const options = (provider as unknown as { options?: { authorize?: Authorize } }).options;
  const inner = options?.authorize;
  if (!options || !inner) throw new Error("Credentials provider has no options.authorize to guard.");
  const authorize: Authorize = async (params, ctx) => inner(await guard(params, ctx), ctx);
  return { ...provider, options: { ...options, authorize } } as ConvexCredentialsConfig;
}
