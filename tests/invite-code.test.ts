import { describe, expect, it } from "vitest";
import { extractInviteCode, inviteLink } from "../lib/auth/invite-code";

describe("extractInviteCode", () => {
  it("keeps a bare code, trimmed", () => {
    expect(extractInviteCode("  abc_DEF-123  ")).toBe("abc_DEF-123");
  });

  it("reads the invite parameter from a full link", () => {
    expect(extractInviteCode("https://cadence.example/dashboard/admin?invite=abc123")).toBe("abc123");
  });

  it("reads the invite parameter from a relative link", () => {
    expect(extractInviteCode("/dashboard/admin?foo=1&invite=xyz")).toBe("xyz");
  });

  it("returns empty for a link without an invite", () => {
    expect(extractInviteCode("https://cadence.example/dashboard/admin")).toBe("");
    expect(extractInviteCode("   ")).toBe("");
  });

  it("round-trips through inviteLink", () => {
    const code = "Ab-_09xyz";
    expect(extractInviteCode(inviteLink("https://cadence.example", code))).toBe(code);
  });
});
