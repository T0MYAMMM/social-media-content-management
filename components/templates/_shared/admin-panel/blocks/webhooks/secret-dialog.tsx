"use client";

import { KeyRound, TriangleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CopyButton } from "@/components/shared/copy-button";
import { useT } from "@/lib/i18n/provider";

export type RevealedSecret = { kind: "created" | "rotated"; secret: string };

/**
 * Shows a signing secret the one time the server returns it. Clicking outside
 * does not close it, so the secret is not lost by accident.
 */
export function SecretDialog({ revealed, onClose }: { revealed: RevealedSecret | null; onClose: () => void }) {
  const c = useT().adminBlocks.webhooks.secretDialog;
  return (
    <Dialog open={revealed !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg" onInteractOutside={(e) => e.preventDefault()}>
        {revealed ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <KeyRound className="size-5 text-accent-ink" aria-hidden />
                {revealed.kind === "created" ? c.createdTitle : c.rotatedTitle}
              </DialogTitle>
              <DialogDescription>{revealed.kind === "created" ? c.createdBody : c.rotatedBody}</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <p id="webhook-secret-label" className="text-sm font-medium">
                {c.label}
              </p>
              <div className="flex items-center gap-2 rounded-md border bg-surface-2/60 py-1 pr-1 pl-3">
                <code aria-labelledby="webhook-secret-label" className="min-w-0 flex-1 font-mono text-sm break-all select-all">
                  {revealed.secret}
                </code>
                <CopyButton value={revealed.secret} label={c.copy} showLabel variant="outline" className="shrink-0" />
              </div>
            </div>
            <Alert>
              <TriangleAlert aria-hidden />
              <AlertDescription className="font-medium text-foreground">{c.once}</AlertDescription>
            </Alert>
            <DialogFooter>
              <Button onClick={onClose}>{c.done}</Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
