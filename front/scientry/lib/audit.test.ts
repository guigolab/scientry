import { afterEach, describe, expect, it, vi } from "vitest"
import { auditDayRange, formatTimeAgo, getAuditLogHref } from "@/lib/audit"
import type { AuditLog } from "@/types"

const now = Date.parse("2026-12-22T12:00:00.000Z")

describe("formatTimeAgo", () => {
  it("handles Mongo extended JSON with an ISO date", () => {
    expect(formatTimeAgo({ $date: "2026-12-22T10:01:11.188Z" }, now)).toBe("1h ago")
  })
  it("handles plain ISO strings and epoch forms", () => {
    expect(formatTimeAgo("2026-12-20T12:00:00Z", now)).toBe("2d ago")
    expect(formatTimeAgo({ $date: now - 5 * 60_000 }, now)).toBe("5m ago")
    expect(formatTimeAgo(now - 5_000, now)).toBe("Just now")
  })
  it("returns N/A for missing or invalid input and clamps the future", () => {
    expect(formatTimeAgo(undefined, now)).toBe("N/A")
    expect(formatTimeAgo("garbage", now)).toBe("N/A")
    expect(formatTimeAgo({ $date: "x" }, now)).toBe("N/A")
    expect(formatTimeAgo({ $date: now + 60_000 }, now)).toBe("Just now")
  })
})

describe("auditDayRange", () => {
  afterEach(() => vi.unstubAllEnvs())
  it("covers whole days in the user's own time zone", () => {
    vi.stubEnv("TZ", "America/New_York") // UTC-5 in winter
    expect(auditDayRange("2026-12-22", "2026-12-23")).toEqual({
      from: "2026-12-22T05:00:00.000Z",
      to: "2026-12-24T04:59:59.999Z",
    })
    expect(auditDayRange("", "")).toEqual({ from: undefined, to: undefined })
  })
})

describe("getAuditLogHref", () => {
  const log = (extra: Partial<AuditLog>): AuditLog => ({
    id: "1", user: "admin", action: "update", document_type: "record", document_id: "R 1", project_id: "R&D é", timestamp: "", ...extra,
  })
  const project = "/projects/R%26D%20%C3%A9"
  it("encodes names with a space, an accent or &", () => {
    expect(getAuditLogHref(log({ document_type: "project", document_id: "R&D é" }))).toBe(project)
    expect(getAuditLogHref(log({ document_type: "model", document_id: "my model" }))).toBe(`${project}/models/my%20model`)
    expect(getAuditLogHref(log({ new_object: { model_name: "a&b" } }))).toBe(`${project}/models/a%26b/records?q=R%201`)
    expect(getAuditLogHref(log({ document_type: "file_link", previous_object: { model_name: "a&b" } }))).toBe(`${project}/models/a%26b`)
    expect(getAuditLogHref(log({}))).toBe(project)
  })
  it("has no link for a changed user", () => {
    expect(getAuditLogHref(log({ document_type: "user", document_id: "ana", project_id: undefined }))).toBeNull()
  })
})
