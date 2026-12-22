"use client"

import { FormEvent, useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { AlertCircle, Database, Eye, EyeOff, Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { login } from "@/lib/api"
import { checkUser } from "@/lib/auth"
import { notify } from "@/lib/notify"
import { useAuth } from "@/contexts/auth-context"
import { clearSwrCache } from "@/lib/swr-config"
import { ApiError } from "@/lib/api-client"

/**
 * Only same-origin absolute paths are valid post-login targets. Rejects `//host`, `/\host`,
 * `https://host` and anything with control characters (open-redirect guard).
 */
function safeRedirect(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/"
  return /[\u0000-\u001f]/.test(value) ? "/" : value
}

export default function LoginPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { checkAuth } = useAuth()
  const [name, setName] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [checkingSession, setCheckingSession] = useState(true)

  useEffect(() => {
    const verifySession = async () => {
      try {
        const user = await checkUser()
        if (user) {
          router.replace(safeRedirect(searchParams.get("redirect")))
          return
        }
      } catch {
        // Ignore errors and continue to login form.
      } finally {
        setCheckingSession(false)
      }
    }

    verifySession()
  }, [router, searchParams])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setLoading(true)

    try {
      await login(name, password)
      await clearSwrCache()
      await checkAuth()
      notify.success("Signed in")
      router.replace(safeRedirect(searchParams.get("redirect")))
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Unable to sign in"
      // Inline error only: field/credential problems are not toast material.
      setError(message)
    } finally {
      setLoading(false)
    }
  }

  if (checkingSession) {
    return (
      <div
        role="status"
        className="flex min-h-screen items-center justify-center bg-background text-foreground"
      >
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Checking your session...
        </div>
      </div>
    )
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-4 py-10">
      <div className="flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Database className="size-5" aria-hidden />
        </div>
        <span className="text-2xl font-semibold tracking-tight">Scientry</span>
      </div>

      <Card className="w-full max-w-sm">
        <CardHeader className="space-y-1.5">
          <CardTitle className="text-xl">Sign in</CardTitle>
          <CardDescription>Use your Scientry username and password.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-5" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <Label htmlFor="name">Username</Label>
              <Input
                id="name"
                name="name"
                autoComplete="username"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  className="pr-10"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide characters" : "Show characters"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                </Button>
              </div>
            </div>

            <div aria-live="polite">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="animate-spin" aria-hidden />
                  Signing in...
                </>
              ) : (
                "Sign in"
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
