"use client"

import { useAuth } from "@/contexts/auth-context"
import {
  userIsAdmin,
  userIsProjectManager,
  userIsDataManager,
  userIsResearcher,
  userCanDeleteUsers,
  userCanManageUsers,
  userCanCreateProject,
  userCanAccessProject,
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
    user,
    isAdmin: userIsAdmin(user),
    isProjectManager: userIsProjectManager(user),
    isDataManager: userIsDataManager(user),
    isResearcher: userIsResearcher(user),
    canDeleteUsers: userCanDeleteUsers(user),
    canManageUsers: userCanManageUsers(user),
    canCreateProject: userCanCreateProject(user),
    canAccessProject: (projectId: string) => userCanAccessProject(user, projectId),
    canEditProject: (projectId: string) => userCanEditProject(user, projectId),
    canEditData: (projectId: string) => userCanEditData(user, projectId),
  }
}
