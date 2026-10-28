/** Brand names that mean "not filled in yet" (seed placeholder, onboarding skipped). */
const PLACEHOLDER_BRAND_NAMES = new Set(["your brand", "brand name", "untitled"]);

/** The brand name to show to the user, or undefined when it is blank or still a placeholder. */
export function usableBrandName(name: string | null | undefined): string | undefined {
  const trimmed = name?.trim();
  if (!trimmed || PLACEHOLDER_BRAND_NAMES.has(trimmed.toLowerCase())) return undefined;
  return trimmed;
}
