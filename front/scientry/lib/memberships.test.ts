import { describe, expect, it } from "vitest"
import { mergeMemberships } from "@/lib/memberships"

describe("mergeMemberships", () => {
  it("keeps memberships the editor cannot see", () => {
    expect(mergeMemberships(["p1", "p2", "arch"], ["p1"], ["p1", "p3"])).toEqual(["p2", "arch", "p1"])
  })
  it("applies removals and additions within the visible set", () => {
    expect(mergeMemberships(["p1", "p2"], ["p3"], ["p1", "p2", "p3"])).toEqual(["p3"])
  })
  it("ignores selected projects that are not visible and dedupes", () => {
    expect(mergeMemberships(["p9"], ["p9", "x", "p9"], [])).toEqual(["p9"])
  })
  it("is a no-op when nothing could be shown", () => {
    expect(mergeMemberships(["a", "b"], [], [])).toEqual(["a", "b"])
  })
})
