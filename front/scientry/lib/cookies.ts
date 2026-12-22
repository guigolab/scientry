/** Cookie helpers shared by auth and api-client (no circular imports). */

export function getCookie(name: string, cookies?: string): string | null {
  const cookieString = cookies || (typeof document !== "undefined" ? document.cookie : "")
  if (!cookieString) return null
  const value = `; ${cookieString}`
  const parts = value.split(`; ${name}=`)
  if (parts.length === 2) return parts.pop()?.split(";").shift() ?? null
  return null
}
