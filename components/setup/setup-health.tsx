"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { CheckCircle2, Circle, AlertTriangle, Loader2, ArrowRight, Copy, Check } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CORE_VERSION } from "@/lib/headless-core/version";
import { PageTitle } from "@/components/shared/page-title";
import { useT } from "@/lib/i18n/provider";
import { rich } from "@/lib/i18n/rich";

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL;

/**
 * Self-diagnosing setup page (`/setup`). A non-coder opens this and sees, in
 * plain language, exactly what's done and what's left — no terminal, no docs
 * hunting. Each unfinished step links straight to the fix.
 *
 * Detection ladder:
 *  1. NEXT_PUBLIC_CONVEX_URL present?           (build-time env, read directly)
 *  2. Backend deployed? (functions answer)      (status query resolves vs errors)
 *  3. Owner claimed / 4. Seeded / 5. Onboarded  (from setup.status)
 */
export function SetupHealth() {
  const s = useT().setup;
  if (!CONVEX_URL || CONVEX_URL.includes("placeholder")) {
    return (
      <Shell>
        <StepRow state="todo" title={s.connectDbTitle}>
          <p className="text-sm text-muted-foreground">
            {rich(s.connectDbBody, { path: <b>{s.vercelPath}</b>, redeploy: <b>{s.redeploy}</b> })}
          </p>
          <EnvBlock />
          <p className="text-xs text-muted-foreground">
            {rich(s.noValues, {
              link: (
                <a className="text-brand underline" href="https://convex.dev" target="_blank" rel="noreferrer">
                  convex.dev
                </a>
              ),
            })}
          </p>
        </StepRow>
        <Footer />
      </Shell>
    );
  }
  return (
    <Shell>
      <BackendBoundary>
        <Checklist />
      </BackendBoundary>
      <Footer />
    </Shell>
  );
}

function Checklist() {
  const status = useQuery(api.setup.status);
  const t = useT();
  const s = t.setup;
  if (status === undefined) {
    return (
      <div role="status" className="grid h-32 place-items-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-hidden />
        <span className="sr-only">{t.common.loading}</span>
      </div>
    );
  }
  const allDone = status.ownerClaimed && status.seeded && status.onboarded;
  return (
    <>
      {allDone && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-brand/30 bg-brand/5 px-4 py-3 text-sm">
          <CheckCircle2 className="size-5 text-brand" />
          <span>{s.allDone}</span>
        </div>
      )}
      <StepRow state="done" title={s.dbConnected}>
        <p className="text-sm text-muted-foreground">{s.dbConnectedBody}</p>
      </StepRow>
      <StepRow state="done" title={s.backendDeployed}>
        <p className="text-sm text-muted-foreground">{s.backendDeployedBody}</p>
      </StepRow>
      <StepRow
        state={status.ownerClaimed ? "done" : "todo"}
        title={s.ownerTitle}
      >
        {status.ownerClaimed ? (
          <p className="text-sm text-muted-foreground">{s.ownerDone}</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {s.ownerTodo}
            </p>
            <Button asChild size="sm" className="w-fit">
              <Link href="/admin">{s.signUpOwner} <ArrowRight className="size-4" /></Link>
            </Button>
          </>
        )}
      </StepRow>
      <StepRow state={status.seeded ? "done" : "todo"} title={s.seededTitle}>
        {status.seeded ? (
          <p className="text-sm text-muted-foreground">{s.seededDone}</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {s.seededTodo}
            </p>
            <Button asChild size="sm" variant="outline" className="w-fit">
              <Link href="/dashboard">{s.openDashboard} <ArrowRight className="size-4" /></Link>
            </Button>
          </>
        )}
      </StepRow>
      <StepRow state={status.onboarded ? "done" : "todo"} title={s.onboardedTitle}>
        <p className="text-sm text-muted-foreground">
          {status.onboarded ? s.onboardedDone : s.onboardedTodo}
        </p>
      </StepRow>
    </>
  );
}

// --- error boundary: backend reachable but functions not deployed ----------
class BackendBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) return <BackendMissing />;
    return this.props.children;
  }
}

function BackendMissing() {
  const s = useT().setup;
  return (
    <StepRow state="warn" title={s.backendMissingTitle}>
      <p className="text-sm text-muted-foreground">
        {rich(s.backendMissingBody, {
          error: <code>Server Error</code>,
          key: <b>CONVEX_DEPLOY_KEY</b>,
          redeploy: <b>{s.redeploy}</b>,
        })}
      </p>
      <EnvBlock />
    </StepRow>
  );
}

// --- presentational --------------------------------------------------------
function Shell({ children }: { children: React.ReactNode }) {
  const s = useT().setup;
  return (
    <div className="mx-auto max-w-xl px-6 py-16">
      <p className="text-xs font-semibold text-muted-foreground">{s.eyebrow}</p>
      <PageTitle className="mt-2">{s.title}</PageTitle>
      <p className="mt-2 text-sm text-muted-foreground">{s.intro}</p>
      <Card className="mt-8 border-border/60">
        <CardContent className="divide-y divide-border/50 p-0">{children}</CardContent>
      </Card>
    </div>
  );
}

function StepRow({
  state,
  title,
  children,
}: {
  state: "done" | "todo" | "warn";
  title: string;
  children: React.ReactNode;
}) {
  const Icon = state === "done" ? CheckCircle2 : state === "warn" ? AlertTriangle : Circle;
  const color = state === "done" ? "text-brand" : state === "warn" ? "text-warning-text" : "text-muted-foreground";
  return (
    <div className="flex gap-3 p-5">
      <Icon className={`mt-0.5 size-5 shrink-0 ${color}`} />
      <div className="flex flex-col gap-2">
        <p className="font-medium">{title}</p>
        {children}
      </div>
    </div>
  );
}

function EnvBlock() {
  const text = "NEXT_PUBLIC_CONVEX_URL\nCONVEX_DEPLOY_KEY";
  const [copied, setCopied] = React.useState(false);
  const s = useT().setup;
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-md border border-border/60 bg-muted/40 p-3 text-xs">
        <code>
          NEXT_PUBLIC_CONVEX_URL = https://NAMA.convex.cloud{"\n"}
          CONVEX_DEPLOY_KEY = {s.deployKeyValue}
        </code>
      </pre>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="absolute right-2 top-2 grid size-7 place-items-center rounded-md border border-border/60 bg-background text-muted-foreground transition hover:text-foreground"
        aria-label={s.copyNames}
      >
        {copied ? <Check className="size-3.5 text-brand" /> : <Copy className="size-3.5" />}
      </button>
    </div>
  );
}

function Footer() {
  const s = useT().setup;
  return (
    <p className="mt-6 text-center text-xs text-muted-foreground">
      Cadence v{CORE_VERSION} ·{" "}
      <Link href="/" className="underline">{s.toSite}</Link> ·{" "}
      <Link href="/admin" className="underline">{s.admin}</Link>
    </p>
  );
}
