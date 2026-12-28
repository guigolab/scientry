/** The eight labelling-tape colours; each model in a project wears one (see `--tape-*` in globals.css). */
export const TAPES = ["yellow", "orange", "pink", "violet", "blue", "teal", "green", "white"] as const
export type TapeColor = (typeof TAPES)[number]

/**
 * A model's tape is its position in the project's model list (schema and lookup both return models
 * in creation order), so every view agrees without storing anything.
 * shortcut: deleting a model shifts the colours of the models created after it; persist a colour on the model if that bites.
 */
export function tapeOf(modelNames: readonly string[], name: string): TapeColor {
  const i = modelNames.indexOf(name)
  return TAPES[(i < 0 ? 0 : i) % TAPES.length]
}

export interface TreeNode {
  name: string
  parent?: string
}

export interface TreeLayout {
  /** depth (0 = root) and leaf-order slot of each model; slots are centred over their children. */
  pos: Record<string, { depth: number; slot: number }>
  maxDepth: number
  slots: number
}

/** Top-down layout for the model tree (each model has at most one `reference_model`, so it is a forest). */
export function layoutTree(nodes: readonly TreeNode[]): TreeLayout {
  const names = new Set(nodes.map((n) => n.name))
  const kids = new Map<string, string[]>()
  for (const n of nodes) {
    const p = n.parent && names.has(n.parent) ? n.parent : undefined
    if (p) kids.set(p, [...(kids.get(p) ?? []), n.name])
  }
  const pos: TreeLayout["pos"] = {}
  let slots = 0
  const place = (name: string, depth: number): number => {
    if (pos[name]) return pos[name].slot // guards against a malformed cycle
    pos[name] = { depth, slot: 0 }
    const children = kids.get(name) ?? []
    if (!children.length) return (pos[name].slot = slots++)
    const s = children.map((c) => place(c, depth + 1))
    return (pos[name].slot = (Math.min(...s) + Math.max(...s)) / 2)
  }
  for (const n of nodes) if (!n.parent || !names.has(n.parent)) place(n.name, 0)
  for (const n of nodes) if (!pos[n.name]) place(n.name, 0) // nodes only reachable through a cycle
  const maxDepth = Math.max(0, ...Object.values(pos).map((p) => p.depth))
  return { pos, maxDepth, slots: Math.max(slots, 1) }
}

/** The model itself plus every ancestor and descendant: what stays lit when a model is focused. */
export function lineageOf(nodes: readonly TreeNode[], name: string): Set<string> {
  const out = new Set([name])
  const byName = new Map(nodes.map((n) => [n.name, n]))
  for (let p = byName.get(name)?.parent; p && !out.has(p); p = byName.get(p)?.parent) out.add(p)
  const down = (n: string) => nodes.filter((m) => m.parent === n && !out.has(m.name)).forEach((m) => (out.add(m.name), down(m.name)))
  down(name)
  return out
}
