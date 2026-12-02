import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";

export type SiteReport = FunctionReturnType<typeof api.siteAnalytics.overview>;
