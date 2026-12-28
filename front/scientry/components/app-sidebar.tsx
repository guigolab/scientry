"use client"

import Link from "next/link"
import { useRouter, usePathname } from "next/navigation"
import useSWR from "swr"
import { FolderOpen, Home, Users, Activity, LogOut, BookOpen, LayoutDashboard, KeyRound } from "lucide-react"
import { useState } from "react"

import { ProjectSelect } from "@/components/project-select"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { useAuth } from "@/contexts/auth-context"
import { usePermissions } from "@/hooks/use-permissions"
import { formatRoleLabel, userInitials } from "@/lib/permissions"
import { ThemeToggle } from "@/components/theme-toggle"
import { ChangePasswordModal } from "@/components/modals/change-password-modal"
import { projectLookupFetcher, projectLookupKey, projectSchemaFetcher, projectSchemaKey } from "@/lib/swr-config"
import { safeDecode, seg } from "@/lib/url"
import { tapeOf } from "@/lib/tape"
import { TapeSwatch } from "@/components/tape"

const railLabel = "text-[11px] font-bold uppercase tracking-[0.12em] text-sidebar-muted [font-stretch:78%]"

const navItems = [
  {
    title: "Dashboard",
    icon: Home,
    url: "/",
  },
  {
    title: "Projects",
    icon: FolderOpen,
    url: "/projects",
  },
  {
    title: "Documentation",
    icon: BookOpen,
    url: "/docs",
  },
]

export function AppSidebar() {
  const { user, logout } = useAuth()
  const [passwordOpen, setPasswordOpen] = useState(false)
  const { canManageUsers, isAdmin } = usePermissions()
  const router = useRouter()
  const pathname = usePathname()

  const adminItems = [
    ...(canManageUsers
      ? [{ title: "Users", icon: Users, url: "/admin/users" }]
      : []),
    ...(isAdmin
      ? [{ title: "Audit Logs", icon: Activity, url: "/admin/audit-logs" }]
      : []),
  ]

  // Admins can access every project; other roles only the ones assigned to them.
  const showProjectSwitcher = isAdmin || (user?.projects?.length ?? 0) > 0

  const projectMatch = pathname?.match(/^\/projects\/([^/]+)/)
  const currentProjectId =
    projectMatch && projectMatch[1] !== "new" ? safeDecode(projectMatch[1]) : undefined

  const handleProjectChange = (projectId: string) => {
    router.push(projectId ? `/projects/${encodeURIComponent(projectId)}` : "/projects")
  }

  // Same SWR key as the project layout's provider, so this reuses its cached schema (no extra request).
  const { data: projectSchema } = useSWR(
    user && currentProjectId ? projectSchemaKey(currentProjectId) : null,
    projectSchemaFetcher
  )
  // Same key as the project overview and model pages: per-model record counts, shared cache.
  const { data: projectLookup } = useSWR(
    user && currentProjectId ? projectLookupKey(currentProjectId) : null,
    projectLookupFetcher
  )
  const modelNames = projectSchema?.models.map((m) => m.name) ?? []
  const projectHref = currentProjectId ? `/projects/${seg(currentProjectId)}` : ""
  const isActive = (url: string) =>
    url === "/" ? pathname === "/" : pathname === url || pathname?.startsWith(`${url}/`)

  return (
    <Sidebar>
      <SidebarHeader>
        <Link href="/" className="flex items-center gap-2.5 px-2 pt-2 pb-1 text-[1.2rem] font-extrabold tracking-tight text-white [font-stretch:110%]">
          <span aria-hidden className="grid grid-cols-2 gap-0.5">
            {(["yellow", "pink", "blue", "green"] as const).map((c) => (
              <i key={c} className="size-2" style={{ background: `var(--tape-${c})` }} />
            ))}
          </span>
          scientry
        </Link>
        {showProjectSwitcher && (
          <ProjectSelect
            value={currentProjectId}
            onValueChange={handleProjectChange}
            placeholder={projectSchema?.name || "Switch project…"}
          />
        )}
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className={railLabel}>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    isActive={item.url === "/projects" ? pathname === "/projects" || pathname === "/projects/new" : isActive(item.url)}
                  >
                    <Link
                      href={item.url}
                      aria-current={isActive(item.url) && (item.url !== "/projects" || !currentProjectId) ? "page" : undefined}
                    >
                      <item.icon className="size-4" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {currentProjectId && (
          <SidebarGroup>
            <SidebarGroupLabel className={railLabel}>
              Models{projectSchema ? ` · ${projectSchema.models.length}` : ""}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild isActive={pathname === projectHref} tooltip="Project overview">
                    <Link href={projectHref} aria-current={pathname === projectHref ? "page" : undefined}>
                      <LayoutDashboard className="size-4" />
                      <span>Overview</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                {projectSchema?.models.map((model) => {
                  const modelHref = `${projectHref}/models/${encodeURIComponent(model.name)}`
                  const active = isActive(modelHref)
                  const count = projectLookup?.[model.name]
                  return (
                    <SidebarMenuItem key={model.name}>
                      <SidebarMenuButton asChild isActive={active} tooltip={model.name}>
                        <Link href={modelHref} aria-current={pathname === modelHref ? "page" : undefined}>
                          <TapeSwatch color={tapeOf(modelNames, model.name)} />
                          <span className="truncate">{model.name}</span>
                          {count !== undefined && (
                            <span className="ml-auto font-mono text-[11px] text-sidebar-muted">{count.toLocaleString()}</span>
                          )}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
        {adminItems.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel className={railLabel}>Admin</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {adminItems.map((item) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild isActive={isActive(item.url)}>
                      <Link href={item.url} aria-current={isActive(item.url) ? "page" : undefined}>
                        <item.icon className="size-4" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem className="flex items-center justify-between px-1 py-1">
            <span className="text-xs text-sidebar-muted">Theme</span>
            <ThemeToggle />
          </SidebarMenuItem>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton className="h-12">
                  <Avatar className="size-8">
                    <AvatarFallback className="bg-sidebar-accent text-sidebar-accent-foreground text-xs font-bold">
                      {userInitials(user?.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex flex-col items-start text-left">
                    <span className="text-sm font-medium">{user?.name || "User"}</span>
                    <span className="text-xs text-sidebar-muted">
                      {formatRoleLabel(user?.role)}
                    </span>
                  </div>
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" className="w-56">
                <DropdownMenuItem onClick={() => setPasswordOpen(true)}>
                  <KeyRound className="mr-2 size-4" />
                  Change password
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void logout()}>
                  <LogOut className="mr-2 size-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
      {user && <ChangePasswordModal open={passwordOpen} onOpenChange={setPasswordOpen} userName={user.name} />}
    </Sidebar>
  )
}
