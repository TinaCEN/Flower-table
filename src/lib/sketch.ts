export type FlatPoint = { x: number; y: number }

function dist(a: FlatPoint, b: FlatPoint) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function round3(value: number) {
  return Math.round(value * 1000) / 1000
}

function resample(points: FlatPoint[]) {
  let total = 0
  for (let i = 1; i < points.length; i++) total += dist(points[i - 1], points[i])
  const step = Math.max(3, total / 28)
  const out = [points[0]]
  let carry = 0
  for (let i = 1; i < points.length; i++) {
    let from = points[i - 1]
    const to = points[i]
    let span = dist(from, to)
    if (span < 1e-4) continue
    while (carry + span >= step) {
      const t = (step - carry) / span
      from = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
      out.push(from)
      span = dist(from, to)
      carry = 0
      if (out.length > 36) return out
    }
    carry += span
  }
  if (dist(out[out.length - 1], points[points.length - 1]) > step * 0.35) out.push(points[points.length - 1])
  return out
}

export function sketchToPetal(points: FlatPoint[], width: number, height: number) {
  if (points.length < 2 || width < 8 || height < 8) return null
  let travel = 0
  for (let i = 1; i < points.length; i++) travel += dist(points[i - 1], points[i])
  if (travel < 14) return null

  const line = resample(points)
  if (line.length < 2) return null
  const closed = dist(line[0], line[line.length - 1]) < Math.max(16, travel * 0.18)
  const samples = closed ? line.slice(0, -1) : line
  if (samples.length < 2) return null

  let base = samples[0]
  let tip = samples[samples.length - 1]
  if (closed) {
    const mid = samples.reduce((sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }), { x: 0, y: 0 })
    mid.x /= samples.length
    mid.y /= samples.length
    tip = samples.reduce((far, point) => (dist(point, mid) > dist(far, mid) ? point : far), samples[0])
    base = samples.reduce((far, point) => (dist(point, tip) > dist(far, tip) ? point : far), samples[0])
  } else if (line[0].y < line[line.length - 1].y) {
    base = line[line.length - 1]
    tip = line[0]
  }

  const axisX = tip.x - base.x
  const axisY = tip.y - base.y
  const span = Math.hypot(axisX, axisY) || 1
  const ux = axisX / span
  const uy = axisY / span
  const projected = samples.map((point) => {
    const dx = point.x - base.x
    const dy = point.y - base.y
    return { along: (dx * ux + dy * uy) / span, side: (dx * -uy + dy * ux) / span }
  })
  let minAlong = Infinity
  let maxAlong = -Infinity
  for (const point of projected) {
    minAlong = Math.min(minAlong, point.along)
    maxAlong = Math.max(maxAlong, point.along)
  }
  const reach = maxAlong - minAlong || 1
  let widest = 0
  const fitted = projected.map((point) => {
    const along = (point.along - minAlong) / reach
    const side = point.side / reach
    widest = Math.max(widest, Math.abs(side))
    return { along, side }
  })
  const squeeze = widest > 0.9 ? 0.9 / widest : 1
  const ordered = closed && fitted[0].along > fitted[Math.floor(fitted.length / 2)].along ? fitted.slice().reverse() : fitted
  return {
    pts: ordered.map((point) => [round3(point.along), round3(point.side * squeeze), 0] as [number, number, number]),
    normal: [closed ? 1 : 0, 0, 1] as [number, number, number],
  }
}
