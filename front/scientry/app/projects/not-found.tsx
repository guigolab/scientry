import Link from "next/link"
import { FolderX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

export default function ProjectNotFound() {
  return (
    <div className="flex min-h-screen w-full items-center justify-center p-4">
      <Card className="max-w-md w-full">
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
            <FolderX className="size-8 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Project not found</h2>
            <p className="text-sm text-muted-foreground">
              This project doesn&apos;t exist, or you may not have access to it.
            </p>
          </div>
          <Button asChild>
            <Link href="/projects">Back to Projects</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
