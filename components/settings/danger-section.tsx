"use client";

import * as React from "react";
import { useConvex, useMutation } from "convex/react";
import { DatabaseBackup, Download, Loader2, Sparkles, Upload } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { errorMessage } from "@/components/templates/personal-brand/shared/errors";
import { useMe } from "@/hooks/use-me";
import { backupFileName, parseBackup, type BackupSnapshot } from "@/lib/backup-file";
import { fmt } from "@/lib/i18n/format";
import { useI18n } from "@/lib/i18n/provider";
import type { IconComponent } from "@/components/templates/_shared/types/common";
import { SettingsHeader } from "./settings-parts";

type Confirm =
  | { kind: "export" }
  | { kind: "seed" }
  | { kind: "restore"; snapshot: BackupSnapshot; rows: number; file: string }
  | null;

function DangerRow({
  icon: Icon,
  title,
  body,
  children,
}: {
  icon: IconComponent;
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="text-sm text-muted-foreground">{body}</p>
        </div>
      </div>
      <div className="shrink-0 self-start pl-8 sm:self-auto sm:pl-0">{children}</div>
    </li>
  );
}

/** Danger zone: backup export, sample content and restore, each confirmed first. Admin+. */
export function DangerSection() {
  const me = useMe();
  const convex = useConvex();
  const seedSample = useMutation(api.seed.seedSample);
  const importAll = useMutation(api.backup.importAll);
  const { t, f } = useI18n();
  const d = t.settingsArea.danger;
  const fileInput = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState<"export" | "seed" | "restore" | null>(null);
  const [confirm, setConfirm] = React.useState<Confirm>(null);

  const run = async (kind: "export" | "seed" | "restore", work: () => Promise<void>) => {
    setBusy(kind);
    try {
      await work();
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setBusy(null);
    }
  };

  const doExport = () =>
    run("export", async () => {
      const snapshot = await convex.query(api.backup.exportAll, {});
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = backupFileName(snapshot.exportedAt);
      a.click();
      URL.revokeObjectURL(url);
      toast.success(d.exported);
    });

  const doSeed = () =>
    run("seed", async () => {
      const res = await seedSample({});
      if (res.seeded) toast.success(d.seeded);
      else toast.info(d.seedSkipped);
    });

  const doRestore = (snapshot: BackupSnapshot) =>
    run("restore", async () => {
      const res = await importAll({ snapshot });
      toast.success(f.plural(res.inserted, d.restored));
    });

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    const parsed = parseBackup(await file.text());
    if (!parsed) {
      toast.error(d.restoreInvalid);
      return;
    }
    setConfirm({ kind: "restore", snapshot: parsed.snapshot, rows: parsed.rows, file: file.name });
  };

  const onConfirm = () => {
    const c = confirm;
    setConfirm(null);
    if (!c) return;
    if (c.kind === "export") void doExport();
    else if (c.kind === "seed") void doSeed();
    else void doRestore(c.snapshot);
  };

  const spinner = (kind: typeof busy) => (busy === kind ? <Loader2 className="animate-spin" aria-hidden /> : null);
  const canRestore = !!me?.capabilities.restoreBackup;

  const dialog =
    confirm?.kind === "export"
      ? { title: d.exportConfirmTitle, body: d.exportConfirmBody, action: d.exportAction, destructive: false }
      : confirm?.kind === "seed"
        ? { title: d.seedConfirmTitle, body: d.seedConfirmBody, action: d.seedAction, destructive: false }
        : confirm?.kind === "restore"
          ? {
              title: d.restoreConfirmTitle,
              body: fmt(d.restoreConfirmBody, { count: f.number(confirm.rows), file: confirm.file }),
              action: d.restoreConfirmAction,
              destructive: true,
            }
          : null;

  return (
    <section>
      <SettingsHeader title={d.title} description={d.description} />
      <Card className="gap-0 border-stage-failed-mark/40 py-0">
        <ul className="divide-y">
          <DangerRow icon={Download} title={d.exportTitle} body={d.exportBody}>
            <Button variant="outline" disabled={busy !== null} onClick={() => setConfirm({ kind: "export" })}>
              {spinner("export") ?? <Download aria-hidden />}
              {d.exportAction}
            </Button>
          </DangerRow>
          <DangerRow icon={Sparkles} title={d.seedTitle} body={d.seedBody}>
            <Button variant="outline" disabled={busy !== null} onClick={() => setConfirm({ kind: "seed" })}>
              {spinner("seed")}
              {d.seedAction}
            </Button>
          </DangerRow>
          <DangerRow icon={DatabaseBackup} title={d.restoreTitle} body={d.restoreBody}>
            {canRestore ? (
              <>
                <input
                  ref={fileInput}
                  type="file"
                  accept="application/json,.json"
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden
                  onChange={(e) => {
                    void pickFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <Button
                  variant="outline"
                  className="border-stage-failed-mark/60 text-danger-text hover:bg-danger-tint hover:text-danger-ink"
                  disabled={busy !== null}
                  onClick={() => fileInput.current?.click()}
                >
                  {spinner("restore") ?? <Upload aria-hidden />}
                  {d.restoreAction}
                </Button>
              </>
            ) : (
              <p className="text-sm text-muted-foreground sm:max-w-48 sm:text-right">{t.readOnly.ownerOnly}</p>
            )}
          </DangerRow>
        </ul>
      </Card>

      <AlertDialog open={dialog !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          {dialog ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>{dialog.title}</AlertDialogTitle>
                <AlertDialogDescription className="break-words">{dialog.body}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
                <AlertDialogAction
                  className={dialog.destructive ? "bg-destructive text-white hover:bg-destructive/90" : undefined}
                  onClick={onConfirm}
                >
                  {dialog.action}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          ) : null}
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
