import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Euler,
  Matrix4,
  Quaternion,
  QuadraticBezierCurve3,
  TubeGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry32, type Rng } from '@/lib/random'
import type { Plant, PlantKind } from '@/types'
import { wash } from '@/scene/paint'

const unit = new Vector3(1, 1, 1)
const axisX = new Vector3(1, 0, 0)

function saltOf(u: number, v: number, seed: number) {
  const n = Math.sin(u * 12.9898 + v * 78.233 + seed) * 43758.5453
  return n - Math.floor(n)
}

function flowerFrame(origin: Vector3, tilt: number, yaw: number) {
  const rotation = new Quaternion().setFromEuler(new Euler(tilt, yaw, 0))
  return new Matrix4().compose(origin, rotation, unit)
}

function paintedSheet(
  geos: BufferGeometry[],
  frame: Matrix4,
  nu: number,
  nv: number,
  pointAt: (u: number, v: number) => Vector3,
  colorAt: (u: number, v: number) => Color,
) {
  const across = nv + 1
  const points: Vector3[] = []
  const colors: Color[] = []
  for (let iu = 0; iu <= nu; iu++) {
    for (let iv = 0; iv <= nv; iv++) {
      const u = iu / nu
      const v = (iv / nv) * 2 - 1
      points.push(pointAt(u, v))
      colors.push(colorAt(u, v))
    }
  }
  const positions: number[] = []
  const paint: number[] = []
  const push = (iu: number, iv: number) => {
    const point = points[iu * across + iv]
    const color = colors[iu * across + iv]
    positions.push(point.x, point.y, point.z)
    paint.push(color.r, color.g, color.b)
  }
  for (let iu = 0; iu < nu; iu++) {
    for (let iv = 0; iv < nv; iv++) {
      push(iu, iv)
      push(iu + 1, iv)
      push(iu + 1, iv + 1)
      push(iu, iv)
      push(iu + 1, iv + 1)
      push(iu, iv + 1)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(paint), 3))
  geometry.applyMatrix4(frame)
  geometry.computeVertexNormals()
  geos.push(geometry)
}

function petal(
  geos: BufferGeometry[],
  frame: Matrix4,
  length: number,
  width: number,
  curl: number,
  cup: number,
  base: Color,
  tip: Color,
  seed: number,
  notch = 0,
  pointed = false,
) {
  paintedSheet(
    geos,
    frame,
    11,
    7,
    (u, v) => {
      const stem = Math.min(1, u / 0.14)
      const head = Math.sqrt(Math.max(0, 1 - Math.min(1, ((u - 0.4) / 0.64) ** 2)))
      const pointedTip = pointed ? 1 - u * 0.72 : 1
      const split = notch * Math.max(0, (u - 0.82) / 0.18) * 0.4
      const belly = stem * (0.45 + 0.55 * head) * pointedTip
      const x = u * length
      const z = v * width * 0.5 * belly * (1 - split * (1 - Math.abs(v)))
      const y = -cup * u * u * (1 - v * v * 0.3) * 2.4 + curl * u * u * u * length
      const wobble = Math.sin(u * 6.2 + v * 2.4 + seed) * length * 0.008
      return new Vector3(x, y + wobble, z)
    },
    (u, v) => wash(base, tip, u, v, seed + saltOf(u, v, seed)),
  )
}

type PetalOutline = { pts: [number, number][]; closed: boolean }

function petalOutline(plant: Plant): PetalOutline | null {
  const stroke = plant.paths[plant.paths.length - 1]
  if (!stroke || stroke.normal[2] !== 1 || stroke.pts.length < 2) return null
  return {
    pts: stroke.pts.map((point) => [point[0], point[1]]),
    closed: stroke.normal[0] > 0.5,
  }
}

function drawnPetal(
  geos: BufferGeometry[],
  frame: Matrix4,
  length: number,
  outline: PetalOutline,
  base: Color,
  tip: Color,
  seed: number,
) {
  const src = outline.pts
  if (src.length < 2) return
  const positions: number[] = []
  const colors: number[] = []
  const push = (point: Vector3, color: Color) => {
    positions.push(point.x, point.y, point.z)
    colors.push(color.r, color.g, color.b)
  }
  const at = (along: number, side: number) => {
    const x = along * length
    const z = side * length
    const y = -length * 0.14 * along * along * (1 - Math.min(1, Math.abs(side) * 1.4) * 0.35)
    return new Vector3(x, y, z)
  }
  if (outline.closed && src.length >= 3) {
    let cx = 0
    let cz = 0
    for (const [along, side] of src) {
      cx += along
      cz += side
    }
    cx /= src.length
    cz /= src.length
    const center = at(cx, cz)
    for (let i = 0; i < src.length; i++) {
      const a = src[i]
      const b = src[(i + 1) % src.length]
      const u = (a[0] + b[0]) * 0.5
      push(center, wash(base, tip, u * 0.35, 0, seed))
      push(at(a[0], a[1]), wash(base, tip, a[0], 0.8, seed + i))
      push(at(b[0], b[1]), wash(base, tip, b[0], 0.8, seed + i + 1))
    }
  } else {
    const left: Vector3[] = []
    const right: Vector3[] = []
    const mark: number[] = []
    let carried = new Vector3(0, 0, 1)
    for (let i = 0; i < src.length; i++) {
      const u = i / (src.length - 1)
      const prev = src[Math.max(0, i - 1)]
      const next = src[Math.min(src.length - 1, i + 1)]
      const tangent = new Vector3(next[0] - prev[0], 0, next[1] - prev[1])
      if (tangent.lengthSq() < 1e-8) tangent.set(1, 0, 0)
      else tangent.normalize()
      const side = new Vector3(-tangent.z, 0, tangent.x)
      if (side.dot(carried) < 0) side.negate()
      carried = side
      const half = 0.2 * Math.sin(Math.PI * u) ** 0.62
      const center = at(src[i][0], src[i][1])
      left.push(center.clone().addScaledVector(side, half * length))
      right.push(center.clone().addScaledVector(side, -half * length))
      mark.push(u)
    }
    for (let i = 0; i < src.length - 1; i++) {
      const u = mark[i]
      push(left[i], wash(base, tip, u, 0.85, seed))
      push(right[i], wash(base, tip, u, -0.85, seed))
      push(right[i + 1], wash(base, tip, mark[i + 1], -0.85, seed))
      push(left[i], wash(base, tip, u, 0.85, seed))
      push(right[i + 1], wash(base, tip, mark[i + 1], -0.85, seed))
      push(left[i + 1], wash(base, tip, mark[i + 1], 0.85, seed))
    }
  }
  if (positions.length < 9) return
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  geometry.applyMatrix4(frame)
  geometry.computeVertexNormals()
  geos.push(geometry)
}

function placePetal(
  geos: BufferGeometry[],
  bloom: Matrix4,
  angle: number,
  lift: number,
  length: number,
  width: number,
  curl: number,
  cup: number,
  base: Color,
  tip: Color,
  seed: number,
  notch = 0,
  pointed = false,
  outline: PetalOutline | null = null,
) {
  const dir = new Vector3(Math.cos(angle), lift, Math.sin(angle)).normalize()
  const rotation = new Quaternion().setFromUnitVectors(axisX, dir)
  const local = new Matrix4().compose(dir.clone().multiplyScalar(length * 0.02), rotation, unit)
  const frame = bloom.clone().multiply(local)
  if (outline) {
    drawnPetal(geos, frame, length, outline, base, tip, seed)
    return
  }
  petal(geos, frame, length, width, curl, cup, base, tip, seed, notch, pointed)
}

function florets(geos: BufferGeometry[], frame: Matrix4, radius: number, color: Color, seed: number) {
  disc(geos, frame, radius * 0.42, color.clone().multiplyScalar(0.72), color, seed)
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2
    const local = new Matrix4().makeTranslation(Math.cos(angle) * radius * 0.62, 0.008, Math.sin(angle) * radius * 0.62)
    disc(
      geos,
      frame.clone().multiply(local),
      radius * 0.28,
      color,
      color.clone().lerp(new Color('#fff3d4'), 0.45),
      seed + i + 1,
    )
  }
}

function disc(geos: BufferGeometry[], frame: Matrix4, radius: number, inner: Color, outer: Color, seed: number) {
  const rings = 4
  const segs = 11
  const positions: number[] = []
  const colors: number[] = []
  const push = (x: number, y: number, z: number, color: Color) => {
    positions.push(x, y, z)
    colors.push(color.r, color.g, color.b)
  }
  for (let s = 0; s < segs; s++) {
    const a0 = (s / segs) * Math.PI * 2
    const a1 = ((s + 1) / segs) * Math.PI * 2
    for (let ring = 0; ring < rings; ring++) {
      const r0 = (ring / rings) * radius
      const r1 = ((ring + 1) / rings) * radius
      const c0 = inner.clone().lerp(outer, ring / rings)
      const c1 = inner.clone().lerp(outer, (ring + 1) / rings)
      c0.lerp(new Color('#fffaf4'), saltOf(ring, s, seed) * 0.12)
      const y0 = (1 - ring / rings) * radius * 0.18
      const y1 = (1 - (ring + 1) / rings) * radius * 0.18
      push(Math.cos(a0) * r0, y0, Math.sin(a0) * r0, c0)
      push(Math.cos(a0) * r1, y1, Math.sin(a0) * r1, c1)
      push(Math.cos(a1) * r1, y1, Math.sin(a1) * r1, c1)
      push(Math.cos(a0) * r0, y0, Math.sin(a0) * r0, c0)
      push(Math.cos(a1) * r1, y1, Math.sin(a1) * r1, c1)
      push(Math.cos(a1) * r0, y0, Math.sin(a1) * r0, c0)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  geometry.applyMatrix4(frame)
  geometry.computeVertexNormals()
  geos.push(geometry)
}

function leaf(
  geos: BufferGeometry[],
  origin: Vector3,
  yaw: number,
  tilt: number,
  length: number,
  width: number,
  color: Color,
  seed: number,
) {
  const frame = flowerFrame(origin, tilt, yaw)
  const tip = color.clone().lerp(new Color('#f3f6e4'), 0.42)
  const vein = color.clone().multiplyScalar(0.78)
  paintedSheet(
    geos,
    frame,
    6,
    4,
    (u, v) => {
      const profile = Math.sin(u * Math.PI) ** 0.58 * (u < 0.12 ? u / 0.12 : 1)
      return new Vector3(u * length, -Math.abs(v) * length * 0.035 + Math.sin(u * Math.PI) * length * 0.06, v * width * 0.5 * profile)
    },
    (u, v) => {
      const next = color.clone().lerp(tip, u * 0.7)
      next.lerp(vein, (1 - Math.abs(v)) ** 0.45 * 0.72 * (1 - u * 0.2))
      next.lerp(new Color('#fffaf2'), Math.abs(v) ** 2 * 0.22)
      if (saltOf(u, v, seed) > 0.9) next.lerp(tip, 0.25)
      return next
    },
  )
}

function stemTube(geos: BufferGeometry[], a: Vector3, b: Vector3, c: Vector3, radius: number, low: Color, high: Color) {
  const curve = new QuadraticBezierCurve3(a, b, c)
  const tube = new TubeGeometry(curve, 8, radius, 5, false)
  const flat = tube.toNonIndexed()
  tube.dispose()
  const position = flat.getAttribute('position')
  let minY = Infinity
  let maxY = -Infinity
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }
  const span = maxY - minY || 1
  const colors = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    const t = (position.getY(i) - minY) / span
    const color = low.clone().lerp(high, t)
    color.lerp(new Color('#f4f1e4'), saltOf(position.getX(i), position.getZ(i), t) * 0.08)
    colors[i * 3] = color.r
    colors[i * 3 + 1] = color.g
    colors[i * 3 + 2] = color.b
  }
  flat.setAttribute('color', new BufferAttribute(colors, 3))
  flat.computeVertexNormals()
  geos.push(flat)
}

function openBloom(
  geos: BufferGeometry[],
  rng: Rng,
  origin: Vector3,
  yaw: number,
  petalColor: Color,
  alt: Color,
  center: Color,
  count: number,
  length: number,
  width: number,
  notch = 0,
  withDisc = true,
  outline: PetalOutline | null = null,
) {
  const frame = flowerFrame(origin, 0.18 + rng() * 0.28, yaw)
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.12
    placePetal(
      geos,
      frame,
      angle,
      0.16 + rng() * 0.12,
      length * (0.92 + rng() * 0.16),
      width * (0.85 + rng() * 0.3),
      0.14 + rng() * 0.08,
      0.055 + rng() * 0.02,
      i % 2 === 0 ? petalColor : alt,
      petalColor.clone().lerp(new Color('#fff6ee'), 0.55),
      rng() * 20,
      notch,
      false,
      outline,
    )
  }
  if (withDisc) florets(geos, frame, length * 0.28, center, rng() * 10)
}

function tulip(
  geos: BufferGeometry[],
  rng: Rng,
  origin: Vector3,
  yaw: number,
  petalColor: Color,
  alt: Color,
  scale: number,
  outline: PetalOutline | null = null,
) {
  const frame = flowerFrame(origin, 0.08 + rng() * 0.12, yaw)
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2
    placePetal(
      geos,
      frame,
      angle,
      1.15,
      0.2 * scale,
      0.07 * scale,
      -0.22,
      0.05 * scale,
      i % 2 ? petalColor : alt,
      petalColor.clone().lerp(new Color('#fff4ea'), 0.4),
      rng() * 20,
      0,
      true,
      outline,
    )
  }
}

function ranunculus(
  geos: BufferGeometry[],
  rng: Rng,
  origin: Vector3,
  yaw: number,
  petalColor: Color,
  alt: Color,
  center: Color,
  scale: number,
  outline: PetalOutline | null = null,
) {
  const frame = flowerFrame(origin, 0.25 + rng() * 0.25, yaw)
  for (let i = 0; i < 16; i++) {
    const layer = i % 4
    const angle = i * 2.399
    placePetal(
      geos,
      frame,
      angle,
      0.25 + layer * 0.08,
      (0.055 + layer * 0.012) * scale,
      (0.05 + layer * 0.006) * scale,
      0.04,
      0.02 * scale,
      i % 3 === 0 ? alt : petalColor,
      petalColor.clone().lerp(new Color('#fff7f1'), 0.5),
      rng() * 20,
      0,
      false,
      outline,
    )
  }
  florets(geos, frame, 0.05 * scale, center, rng() * 8)
}

function anthurium(
  geos: BufferGeometry[],
  rng: Rng,
  origin: Vector3,
  yaw: number,
  petalColor: Color,
  center: Color,
  scale: number,
  outline: PetalOutline | null = null,
) {
  const frame = flowerFrame(origin, 0.9 + rng() * 0.25, yaw)
  const spathe = frame.clone().multiply(new Matrix4().makeRotationZ(0.4))
  if (outline) {
    drawnPetal(geos, spathe, 0.26 * scale, outline, petalColor, petalColor.clone().lerp(new Color('#fff6f2'), 0.45), rng() * 20)
  } else {
    petal(
      geos,
      spathe,
      0.26 * scale,
      0.18 * scale,
      0.05,
      0.03 * scale,
      petalColor,
      petalColor.clone().lerp(new Color('#fff6f2'), 0.45),
      rng() * 20,
    )
  }
  stemTube(
    geos,
    origin.clone(),
    origin.clone().add(new Vector3(0.012 * scale, 0.07 * scale, 0.02 * scale)),
    origin.clone().add(new Vector3(0.02 * scale, 0.15 * scale, 0.03 * scale)),
    0.012 * scale,
    center.clone().multiplyScalar(0.85),
    center.clone().lerp(new Color('#fff6ea'), 0.35),
  )
}

function succulent(
  geos: BufferGeometry[],
  rng: Rng,
  origin: Vector3,
  scale: number,
  base: Color,
  tip: Color,
  outline: PetalOutline | null = null,
) {
  const leaves = 16
  for (let i = 0; i < leaves; i++) {
    const t = i / leaves
    const angle = i * 2.39996
    const rad = (0.02 + t * 0.14) * scale
    const frame = flowerFrame(
      new Vector3(origin.x + Math.cos(angle) * rad * 0.2, origin.y, origin.z + Math.sin(angle) * rad * 0.2),
      0.35 + t * 0.55,
      angle,
    )
    if (outline) {
      drawnPetal(geos, frame, (0.08 + t * 0.1) * scale, outline, base, tip.clone().lerp(new Color('#f6d5c8'), t * 0.45), rng() * 20)
    } else {
      petal(
        geos,
        frame,
        (0.08 + t * 0.1) * scale,
        (0.045 + t * 0.02) * scale,
        0.02,
        0.045 * scale,
        base,
        tip.clone().lerp(new Color('#f6d5c8'), t * 0.45),
        rng() * 20,
      )
    }
  }
}

function blade(geos: BufferGeometry[], origin: Vector3, yaw: number, height: number, color: Color, seed: number) {
  const frame = flowerFrame(origin, 0.15, yaw)
  const tip = color.clone().lerp(new Color('#e7f0c8'), 0.35)
  paintedSheet(
    geos,
    frame,
    5,
    2,
    (u, v) => new Vector3(Math.sin(u * 1.4) * height * 0.08, u * height, v * height * 0.012 * (1 - u * 0.7)),
    (u, v) => wash(color, tip, u, v, seed),
  )
}

function addBloom(
  geos: BufferGeometry[],
  rng: Rng,
  kind: PlantKind,
  origin: Vector3,
  yaw: number,
  petalColor: Color,
  alt: Color,
  center: Color,
  scale: number,
  outline: PetalOutline | null = null,
) {
  switch (kind) {
    case 'tulip':
      tulip(geos, rng, origin, yaw, petalColor, alt, scale, outline)
      break
    case 'ranunculus':
      ranunculus(geos, rng, origin, yaw, petalColor, alt, center, scale, outline)
      break
    case 'anthurium':
      anthurium(geos, rng, origin, yaw, petalColor, center, scale, outline)
      break
    case 'gerbera':
      openBloom(geos, rng, origin, yaw, petalColor, alt, center, 16, 0.16 * scale, 0.038 * scale, 0, true, outline)
      openBloom(geos, rng, origin.clone().add(new Vector3(0, 0.01, 0)), yaw + 0.2, petalColor, alt, center, 10, 0.09 * scale, 0.03 * scale, 0, false, outline)
      break
    case 'cosmos':
      openBloom(geos, rng, origin, yaw, petalColor, alt, center, 8, 0.18 * scale, 0.07 * scale, 0.28, true, outline)
      break
    case 'daisy':
      openBloom(geos, rng, origin, yaw, petalColor, alt, center, 14, 0.15 * scale, 0.072 * scale, 0, true, outline)
      break
    default:
      break
  }
}

export function buildBouquet(plant: Plant, mouthR: number) {
  const rng = mulberry32(plant.seed || 1)
  const geos: BufferGeometry[] = []
  const petalColor = new Color(plant.petal)
  const alt = new Color(plant.petalAlt)
  const center = new Color(plant.center)
  const stem = new Color(plant.stem)
  const outline = petalOutline(plant)

  if (plant.kind === 'succulent') {
    const n = Math.max(1, Math.min(5, plant.count))
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2 + rng()
      const rad = i === 0 ? 0 : mouthR * 0.55 * plant.spread
      const origin = new Vector3(Math.cos(angle) * rad, 0.02, Math.sin(angle) * rad)
      const scale = (i === 0 ? 1 : 0.62) * (0.75 + plant.height * 0.45)
      succulent(geos, rng, origin, scale, stem.clone().lerp(petalColor, 0.35), stem.clone().lerp(alt, 0.55), outline)
    }
    return pack(geos)
  }

  const stems = plant.kind === 'grass' ? Math.max(7, plant.count * 3) : plant.count
  for (let i = 0; i < stems; i++) {
    const angle = rng() * Math.PI * 2
    const radial = Math.max(mouthR, 0.08) * (0.12 + 0.85 * rng()) * plant.spread * (plant.kind === 'grass' ? 0.85 : 1)
    const ox = Math.cos(angle) * radial
    const oz = Math.sin(angle) * radial
    const tall =
      plant.kind === 'grass'
        ? 0.42 + rng() * 0.9
        : plant.kind === 'foliage'
          ? 0.2 + rng() * 0.36
          : plant.kind === 'anthurium'
            ? 0.48 + rng() * 0.36
            : 0.36 + rng() * 0.48
    const height = tall * plant.height
    const fan = (plant.kind === 'grass' ? 0.04 : 0.06 + plant.spread * 0.1) * (0.6 + rng())
    const base = new Vector3(ox * 0.25, 0, oz * 0.25)
    const mid = new Vector3(ox * 0.65 + Math.cos(angle + 1.2) * fan * 0.35, height * 0.55, oz * 0.65 + Math.sin(angle + 1.2) * fan * 0.35)
    const top = new Vector3(ox + Math.cos(angle) * fan, height, oz + Math.sin(angle) * fan)
    const stemLow = stem.clone().multiplyScalar(0.82)
    const stemHigh = stem.clone().lerp(new Color('#d5e2b4'), 0.28)

    if (plant.kind === 'grass') {
      blade(geos, base, angle, height, stemHigh.clone().lerp(petalColor, 0.18), rng() * 20)
      continue
    }

    stemTube(geos, base, mid, top, 0.008, stemLow, stemHigh)

    if (rng() < 0.9) {
      const leafColor = stem.clone().lerp(petalColor, plant.kind === 'foliage' ? 0.45 : 0.12)
      leaf(geos, mid, angle + rng(), 0.9 + rng() * 0.4, plant.kind === 'foliage' ? 0.16 + rng() * 0.06 : 0.1 + rng() * 0.04, plant.kind === 'foliage' ? 0.07 : 0.04, leafColor, rng() * 20)
    }

    if (plant.kind === 'foliage') {
      const big = stem.clone().lerp(petalColor, 0.55 + rng() * 0.3)
      leaf(geos, top, angle, 0.55 + rng() * 0.3, 0.22 + rng() * 0.08, 0.1 + rng() * 0.03, big, rng() * 20)
      leaf(geos, mid.clone().add(new Vector3(0, 0.04, 0)), angle + 2.1, 1.1, 0.14, 0.06, stem.clone().lerp(petalColor, 0.35), rng() * 20)
      continue
    }

    const bloomScale = (0.9 + rng() * 0.35) * (0.85 + plant.height * 0.2)
    addBloom(geos, rng, plant.kind, top, angle, petalColor, alt, center, bloomScale, outline)
  }

  return pack(geos)
}

function pack(geos: BufferGeometry[]) {
  if (geos.length === 0) {
    const empty = new BufferGeometry()
    empty.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0]), 3))
    empty.setAttribute('color', new BufferAttribute(new Float32Array([0.4, 0.5, 0.3]), 3))
    return empty
  }
  for (const geometry of geos) {
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'color') geometry.deleteAttribute(name)
    }
  }
  const merged = mergeGeometries(geos, false)
  for (const geometry of geos) geometry.dispose()
  if (!merged) {
    const empty = new BufferGeometry()
    empty.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0]), 3))
    return empty
  }
  merged.computeBoundingSphere()
  return merged
}
