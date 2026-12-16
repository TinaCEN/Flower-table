export type Rng = () => number

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const randSeed = () => Math.floor(Math.random() * 2 ** 31)

export const pick = <T,>(r: Rng, arr: readonly T[]): T => arr[Math.floor(r() * arr.length) % arr.length]

export const range = (r: Rng, min: number, max: number) => min + (max - min) * r()

export const intRange = (r: Rng, min: number, max: number) => Math.floor(range(r, min, max + 1))

export function weighted<T>(r: Rng, items: readonly [T, number][]): T {
  const total = items.reduce((s, [, w]) => s + w, 0)
  let x = r() * total
  for (const [v, w] of items) {
    x -= w
    if (x <= 0) return v
  }
  return items[items.length - 1][0]
}

export function hashNumbers(nums: number[]): number {
  let h = 2166136261
  for (const n of nums) {
    h ^= Math.floor(n * 1000) & 0xffffffff
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
