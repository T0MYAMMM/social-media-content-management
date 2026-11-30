import { describe, expect, it } from "vitest";
import { MetaApiError } from "../convex/lib/metaGraph";
import { classifyPublishFailure } from "../convex/lib/publishOutcome";

describe("classifyPublishFailure", () => {
  it("passes ordinary platform errors through with their retry policy", () => {
    expect(classifyPublishFailure("publish", new MetaApiError("rate_limit", "slow down"), "instagram")).toEqual({
      message: "slow down",
      retryable: true,
      ambiguous: false,
    });
    expect(classifyPublishFailure("publish", new MetaApiError("auth", "reconnect"), "threads")).toMatchObject({
      retryable: false,
      ambiguous: false,
    });
  });

  it("a MetaApiError of kind ambiguous is flagged and never retryable", () => {
    expect(classifyPublishFailure("publish", new MetaApiError("ambiguous", "network during publish"), "instagram")).toEqual({
      message: "network during publish",
      retryable: false,
      ambiguous: true,
    });
  });

  it("an unknown error while publishing is ambiguous; before publishing it is not", () => {
    const during = classifyPublishFailure("publish", new TypeError("boom"), "threads");
    expect(during).toMatchObject({ retryable: false, ambiguous: true });
    expect(during.message).toMatch(/may have gone through on Threads/);
    expect(during.message).toMatch(/Check the account before retrying/);
    expect(classifyPublishFailure("prepare", new Error("db hiccup"), "threads")).toEqual({
      message: "db hiccup",
      retryable: false,
      ambiguous: false,
    });
  });

  it("redacts tokens from unknown error messages", () => {
    const res = classifyPublishFailure("publish", new Error("failed GET /x?access_token=SECRET123"), "instagram");
    expect(res.message).not.toContain("SECRET123");
    expect(res.message).toContain("access_token=[redacted]");
  });
});
