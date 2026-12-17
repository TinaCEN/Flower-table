import { create } from 'zustand'
import { CLOTH_COLORS, CLOTH_PATTERNS, type ClothPattern } from '@/lib/colors'
import { countRange, KIND_META, sprout } from '@/lib/plants'
import { randSeed } from '@/lib/random'
import { disposeVaseArt, repaintVase } from '@/lib/textures'
import { disposeVaseGeometries, fillBench, makeVases, SHAPE_NAME } from '@/lib/vases'
import { queueRise } from '@/scene/emerge'
import type { WeatherId } from '@/lib/weather'
import type { Medium, Plant, PlantKind, SketchStroke, Stroke, Vase } from '@/types'

const KEY = 'flower-table-v1'

type Data = {
  clothPattern: ClothPattern
  clothColor: string
  vaseCount: number
  vases: Vase[]
  plants: Plant[]
  strokes: Record<string, Stroke[]>
  selectedVaseId: string | null
  selectedPlantId: string | null
}

type State = Data & {
  clothOpen: boolean
  weather: WeatherId
  setWeather: (weather: WeatherId) => void
  toggleCloth: () => void
  setCloth: (pattern: ClothPattern, color?: string) => void
  selectVase: (id: string | null) => void
  selectPlant: (id: string | null) => void
  clearSelection: () => void
  addStroke: (vaseId: string, stroke: Stroke) => void
  sow: (vaseId: string) => Plant | null
  drawOn: (vaseId: string, pts: [number, number, number][], normal: [number, number, number]) => { plant: Plant; fresh: boolean }
  reroll: (vaseId: string) => Plant
  updatePlant: (id: string, patch: Partial<Pick<Plant, 'kind' | 'medium' | 'petal' | 'petalAlt' | 'center' | 'stem' | 'count' | 'height' | 'spread'>>) => void
  removePlant: (id: string) => void
  eraseVase: (id: string) => void
  bloomAll: () => void
  clearPlants: () => void
  setVaseCount: (count: number) => void
  refreshJars: () => void
  moveVase: (id: string, x: number, z: number) => void
  placeVases: (homes: Record<string, [number, number]>) => void
}

function withPaths(plant: Plant): Plant {
  const raw = (plant as Plant & { paths?: SketchStroke[] }).paths
  const paths = Array.isArray(raw)
    ? raw.filter(
        (stroke) =>
          !!stroke &&
          Array.isArray(stroke.pts) &&
          stroke.pts.length >= 2 &&
          stroke.pts.every((point) => Array.isArray(point) && point.length === 3) &&
          Array.isArray(stroke.normal) &&
          stroke.normal.length === 3,
      )
    : []
  return { ...plant, paths }
}

function fresh(count = 7): Data {
  const seed = randSeed()
  return {
    clothPattern: 'gingham',
    clothColor: '#4a86e8',
    vaseCount: count,
    vases: fillBench(makeVases(count, seed), seed + 17),
    plants: [],
    strokes: {},
    selectedVaseId: null,
    selectedPlantId: null,
  }
}

function isPattern(value: unknown): value is ClothPattern {
  return CLOTH_PATTERNS.some((item) => item.id === value)
}

function isKind(value: unknown): value is PlantKind {
  return typeof value === 'string' && value in KIND_META
}

function isMedium(value: unknown): value is Medium {
  return value === 'soil' || value === 'water'
}

function load(): Data | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<Data>
    if (!Array.isArray(data.vases) || data.vases.length < 1 || data.vases.length > 8) return null
    const vases = data.vases.filter((vase): vase is Vase => {
      if (!vase || typeof vase !== 'object') return false
      const shape = (vase as Vase).shape
      return typeof shape === 'string' && shape in SHAPE_NAME && typeof (vase as Vase).id === 'string'
    })
    if (vases.length !== data.vases.length) return null
    const ids = new Set(vases.map((vase) => vase.id))
    const plants = (Array.isArray(data.plants) ? data.plants : [])
      .filter(
        (plant): plant is Plant =>
          !!plant &&
          ids.has(plant.vaseId) &&
          isKind(plant.kind) &&
          isMedium(plant.medium) &&
          typeof plant.petal === 'string',
      )
      .map(withPaths)
    const color = CLOTH_COLORS.some((item) => item.color === data.clothColor) ? data.clothColor! : '#4a86e8'
    const count = typeof data.vaseCount === 'number' ? data.vaseCount : vases.length
    return {
      clothPattern: isPattern(data.clothPattern) ? data.clothPattern : 'gingham',
      clothColor: color,
      vaseCount: Math.max(1, Math.min(8, count)),
      vases: fillBench(vases, randSeed()),
      plants,
      strokes: data.strokes && typeof data.strokes === 'object' ? data.strokes : {},
      selectedVaseId: null,
      selectedPlantId: null,
    }
  } catch {
    return null
  }
}

function remember(data: Data) {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        clothPattern: data.clothPattern,
        clothColor: data.clothColor,
        vaseCount: data.vaseCount,
        vases: data.vases,
        plants: data.plants,
        strokes: data.strokes,
      }),
    )
  } catch {
    // A full table of doodles can exceed the quota. The scene still works for this visit.
  }
}

export const useStore = create<State>((set, get) => ({
  ...(load() ?? fresh()),
  clothOpen: false,
  weather: 'fair',
  setWeather: (weather) => set({ weather }),
  toggleCloth: () => {
    const open = !get().clothOpen
    set(open ? { clothOpen: true, selectedVaseId: null, selectedPlantId: null } : { clothOpen: false })
  },
  setCloth: (pattern, color) =>
    set({
      clothPattern: pattern,
      clothColor: color ?? get().clothColor,
    }),
  selectVase: (id) => {
    const plant = id ? get().plants.find((item) => item.vaseId === id) : undefined
    set({ selectedVaseId: id, selectedPlantId: plant?.id ?? null, clothOpen: false })
  },
  selectPlant: (id) => {
    const plant = get().plants.find((item) => item.id === id)
    set({ selectedPlantId: id, selectedVaseId: plant?.vaseId ?? null, clothOpen: false })
  },
  clearSelection: () => set({ selectedVaseId: null, selectedPlantId: null, clothOpen: false }),
  addStroke: (vaseId, stroke) =>
    set((state) => ({
      strokes: { ...state.strokes, [vaseId]: [...(state.strokes[vaseId] ?? []), stroke] },
    })),
  sow: (vaseId) => {
    if (get().plants.some((plant) => plant.vaseId === vaseId)) return null
    const plant = sprout(vaseId)
    set((state) => ({
      plants: [...state.plants, plant],
      selectedVaseId: vaseId,
      selectedPlantId: plant.id,
      clothOpen: false,
    }))
    return plant
  },
  drawOn: (vaseId, pts, normal) => {
    const path: SketchStroke = { pts, normal, born: Date.now() }
    const existing = get().plants.find((item) => item.vaseId === vaseId)
    if (!existing) {
      const plant = { ...sprout(vaseId), paths: [path] }
      set((state) => ({
        plants: [...state.plants, plant],
        selectedVaseId: vaseId,
        selectedPlantId: plant.id,
        clothOpen: false,
      }))
      return { plant, fresh: true }
    }
    const plant = { ...existing, paths: [path] }
    set((state) => ({
      plants: state.plants.map((item) => (item.vaseId === vaseId ? plant : item)),
      selectedVaseId: vaseId,
      selectedPlantId: existing.id,
      clothOpen: false,
    }))
    return { plant, fresh: false }
  },
  reroll: (vaseId) => {
    const previous = get().plants.find((item) => item.vaseId === vaseId)
    const plant = { ...sprout(vaseId), paths: previous?.paths ?? [] }
    set((state) => ({
      plants: [...state.plants.filter((item) => item.vaseId !== vaseId), plant],
      selectedVaseId: vaseId,
      selectedPlantId: plant.id,
      clothOpen: false,
    }))
    return plant
  },
  updatePlant: (id, patch) =>
    set((state) => ({
      plants: state.plants.map((plant) => {
        if (plant.id !== id) return plant
        const next = { ...plant, ...patch }
        if (patch.kind && patch.kind !== plant.kind) {
          const [min, max] = countRange(patch.kind)
          next.count = Math.min(max, Math.max(min, next.count))
        }
        return next
      }),
    })),
  removePlant: (id) =>
    set((state) => ({
      plants: state.plants.filter((plant) => plant.id !== id),
      selectedPlantId: state.selectedPlantId === id ? null : state.selectedPlantId,
    })),
  eraseVase: (id) => {
    set((state) => ({ strokes: { ...state.strokes, [id]: [] } }))
    const vase = get().vases.find((item) => item.id === id)
    if (vase) repaintVase(vase, [])
  },
  bloomAll: () =>
    set((state) => {
      const visible = new Set(state.vases.slice(0, state.vaseCount).map((vase) => vase.id))
      const kept = state.plants.filter((plant) => !visible.has(plant.vaseId))
      const grown = state.vases.slice(0, state.vaseCount).map((vase) => sprout(vase.id))
      return { plants: [...kept, ...grown], selectedPlantId: null, selectedVaseId: null }
    }),
  clearPlants: () => set({ plants: [], selectedPlantId: null }),
  moveVase: (id, x, z) =>
    set((state) => ({
      vases: state.vases.map((vase) => (vase.id === id ? { ...vase, home: [x, z] } : vase)),
    })),
  placeVases: (homes) =>
    set((state) => {
      let changed = false
      const vases = state.vases.map((vase) => {
        const home = homes[vase.id]
        if (!home) return vase
        if (home[0] === vase.home[0] && home[1] === vase.home[1]) return vase
        changed = true
        return { ...vase, home: [home[0], home[1]] as [number, number] }
      })
      return changed ? { vases } : state
    }),
  refreshJars: () => {
    disposeVaseGeometries()
    disposeVaseArt()
    const count = Math.max(1, Math.min(8, get().vaseCount))
    const seed = randSeed()
    const vases = fillBench(makeVases(count, seed), seed + 17)
    queueRise(vases.slice(0, count).map((vase) => vase.id))
    set({
      vases,
      vaseCount: count,
      plants: [],
      strokes: {},
      selectedVaseId: null,
      selectedPlantId: null,
      clothOpen: false,
    })
  },
  setVaseCount: (count) => {
    const next = Math.max(1, Math.min(8, Math.round(count)))
    set((state) => {
      const vases = state.vases.length >= 8 ? state.vases : fillBench(state.vases, randSeed())
      const visible = new Set(vases.slice(0, next).map((vase) => vase.id))
      const selectedPlant = state.plants.find((plant) => plant.id === state.selectedPlantId)
      return {
        vaseCount: next,
        vases,
        selectedVaseId: state.selectedVaseId && visible.has(state.selectedVaseId) ? state.selectedVaseId : null,
        selectedPlantId: selectedPlant && visible.has(selectedPlant.vaseId) ? selectedPlant.id : null,
      }
    })
  },
}))

useStore.subscribe((state) => {
  remember(state)
})
