import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

// Release pipeline: every 5 minutes publish whatever is due. The claim is an
// atomic mutation (content.claimOne), so overlapping runs cannot double-post.
const crons = cronJobs();

crons.interval("publish due content", { minutes: 5 }, internal.content.publishDue, {});

export default crons;
