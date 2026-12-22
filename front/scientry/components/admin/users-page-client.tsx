"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import { PageHeader } from "@/components/page-header"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Search, UserPlus, Edit, Trash2, ChevronLeft, ChevronRight } from "lucide-react"
import { useAuth } from "@/contexts/auth-context"
import { getUsers, deleteUser, type User } from "@/lib/api"
import { UserFormModal } from "@/components/modals/user-form-modal"
import { useRegisterShortcuts } from "@/components/keyboard-shortcuts-provider"
import { EmptyState } from "@/components/empty-state"
import { notify } from "@/lib/notify"
import { formatRoleLabel } from "@/lib/permissions"
import { TableSkeleton } from "@/components/skeletons/layout-skeletons"

const LIMIT = 10

// Role is identity, not severity: no destructive (red) badge for admins.
function getRoleColor(role: string): "default" | "secondary" | "outline" {
  if (role === "admin") return "default"
  if (role === "project_manager") return "secondary"
  return "outline"
}

interface UsersPageClientProps {
  /** Server-fetched first page (see `app/admin/users/page.tsx`) — seeds initial state so the
   * table renders immediately instead of a "Loading..." row on first paint. */
  initialUsers: User[]
  initialTotal: number
}

export function UsersPageClient({ initialUsers, initialTotal }: UsersPageClientProps) {
  const { user } = useAuth()
  const searchInputRef = useRef<HTMLInputElement>(null)
  const [users, setUsers] = useState<User[]>(initialUsers)
  const [total, setTotal] = useState(initialTotal)
  const [loading, setLoading] = useState(false)
  const [searchInput, setSearchInput] = useState("")
  const [searchFilter, setSearchFilter] = useState("")
  const [currentPage, setCurrentPage] = useState(1)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [userToDelete, setUserToDelete] = useState<string | null>(null)
  const [userFormOpen, setUserFormOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  // Bumped to force a reload with the *current* page/filter (no stale closures).
  const [reloadTick, setReloadTick] = useState(0)
  const requestIdRef = useRef(0)

  useRegisterShortcuts({
    focusSearch: () => searchInputRef.current?.focus(),
    createNew:
      user?.role === "admin" || user?.role === "project_manager"
        ? () => {
            setEditingUser(null)
            setUserFormOpen(true)
          }
        : undefined,
    labels: {
      focusSearch: "Focus user search",
      createNew: "Add user",
    },
  })

  // The very first `loadUsers()` call (once `useAuth()` resolves, with default page/filter)
  // would just re-fetch what the server component already fetched — skip it once.
  const skipNextLoadRef = useRef(initialUsers.length > 0 || initialTotal > 0)

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchFilter(searchInput)
      setCurrentPage(1) // Reset to first page on search
    }, 300)

    return () => clearTimeout(timer)
  }, [searchInput])

  const loadUsers = useCallback(async () => {
    if (!user) return

    if (skipNextLoadRef.current) {
      skipNextLoadRef.current = false
      return
    }

    const requestId = ++requestIdRef.current
    try {
      setLoading(true)
      const offset = (currentPage - 1) * LIMIT

      const response = await getUsers({
        offset,
        limit: LIMIT,
        filter: searchFilter || undefined,
      })

      if (requestId !== requestIdRef.current) return
      setUsers(response.data)
      setTotal(response.total)
    } catch (error) {
      if (requestId === requestIdRef.current) notify.error(error)
    } finally {
      if (requestId === requestIdRef.current) setLoading(false)
    }
    // reloadTick is intentionally a dependency: bumping it re-creates this callback and re-runs the effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, currentPage, searchFilter, reloadTick])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  const handleDeleteClick = (userName: string) => {
    setUserToDelete(userName)
    setDeleteDialogOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!userToDelete) return

    try {
      await deleteUser(userToDelete)
      setDeleteDialogOpen(false)
      setUserToDelete(null)
      setSearchInput("")
      setSearchFilter("")
      setCurrentPage(1)
      skipNextLoadRef.current = false
      setReloadTick((t) => t + 1)
    } catch (error) {
      notify.error(error)
    }
  }

  const handleEditClick = (userData: User) => {
    setEditingUser(userData)
    setUserFormOpen(true)
  }

  const handleCreateClick = () => {
    setEditingUser(null)
    setUserFormOpen(true)
  }

  const handleUserFormClose = () => {
    setUserFormOpen(false)
    setEditingUser(null)
    skipNextLoadRef.current = false
    setReloadTick((t) => t + 1)
  }

  const totalPages = Math.ceil(total / LIMIT)

  // Permission checks
  const canDelete = (targetUser: User) => {
    // Only admins can delete
    if (user?.role !== "admin") return false
    // Admins cannot delete their own account
    if (user.name === targetUser.name) return false
    return true
  }

  const canEdit = (targetUser: User) => {
    // Admins can edit all accounts
    if (user?.role === "admin") return true
    // Project managers can edit non-admin users
    if (user?.role === "project_manager" && targetUser.role !== "admin") return true
    return false
  }

  const canCreate = () => {
    // Both admin and project_manager can create users
    return user?.role === "admin" || user?.role === "project_manager"
  }

  if (!user) {
    return (
      <>
        <PageHeader title="User Management" />
        <div className="p-4 lg:p-6">
          <TableSkeleton rows={8} />
        </div>
      </>
    )
  }

  // Check if user has access to this page
  if (user.role !== "admin" && user.role !== "project_manager") {
    return (
      <>
        <PageHeader title="User Management" />
        <div className="p-4 lg:p-6">
          <EmptyState
            variant="no-permission"
            title="You don't have access to user management"
            description="Only administrators and project managers can manage users."
          />
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="User Management"
        description="Manage team members and permissions"
        actions={
          canCreate() ? (
            <Button size="sm" className="gap-2" onClick={handleCreateClick}>
              <UserPlus className="size-4" />
              Add User
            </Button>
          ) : undefined
        }
      />

          <div className="flex flex-col gap-6 p-4 lg:p-6">
            {/* Search */}
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                ref={searchInputRef}
                placeholder="Search by name..."
                className="pl-9"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Search users"
              />
            </div>

            {/* Users Table */}
            {loading ? (
              <TableSkeleton rows={8} />
            ) : (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Projects</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="p-0">
                          {searchFilter ? (
                            <EmptyState
                              variant="no-results"
                              title="No users match your search"
                              description={`Nothing found for "${searchFilter}".`}
                              primaryAction={{
                                label: "Clear search",
                                onClick: () => {
                                  setSearchInput("")
                                  setSearchFilter("")
                                },
                              }}
                              className="m-4 border-0 bg-transparent"
                            />
                          ) : (
                            <EmptyState
                              variant="no-data"
                              title="No users yet"
                              description="Add a user to grant access to Scientry."
                              primaryAction={{
                                label: "Add user",
                                onClick: handleCreateClick,
                              }}
                              className="m-4 border-0 bg-transparent"
                            />
                          )}
                        </TableCell>
                      </TableRow>
                    ) : (
                      users.map((userData) => (
                        <TableRow key={userData.name}>
                          <TableCell>
                            <span className="font-semibold">{userData.name}</span>
                          </TableCell>
                          <TableCell>
                            <Badge variant={getRoleColor(userData.role)}>{formatRoleLabel(userData.role)}</Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1 max-w-[300px]">
                              {userData.projects?.slice(0, 3).map((project) => (
                                <Badge key={project} variant="secondary" className="text-xs">
                                  {project}
                                </Badge>
                              ))}
                              {userData.projects && userData.projects.length > 3 && (
                                <Badge variant="outline" className="text-xs">
                                  +{userData.projects.length - 3}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                aria-label={`Edit user ${userData.name}`}
                                onClick={() => handleEditClick(userData)}
                                disabled={!canEdit(userData)}
                                title={canEdit(userData) ? "Edit user" : "You don't have permission to edit this user"}
                              >
                                <Edit className="size-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8 text-destructive hover:text-destructive"
                                aria-label={`Delete user ${userData.name}`}
                                onClick={() => handleDeleteClick(userData.name)}
                                disabled={!canDelete(userData)}
                                title={
                                  !canDelete(userData)
                                    ? user?.role !== "admin"
                                      ? "Only admins can delete users"
                                      : "You cannot delete your own account"
                                    : "Delete user"
                                }
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            )}

            {/* Pagination */}
            {!loading && totalPages > 1 && (
              <div className="flex items-center justify-between">
                <div className="text-sm text-muted-foreground">
                  Showing {(currentPage - 1) * LIMIT + 1} to {Math.min(currentPage * LIMIT, total)} of {total} users
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1 || loading}
                  >
                    <ChevronLeft className="size-4" />
                    Previous
                  </Button>
                  <div className="text-sm text-muted-foreground">
                    Page {currentPage} of {totalPages}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages || loading}
                  >
                    Next
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* Delete Confirmation Dialog */}
            <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete User</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to delete user <strong>{userToDelete}</strong>? This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDeleteConfirm} className={buttonVariants({ variant: "destructive" })}>
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            {/* User Form Modal */}
            {userFormOpen && (
              <UserFormModal
                open={userFormOpen}
                onOpenChange={setUserFormOpen}
                editingUser={editingUser}
                onSuccess={handleUserFormClose}
              />
            )}
      </div>
    </>
  )
}
