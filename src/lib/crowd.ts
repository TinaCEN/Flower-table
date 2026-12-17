export type CrowdBody = {
  id: string
  x: number
  z: number
  base: number
  mouthY: number
  pts: { x: number; y: number }[]
  wide: number
  pinned: boolean
  leanX: number
  leanZ: number
}

const PAD = 0.04
const SPEED = 2.6

let touching = new Set<string>()
let held: string | null = null
let heldTarget: { x: number; z: number } | null = null

export function holdJar(id: string | null) {
  held = id
  if (!id) heldTarget = null
}

export function heldJar() {
  return held
}

export function aimJar(x: number, z: number) {
  if (!held) return
  heldTarget = { x, z }
}

export function heldAim() {
  return heldTarget
}

export function clampSpot(x: number, z: number, radius: number): [number, number] {
  const mx = Math.max(0.35, 2.2 - radius - 0.02)
  const mz = Math.max(0.28, 1.64 - radius - 0.02)
  return [Math.max(-mx, Math.min(mx, x)), Math.max(-mz, Math.min(mz, z))]
}

function radiusAt(pts: { x: number; y: number }[], y: number) {
  if (pts.length === 0) return 0.12
  if (y <= pts[0].y) return pts[0].x
  const last = pts[pts.length - 1]
  if (y >= last.y) return last.x
  let i = 1
  while (i < pts.length - 1 && pts[i].y < y) i++
  const a = pts[i - 1]
  const b = pts[i]
  const span = b.y - a.y || 1
  const t = Math.min(1, Math.max(0, (y - a.y) / span))
  return a.x + (b.x - a.x) * t
}

export function bodyReach(body: Pick<CrowdBody, 'pts' | 'wide'>) {
  let reach = 0.12
  for (const point of body.pts) reach = Math.max(reach, point.x)
  return reach * body.wide
}

function diskReach(body: CrowdBody, y0: number, y1: number) {
  let reach = 0
  const steps = 8
  const lean = Math.hypot(body.leanX, body.leanZ)
  for (let i = 0; i <= steps; i++) {
    const y = y0 + ((y1 - y0) * i) / steps
    const local = y - body.base
    const radius = radiusAt(body.pts, local) * body.wide
    const t = body.mouthY > 1e-4 ? Math.min(1, Math.max(0, local / body.mouthY)) : 0
    reach = Math.max(reach, radius + lean * t)
  }
  return reach
}

export function solidOverlap(a: CrowdBody, b: CrowdBody) {
  return contactOf(a, b)?.overlap ?? 0
}

function contactOf(a: CrowdBody, b: CrowdBody) {
  const y0 = Math.max(a.base, b.base)
  const y1 = Math.min(a.base + a.mouthY, b.base + b.mouthY)
  if (y1 < y0) return null
  const need = diskReach(a, y0, y1) + diskReach(b, y0, y1) + PAD
  let dx = b.x - a.x
  let dz = b.z - a.z
  let horiz = Math.hypot(dx, dz)
  if (horiz < 1e-4) {
    const angle = (a.x + b.z + 1) * 1.7
    dx = Math.cos(angle)
    dz = Math.sin(angle)
    horiz = 0
  }
  const overlap = need - horiz
  if (overlap <= 0.001) return null
  return { overlap, nx: horiz < 1e-4 ? dx : dx / horiz, nz: horiz < 1e-4 ? dz : dz / horiz }
}

function shares(a: CrowdBody, b: CrowdBody): [number, number] {
  if (a.pinned && b.pinned) return [0, 0]
  if (a.pinned) return [0, 1]
  if (b.pinned) return [1, 0]
  const aRising = a.base < 0.01
  const bRising = b.base < 0.01
  if (aRising && !bRising) return [0.08, 0.92]
  if (bRising && !aRising) return [0.92, 0.08]
  return [0.5, 0.5]
}

function tryMove(body: CrowdBody, dx: number, dz: number, force = false) {
  if ((!force && body.pinned) || (Math.abs(dx) < 1e-8 && Math.abs(dz) < 1e-8)) return { x: 0, z: 0 }
  const [x, z] = clampSpot(body.x + dx, body.z + dz, bodyReach(body))
  const applied = { x: x - body.x, z: z - body.z }
  body.x = x
  body.z = z
  return applied
}

function shoveApart(a: CrowdBody, b: CrowdBody, nx: number, nz: number, distance: number) {
  const [sa, sb] = shares(a, b)
  const gotA = tryMove(a, -nx * distance * sa, -nz * distance * sa)
  const gotB = tryMove(b, nx * distance * sb, nz * distance * sb)
  const alongA = gotA.x * nx + gotA.z * nz
  const alongB = gotB.x * nx + gotB.z * nz
  const missing = distance - (alongB - alongA)
  if (missing > 0.0004) {
    if (!b.pinned) tryMove(b, nx * missing, nz * missing)
    else if (!a.pinned) tryMove(a, -nx * missing, -nz * missing)
    else {
      tryMove(a, -nx * missing * 0.5, -nz * missing * 0.5, true)
      tryMove(b, nx * missing * 0.5, nz * missing * 0.5, true)
    }
  }
  return Math.hypot(gotA.x, gotA.z) + Math.hypot(gotB.x, gotB.z)
}

export function relaxCrowd(bodies: CrowdBody[], dt: number, sound = true) {
  const stepCap = sound ? SPEED * Math.min(0.05, Math.max(0.001, dt)) : Math.max(0.22, SPEED * dt)
  const next = new Set<string>()
  const bumps: { id: string; nx: number; nz: number }[] = []
  let moved = false
  const mark = (body: CrowdBody, x0: number, z0: number) => {
    if (Math.hypot(body.x - x0, body.z - z0) > 0.00005) moved = true
  }

  for (let pass = 0; pass < 12; pass++) {
    let pending = false
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i]
        const b = bodies[j]
        const hit = contactOf(a, b)
        if (!hit) continue
        pending = true
        const { overlap, nx, nz } = hit
        const step = Math.min(overlap, Math.max(stepCap, overlap * 0.85))
        const [sa, sb] = shares(a, b)
        const ax = a.x
        const az = a.z
        const bx = b.x
        const bz = b.z
        const shifted = shoveApart(a, b, nx, nz, step)
        if (shifted < step * 0.35 && overlap > 0.01) {
          const side = Math.min(overlap, Math.max(stepCap, overlap * 0.5))
          tryMove(a, -nz * side, nx * side)
          tryMove(b, nz * side, -nx * side)
          const cx = bodies.reduce((sum, body) => sum + body.x, 0) / bodies.length
          const cz = bodies.reduce((sum, body) => sum + body.z, 0) / bodies.length
          const spread = (body: CrowdBody) => {
            const ox = body.x - cx
            const oz = body.z - cz
            const len = Math.hypot(ox, oz) || 1
            tryMove(body, (ox / len) * side * 0.65, (oz / len) * side * 0.65)
          }
          spread(a)
          spread(b)
        }
        const left = contactOf(a, b)
        if (left && (a.pinned || b.pinned)) {
          if (a.pinned && !b.pinned) tryMove(a, -left.nx * left.overlap, -left.nz * left.overlap, true)
          else if (b.pinned && !a.pinned) tryMove(b, left.nx * left.overlap, left.nz * left.overlap, true)
          else {
            tryMove(a, -left.nx * left.overlap * 0.5, -left.nz * left.overlap * 0.5, true)
            tryMove(b, left.nx * left.overlap * 0.5, left.nz * left.overlap * 0.5, true)
          }
        }
        mark(a, ax, az)
        mark(b, bx, bz)
        if (!sound || overlap < 0.018) continue
        const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`
        if (!touching.has(key)) {
          if (sa > 0) bumps.push({ id: a.id, nx, nz })
          if (sb > 0) bumps.push({ id: b.id, nx: -nx, nz: -nz })
        }
        next.add(key)
      }
    }
    if (!pending) break
  }

  const crowded = bodies.filter((body) => bodies.some((other) => other !== body && contactOf(body, other)))
  if (crowded.length > 0) {
    const cx = bodies.reduce((sum, body) => sum + body.x, 0) / bodies.length
    const cz = bodies.reduce((sum, body) => sum + body.z, 0) / bodies.length
    for (const body of crowded) {
      const hit = bodies.reduce((worst, other) => {
        if (other === body) return worst
        const extra = solidOverlap(body, other)
        return extra > worst ? extra : worst
      }, 0)
      let ox = body.x - cx
      let oz = body.z - cz
      const len = Math.hypot(ox, oz)
      if (len < 1e-4) {
        const angle = body.x * 3 + bodies.indexOf(body)
        ox = Math.cos(angle)
        oz = Math.sin(angle)
      } else {
        ox /= len
        oz /= len
      }
      const beforeX = body.x
      const beforeZ = body.z
      tryMove(body, ox * hit, oz * hit, true)
      mark(body, beforeX, beforeZ)
    }
  }

  if (sound) touching = next
  return { moved, bumps }
}
