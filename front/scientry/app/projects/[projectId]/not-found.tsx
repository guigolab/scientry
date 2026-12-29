"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { DatabaseZap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

export default function ModelNotFound() {
  const params = useParams()
  const projectId = params?.projectId as string | undefined

  return (
    <div className="flex min-h-screen w-full items-center justify-center p-4">
      <Card className="max-w-md w-full">
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
            <DatabaseZap className="size-8 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Model not found</h2>
            <p className="text-sm text-muted-foreground">
              This model doesn&apos;t exist in this project. It may have been renamed or deleted.
            </p>
          </div>
          <Button asChild>
            <Link href={projectId ? `/projects/${projectId}` : "/projects"}>
              Back to Project
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
