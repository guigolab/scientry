import { describe, expect, it } from "vitest"
import { changedValues, fieldError } from "@/lib/record-values"
import type { ResearchFilter } from "@/types"

const field = (over: Partial<ResearchFilter>): ResearchFilter => ({ key: "f", type: "text", required: false, ...over })
const tags = field({ type: "select", multi: true, choices: ["a", "b"] })
const badDate = "Must be a valid date in ISO 8601 format: YYYY-MM-DD"

describe("fieldError", () => {
  it.each<[string, ResearchFilter, string | string[], string | null]>([
    ["empty and required", field({ required: true }), "", "This field is required"],
    ["empty list and required", { ...tags, required: true }, [], "This field is required"],
    ["empty and optional, whatever the rules", field({ type: "number", regex: "^x$" }), "", null],
    ["number", field({ type: "number" }), "007", null],
    ["not a number", field({ type: "number" }), "abc", "abc is not a valid number"],
    ["spaces are not a number", field({ type: "number" }), " ", "  is not a valid number"],
    ["date", field({ type: "date" }), "2024-02-29", null],
    ["other date format", field({ type: "date" }), "29/02/2024", badDate],
    ["no such day", field({ type: "date" }), "2024-13-01", badDate],
    ["choice", field({ type: "select", choices: ["a"] }), "a", null],
    ["not a choice", field({ type: "select", choices: ["a"] }), "x", "x not in allowed choices"],
    ["some of the list are not a choice", tags, ["a", "x", "y"], "x, y not in allowed choices"],
    ["select without choices", field({ type: "select", choices: [] }), "x", null],
    ["text matches anywhere", field({ regex: "S\\d" }), "xS1x", null],
    ["text does not match", field({ regex: "^S\\d$" }), "T1", '"T1" does not match required pattern ^S\\d$'],
    ["a number has to match as a whole", field({ type: "number", regex: "\\d" }), "12", '"12" does not match required pattern \\d'],
    ["a pattern JavaScript cannot read is left to the server", field({ regex: "(?P<a>x)" }), "y", null],
  ])("%s", (_name, rule, value, expected) => {
    expect(fieldError(rule, value)).toBe(expected)
  })
})

describe("changedValues", () => {
  it("sends only what changed", () => {
    const initial = { note: "old", age: "5", tags: ["a"] }
    expect(changedValues({ note: "new", age: "5", tags: ["a"] }, initial)).toEqual({ note: "new" })
    expect(changedValues({ tags: ["a", "b"] }, initial)).toEqual({ tags: ["a", "b"] })
  })

  it("sends numbers as typed", () => {
    const edits = { code: "007", barcode: "12345678901234567890", ratio: "2.50" }
    expect(changedValues(edits, { code: "", barcode: "", ratio: "" })).toEqual(edits)
  })

  it("sends a cleared field, but not one that was empty before", () => {
    const initial = { note: "old", tags: ["a"], other: "" }
    expect(changedValues({ note: "", tags: [], other: "" }, initial)).toEqual({ note: null, tags: [] })
  })
})
