import type { Dictionary } from "./dictionaries";
import { fmt } from "./format";

type ServerKey = keyof Dictionary["server"];
type Rule = { key: ServerKey; exact: string } | { key: ServerKey; pattern: RegExp };

/**
 * Fixed messages the Convex functions send (ConvexError text, publish failures,
 * sync notices). The server keeps its own wording; the client shows the
 * dictionary version. Named groups fill the `{placeholders}`.
 */
const RULES: Rule[] = [
  { key: "notAdmin", exact: "Harus login sebagai admin." },
  { key: "setupKeyWrong", exact: "Setup key salah." },
  { key: "signupClosed", exact: "Pendaftaran admin sudah ditutup." },
  { key: "itemNotFound", exact: "Item not found." },
  { key: "itemGone", exact: "Item no longer exists." },
  { key: "accountNotFound", exact: "Account not found." },
  { key: "igAccountNotFound", exact: "Instagram account not found." },
  { key: "threadsAccountNotFound", exact: "Threads account not found." },
  { key: "useConnect", exact: "Use Connect to link an account via OAuth." },
  { key: "publishingNow", exact: "This item is publishing right now." },
  { key: "publishingNowRetry", exact: "This item is publishing right now. Try again in a moment." },
  { key: "alreadyPublished", exact: "This item is already published." },
  { key: "alreadyLive", exact: "This post is already live on the platform. Duplicate it to post again." },
  { key: "autoStatus", exact: "That status is set automatically while publishing." },
  { key: "pickTimeFirst", exact: "Pick a publish time first (Studio → Schedule)." },
  { key: "pickFutureTime", exact: "Pick a time in the future." },
  { key: "rangeTooLong", exact: "Pick a shorter date range." },
  { key: "newItemStage", exact: "New items start as drafts. Schedule or publish them from Studio." },
  { key: "onlyUnschedule", exact: "Only scheduled or failed items can be unscheduled." },
  { key: "nothingToPublish", exact: "Nothing to publish: the item is not due or is already being published." },
  { key: "ambiguousConfirm", exact: "This post may already be live. Check the account on the platform, then confirm to publish it again." },
  { key: "ambiguousLocked", exact: "Cadence could not confirm whether this was posted. Check the account: if it is live, mark it published; otherwise retry or reschedule and confirm." },
  { key: "interrupted", exact: "Publishing was interrupted before it finished. Check the account on the platform to make sure it was not posted, then retry." },
  { key: "mediaMissing", exact: "Some attached media could not be found. Re-attach it in Studio." },
  { key: "igOneImage", exact: "An Instagram post needs exactly one image (use carousel for several)." },
  { key: "igNeedsImage", exact: "Instagram posts need at least one image." },
  { key: "threadsOneImage", exact: "Threads publishing supports one image per post." },
  { key: "threadsNeedsContent", exact: "A Threads post needs text or an image." },
  { key: "addTextOrImage", exact: "Add text or an image first." },
  { key: "unexpectedPublish", exact: "Unexpected publishing error." },
  { key: "unexpectedInstagram", exact: "Unexpected error talking to Instagram." },
  { key: "unexpectedThreads", exact: "Unexpected error talking to Threads." },
  { key: "unexpectedMeta", exact: "Unexpected error talking to Meta." },
  { key: "igPermissionsDeclined", exact: "Cadence needs permission to publish to your Instagram account. Connect again and allow every permission Meta asks for, including publishing." },
  { key: "igNoSelection", exact: "Meta did not share any Facebook Page or Instagram account with Cadence. Connect again and pick your Page and Instagram account in the Meta dialog." },
  { key: "igNotLinked", exact: "None of the Facebook Pages you shared has an Instagram professional account linked. Link your Instagram account to the Page, then connect again." },
  { key: "igNotConfigured", exact: "Instagram not connected. Add META_APP_ID / META_APP_SECRET on the Convex deployment first." },
  { key: "threadsNotConfigured", exact: "Threads not connected. Add THREADS_APP_ID / THREADS_APP_SECRET on the Convex deployment first." },
  { key: "aiNotConfigured", exact: "AI is not configured. Set ANTHROPIC_API_KEY on the Convex deployment." },
  { key: "embeddingsNotConfigured", exact: "Embeddings not configured. Set OPENAI_API_KEY (or VOYAGE_API_KEY) on the Convex deployment to enable retrieval." },
  { key: "enterMessage", exact: "Please enter a message." },
  { key: "tokenNoKey", exact: "Stored token is encrypted but TOKEN_ENCRYPTION_KEY is not set. Restore the key or reconnect the account." },
  { key: "redirectUri", exact: "Unexpected redirect URI. It must be this app's OAuth callback route." },
  { key: "googleNotConfigured", exact: "Google Photos is not set up. Add GOOGLE_PHOTOS_CLIENT_ID / GOOGLE_PHOTOS_CLIENT_SECRET on the Convex deployment first." },
  { key: "googleKeyRequired", exact: "Set TOKEN_ENCRYPTION_KEY on the server before connecting Google Photos." },
  { key: "googleNotConnected", exact: "Google Photos is not connected. Connect it first." },
  { key: "googleReconnect", exact: "Google Photos access has expired or was revoked. Connect Google Photos again." },
  { key: "googleMisconfigured", exact: "Google is not configured correctly. Check GOOGLE_PHOTOS_CLIENT_ID / GOOGLE_PHOTOS_CLIENT_SECRET on the Convex deployment." },
  { key: "googleScopeMissing", exact: "Cadence needs access to the photos you pick. Connect Google Photos again and allow that access." },
  { key: "googlePickerTimeout", exact: "The Google Photos selection timed out. Open the picker again." },
  { key: "googlePickerNotReady", exact: "Finish picking photos in Google Photos first." },
  { key: "unexpectedGoogle", exact: "Unexpected error talking to Google." },
  { key: "googleRequestFailed", pattern: /^Google request failed \((?<detail>[^()]+)\)\.$/ },
  { key: "forbidden", exact: "Your role does not allow this." },
  { key: "ownerRoleLocked", exact: "The owner's role cannot be changed. Transfer ownership instead." },
  { key: "ownerRemove", exact: "The owner cannot be removed." },
  { key: "selfChange", exact: "You cannot change your own role or remove yourself." },
  { key: "memberNotFound", exact: "Member not found." },
  { key: "inviteInvalid", exact: "This invite is invalid or has expired." },
  { key: "inviteEmailMismatch", exact: "This invite is for a different email address." },
  { key: "invalidEmail", exact: "Enter a valid email address." },
  { key: "alreadyMember", exact: "That email already belongs to a member." },
  { key: "inviteReplaceForbidden", exact: "This email already has a pending invite you can't revoke. Ask an owner to revoke it first." },
  { key: "passwordWrong", exact: "Current password is incorrect." },
  { key: "passwordLength", exact: "Use a new password of 8 to 128 characters." },
  { key: "passwordSame", exact: "Choose a password different from the current one." },
  { key: "tooManyAttempts", exact: "Too many attempts. Try again later." },
  { key: "noPassword", exact: "This account has no password sign-in." },
  { key: "nameInvalid", exact: "Enter a name of 1 to 80 characters." },
  { key: "sessionNotFound", exact: "Session not found." },
  { key: "sessionCurrent", exact: "Use Sign out to end this session." },
  { key: "noConnectedAccount", pattern: /^No connected (?<platform>Instagram|Threads) account\. Connect one from Accounts\.$/ },
  { key: "postedNotRecorded", pattern: /^Posted on (?<platform>Instagram|Threads) but Cadence could not record it\. Check the account before retrying\.$/ },
  { key: "tokenExpired", pattern: /^(?<platform>Instagram|Threads) token expired\. Reconnect the account\.$/ },
  { key: "accountIdMissing", pattern: /^(?<platform>Instagram|Threads) account id is missing\. Reconnect the account\.$/ },
  { key: "notConnected", pattern: /^(?<platform>Instagram|Threads) is not connected\. Connect it from Accounts\.$/ },
  { key: "carouselCount", pattern: /^An Instagram carousel needs (?<min>\d+)-(?<max>\d+) images\.$/ },
  { key: "carouselCountShort", pattern: /^Carousels need (?<min>\d+)-(?<max>\d+) images\.$/ },
  { key: "igJpegOnly", pattern: /^Instagram only accepts JPEG images\. Replace image (?<positions>\d+(?:, \d+)*)\.$/ },
  { key: "captionTooLong", pattern: /^Caption is over (?<limit>\d+) characters\.$/ },
  { key: "tooManyHashtags", pattern: /^Caption has more than (?<limit>\d+) hashtags\.$/ },
  { key: "tooManyMentions", pattern: /^Caption has more than (?<limit>\d+) mentions\.$/ },
  { key: "tooManyLinks", pattern: /^Text has more than (?<limit>\d+) links\.$/ },
  { key: "captionTooLongIg", pattern: /^Caption is over Instagram's (?<limit>\d+)-character limit\.$/ },
  { key: "textTooLong", pattern: /^Text is over (?<limit>\d+) characters\.$/ },
  { key: "textTooLongThreads", pattern: /^Text is over Threads' (?<limit>\d+)-character limit\.$/ },
  { key: "formatUnsupportedIg", pattern: /^Publishing (?<format>\w+)s to Instagram is not supported yet\. Use a post or carousel\.$/ },
  { key: "formatUnsupportedThreads", pattern: /^Publishing (?<format>\w+)s to Threads is not supported\. Use a post or thread\.$/ },
  { key: "messageTooLong", pattern: /^Message is too long \(max (?<max>\d+) characters\)\. Please shorten it\.$/ },
  { key: "tooManyAi", pattern: /^Too many AI requests\. Please try again in about (?<wait>.+)\.$/ },
  { key: "threadsSyncFailed", pattern: /^Threads sync failed: (?<detail>.+)$/ },
  { key: "backupNotCadence", exact: "This file is not a Cadence backup." },
  { key: "backupTooLarge", pattern: /^This backup is too large to restore \(more than (?<max>\d+) rows\)\.$/ },
  { key: "backupBadRow", pattern: /^This backup has an invalid row in (?<table>\w+) \(row (?<row>\d+)\)\.$/ },
  { key: "unknownModel", exact: "Pick one of the listed models." },
  { key: "temperatureRange", exact: "Temperature must be between 0 and 1." },
  { key: "webhookUrlInvalid", exact: "Enter a full webhook URL." },
  { key: "webhookUrlHttps", exact: "Webhook URLs must start with https://." },
  { key: "webhookUrlCredentials", exact: "Remove the user name and password from the webhook URL." },
  { key: "webhookUrlPrivate", exact: "Webhook URLs can't point to a private or local address." },
  { key: "webhookUrlPort", exact: "Webhook URLs must use the standard HTTPS port (443)." },
  { key: "webhookEventsRequired", exact: "Pick at least one event." },
  { key: "webhookDescriptionLong", exact: "Keep the description under 200 characters." },
  { key: "webhookLimit", exact: "You can add up to 20 webhooks." },
  { key: "webhookKeyMissing", exact: "Set TOKEN_ENCRYPTION_KEY on the server before adding webhooks." },
  { key: "webhookNotFound", exact: "Webhook not found." },
  { key: "deliveryNotFound", exact: "Delivery not found." },
  { key: "deliveryNotFailed", exact: "Only failed deliveries can be sent again." },
  { key: "webhookDeleted", exact: "The webhook was deleted." },
  { key: "webhookTurnedOff", exact: "The webhook is turned off." },
  { key: "webhookSecretUnreadable", exact: "The signing secret can't be read. Rotate it." },
  { key: "webhookTimeout", pattern: /^No response within (?<seconds>\d+) seconds\.$/ },
  { key: "webhookRedirect", pattern: /^Redirect \(HTTP (?<status>\d{3})\) not followed\.$/ },
  { key: "webhookRedirected", exact: "The reply came through a redirect, which is not followed." },
  { key: "webhookRequestFailed", exact: "Request failed." },
  { key: "unknownTour", exact: "That tour does not exist." },
  { key: "unknownArticle", exact: "That help article does not exist." },
  { key: "webhookAutoPaused", pattern: /^Turned off after (?<count>\d+) failed attempts in a row\.$/ },
];

/** The dictionary key and placeholder values for a known server message, or null. */
export function matchServerMessage(message: string): { key: ServerKey; values: Record<string, string> } | null {
  const text = message.trim();
  for (const rule of RULES) {
    if ("exact" in rule) {
      if (rule.exact === text) return { key: rule.key, values: {} };
      continue;
    }
    const match = rule.pattern.exec(text);
    if (match) return { key: rule.key, values: match.groups ?? {} };
  }
  return null;
}

/**
 * The message in the active language when it is a known server message;
 * otherwise the original text (for example a raw error from Meta's API).
 */
export function translateServerMessage(message: string, t: Dictionary): string {
  const hit = matchServerMessage(message);
  return hit ? fmt(t.server[hit.key], hit.values) : message;
}
