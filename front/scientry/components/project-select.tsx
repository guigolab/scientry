"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Search, Check, ChevronDown, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { fetchProjects } from "@/lib/api"
import { useAuth } from "@/contexts/auth-context"

interface ProjectSelectProps {
  value?: string
  onValueChange: (value: string) => void
  placeholder?: string
}

export function ProjectSelect({ value, onValueChange, placeholder = "Select project..." }: ProjectSelectProps) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [projects, setProjects] = useState<Array<{ project_id: string; name: string }>>([])
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  // Load once per user + membership list (so a refreshed identity reloads), not on every open (the list rarely changes within a session).
  const loadedForRef = useRef<string | null>(null)

  // Fetch projects based on user role
  useEffect(() => {
    const signature = user ? `${user.name}|${user.projects.join(",")}` : null
    if (!user || !open || loadedForRef.current === signature) return

    const loadProjects = async () => {
      loadedForRef.current = signature
      setLoading(true)
      try {
        if (user.role === "admin") {
          // Fetch all projects for admin users (without search filter initially for virtual scroll)
          const response = await fetchProjects(
            {
              limit: 1000, // Large limit for virtual scroll effect
            },
            user.role,
            user.name
          )
          setProjects(
            response.data.map((p) => ({
              project_id: p.project_id,
              name: p.name,
            }))
          )
        } else {
          // Use user.projects for non-admin users
          setProjects(
            user.projects.map((pid) => ({
              project_id: pid,
              name: pid, // You might want to fetch project names if available
            }))
          )
        }
      } catch (error) {
        loadedForRef.current = null
        console.error("Failed to load projects:", error)
      } finally {
        setLoading(false)
      }
    }

    loadProjects()
  }, [user, open])

  // Filter projects based on search query
  const filteredProjects = useMemo(() => {
    if (!searchQuery) return projects
    const query = searchQuery.toLowerCase()
    return projects.filter(
      (p) => p.project_id.toLowerCase().includes(query) || p.name.toLowerCase().includes(query)
    )
  }, [projects, searchQuery])

  const selectedProject = projects.find((p) => p.project_id === value)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          role="combobox"
          aria-expanded={open}
          className="h-auto w-full justify-between rounded-lg bg-sidebar-accent/60 px-3 py-2.5 text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <span className="truncate font-semibold">{selectedProject?.name || selectedProject?.project_id || placeholder}</span>
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[200px] p-0" align="start">
        <div className="flex flex-col">
          {/* Search Input */}
          <div className="flex items-center border-b px-3">
            <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
            <Input
              ref={inputRef}
              placeholder="Search project..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 border-0 focus-visible:ring-0"
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setOpen(false)
                }
              }}
            />
          </div>

          {/* Projects List */}
          <div className="max-h-[300px] overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              </div>
            ) : filteredProjects.length === 0 ? (
              <div className="py-6 text-center text-sm text-muted-foreground">No projects found</div>
            ) : (
              <>
                <button
                  type="button"
                  className={cn(
                    "relative flex w-full cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground",
                    !value && "bg-accent text-accent-foreground"
                  )}
                  onClick={() => {
                    onValueChange("")
                    setOpen(false)
                  }}
                >
                  <Check className={cn("mr-2 h-4 w-4", !value ? "opacity-100" : "opacity-0")} />
                  All Projects
                </button>
                {filteredProjects.map((project) => (
                  <button
                    type="button"
                    key={project.project_id}
                    className={cn(
                      "relative flex w-full cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground",
                      value === project.project_id && "bg-accent text-accent-foreground"
                    )}
                    onClick={() => {
                      onValueChange(project.project_id)
                      setOpen(false)
                    }}
                  >
                    <Check className={cn("mr-2 h-4 w-4", value === project.project_id ? "opacity-100" : "opacity-0")} />
                    <div className="flex flex-col">
                      <span className="font-medium">{project.project_id}</span>
                      {project.name !== project.project_id && (
                        <span className="text-xs text-muted-foreground">{project.name}</span>
                      )}
                    </div>
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
