// Session check against the backend (types live in @/types)

import type { User } from "@/types"
import { apiFetch } from "./api-client"

// Check if user is authenticated by calling /api/auth/login GET
export async function checkUser(cookies?: string): Promise<User | null> {
  try {
    return await apiFetch<User>("/api/auth/login", {
      method: "GET",
      cookies,
    })
  } catch {
    return null
  }
}
