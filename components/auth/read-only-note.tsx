"use client";

import { Eye } from "lucide-react";
import { useT } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

/**
 * Shown where a viewer would otherwise find create or edit controls, so the
 * missing buttons have a reason. Pass `message` for a more specific one.
 */
export function ReadOnlyNote({ message, className }: { message?: string; className?: string }) {
  const t = useT();
  return (
    <p
      className={cn(
        "inline-flex items-start gap-2 rounded-md border bg-surface-2 px-3 py-2 text-sm text-muted-foreground",
        className,
      )}
    >
      <Eye className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{message ?? t.readOnly.viewer}</span>
    </p>
  );
}
