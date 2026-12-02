// Initials for avatar fallbacks, from a name or a handle ("@jane.doe" -> "JD").
// Tested in tests/initials.test.ts.

/** Up to two initials, upper-cased; "?" when there is nothing to use. */
export function initials(name: string): string {
  const clean = name.replace(/^@/, "").replace(/[._-]+/g, " ").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? "?").concat(parts[1]?.[0] ?? "").toUpperCase();
}

/** An image URL worth rendering: blank or whitespace-only means "no image" (show the fallback). */
export function imageSrc(url: string | null | undefined): string | undefined {
  return url && url.trim() ? url : undefined;
}
