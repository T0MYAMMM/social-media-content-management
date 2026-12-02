"use client";

import * as React from "react";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import { Save, Crown, Users2, Sparkles, Database, Loader2 } from "lucide-react";

import { api } from "@/convex/_generated/api";
import { useAiConfig, useStore } from "@/components/templates/personal-brand/shared/store";
import type { AiConfig } from "@/components/templates/personal-brand/shared/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageTitle } from "@/components/shared/page-title";
import { useT } from "@/lib/i18n/provider";
import { rich } from "@/lib/i18n/rich";


function SectionCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

/**
 * A settings form: the section card plus a footer bar that holds the save
 * action, separated by a rule and starting at the fields' left edge. Enter in
 * a field submits, like any form.
 */
function SettingsForm({
  title,
  description,
  submitLabel,
  saving,
  onSubmit,
  children,
}: {
  title: string;
  description: string;
  submitLabel: string;
  saving: boolean;
  onSubmit: () => void;
  children: React.ReactNode;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">{children}</CardContent>
        <CardFooter className="border-t">
          <Button type="submit" disabled={saving}>
            {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
            {submitLabel}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* Site                                                                       */
/* -------------------------------------------------------------------------- */

function SiteSettings() {
  const settings = useQuery(api.settings.get, {});
  const upsert = useMutation(api.settings.upsert);

  const [siteName, setSiteName] = React.useState("");
  const [tagline, setTagline] = React.useState("");
  const [contactEmail, setContactEmail] = React.useState("");
  const [themeDefault, setThemeDefault] = React.useState("system");
  const t = useT();
  const st = t.settings;

  const [prevSettings, setPrevSettings] = React.useState<typeof settings>(undefined);
  if (settings !== prevSettings) {
    setPrevSettings(settings);
    if (settings !== undefined) {
      setSiteName((settings?.siteName as string) ?? "");
      setTagline((settings?.tagline as string) ?? "");
      setContactEmail((settings?.contactEmail as string) ?? "");
      setThemeDefault((settings?.themeDefault as string) ?? "system");
    }
  }

  const [saving, setSaving] = React.useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await upsert({
        siteName: siteName.trim(),
        tagline: tagline.trim(),
        contactEmail: contactEmail.trim(),
        themeDefault,
      });
      toast.success(st.saved);
    } catch {
      toast.error(st.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsForm
      title={st.workspace}
      description={st.workspaceDescription}
      submitLabel={st.saveSettings}
      saving={saving}
      onSubmit={() => void save()}
    >
      <div className="space-y-1.5">
        <Label htmlFor="siteName">{st.workspaceName}</Label>
        <Input
          id="siteName"
          value={siteName}
          onChange={(e) => setSiteName(e.target.value)}
          placeholder="Cadence"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="tagline">{st.tagline}</Label>
        <Input
          id="tagline"
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          placeholder={st.taglinePlaceholder}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="contactEmail">{st.contactEmail}</Label>
          <Input
            id="contactEmail"
            type="email"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            placeholder="hello@example.com"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="themeDefault">{st.defaultTheme}</Label>
          <Select value={themeDefault} onValueChange={setThemeDefault}>
            <SelectTrigger id="themeDefault" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="light">{t.theme.light}</SelectItem>
              <SelectItem value="dark">{t.theme.dark}</SelectItem>
              <SelectItem value="system">{t.theme.system}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </SettingsForm>
  );
}

/* -------------------------------------------------------------------------- */
/* Team                                                                       */
/* -------------------------------------------------------------------------- */

function TeamSettings() {
  const admins = useQuery(api.users.listAdmins, {});
  const me = useQuery(api.users.currentUser, {});
  const t = useT();
  const st = t.settings;

  return (
    <SectionCard title={st.admins} description={st.adminsDescription}>
      <p className="text-xs text-muted-foreground">
        {rich(st.rolesNote, {
          owner: <span className="font-medium text-foreground">{st.ownerWord}</span>,
          editor: <span className="font-medium text-foreground">{st.editorWord}</span>,
        })}
      </p>

      <div className="overflow-hidden rounded-lg border border-border/60">
        <Table>
          <TableHeader>
            {/* Every column starts at the same inset as its header; Role is left-aligned
                like the others so the header sits over the start of the role pill. */}
            <TableRow>
              <TableHead className="px-4">{st.member}</TableHead>
              <TableHead className="px-4">{st.email}</TableHead>
              <TableHead className="w-32 px-4">{st.role}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {admins === undefined ? (
              <TableRow>
                <TableCell colSpan={3} className="text-center text-sm text-muted-foreground">
                  {t.common.loading}
                </TableCell>
              </TableRow>
            ) : admins.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="text-center text-sm text-muted-foreground">
                  {st.noAdmins}
                </TableCell>
              </TableRow>
            ) : (
              admins.map((a) => {
                const isMe = me?._id === a._id;
                return (
                  <TableRow key={a._id}>
                    <TableCell className="px-4">
                      <div className="flex items-center gap-2">
                        <Avatar className="size-7">
                          <AvatarFallback className="text-xs">{a.initials}</AvatarFallback>
                        </Avatar>
                        <span className="text-sm font-medium">
                          {a.name ?? a.email ?? st.admin}
                          {isMe ? <span className="ml-1.5 text-xs text-muted-foreground">{st.you}</span> : null}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="px-4 text-sm text-muted-foreground">{a.email ?? st.noEmail}</TableCell>
                    <TableCell className="px-4">
                      {a.role === "owner" ? (
                        <Badge variant="outline" className="gap-1 font-normal text-brand">
                          <Crown className="size-3" />
                          {st.owner}
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="font-normal">
                          {st.editor}
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </SectionCard>
  );
}

/* -------------------------------------------------------------------------- */
/* AI                                                                         */
/* -------------------------------------------------------------------------- */

const MODELS: { value: string; name: string; trait: "fast" | "balanced" | "deepest" }[] = [
  { value: "claude-haiku-4-5", name: "Claude Haiku 4.5", trait: "fast" },
  { value: "claude-sonnet-4-6", name: "Claude Sonnet 4.6", trait: "balanced" },
  { value: "claude-opus-4-8", name: "Claude Opus 4.8", trait: "deepest" },
];

function AiSettings() {
  const cfg = useAiConfig();
  const { dispatch } = useStore();
  const st = useT().settings;

  const [model, setModel] = React.useState<string>("claude-sonnet-4-6");
  const [temperature, setTemperature] = React.useState<number>(0.7);
  const [retrievalEnabled, setRetrievalEnabled] = React.useState<boolean>(true);
  const [systemOverlay, setSystemOverlay] = React.useState<string>("");

  const [prevCfg, setPrevCfg] = React.useState<typeof cfg | undefined>(undefined);
  if (cfg !== prevCfg) {
    setPrevCfg(cfg);
    setModel(cfg?.model ?? "claude-sonnet-4-6");
    setTemperature(cfg?.temperature ?? 0.7);
    setRetrievalEnabled(cfg?.retrievalEnabled ?? true);
    setSystemOverlay(cfg?.systemOverlay ?? "");
  }

  const [saving, setSaving] = React.useState(false);
  const save = () => {
    const patch: Partial<AiConfig> = {
      model,
      temperature,
      retrievalEnabled,
      systemOverlay: systemOverlay.trim(),
    };
    setSaving(true);
    void dispatch({ type: "ai.upsert", patch })
      .then((ok) => {
        if (ok) toast.success(st.configSaved);
      })
      .finally(() => setSaving(false));
  };

  return (
    <SettingsForm
      title={st.copilot}
      description={st.copilotDescription}
      submitLabel={st.saveConfig}
      saving={saving}
      onSubmit={save}
    >
      <div className="space-y-1.5">
        <Label htmlFor="model">{st.model}</Label>
        <Select value={model} onValueChange={setModel}>
          <SelectTrigger id="model" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MODELS.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.name} ({st.models[m.trait]})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="temperature">{st.temperature}</Label>
          <span className="text-xs font-medium text-muted-foreground">{temperature.toFixed(2)}</span>
        </div>
        <Slider
          id="temperature"
          min={0}
          max={1}
          step={0.05}
          value={[temperature]}
          onValueChange={(v) => setTemperature(v[0] ?? 0)}
        />
        <p className="text-xs text-muted-foreground">
          {st.temperatureHint}
        </p>
      </div>

      <div className="flex items-center justify-between rounded-lg border border-border/60 bg-card px-3 py-3">
        <div className="flex items-start gap-2">
          <Database className="mt-0.5 size-4 text-brand" />
          <div className="space-y-0.5">
            <Label htmlFor="retrieval" className="text-sm">
              {st.retrieval}
            </Label>
            <p className="text-xs text-muted-foreground">
              {st.retrievalHint}
            </p>
          </div>
        </div>
        <Switch id="retrieval" checked={retrievalEnabled} onCheckedChange={setRetrievalEnabled} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="systemOverlay">{st.systemOverlay}</Label>
        <Textarea
          id="systemOverlay"
          value={systemOverlay}
          onChange={(e) => setSystemOverlay(e.target.value)}
          placeholder={st.systemOverlayPlaceholder}
          rows={4}
        />
      </div>

    </SettingsForm>
  );
}

/* -------------------------------------------------------------------------- */
/* View                                                                       */
/* -------------------------------------------------------------------------- */

export function SettingsView({ section }: { section: "site" | "team" | "ai" }) {
  const t = useT();
  const meta = t.settings.sections[section] ?? t.settings.sections.site;
  const Icon = section === "team" ? Users2 : section === "ai" ? Sparkles : Save;

  return (
    <div className="reveal space-y-6">
      <div className="flex items-center gap-2">
        <Icon className="size-5 text-muted-foreground" />
        <div className="space-y-1">
          <PageTitle>{meta.title}</PageTitle>
          <p className="text-sm text-muted-foreground">{meta.description}</p>
        </div>
      </div>

      <div className="max-w-2xl">
        {section === "site" ? <SiteSettings /> : section === "team" ? <TeamSettings /> : <AiSettings />}
      </div>
    </div>
  );
}
