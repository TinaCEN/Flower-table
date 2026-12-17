type Collider = { y: number; r: number }

export type JarFill = 'empty' | 'soil' | 'water'

type Body = {
  id: string
  homeX: number
  homeZ: number
  mouthY: number
  ox: number
  oz: number
  vx: number
  vz: number
  hit: number
  fill: JarFill
  rings: Collider[]
}

const bodies = new Map<string, Body>()
let touching = new Set<string>()

const MAX_LEAN = 0.46
const SPRING = 42
const DAMPING = 2.4

export type VaseBody = {
  id: string
  home: [number, number]
  mouthY: number
  rim: number
  bellyY: number
  bellyR: number
  fill: JarFill
}

export function syncBodies(vases: VaseBody[]) {
  const keep = new Set(vases.map((vase) => vase.id))
  for (const id of bodies.keys()) {
    if (!keep.has(id)) bodies.delete(id)
  }
  for (const vase of vases) {
    const rings = [
      { y: vase.mouthY, r: vase.rim },
      { y: vase.bellyY, r: vase.bellyR },
    ]
    const found = bodies.get(vase.id)
    if (found) {
      found.homeX = vase.home[0]
      found.homeZ = vase.home[1]
      found.mouthY = vase.mouthY
      found.rings = rings
      found.fill = vase.fill
    } else {
      bodies.set(vase.id, {
        id: vase.id,
        homeX: vase.home[0],
        homeZ: vase.home[1],
        mouthY: vase.mouthY,
        ox: 0,
        oz: 0,
        vx: 0,
        vz: 0,
        hit: 0,
        fill: vase.fill,
        rings,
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
    const dist = (other.homeX - self.homeX) ** 2 + (other.homeZ - self.homeZ) ** 2
    if (dist < best) {
      best = dist
      nearest = other
    }
  }
  if (!nearest) {
    const angle = Math.random() * Math.PI * 2
    self.vx += Math.cos(angle) * 2.2
    self.vz += Math.sin(angle) * 2.2
    return
  }
  const dx = nearest.homeX - self.homeX
  const dz = nearest.homeZ - self.homeZ
  const len = Math.hypot(dx, dz) || 1
  const gap = Math.max(0, len - (self.rings[0].r + nearest.rings[0].r))
  const kick = 2.7 + Math.min(1.6, gap * 2.2)
  self.vx += (dx / len) * kick
  self.vz += (dz / len) * kick
  nearest.vx -= (dx / len) * kick * 0.86
  nearest.vz -= (dz / len) * kick * 0.86
}

let audio: AudioContext | null = null

export function warmAudio() {
  if (!audio) audio = new AudioContext()
  if (audio.state === 'suspended') void audio.resume()
}

export function leanOf(id: string) {
  const body = bodies.get(id)
  if (!body) return { x: 0, z: 0 }
  return { x: body.ox, z: body.oz }
}

export function jarFill(id: string): JarFill {
  return bodies.get(id)?.fill ?? 'empty'
}

export function strikeVoice(a: JarFill, b: JarFill = a): JarFill {
  if (a === 'water' || b === 'water') return 'water'
  if (a === 'soil' || b === 'soil') return 'soil'
  return 'empty'
}

export function chime(fill: JarFill = 'empty') {
  warmAudio()
  if (!audio) return
  if (audio.state === 'running') {
    clink(1.15, fill)
    return
  }
  void audio.resume().then(() => clink(1.15, fill))
}

let lastClink = 0

function tone(
  context: AudioContext,
  master: GainNode,
  type: OscillatorType,
  freq: number,
  gain: number,
  hold: number,
  glide = 1,
  delay = 0,
) {
  const now = context.currentTime + delay
  const osc = context.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(Math.max(40, freq), now)
  if (glide !== 1) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * glide), now + hold)
  const amp = context.createGain()
  amp.gain.setValueAtTime(gain, now)
  amp.gain.exponentialRampToValueAtTime(0.001, now + hold)
  osc.connect(amp)
  amp.connect(master)
  osc.start(now)
  osc.stop(now + hold + 0.02)
}

function grit(context: AudioContext, master: GainNode, seconds: number, gain: number, kind: BiquadFilterType, freq: number) {
  const now = context.currentTime
  const length = Math.max(1, Math.floor(context.sampleRate * seconds))
  const buffer = context.createBuffer(1, length, context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    const envelope = 1 - i / length
    data[i] = (Math.random() * 2 - 1) * envelope * envelope
  }
  const noise = context.createBufferSource()
  noise.buffer = buffer
  const filter = context.createBiquadFilter()
  filter.type = kind
  filter.frequency.value = freq
  const amp = context.createGain()
  amp.gain.setValueAtTime(gain, now)
  amp.gain.exponentialRampToValueAtTime(0.001, now + seconds)
  noise.connect(filter)
  filter.connect(amp)
  amp.connect(master)
  noise.start(now)
}

function clink(strength: number, fill: JarFill) {
  const context = audio
  if (!context || context.state !== 'running') return
  const now = context.currentTime
  if (now - lastClink < 0.045) return
  lastClink = now
  const mag = Math.min(1, 0.4 + strength * 0.35)
  const master = context.createGain()
  master.gain.setValueAtTime((fill === 'empty' ? 0.2 : 0.24) * mag, now)
  master.connect(context.destination)

  if (fill === 'soil') {
    const fundamental = 150 + Math.random() * 70
    tone(context, master, 'sine', fundamental, 0.7, 0.14, 0.92)
    tone(context, master, 'triangle', fundamental * 1.7, 0.18, 0.06)
    grit(context, master, 0.05, 0.55, 'lowpass', 380)
    return
  }

  if (fill === 'water') {
    const tap = 520 + Math.random() * 160
    tone(context, master, 'triangle', tap, 0.22, 0.05, 0.9)
    tone(context, master, 'sine', 460 + Math.random() * 80, 0.55, 0.18, 0.28)
    tone(context, master, 'sine', tap * 1.6, 0.16, 0.1, 1, 0.05)
    grit(context, master, 0.07, 0.35, 'bandpass', 1100)
    return
  }

  const fundamental = 980 + Math.random() * 620
  ;[1, 2.03, 2.97, 4.2].forEach((ratio, index) => {
    tone(context, master, index === 0 ? 'triangle' : 'sine', fundamental * ratio, index === 0 ? 0.55 : 0.16 / index, 0.07 + index * 0.018, 0.985)
  })
  grit(context, master, 0.025, 0.4, 'highpass', 1600)
}

function clampLean(body: Body) {
  const limit = Math.max(0.05, body.mouthY) * Math.sin(MAX_LEAN)
  const reach = Math.hypot(body.ox, body.oz)
  if (reach > limit) {
    body.ox *= limit / reach
    body.oz *= limit / reach
  }
}

function mouthPoint(body: Body, ring: Collider) {
  const fraction = ring.y / Math.max(0.05, body.mouthY)
  return {
    x: body.homeX + body.ox * fraction,
    z: body.homeZ + body.oz * fraction,
  }
}

function restGap(a: Body, b: Body, left: Collider, right: Collider) {
  const dx = b.homeX - a.homeX
  const dz = b.homeZ - a.homeZ
  const horiz = Math.hypot(dx, dz) || 0.0001
  const dist = Math.hypot(horiz, right.y - left.y)
  return left.r + right.r - dist
}

function solveContacts() {
  const list = [...bodies.values()]
  const next = new Set<string>()
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]
      const b = list[j]
      let deepest = 0
      let nx = 0
      let nz = 0
      let rel = 0
      let ta = 1
      let tb = 1
      for (const left of a.rings) {
        for (const right of b.rings) {
          const pa = mouthPoint(a, left)
          const pb = mouthPoint(b, right)
          const dx = pb.x - pa.x
          const dz = pb.z - pa.z
          const horiz = Math.hypot(dx, dz) || 0.0001
          const extra = left.r + right.r - Math.hypot(horiz, right.y - left.y) - Math.max(0, restGap(a, b, left, right))
          if (extra <= deepest) continue
          deepest = extra
          nx = dx / horiz
          nz = dz / horiz
          ta = left.y / Math.max(0.05, a.mouthY)
          tb = right.y / Math.max(0.05, b.mouthY)
          rel = (b.vx * tb - a.vx * ta) * nx + (b.vz * tb - a.vz * ta) * nz
        }
      }
      if (deepest <= 0.0008) continue
      const key = `${a.id}|${b.id}`
      next.add(key)
      if (rel < 0) {
        const impulse = (-(1 + 0.72) * rel) / (ta * ta + tb * tb)
        a.vx -= nx * impulse * ta
        a.vz -= nz * impulse * ta
        b.vx += nx * impulse * tb
        b.vz += nz * impulse * tb
        if (!touching.has(key) && -rel > 0.45) {
          clink(Math.min(1.4, -rel), strikeVoice(a.fill, b.fill))
          a.hit = Math.min(1, a.hit + Math.min(0.8, -rel * 0.22))
          b.hit = Math.min(1, b.hit + Math.min(0.8, -rel * 0.18))
        }
      }
    }
  }

  for (let pass = 0; pass < 8; pass++) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]
        const b = list[j]
        for (const left of a.rings) {
          for (const right of b.rings) {
            const pa = mouthPoint(a, left)
            const pb = mouthPoint(b, right)
            const dx = pb.x - pa.x
            const dz = pb.z - pa.z
            const horiz = Math.hypot(dx, dz) || 0.0001
            const extra = left.r + right.r - Math.hypot(horiz, right.y - left.y) - Math.max(0, restGap(a, b, left, right))
            if (extra <= 0.0008) continue
            const nx = dx / horiz
            const nz = dz / horiz
            const ta = left.y / Math.max(0.05, a.mouthY)
            const tb = right.y / Math.max(0.05, b.mouthY)
            const share = extra / (ta * ta + tb * tb + 1e-4)
            a.ox -= nx * share * ta
            a.oz -= nz * share * ta
            b.ox += nx * share * tb
            b.oz += nz * share * tb
            clampLean(a)
            clampLean(b)
          }
        }
      }
    }
  }
  touching = next
}

export function stepPhysics(dt: number) {
  const step = Math.min(0.033, dt)
  for (const body of bodies.values()) {
    body.vx += -body.ox * SPRING * step
    body.vz += -body.oz * SPRING * step
    const damp = Math.exp(-DAMPING * step)
    body.vx *= damp
    body.vz *= damp
    body.ox += body.vx * step
    body.oz += body.vz * step
    clampLean(body)
    body.hit *= Math.exp(-9 * step)
  }
  solveContacts()
}

export type Pose = {
  x: number
  z: number
  rotX: number
  rotZ: number
  squash: number
}

export function relocate(id: string, x: number, z: number) {
  const body = bodies.get(id)
  if (!body) return
  body.homeX = x
  body.homeZ = z
}

export function bumpMouth(id: string, nx: number, nz: number) {
  const body = bodies.get(id)
  if (!body) return
  body.vx += nx * 1.7
  body.vz += nz * 1.7
}

export function poseOf(id: string, home: [number, number]): Pose {
  const body = bodies.get(id)
  if (!body) return { x: home[0], z: home[1], rotX: 0, rotZ: 0, squash: 0 }
  const height = Math.max(0.2, body.mouthY)
  const limited = Math.sin(MAX_LEAN)
  const rotZ = -Math.asin(Math.max(-limited, Math.min(limited, body.ox / height)))
  const cosZ = Math.cos(rotZ) || 1
  const rotX = Math.asin(Math.max(-limited, Math.min(limited, body.oz / (height * cosZ))))
  return {
    x: body.homeX,
    z: body.homeZ,
    rotX,
    rotZ,
    squash: body.hit * 0.045,
  }
}
