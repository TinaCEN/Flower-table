import { windAt } from '@/scene/breeze'

export const CLOTH_WIDTH = 6.5
export const CLOTH_DEPTH = 5.05
export const CLOTH_SEG_X = 48
export const CLOTH_SEG_Z = 36

const COLS = CLOTH_SEG_X + 1
const ROWS = CLOTH_SEG_Z + 1
const COUNT = COLS * ROWS
const TABLE_X = 2.2
const TABLE_Z = 1.64
const TABLE_Y = 0.016

type Link = { a: number; b: number; rest: number; bend: boolean }

export type ClothObstacle = { x: number; z: number; r: number }

export type ClothSim = {
  step: (dt: number, time: number, obstacles: ClothObstacle[]) => void
  write: (target: { setXYZ: (index: number, x: number, y: number, z: number) => void }) => void
  beginGrab: (x: number, y: number, z: number) => void
  dragGrab: (x: number, y: number, z: number) => void
  cancelGrab: () => void
  endGrab: () => void
  cornerDrop: () => number
}

function anchorOf(x: number, z: number) {
  const edge = Math.max(Math.abs(x) / TABLE_X, Math.abs(z) / TABLE_Z)
  if (edge >= 1) return 0
  return (1 - edge) ** 1.35
}

export function createCloth(): ClothSim {
  const restX = new Float32Array(COUNT)
  const restY = new Float32Array(COUNT)
  const restZ = new Float32Array(COUNT)
  const ax = new Float32Array(COUNT)
  const x = new Float32Array(COUNT)
  const y = new Float32Array(COUNT)
  const z = new Float32Array(COUNT)
  const px = new Float32Array(COUNT)
  const py = new Float32Array(COUNT)
  const pz = new Float32Array(COUNT)
  const snapX = new Float32Array(COUNT)
  const snapY = new Float32Array(COUNT)
  const snapZ = new Float32Array(COUNT)
  const snapPX = new Float32Array(COUNT)
  const snapPY = new Float32Array(COUNT)
  const snapPZ = new Float32Array(COUNT)

  const hemX = CLOTH_WIDTH / 2 - TABLE_X
  const hemZ = CLOTH_DEPTH / 2 - TABLE_Z
  for (let iy = 0; iy < ROWS; iy++) {
    for (let ix = 0; ix < COLS; ix++) {
      const index = iy * COLS + ix
      const rx = (ix / CLOTH_SEG_X - 0.5) * CLOTH_WIDTH
      const rz = (iy / CLOTH_SEG_Z - 0.5) * CLOTH_DEPTH
      ax[index] = anchorOf(rx, rz)
      const ox = Math.max(0, Math.abs(rx) - TABLE_X)
      const oz = Math.max(0, Math.abs(rz) - TABLE_Z)
      let px0 = rx
      let py0 = TABLE_Y
      let pz0 = rz
      if (ox > 0 || oz > 0) {
        const u = ox / hemX
        const v = oz / hemZ
        const fall = Math.min(1, Math.hypot(u, v))
        const ease = fall * fall * (3 - 2 * fall)
        const alongX = (rx / CLOTH_WIDTH) * Math.PI * 10 - Math.PI / 2
        const alongZ = (rz / CLOTH_DEPTH) * Math.PI * 6 - Math.PI / 2
        const waveX = Math.sin(alongX)
        const waveZ = Math.sin(alongZ)
        const mix = u / (u + v)
        const wave = waveX * (1 - mix) + waveZ * mix
        const lobe = Math.max(0, wave * 0.5 + 0.5) ** 0.7
        const corner = Math.min(u, v)
        const dip = Math.min(1, Math.max(lobe, corner * 1.15))
        const facing = rz > 0 ? 1 : 0.88
        const hang = ease * facing * (0.5 + dip * 0.58)
        const crease = (1 - lobe) ** 1.6 * (1 - Math.min(1, corner))
        const tuck = ease * (0.05 + crease * 0.28)
        const groove = Math.sin(Math.min(1, ease) * Math.PI) * crease
        px0 = rx - Math.sign(rx) * (ox * tuck + groove * 0.05)
        pz0 = rz - Math.sign(rz) * (oz * tuck + groove * 0.05)
        py0 = TABLE_Y - hang - corner * corner * 0.1
      }
      x[index] = px0
      y[index] = py0
      z[index] = pz0
      restX[index] = px0
      restY[index] = py0
      restZ[index] = pz0
      px[index] = px0
      py[index] = py0
      pz[index] = pz0
    }
  }

  const links: Link[] = []
  const add = (a: number, b: number, bend: boolean) => {
    const rest = Math.hypot(x[a] - x[b], y[a] - y[b], z[a] - z[b])
    links.push({ a, b, rest: Math.max(0.0001, rest), bend })
  }
  for (let iy = 0; iy < ROWS; iy++) {
    for (let ix = 0; ix < COLS; ix++) {
      const index = iy * COLS + ix
      if (ix + 1 < COLS) add(index, index + 1, false)
      if (iy + 1 < ROWS) add(index, index + COLS, false)
      if (ix + 2 < COLS) add(index, index + 2, true)
      if (iy + 2 < ROWS) add(index, index + COLS * 2, true)
    }
  }

  let grab = new Int16Array(0)
  let grabOx = new Float32Array(0)
  let grabOy = new Float32Array(0)
  let grabOz = new Float32Array(0)
  let grabbed = false
  let grabX = 0
  let grabY = 0
  let grabZ = 0

  const solve = (link: Link, amount: number) => {
    const a = link.a
    const b = link.b
    const dx = x[b] - x[a]
    const dy = y[b] - y[a]
    const dz = z[b] - z[a]
    const dist = Math.hypot(dx, dy, dz) || 0.0001
    const fix = ((dist - link.rest) / dist) * amount
    const holdA = ax[a] > 0.72 ? 0.15 : 0.5
    const holdB = ax[b] > 0.72 ? 0.15 : 0.5
    const sum = holdA + holdB || 1
    x[a] += dx * fix * (holdA / sum)
    y[a] += dy * fix * (holdA / sum)
    z[a] += dz * fix * (holdA / sum)
    x[b] -= dx * fix * (holdB / sum)
    y[b] -= dy * fix * (holdB / sum)
    z[b] -= dz * fix * (holdB / sum)
  }

  return {
    step(dt, time, obstacles) {
      const step = Math.min(0.033, dt)
      const grabbedSet = grabbed ? new Set(grab) : null
      for (let i = 0; i < COUNT; i++) {
        if (grabbedSet?.has(i)) continue
        const wind = windAt(x[i], z[i], time)
        const hang = 1 - ax[i]
        const fx = wind.x * (0.45 + hang * 9)
        const fz = wind.z * (0.45 + hang * 9)
        const fy = -4.2 * (ax[i] > 0.45 ? 0.15 : 1) + Math.sin(time * 2.6 + restX[i] * 1.8 + restZ[i]) * hang * 2.4
        const damp = ax[i] > 0.05 ? 0.78 : 0.972
        const nx = x[i] + (x[i] - px[i]) * damp + fx * step * step
        const ny = y[i] + (y[i] - py[i]) * damp + fy * step * step
        const nz = z[i] + (z[i] - pz[i]) * damp + fz * step * step
        px[i] = x[i]
        py[i] = y[i]
        pz[i] = z[i]
        x[i] = nx
        y[i] = ny
        z[i] = nz
      }

      for (let pass = 0; pass < 4; pass++) {
        for (const link of links) solve(link, link.bend ? 0.22 : 0.85)
      }

      for (let i = 0; i < COUNT; i++) {
        if (grabbedSet?.has(i)) continue
        const weight = ax[i]
        if (weight > 0.55) {
          x[i] = restX[i]
          y[i] = TABLE_Y
          z[i] = restZ[i]
          px[i] = x[i]
          py[i] = y[i]
          pz[i] = z[i]
        } else if (weight > 0) {
          const pull = weight * 0.28
          x[i] += (restX[i] - x[i]) * pull
          z[i] += (restZ[i] - z[i]) * pull
          y[i] += (TABLE_Y - y[i]) * (0.35 + weight * 0.55)
        } else {
          x[i] += (restX[i] - x[i]) * 0.018
          y[i] += (restY[i] - y[i]) * 0.065
          z[i] += (restZ[i] - z[i]) * 0.018
        }
        const onTable = Math.abs(x[i]) < TABLE_X && Math.abs(z[i]) < TABLE_Z
        if (onTable && y[i] < TABLE_Y) {
          y[i] = TABLE_Y
          py[i] = y[i]
        }
        if (y[i] < -1.7) {
          y[i] = -1.7
          py[i] = y[i]
        }
      }

      for (const vase of obstacles) {
        for (let i = 0; i < COUNT; i++) {
          if (y[i] > 0.2) continue
          const dx = x[i] - vase.x
          const dz = z[i] - vase.z
          const dist = Math.hypot(dx, dz)
          if (dist >= vase.r || dist < 0.0001) continue
          const push = (vase.r - dist) / dist
          x[i] += dx * push
          z[i] += dz * push
        }
      }

      if (grabbed) {
        for (let n = 0; n < grab.length; n++) {
          const i = grab[n]
          const nx = grabX + grabOx[n]
          const ny = grabY + grabOy[n]
          const nz = grabZ + grabOz[n]
          px[i] = x[i] - (nx - x[i]) * 0.45
          py[i] = y[i] - (ny - y[i]) * 0.45
          pz[i] = z[i] - (nz - z[i]) * 0.45
          x[i] = nx
          y[i] = ny
          z[i] = nz
        }
      }
    },
    write(target) {
      for (let i = 0; i < COUNT; i++) target.setXYZ(i, x[i], y[i], z[i])
    },
    beginGrab(gx, gy, gz) {
      snapX.set(x)
      snapY.set(y)
      snapZ.set(z)
      snapPX.set(px)
      snapPY.set(py)
      snapPZ.set(pz)
      const picked: number[] = []
      for (let i = 0; i < COUNT; i++) {
        const dist = Math.hypot(x[i] - gx, (y[i] - gy) * 0.65, z[i] - gz)
        if (dist < 0.62) picked.push(i)
      }
      if (picked.length === 0) {
        let best = 0
        let bestDist = Infinity
        for (let i = 0; i < COUNT; i++) {
          const dist = (x[i] - gx) ** 2 + (z[i] - gz) ** 2
          if (dist < bestDist) {
            bestDist = dist
            best = i
          }
        }
        picked.push(best)
      }
      grab = Int16Array.from(picked)
      grabOx = new Float32Array(picked.length)
      grabOy = new Float32Array(picked.length)
      grabOz = new Float32Array(picked.length)
      for (let n = 0; n < picked.length; n++) {
        const i = picked[n]
        grabOx[n] = x[i] - gx
        grabOy[n] = y[i] - gy
        grabOz[n] = z[i] - gz
      }
      grabX = gx
      grabY = gy
      grabZ = gz
      grabbed = true
    },
    dragGrab(gx, gy, gz) {
      grabX = gx
      grabY = gy
      grabZ = gz
    },
    cancelGrab() {
      x.set(snapX)
      y.set(snapY)
      z.set(snapZ)
      px.set(snapPX)
      py.set(snapPY)
      pz.set(snapPZ)
      grabbed = false
    },
    endGrab() {
      grabbed = false
    },
    cornerDrop() {
      let lowest = 0
      for (let i = 0; i < COUNT; i++) if (y[i] < lowest) lowest = y[i]
      return lowest
    },
  }
}
