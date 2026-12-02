"use client";

import * as React from "react";
import { toast } from "sonner";
import { Sparkles, Plus, X, Check, ThumbsUp, ThumbsDown } from "lucide-react";

import { useBrand, useStore } from "@/components/templates/personal-brand/shared/store";
import type { BrandProfile } from "@/components/templates/personal-brand/shared/types";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/shared/page-title";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PillarLabel } from "@/components/shared/pillar-label";
import { ReadOnlyNote } from "@/components/auth/read-only-note";
import { useCanEdit } from "@/hooks/use-me";
import { cn } from "@/lib/utils";
import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";

type Form = {
  brandName: string;
  voice: string;
  tone: string;
  audience: string;
  goals: string;
  pillars: string[];
  dos: string[];
  donts: string[];
};

const EMPTY: Form = {
  brandName: "",
  voice: "",
  tone: "",
  audience: "",
  goals: "",
  pillars: [],
  dos: [],
  donts: [],
};

function fromProfile(b: BrandProfile | null): Form {
  if (!b) return EMPTY;
  return {
    brandName: b.brandName ?? "",
    voice: b.voice ?? "",
    tone: b.tone ?? "",
    audience: b.audience ?? "",
    goals: b.goals ?? "",
    pillars: b.pillars ?? [],
    dos: b.dos ?? [],
    donts: b.donts ?? [],
  };
}

/* -------------------------------------------------------------------------- */
/* Chip / list editors                                                        */
/* -------------------------------------------------------------------------- */

function ChipEditor({
  values,
  onChange,
  placeholder,
  readOnly,
}: {
  values: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  /** Viewers: the list only, without remove or add. */
  readOnly: boolean;
}) {
  const [draft, setDraft] = React.useState("");
  const t = useT();
  const add = () => {
    const v = draft.trim();
    if (!v || values.includes(v)) {
      setDraft("");
      return;
    }
    onChange([...values, v]);
    setDraft("");
  };
  return (
    <div className="space-y-2">
      {values.length > 0 ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {values.map((v, i) => (
            <li key={v}>
              <PillarLabel name={v} index={i}>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => onChange(values.filter((x) => x !== v))}
                    className="-ml-1 grid size-8 place-items-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground touch:size-11"
                    aria-label={fmt(t.brand.removeItem, { item: v })}
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </PillarLabel>
            </li>
          ))}
        </ul>
      ) : readOnly ? (
        <p className="text-sm text-muted-foreground">{t.brand.noneYet}</p>
      ) : null}
      {!readOnly && (
        <div className="flex gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            placeholder={placeholder}
            aria-label={placeholder}
          />
          <Button type="button" variant="outline" size="icon" onClick={add} aria-label={t.common.add}>
            <Plus className="size-4" />
          </Button>
        </div>
      )}
    </div>
  );
}

function ListEditor({
  values,
  onChange,
  placeholder,
  tone,
  readOnly,
}: {
  values: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  tone: "do" | "dont";
  /** Viewers: the list only, without remove or add. */
  readOnly: boolean;
}) {
  const [draft, setDraft] = React.useState("");
  const t = useT();
  const Icon = tone === "do" ? ThumbsUp : ThumbsDown;
  const accent = tone === "do" ? "text-success-mark" : "text-danger-text";
  const add = () => {
    const v = draft.trim();
    if (!v) return;
    onChange([...values, v]);
    setDraft("");
  };
  return (
    <div className="space-y-2">
      {values.length > 0 ? (
        <ul className="space-y-1.5">
          {values.map((v, i) => (
            <li
              key={`${v}-${i}`}
              className="flex items-center gap-2 rounded-md border border-border/60 bg-card px-2.5 py-1.5 text-sm"
            >
              <Icon className={cn("size-3.5 shrink-0", accent)} />
              <span className="min-w-0 flex-1 wrap-break-word">{v}</span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => onChange(values.filter((_, idx) => idx !== i))}
                  className="-my-1 -mr-1 grid size-7 shrink-0 place-items-center rounded-sm text-muted-foreground hover:bg-accent hover:text-danger-text touch:size-11"
                  aria-label={fmt(t.brand.removeItem, { item: v })}
                >
                  <X className="size-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : readOnly ? (
        <p className="text-sm text-muted-foreground">{t.brand.noneYet}</p>
      ) : null}
      {!readOnly && (
        <div className="flex gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            placeholder={placeholder}
            aria-label={placeholder}
          />
          <Button type="button" variant="outline" size="icon" onClick={add} aria-label={t.common.add}>
            <Plus className="size-4" />
          </Button>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* View                                                                       */
/* -------------------------------------------------------------------------- */

export function BrandView() {
  const brand = useBrand();
  const { dispatch } = useStore();
  const canEdit = useCanEdit();
  const [form, setForm] = React.useState<Form>(() => fromProfile(brand));
  const t = useT();
  const b = t.brand;

  // Re-initialize local state when the profile loads / changes identity.
  const [prevBrand, setPrevBrand] = React.useState(brand);
  if (brand !== prevBrand) {
    setPrevBrand(brand);
    setForm(fromProfile(brand));
  }

  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const fields: { filled: boolean }[] = [
    { filled: !!form.brandName.trim() },
    { filled: !!form.voice.trim() },
    { filled: !!form.tone.trim() },
    { filled: !!form.audience.trim() },
    { filled: !!form.goals.trim() },
    { filled: form.pillars.length > 0 },
    { filled: form.dos.length > 0 },
    { filled: form.donts.length > 0 },
  ];
  const filledCount = fields.filter((f) => f.filled).length;
  const completeness = Math.round((filledCount / fields.length) * 100);

  const save = () => {
    void dispatch({
      type: "brand.upsert",
      patch: {
        brandName: form.brandName.trim(),
        voice: form.voice.trim(),
        tone: form.tone.trim(),
        audience: form.audience.trim(),
        goals: form.goals.trim(),
        pillars: form.pillars,
        dos: form.dos,
        donts: form.donts,
        ...(brand?.onboardedAt ? {} : { markOnboarded: true }),
      },
    }).then((ok) => {
      if (ok) toast.success(b.saved);
    });
  };

  return (
    <div className="reveal space-y-6 pb-24">
      <div className="space-y-1">
        <PageTitle>{b.title}</PageTitle>
        <p className="text-sm text-muted-foreground">{b.intro}</p>
        {!canEdit && <ReadOnlyNote className="mt-2" />}
      </div>

      <Card className="border-border/60 bg-accent/30">
        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 size-5 shrink-0 text-brand" />
            <p className="text-xs text-muted-foreground">{b.explainer}</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-border">
              <div
                className="h-full rounded-full bg-brand transition-all"
                style={{ width: `${completeness}%` }}
              />
            </div>
            <span className="whitespace-nowrap text-xs font-medium text-muted-foreground">
              {fmt(b.complete, { percent: completeness })}
            </span>
          </div>
        </CardContent>
      </Card>

      <fieldset disabled={!canEdit} className="grid min-w-0 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{b.identityTitle}</CardTitle>
            <CardDescription>{b.identityDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="brandName">{b.brandName}</Label>
              <Input
                id="brandName"
                value={form.brandName}
                onChange={(e) => set("brandName", e.target.value)}
                placeholder={b.brandNamePlaceholder}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tone">{b.tone}</Label>
              <Input
                id="tone"
                value={form.tone}
                onChange={(e) => set("tone", e.target.value)}
                placeholder={b.tonePlaceholder}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="voice">{b.voice}</Label>
              <Textarea
                id="voice"
                value={form.voice}
                onChange={(e) => set("voice", e.target.value)}
                placeholder={b.voicePlaceholder}
                rows={4}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{b.audienceTitle}</CardTitle>
            <CardDescription>{b.audienceDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="audience">{b.audience}</Label>
              <Textarea
                id="audience"
                value={form.audience}
                onChange={(e) => set("audience", e.target.value)}
                placeholder={b.audiencePlaceholder}
                rows={4}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="goals">{b.goals}</Label>
              <Textarea
                id="goals"
                value={form.goals}
                onChange={(e) => set("goals", e.target.value)}
                placeholder={b.goalsPlaceholder}
                rows={4}
              />
            </div>
          </CardContent>
        </Card>

        {/* Do's and don'ts read side by side; pillars follow at full width. */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">{b.dosTitle}</CardTitle>
            <CardDescription>{b.dosDescription}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2">
            <section aria-labelledby="brand-dos" className="space-y-2">
              <h3 id="brand-dos" className="text-xs font-semibold text-muted-foreground">
                {b.do}
              </h3>
              <ListEditor
                values={form.dos}
                onChange={(v) => set("dos", v)}
                placeholder={b.doPlaceholder}
                tone="do"
                readOnly={!canEdit}
              />
            </section>
            <section aria-labelledby="brand-donts" className="space-y-2">
              <h3 id="brand-donts" className="text-xs font-semibold text-muted-foreground">
                {b.dont}
              </h3>
              <ListEditor
                values={form.donts}
                onChange={(v) => set("donts", v)}
                placeholder={b.dontPlaceholder}
                tone="dont"
                readOnly={!canEdit}
              />
            </section>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">{b.pillarsTitle}</CardTitle>
            <CardDescription>{b.pillarsDescription}</CardDescription>
          </CardHeader>
          <CardContent>
            <ChipEditor
              values={form.pillars}
              onChange={(v) => set("pillars", v)}
              placeholder={b.pillarPlaceholder}
              readOnly={!canEdit}
            />
          </CardContent>
        </Card>
      </fieldset>

      {/* Sticky save bar */}
      {canEdit && (
        <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-card/95 px-4 py-3 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-card/80">
          <span className="text-xs text-muted-foreground">
            {fmt(b.fieldsComplete, { filled: filledCount, total: fields.length })}
          </span>
          <Button className="gap-1.5 bg-brand text-brand-foreground hover:bg-brand/90" onClick={save}>
            <Check className="size-4" />
            {b.saveProfile}
          </Button>
        </div>
      )}
    </div>
  );
}
