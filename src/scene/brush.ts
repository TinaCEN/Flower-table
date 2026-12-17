import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three'

export function soften(pts: Vector3[]) {
  if (pts.length < 3) return pts.map((point) => point.clone())
  const out = [pts[0].clone()]
  for (let i = 1; i < pts.length - 1; i++) {
    out.push(
      pts[i - 1]
        .clone()
        .multiplyScalar(0.18)
        .add(pts[i].clone().multiplyScalar(0.64))
        .add(pts[i + 1].clone().multiplyScalar(0.18)),
    )
  }
  out.push(pts[pts.length - 1].clone())
  return out
}

export function resample(pts: Vector3[]) {
  if (pts.length < 2) return pts.map((point) => point.clone())
  let total = 0
  for (let i = 1; i < pts.length; i++) total += pts[i].distanceTo(pts[i - 1])
  const spacing = Math.max(0.014, total / 140)
  const out = [pts[0].clone()]
  let carry = 0
  for (let i = 1; i < pts.length; i++) {
    let from = pts[i - 1]
    const to = pts[i]
    let span = from.distanceTo(to)
    if (span < 1e-6) continue
    while (carry + span >= spacing) {
      const t = (spacing - carry) / span
      const next = from.clone().lerp(to, t)
      out.push(next)
      from = next
      span = from.distanceTo(to)
      carry = 0
      if (out.length > 110) return out
    }
    carry += span
  }
  const last = pts[pts.length - 1]
  if (out[out.length - 1].distanceTo(last) > spacing * 0.35) out.push(last.clone())
  return out
}

export function brushRibbon(pts: Vector3[], normal: Vector3, spine: Color, edge: Color, seed: number, width = 0.13) {
  if (pts.length < 2) return null
  const up = normal.clone()
  if (up.lengthSq() < 1e-6) up.set(0, 0, 1)
  up.normalize()
  const across = 2
  const sides: Vector3[] = []
  let carried = new Vector3()
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)]
    const next = pts[Math.min(pts.length - 1, i + 1)]
    const tangent = next.clone().sub(prev)
    if (tangent.lengthSq() < 1e-8) tangent.set(0, 1, 0)
    else tangent.normalize()
    const side = new Vector3().crossVectors(tangent, up)
    if (side.lengthSq() < 1e-8) side.crossVectors(tangent, new Vector3(0, 1, 0))
    side.normalize()
    if (i > 0 && side.dot(carried) < 0) side.negate()
    carried = side
    sides.push(side)
  }

  const grid: Vector3[] = []
  const tint: number[] = []
  for (let i = 0; i < pts.length; i++) {
    const along = i / (pts.length - 1)
    const taper = 0.55 + 0.45 * Math.sin(Math.PI * along) ** 0.85
    const wobble = 0.9 + 0.1 * Math.sin(along * Math.PI * 2.4 + seed)
    const half = width * taper * wobble
    for (let k = 0; k <= across; k++) {
      const v = (k / across) * 2 - 1
      const bulge = Math.sqrt(Math.max(0, 1 - v * v))
      const point = pts[i].clone()
      point.addScaledVector(sides[i], v * half)
      point.addScaledVector(up, bulge * half * 0.16)
      grid.push(point)
      const tone = spine.clone().lerp(edge, 0.28 + along * 0.62)
      tone.lerp(new Color('#fffaf2'), Math.abs(v) ** 1.35 * 0.72)
      const fleck = 0.94 + 0.06 * Math.sin(along * 18 + k + seed)
      tone.multiplyScalar(fleck)
      tint.push(tone.r, tone.g, tone.b)
    }
  }

  const positions: number[] = []
  const colors: number[] = []
  const push = (index: number) => {
    const point = grid[index]
    positions.push(point.x, point.y, point.z)
    colors.push(tint[index * 3], tint[index * 3 + 1], tint[index * 3 + 2])
  }
  const columns = across + 1
  for (let i = 0; i < pts.length - 1; i++) {
    for (let k = 0; k < across; k++) {
      const a = i * columns + k
      const b = (i + 1) * columns + k
      const c = (i + 1) * columns + k + 1
      const d = i * columns + k + 1
      push(a)
      push(b)
      push(c)
      push(a)
      push(c)
      push(d)
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}
