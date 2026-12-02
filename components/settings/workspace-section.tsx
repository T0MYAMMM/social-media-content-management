"use client";

import * as React from "react";
import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { Bot } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import { AI_CONFIG_HREF } from "@/components/templates/_shared/admin-panel/feature-blocks";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useT } from "@/lib/i18n/provider";
import { SettingsForm, SettingsHeader } from "./settings-parts";

/** Workspace identity (settings.upsert, admin+). */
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
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsForm
      id="site"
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

/** Copilot settings live in Admin Panel > AI Config; this points there. */
function AiSettingsLink() {
  const w = useT().settingsArea.workspace;
  return (
    <Card id="ai" className="scroll-mt-6">
      <CardHeader>
        <CardTitle className="text-base">{w.aiTitle}</CardTitle>
        <CardDescription>{w.aiBody}</CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild variant="outline">
          <Link href={AI_CONFIG_HREF}>
            <Bot aria-hidden />
            {w.aiOpen}
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

/** Workspace: identity shared by every member, and where Copilot settings live. Admin+. */
export function WorkspaceSection() {
  const w = useT().settingsArea.workspace;
  return (
    <section className="space-y-6">
      <SettingsHeader title={w.title} description={w.description} />
      <SiteSettings />
      <AiSettingsLink />
    </section>
  );
}
