/** Share of the quota from which the meter warns. */
const NEAR = 0.8;

/** Whether the publishing quota has room, is nearly used, or is used up. */
export function quotaLevel(used: number, total: number): "ok" | "near" | "full" {
  if (used >= total) return "full";
  return used >= total * NEAR ? "near" : "ok";
}
