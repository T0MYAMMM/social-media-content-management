"use client";

import * as React from "react";
import { useAction, useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/convex/lib/account";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import { useMe } from "@/hooks/use-me";
import { useI18n, useT } from "@/lib/i18n/provider";
import { RoleBadge } from "./role-badge";
import { SettingsForm, SettingsHeader } from "./settings-parts";

/** Account: display name, sign-in email (read only), role and password. */
export function AccountSection() {
  const t = useT();
  const s = t.settingsArea.account;
  return (
    <section>
      <SettingsHeader title={s.title} description={s.description} />
      <div className="space-y-6">
        <ProfileForm />
        <PasswordForm />
      </div>
    </section>
  );
}

function ProfileForm() {
  const me = useMe();
  const updateName = useMutation(api.account.updateName);
  const t = useT();
  const s = t.settingsArea.account;
  const [name, setName] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  // Adopt the stored name when it loads or changes elsewhere.
  const stored = me?.name ?? me?.email ?? "";
  const [seen, setSeen] = React.useState<string | null>(null);
  if (me && stored !== seen) {
    setSeen(stored);
    setName(stored);
  }

  const save = async () => {
    const clean = name.replace(/\s+/g, " ").trim();
    if (!clean || clean.length > 80) {
      setError(s.nameRequired);
      document.getElementById("account-name")?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateName({ name: clean });
      toast.success(s.nameSaved);
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsForm
      title={s.profile}
      description={s.profileDescription}
      submitLabel={s.saveName}
      saving={saving}
      onSubmit={() => void save()}
    >
      <div className="space-y-1.5">
        <Label htmlFor="account-name">{s.displayName}</Label>
        <Input
          id="account-name"
          autoComplete="name"
          value={name}
          maxLength={80}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "account-name-error" : undefined}
        />
        {error && (
          <p id="account-name-error" className="text-xs font-medium text-danger-text">
            {error}
          </p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="account-email">{s.email}</Label>
        <Input
          id="account-email"
          type="email"
          value={me?.email ?? ""}
          readOnly
          className="bg-muted text-muted-foreground"
          aria-describedby="account-email-hint"
        />
        <p id="account-email-hint" className="text-xs text-muted-foreground">
          {s.emailHint}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-sm font-medium">{s.role}</span>
        {me ? <RoleBadge role={me.role} /> : null}
      </div>
    </SettingsForm>
  );
}

function PasswordForm() {
  const changePassword = useAction(api.account.changePassword);
  const { t, f } = useI18n();
  const s = t.settingsArea.account;
  const [current, setCurrent] = React.useState("");
  const [next, setNext] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const missing = PASSWORD_MIN - next.length;
  const lengthHint =
    next.length === 0
      ? s.passwordHint
      : missing > 0
        ? f.plural(missing, s.passwordShort)
        : next.length > PASSWORD_MAX
          ? s.passwordLong
          : s.passwordOk;
  const lengthOk = next.length >= PASSWORD_MIN && next.length <= PASSWORD_MAX;
  const mismatch = confirm.length > 0 && confirm !== next;

  const save = async () => {
    if (!lengthOk) {
      setError(next.length > PASSWORD_MAX ? s.passwordLong : f.plural(Math.max(1, missing), s.passwordShort));
      document.getElementById("password-new")?.focus();
      return;
    }
    if (confirm !== next) {
      setError(s.passwordMismatch);
      document.getElementById("password-confirm")?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await changePassword({ currentPassword: current, newPassword: next });
      toast.success(res.signedOutOthers ? s.passwordChanged : s.passwordChangedOnly);
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsForm
      title={s.password}
      description={s.passwordDescription}
      submitLabel={s.savePassword}
      saving={saving}
      onSubmit={() => void save()}
    >
      {/* Lets password managers pair the new password with this account. */}
      <input type="text" name="username" autoComplete="username" value="" readOnly hidden />
      <div className="space-y-1.5">
        <Label htmlFor="password-current">{s.currentPassword}</Label>
        <Input
          id="password-current"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          required
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="password-new">{s.newPassword}</Label>
          <Input
            id="password-new"
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            aria-describedby="password-new-hint"
            required
          />
          <p
            id="password-new-hint"
            aria-live="polite"
            className={lengthOk ? "text-xs text-success-text" : "text-xs text-muted-foreground"}
          >
            {lengthHint}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password-confirm">{s.confirmPassword}</Label>
          <Input
            id="password-confirm"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={mismatch ? true : undefined}
            aria-describedby={mismatch ? "password-confirm-error" : undefined}
            required
          />
          {mismatch && (
            <p id="password-confirm-error" className="text-xs font-medium text-danger-text">
              {s.passwordMismatch}
            </p>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger-text">
          {error}
        </p>
      )}
    </SettingsForm>
  );
}
