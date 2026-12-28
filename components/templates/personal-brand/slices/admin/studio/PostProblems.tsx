"use client";

import { CircleAlert, Info } from "lucide-react";

import { fmt } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import type { PostCheck } from "./postCheck";

/**
 * What still stops this draft from publishing, updated while typing. The draft
 * can be saved either way; the server applies the same rules on release.
 */
export function PostProblems({ check }: { check: PostCheck }) {
  const t = useT();
  const s = t.studio;
  const { problems, unknownTypes } = check;
  return (
    // Always mounted, so screen readers announce changes.
    <div role="status" className="space-y-2 text-sm empty:hidden">
      {problems.length > 0 && (
        <div className="rounded-md bg-warning-tint px-3 py-2 text-warning-ink">
          <p className="flex items-center gap-1.5 font-semibold">
            <CircleAlert className="size-4 shrink-0" aria-hidden />
            {s.problemsTitle}
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {problems.map((problem) => (
              <li key={problem}>{translateServerMessage(problem, t)}</li>
            ))}
          </ul>
        </div>
      )}
      {unknownTypes.length > 0 && (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Info className="mt-px size-3.5 shrink-0" aria-hidden />
          {fmt(s.unknownImageType, { positions: unknownTypes.join(", ") })}
        </p>
      )}
    </div>
  );
}
