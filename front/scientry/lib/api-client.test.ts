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
