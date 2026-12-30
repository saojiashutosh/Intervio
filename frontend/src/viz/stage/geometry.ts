import type { NodeKind, StageNode, NodePatch, StageScene } from '../../types'

/** Isometric projection: one world cell is 56 px across and 32 px deep on screen. */
export const UX = 56
export const UY = 32
export const iso = (x: number, y: number, z = 0) => ({ x: (x - y) * UX, y: (x + y) * UY - z })

/** Height (px) of each node shape above the floor. */
export const HEIGHT: Record<NodeKind, number> = { cube: 52, db: 46, crowd: 12, device: 30, dot: 12, zone: 0, ring: 0, table: 46, class: 46 }
/** How far a link stops short of the node centre so arrowheads stay visible. */
export const RADIUS: Record<NodeKind, number> = { cube: 60, db: 50, crowd: 58, device: 48, dot: 13, zone: 0, ring: 0, table: 50, class: 50 }
/** Cube nodes can take another shape through their icon: a flat array cell, a stack plate or a round tree/graph node. */
export const SHAPES: Record<string, { h: number; radius: number; ext: { l: number; r: number; t: number; b: number } }> = {
  cell: { h: 18, radius: 46, ext: { l: 50, r: 50, t: 18 + 24 + 16, b: 30 } },
  plate: { h: 14, radius: 52, ext: { l: 56, r: 56, t: 14 + 24 + 16, b: 30 } },
  /** A small cube: a node of a tree or a graph. */
  cubelet: { h: 28, radius: 30, ext: { l: 38, r: 38, t: 28 + 24 + 16, b: 22 } },
  crate: { h: 32, radius: 36, ext: { l: 58, r: 58, t: 32 + 24 + 16, b: 30 } },
  /** A flat list item: one row of a stack (a column) or one place in a queue (a row). Drawn in screen space, not on the iso floor. */
  tile: { h: 34, radius: 56, ext: { l: 58, r: 58, t: 34 + 24 + 16, b: 10 } },
  ball: { h: 52, radius: 32, ext: { l: 36, r: 36, t: 52 + 24 + 16, b: 22 } },
}
export const shapeOf = (n: StageNode) => (n.kind === 'cube' && n.icon ? SHAPES[n.icon] : undefined)
export const heightOf = (n: StageNode) => shapeOf(n)?.h ?? HEIGHT[n.kind]
export const radiusOf = (n: StageNode) => shapeOf(n)?.radius ?? RADIUS[n.kind]
export const CROWD_W = 1.8
export const CROWD_D = 1.3
/** Thickness (px) of a zone drawn as a raised slab: the platform a pile stands on, and the low tray beside it. Blocks rest at this z. */
export const SLAB_H: Record<string, number> = { platform: 30, tray: 14, strip: 22 }
/** Distance between the centres of two neighbouring slots on a memory strip, in cells. */
export const SLOT = 1.15
/** Distance between the centres of two neighbouring squares on a grid platform (n queens, a maze, a table), in cells. */
export const GRID_SP = 1.35
/** Width (px) reserved at the left of a scene that has an operations panel. */
export const OPS_W = 140

export const anchor = (n: StageNode, x: number, y: number, z = 0) => iso(x, y, heightOf(n) / 2 + z)

export function pillWidth(text: string, icon?: string, bar = false) {
  return Math.max(30, text.length * 6.9 + 18 + (icon ? 17 : 0) + (bar ? 50 : 0))
}

/** The position and visibility of every node at a given step, after applying each step's patches in order. */
export function foldState(scene: StageScene, upTo: number) {
  const patch: Record<string, NodePatch> = {}
  let hud = scene.steps[0]?.hud ?? []
  for (let k = 0; k <= upTo && k < scene.steps.length; k++) {
    const s = scene.steps[k]
    if (s.set) for (const [id, p] of Object.entries(s.set)) patch[id] = { ...patch[id], ...p }
    if (s.hud) hud = s.hud
  }
  return { patch, hud }
}

export function visibleAt(n: StageNode, p: NodePatch | undefined, step: number) {
  if (p?.hidden) return false
  if (n.from !== undefined && step < n.from) return false
  if (n.until !== undefined && step > n.until) return false
  return true
}

/** How far a node reaches from its floor centre, in screen px, counting its widest pill. */
function reach(n: StageNode, pillTexts: { text: string; icon?: string }[], hasLoad: boolean) {
  const w = n.w ?? CROWD_W, d = n.h ?? CROWD_D
  const ext =
    shapeOf(n) ? shapeOf(n)!.ext
    : n.kind === 'cube' ? { l: 58, r: 58, t: HEIGHT.cube + UY + 16, b: 38 }
    : n.kind === 'db' ? { l: 46, r: 46, t: HEIGHT.db + 21 + 16, b: 21 + 34 }
    : n.kind === 'crowd' ? { l: (w + d) * UX / 2 + 8, r: (w + d) * UX / 2 + 8, t: (w + d) * UY / 2 + 44, b: (w + d) * UY / 2 + 40 }
    : n.kind === 'device' ? { l: 62, r: 62, t: 66, b: 60 }
    : n.kind === 'dot' ? { l: 22, r: 22, t: 40, b: 16 }
    : n.kind === 'zone' && n.icon === 'well' ? { l: 70, r: 150, t: (n.r ?? 120) + 30, b: 34 }
    : n.kind === 'zone' && n.icon && SLAB_H[n.icon] ? { l: ((n.w ?? 3) + (n.h ?? 3)) * UX / 2 + 10, r: ((n.w ?? 3) + (n.h ?? 3)) * UX / 2 + 10, t: ((n.w ?? 3) + (n.h ?? 3)) * UY / 2 + SLAB_H[n.icon] + 8, b: ((n.w ?? 3) + (n.h ?? 3)) * UY / 2 + 30 }
    : n.kind === 'zone' && n.icon === 'lane' ? { l: (n.w ?? 8) * UX / 2 + 56, r: (n.w ?? 8) * UX / 2 + 56, t: 76, b: 52 }
    : n.kind === 'zone' ? { l: ((n.w ?? 3) + (n.h ?? 3)) * UX / 2 + 10, r: ((n.w ?? 3) + (n.h ?? 3)) * UX / 2 + 10, t: ((n.w ?? 3) + (n.h ?? 3)) * UY / 2 + 8, b: ((n.w ?? 3) + (n.h ?? 3)) * UY / 2 + 28 }
    : { l: (n.r ?? 2) * UX * Math.SQRT2 + 18, r: (n.r ?? 2) * UX * Math.SQRT2 + 18, t: (n.r ?? 2) * UY * Math.SQRT2 + 18, b: (n.r ?? 2) * UY * Math.SQRT2 + 18 }
  const widest = Math.max(0, ...pillTexts.map((p) => pillWidth(p.text, p.icon))) / 2 + 6
  const stack = pillTexts.length ? 28 : 0
  return { l: Math.max(ext.l, widest), r: Math.max(ext.r, widest), t: ext.t + stack + (hasLoad ? 28 : 0), b: ext.b }
}

/** Smallest box (in screen px) that holds every node at every step, so the picture never jumps between steps. */
export function sceneBounds(scene: StageScene) {
  if (!scene.nodes.length) return { x: 0, y: 0, w: 1, h: 1 }
  let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity
  for (const n of scene.nodes) {
    const pills: { text: string; icon?: string }[] = []
    let load = false
    const spots = [{ x: n.x, y: n.y, z: n.z ?? 0 }]
    for (const s of scene.steps) {
      const p = s.set?.[n.id]
      if (!p) continue
      if (p.pill) pills.push(p.pill)
      if (p.load != null) load = true
      if (p.x !== undefined || p.y !== undefined || p.z !== undefined) spots.push({ x: p.x ?? n.x, y: p.y ?? n.y, z: p.z ?? n.z ?? 0 })
    }
    if (n.label && (n.kind === 'db' || n.kind === 'crowd' || n.kind === 'device')) pills.push({ text: n.label, icon: 'users' })
    const e = reach(n, pills, load)
    for (const sp of spots) {
      const o = iso(sp.x, sp.y, sp.z)
      l = Math.min(l, o.x - e.l); r = Math.max(r, o.x + e.r); t = Math.min(t, o.y - e.t); b = Math.max(b, o.y + e.b)
    }
  }
  if (scene.ops) l -= OPS_W
  if (scene.nodes.some((n) => n.arc)) t -= 80   // room for a block to fly up and over without being cut off
  // A narrow or short scene (a single stack, say) would otherwise be scaled up to fill the page and look huge: keep a minimum size and centre it.
  const MIN_W = 760, MIN_H = 330
  const pad = 10
  let w = r - l + pad * 2, h = b - t + pad * 2, x = l - pad, y = t - pad
  if (w < MIN_W) { x -= (MIN_W - w) / 2; w = MIN_W }
  if (h < MIN_H) { y -= (MIN_H - h) / 2; h = MIN_H }
  return { x, y, w, h }
}
