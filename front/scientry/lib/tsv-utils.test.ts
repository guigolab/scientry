import { describe, expect, it } from "vitest"
import { analyzeHeader, distinctColumnValues } from "@/lib/tsv-utils"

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

describe("distinctColumnValues", () => {
  const tsv = "id\tstage\ttags\r\n1\tA\ta,b\r\n2\tB\tb, c\r\n3\tA\t\r\n4\t\tc"
  it("lists each value once, in order of appearance, ignoring blanks and CRLF", () => {
    expect(distinctColumnValues(tsv, "stage", false).values).toEqual(["A", "B"])
  })
  it("splits comma-separated cells for multi-select attributes", () => {
    expect(distinctColumnValues(tsv, "tags", true).values).toEqual(["a", "b", "c"])
  })
  it("counts single-select cells that hold a comma instead of inventing options from them", () => {
    const r = distinctColumnValues(tsv, "tags", false)
    expect(r.values).toEqual(["c"])
    expect(r.withComma).toBe(2)
  })
  it("reports a missing column and a column with too many distinct values", () => {
    expect(distinctColumnValues(tsv, "nope", false).missing).toBe(true)
    const many = "v\n" + Array.from({ length: 250 }, (_, i) => `x${i}`).join("\n")
    expect(distinctColumnValues(many, "v", false).tooMany).toBe(true)
  })
})
