import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { sketchToStem, type FlatPoint } from '@/lib/sketch'
import { useStore } from '@/store'

function paintBoard(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.fillStyle = '#fffdfb'
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = '#eadcc4'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.ellipse(width / 2, height - 22, 26, 9, 0, Math.PI, 0)
  ctx.stroke()
  ctx.fillStyle = '#c4a36a'
  ctx.font = '15px "Patrick Hand", cursive'
  ctx.textAlign = 'center'
  ctx.fillText('grows from here', width / 2, height - 8)
}

function paintInk(ctx: CanvasRenderingContext2D, ink: FlatPoint[]) {
  if (ink.length < 2) return
  ctx.strokeStyle = '#c4536a'
  ctx.lineWidth = 3.2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(ink[0].x, ink[0].y)
  for (let i = 1; i < ink.length; i++) ctx.lineTo(ink[i].x, ink[i].y)
  ctx.stroke()
}

export function SketchPad({ vaseId }: { vaseId: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ink = useRef<FlatPoint[]>([])
  const drawing = useRef(false)
  const fade = useRef(0)

  useEffect(() => {
    ink.current = []
    fade.current = 0
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let frame = 0
    const draw = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const width = Math.max(1, Math.round(rect.width * dpr))
      const height = Math.max(1, Math.round(rect.height * dpr))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, rect.width, rect.height)
      ctx.globalAlpha = 1
      paintBoard(ctx, rect.width, rect.height)
      ctx.globalAlpha = fade.current > 0 && !drawing.current ? Math.max(0, 1 - fade.current) : 1
      paintInk(ctx, ink.current)
      ctx.globalAlpha = 1
      if (fade.current > 0 && !drawing.current) {
        fade.current = Math.min(1, fade.current + 0.04)
        if (fade.current >= 1) ink.current = []
      }
      frame = window.requestAnimationFrame(draw)
    }
    frame = window.requestAnimationFrame(draw)
    return () => window.cancelAnimationFrame(frame)
  }, [vaseId])

  const point = (event: ReactPointerEvent<HTMLCanvasElement>): FlatPoint => {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between px-1">
        <p className="text-lg leading-none text-[#7a3044]">Sketchpad</p>
        <p className="text-base leading-none text-[#c48996]">a loose line</p>
      </div>
      <canvas
        ref={canvasRef}
        aria-label="Sketch a plant"
        className="h-[8.4rem] w-full touch-none rounded-[0.4rem] bg-[#fffdfb] shadow-[inset_0_0_0_1px_#e6d3b4] md:h-[10.8rem]"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          drawing.current = true
          fade.current = 0
          ink.current = [point(event)]
        }}
        onPointerMove={(event) => {
          if (!drawing.current) return
          const next = point(event)
          const prev = ink.current[ink.current.length - 1]
          if (prev && Math.hypot(next.x - prev.x, next.y - prev.y) < 1.5) return
          ink.current = [...ink.current, next]
        }}
        onPointerUp={(event) => {
          if (!drawing.current) return
          drawing.current = false
          const rect = event.currentTarget.getBoundingClientRect()
          const yaw = useStore.getState().vases.find((vase) => vase.id === vaseId)?.yaw ?? 0
          const stem = sketchToStem(ink.current, rect.width, rect.height, yaw)
          if (stem) useStore.getState().drawOn(vaseId, stem.pts, stem.normal)
          fade.current = 0.02
        }}
        onPointerCancel={() => {
          drawing.current = false
          ink.current = []
        }}
      />
    </div>
  )
}
