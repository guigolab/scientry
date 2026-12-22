"use client"

import { useEffect, useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { UserPlus, UserPen, Key, Shield, Folder, Loader2, ShieldAlert } from "lucide-react"
import { createUser, updateUser, checkUserExists, fetchProjects, type User } from "@/lib/api"
import { useAuth } from "@/contexts/auth-context"
import { notify } from "@/lib/notify"
import { Checkbox } from "@/components/ui/checkbox"
import { mergeMemberships } from "@/lib/memberships"

const ROLE_HINTS: Record<string, string> = {
  admin: "Full system access",
  project_manager: "Manage project structure and membership",
  data_manager: "Create and edit records and files",
  researcher: "Read-only access to assigned projects",
}

const ADMIN_ROLES = ["admin", "project_manager", "data_manager", "researcher"] as const
// Matches the server: a PM may create/assign data managers and researchers (never admins).
const PM_ROLES = ["data_manager", "researcher"] as const


interface UserFormModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingUser: User | null
  onSuccess: () => void
}

export function UserFormModal({ open, onOpenChange, editingUser, onSuccess }: UserFormModalProps) {
  const { user: currentUser, checkAuth } = useAuth()
  const [formData, setFormData] = useState<User>({
    name: "",
    password: "",
    role: "project_manager",
    projects: [],
  })
  const [availableProjects, setAvailableProjects] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [loadingProjects, setLoadingProjects] = useState(false)
  const [nameExists, setNameExists] = useState(false)
  const [checkingName, setCheckingName] = useState(false)
  const [errors, setErrors] = useState<{ name?: string; password?: string }>({})

  const isEditing = !!editingUser
  // Defense in depth: the users page already hides the Edit action for a PM on an admin target,
  // but lock the form itself too in case it's ever reached another way.
  const isLockedForPm =
    currentUser?.role === "project_manager" && isEditing && editingUser?.role === "admin"
  // Project managers offer data_manager + researcher; admins all roles.
  // When editing, always list the user's current role so its radio is visible and checked.
  const baseRoles: readonly User["role"][] = currentUser?.role === "project_manager" ? PM_ROLES : ADMIN_ROLES
  const availableRoles =
    editingUser && !baseRoles.includes(editingUser.role) ? [...baseRoles, editingUser.role] : baseRoles
  
  // When editing, project managers cannot change role to admin
  const canChangeRole = (newRole: string) => {
    if (currentUser?.role === "project_manager" && newRole === "admin") {
      return false
    }
    return true
  }

  useEffect(() => {
    if (!open) return

    if (editingUser) {
      setFormData({
        name: editingUser.name,
        password: "",
        role: editingUser.role,
        projects: editingUser.projects || [],
      })
    } else {
      setFormData({
        name: "",
        password: "",
        role: currentUser?.role === "project_manager" ? "researcher" : "project_manager",
        projects: [],
      })
    }
    setNameExists(false)
    setCheckingName(false)
    setErrors({})
    void loadProjects()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hydrate when dialog opens
  }, [open, editingUser, currentUser?.role])

  const handleNameBlur = async () => {
    const name = formData.name.trim()
    if (isEditing || !name) return

    try {
      setCheckingName(true)
      const exists = await checkUserExists(name)
      setNameExists(exists)
      if (exists) {
        setErrors((prev) => ({ ...prev, name: "Username already taken" }))
      }
    } catch (error) {
      // Non-fatal: fall back to server-side validation on submit rather than blocking the user.
      console.error("Failed to check username availability:", error)
    } finally {
      setCheckingName(false)
    }
  }

  const loadProjects = async () => {
    if (!currentUser) return

    try {
      setLoadingProjects(true)
      const response = await fetchProjects(
        {
          limit: 10000,
          archived: false,
        },
        currentUser.role,
        currentUser.name
      )
      let projects = response.data.map((p) => p.project_id)
      
      // Project managers can only assign their own projects
      if (currentUser.role === "project_manager") {
        projects = projects.filter((projectId) => currentUser.projects?.includes(projectId))
      }
      
      setAvailableProjects(projects)
    } catch (error) {
      console.error("Failed to load projects:", error)
    } finally {
      setLoadingProjects(false)
    }
  }

  const validateForm = (): boolean => {
    const newErrors: { name?: string; password?: string } = {}

    if (!isEditing && !formData.name) {
      newErrors.name = "Name is mandatory"
    }

    if (!isEditing && nameExists) {
      newErrors.name = "User name already exists"
    }

    if (!isEditing && !formData.password) {
      newErrors.password = "Password is mandatory"
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async () => {
    if (isLockedForPm) return
    if (!validateForm()) return

    // Project managers cannot assign projects to admin users
    if (currentUser?.role === "project_manager" && formData.role === "admin") {
      setErrors({ password: "Project managers cannot assign projects to admin users" })
      return
    }

    try {
      setLoading(true)

      // For project managers, ensure only their projects are assigned
      let projectsToAssign = formData.projects || []
      if (currentUser?.role === "project_manager") {
        projectsToAssign = projectsToAssign.filter((projectId) =>
          currentUser.projects?.includes(projectId)
        )
      }

      if (isEditing) {
        // The server replaces the whole list: keep memberships this form does not show
        // (projects the PM does not manage, archived projects).
        projectsToAssign = mergeMemberships(editingUser.projects, formData.projects, availableProjects)
        // Update user - only send role and projects
        // Project managers cannot change role to admin
        const roleToAssign = currentUser?.role === "project_manager" && formData.role === "admin"
          ? editingUser.role
          : formData.role

        await updateUser(editingUser.name, {
          name: editingUser.name,
          role: roleToAssign,
          projects: projectsToAssign,
        })
        notify.success("User updated")
        // Editing your own account changes your role/projects: refresh the identity used for UI gating.
        if (editingUser.name === currentUser?.name) await checkAuth()
      } else {
        // Create user - send all fields including password
        // Project managers cannot create admin users
        const roleToAssign = currentUser?.role === "project_manager" && formData.role === "admin"
          ? "researcher"
          : formData.role

        await createUser({
          ...formData,
          role: roleToAssign,
          projects: projectsToAssign,
        })
        notify.success("User created")
      }

      onSuccess()
      onOpenChange(false)
    } catch (error) {
      notify.error(error)
    } finally {
      setLoading(false)
    }
  }

  const toggleProject = (projectId: string) => {
    setFormData((prev) => ({
      ...prev,
      projects: prev.projects?.includes(projectId)
        ? prev.projects.filter((p) => p !== projectId)
        : [...(prev.projects || []), projectId],
    }))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10">
                {isEditing ? <UserPen className="size-7 text-primary" /> : <UserPlus className="size-7 text-primary" />}
              </div>
            <div>
              <DialogTitle>{isEditing ? `Updating ${editingUser?.name}` : "User Form"}</DialogTitle>
              <DialogDescription>
                {isEditing ? "Update user information" : "Create a new user account"}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {isLockedForPm && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" />
            <span>
              Project managers cannot edit admin accounts. Ask an administrator to make this
              change.
            </span>
          </div>
        )}

        <div className={`space-y-4 ${isLockedForPm ? "pointer-events-none opacity-50" : ""}`}>
          {/* Credentials Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Key className="size-4 text-primary" />
                <CardTitle className="text-base">Credentials</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {!isEditing && (
                <div className="space-y-2">
                  <Label htmlFor="name">Username</Label>
                  <Input
                    id="name"
                    placeholder="Enter username"
                    value={formData.name}
                    onChange={(e) => {
                      setFormData((prev) => ({ ...prev, name: e.target.value }))
                      setNameExists(false)
                      setErrors((prev) => ({ ...prev, name: undefined }))
                    }}
                    onBlur={handleNameBlur}
                    className={errors.name ? "border-destructive" : ""}
                  />
                  {checkingName && (
                    <p className="text-sm text-muted-foreground">Checking availability…</p>
                  )}
                  {errors.name && <p className="text-sm text-destructive">{errors.name}</p>}
                </div>
              )}
              {!isEditing && (
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="Enter password"
                    value={formData.password}
                    onChange={(e) => {
                      setFormData((prev) => ({ ...prev, password: e.target.value }))
                      setErrors((prev) => ({ ...prev, password: undefined }))
                    }}
                    className={errors.password ? "border-destructive" : ""}
                  />
                  {errors.password && <p className="text-sm text-destructive">{errors.password}</p>}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Role Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Shield className="size-4 text-primary" />
                <CardTitle className="text-base">Role</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <RadioGroup
                value={formData.role}
                onValueChange={(value) => {
                  if (canChangeRole(value)) {
                    setFormData((prev) => ({ ...prev, role: value as User["role"] }))
                  }
                }}
              >
                {availableRoles.map((role) => {
                  const disabled = !canChangeRole(role)
                  return (
                    <div key={role} className="flex items-start space-x-2 py-1">
                      <RadioGroupItem
                        value={role}
                        id={`role-${role}`}
                        disabled={disabled}
                        className="mt-1"
                      />
                      <Label
                        htmlFor={`role-${role}`}
                        className={`cursor-pointer font-normal ${disabled ? "text-muted-foreground opacity-50" : ""}`}
                      >
                        <span className="block">
                          {role
                            .split("_")
                            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
                            .join(" ")}
                          {disabled && " (not allowed)"}
                        </span>
                        {ROLE_HINTS[role] && (
                          <span className="block text-xs text-muted-foreground font-normal">
                            {ROLE_HINTS[role]}
                          </span>
                        )}
                      </Label>
                    </div>
                  )
                })}
              </RadioGroup>
              {currentUser?.role === "project_manager" && (
                <p className="text-xs text-muted-foreground mt-2">
                  Project managers cannot create or assign admin users
                </p>
              )}
            </CardContent>
          </Card>

          {/* Projects Card */}
          {formData.role !== "admin" && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Folder className="size-4 text-primary" />
                  <CardTitle className="text-base">Project Access</CardTitle>
                </div>
                {currentUser?.role === "project_manager" && (
                  <p className="text-xs text-muted-foreground mt-1">
                    You can only assign projects you have access to
                  </p>
                )}
              </CardHeader>
              <CardContent>
                {loadingProjects ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="size-6 animate-spin text-muted-foreground" />
                  </div>
                ) : availableProjects.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {currentUser?.role === "project_manager"
                      ? "No projects available to assign"
                      : "No projects available"}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto">
                    {availableProjects.map((projectId) => (
                      <div key={projectId} className="flex items-center space-x-2">
                        <Checkbox
                          id={`project-${projectId}`}
                          checked={formData.projects?.includes(projectId) || false}
                          onCheckedChange={() => toggleProject(projectId)}
                        />
                        <Label htmlFor={`project-${projectId}`} className="cursor-pointer font-normal text-sm">
                          {projectId}
                        </Label>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={loading || isLockedForPm}>
            {loading ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                {isEditing ? "Updating..." : "Creating..."}
              </>
            ) : isEditing ? (
              "Update User"
            ) : (
              "Create User"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
