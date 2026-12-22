"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from "react"
import { usePathname, useRouter } from "next/navigation"
import type { User } from "@/types"
import { checkUser } from "@/lib/auth"
import { logout as apiLogout } from "@/lib/api"
import { notify } from "@/lib/notify"
import { clearSwrCache } from "@/lib/swr-config"

const PUBLIC_ROUTES = new Set(["/login", "/unauthorized"])

interface AuthContextType {
  user: User | null
  isAuthenticated: boolean
  loading: boolean
  checkAuth: () => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [loading, setLoading] = useState(true)
  const router = useRouter()
  const pathname = usePathname()

  const checkAuth = useCallback(async () => {
    try {
      const userData = await checkUser()
      if (userData) {
        setUser(userData)
        setIsAuthenticated(true)
      } else {
        setUser(null)
        setIsAuthenticated(false)
      }
    } catch (error) {
      console.error("Auth check failed:", error)
      setUser(null)
      setIsAuthenticated(false)
    } finally {
      setLoading(false)
    }
  }, [])

  const logout = useCallback(async () => {
    try {
      await apiLogout()
      notify.success("Signed out")
    } catch (error) {
      notify.error(error)
    } finally {
      void clearSwrCache()
      setUser(null)
      setIsAuthenticated(false)
      router.push("/login")
    }
  }, [router])

  useEffect(() => {
    checkAuth()
  }, [checkAuth])

  useEffect(() => {
    if (loading) return
    if (!user && !PUBLIC_ROUTES.has(pathname)) {
      const redirect = encodeURIComponent(pathname || "/")
      router.replace(`/login?redirect=${redirect}`)
    }
  }, [loading, user, pathname, router])

  const value = useMemo(
    () => ({ user, isAuthenticated, loading, checkAuth, logout }),
    [user, isAuthenticated, loading, checkAuth, logout]
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}
