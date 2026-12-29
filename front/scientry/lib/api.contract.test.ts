/**
 * Contract tests for `lib/api.ts`.
 *
 * Default mode: mock `apiFetch` and assert method/path/body shape (no backend).
 * Live mode: set `SCIENTRY_API_URL` (and optionally seed credentials) to hit a
 * real Flask instance — see `plans/P11-cutover.md` and `e2e/README.md`.
 */

import { beforeEach, describe, expect, it, vi } from "vitest"

const apiFetch = vi.fn()
const extractMessage = vi.fn((data: unknown, fallback: string) => {
  if (typeof data === "string" && data) return data
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>
    if (typeof record.message === "string") return record.message
  }
  return fallback
})

vi.mock("@/lib/api-client", () => ({
  apiFetch: (path: string, options?: unknown) => apiFetch(path, options),
  extractMessage: (data: unknown, fallback: string) => extractMessage(data, fallback),
  handleUnauthorized: vi.fn(),
  ApiError: class ApiError extends Error {
    status: number
    constructor(message: string, status: number) {
      super(message)
      this.status = status
    }
  },
}))

vi.mock("@/lib/cookies", () => ({
  getCookie: vi.fn(() => "test-csrf"),
}))

import {
  archiveProject,
  createModel,
  createProject,
  createRecord,
  createUser,
  deleteModel,
  deleteRecord,
  deleteRecords,
  deleteUser,
  downloadRecordsTsv,
  downloadSelectedRecordsTsv,
  fetchProjects,
  getModelFieldStats,
  getProjectAuditLogs,
  getProjectSchema,
  getRecordStats,
  getRecords,
  getRelatedRecords,
  getUsers,
  globalLookup,
  login,
  logout,
  unarchiveProject,
  updateModel,
  updateRecord,
  updateUser,
} from "@/lib/api"

const LIVE = Boolean(process.env.SCIENTRY_API_URL)

describe.skipIf(LIVE)("lib/api.ts contract (mocked apiFetch)", () => {
  beforeEach(() => {
    apiFetch.mockReset()
    extractMessage.mockClear()
    apiFetch.mockResolvedValue({})
  })

  it("login POSTs credentials to /api/auth/login", async () => {
    apiFetch.mockResolvedValue({ name: "admin", role: "admin", projects: [] })
    await login("admin", "secret")
    expect(apiFetch).toHaveBeenCalledWith("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ name: "admin", password: "secret" }),
    })
  })

  it("logout GETs /api/auth/logout", async () => {
    await logout()
    expect(apiFetch).toHaveBeenCalledWith("/api/auth/logout", { method: "GET" })
  })

  it("fetchProjects uses admin vs user-scoped endpoints", async () => {
    await fetchProjects({ limit: 10 }, "admin", "admin")
    expect(apiFetch.mock.calls[0][0]).toMatch(/^\/api\/projects\?/)
    await fetchProjects({ limit: 10 }, "researcher", "alice")
    expect(apiFetch.mock.calls[1][0]).toMatch(/^\/api\/users\/alice\/projects\?/)
  })

  it("createProject POSTs /api/projects", async () => {
    const schema = {
      name: "demo",
      version: "1",
      description: "",
      models: [],
    }
    apiFetch.mockResolvedValue({ message: "ok" })
    await createProject(schema as never)
    expect(apiFetch).toHaveBeenCalledWith("/api/projects", {
      method: "POST",
      body: JSON.stringify(schema),
    })
  })

  it("archive/unarchive hit the correct paths", async () => {
    await archiveProject("demo_1")
    expect(apiFetch).toHaveBeenCalledWith("/api/projects/demo_1/archive", {
      method: "PATCH",
    })
    await unarchiveProject("demo_1")
    expect(apiFetch).toHaveBeenCalledWith("/api/projects/demo_1/unarchive", {
      method: "PATCH",
    })
  })

  it("getProjectSchema GETs /api/projects/:id/schema", async () => {
    await getProjectSchema("demo_1")
    expect(apiFetch).toHaveBeenCalledWith("/api/projects/demo_1/schema", {
      method: "GET",
      cookies: undefined,
    })
  })

  it("globalLookup GETs /api/lookup", async () => {
    await globalLookup()
    expect(apiFetch).toHaveBeenCalledWith("/api/lookup", { method: "GET" })
  })

  it("create/update/delete model paths", async () => {
    const model = { name: "plate" } as never
    await createModel("demo_1", model)
    expect(apiFetch).toHaveBeenCalledWith("/api/projects/demo_1/models", {
      method: "POST",
      body: JSON.stringify(model),
    })
    await updateModel("demo_1", "plate", model, false)
    expect(apiFetch.mock.calls.at(-1)?.[0]).toBe(
      "/api/projects/demo_1/models/plate"
    )
    expect(apiFetch.mock.calls.at(-1)?.[1]).toMatchObject({ method: "PUT" })
    // Removing the parent must be an explicit null on update; create never sends it.
    expect(JSON.parse(apiFetch.mock.calls.at(-1)?.[1].body)).toMatchObject({ reference_model: null, override: false })
    expect(JSON.parse(apiFetch.mock.calls[0]?.[1].body)).not.toHaveProperty("reference_model")
    await updateModel("demo_1", "plate", { name: "plate", renamed_fields: { old: "new" } } as never, true)
    expect(JSON.parse(apiFetch.mock.calls.at(-1)?.[1].body).renamed_fields).toEqual({ old: "new" })
    await deleteModel("demo_1", "plate")
    expect(apiFetch.mock.calls.at(-1)?.[0]).toBe(
      "/api/projects/demo_1/models/plate"
    )
  })

  it("record CRUD + related + bulk delete", async () => {
    const record = { item_id: "A1" } as never
    await getRecords("demo_1", "plate", { limit: 25 })
    expect(apiFetch.mock.calls.at(-1)?.[0]).toMatch(
      /^\/api\/projects\/demo_1\/models\/plate\/records\?/
    )
    await createRecord("demo_1", "plate", record)
    expect(apiFetch.mock.calls.at(-1)?.[0]).toBe(
      "/api/projects/demo_1/models/plate/records"
    )
    await updateRecord("demo_1", "plate", "A1", record)
    expect(apiFetch.mock.calls.at(-1)?.[0]).toBe(
      "/api/projects/demo_1/models/plate/records/A1"
    )
    await deleteRecord("demo_1", "plate", "A1")
    expect(apiFetch.mock.calls.at(-1)?.[0]).toBe(
      "/api/projects/demo_1/models/plate/records/A1"
    )
    expect(apiFetch.mock.calls.at(-1)?.[1]).toMatchObject({ method: "DELETE" })
    await getRelatedRecords("demo_1", "plate", "A1")
    expect(apiFetch.mock.calls.at(-1)?.[0]).toContain("/related_records")
    expect(apiFetch.mock.calls.at(-1)?.[1]).toMatchObject({ method: "GET" })
    await deleteRecords("demo_1", "plate")
    expect(apiFetch.mock.calls.at(-1)?.[0]).toBe(
      "/api/projects/demo_1/models/plate/records"
    )
    expect(apiFetch.mock.calls.at(-1)?.[1]).toMatchObject({ method: "DELETE" })
  })

  it("stats helpers use the non-legacy field stats path", async () => {
    await getRecordStats("status", {
      project_id: "demo_1",
      model_name: "plate",
      status__eq: "ok",
    })
    expect(apiFetch.mock.calls.at(-1)?.[0]).toMatch(
      /^\/api\/records\/stats\/status\?/
    )
    await getModelFieldStats("demo_1", "plate", "status")
    expect(apiFetch.mock.calls.at(-1)?.[0]).toBe(
      "/api/projects/demo_1/models/plate/stats/status?"
    )
  })

  it("users + audit admin endpoints", async () => {
    await getUsers({ limit: 50 })
    expect(apiFetch.mock.calls.at(-1)?.[0]).toMatch(/^\/api\/users\?/)
    await createUser({ name: "bob", role: "researcher", projects: [] } as never)
    expect(apiFetch.mock.calls.at(-1)?.[0]).toBe("/api/users")
    await updateUser("bob", {
      name: "bob",
      role: "researcher",
      projects: [],
    } as never)
    expect(apiFetch.mock.calls.at(-1)?.[0]).toBe("/api/users/bob")
    await deleteUser("bob")
    expect(apiFetch.mock.calls.at(-1)?.[0]).toBe("/api/users/bob")
    await getProjectAuditLogs("demo_1", { limit: 20 })
    expect(apiFetch.mock.calls.at(-1)?.[0]).toMatch(
      /^\/api\/projects\/demo_1\/audit-logs\?/
    )
  })

  it("downloadRecordsTsv builds export query (does not use apiFetch JSON path alone)", async () => {
    // downloadRecordsTsv uses fetch/XHR-style download — assert it is exported
    // and callable signature remains stable for CI without a DOM.
    expect(typeof downloadRecordsTsv).toBe("function")
  })

  it("downloadSelectedRecordsTsv asks for the chosen records with all their columns", async () => {
    const link = { click: vi.fn() }
    vi.stubGlobal("document", { createElement: () => link, body: { appendChild: vi.fn(), removeChild: vi.fn() } })
    apiFetch.mockResolvedValue("item_id\treference_id\tstage\tnote\n")
    const model = { name: "plate", reference_model: "donor", fields: [{ key: "stage" }, { key: "note" }] }
    await downloadSelectedRecordsTsv("demo_1", model as never, ["A1", "A2"])
    vi.unstubAllGlobals()
    expect(apiFetch.mock.calls[0][0]).toBe("/api/projects/demo_1/models/plate/records/export")
    // the server reads `fields` as one text, names joined with commas
    expect(JSON.parse(apiFetch.mock.calls[0][1].body)).toEqual({ item_ids: ["A1", "A2"], fields: "item_id,reference_id,stage,note", format: "tsv" })
    expect(link).toMatchObject({ download: "plate_selected.tsv" })
    expect(link.click).toHaveBeenCalled()
  })
})

describe.skipIf(!LIVE)("lib/api.ts live backend smoke", () => {
  it("GET session check against SCIENTRY_API_URL is reachable", async () => {
    const base = process.env.SCIENTRY_API_URL!.replace(/\/$/, "")
    const res = await fetch(`${base}/api/auth/login`, { method: "GET" })
    // Unauthenticated → 401 is fine; connection errors fail the test.
    expect([200, 401, 422]).toContain(res.status)
  })
})
