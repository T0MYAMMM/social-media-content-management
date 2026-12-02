import { describe, expect, it } from "vitest";
import { en } from "../lib/i18n/en";
import { id } from "../lib/i18n/id";
import { authError } from "../lib/auth/auth-error";
import { ALREADY_MEMBER_MESSAGE } from "../convex/lib/invites";
import { SETUP_KEY_WRONG_MESSAGE, TOO_MANY_SIGNUP_ATTEMPTS_MESSAGE } from "../convex/lib/signupGuard";

describe("authError", () => {
  it("offers sign-in when a sign-up email already has an account", () => {
    expect(authError(ALREADY_MEMBER_MESSAGE, "signUp", en)).toEqual({ message: en.auth.emailTaken, offerSignIn: true });
    expect(authError(ALREADY_MEMBER_MESSAGE, "signUp", id).message).toBe(id.auth.emailTaken);
  });

  it("explains the sign-up lockout", () => {
    expect(authError(TOO_MANY_SIGNUP_ATTEMPTS_MESSAGE, "signUp", en)).toEqual({
      message: en.auth.signUpLocked,
      offerSignIn: false,
    });
    expect(authError(TOO_MANY_SIGNUP_ATTEMPTS_MESSAGE, "signUp", id).message).toBe(id.auth.signUpLocked);
  });

  it("translates other server messages", () => {
    expect(authError(SETUP_KEY_WRONG_MESSAGE, "signUp", en).message).toBe(en.server.setupKeyWrong);
    expect(authError(TOO_MANY_SIGNUP_ATTEMPTS_MESSAGE, "signIn", en).message).toBe(en.server.tooManyAttempts);
  });

  it("falls back to a line for the flow without a server message", () => {
    expect(authError(null, "signIn", en).message).toBe(en.auth.wrongCredentials);
    expect(authError(null, "signUp", id).message).toBe(id.auth.signUpFailed);
  });
});
