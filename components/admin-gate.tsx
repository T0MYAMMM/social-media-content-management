"use client";

import * as React from "react";
import { useAction, useConvexAuth, useMutation, useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMounted } from "@/hooks/use-mounted";
import { api } from "@/convex/_generated/api";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { shouldShowWizard } from "@/lib/onboarding/get-started";
import { fmt } from "@/lib/i18n/format";
import { useI18n, useT } from "@/lib/i18n/provider";
import { INVITE_PARAM, extractInviteCode } from "@/lib/auth/invite-code";
import { authError, type AuthError } from "@/lib/auth/auth-error";

function Spinner() {
  const t = useT();
  return (
    <div role="status" className="grid min-h-screen place-items-center text-muted-foreground">
      <Loader2 className="size-6 animate-spin" aria-hidden />
      <span className="sr-only">{t.common.loading}</span>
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
  const me = useQuery(api.users.currentUser, isAuthenticated ? {} : "skip");
  const markWelcomeSeen = useMutation(api.onboarding.markWelcomeSeen);
  const [onboardDone, setOnboardDone] = React.useState(false);
  if (isLoading) return <Spinner />;
  if (!isAuthenticated) return <LoginForm />;
  // Wait for setup state and the member's role before deciding wizard vs
  // dashboard (avoid a flash). A signed-in user without a member row (null)
  // falls through to the dashboard, which handles that case.
  if (status === undefined || me === undefined) return <Spinner />;
  const showWizard = shouldShowWizard({
    onboarded: status.onboarded,
    canManageWorkspace: !!me?.capabilities.manageWorkspace,
    finishedThisSession: onboardDone,
  });
  if (showWizard) {
    return (
      <OnboardingWizard
        onDone={() => {
          setOnboardDone(true);
          // Whoever set the workspace up needs no welcome dialog afterwards.
          markWelcomeSeen().catch(() => {});
        }}
      />
    );
  }
  return <>{children}</>;
}

function LoginForm() {
  const { signIn } = useAuthActions();
  const setup = useQuery(api.setup.status);
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  // Default to first-claim copy when nobody owns the site yet.
  const ownerClaimed = setup?.ownerClaimed ?? true;
  const signupOpen = setup?.signupOpen ?? false;
  const keyRequired = setup?.signupKeyRequired ?? false;
  // Invite: from the link (?invite=CODE) or pasted by hand. An invite opens the
  // signup form even when `signupOpen` is false (that flag ignores invites).
  const linkCode = extractInviteCode(searchParams?.get(INVITE_PARAM) ?? "");
  const [pasteMode, setPasteMode] = React.useState(false);
  const [pasted, setPasted] = React.useState("");
  const inviteCode = linkCode || extractInviteCode(pasted);
  const inviteMode = !!linkCode || pasteMode;
  const invite = useQuery(api.invites.lookup, inviteCode ? { code: inviteCode } : "skip");
  const validInvite = invite?.valid ? invite : null;
  // null = no explicit choice yet; a fresh site (no owner) defaults to the claim form.
  const [flowChoice, setFlow] = React.useState<"signIn" | "signUp" | null>(null);
  const flow = inviteMode ? "signUp" : (flowChoice ?? (setup && !setup.ownerClaimed ? "signUp" : "signIn"));
  const [emailInput, setEmail] = React.useState("");
  const email = validInvite ? validInvite.email : emailInput;
  const [password, setPassword] = React.useState("");
  const [name, setName] = React.useState("");
  const [signupKey, setSignupKey] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<AuthError | null>(null);
  const { t, f } = useI18n();
  const a = t.auth;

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
          setEnvNote(a.envNote);
        }
      })
      .catch(() => {});
  }, [setup, bootstrap, a.envNote]);

  function leaveInvite() {
    setPasteMode(false);
    setPasted("");
    setError(null);
    setFlow("signIn");
    if (linkCode) router.replace(pathname ?? "/dashboard/admin");
  }

  // After "this email already has an account": sign in with the same email.
  function signInWithEmail() {
    setEmail(email);
    setPassword("");
    if (inviteMode) leaveInvite();
    else {
      setError(null);
      setFlow("signIn");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (inviteMode && !validInvite) return;
    setBusy(true);
    setError(null);
    try {
      const params: Record<string, string> = { email, password, name, flow };
      if (inviteMode && validInvite) params.inviteCode = inviteCode;
      else params.signupKey = signupKey;
      await signIn("password", params);
      // Drop the used code from the address bar once the account exists.
      if (linkCode) router.replace(pathname ?? "/dashboard/admin");
    } catch (err) {
      // Surface our server-thrown ConvexError message when present (e.g. wrong
      // setup key / signup closed); otherwise a clear, non-misleading fallback.
      const data = (err as { data?: unknown })?.data;
      setError(authError(typeof data === "string" ? data : null, flow, t));
    } finally {
      setBusy(false);
    }
  }

  const title = inviteMode ? a.inviteTitle : flow === "signIn" ? a.signInTitle : a.signUpTitle;
  const body = inviteMode ? a.inviteBody : flow === "signIn" ? a.signInBody : ownerClaimed ? a.keyBody : a.firstBody;
  // The code field shows for a pasted code, or when a link's code did not check out.
  const showCodeField = pasteMode || (!!linkCode && invite !== undefined && !invite.valid);
  const inviteBlocked = inviteMode && !validInvite;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-8">
      <Card className="w-full max-w-sm border-border/60 shadow-[var(--shadow-lift)]">
        <CardContent className="p-7">
          <div className="mb-6 flex items-center gap-2 text-brand">
            <Lock className="size-4" />
            <span className="text-xs font-medium uppercase tracking-[0.2em]">{a.eyebrow}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{body}</p>
          {envNote && !inviteMode && (
            <p className="mt-3 rounded-md bg-brand/10 px-3 py-2 text-xs text-brand">{envNote}</p>
          )}
          {inviteMode && (
            <InviteStatus
              checking={!!inviteCode && invite === undefined}
              invalid={!!inviteCode && invite !== undefined && !invite.valid}
              role={validInvite ? t.roles[validInvite.role] : null}
              expires={validInvite ? f.date(validInvite.expiresAt) : null}
            />
          )}
          <form onSubmit={submit} className="mt-6 space-y-4">
            {showCodeField && (
              <div className="space-y-1.5">
                <Label htmlFor="auth-invite">{a.inviteCode}</Label>
                <Input
                  id="auth-invite"
                  autoComplete="off"
                  value={pasteMode ? pasted : linkCode}
                  onChange={(e) => {
                    setPasteMode(true);
                    setPasted(e.target.value);
                    if (linkCode) router.replace(pathname ?? "/dashboard/admin");
                  }}
                  aria-describedby="auth-invite-hint"
                  required
                />
                <p id="auth-invite-hint" className="text-xs text-muted-foreground">
                  {a.inviteCodeHint}
                </p>
              </div>
            )}
            {flow === "signUp" && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="auth-name">{a.name}</Label>
                  <Input
                    id="auth-name"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                {keyRequired && !inviteMode && (
                  <div className="space-y-1.5">
                    <Label htmlFor="auth-setup-key">{a.setupKey}</Label>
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
              <Label htmlFor="auth-email">{a.email}</Label>
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                readOnly={!!validInvite}
                aria-describedby={validInvite ? "auth-email-locked" : undefined}
                className={validInvite ? "bg-muted text-muted-foreground" : undefined}
                required
              />
              {validInvite && (
                <p id="auth-email-locked" className="text-xs text-muted-foreground">
                  {a.emailLocked}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="auth-password">{a.password}</Label>
              <Input
                id="auth-password"
                type="password"
                autoComplete={flow === "signIn" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={flow === "signUp" ? 8 : undefined}
                maxLength={flow === "signUp" ? 128 : undefined}
                aria-describedby={flow === "signUp" ? "auth-password-hint" : undefined}
                required
              />
              {flow === "signUp" && (
                <p id="auth-password-hint" className="text-xs text-muted-foreground">
                  {a.passwordHint}
                </p>
              )}
            </div>
            {error && (
              <div className="space-y-1">
                <p role="alert" className="text-sm text-danger-text">
                  {error.message}
                </p>
                {error.offerSignIn && <AuthLink onClick={signInWithEmail}>{a.signInWithEmail}</AuthLink>}
              </div>
            )}
            <Button type="submit" className="w-full" disabled={busy || inviteBlocked}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : flow === "signIn" ? a.signIn : a.signUp}
            </Button>
          </form>
          <div className="mt-4 flex flex-col items-start gap-1">
            {inviteMode ? (
              <AuthLink onClick={leaveInvite}>{a.noInvite}</AuthLink>
            ) : (
              <>
                {signupOpen && (
                  <AuthLink
                    onClick={() => {
                      setFlow(flow === "signIn" ? "signUp" : "signIn");
                      setError(null);
                    }}
                  >
                    {flow === "signIn" ? (ownerClaimed ? a.haveKey : a.signUpOwner) : a.haveAccount}
                  </AuthLink>
                )}
                {ownerClaimed && (
                  <AuthLink
                    onClick={() => {
                      setPasteMode(true);
                      setError(null);
                    }}
                  >
                    {a.haveInvite}
                  </AuthLink>
                )}
              </>
            )}
          </div>
        </CardContent>
      </Card>
      <nav aria-label={t.legal.common.navLabel} className="mt-2 flex items-center text-xs text-muted-foreground">
        <Link href="/privacy" className="inline-flex min-h-11 items-center px-3 underline-offset-4 hover:text-foreground hover:underline">
          {t.legal.common.privacyLink}
        </Link>
        <span aria-hidden>·</span>
        <Link href="/terms" className="inline-flex min-h-11 items-center px-3 underline-offset-4 hover:text-foreground hover:underline">
          {t.legal.common.termsLink}
        </Link>
      </nav>
    </div>
  );
}

/** A quiet text link under the form; 44 px tall so it is an easy target. */
function AuthLink({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-mx-1 inline-flex min-h-11 items-center rounded-md px-1 text-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </button>
  );
}

/** What the invite says: checking, invalid, or the role it grants. */
function InviteStatus({
  checking,
  invalid,
  role,
  expires,
}: {
  checking: boolean;
  invalid: boolean;
  role: string | null;
  expires: string | null;
}) {
  const t = useT();
  const a = t.auth;
  if (checking) {
    return (
      <p role="status" className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        {a.inviteChecking}
      </p>
    );
  }
  if (invalid) {
    return (
      <p role="alert" className="mt-4 rounded-md bg-danger-tint px-3 py-2 text-sm text-danger-ink">
        {a.inviteInvalid}
      </p>
    );
  }
  if (!role) return null;
  return (
    <div className="mt-4 rounded-md bg-muted px-3 py-2 text-sm">
      <p className="font-medium">{fmt(a.invitedAs, { role })}</p>
      {expires && <p className="text-muted-foreground">{fmt(a.inviteExpires, { date: expires })}</p>}
    </div>
  );
}
