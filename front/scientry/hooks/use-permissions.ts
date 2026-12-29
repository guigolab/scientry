"use client"

import { useAuth } from "@/contexts/auth-context"
import {
  userIsAdmin,
  userIsProjectManager,
  userIsResearcher,
  userCanManageUsers,
  userCanCreateProject,
  userCanEditProject,
  userCanEditData,
} from "@/lib/permissions"

/**
 * Capability derivation from the authenticated user.
 * Project-scoped checks take an explicit projectId (or use ProjectContext).
 */
export function usePermissions() {
  const { user } = useAuth()

  return {
    isAdmin: userIsAdmin(user),
    isProjectManager: userIsProjectManager(user),
    isResearcher: userIsResearcher(user),
    canManageUsers: userCanManageUsers(user),
    canCreateProject: userCanCreateProject(user),
    canEditProject: (projectId: string) => userCanEditProject(user, projectId),
    canEditData: (projectId: string) => userCanEditData(user, projectId),
  }
}
