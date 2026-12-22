"use client"

import { useParams, notFound } from "next/navigation"
import { LinkUploadView } from "@/components/link-upload-view"
import type { LinkType } from "@/types"

/** Analysis is intentionally not exposed as a nav tab yet — see master plan §24 decision 6. */
const UPLOADABLE_TYPES: LinkType[] = ["protocols", "images"]

export default function LinkUploadPage() {
  const params = useParams()
  const type = params.type as string

  if (!UPLOADABLE_TYPES.includes(type as LinkType)) {
    notFound()
  }

  return <LinkUploadView type={type as "protocols" | "images"} />
}
