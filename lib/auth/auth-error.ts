import type { Dictionary } from "@/lib/i18n/dictionaries";
import { matchServerMessage, translateServerMessage } from "@/lib/i18n/server-messages";

/** What the sign-in form shows after a failed attempt. */
export type AuthError = {
  message: string;
  /** The email already has an account: offer to switch to sign-in with it. */
  offerSignIn: boolean;
};

/**
 * The form's error for a failed sign-in or sign-up. `serverMessage` is the
 * ConvexError text when the server sent one. A sign-up for an existing email
 * and the sign-up lockout get wording written for this form; other server
 * messages are translated; with no server message the form falls back to a
 * generic line for the flow.
 */
export function authError(serverMessage: string | null, flow: "signIn" | "signUp", t: Dictionary): AuthError {
  const a = t.auth;
  if (!serverMessage) return { message: flow === "signIn" ? a.wrongCredentials : a.signUpFailed, offerSignIn: false };
  const key = flow === "signUp" ? matchServerMessage(serverMessage)?.key : undefined;
  if (key === "alreadyMember") return { message: a.emailTaken, offerSignIn: true };
  if (key === "tooManyAttempts") return { message: a.signUpLocked, offerSignIn: false };
  return { message: translateServerMessage(serverMessage, t), offerSignIn: false };
}
