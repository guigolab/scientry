import type { User } from "@/types"

/** Pure helpers — usable outside React (tests, middleware-adjacent logic). */

export function userIsAdmin(user: User | null | undefined): boolean {
  return user?.role === "admin"
}

export function userIsProjectManager(user: User | null | undefined): boolean {
  return user?.role === "project_manager"
}

export function userIsDataManager(user: User | null | undefined): boolean {
  return user?.role === "data_manager"
}

export function userIsResearcher(user: User | null | undefined): boolean {
  return user?.role === "researcher"
}

/** Admin or project_manager — matches middleware editAccessRoutes / create project. */
export function userCanManageUsers(user: User | null | undefined): boolean {
  return user?.role === "admin" || user?.role === "project_manager"
}

export function userCanCreateProject(user: User | null | undefined): boolean {
  return userCanManageUsers(user)
}

export function userCanDeleteUsers(user: User | null | undefined): boolean {
  return user?.role === "admin"
}

/** Mirrors project_access_required. */
export function userCanAccessProject(
  user: User | null | undefined,
  projectId: string
): boolean {
  if (!user) return false
  if (user.role === "admin") return true
  return user.projects.includes(projectId)
}

/** Mirrors project_edit_access_required: admin OR (project_manager AND membership). */
export function userCanEditProject(
  user: User | null | undefined,
  projectId: string
): boolean {
  if (!user) return false
  if (user.role === "admin") return true
  if (user.role === "project_manager") {
    return user.projects.includes(projectId)
  }
  return false
}

/**
 * Mirrors project_data_edit_access_required:
 * admin OR ((project_manager OR data_manager) AND membership).
 */
export function userCanEditData(
  user: User | null | undefined,
  projectId: string
): boolean {
  if (!user) return false
  if (user.role === "admin") return true
  if (user.role === "project_manager" || user.role === "data_manager") {
    return user.projects.includes(projectId)
  }
  return false
}

export function formatRoleLabel(role: string | undefined): string {
  if (!role) return ""
  return role
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}

export function userInitials(name: string | undefined): string {
  if (!name?.trim()) return "?"
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}
