"use client"

import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Plus } from "lucide-react"

export function CreateProjectDialog() {
  const router = useRouter()

  return (
    <Button size="sm" className="gap-2" onClick={() => router.push("/projects/new")}>
      <Plus className="size-4" />
      New Project
    </Button>
  )
}
