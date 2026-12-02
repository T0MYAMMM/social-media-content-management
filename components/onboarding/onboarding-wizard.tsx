"use client";

import * as React from "react";
import { useMutation, useQuery } from "convex/react";
import { ArrowLeft, ArrowRight, Check, Loader2, Plus, Sparkles, X } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PillarLabel } from "@/components/shared/pillar-label";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";
import { rich } from "@/lib/i18n/rich";
import { useOnboardingOverlay } from "@/hooks/use-onboarding-overlay";

const STEP_COUNT = 5;

/**
 * Post-claim onboarding. Captures workspace identity (settings) AND the brand
 * profile (voice/tone/audience/goals/pillars) that powers the AI copilot.
 * Shown once until siteSettings.onboardedAt is set. Skippable.
 */
export function OnboardingWizard({ onDone }: { onDone: () => void }) {
  const upsertSettings = useMutation(api.settings.upsert);
  const upsertBrand = useMutation(api.brandProfile.upsert);
  const seedSample = useMutation(api.seed.seedSample);
  const status = useQuery(api.setup.status);
  const [step, setStep] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const [seeded, setSeeded] = React.useState(false);
  const t = useT();
  const o = t.onboarding;
  // Keeps product tours from starting while the wizard is open.
  useOnboardingOverlay(true);

  const [siteName, setSiteName] = React.useState("");
  const [ownerName, setOwnerName] = React.useState("");
  const [themeDefault, setThemeDefault] = React.useState("system");
  const [voice, setVoice] = React.useState("");
  const [tone, setTone] = React.useState("");
  const [audience, setAudience] = React.useState("");
  const [goals, setGoals] = React.useState("");
  const [pillars, setPillars] = React.useState<string[]>([]);
  const [pillarDraft, setPillarDraft] = React.useState("");

  const alreadySeeded = seeded || status?.seeded;

  function addPillar() {
    const v = pillarDraft.trim();
    if (v && !pillars.includes(v)) setPillars((p) => [...p, v]);
    setPillarDraft("");
  }

  async function finish(skip = false) {
    setBusy(true);
    try {
      await upsertSettings({
        siteName: siteName || undefined,
        ownerName: ownerName || undefined,
        themeDefault: themeDefault || undefined,
        markOnboarded: true,
      });
      if (!skip) {
        await upsertBrand({
          brandName: siteName || undefined,
          voice: voice || undefined,
          tone: tone || undefined,
          audience: audience || undefined,
          goals: goals || undefined,
          pillars: pillars.length ? pillars : undefined,
          markOnboarded: true,
        });
      }
      onDone();
    } finally {
      setBusy(false);
    }
  }

  async function doSeed() {
    setBusy(true);
    try {
      await seedSample();
      setSeeded(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-background px-6 py-10">
      <Card className="w-full max-w-lg border-border/60 shadow-[var(--shadow-lift)]">
        <CardContent className="p-7">
          <div className="mb-1 flex items-center gap-2 text-brand">
            <Sparkles className="size-4" />
            <span className="text-xs font-medium uppercase tracking-[0.2em]">
              {fmt(o.progress, { step: step + 1, total: STEP_COUNT })}
            </span>
          </div>
          <Progress value={((step + 1) / STEP_COUNT) * 100} className="mb-5 mt-2 h-1.5" />

          {step === 0 && (
            <div className="space-y-4">
              <Head title={o.welcomeTitle} sub={o.welcomeBody} />
              <Field label={o.workspaceName}>
                <Input value={siteName} onChange={(e) => setSiteName(e.target.value)} placeholder={o.workspacePlaceholder} aria-label={o.workspaceName} />
              </Field>
              <Field label={o.yourName}>
                <Input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder={o.yourNamePlaceholder} aria-label={o.yourName} />
              </Field>
              <Field label={o.defaultTheme}>
                <div className="flex gap-2">
                  {(["light", "dark", "system"] as const).map((mode) => (
                    <Button key={mode} type="button" variant={themeDefault === mode ? "default" : "outline"} size="sm" className="flex-1" aria-pressed={themeDefault === mode} onClick={() => setThemeDefault(mode)}>
                      {t.theme[mode]}
                    </Button>
                  ))}
                </div>
              </Field>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <Head title={o.voiceTitle} sub={o.voiceBody} />
              <Field label={o.voice}>
                <Textarea value={voice} onChange={(e) => setVoice(e.target.value)} rows={3} placeholder={o.voicePlaceholder} aria-label={o.voice} />
              </Field>
              <Field label={o.tone}>
                <Input value={tone} onChange={(e) => setTone(e.target.value)} placeholder={o.tonePlaceholder} aria-label={o.tone} />
              </Field>
              <Field label={o.audience}>
                <Textarea value={audience} onChange={(e) => setAudience(e.target.value)} rows={2} placeholder={o.audiencePlaceholder} aria-label={o.audience} />
              </Field>
              <Field label={o.goals}>
                <Textarea value={goals} onChange={(e) => setGoals(e.target.value)} rows={2} placeholder={o.goalsPlaceholder} aria-label={o.goals} />
              </Field>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <Head title={o.pillarsTitle} sub={o.pillarsBody} />
              <div className="flex gap-2">
                <Input
                  value={pillarDraft}
                  onChange={(e) => setPillarDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addPillar(); } }}
                  placeholder={o.pillarPlaceholder}
                  aria-label={o.pillarsTitle}
                />
                <Button type="button" variant="outline" onClick={addPillar} aria-label={o.addPillar}><Plus className="size-4" /></Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {pillars.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{o.noPillars}</p>
                ) : (
                  pillars.map((p, i) => (
                    <PillarLabel key={p} name={p} index={i}>
                      <button
                        type="button"
                        onClick={() => setPillars((ps) => ps.filter((x) => x !== p))}
                        className="-ml-1 grid size-8 place-items-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                        aria-label={fmt(o.removePillar, { name: p })}
                      >
                        <X className="size-3.5" />
                      </button>
                    </PillarLabel>
                  ))
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <Head title={o.sampleTitle} sub={o.sampleBody} />
              <div className="rounded-lg border border-border/60 p-4">
                {alreadySeeded ? (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Check className="size-4 text-brand" /> {o.sampleLoaded}
                  </p>
                ) : (
                  <>
                    <p className="mb-3 text-sm text-muted-foreground">
                      {o.sampleExplain}
                    </p>
                    <Button type="button" onClick={doSeed} disabled={busy} className="w-full">
                      {busy ? <Loader2 className="size-4 animate-spin" /> : o.loadSample}
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              <Head title={o.doneTitle} sub="" />
              <p className="text-sm text-muted-foreground">
                {siteName ? rich(o.ready, { name: <b>{siteName}</b> }) : null}
                {rich(o.doneBody, { brand: <b>{o.brandPath}</b>, integrations: <b>{o.integrationsPath}</b> })}
              </p>
            </div>
          )}

          <div className="mt-7 flex items-center justify-between gap-3">
            {step > 0 ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => setStep((s) => s - 1)} disabled={busy}>
                <ArrowLeft className="size-4" /> {o.back}
              </Button>
            ) : (
              <button type="button" onClick={() => finish(true)} disabled={busy} className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                {o.skip}
              </button>
            )}
            {step < STEP_COUNT - 1 ? (
              <Button type="button" onClick={() => setStep((s) => s + 1)} disabled={busy}>
                {o.next} <ArrowRight className="size-4" />
              </Button>
            ) : (
              <Button type="button" onClick={() => finish(false)} disabled={busy}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : o.enter} <Check className="size-4" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Head({ title, sub }: { title: string; sub: string }) {
  return (
    <div>
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      {sub ? <p className="text-sm text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
