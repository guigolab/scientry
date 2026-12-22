import { describe, expect, it } from "vitest"
import { toMultiValues } from "@/lib/multi-value"

describe("toMultiValues", () => {
  it("passes arrays through, stringified and trimmed", () => {
    expect(toMultiValues(["a", " b ", 3, ""])).toEqual(["a", "b", "3"])
  })
  it("splits TSV-imported comma strings and ignores empties", () => {
    expect(toMultiValues("a, b,,c ,")).toEqual(["a", "b", "c"])
  })
  it("treats a single value as a one-item list", () => {
    expect(toMultiValues("a")).toEqual(["a"])
  })
  it("returns [] for empty or non-text input", () => {
    expect(toMultiValues("")).toEqual([])
    expect(toMultiValues(null)).toEqual([])
    expect(toMultiValues(undefined)).toEqual([])
  })
})
