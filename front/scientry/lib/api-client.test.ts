import { afterEach, expect, it, vi } from "vitest"
import { apiFetch } from "@/lib/api-client"

afterEach(() => vi.unstubAllGlobals())

it('never sends "." or ".." in a path: the browser would make another address of it', async () => {
  const fetch = vi.fn(async () => new Response("{}"))
  vi.stubGlobal("fetch", fetch)
  await expect(apiFetch("/api/projects/p/models/m/records/.", { method: "DELETE" })).rejects.toThrow("address")
  await expect(apiFetch("/api/projects/p/models/m/records/..?a=b", { method: "PUT" })).rejects.toThrow("address")
  expect(fetch).not.toHaveBeenCalled()
  await apiFetch("/api/projects/p_1.0/models/m/links/protocols/..txt?filter=/../")
  expect(fetch).toHaveBeenCalledOnce()
})

it("a login that has run out opens the login page, unless typed text would be lost", async () => {
  const openedPage = async (method: string, pathname: string, dialog: object | null) => {
    const location = { pathname, search: "?page=2", href: "" }
    vi.stubGlobal("window", { location })
    vi.stubGlobal("document", { cookie: "", querySelector: () => dialog })
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 401 }))
    await expect(apiFetch("/api/projects", { method })).rejects.toThrow("login has run out")
    return location.href
  }
  expect(await openedPage("GET", "/projects", null)).toBe("/login?redirect=%2Fprojects%3Fpage%3D2")
  expect(await openedPage("POST", "/projects", null)).toBe("")
  expect(await openedPage("GET", "/projects", {})).toBe("")
  expect(await openedPage("GET", "/projects/new", null)).toBe("")
})
