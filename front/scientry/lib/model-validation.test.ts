import { describe, expect, it } from "vitest"
import type { ResearchFilter, ResearchModel } from "@/types"
import {
  cleanModelForSave,
  normalizeChoices,
  referenceReaches,
  renameIdFormatKey,
  validateModel,
} from "@/lib/model-validation"

const f = (key: string, extra: Partial<ResearchFilter> = {}): ResearchFilter => ({
  key,
  type: "text",
  required: false,
  ...extra,
})
const m = (name: string, extra: Partial<ResearchModel> = {}): ResearchModel => ({
  name,
  description: "",
  fields: [f("a")],
  id_format: ["a"],
  ...extra,
})

describe("validateModel", () => {
  it("accepts a valid model", () => {
    expect(validateModel(m("Sample"), []).summary).toEqual([])
  })
  it("rejects duplicate, blank and reserved keys", () => {
    const e = validateModel(m("Sample", { fields: [f("a"), f("a "), f(""), f("item_id"), f("ID")], id_format: ["a"] }), [])
    expect(e.fields[0].key).toMatch(/more than once/)
    expect(e.fields[2].key).toMatch(/required/)
    expect(e.fields[3].key).toMatch(/reserved/)
    expect(e.fields[4].key).toMatch(/reserved/)
    expect(validateModel(m("Sample", { fields: [f("Save"), f("_x"), f("a.b"), f("a__b")] }), []).fields.map((x) => Boolean(x.key))).toEqual([true, true, true, true])
  })
  it("treats keys as case-sensitive", () => {
    expect(validateModel(m("Sample", { fields: [f("a"), f("A")] }), []).summary).toEqual([])
  })
  it("rejects unknown type, comma/empty choices and bad regex", () => {
    const e = validateModel(
      m("Sample", {
        fields: [
          f("a", { type: "blob" as never }),
          f("b", { type: "select", choices: ["x,y"] }),
          f("c", { type: "select", choices: [" ", ""] }),
          f("d", { regex: "(" }),
        ],
      }),
      []
    )
    expect(e.fields.map((x) => Object.keys(x).filter((k) => x[k as keyof typeof x]))).toEqual([["type"], ["choices"], ["choices"], ["regex"]])
  })
  it("rejects self and cyclic parents but allows a clean parent", () => {
    const models = [m("Parent"), m("Child", { reference_model: "Parent" })]
    expect(validateModel(m("Parent", { reference_model: "Parent" }), models, "Parent").reference).toMatch(/itself/)
    expect(validateModel(m("Parent", { reference_model: "Child" }), models, "Parent").reference).toMatch(/circular/)
    expect(validateModel(m("Other", { reference_model: "Parent" }), models).reference).toBeUndefined()
  })
  it("requires id_format to reference existing attributes and unique names", () => {
    expect(validateModel(m("Sample", { id_format: ["gone"] }), []).idFormat).toMatch(/gone/)
    expect(validateModel(m("Sample"), [m("Sample")]).name).toMatch(/exists/)
    expect(validateModel(m("Sample"), [m("Sample")], "Sample").name).toBeUndefined()
  })
})

describe("helpers", () => {
  it("normalizeChoices trims and drops blanks", () => {
    expect(normalizeChoices([" a ", "", "  ", "b"])).toEqual(["a", "b"])
  })
  it("referenceReaches survives pre-existing cycles", () => {
    const models = [m("A", { reference_model: "B" }), m("B", { reference_model: "A" })]
    expect(referenceReaches("A", "Z", models)).toBe(false)
    expect(referenceReaches("A", "B", models)).toBe(true)
  })
  it("renameIdFormatKey keeps the identifier in sync", () => {
    expect(renameIdFormatKey(["a", "b"], "a", "c")).toEqual(["c", "b"])
  })
  it("cleanModelForSave trims and strips UI flags", () => {
    const out = cleanModelForSave(
      m(" Sample ", { fields: [f(" a ", { type: "select", choices: [" x ", ""], fromTSV: true })], id_format: [" a "] })
    )
    expect(out.name).toBe("Sample")
    expect(out.id_format).toEqual(["a"])
    expect(out.fields[0]).toEqual({ key: "a", type: "select", required: false, choices: ["x"] })
  })
})
