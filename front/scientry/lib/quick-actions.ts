/**
 * Pure QuickActions visibility — mirrors `components/quick-actions.tsx` gating.
 * Kept free of React so role-matrix tests can assert without mounting the UI.
 */

export type QuickActionKey =
  | "new-project"
  | "new-model"
  | "new-record"
  | "import-tsv"
  | "upload-images"
  | "upload-protocol"

export type QuickActionVisibilityInput = {
  canCreateProject: boolean
  /** Result of `canEditProject(projectId)` when `projectId` is in scope. */
  canEditProjectForScope: boolean
  /** Result of `canEditData(projectId)` when `projectId` is in scope. */
  canEditDataForScope: boolean
  hasProjectScope: boolean
  hasModelScope: boolean
}

/**
 * Returns the ordered list of QuickAction keys that should appear for the given
 * capability snapshot. Researchers with no create/edit rights get `[]` (component
 * renders `null`).
 */
export function resolveQuickActionKeys(
  input: QuickActionVisibilityInput
): QuickActionKey[] {
  const keys: QuickActionKey[] = []

  if (input.canCreateProject) {
    keys.push("new-project")
  }

  if (input.hasProjectScope && input.canEditProjectForScope) {
    keys.push("new-model")
  }

  if (
    input.hasProjectScope &&
    input.hasModelScope &&
    input.canEditDataForScope
  ) {
    keys.push("new-record", "import-tsv", "upload-images", "upload-protocol")
  }

  return keys
}
