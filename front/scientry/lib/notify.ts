import { toast } from "sonner"
import { ApiError } from "./api-client"

/** Map common/low-signal fetch failures to actionable copy (§22.5). */
function humanizeNetworkMessage(message: string): string {
  const lower = message.toLowerCase()
  if (
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("network request failed") ||
    lower === "load failed"
  ) {
    return "Could not reach the server. Check your connection and try again."
  }
  if (lower.startsWith("failed to load") || lower.startsWith("failed to fetch")) {
    return message.replace(/^failed to /i, "Could not ")
  }
  return message
}

export const notify = {
  success(message: string) {
    toast.success(message)
  },

  error(err: unknown) {
    if (err instanceof ApiError && err.status === 401) {
      toast.error("Session expired, please sign in again")
      return
    }
    if (err instanceof ApiError) {
      toast.error(humanizeNetworkMessage(err.message))
      return
    }
    if (err instanceof Error) {
      toast.error(humanizeNetworkMessage(err.message))
      return
    }
    toast.error("Something went wrong. Please try again.")
  },

  info(message: string) {
    toast.info(message)
  },
}
