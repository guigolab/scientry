/**
 * The server replaces a user's whole `projects` list on PUT. The form only lists `visible` projects
 * (the editor's own, non-archived ones), so memberships outside that list must be carried over
 * untouched or the edit would silently revoke them.
 */
export function mergeMemberships(original: string[] = [], selected: string[] = [], visible: string[] = []): string[] {
  const hidden = original.filter((p) => !visible.includes(p))
  return [...new Set([...hidden, ...selected.filter((p) => visible.includes(p))])]
}
