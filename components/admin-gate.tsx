"use client";

import * as React from "react";
import { useAction, useConvexAuth, useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { useMounted } from "@/hooks/use-mounted";
import { api } from "@/convex/_generated/api";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";

function Spinner() {
  return (
    <div className="grid min-h-screen place-items-center text-muted-foreground">
      <Loader2 className="size-6 animate-spin" />
    </div>
  );
}

// Gates the admin dashboard behind @convex-dev/auth (Password). The auth hooks
// require ConvexAuthProvider, which only mounts client-side — so the outer gate
// renders a spinner during SSR/prerender (no auth hook called) and defers the
// auth check to <AdminGateInner> after mount.
export function AdminGate({ children }: { children: React.ReactNode }) {
  const mounted = useMounted();
  if (!mounted) return <Spinner />;
  return <AdminGateInner>{children}</AdminGateInner>;
}

function AdminGateInner({ children }: { children: React.ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const status = useQuery(api.setup.status);
  const [onboardDone, setOnboardDone] = React.useState(false);
  if (isLoading) return <Spinner />;
  if (!isAuthenticated) return <LoginForm />;
  // Wait for setup state before deciding wizard vs dashboard (avoid a flash).
  if (status === undefined) return <Spinner />;
  if (!status.onboarded && !onboardDone) {
    return <OnboardingWizard onDone={() => setOnboardDone(true)} />;
  }
  return <>{children}</>;
}

function LoginForm() {
  const { signIn } = useAuthActions();
  const setup = useQuery(api.setup.status);
  // Default to first-claim copy when nobody owns the site yet.
  const ownerClaimed = setup?.ownerClaimed ?? true;
  const signupOpen = setup?.signupOpen ?? false;
  const keyRequired = setup?.signupKeyRequired ?? false;
  // null = no explicit choice yet; a fresh site (no owner) defaults to the claim form.
  const [flowChoice, setFlow] = React.useState<"signIn" | "signUp" | null>(null);
  const flow = flowChoice ?? (setup && !setup.ownerClaimed ? "signUp" : "signIn");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [name, setName] = React.useState("");
  const [signupKey, setSignupKey] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Zero-touch admin: if the deployer set ADMIN_EMAIL/ADMIN_PASSWORD in Convex env,
  // create the owner automatically on first visit, then prompt sign-in.
  const bootstrap = useAction(api.setup.bootstrapAdmin);
  const tried = React.useRef(false);
  const [envNote, setEnvNote] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (tried.current || !setup || setup.ownerClaimed) return;
    tried.current = true;
    bootstrap()
      .then((r) => {
        if (r?.ok) {
          setFlow("signIn");
          if (r.email) setEmail(r.email);
          setEnvNote("Akun admin dibuat dari env. Masuk dengan password kamu.");
        }
      })
      .catch(() => {});
  }, [setup, bootstrap]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn("password", { email, password, name, signupKey, flow });
    } catch (err) {
      // Surface our server-thrown ConvexError message when present (e.g. wrong
      // setup key / signup closed); otherwise a clear, non-misleading fallback.
      const data = (err as { data?: unknown })?.data;
      const serverMsg = typeof data === "string" ? data : null;
      setError(
        serverMsg ??
          (flow === "signIn"
            ? "Wrong email or password."
            : "Sign-up failed. Use a valid email and a password of at least 8 characters."),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-background px-6">
      <Card className="w-full max-w-sm border-border/60 shadow-[var(--shadow-lift)]">
        <CardContent className="p-7">
          <div className="mb-6 flex items-center gap-2 text-brand">
            <Lock className="size-4" />
            <span className="text-xs font-medium uppercase tracking-[0.2em]">Admin</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {flow === "signIn" ? "Sign in to Cadence" : "Create your admin account"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {flow === "signIn"
              ? "Manage your content workspace."
              : ownerClaimed
                ? "Enter a setup key to add an admin."
                : "You're the first here. Sign up to own this workspace."}
          </p>
          {envNote && (
            <p className="mt-3 rounded-md bg-brand/10 px-3 py-2 text-xs text-brand">{envNote}</p>
          )}
          <form onSubmit={submit} className="mt-6 space-y-4">
            {flow === "signUp" && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="auth-name">Name</Label>
                  <Input
                    id="auth-name"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                {keyRequired && (
                  <div className="space-y-1.5">
                    <Label htmlFor="auth-setup-key">Setup key</Label>
                    <Input
                      id="auth-setup-key"
                      autoComplete="off"
                      value={signupKey}
                      onChange={(e) => setSignupKey(e.target.value)}
                      required
                    />
                  </div>
                )}
              </>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="auth-email">Email</Label>
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="auth-password">Password</Label>
              <Input
                id="auth-password"
                type="password"
                autoComplete={flow === "signIn" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-danger-text">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : flow === "signIn" ? "Sign in" : "Sign up"}
            </Button>
          </form>
          {signupOpen && (
            <button
              type="button"
              onClick={() => {
                setFlow(flow === "signIn" ? "signUp" : "signIn");
                setError(null);
              }}
              className="mt-4 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              {flow === "signIn"
                ? ownerClaimed
                  ? "Have a setup key? Add admin"
                  : "Sign up as owner"
                : "Already have an account? Sign in"}
            </button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
