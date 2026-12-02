"use client";

import * as React from "react";
import { useAction } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Loader2, UserPlus } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { AssignableRole } from "@/convex/lib/roles";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import { inviteLink } from "@/lib/auth/invite-code";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import { CopyField } from "./copy-field";

type Created = FunctionReturnType<typeof api.invites.create>;

/**
 * Create an invite. The server returns the code once (only its hash is kept),
 * so the second step shows the link and code to copy before the dialog closes.
 */
export function InviteDialog({ roles }: { roles: readonly AssignableRole[] }) {
  const { t, f } = useI18n();
  const u = t.settingsArea.users;
  const d = u.inviteDialog;
  const create = useAction(api.invites.create);
  const defaultRole: AssignableRole = roles.includes("editor") ? "editor" : roles[0];

  const [open, setOpen] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<AssignableRole>(defaultRole);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [created, setCreated] = React.useState<Created | null>(null);

  const reset = () => {
    setEmail("");
    setRole(defaultRole);
    setError(null);
    setCreated(null);
  };

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      setCreated(await create({ email: email.trim(), role }));
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <UserPlus aria-hidden />
        {u.invite}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) reset();
        }}
      >
        <DialogContent className="sm:max-w-lg">
          {created ? (
            <>
              <DialogHeader>
                <DialogTitle>{d.createdTitle}</DialogTitle>
                <DialogDescription>
                  {fmt(d.createdBody, { email: created.email, date: f.date(created.expiresAt) })}
                </DialogDescription>
              </DialogHeader>
              <div className="min-w-0 space-y-4">
                <CopyField
                  id="invite-link"
                  label={d.link}
                  value={inviteLink(window.location.origin, created.code)}
                  copyLabel={d.copyLink}
                  copiedLabel={d.copied}
                  failedMessage={d.copyFailed}
                />
                <CopyField
                  id="invite-code"
                  label={d.code}
                  value={created.code}
                  copyLabel={d.copyCode}
                  copiedLabel={d.copied}
                  failedMessage={d.copyFailed}
                  hint={d.codeHint}
                  mono
                />
              </div>
              <DialogFooter>
                <Button onClick={() => setOpen(false)}>{d.done}</Button>
              </DialogFooter>
            </>
          ) : (
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <DialogHeader>
                <DialogTitle>{d.title}</DialogTitle>
                <DialogDescription>{d.description}</DialogDescription>
              </DialogHeader>
              <div className="space-y-1.5">
                <Label htmlFor="invite-email">{d.email}</Label>
                <Input
                  id="invite-email"
                  type="email"
                  required
                  autoComplete="off"
                  placeholder={d.emailPlaceholder}
                  value={email}
                  maxLength={254}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? "invite-error" : undefined}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invite-role">{d.role}</Label>
                <Select value={role} onValueChange={(v) => setRole(v as AssignableRole)}>
                  <SelectTrigger id="invite-role" className="w-full" aria-describedby="invite-role-hint">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((r) => (
                      <SelectItem key={r} value={r}>
                        {t.roles[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p id="invite-role-hint" className="text-xs text-muted-foreground">
                  {u.guide[role]}
                </p>
              </div>
              {error ? (
                <p id="invite-error" role="alert" className="text-sm font-medium text-danger-text">
                  {error}
                </p>
              ) : null}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  {t.common.cancel}
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? <Loader2 className="animate-spin" aria-hidden /> : null}
                  {d.submit}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
