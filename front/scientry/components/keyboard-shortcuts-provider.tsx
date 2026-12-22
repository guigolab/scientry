"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Kbd } from "@/components/ui/kbd"

export type ShortcutHandlers = {
  /** Focus the page search input (`/`). */
  focusSearch?: () => void
  /** Context-appropriate create (`n`) — only when permitted. */
  createNew?: () => void
  /** Toggle records edit mode (`e`). */
  toggleEdit?: () => void
  /** Optional label overrides for the help dialog. */
  labels?: {
    createNew?: string
    toggleEdit?: string
    focusSearch?: string
  }
}

type ShortcutContextValue = {
  register: (handlers: ShortcutHandlers) => () => void
  openHelp: () => void
}

const ShortcutContext = createContext<ShortcutContextValue | null>(null)

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true
  if (target.isContentEditable) return true
  return Boolean(target.closest("[role='textbox'], [contenteditable='true']"))
}

/**
 * App-wide keyboard shortcuts (§22.7): `/` search, `n` new, `e` edit, `?` help.
 * Cmd/Ctrl+K command palette is deferred — `?` documents the available shortcuts instead.
 */
export function KeyboardShortcutsProvider({ children }: { children: ReactNode }) {
  const [handlers, setHandlers] = useState<ShortcutHandlers>({})
  const [helpOpen, setHelpOpen] = useState(false)

  const register = useCallback((next: ShortcutHandlers) => {
    setHandlers(next)
    return () => {
      setHandlers((prev) => (prev === next ? {} : prev))
    }
  }, [])

  const openHelp = useCallback(() => setHelpOpen(true), [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      if (event.metaKey || event.ctrlKey || event.altKey) return

      const key = event.key

      if (key === "?" || (key === "/" && event.shiftKey)) {
        if (isEditableTarget(event.target)) return
        event.preventDefault()
        setHelpOpen(true)
        return
      }

      if (isEditableTarget(event.target)) return

      if (key === "/") {
        if (!handlers.focusSearch) return
        event.preventDefault()
        handlers.focusSearch()
        return
      }

      if (key === "n" || key === "N") {
        if (!handlers.createNew) return
        event.preventDefault()
        handlers.createNew()
        return
      }

      if (key === "e" || key === "E") {
        if (!handlers.toggleEdit) return
        event.preventDefault()
        handlers.toggleEdit()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [handlers])

  const value = useMemo(() => ({ register, openHelp }), [register, openHelp])

  const rows = [
    {
      keys: ["/"],
      label: handlers.labels?.focusSearch || "Focus search",
      available: Boolean(handlers.focusSearch),
    },
    {
      keys: ["n"],
      label: handlers.labels?.createNew || "Create new",
      available: Boolean(handlers.createNew),
    },
    {
      keys: ["e"],
      label: handlers.labels?.toggleEdit || "Toggle edit mode",
      available: Boolean(handlers.toggleEdit),
    },
    { keys: ["?"], label: "Show keyboard shortcuts", available: true },
    { keys: ["Esc"], label: "Close dialogs and sheets", available: true },
  ]

  return (
    <ShortcutContext.Provider value={value}>
      {children}
      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Keyboard shortcuts</DialogTitle>
            <DialogDescription>
              Shortcuts are disabled while typing in inputs. A full command palette
              (⌘/Ctrl+K) is not enabled yet.
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-2 text-sm">
            {rows.map((row) => (
              <li
                key={row.label}
                className={
                  row.available
                    ? "flex items-center justify-between gap-4"
                    : "flex items-center justify-between gap-4 opacity-40"
                }
              >
                <span>{row.label}</span>
                <span className="flex gap-1">
                  {row.keys.map((k) => (
                    <Kbd key={k}>{k}</Kbd>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </ShortcutContext.Provider>
  )
}

export function useRegisterShortcuts(handlers: ShortcutHandlers) {
  const ctx = useContext(ShortcutContext)

  useEffect(() => {
    if (!ctx) return
    return ctx.register(handlers)
    // Register the latest handlers object; callers should memoize stable callbacks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    ctx,
    handlers.focusSearch,
    handlers.createNew,
    handlers.toggleEdit,
    handlers.labels?.createNew,
    handlers.labels?.toggleEdit,
    handlers.labels?.focusSearch,
  ])
}
