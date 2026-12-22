import { describe, expect, it } from "vitest"
import { formatTimeAgo } from "@/lib/audit"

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
