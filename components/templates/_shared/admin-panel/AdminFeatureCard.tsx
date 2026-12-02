"use client";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { FeatureBlock } from "./feature-blocks";
import { PageTitle } from "@/components/shared/page-title";
import { useT } from "@/lib/i18n/provider";

/**
 * BG-wave placeholder card for an Admin Panel feature block. Renders a
 * stub page with the block's metadata + a note about which rr slice
 * will power it (BH-wave will sync real implementations from
 * notion-page-clone + superspace).
 */
export function AdminFeatureCard({ block }: { block: FeatureBlock }) {
  const Icon = block.icon;
  const t = useT();
  const copy = t.adminPanel.blocks[block.key];
  return (
    <div className="space-y-6">
      <header className="flex items-start gap-4">
        <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-muted">
          <Icon className="size-6" />
        </div>
        <div className="min-w-0">
          <PageTitle>{copy.label}</PageTitle>
          <p className="mt-1 text-sm text-muted-foreground">{copy.description}</p>
        </div>
      </header>

      <Card className="space-y-3 p-6">
        <div className="flex items-center gap-2">
          <Badge variant="outline">{t.adminPanel.stub}</Badge>
          <span className="text-xs text-muted-foreground">{t.adminPanel.stubNote}</span>
        </div>
        <p className="text-sm">{t.adminPanel.stubBody}</p>
        {block.poweredBy ? (
          <p className="text-xs text-muted-foreground">
            {t.adminPanel.poweredBy}{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{block.poweredBy}</code>
          </p>
        ) : null}
      </Card>
    </div>
  );
}
