import { chime, jarFill, nudgeVase } from '@/scene/physics'

type Travel = {
  from: number
  to: number
  y: number
  start: number
  dur: number
  clinked: boolean
  nudge: boolean
}

const motions = new Map<string, Travel>()
const nudges: string[] = []
const rising = new Set<string>()
let wave = 0
let waveAt = 0

export function queueRise(ids: string[]) {
  rising.clear()
  for (const id of ids) rising.add(id)
}

export function takeRise(id: string) {
  return rising.delete(id)
}

export function beginTravel(id: string, from: number, to: number) {
  const now = performance.now()
  if (now - waveAt > 120) wave = 0
  waveAt = now
  const delay = wave * 110
  wave += 1
  const current = motions.get(id)
  const startY = current ? current.y : from
  motions.set(id, {
    from: startY,
    to,
    y: startY,
    start: now + delay,
    dur: to > startY ? 680 : 460,
    clinked: false,
    nudge: false,
  })
}

export function travelY(id: string, rest: number) {
  const motion = motions.get(id)
  if (!motion) return rest
  const now = performance.now()
  if (now < motion.start) return motion.y
  const t = Math.min(1, (now - motion.start) / motion.dur)
  const ease = motion.to > motion.from ? 1 - (1 - t) ** 3 : t * t
  motion.y = motion.from + (motion.to - motion.from) * ease
  const rising = motion.to > motion.from
  if (!motion.clinked && ((rising && t > 0.62) || (!rising && t > 0.2))) {
    motion.clinked = true
    chime(jarFill(id))
  }
  if (t >= 1) {
    if (rising && !motion.nudge) nudges.push(id)
    motions.delete(id)
    return motion.to
  }
  return motion.y
}

export function aboveCloth(id: string) {
  const motion = motions.get(id)
  if (!motion) return true
  return motion.y > -0.02
}

export function flushNudges() {
  for (const id of nudges) nudgeVase(id)
  nudges.length = 0
}
