export type CrowdBody = {
  id: string
  x: number
  z: number
  base: number
  mouthY: number
  pts: { x: number; y: number }[]
  wide: number
  pinned: boolean
}

const PAD = 0.04
const SPEED = 2.6

let touching = new Set<string>()
let held: string | null = null

export function holdJar(id: string | null) {
  held = id
}

export function heldJar() {
  return held
}

export function clampSpot(x: number, z: number, radius: number): [number, number] {
  const mx = Math.max(0.55, 2.12 - radius)
  const mz = Math.max(0.42, 1.52 - radius)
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

export function solidOverlap(a: CrowdBody, b: CrowdBody) {
  const need = clearance(a, b)
  return need - Math.hypot(a.x - b.x, a.z - b.z)
}

function clearance(a: CrowdBody, b: CrowdBody) {
  const y0 = Math.max(a.base, b.base)
  const y1 = Math.min(a.base + a.mouthY, b.base + b.mouthY)
  if (y1 < y0) return 0
  let need = 0
  const steps = 8
  for (let i = 0; i <= steps; i++) {
    const y = y0 + ((y1 - y0) * i) / steps
    const ra = radiusAt(a.pts, y - a.base) * a.wide
    const rb = radiusAt(b.pts, y - b.base) * b.wide
    need = Math.max(need, ra + rb + PAD)
  }
  return need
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

function tryMove(body: CrowdBody, dx: number, dz: number) {
  if (body.pinned || (Math.abs(dx) < 1e-8 && Math.abs(dz) < 1e-8)) return { x: 0, z: 0 }
  const [x, z] = clampSpot(body.x + dx, body.z + dz, bodyReach(body))
  const applied = { x: x - body.x, z: z - body.z }
  body.x = x
  body.z = z
  return applied
}

export function relaxCrowd(bodies: CrowdBody[], dt: number, sound = true) {
  const stepCap = sound ? SPEED * Math.min(0.05, Math.max(0.001, dt)) : Math.max(0.22, SPEED * dt)
  const next = new Set<string>()
  const bumps: { id: string; nx: number; nz: number }[] = []
  let moved = false

  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i]
        const b = bodies[j]
        const need = clearance(a, b)
        let dx = b.x - a.x
        let dz = b.z - a.z
        let horiz = Math.hypot(dx, dz)
        if (horiz < 1e-4) {
          const angle = (i * 5 + j) * 1.3
          dx = Math.cos(angle)
          dz = Math.sin(angle)
          horiz = 0
        }
        const overlap = need - horiz
        if (overlap <= 0.001) continue
        const nx = horiz < 1e-4 ? dx : dx / horiz
        const nz = horiz < 1e-4 ? dz : dz / horiz
        const step = Math.min(overlap, stepCap)
        const [sa, sb] = shares(a, b)
        const ax = a.x
        const az = a.z
        const bx = b.x
        const bz = b.z
        const gotA = tryMove(a, -nx * step * sa, -nz * step * sa)
        const gotB = tryMove(b, nx * step * sb, nz * step * sb)
        const alongA = gotA.x * nx + gotA.z * nz
        const alongB = gotB.x * nx + gotB.z * nz
        const missing = step - (alongB - alongA)
        if (missing > 0.0004) {
          if (!b.pinned) tryMove(b, nx * missing, nz * missing)
          else if (!a.pinned) tryMove(a, -nx * missing, -nz * missing)
        }
        const shifted = Math.hypot(a.x - ax, a.z - az) + Math.hypot(b.x - bx, b.z - bz)
        if (shifted < step * 0.25 && overlap > 0.02) {
          const side = Math.min(overlap, stepCap) * 0.8
          if (!a.pinned) tryMove(a, -nz * side, nx * side)
          if (!b.pinned) tryMove(b, nz * side * 0.65, -nx * side * 0.65)
        }
        if (Math.hypot(a.x - ax, a.z - az) > 0.00005 || Math.hypot(b.x - bx, b.z - bz) > 0.00005) moved = true
        if (!sound || overlap < 0.018) continue
        const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`
        if (!touching.has(key)) {
          if (sa > 0) bumps.push({ id: a.id, nx, nz })
          if (sb > 0) bumps.push({ id: b.id, nx: -nx, nz: -nz })
        }
        next.add(key)
      }
    }
  }

  if (sound) touching = next
  return { moved, bumps }
}
