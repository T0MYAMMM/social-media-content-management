"use client";

import { useQuery } from "convex/react";
import { Loader2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useT } from "@/lib/i18n/provider";
import { BlockHeader } from "../../ui/block-header";
import { CopilotSettings } from "./copilot-settings";
import { ProvidersSection, useProviderReport } from "./providers-section";
import { UsageSection } from "./usage-section";

/**
 * Admin Panel > AI Config: the one place for Copilot's model settings, the
 * provider keys the deployment has (status only) and AI usage. Admin+.
 */
export function AiConfigView() {
  const t = useT();
  const c = t.adminBlocks.aiConfig;
  const overview = useQuery(api.aiConfig.overview);
  const usage = useQuery(api.aiConfig.usage);
  const providers = useProviderReport();
  const embeddingsReady = providers.report ? providers.report.embeddingProvider !== null : null;

  return (
    <div className="reveal space-y-10 p-6">
      <BlockHeader title={c.title} meta={c.intro} />

      {overview === undefined ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {t.common.loading}
        </p>
      ) : (
        <CopilotSettings overview={overview} embeddingsReady={embeddingsReady} />
      )}

      <ProvidersSection
        report={providers.report}
        error={providers.error}
        checking={providers.checking}
        onRecheck={providers.recheck}
      />

      <UsageSection usage={usage} />
    </div>
  );
}
