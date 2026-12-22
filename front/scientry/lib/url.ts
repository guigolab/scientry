/** Decode a route param without throwing on malformed input. */
export function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/**
 * Normalise a route param (which may or may not already be percent-encoded depending on the
 * Next.js entry point) into exactly one level of encoding for use in an href.
 * For raw names that come from API data use `encodeURIComponent` directly.
 */
export function seg(value: string): string {
  return encodeURIComponent(safeDecode(value))
}
