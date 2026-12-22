"use client"

import Link from "next/link"
import { useRouter, usePathname } from "next/navigation"
import useSWR from "swr"
import { Database, FolderOpen, Home, Shield, Users, Activity, LogOut, BookOpen, LayoutDashboard } from "lucide-react"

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
import { projectSchemaFetcher, projectSchemaKey } from "@/lib/swr-config"
import { safeDecode, seg } from "@/lib/url"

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
  const projectHref = currentProjectId ? `/projects/${seg(currentProjectId)}` : ""
  const isActive = (url: string) =>
    url === "/" ? pathname === "/" : pathname === url || pathname?.startsWith(`${url}/`)

  return (
    <Sidebar>
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-2 px-4 py-3">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Database className="size-4" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-semibold">ResearchHub</span>
            <span className="text-xs text-muted-foreground">ELN/LIMS Platform</span>
          </div>
        </div>
        {showProjectSwitcher && (
          <div className="px-4 pb-3">
            <ProjectSelect
              value={currentProjectId}
              onValueChange={handleProjectChange}
              placeholder="Switch project..."
            />
          </div>
        )}
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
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
            <SidebarGroupLabel className="truncate">
              {projectSchema?.name || currentProjectId}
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
                  return (
                    <SidebarMenuItem key={model.name}>
                      <SidebarMenuButton asChild isActive={active} tooltip={model.name}>
                        <Link href={modelHref} aria-current={pathname === modelHref ? "page" : undefined}>
                          <Database className="size-4" />
                          <span className="truncate">{model.name}</span>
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
            <SidebarGroupLabel className="flex items-center justify-between">
              <span>Administration</span>
              <Shield className="size-3 text-muted-foreground" />
            </SidebarGroupLabel>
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
            <span className="text-xs text-muted-foreground">Theme</span>
            <ThemeToggle />
          </SidebarMenuItem>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton className="h-12">
                  <Avatar className="size-8">
                    <AvatarFallback className="bg-primary text-primary-foreground">
                      {userInitials(user?.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex flex-col items-start text-left">
                    <span className="text-sm font-medium">{user?.name || "User"}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatRoleLabel(user?.role)}
                    </span>
                  </div>
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" className="w-56">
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
    </Sidebar>
  )
}
