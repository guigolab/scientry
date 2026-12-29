import { describe, expect, it } from "vitest"
import type { ResearchFilter, ResearchModel } from "@/types"
import {
  cleanModelForSave,
  MODEL_NAME_FORBIDDEN,
  nameError,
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

describe("nameError", () => {
  it("refuses what would break a url or a TSV column path", () => {
    expect(nameError("Model name", "a/b")).toMatch(/cannot contain/)
    expect(nameError("Model name", "a%b")).toMatch(/cannot contain/)
    expect(nameError("Model name", "Sample 1.5", MODEL_NAME_FORBIDDEN)).toMatch(/cannot contain/)
    expect(nameError("Model name", "a,b", MODEL_NAME_FORBIDDEN)).toMatch(/cannot contain/)
    expect(nameError("Model name", " lead")).toMatch(/space/)
    expect(nameError("Model name", "x".repeat(129))).toMatch(/longer/)
  })
  it("accepts ordinary names, even with a dot where dots are allowed (projects)", () => {
    expect(nameError("Model name", "Sample 1", MODEL_NAME_FORBIDDEN)).toBeUndefined()
    expect(nameError("Project name", "v1.5")).toBeUndefined()
  })
  it("keeps a stored model name that the new rule would refuse (production data stays editable)", () => {
    const stored = { name: "Sample 1.5", fields: [{ key: "a", type: "text" }], id_format: ["a"] } as never
    expect(validateModel(stored, [stored], "Sample 1.5").name).toBeUndefined()
    expect(validateModel({ ...(stored as object), name: "Sample 2.5" } as never, [stored], "Sample 1.5").name).toMatch(/cannot contain/)
  })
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
    // exact-case reserved names: "Save" and "Created" are fine, "save" and "created" are not; "id" is case-insensitive
    expect(validateModel(m("Sample", { fields: [f("Save"), f("Created"), f("save"), f("created")] }), []).fields.map((x) => Boolean(x.key))).toEqual([false, false, true, true])
    // "_" is fine inside a name, not in front: the server loses the values of such an attribute
    expect(validateModel(m("Sample", { fields: [f("a_x"), f("_x"), f("a.b"), f("a__b"), f("$a"), f("_data"), f("_meta")] }), []).fields.map((x) => Boolean(x.key))).toEqual([false, true, true, true, true, true, true])
    // accepted before, but an export had no values for "weight, kg" and a filter on "24" failed
    expect(validateModel(m("Sample", { fields: [f("weight (kg)"), f("day 24"), f("weight, kg"), f("24"), f("slice"), f("self"), f("to_json")] }), []).fields.map((x) => Boolean(x.key))).toEqual([false, false, true, true, true, true, true])
  })
  it("lets a legacy key on the stored model through with a warning, but still blocks duplicates", () => {
    const stored = m("Sample", { fields: [f("created"), f("a")], id_format: ["a"] })
    const edited = m("Sample", { fields: [f("created"), f("a"), f("save")], id_format: ["a"] })
    const e = validateModel(edited, [stored], "Sample")
    expect(e.fields[0].key).toBeUndefined()
    expect(e.fields[0].keyWarning).toMatch(/reserved/)
    expect(e.fields[2].key).toMatch(/reserved/)
    expect(validateModel(m("Sample", { fields: [f("created"), f("created")] }), [stored], "Sample").fields[1].key).toMatch(/more than once/)
    expect(validateModel(edited, [], undefined).fields[0].key).toMatch(/reserved/)
    const underscore = m("Sample", { fields: [f("_x"), f("a")] })
    const kept = validateModel({ ...underscore, fields: [...underscore.fields, f("_y")] }, [underscore], "Sample").fields
    expect([kept[0].key, kept[0].keyWarning, kept[2].key]).toEqual([undefined, expect.stringMatching(/start with \$ or _/), expect.stringMatching(/start with \$ or _/)])
    // "id" is never exempt, even if stored
    const idStored = m("Sample", { fields: [f("ID"), f("a")], id_format: ["a"] })
    expect(validateModel(idStored, [idStored], "Sample").fields[0].key).toMatch(/reserved/)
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

describe("several values in the identifier", () => {
  const tags = f("tags", { type: "select", choices: ["x", "y"], multi: true })
  const inId = m("Sample", { fields: [f("a"), tags], id_format: ["a", "tags"] })

  it("are refused: the form and a file would give the same record two ids", () => {
    expect(validateModel(inId, []).idFormat).toMatch(/several values: tags/)
    expect(validateModel({ ...inId, id_format: ["a"] }, []).idFormat).toBeUndefined()
    expect(validateModel({ ...inId, fields: [f("a"), { ...tags, multi: false }] }, []).idFormat).toBeUndefined()
  })
  it("stay in a stored model that has them, so it can be edited, but cannot be added to one", () => {
    expect(validateModel(inId, [inId], "Sample").idFormat).toBeUndefined()
    expect(validateModel(inId, [{ ...inId, id_format: ["a"] }], "Sample").idFormat).toMatch(/several values/)
    expect(validateModel(inId, [{ ...inId, fields: [f("a"), { ...tags, multi: false }] }], "Sample").idFormat).toMatch(/several values/)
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
      m(" Sample ", { fields: [f(" a ", { type: "select", choices: [" x ", ""], tsvKey: "A", storedKey: "a" })], id_format: [" a "] })
    )
    expect(out.name).toBe("Sample")
    expect(out.id_format).toEqual(["a"])
    expect(out.fields[0]).toEqual({ key: "a", type: "select", required: false, choices: ["x"] })
    expect(out).not.toHaveProperty("renamed_fields")
  })
  it("cleanModelForSave names the stored attributes that got another key", () => {
    const fields = [f("kind ", { storedKey: "type" }), f("same", { storedKey: "same" }), f("brand_new")]
    expect(cleanModelForSave(m("Sample", { fields })).renamed_fields).toEqual({ type: "kind" })
  })
  it("a stored attribute cannot take the name of another stored one in the same save", () => {
    const stored = [m("Sample", { fields: [f("a"), f("b")] })]
    const keyErrors = (fields: ReturnType<typeof f>[]) =>
      validateModel(m("Sample", { fields }), stored, "Sample").fields.map((e) => Boolean(e.key))
    expect(keyErrors([f("c", { storedKey: "a" }), f("b", { storedKey: "b" })])).toEqual([false, false])
    expect(keyErrors([f("b", { storedKey: "a" })])).toEqual([true]) // "b" was removed in this edit
    expect(keyErrors([f("b", { storedKey: "a" }), f("a", { storedKey: "b" })])).toEqual([true, true])
    expect(keyErrors([f("c", { storedKey: "a" }), f("a")])).toEqual([false, true]) // a new "a" next to the renamed one
    expect(keyErrors([f("a"), f("b", { storedKey: "b" })])).toEqual([false, false]) // "a" removed and added again
  })
})
