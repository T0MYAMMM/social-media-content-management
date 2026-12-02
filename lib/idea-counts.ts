// Ideas still being developed (spark + exploring), from ideas.counts.
// Tested in tests/idea-counts.test.ts.

export type CappedCount = { count: number; capped: boolean };

/** Spark plus exploring ideas; capped when either column was. */
export function openIdeas(counts: { spark: CappedCount; exploring: CappedCount }): CappedCount {
  return {
    count: counts.spark.count + counts.exploring.count,
    capped: counts.spark.capped || counts.exploring.capped,
  };
}
