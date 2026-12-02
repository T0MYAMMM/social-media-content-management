import { notFound } from "next/navigation";
import { AdminFeatureCard } from "./AdminFeatureCard";
import { ADMIN_PANEL_BLOCKS } from "./feature-blocks";
import { AnalyticsBlockView } from "./blocks/analytics/AnalyticsBlockView";
import { WebhooksBlockView } from "./blocks/webhooks/WebhooksBlockView";
import { IntegrationsView } from "./blocks/integrations/IntegrationsView";

/**
 * Renders an Admin Panel block by URL segment. AI Config, Analytics, Audit Log
 * and Webhooks have their own pages; AdminFeatureCard is the fallback for a
 * segment added to ADMIN_PANEL_BLOCKS before its view ships.
 */
export function AdminFeatureStubPage({ segment }: { segment: string }) {
  const block = ADMIN_PANEL_BLOCKS.find((b) => b.segment === segment);
  if (!block) notFound();
  if (segment === "analytics") return <AnalyticsBlockView />;
  if (segment === "webhooks") return <WebhooksBlockView />;
  if (segment === "integrations") return <IntegrationsView />;
  return <AdminFeatureCard block={block} />;
}
