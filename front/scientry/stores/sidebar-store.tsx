"use client"

import { createContext, useContext, useState, useEffect, useCallback, useMemo, Dispatch, ReactNode, SetStateAction } from "react"
import { usePathname } from "next/navigation"
import { getCookie } from "@/lib/cookies"

const SIDEBAR_COOKIE_NAME = "sidebar_state"
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7

interface SidebarStoreType {
  open: boolean
  openMobile: boolean
  setOpen: Dispatch<SetStateAction<boolean>>
  setOpenMobile: Dispatch<SetStateAction<boolean>>
  toggleSidebar: (isMobile: boolean) => void
}

const SidebarStoreContext = createContext<SidebarStoreType | undefined>(undefined)

export function SidebarStoreProvider({ children }: { children: ReactNode }) {
  // Server and first client render both start open; the saved cookie is applied in an
  // effect so hydration markup matches (reading it in the initializer caused a mismatch).
  const [open, setOpen] = useState(true)
  const [cookieRead, setCookieRead] = useState(false)

  const [openMobile, setOpenMobile] = useState(false)
  const pathname = usePathname()

  // On a phone the menu covers the page: close it when another page opens.
  useEffect(() => setOpenMobile(false), [pathname])

  useEffect(() => {
    const cookieValue = getCookie(SIDEBAR_COOKIE_NAME)
    if (cookieValue) setOpen(cookieValue === "true")
    setCookieRead(true)
  }, [])

  // Persist to cookie when open changes (only after the saved value was applied, so the
  // default never overwrites it).
  useEffect(() => {
    if (cookieRead) document.cookie = `${SIDEBAR_COOKIE_NAME}=${open}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`
  }, [open, cookieRead])

  const toggleSidebar = useCallback((isMobile: boolean) => {
    if (isMobile) {
      setOpenMobile((prev) => !prev)
    } else {
      setOpen((prev) => !prev)
    }
  }, [])

  const value = useMemo(
    () => ({ open, openMobile, setOpen, setOpenMobile, toggleSidebar }),
    [open, openMobile, toggleSidebar]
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
