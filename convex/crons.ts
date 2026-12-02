import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

// Release pipeline: every 5 minutes publish whatever is due. The claim is an
// atomic mutation (content.claimOne), so overlapping runs cannot double-post.
const crons = cronJobs();

crons.interval("publish due content", { minutes: 5 }, internal.content.publishDue, {});

// Public site analytics: drop raw events older than 90 days and old session
// counters (the daily rollups are kept).
crons.daily("prune site analytics", { hourUTC: 3, minuteUTC: 15 }, internal.siteAnalytics.prune, {});

// Webhooks: drop delivery history older than 30 days.
crons.daily("prune webhook deliveries", { hourUTC: 3, minuteUTC: 30 }, internal.webhooks.prune, {});

export default crons;
