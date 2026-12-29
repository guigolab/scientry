import { describe, expect, it } from "vitest"
import { analyzeHeader, autoMatchColumns, distinctColumnValues, parseImportResult, readTsvHeader, tsvCells, tsvValues } from "@/lib/tsv-utils"

describe("tsvCells", () => {
  it("leaves a tab inside quotes in its cell, and keeps empty cells and single quotes", () => {
    expect(tsvCells('"left\tright"\tB\r')).toEqual(["left\tright", "B"])
    expect(tsvCells('\ta\t\t5" tube\t')).toEqual(["", "a", "", '5" tube', ""])
  })

  it("reads a value back as it was before the export put a ' in front", () => {
    expect(tsvValues("'+4\t'-ve\t''=1\tit's\t-80C\t'quoted'")).toEqual(["+4", "-ve", "'=1", "it's", "-80C", "'quoted'"])
    expect(tsvValues("+\t'+\t+/-")).toEqual(["+", "'+", "+/-"]) // signs alone get no ' in the export
  })
})

describe("readTsvHeader", () => {
  it("takes the quotes off, as the server does, and reads only the first line", async () => {
    const file = new File(['id\t"Sample ""A"" name"\t "x"\t"\r\n1\t2\t3\t4'], "f.tsv")
    expect(await readTsvHeader(file)).toEqual(["id", 'Sample "A" name', '"x"', '"'])
  })
})

describe("autoMatchColumns", () => {
  it("matches the same name in another spelling, never a part of a name", () => {
    expect(autoMatchColumns(["id", "sample_id", "date"], ["valid", "Sample ID", "Update"])).toEqual({
      id: null, sample_id: "Sample ID", date: null,
    })
  })
  it("gives the exact name first choice and each column to one attribute", () => {
    expect(autoMatchColumns(["A", "a", "a_"], ["a", "A"])).toEqual({ A: "A", a: "a", a_: null })
  })
})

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

describe("parseImportResult", () => {
  it("reads the numbers, with and without repeated rows", () => {
    expect(parseImportResult("Created: 5, Skipped: 0, Updated: 2")).toEqual({ created: 5, skipped: 0, updated: 2, repeated: 0 })
    expect(parseImportResult("Created: 5, Skipped: 0, Updated: 2, Repeated: 3")?.repeated).toBe(3)
    expect(parseImportResult("something else")).toBeNull()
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
  it("reads quoted cells and headers", () => {
    expect(distinctColumnValues('"id"\t"stage"\r\n1\t"A"\r\n2\tA', "stage", false).values).toEqual(["A"])
  })
  it("reports a missing column and a column with too many distinct values", () => {
    expect(distinctColumnValues(tsv, "nope", false).missing).toBe(true)
    const many = "v\n" + Array.from({ length: 250 }, (_, i) => `x${i}`).join("\n")
    expect(distinctColumnValues(many, "v", false).tooMany).toBe(true)
  })
})
