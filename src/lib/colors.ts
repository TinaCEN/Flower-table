import { Color } from 'three'

export const FLOWER_COLORS = [
  '#ff4f9a',
  '#ff3b3b',
  '#ff7a1a',
  '#ffb38a',
  '#ffd23f',
  '#a6e22e',
  '#4fb3ff',
  '#3a5bff',
  '#b48cff',
  '#8f3fff',
  '#ff9ed2',
  '#fff3e0',
] as const

export const CENTER_COLORS = ['#ffd23f', '#3b2a1f', '#ff7a1a', '#3a5bff', '#fff6e8', '#1e9e6a', '#ff4f9a'] as const

export const STEM_COLORS = ['#4caf50', '#5cc96b', '#3f9b5a', '#7bc950', '#2f8f6a', '#8fd16a'] as const

export const SUCCULENT_COLORS = ['#7fc8a9', '#9ad0b0', '#6fb7a0', '#b9d7a8', '#a3b8ff', '#c4a7e7'] as const

export const BLUSH_COLORS = ['#ff8fb1', '#ff9f6b', '#c17bff', '#ff5f6d'] as const

export const GLAZE_COLORS = [
  '#3a5bff',
  '#4fb3ff',
  '#3ddc97',
  '#7bc950',
  '#ffd23f',
  '#ff9a1f',
  '#ff5a36',
  '#ff4f9a',
  '#b48cff',
  '#8f3fff',
] as const

export const BODY_COLORS = ['#fbf4ea', '#ffffff', '#ffe3ea', '#fff1c4', '#dff6e8', '#dcecff', '#ece2ff', '#ffd9c2'] as const

export type ClothPattern = 'stripes' | 'gingham' | 'dots' | 'waves' | 'checker'

export const CLOTH_PATTERNS: { id: ClothPattern; name: string }[] = [
  { id: 'stripes', name: 'Stripes' },
  { id: 'gingham', name: 'Gingham' },
  { id: 'dots', name: 'Dots' },
  { id: 'waves', name: 'Waves' },
  { id: 'checker', name: 'Checks' },
]

export const CLOTH_COLORS = [
  { id: 'blue', name: 'Blue', color: '#4a86e8' },
  { id: 'red', name: 'Tomato', color: '#f0443a' },
  { id: 'purple', name: 'Grape', color: '#9a6bff' },
  { id: 'pink', name: 'Berry', color: '#ff6fae' },
  { id: 'orange', name: 'Orange', color: '#ff8a2a' },
  { id: 'yellow', name: 'Lemon', color: '#ffc21a' },
  { id: 'green', name: 'Mint', color: '#35c18a' },
] as const

const tmp = new Color()
const hsl = { h: 0, s: 0, l: 0 }

export function shiftHue(hex: string, deg: number, dl = 0, ds = 0): string {
  tmp.set(hex).getHSL(hsl)
  tmp.setHSL((hsl.h + deg / 360 + 1) % 1, Math.min(1, Math.max(0, hsl.s + ds)), Math.min(0.95, Math.max(0.08, hsl.l + dl)))
  return '#' + tmp.getHexString()
}

export function mix(a: string, b: string, t: number): string {
  return '#' + new Color(a).lerp(new Color(b), t).getHexString()
}

export function backgroundFor(clothColor: string) {
  return {
    from: mix(clothColor, '#f7f1e4', 0.9),
    to: mix(clothColor, '#f0e0d0', 0.8),
  }
}
