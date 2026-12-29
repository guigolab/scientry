"use client"

import { Home, LogIn, LogOut, ShieldAlert } from "lucide-react"
import Link from "next/link"
import { useAuth } from "@/contexts/auth-context"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export default function UnauthorizedPage() {
  const { user, logout } = useAuth()

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <ShieldAlert className="size-7" aria-hidden />
          </div>
          <CardTitle className="text-2xl">You don&apos;t have access to this page</CardTitle>
          <CardDescription>
            Your account&apos;s role or project assignments don&apos;t include it.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-center text-sm text-muted-foreground">
            Ask a Scientry administrator to add you to the project or change your role. If you were
            just added, sign out and back in so your new access takes effect.
          </p>
          <div className="flex flex-col gap-2">
            <Button asChild className="w-full">
              <Link href="/">
                <Home aria-hidden />
                Go to dashboard
              </Link>
            </Button>
            {user ? (
              <Button variant="outline" className="w-full" onClick={() => void logout()}>
                <LogOut aria-hidden />
                Sign out and use a different account
              </Button>
            ) : (
              <Button asChild variant="outline" className="w-full">
                <Link href="/login">
                  <LogIn aria-hidden />
                  Sign in
                </Link>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </main>
  )
}
