import { describe, expect, it } from "vitest"
import type { User } from "@/types"
import {
  userCanAccessProject,
  userCanCreateProject,
  userCanDeleteUsers,
  userCanEditData,
  userCanEditProject,
  userCanManageUsers,
  userIsAdmin,
  userIsDataManager,
  userIsProjectManager,
  userIsResearcher,
} from "@/lib/permissions"
import { resolveQuickActionKeys } from "@/lib/quick-actions"

function user(partial: Partial<User> & Pick<User, "role">): User {
  return {
    name: partial.name ?? "test",
    password: "",
    role: partial.role,
    projects: partial.projects ?? [],
  }
}

const PROJECT = "demo_v1"

describe("lib/permissions — role matrix", () => {
  const admin = user({ role: "admin", projects: [] })
  const pm = user({ role: "project_manager", projects: [PROJECT] })
  const pmOut = user({ role: "project_manager", projects: ["other_v1"] })
  const dm = user({ role: "data_manager", projects: [PROJECT] })
  const researcher = user({ role: "researcher", projects: [PROJECT] })

  it("classifies roles", () => {
    expect(userIsAdmin(admin)).toBe(true)
    expect(userIsProjectManager(pm)).toBe(true)
    expect(userIsDataManager(dm)).toBe(true)
    expect(userIsResearcher(researcher)).toBe(true)
  })

  it("admin can manage users, create projects, edit any project/data", () => {
    expect(userCanManageUsers(admin)).toBe(true)
    expect(userCanDeleteUsers(admin)).toBe(true)
    expect(userCanCreateProject(admin)).toBe(true)
    expect(userCanAccessProject(admin, PROJECT)).toBe(true)
    expect(userCanEditProject(admin, PROJECT)).toBe(true)
    expect(userCanEditData(admin, PROJECT)).toBe(true)
  })

  it("project_manager: users + project/data edit only for membership", () => {
    expect(userCanManageUsers(pm)).toBe(true)
    expect(userCanDeleteUsers(pm)).toBe(false)
    expect(userCanCreateProject(pm)).toBe(true)
    expect(userCanEditProject(pm, PROJECT)).toBe(true)
    expect(userCanEditData(pm, PROJECT)).toBe(true)
    expect(userCanEditProject(pmOut, PROJECT)).toBe(false)
    expect(userCanEditData(pmOut, PROJECT)).toBe(false)
  })

  it("data_manager: data edit for membership, no project/user management", () => {
    expect(userCanManageUsers(dm)).toBe(false)
    expect(userCanCreateProject(dm)).toBe(false)
    expect(userCanEditProject(dm, PROJECT)).toBe(false)
    expect(userCanEditData(dm, PROJECT)).toBe(true)
    expect(userCanAccessProject(dm, PROJECT)).toBe(true)
  })

  it("researcher: access only — no write capabilities", () => {
    expect(userCanManageUsers(researcher)).toBe(false)
    expect(userCanCreateProject(researcher)).toBe(false)
    expect(userCanEditProject(researcher, PROJECT)).toBe(false)
    expect(userCanEditData(researcher, PROJECT)).toBe(false)
    expect(userCanAccessProject(researcher, PROJECT)).toBe(true)
  })
})

describe("resolveQuickActionKeys — write affordance gating", () => {
  it("researcher with project+model scope sees no QuickActions", () => {
    expect(
      resolveQuickActionKeys({
        canCreateProject: false,
        canEditProjectForScope: false,
        canEditDataForScope: false,
        hasProjectScope: true,
        hasModelScope: true,
      })
    ).toEqual([])
  })

  it("data_manager on a model sees data actions only", () => {
    expect(
      resolveQuickActionKeys({
        canCreateProject: false,
        canEditProjectForScope: false,
        canEditDataForScope: true,
        hasProjectScope: true,
        hasModelScope: true,
      })
    ).toEqual([
      "new-record",
      "import-tsv",
      "upload-images",
      "upload-protocol",
    ])
  })

  it("project_manager on project (no model) sees project + model create", () => {
    expect(
      resolveQuickActionKeys({
        canCreateProject: true,
        canEditProjectForScope: true,
        canEditDataForScope: true,
        hasProjectScope: true,
        hasModelScope: false,
      })
    ).toEqual(["new-project", "new-model"])
  })

  it("admin on model scope sees the full menu", () => {
    expect(
      resolveQuickActionKeys({
        canCreateProject: true,
        canEditProjectForScope: true,
        canEditDataForScope: true,
        hasProjectScope: true,
        hasModelScope: true,
      })
    ).toEqual([
      "new-project",
      "new-model",
      "new-record",
      "import-tsv",
      "upload-images",
      "upload-protocol",
    ])
  })

  it("dashboard (no project scope): only New Project when allowed", () => {
    expect(
      resolveQuickActionKeys({
        canCreateProject: true,
        canEditProjectForScope: false,
        canEditDataForScope: false,
        hasProjectScope: false,
        hasModelScope: false,
      })
    ).toEqual(["new-project"])
  })
})
