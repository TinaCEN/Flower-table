import { CENTER_COLORS, FLOWER_COLORS, STEM_COLORS, SUCCULENT_COLORS } from '@/lib/colors'
import { intRange, mulberry32, pick, randSeed, range } from '@/lib/random'
import type { Medium, Plant, PlantKind } from '@/types'

export const KIND_META: Record<PlantKind, { name: string; hint: string }> = {
  daisy: { name: 'Daisy', hint: 'a little sun' },
  tulip: { name: 'Tulip', hint: 'a closed cup' },
  ranunculus: { name: 'Ranunculus', hint: 'petal on petal' },
  anthurium: { name: 'Anthurium', hint: 'a heart leaf' },
  gerbera: { name: 'Gerbera', hint: 'big and round' },
  cosmos: { name: 'Cosmos', hint: 'fine petals' },
  grass: { name: 'Grass', hint: 'a green tuft' },
  succulent: { name: 'Succulent', hint: 'a plump rosette' },
  foliage: { name: 'Foliage', hint: 'broad leaves' },
}

export const KIND_ORDER: PlantKind[] = [
  'daisy',
  'tulip',
  'ranunculus',
  'anthurium',
  'gerbera',
  'cosmos',
  'grass',
  'succulent',
  'foliage',
]

function randomCount(kind: PlantKind, seed: number) {
  const rng = mulberry32(seed ^ 0x9e3779b9)
  switch (kind) {
    case 'anthurium':
      return intRange(rng, 1, 3)
    case 'foliage':
      return intRange(rng, 4, 8)
    case 'grass':
      return intRange(rng, 6, 12)
    case 'succulent':
      return intRange(rng, 1, 3)
    case 'tulip':
      return intRange(rng, 3, 7)
    default:
      return intRange(rng, 3, 8)
  }
}

export function countRange(kind: PlantKind): [number, number] {
  switch (kind) {
    case 'grass':
      return [4, 18]
    case 'succulent':
      return [1, 5]
    case 'anthurium':
      return [1, 6]
    case 'foliage':
      return [3, 10]
    default:
      return [1, 12]
  }
}

export function countLabel(kind: PlantKind) {
  if (kind === 'grass') return 'Tufts'
  if (kind === 'succulent') return 'Rosettes'
  if (kind === 'foliage') return 'Leaves'
  return 'Blooms'
}

export function describePlant(plant: Plant) {
  const name = KIND_META[plant.kind].name.toLowerCase()
  return plant.medium === 'water' ? `A ${name} grown in water` : `A ${name} grown in soil`
}

export function sprout(vaseId: string, seed = randSeed()): Plant {
  const rng = mulberry32(seed || 1)
  const kind = pick(rng, KIND_ORDER)
  const petal = pick(rng, FLOWER_COLORS)
  const mono = rng() < 0.34
  const petalAlt = mono ? petal : pick(rng, FLOWER_COLORS)
  const stemPool = kind === 'succulent' ? SUCCULENT_COLORS : STEM_COLORS
  const waterBias = kind === 'anthurium' || kind === 'grass' ? 0.46 : kind === 'succulent' ? 0.08 : 0.26
  const medium: Medium = rng() < waterBias ? 'water' : 'soil'
  return {
    id: `${vaseId}-${seed.toString(36)}`,
    vaseId,
    seed,
    kind,
    medium,
    petal,
    petalAlt,
    center: pick(rng, CENTER_COLORS),
    stem: pick(rng, stemPool),
    count: randomCount(kind, seed),
    height: range(rng, 0.78, 1.22),
    spread: range(rng, 0.82, 1.18),
    born: Date.now(),
    paths: [],
  }
}

export function growthOf(born: number, now = Date.now()) {
  if (!born) return 1
  const t = (now - born) / 1400
  if (t <= 0) return 0
  if (t >= 1) return 1
  const c1 = 1.15
  const c3 = c1 + 1
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2
}
