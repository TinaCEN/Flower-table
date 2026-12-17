import { viewPlane } from '@/lib/view'

export type FlatPoint = { x: number; y: number }

const SPAN_X = 1.35
const SPAN_Y = 1.2

function dist(a: FlatPoint, b: FlatPoint) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function far(points: FlatPoint[], a: FlatPoint, b: FlatPoint) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const span = dx * dx + dy * dy || 1
  let best = 0
  let at = 0
  for (let i = 1; i < points.length - 1; i++) {
    const t = ((points[i].x - a.x) * dx + (points[i].y - a.y) * dy) / span
    const px = a.x + dx * t
    const py = a.y + dy * t
    const gap = Math.hypot(points[i].x - px, points[i].y - py)
    if (gap > best) {
      best = gap
      at = i
    }
  }
  return { best, at }
}

function simplify(points: FlatPoint[], epsilon: number): FlatPoint[] {
  if (points.length < 3) return points.slice()
  const { best, at } = far(points, points[0], points[points.length - 1])
  if (best <= epsilon) return [points[0], points[points.length - 1]]
  const left = simplify(points.slice(0, at + 1), epsilon)
  const right = simplify(points.slice(at), epsilon)
  return left.slice(0, -1).concat(right)
}

function round3(value: number) {
  return Math.round(value * 1000) / 1000
}

function place(x: number, y: number, yaw: number): [number, number, number] {
  const wx = x * viewPlane.rightX
  const wz = x * viewPlane.rightZ
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  return [round3(wx * cos - wz * sin), round3(y), round3(wx * sin + wz * cos)]
}

export function sketchToStem(points: FlatPoint[], width: number, height: number, yaw = 0) {
  if (points.length < 2 || width < 8 || height < 8) return null
  let travel = 0
  for (let i = 1; i < points.length; i++) travel += dist(points[i - 1], points[i])
  if (travel < 14) return null

  const spaced = [points[0]]
  for (const point of points) {
    if (dist(point, spaced[spaced.length - 1]) >= 2.5) spaced.push(point)
  }
  if (spaced.length < 2) return null
  const rough = simplify(spaced, 5.5)
  if (rough.length < 2) return null

  const mapped = rough.map((point) => ({
    x: (point.x / width - 0.5) * SPAN_X,
    y: (1 - point.y / height) * SPAN_Y,
  }))
  let root = 0
  for (let i = 1; i < mapped.length; i++) {
    if (mapped[i].y < mapped[root].y) root = i
  }
  const origin = mapped[root]
  const shifted = mapped.map((point) => [point.x - origin.x, point.y - origin.y, 0] as [number, number, number])
  let reach = 0
  for (const point of shifted) reach = Math.max(reach, Math.hypot(point[0], point[1]))
  if (reach > 0.001 && reach < 0.34) {
    const gain = 0.5 / reach
    for (const point of shifted) {
      point[0] *= gain
      point[1] *= gain
    }
  }
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  return {
    pts: shifted.slice(0, 72).map((point) => place(point[0], point[1], yaw)),
    normal: [round3(viewPlane.faceX * cos - viewPlane.faceZ * sin), 0, round3(viewPlane.faceX * sin + viewPlane.faceZ * cos)] as [
      number,
      number,
      number,
    ],
  }
}
