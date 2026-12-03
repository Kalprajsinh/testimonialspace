export const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || "https://testimonialspace-63bp.vercel.app";

/**
 * Normalizes an organization logo string (raw base64, data URI, or URL)
 * and returns null when empty so callers can render an initials fallback.
 */
export function getLogoSrc(logo?: string | null): string | null {
  if (!logo) return null;
  const trimmed = logo.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("data:") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://")
  ) {
    return trimmed;
  }
  return `data:image/png;base64,${trimmed}`;
}
