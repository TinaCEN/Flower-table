let gustX = 0
let gustZ = 0
let gustVX = 0
let gustVZ = 0
let gustLife = 0

export function pushGust(x: number, z: number, vx: number, vz: number) {
  const speed = Math.hypot(vx, vz)
  if (speed < 0.25) return
  const capped = Math.min(speed, 3.2)
  gustX = x
  gustZ = z
  gustVX = (vx / speed) * capped
  gustVZ = (vz / speed) * capped
  gustLife = 0.55
}

export function stepBreeze(dt: number) {
  gustLife = Math.max(0, gustLife - dt)
  if (gustLife === 0) {
    gustVX = 0
    gustVZ = 0
  }
}

export function windAt(x: number, z: number, time: number) {
  const ambientX = Math.sin(time * 0.62) * 0.18 + Math.sin(time * 1.7 + z) * 0.07
  const ambientZ = Math.cos(time * 0.48 + x * 0.3) * 0.14
  let influence = 0
  if (gustLife > 0) {
    const dx = x - gustX
    const dz = z - gustZ
    influence = Math.exp(-(dx * dx + dz * dz) / 0.5) * Math.min(1, gustLife / 0.35)
  }
  let wx = ambientX + gustVX * influence * 0.85
  let wz = ambientZ + gustVZ * influence * 0.85
  const mag = Math.hypot(wx, wz)
  if (mag > 1.35) {
    wx *= 1.35 / mag
    wz *= 1.35 / mag
  }
  return { x: wx, z: wz }
}
