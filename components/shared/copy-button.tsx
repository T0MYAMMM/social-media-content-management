"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

/**
 * Copies `value` to the clipboard. Icon-only by default (44 px, with an
 * accessible name from `label`); pass `showLabel` for a labelled button.
 */
export function CopyButton({
  value,
  label,
  showLabel = false,
  variant = "ghost",
  className,
}: {
  value: string;
  /** What is copied, e.g. "Copy URL". Used as the button's name. */
  label: string;
  showLabel?: boolean;
  variant?: "ghost" | "outline";
  className?: string;
}) {
  const t = useT();
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      toast.error(t.common.copyFailed);
    }
  };

  const Icon = copied ? Check : Copy;
  return (
    <Button
      type="button"
      variant={variant}
      size={showLabel ? "default" : "icon"}
      className={cn(!showLabel && "size-11 text-muted-foreground hover:text-foreground", className)}
      onClick={() => void copy()}
      aria-label={showLabel ? undefined : label}
      title={showLabel ? undefined : label}
    >
      <Icon aria-hidden />
      {showLabel ? <span aria-live="polite">{copied ? t.common.copied : label}</span> : null}
      {!showLabel ? (
        <span className="sr-only" aria-live="polite">
          {copied ? t.common.copied : ""}
        </span>
      ) : null}
    </Button>
  );
}
