import { describe, expect, it } from "vitest";
import {
  NAME_INVALID_MESSAGE,
  NAME_MAX,
  NO_PASSWORD_MESSAGE,
  PASSWORD_LENGTH_MESSAGE,
  PASSWORD_SAME_MESSAGE,
  PASSWORD_WRONG_MESSAGE,
  SESSION_CURRENT_MESSAGE,
  SESSION_NOT_FOUND_MESSAGE,
  TOO_MANY_ATTEMPTS_MESSAGE,
  cleanDisplayName,
  newPasswordProblem,
  passwordCheckMessage,
} from "../convex/lib/account";
import { en } from "../lib/i18n/en";
import { translateServerMessage } from "../lib/i18n/server-messages";

describe("newPasswordProblem", () => {
  it("accepts 8 to 128 characters that differ from the current password", () => {
    expect(newPasswordProblem("old-password", "new-password")).toBeNull();
    expect(newPasswordProblem("old-password", "x".repeat(128))).toBeNull();
  });

  it("rejects short, long and unchanged passwords", () => {
    expect(newPasswordProblem("old-password", "short")).toBe(PASSWORD_LENGTH_MESSAGE);
    expect(newPasswordProblem("old-password", "x".repeat(129))).toBe(PASSWORD_LENGTH_MESSAGE);
    expect(newPasswordProblem("same-password", "same-password")).toBe(PASSWORD_SAME_MESSAGE);
  });
});

describe("passwordCheckMessage", () => {
  it("maps @convex-dev/auth retrieveAccount errors", () => {
    expect(passwordCheckMessage(new Error("InvalidSecret"))).toBe(PASSWORD_WRONG_MESSAGE);
    expect(passwordCheckMessage(new Error("TooManyFailedAttempts"))).toBe(TOO_MANY_ATTEMPTS_MESSAGE);
    expect(passwordCheckMessage(new Error("InvalidAccountId"))).toBe(NO_PASSWORD_MESSAGE);
    expect(passwordCheckMessage("weird")).toBe(PASSWORD_WRONG_MESSAGE);
  });
});

describe("cleanDisplayName", () => {
  it("trims and flattens whitespace", () => {
    expect(cleanDisplayName("  Ada \n Lovelace ")).toBe("Ada Lovelace");
  });

  it("rejects empty and over-long names", () => {
    expect(cleanDisplayName("   ")).toBeNull();
    expect(cleanDisplayName("x".repeat(NAME_MAX + 1))).toBeNull();
    expect(cleanDisplayName("x".repeat(NAME_MAX))).toHaveLength(NAME_MAX);
  });
});

describe("account server messages are localised", () => {
  it("maps each to a dictionary entry", () => {
    const pairs: [string, string][] = [
      [PASSWORD_WRONG_MESSAGE, en.server.passwordWrong],
      [PASSWORD_LENGTH_MESSAGE, en.server.passwordLength],
      [PASSWORD_SAME_MESSAGE, en.server.passwordSame],
      [TOO_MANY_ATTEMPTS_MESSAGE, en.server.tooManyAttempts],
      [NO_PASSWORD_MESSAGE, en.server.noPassword],
      [NAME_INVALID_MESSAGE, en.server.nameInvalid],
      [SESSION_NOT_FOUND_MESSAGE, en.server.sessionNotFound],
      [SESSION_CURRENT_MESSAGE, en.server.sessionCurrent],
    ];
    for (const [server, text] of pairs) expect(translateServerMessage(server, en)).toBe(text);
  });
});
