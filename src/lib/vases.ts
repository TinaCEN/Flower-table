import { LatheGeometry, Vector2, type BufferGeometry } from 'three'
import { BODY_COLORS, GLAZE_COLORS } from '@/lib/colors'
import { bodyReach, clampSpot, relaxCrowd, solidOverlap, type CrowdBody } from '@/lib/crowd'
import { intRange, mulberry32, pick, range, type Rng } from '@/lib/random'
import type { Vase, VasePattern, VaseShape } from '@/types'

export const VASE_SHAPES: VaseShape[] = ['belly', 'bottle', 'bowl', 'tube', 'urn', 'bud', 'pitcher', 'cup']

export const SHAPE_NAME: Record<VaseShape, string> = {
  belly: 'Belly jar',
  bottle: 'Narrow bottle',
  bowl: 'Wide bowl',
  tube: 'Straight vase',
  urn: 'Tall urn',
  bud: 'Little jar',
  pitcher: 'Pitcher',
  cup: 'Short cup',
}

const PATTERNS: VasePattern[] = ['solid', 'stripes', 'dots', 'grid', 'sprinkles', 'waves', 'checker', 'blush']

export function vaseTitle(vase: Vase) {
  const name = SHAPE_NAME[vase.shape]
  if (vase.squish > 1) return `Square ${name.toLowerCase()}`
  return name
}

function profile(shape: VaseShape, H: number, R: number): [number, number][] {
  const p = (y: number, r: number): [number, number] => [y * H, r * R]
  switch (shape) {
    case 'belly':
      return [p(0, 0.42), p(0.08, 0.62), p(0.32, 1), p(0.58, 0.78), p(0.78, 0.36), p(0.9, 0.3), p(1, 0.4)]
    case 'bottle':
      return [p(0, 0.55), p(0.08, 0.72), p(0.4, 0.84), p(0.66, 0.46), p(0.84, 0.22), p(0.94, 0.2), p(1, 0.28)]
    case 'bowl':
      return [p(0, 0.34), p(0.1, 0.62), p(0.4, 1), p(0.75, 0.96), p(0.92, 0.84), p(1, 0.9)]
    case 'tube':
      return [p(0, 0.78), p(0.06, 0.96), p(0.5, 1), p(0.88, 0.96), p(1, 0.9)]
    case 'urn':
      return [p(0, 0.38), p(0.1, 0.58), p(0.38, 1), p(0.62, 0.74), p(0.8, 0.4), p(0.92, 0.48), p(1, 0.66)]
    case 'bud':
      return [p(0, 0.46), p(0.16, 0.78), p(0.48, 1), p(0.74, 0.7), p(0.9, 0.42), p(1, 0.48)]
    case 'pitcher':
      return [p(0, 0.48), p(0.12, 0.74), p(0.5, 0.92), p(0.78, 0.7), p(0.9, 0.5), p(1, 0.58)]
    case 'cup':
      return [p(0, 0.62), p(0.1, 0.84), p(0.45, 0.9), p(0.8, 0.98), p(1, 1)]
  }
}

const SQUARE_AMOUNT = 0.8
export const SQUARE_SPREAD = 1 + (Math.SQRT2 - 1) * SQUARE_AMOUNT

export function spreadScale(vase: { squish: number }) {
  return vase.squish > 1 ? SQUARE_SPREAD : 1
}

function squarify(geometry: BufferGeometry, amount: number) {
  const position = geometry.attributes.position
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const z = position.getZ(i)
    const len = Math.hypot(x, z)
    if (len < 1e-4) continue
    const reach = Math.max(Math.abs(x), Math.abs(z)) / len
    const factor = 1 + (1 / reach - 1) * amount
    position.setX(i, x * factor)
    position.setZ(i, z * factor)
  }
  position.needsUpdate = true
}

function catmull(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t
  const t3 = t2 * t
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
}

function smooth(raw: [number, number][], samples = 32) {
  const pts: Vector2[] = []
  const top = raw[raw.length - 1][0]
  for (let i = 0; i < samples; i++) {
    const y = (i / (samples - 1)) * top
    let idx = 0
    while (idx < raw.length - 2 && raw[idx + 1][0] < y) idx++
    const p0 = raw[Math.max(0, idx - 1)]
    const p1 = raw[idx]
    const p2 = raw[Math.min(raw.length - 1, idx + 1)]
    const p3 = raw[Math.min(raw.length - 1, idx + 2)]
    const span = p2[0] - p1[0] || 1
    const t = Math.min(1, Math.max(0, (y - p1[0]) / span))
    const r = Math.max(0.02, catmull(p0[1], p1[1], p2[1], p3[1], t))
    pts.push(new Vector2(r, y))
  }
  return pts
}

export type VaseCollar = {
  pts: Vector2[]
  mouthR: number
  rimR: number
  mouthY: number
  bellyR: number
  bellyY: number
}

export type VaseMetrics = VaseCollar & {
  geometry: LatheGeometry
}

const geoCache = new Map<string, VaseMetrics>()

export function collarOf(vase: Pick<Vase, 'shape' | 'height' | 'radius'>): VaseCollar {
  const pts = smooth(profile(vase.shape, vase.height, vase.radius))
  const top = pts.slice(-5)
  let bellyR = 0
  let bellyY = 0
  for (const point of pts) {
    if (point.x > bellyR) {
      bellyR = point.x
      bellyY = point.y
    }
  }
  return {
    pts,
    mouthR: Math.min(...top.map((point) => point.x)),
    rimR: pts[pts.length - 1].x,
    mouthY: pts[pts.length - 1].y,
    bellyR,
    bellyY,
  }
}

export function metricsFor(vase: Vase): VaseMetrics {
  const hit = geoCache.get(vase.id)
  if (hit) return hit
  const collar = collarOf(vase)
  const geometry = new LatheGeometry(collar.pts, 40)
  if (vase.squish > 1) squarify(geometry, SQUARE_AMOUNT)
  geometry.computeVertexNormals()
  const metrics = { ...collar, geometry }
  geoCache.set(vase.id, metrics)
  return metrics
}

export function disposeVaseGeometries() {
  for (const item of geoCache.values()) item.geometry.dispose()
  geoCache.clear()
}

function layout(count: number, rng: Rng): [number, number][] {
  const pts: [number, number][] = []
  let minD = 0.86
  let guard = 0
  while (pts.length < count && guard < 2400) {
    guard++
    if (guard % 500 === 0) minD *= 0.86
    const x = (rng() + rng() - 1) * 1.45
    const z = (rng() + rng() - 1) * 1.02
    if (pts.every(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 > minD * minD)) pts.push([x, z])
  }
  while (pts.length < count) pts.push([(rng() - 0.5) * 2, (rng() - 0.5) * 1.4])
  return pts
}

function reachOf(vase: Vase) {
  return bodyReach(crowdBody(vase))
}

export function spawnVase(existing: Vase[], seed: number): Vase {
  const rng = mulberry32(seed || 1)
  const vase = makeVases(1, seed)[0]
  vase.id = `vase-${(seed || 1).toString(36)}-${existing.length}`
  const reach = reachOf(vase)
  let home = clampSpot((rng() - 0.5) * 2.4, (rng() - 0.5) * 1.6, reach)
  let best = -Infinity
  for (let i = 0; i < 64; i++) {
    const spot = clampSpot((rng() - 0.5) * 3.6, (rng() - 0.5) * 2.6, reach)
    let clear = Infinity
    for (const other of existing) {
      clear = Math.min(clear, Math.hypot(other.home[0] - spot[0], other.home[1] - spot[1]) - reachOf(other) - reach)
    }
    if (clear > best) {
      best = clear
      home = spot
    }
    if (clear > 0.05) break
  }
  vase.home = home
  return vase
}

export function fillBench(vases: Vase[], seed = 1): Vase[] {
  const next = vases.slice(0, 8)
  let n = seed || 1
  while (next.length < 8) next.push(spawnVase(next, n++))
  return next
}

export function makeVases(count: number, seed: number): Vase[] {
  const rng = mulberry32(seed || 1)
  const shapes = [...VASE_SHAPES]
  for (let i = shapes.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[shapes[i], shapes[j]] = [shapes[j], shapes[i]]
  }
  const homes = layout(count, rng)
  const vases = homes.map((home, i) => {
    const shape = shapes[i % shapes.length]
    const tall = shape === 'bottle' || shape === 'tube' || shape === 'urn'
    const height = tall ? range(rng, 0.98, 1.42) : range(rng, 0.5, 0.88)
    const radius =
      shape === 'bowl' ? range(rng, 0.46, 0.6) : shape === 'bottle' ? range(rng, 0.28, 0.38) : range(rng, 0.34, 0.5)
    const squish = rng() < 0.36 ? 1.2 : 1
    const footprint = radius * (squish > 1 ? 1.08 : 0.78)
    return {
      id: `vase-${seed.toString(36)}-${i}`,
      shape,
      pattern: pick(rng, PATTERNS),
      height,
      radius,
      squish,
      yaw: range(rng, 0, Math.PI * 2),
      body: pick(rng, BODY_COLORS),
      glaze: GLAZE_COLORS[i % GLAZE_COLORS.length],
      home,
      footprint,
      seed: intRange(rng, 1, 2 ** 30),
    }
  })
  settleHomes(vases)
  return vases
}

export function crowdBody(vase: Vase, base = 0, pinned = false): CrowdBody {
  const collar = collarOf(vase)
  const scale = spreadScale(vase)
  const pts = collar.pts.map((point) => ({ x: point.x * scale, y: point.y }))
  if (vase.shape === 'pitcher') {
    const reach = vase.radius * 0.86 + vase.height * 0.15 + 0.026
    const mid = vase.height * 0.52
    const band = vase.height * 0.15 + 0.026
    for (const point of pts) {
      if (Math.abs(point.y - mid) <= band) point.x = Math.max(point.x, reach)
    }
  }
  return {
    id: vase.id,
    x: vase.home[0],
    z: vase.home[1],
    base,
    mouthY: collar.mouthY,
    pts,
    wide: 1,
    pinned,
    leanX: 0,
    leanZ: 0,
  }
}

function settleHomes(vases: Vase[]) {
  if (vases.length < 2) return
  const bodies = vases.map((vase) => crowdBody(vase))
  for (let i = 0; i < 180; i++) {
    relaxCrowd(bodies, 0.05, false)
    if (i % 10 !== 9) continue
    let worst = 0
    for (let a = 0; a < bodies.length; a++) {
      for (let b = a + 1; b < bodies.length; b++) worst = Math.max(worst, solidOverlap(bodies[a], bodies[b]))
    }
    if (worst <= 0.001) break
  }
  for (let i = 0; i < vases.length; i++) vases[i].home = [bodies[i].x, bodies[i].z]
}
