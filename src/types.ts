export type VaseShape = 'belly' | 'bottle' | 'bowl' | 'tube' | 'urn' | 'bud' | 'pitcher' | 'cup'

export type VasePattern =
  | 'solid'
  | 'stripes'
  | 'dots'
  | 'grid'
  | 'sprinkles'
  | 'waves'
  | 'checker'
  | 'blush'

export type PlantKind =
  | 'daisy'
  | 'tulip'
  | 'ranunculus'
  | 'anthurium'
  | 'gerbera'
  | 'cosmos'
  | 'grass'
  | 'succulent'
  | 'foliage'

export type Medium = 'soil' | 'water'

export type Vase = {
  id: string
  shape: VaseShape
  pattern: VasePattern
  height: number
  radius: number
  squish: number
  yaw: number
  body: string
  glaze: string
  home: [number, number]
  footprint: number
  seed: number
}

export type SketchStroke = {
  pts: [number, number, number][]
  normal: [number, number, number]
  born: number
}

export type Plant = {
  id: string
  vaseId: string
  seed: number
  kind: PlantKind
  medium: Medium
  petal: string
  petalAlt: string
  center: string
  stem: string
  count: number
  height: number
  spread: number
  born: number
  paths: SketchStroke[]
}

export type Stroke = {
  color: string
  pts: { u: number; v: number }[]
}
