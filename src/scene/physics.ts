type Body = {
  id: string
  x: number
  z: number
  vx: number
  vz: number
  r: number
  homeX: number
  homeZ: number
  spin: number
  spinV: number
}

const bodies = new Map<string, Body>()
let overlap = new Set<string>()

export function syncBodies(vases: { id: string; home: [number, number]; footprint: number }[]) {
  const keep = new Set(vases.map((vase) => vase.id))
  for (const id of bodies.keys()) {
    if (!keep.has(id)) bodies.delete(id)
  }
  for (const vase of vases) {
    const found = bodies.get(vase.id)
    if (found) {
      found.homeX = vase.home[0]
      found.homeZ = vase.home[1]
      found.r = vase.footprint
    } else {
      bodies.set(vase.id, {
        id: vase.id,
        x: vase.home[0],
        z: vase.home[1],
        vx: 0,
        vz: 0,
        r: vase.footprint,
        homeX: vase.home[0],
        homeZ: vase.home[1],
        spin: 0,
        spinV: 0,
      })
    }
  }
}

export function nudgeVase(id: string) {
  const self = bodies.get(id)
  if (!self) return
  let nearest: Body | null = null
  let best = Infinity
  for (const other of bodies.values()) {
    if (other.id === id) continue
    const d = (other.x - self.x) ** 2 + (other.z - self.z) ** 2
    if (d < best) {
      best = d
      nearest = other
    }
  }
  const align = nearest !== null && Math.random() < 0.62
  if (align && nearest) {
    const dx = nearest.x - self.x
    const dz = nearest.z - self.z
    const len = Math.hypot(dx, dz) || 1
    self.vx += (dx / len) * 3.4
    self.vz += (dz / len) * 3.4
    nearest.vx -= (dx / len) * 2.8
    nearest.vz -= (dz / len) * 2.8
    self.spinV += (Math.random() - 0.5) * 7
    nearest.spinV += (Math.random() - 0.5) * 7
    return
  }
  const angle = Math.random() * Math.PI * 2
  self.vx += Math.cos(angle) * 2.6
  self.vz += Math.sin(angle) * 2.6
  self.spinV += (Math.random() - 0.5) * 9
  for (const other of bodies.values()) {
    if (other.id === id) continue
    const dx = other.x - self.x
    const dz = other.z - self.z
    const dist = Math.hypot(dx, dz)
    if (dist < 1.35 && dist > 0.001) {
      other.vx += (dx / dist) * 1.15
      other.vz += (dz / dist) * 1.15
    }
  }
}

let audio: AudioContext | null = null

export function warmAudio() {
  if (!audio) audio = new AudioContext()
  if (audio.state === 'suspended') void audio.resume()
}

function clink(amount: number) {
  if (!audio || audio.state !== 'running') return
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = 'sine'
  osc.frequency.value = 620 + Math.random() * 380
  const now = audio.currentTime
  gain.gain.setValueAtTime(Math.min(0.08, 0.03 + amount * 0.04), now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09)
  osc.connect(gain)
  gain.connect(audio.destination)
  osc.start(now)
  osc.stop(now + 0.1)
}

export function stepPhysics(dt: number) {
  const list = [...bodies.values()]
  for (const body of list) {
    body.vx += (body.homeX - body.x) * 8 * dt
    body.vz += (body.homeZ - body.z) * 8 * dt
    const damp = Math.max(0, 1 - 4.2 * dt)
    body.vx *= damp
    body.vz *= damp
    body.x += body.vx * dt
    body.z += body.vz * dt
    body.spinV += -body.spin * 14 * dt
    body.spinV *= Math.max(0, 1 - 5 * dt)
    body.spin += body.spinV * dt
  }

  const next = new Set<string>()
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]
      const b = list[j]
      const dx = b.x - a.x
      const dz = b.z - a.z
      const dist = Math.hypot(dx, dz) || 0.0001
      const min = a.r + b.r
      if (dist >= min) continue
      const nx = dx / dist
      const nz = dz / dist
      const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz
      const overlapAmount = min - dist
      a.x -= nx * overlapAmount * 0.5
      a.z -= nz * overlapAmount * 0.5
      b.x += nx * overlapAmount * 0.5
      b.z += nz * overlapAmount * 0.5
      if (rel < 0) {
        const push = rel * 0.82
        a.vx += nx * push
        a.vz += nz * push
        b.vx -= nx * push
        b.vz -= nz * push
      }
      const key = `${a.id}|${b.id}`
      next.add(key)
      if (!overlap.has(key) && Math.abs(rel) > 1.15) clink(Math.min(1, Math.abs(rel) / 4))
    }
  }
  overlap = next

  for (const body of list) {
    body.x = Math.max(-1.85, Math.min(1.85, body.x))
    body.z = Math.max(-1.28, Math.min(1.28, body.z))
  }
}

export type Pose = {
  x: number
  z: number
  rotX: number
  rotY: number
  rotZ: number
  squash: number
}

export function poseOf(id: string, home: [number, number]): Pose {
  const body = bodies.get(id)
  if (!body) {
    return { x: home[0], z: home[1], rotX: 0, rotY: 0, rotZ: 0, squash: 0 }
  }
  const speed = Math.hypot(body.vx, body.vz)
  return {
    x: body.x,
    z: body.z,
    rotX: body.vz * 0.07,
    rotY: body.spin * 0.18,
    rotZ: -body.vx * 0.07,
    squash: Math.min(0.09, speed * 0.028),
  }
}
