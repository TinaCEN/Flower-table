import { CanvasTexture, MeshBasicMaterial, MeshStandardMaterial, SRGBColorSpace } from 'three'
import { mulberry32 } from '@/lib/random'

const SOILS = [
  { name: 'umber', base: '#4a2e1b', dark: '#2a180e', light: '#7a5340' },
  { name: 'ochre', base: '#c6a15a', dark: '#8d642c', light: '#e6cc8c' },
  { name: 'ash', base: '#c8c2b8', dark: '#8e8880', light: '#eeeae3' },
  { name: 'ink', base: '#1b1815', dark: '#0c0b0a', light: '#3d3732' },
] as const

export type SoilStyle = {
  name: (typeof SOILS)[number]['name']
  base: string
  dark: string
  light: string
  grain: boolean
  level: number
}

const soilMaterials = new Map<string, MeshStandardMaterial>()

export function soilStyle(seed: number): SoilStyle {
  const rng = mulberry32((seed || 1) ^ 0x51ed1e)
  const tone = SOILS[Math.floor(rng() * SOILS.length)]
  return {
    ...tone,
    grain: rng() < 0.55,
    level: 0.965 + rng() * 0.02,
  }
}

export function waterLevel(seed: number) {
  const rng = mulberry32((seed || 1) ^ 0xa5a5a5a5)
  return 0.96 + rng() * 0.025
}

function soilTexture(style: SoilStyle) {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not paint soil')
  ctx.fillStyle = style.base
  ctx.fillRect(0, 0, size, size)
  const rng = mulberry32(style.name.length * 1000 + (style.grain ? 17 : 3))
  const specks = style.grain ? 170 : 46
  for (let i = 0; i < specks; i++) {
    const pebble = style.grain && rng() < 0.72
    const radius = pebble ? 2.2 + rng() * 6.5 : 8 + rng() * 18
    ctx.globalAlpha = pebble ? 0.55 + rng() * 0.4 : 0.06 + rng() * 0.06
    ctx.fillStyle = rng() < 0.45 ? style.light : style.dark
    ctx.beginPath()
    ctx.ellipse(rng() * size, rng() * size, radius, radius * (0.65 + rng() * 0.4), rng() * Math.PI, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

export function soilMaterial(style: SoilStyle) {
  const key = `${style.name}-${style.grain ? 'grain' : 'smooth'}`
  const found = soilMaterials.get(key)
  if (found) return found
  const map = soilTexture(style)
  const material = new MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: style.grain ? 0.045 : 0.008,
    roughness: style.grain ? 0.97 : 0.86,
    metalness: 0,
  })
  soilMaterials.set(key, material)
  return material
}

function waterTexture() {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not paint water')
  ctx.clearRect(0, 0, size, size)
  const wash = ctx.createRadialGradient(size * 0.48, size * 0.46, size * 0.04, size * 0.5, size * 0.5, size * 0.5)
  wash.addColorStop(0, 'rgba(214, 244, 255, 0.16)')
  wash.addColorStop(0.5, 'rgba(160, 216, 236, 0.32)')
  wash.addColorStop(0.84, 'rgba(96, 190, 216, 0.58)')
  wash.addColorStop(1, 'rgba(62, 164, 196, 0.82)')
  ctx.fillStyle = wash
  ctx.fillRect(0, 0, size, size)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)'
  ctx.lineWidth = 3
  for (const scale of [0.34, 0.58]) {
    ctx.beginPath()
    ctx.ellipse(size * 0.5, size * 0.52, size * scale * 0.72, size * scale * 0.5, -0.15, 0.2, Math.PI * 1.35)
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)'
  ctx.beginPath()
  ctx.ellipse(size * 0.36, size * 0.32, 30, 13, -0.7, 0, Math.PI * 2)
  ctx.fill()
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.premultiplyAlpha = false
  texture.needsUpdate = true
  return texture
}

export const waterMaterial = new MeshBasicMaterial({
  map: waterTexture(),
  transparent: true,
  depthWrite: false,
  toneMapped: false,
  premultipliedAlpha: false,
})

export const waterBodyMaterial = new MeshStandardMaterial({
  color: '#b7e2f2',
  roughness: 0.12,
  metalness: 0,
  transparent: true,
  opacity: 0.07,
  depthWrite: false,
})
