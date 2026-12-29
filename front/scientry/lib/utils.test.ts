import { describe, expect, it } from "vitest"
import { lastPageOffset } from "@/lib/utils"

describe("lib/utils", () => {
  it("lastPageOffset points at the last page that still has rows", () => {
    // 51 rows, the one on page 3 was deleted: 50 are left, and page 2 (offset 25) is the last
    expect(lastPageOffset(50, 25)).toBe(25)
    expect(lastPageOffset(51, 25)).toBe(50)
    expect(lastPageOffset(1, 25)).toBe(0)
  })
})
