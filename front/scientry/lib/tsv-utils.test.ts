import { describe, expect, it } from "vitest"
import { analyzeHeader } from "@/lib/tsv-utils"

describe("analyzeHeader", () => {
  it("accepts a clean header", () => {
    expect(analyzeHeader(["a", "b"])).toEqual({ columns: ["a", "b"], blankPositions: [], duplicates: [] })
  })
  it("flags blank cells by 1-based position and drops them from columns", () => {
    expect(analyzeHeader(["a", "", " ", "b", ""])).toEqual({ columns: ["a", "b"], blankPositions: [2, 3, 5], duplicates: [] })
  })
  it("flags duplicates once and keeps a single usable column", () => {
    expect(analyzeHeader(["a", "b", "a", "a"])).toEqual({ columns: ["a", "b"], blankPositions: [], duplicates: ["a"] })
  })
})
