/** Query parameter that carries an invite code: /dashboard/admin?invite=CODE */
export const INVITE_PARAM = "invite";

/** Longest input the server's invites:lookup accepts. */
const MAX_CODE_LENGTH = 200;

/**
 * The invite code inside whatever the person pasted: a bare code, or a full
 * or relative invite link (its `invite` query parameter). Empty when nothing
 * usable is found.
 */
export function extractInviteCode(input: string): string {
  const text = input.trim();
  if (!text) return "";
  if (text.includes("?") || text.includes("://")) {
    try {
      const url = new URL(text, "http://invite.local");
      return (url.searchParams.get(INVITE_PARAM) ?? "").trim().slice(0, MAX_CODE_LENGTH);
    } catch {
      return "";
    }
  }
  return text.slice(0, MAX_CODE_LENGTH);
}

/** The shareable signup link for an invite code. */
export function inviteLink(origin: string, code: string): string {
  return `${origin}/dashboard/admin?${INVITE_PARAM}=${encodeURIComponent(code)}`;
}
