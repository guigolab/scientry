/**
 * Turn a snake_case / camelCase field key into a short human label for display.
 * Raw keys stay available as secondary text (TSV, filters, API).
 */
export function humanizeKey(key: string): string {
  if (!key) return ""
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
  if (!spaced) return key
  return spaced
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ")
}
