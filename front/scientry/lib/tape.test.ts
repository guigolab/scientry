import { describe, expect, it } from "vitest"
import { layoutTree, lineageOf, tapeOf } from "./tape"

const models = [
  { name: "fish_line" },
  { name: "specimen", parent: "fish_line" },
  { name: "tissue", parent: "specimen" },
  { name: "imaging", parent: "specimen" },
  { name: "run" },
]

describe("tapeOf", () => {
  it("follows model order and wraps after eight", () => {
    const names = Array.from({ length: 9 }, (_, i) => `m${i}`)
    expect(tapeOf(names, "m0")).toBe("yellow")
    expect(tapeOf(names, "m1")).toBe("orange")
    expect(tapeOf(names, "m8")).toBe("yellow")
    expect(tapeOf(names, "missing")).toBe("yellow")
  })
})

describe("layoutTree", () => {
  it("puts children one level down and centres parents over them", () => {
    const { pos, maxDepth, slots } = layoutTree(models)
    expect(maxDepth).toBe(2)
    expect(slots).toBe(3) // tissue, imaging, run
    expect(pos.tissue).toEqual({ depth: 2, slot: 0 })
    expect(pos.imaging).toEqual({ depth: 2, slot: 1 })
    expect(pos.specimen.slot).toBe(0.5)
    expect(pos.fish_line).toEqual({ depth: 0, slot: 0.5 })
    expect(pos.run).toEqual({ depth: 0, slot: 2 })
  })

  it("treats a dangling parent as a root and survives a cycle", () => {
    expect(layoutTree([{ name: "a", parent: "gone" }]).pos.a).toEqual({ depth: 0, slot: 0 })
    const cyc = layoutTree([{ name: "a", parent: "b" }, { name: "b", parent: "a" }])
    expect(Object.keys(cyc.pos).sort()).toEqual(["a", "b"])
  })
})

describe("lineageOf", () => {
  it("keeps ancestors and descendants, drops siblings and other roots", () => {
    expect([...lineageOf(models, "specimen")].sort()).toEqual(["fish_line", "imaging", "specimen", "tissue"])
    expect([...lineageOf(models, "tissue")].sort()).toEqual(["fish_line", "specimen", "tissue"])
  })
})
