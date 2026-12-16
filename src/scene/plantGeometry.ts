import {
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  Euler,
  Matrix4,
  Quaternion,
  QuadraticBezierCurve3,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry32, type Rng } from '@/lib/random'
import type { Plant, PlantKind } from '@/types'

const sphere = new SphereGeometry(1, 12, 10)
const cone = new ConeGeometry(1, 1, 8)

const unit = new Vector3(1, 1, 1)
const euler = new Euler()

function fromEuler(x: number, y: number, z: number) {
  euler.set(x, y, z)
  return new Quaternion().setFromEuler(euler)
}

function vary(rng: Rng, color: Color, amount = 0.08) {
  return color.clone().offsetHSL((rng() - 0.5) * 0.02, 0, (rng() - 0.5) * amount)
}

function stamp(
  geos: BufferGeometry[],
  base: BufferGeometry,
  position: Vector3,
  rotation: Quaternion,
  scale: Vector3,
  color: Color,
) {
  const geometry = base.clone()
  geometry.applyMatrix4(new Matrix4().compose(position, rotation, scale))
  const flat = geometry.toNonIndexed()
  geometry.dispose()
  const count = flat.getAttribute('position').count
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r
    colors[i * 3 + 1] = color.g
    colors[i * 3 + 2] = color.b
  }
  flat.setAttribute('color', new BufferAttribute(colors, 3))
  geos.push(flat)
}

function place(
  geos: BufferGeometry[],
  frame: Matrix4,
  base: BufferGeometry,
  local: Vector3,
  rotation: Quaternion,
  scale: Vector3,
  color: Color,
) {
  const position = local.clone().applyMatrix4(frame)
  const world = new Quaternion().setFromRotationMatrix(frame).multiply(rotation)
  stamp(geos, base, position, world, scale, color)
}

function stemTube(geos: BufferGeometry[], a: Vector3, b: Vector3, c: Vector3, radius: number, color: Color) {
  const curve = new QuadraticBezierCurve3(a, b, c)
  const tube = new TubeGeometry(curve, 7, radius, 4, false)
  stamp(geos, tube, new Vector3(), new Quaternion(), unit, color)
  tube.dispose()
}

function leafAt(geos: BufferGeometry[], pos: Vector3, yaw: number, color: Color, size: number, tilt = 1) {
  const rotation = fromEuler(tilt, yaw, 0.35)
  stamp(geos, sphere, pos, rotation, new Vector3(size * 1.5, size * 0.22, size * 0.58), color)
}

function flowerFrame(origin: Vector3, tilt: number, yaw: number) {
  const rotation = fromEuler(tilt, yaw, 0)
  return new Matrix4().compose(origin, rotation, unit)
}

function openBloom(
  geos: BufferGeometry[],
  rng: Rng,
  origin: Vector3,
  yaw: number,
  petal: Color,
  alt: Color,
  center: Color,
  petals: number,
  length: number,
  width: number,
  thickness: number,
) {
  const frame = flowerFrame(origin, 0.22 + rng() * 0.38, yaw)
  for (let i = 0; i < petals; i++) {
    const angle = (i / petals) * Math.PI * 2
    const dir = new Vector3(Math.cos(angle), 0.22, Math.sin(angle)).normalize()
    const rotation = new Quaternion().setFromUnitVectors(new Vector3(1, 0, 0), dir)
    place(
      geos,
      frame,
      sphere,
      dir.clone().multiplyScalar(length * 0.72),
      rotation,
      new Vector3(length, thickness, width),
      vary(rng, i % 2 === 0 ? petal : alt),
    )
  }
  place(geos, frame, sphere, new Vector3(0, 0.02, 0), new Quaternion(), new Vector3(length * 0.42, length * 0.28, length * 0.42), center)
}

function tulip(geos: BufferGeometry[], rng: Rng, origin: Vector3, yaw: number, petal: Color, alt: Color, scale: number) {
  const frame = flowerFrame(origin, 0.15 + rng() * 0.2, yaw)
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2
    const lean = new Quaternion().setFromAxisAngle(new Vector3(Math.cos(angle), 0, Math.sin(angle)), 0.42)
    place(
      geos,
      frame,
      cone,
      new Vector3(Math.cos(angle) * 0.035 * scale, 0.06 * scale, Math.sin(angle) * 0.035 * scale),
      lean,
      new Vector3(0.055 * scale, 0.22 * scale, 0.07 * scale),
      vary(rng, i % 2 ? petal : alt),
    )
  }
}

function ranunculus(geos: BufferGeometry[], rng: Rng, origin: Vector3, yaw: number, petal: Color, alt: Color, center: Color, scale: number) {
  const frame = flowerFrame(origin, 0.3 + rng() * 0.3, yaw)
  for (let i = 0; i < 18; i++) {
    const layer = i % 5
    const angle = i * 2.399
    const rad = (0.035 + layer * 0.02) * scale
    place(
      geos,
      frame,
      sphere,
      new Vector3(Math.cos(angle) * rad, layer * 0.012 * scale, Math.sin(angle) * rad),
      new Quaternion(),
      new Vector3(0.055 * scale, 0.045 * scale, 0.05 * scale),
      vary(rng, i % 3 === 0 ? alt : petal),
    )
  }
  place(geos, frame, sphere, new Vector3(0, 0.05 * scale, 0), new Quaternion(), new Vector3(0.04 * scale, 0.035 * scale, 0.04 * scale), center)
}

function anthurium(geos: BufferGeometry[], rng: Rng, origin: Vector3, yaw: number, petal: Color, center: Color, scale: number) {
  const frame = flowerFrame(origin, 0.95 + rng() * 0.2, yaw)
  const spathe = fromEuler(-0.15, 0.35, 1.05)
  place(geos, frame, sphere, new Vector3(0, 0.04 * scale, 0), spathe, new Vector3(0.2 * scale, 0.028 * scale, 0.13 * scale), vary(rng, petal))
  const spadix = fromEuler(-1.05, 0, 0.15)
  place(geos, frame, sphere, new Vector3(0.01 * scale, 0.1 * scale, 0.02 * scale), spadix, new Vector3(0.022 * scale, 0.12 * scale, 0.022 * scale), center)
}

function succulent(geos: BufferGeometry[], rng: Rng, origin: Vector3, scale: number, petal: Color, alt: Color) {
  const leaves = 18
  for (let i = 0; i < leaves; i++) {
    const t = i / leaves
    const angle = i * 2.39996
    const rad = (0.02 + t * 0.16) * scale
    const rotation = fromEuler(0.28 + t * 0.35, angle, 0)
    stamp(
      geos,
      sphere,
      new Vector3(origin.x + Math.cos(angle) * rad, origin.y + (1 - t) * 0.03 * scale, origin.z + Math.sin(angle) * rad),
      rotation,
      new Vector3((0.085 + t * 0.07) * scale, 0.03 * scale, (0.04 + t * 0.02) * scale),
      vary(rng, i % 4 === 0 ? alt : petal, 0.05),
    )
  }
}

function addBloom(geos: BufferGeometry[], rng: Rng, kind: PlantKind, origin: Vector3, yaw: number, petal: Color, alt: Color, center: Color, scale: number) {
  switch (kind) {
    case 'tulip':
      tulip(geos, rng, origin, yaw, petal, alt, scale)
      break
    case 'ranunculus':
      ranunculus(geos, rng, origin, yaw, petal, alt, center, scale)
      break
    case 'anthurium':
      anthurium(geos, rng, origin, yaw, petal, center, scale)
      break
    case 'gerbera':
      openBloom(geos, rng, origin, yaw, petal, alt, center, 15, 0.15 * scale, 0.045 * scale, 0.028 * scale)
      break
    case 'cosmos':
      openBloom(geos, rng, origin, yaw, petal, alt, center, 8, 0.16 * scale, 0.04 * scale, 0.02 * scale)
      break
    case 'daisy':
      openBloom(geos, rng, origin, yaw, petal, alt, center, 10, 0.13 * scale, 0.055 * scale, 0.032 * scale)
      break
    default:
      break
  }
}

export function buildBouquet(plant: Plant, mouthR: number) {
  const rng = mulberry32(plant.seed || 1)
  const geos: BufferGeometry[] = []
  const petal = new Color(plant.petal)
  const alt = new Color(plant.petalAlt)
  const center = new Color(plant.center)
  const stem = new Color(plant.stem)

  if (plant.kind === 'succulent') {
    const n = Math.max(1, Math.min(5, plant.count))
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2 + rng()
      const rad = i === 0 ? 0 : mouthR * 0.55 * plant.spread
      const origin = new Vector3(Math.cos(angle) * rad, 0.02, Math.sin(angle) * rad)
      const scale = (i === 0 ? 1 : 0.62) * (0.75 + plant.height * 0.45)
      succulent(geos, rng, origin, scale, stem.clone().lerp(petal, 0.42), stem.clone().lerp(alt, 0.7))
    }
    return pack(geos)
  }

  const stems = plant.kind === 'grass' ? Math.max(6, plant.count * 2) : plant.count
  for (let i = 0; i < stems; i++) {
    const angle = rng() * Math.PI * 2
    const radial = Math.max(mouthR, 0.08) * (0.12 + 0.85 * rng()) * plant.spread * (plant.kind === 'grass' ? 0.85 : 1)
    const ox = Math.cos(angle) * radial
    const oz = Math.sin(angle) * radial
    const tall =
      plant.kind === 'grass'
        ? 0.38 + rng() * 0.95
        : plant.kind === 'foliage'
          ? 0.22 + rng() * 0.42
          : plant.kind === 'anthurium'
            ? 0.5 + rng() * 0.38
            : 0.38 + rng() * 0.5
    const height = tall * plant.height
    const fan = (plant.kind === 'grass' ? 0.05 : 0.08 + plant.spread * 0.12) * (0.6 + rng())
    const base = new Vector3(ox * 0.25, 0, oz * 0.25)
    const mid = new Vector3(ox * 0.65 + Math.cos(angle + 1.2) * fan * 0.35, height * 0.55, oz * 0.65 + Math.sin(angle + 1.2) * fan * 0.35)
    const top = new Vector3(ox + Math.cos(angle) * fan, height, oz + Math.sin(angle) * fan)
    const stemColor = vary(rng, stem, 0.1)
    stemTube(geos, base, mid, top, plant.kind === 'grass' ? 0.007 : 0.013, stemColor)

    if (plant.kind === 'grass') {
      if (rng() < 0.55) {
        stamp(geos, sphere, top, new Quaternion(), new Vector3(0.02, 0.045, 0.018), vary(rng, petal.clone().lerp(stem, 0.25)))
      }
      continue
    }

    if (rng() < 0.85) {
      const leafColor = vary(rng, stemColor.clone().lerp(petal, plant.kind === 'foliage' ? 0.55 : 0.08))
      leafAt(geos, mid.clone().add(new Vector3(0, -0.02, 0)), angle + rng(), leafColor, plant.kind === 'foliage' ? 0.16 + rng() * 0.08 : 0.09 + rng() * 0.04)
    }

    if (plant.kind === 'foliage') {
      const big = stem.clone().lerp(petal, 0.62 + rng() * 0.3)
      leafAt(geos, top, angle + rng() * 0.6, vary(rng, big), 0.2 + rng() * 0.08, 0.7)
      continue
    }

    const bloomScale = (0.9 + rng() * 0.35) * (0.85 + plant.height * 0.2)
    addBloom(geos, rng, plant.kind, top, angle, petal, alt, center, bloomScale)
  }

  if (plant.medium === 'soil') {
    for (let i = 0; i < 5; i++) {
      const angle = rng() * Math.PI * 2
      const rad = mouthR * 0.45 * rng()
      stamp(
        geos,
        sphere,
        new Vector3(Math.cos(angle) * rad, 0.015, Math.sin(angle) * rad),
        new Quaternion(),
        new Vector3(0.03, 0.02, 0.026),
        new Color(rng() > 0.5 ? '#f3e2cf' : '#c9845e'),
      )
    }
  }

  return pack(geos)
}

function pack(geos: BufferGeometry[]) {
  if (geos.length === 0) {
    const empty = new BufferGeometry()
    empty.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0]), 3))
    return empty
  }
  const merged = mergeGeometries(geos, false)
  for (const geometry of geos) geometry.dispose()
  if (!merged) return new SphereGeometry(0.05, 6, 6)
  merged.computeBoundingSphere()
  return merged
}
