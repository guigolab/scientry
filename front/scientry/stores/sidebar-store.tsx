"use client"

import { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from "react"

const SIDEBAR_COOKIE_NAME = "sidebar_state"
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7

// Helper to read cookie value
function getCookieValue(name: string): string | null {
  if (typeof document === "undefined") return null
  const value = `; ${document.cookie}`
  const parts = value.split(`; ${name}=`)
  if (parts.length === 2) return parts.pop()?.split(";").shift() || null
  return null
}

// Helper to set cookie
function setCookie(name: string, value: string) {
  if (typeof document === "undefined") return
  document.cookie = `${name}=${value}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`
}

interface SidebarStoreType {
  open: boolean
  openMobile: boolean
  setOpen: (open: boolean | ((prev: boolean) => boolean)) => void
  setOpenMobile: (open: boolean | ((prev: boolean) => boolean)) => void
  toggleSidebar: (isMobile: boolean) => void
}

const SidebarStoreContext = createContext<SidebarStoreType | undefined>(undefined)

export function SidebarStoreProvider({ 
  children,
  defaultOpen = true 
}: { 
  children: ReactNode
  defaultOpen?: boolean 
}) {
  // Server and first client render both use `defaultOpen`; the saved cookie is applied in an
  // effect so hydration markup matches (reading it in the initializer caused a mismatch).
  const [open, setOpenState] = useState<boolean>(defaultOpen)
  const [cookieRead, setCookieRead] = useState(false)

  const [openMobile, setOpenMobileState] = useState(false)

  useEffect(() => {
    const cookieValue = getCookieValue(SIDEBAR_COOKIE_NAME)
    if (cookieValue !== null) setOpenState(cookieValue === "true")
    setCookieRead(true)
  }, [])

  // Persist to cookie when open changes (only after the saved value was applied, so the
  // default never overwrites it).
  useEffect(() => {
    if (cookieRead) setCookie(SIDEBAR_COOKIE_NAME, String(open))
  }, [open, cookieRead])

  const setOpen = useCallback((value: boolean | ((prev: boolean) => boolean)) => {
    setOpenState((prev) => {
      const newValue = typeof value === "function" ? value(prev) : value
      return newValue
    })
  }, [])

  const setOpenMobile = useCallback((value: boolean | ((prev: boolean) => boolean)) => {
    setOpenMobileState((prev) => {
      const newValue = typeof value === "function" ? value(prev) : value
      return newValue
    })
  }, [])

  const toggleSidebar = useCallback((isMobile: boolean) => {
    if (isMobile) {
      setOpenMobileState((prev) => !prev)
    } else {
      setOpenState((prev) => !prev)
    }
  }, [])

  const value = useMemo(
    () => ({ open, openMobile, setOpen, setOpenMobile, toggleSidebar }),
    [open, openMobile, setOpen, setOpenMobile, toggleSidebar]
  )

  return (
    <SidebarStoreContext.Provider value={value}>
      {children}
    </SidebarStoreContext.Provider>
  )
}

export function useSidebarStore() {
  const context = useContext(SidebarStoreContext)
  if (context === undefined) {
    throw new Error("useSidebarStore must be used within a SidebarStoreProvider")
  }
  return context
}
