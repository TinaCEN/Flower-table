import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace, type CanvasTexture as CanvasTextureType } from 'three'
import type { ClothPattern } from '@/lib/colors'
import type { Stroke, Vase, VasePattern } from '@/types'

function canvas(size: number) {
  const el = document.createElement('canvas')
  el.width = size
  el.height = size
  const ctx = el.getContext('2d')
  if (!ctx) throw new Error('Could not create a canvas')
  return { el, ctx }
}

function finish(el: HTMLCanvasElement, repeat = false, color = true) {
  const texture = new CanvasTexture(el)
  texture.colorSpace = color ? SRGBColorSpace : NoColorSpace
  texture.anisotropy = 8
  texture.needsUpdate = true
  if (repeat) {
    texture.wrapS = RepeatWrapping
    texture.wrapT = RepeatWrapping
  }
  return texture
}

function weaveShade(ctx: CanvasRenderingContext2D, size: number) {
  const image = ctx.getImageData(0, 0, size, size)
  const data = image.data
  const thread = 4
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cellX = Math.floor(x / thread)
      const cellY = Math.floor(y / thread)
      const over = (cellX + cellY) % 2 === 0
      const along = over ? (x % thread) / thread : (y % thread) / thread
      const ridge = Math.sin(along * Math.PI)
      const slub = ((x * 17 + y * 9) % 13) - 6
      const shade = (ridge - 0.55) * 34 + slub * 0.55
      const index = (y * size + x) * 4
      data[index] = Math.max(0, Math.min(255, data[index] + shade))
      data[index + 1] = Math.max(0, Math.min(255, data[index + 1] + shade * 0.94))
      data[index + 2] = Math.max(0, Math.min(255, data[index + 2] + shade * 0.88))
    }
  }
  ctx.putImageData(image, 0, 0)
}

function speckles(ctx: CanvasRenderingContext2D, w: number, h: number, count: number) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(80,40,20,0.06)'
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2)
  }
}

export function makeClothTexture(pattern: ClothPattern, color: string) {
  const { el, ctx } = canvas(1024)
  ctx.fillStyle = '#fffaf3'
  ctx.fillRect(0, 0, 1024, 1024)
  ctx.fillStyle = color
  ctx.strokeStyle = color

  if (pattern === 'stripes') {
    for (let x = 0; x < 1024; x += 128) ctx.fillRect(x, 0, 64, 1024)
  } else if (pattern === 'gingham') {
    const cell = 92
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 12; col++) {
        const cx = col % 2
        const cy = row % 2
        if (cx === 1 && cy === 1) continue
        ctx.globalAlpha = cx === 0 && cy === 0 ? 0.92 : 0.38
        ctx.fillRect(col * cell, row * cell, cell + 1, cell + 1)
      }
    }
    ctx.globalAlpha = 1
  } else if (pattern === 'dots') {
    const gap = 104
    for (let row = 0; row < 11; row++) {
      for (let col = 0; col < 11; col++) {
        const ox = row % 2 === 0 ? 0 : gap / 2
        ctx.beginPath()
        ctx.arc(col * gap + ox, row * gap + 40, 24, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  } else if (pattern === 'waves') {
    ctx.lineWidth = 30
    ctx.lineCap = 'round'
    for (let y = 20; y < 1024; y += 78) {
      ctx.beginPath()
      for (let x = 0; x <= 1024; x += 10) {
        const yy = y + Math.sin(x * 0.028 + y) * 14
        if (x === 0) ctx.moveTo(x, yy)
        else ctx.lineTo(x, yy)
      }
      ctx.stroke()
    }
  } else {
    const cell = 108
    for (let row = 0; row < 10; row++) {
      for (let col = 0; col < 10; col++) {
        if ((row + col) % 2 === 0) ctx.fillRect(col * cell, row * cell, cell, cell)
      }
    }
  }

  ctx.globalAlpha = 1
  weaveShade(ctx, 1024)
  speckles(ctx, 1024, 1024, 9000)
  return finish(el)
}

export function makeClothBump() {
  const size = 1024
  const { el, ctx } = canvas(size)
  const image = ctx.createImageData(size, size)
  const thread = 4
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cellX = Math.floor(x / thread)
      const cellY = Math.floor(y / thread)
      const over = (cellX + cellY) % 2 === 0
      const along = over ? (x % thread) / thread : (y % thread) / thread
      const ridge = Math.sin(along * Math.PI)
      const fiber = Math.sin(x * 1.15) * Math.sin(y * 0.87) * 0.07
      const height = Math.max(0, Math.min(1, ridge * 0.82 + 0.08 + fiber))
      const gray = (height * 255) | 0
      const index = (y * size + x) * 4
      image.data[index] = gray
      image.data[index + 1] = gray
      image.data[index + 2] = gray
      image.data[index + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return finish(el, false, false)
}

function paintPattern(ctx: CanvasRenderingContext2D, pattern: VasePattern, glaze: string, w: number, h: number) {
  ctx.save()
  ctx.fillStyle = glaze
  ctx.strokeStyle = glaze
  ctx.globalAlpha = 0.94
  if (pattern === 'solid') {
    const fade = ctx.createLinearGradient(0, 0, 0, h * 0.42)
    fade.addColorStop(0, glaze)
    fade.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, w, h * 0.42)
  } else if (pattern === 'stripes') {
    for (let x = 0; x < w; x += 44) ctx.fillRect(x, 0, 18, h)
  } else if (pattern === 'dots') {
    for (let y = 28; y < h; y += 52) {
      for (let x = 26; x < w; x += 52) {
        ctx.beginPath()
        ctx.arc(x, y, 10, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  } else if (pattern === 'grid') {
    ctx.lineWidth = 7
    ctx.beginPath()
    for (let x = 16; x < w; x += 48) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
    }
    for (let y = 16; y < h; y += 48) {
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
    }
    ctx.stroke()
  } else if (pattern === 'sprinkles') {
    for (let i = 0; i < 64; i++) {
      ctx.save()
      ctx.translate(Math.random() * w, Math.random() * h)
      ctx.rotate(Math.random() * Math.PI)
      ctx.fillRect(0, 0, 22, 6)
      ctx.restore()
    }
  } else if (pattern === 'waves') {
    ctx.lineWidth = 10
    for (let y = 16; y < h; y += 36) {
      ctx.beginPath()
      for (let x = 0; x <= w; x += 8) {
        const yy = y + Math.sin(x * 0.05 + y) * 6
        if (x === 0) ctx.moveTo(x, yy)
        else ctx.lineTo(x, yy)
      }
      ctx.stroke()
    }
  } else if (pattern === 'checker') {
    const cell = 36
    for (let row = 0; row < h / cell + 1; row++) {
      for (let col = 0; col < w / cell + 1; col++) {
        if ((row + col) % 2 === 0) ctx.fillRect(col * cell, row * cell, cell, cell)
      }
    }
  } else {
    const blush = ctx.createRadialGradient(w * 0.5, h * 0.34, 10, w * 0.5, h * 0.4, w * 0.46)
    blush.addColorStop(0, glaze)
    blush.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = blush
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = glaze
    for (let i = 0; i < 36; i++) {
      ctx.globalAlpha = 0.8
      ctx.beginPath()
      ctx.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 7, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

export function drawVaseBase(ctx: CanvasRenderingContext2D, vase: Vase) {
  const { width: w, height: h } = ctx.canvas
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = vase.body
  ctx.fillRect(0, 0, w, h)
  speckles(ctx, w, h, 2800)
  paintPattern(ctx, vase.pattern, vase.glaze, w, h)
}

export function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke) {
  const { width: w, height: h } = ctx.canvas
  const pts = stroke.pts
  if (pts.length === 0) return
  const xy = (p: { u: number; v: number }) => [p.u * w, (1 - p.v) * h] as const
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (pts.length === 1) {
    const [x, y] = xy(pts[0])
    ctx.fillStyle = 'rgba(40, 18, 28, 0.2)'
    ctx.beginPath()
    ctx.arc(x, y, 12, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = stroke.color
    ctx.beginPath()
    ctx.arc(x, y, 8, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    return
  }
  ctx.beginPath()
  pts.forEach((p, i) => {
    const [x, y] = xy(p)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.strokeStyle = 'rgba(40, 18, 28, 0.22)'
  ctx.lineWidth = 22
  ctx.stroke()
  ctx.strokeStyle = stroke.color
  ctx.lineWidth = 14
  ctx.stroke()
  ctx.restore()
}

const DOODLE_COLORS = ['#ff3d8a', '#7cff6b', '#ffe14a', '#4d9fff', '#ff7a1a', '#c084ff', '#ff5a3c', '#21d6c5']

type Art = {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  texture: CanvasTextureType
  committed: Stroke[]
  redraw: () => void
}

const cache = new Map<string, Art>()

const live: { id: string; color: string; pts: { u: number; v: number }[] } = {
  id: '',
  color: '',
  pts: [],
}

function makeArt(vase: Vase, strokes: Stroke[]): Art {
  const { el, ctx } = canvas(512)
  const texture = finish(el)
  const art: Art = {
    canvas: el,
    ctx,
    texture,
    committed: strokes.map((stroke) => ({ color: stroke.color, pts: stroke.pts.slice() })),
    redraw: () => {},
  }
  art.redraw = () => {
    drawVaseBase(ctx, vase)
    for (const stroke of art.committed) drawStroke(ctx, stroke)
    if (live.id === vase.id && live.pts.length > 0) drawStroke(ctx, { color: live.color, pts: live.pts })
    texture.needsUpdate = true
  }
  art.redraw()
  return art
}

export function ensureVaseTexture(vase: Vase, strokes: Stroke[]) {
  const found = cache.get(vase.id)
  if (found) return found.texture
  const art = makeArt(vase, strokes)
  cache.set(vase.id, art)
  return art.texture
}

export function beginStroke(id: string) {
  live.id = id
  live.color = DOODLE_COLORS[Math.floor(Math.random() * DOODLE_COLORS.length)]
  live.pts = []
}

export function extendStroke(id: string, u: number, v: number) {
  if (live.id !== id) return 0
  const next = { u, v }
  const prev = live.pts[live.pts.length - 1]
  if (prev && (prev.u - u) ** 2 + (prev.v - v) ** 2 < 0.000006) return live.pts.length
  live.pts.push(next)
  cache.get(id)?.redraw()
  return live.pts.length
}

export function finishStroke(id: string): Stroke | null {
  if (live.id !== id) return null
  let length = 0
  for (let i = 1; i < live.pts.length; i++) {
    length += Math.hypot(live.pts[i].u - live.pts[i - 1].u, live.pts[i].v - live.pts[i - 1].v)
  }
  const stroke = length > 0.03 && live.pts.length > 2 ? { color: live.color, pts: live.pts.slice() } : null
  live.id = ''
  live.pts = []
  if (stroke) cache.get(id)?.committed.push(stroke)
  else cache.get(id)?.redraw()
  return stroke
}

export function repaintVase(vase: Vase, strokes: Stroke[]) {
  const art = cache.get(vase.id)
  if (!art) return
  art.committed = strokes.map((stroke) => ({ color: stroke.color, pts: stroke.pts.slice() }))
  art.redraw()
}

export function disposeVaseArt() {
  for (const art of cache.values()) art.texture.dispose()
  cache.clear()
}
