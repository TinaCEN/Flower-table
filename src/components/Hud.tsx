import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import {
  CENTER_COLORS,
  CLOTH_COLORS,
  CLOTH_PATTERNS,
  FLOWER_COLORS,
  STEM_COLORS,
  SUCCULENT_COLORS,
  shiftHue,
  type ClothPattern,
} from '@/lib/colors'
import { countLabel, countRange, KIND_META, KIND_ORDER } from '@/lib/plants'
import { vaseTitle } from '@/lib/vases'
import { warmAudio } from '@/scene/physics'
import { SketchPad } from '@/components/SketchPad'
import { useStore } from '@/store'
import type { Plant } from '@/types'

function Doodles() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <path d="M28 18c8-10 18-8 18 2s-12 10-18 4 2-12 0-6z" fill="none" stroke="#d9899a" strokeWidth="1.2" />
      <path d="M286 22c6 8 16 8 18-1" fill="none" stroke="#c4a36a" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M300 96c-7 2-10 8-6 12 6-1 10-6 6-12z" fill="#e7b7c4" opacity="0.85" />
      <circle cx="292" cy="28" r="1.4" fill="#7a3044" />
    </svg>
  )
}

function patternPreview(pattern: ClothPattern, color: string): CSSProperties {
  const paper = '#fffaf3'
  if (pattern === 'stripes') {
    return { background: `repeating-linear-gradient(90deg, ${color} 0 8px, ${paper} 8px 16px)` }
  }
  if (pattern === 'dots') {
    return {
      backgroundColor: paper,
      backgroundImage: `radial-gradient(${color} 3.5px, transparent 4px)`,
      backgroundSize: '16px 16px',
    }
  }
  if (pattern === 'gingham') {
    return {
      backgroundColor: paper,
      backgroundImage: `repeating-linear-gradient(0deg, ${color} 0 7px, transparent 7px 14px), repeating-linear-gradient(90deg, ${color} 0 7px, transparent 7px 14px)`,
      backgroundBlendMode: 'multiply',
    }
  }
  if (pattern === 'waves') {
    return {
      backgroundColor: paper,
      backgroundImage: `repeating-linear-gradient(180deg, ${color} 0 3px, transparent 3px 12px)`,
    }
  }
  return {
    backgroundColor: paper,
    backgroundImage: `linear-gradient(45deg, ${color} 25%, transparent 25%), linear-gradient(-45deg, ${color} 25%, transparent 25%), linear-gradient(45deg, transparent 75%, ${color} 75%), linear-gradient(-45deg, transparent 75%, ${color} 75%)`,
    backgroundSize: '16px 16px',
    backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
  }
}

function Swatches({ colors, value, onPick }: { colors: readonly string[]; value: string; onPick: (color: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {colors.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={color}
          onClick={() => onPick(color)}
          className="size-6 rounded-full shadow-sm ring-2 ring-white"
          style={{
            background: color,
            outline: value.toLowerCase() === color.toLowerCase() ? '2px solid #1f1a17' : '2px solid transparent',
            outlineOffset: 1,
          }}
        />
      ))}
    </div>
  )
}

function Field({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className="flex items-center justify-between text-[0.8rem] text-[#9a6572]">
        {label}
        <span className="text-[#6d2e40]">{value}</span>
      </span>
      {children}
    </label>
  )
}

function NoteCard({ children }: { children: ReactNode }) {
  const [rolled, setRolled] = useState(false)
  const [openHeight, setOpenHeight] = useState(0)
  const sheetInner = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const node = sheetInner.current
    if (!node) return
    const measure = () => setOpenHeight(node.scrollHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [children])

  return (
    <div className="paper-card pointer-events-auto relative w-full overflow-visible rounded-[0.55rem] px-5 py-4 sm:w-auto sm:max-w-md">
      <Doodles />
      <div className="relative z-10 flex items-start justify-between gap-3">
        <h1 className="min-w-0 font-heading text-[2.65rem] leading-none whitespace-nowrap text-[#7a3044]">Meadow Table</h1>
        <button
          type="button"
          aria-expanded={!rolled}
          aria-controls="meadow-note"
          aria-label={rolled ? 'Unroll the note' : 'Roll up the note'}
          onClick={() => setRolled((open) => !open)}
          className="mt-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-[0.35rem] border border-[#c4a36a] bg-[#fffaf2] px-2 pt-1 pb-1.5 text-base leading-none text-[#7a3044] shadow-[0_1px_0_#e7d7c4] sm:mt-1 sm:px-2.5"
        >
          <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
            <path d="M2.5 5.5h11v4.2c-1.6.9-2.4.2-3.7.2-1.4 0-2 .9-3.3.9S4.8 9.9 3.4 9.9c-.8 0-1.3.2-1.9.4V5.5z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
            <path d="M4 5.5V3.8M8 5.5V3.2M12 5.5V3.8" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
          <span className="hidden sm:inline">{rolled ? 'Unroll' : 'Roll up'}</span>
        </button>
      </div>
      <div className={rolled ? 'paper-roll is-rolled' : 'paper-roll'}>
        <div className="paper-roll-sheet" id="meadow-note" style={{ height: rolled ? 0 : openHeight }}>
          <div className="paper-roll-sheet-inner" ref={sheetInner}>
            <p className="mt-2 line-clamp-3 text-lg leading-snug text-[#8a5360] sm:line-clamp-none">{children}</p>
          </div>
        </div>
        <div className="paper-roll-tube" aria-hidden>
          <div className="paper-roll-cylinder">
            <svg className="paper-roll-spiral" viewBox="0 0 18 18">
              <circle cx="9" cy="9" r="7.2" fill="#f8f1e4" stroke="#c4a36a" strokeWidth="1.15" />
              <circle cx="9" cy="9" r="4.5" fill="none" stroke="#a67c45" strokeWidth="1.15" />
              <circle cx="9" cy="9" r="1.7" fill="#fbf6ec" stroke="#8d6840" strokeWidth="0.9" />
            </svg>
            <span className="paper-roll-tongue" />
          </div>
        </div>
      </div>
    </div>
  )
}

function inkOn(hex: string) {
  const raw = hex.replace('#', '')
  const red = Number.parseInt(raw.slice(0, 2), 16)
  const green = Number.parseInt(raw.slice(2, 4), 16)
  const blue = Number.parseInt(raw.slice(4, 6), 16)
  return (red * 299 + green * 587 + blue * 114) / 1000 > 170 ? '#3a2a22' : '#fff'
}

function numberOf(value: number | readonly number[]) {
  return typeof value === 'number' ? value : value[0]
}

function PlantEditor({ plant }: { plant: Plant }) {
  const updatePlant = useStore((state) => state.updatePlant)
  const removePlant = useStore((state) => state.removePlant)
  const reroll = useStore((state) => state.reroll)
  const [min, max] = countRange(plant.kind)
  const patch = (next: Partial<Plant>) => updatePlant(plant.id, next)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {KIND_ORDER.map((kind) => (
          <button
            key={kind}
            type="button"
            onClick={() => patch({ kind })}
            className="rounded-[0.35rem] px-3 py-1 text-left text-[0.9rem] leading-none transition"
            style={{
              background: plant.kind === kind ? plant.petal : '#fffaf2',
              color: plant.kind === kind ? inkOn(plant.petal) : '#7a3044',
              boxShadow: 'inset 0 0 0 1px rgba(122,48,68,0.18)',
            }}
          >
            {KIND_META[kind].name}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        {(['soil', 'water'] as const).map((medium) => (
          <button
            key={medium}
            type="button"
            onClick={() => patch({ medium })}
            className="flex-1 rounded-[0.35rem] px-3 pt-1.5 pb-2 text-base leading-none"
            style={{
              background: plant.medium === medium ? '#7a3044' : '#fffaf2',
              color: plant.medium === medium ? '#fbf6ec' : '#7a3044',
              boxShadow: 'inset 0 0 0 1px rgba(122,48,68,0.2)',
            }}
          >
            {medium === 'soil' ? 'Soil' : 'Water'}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <p className="text-[0.8rem] text-[#9a6572]">Petals</p>
        <Swatches
          colors={FLOWER_COLORS}
          value={plant.petal}
          onPick={(color) => patch(plant.petal === plant.petalAlt ? { petal: color, petalAlt: color } : { petal: color })}
        />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-[0.8rem] text-[#9a6572]">Second petal</p>
          <button
            type="button"
            className="text-[0.9rem] leading-none text-[#7a3044] underline decoration-[#e7b7c4] underline-offset-4"
            onClick={() => patch({ petalAlt: plant.petal === plant.petalAlt ? shiftHue(plant.petal, 32) : plant.petal })}
          >
            {plant.petal === plant.petalAlt ? 'Split the color' : 'One color'}
          </button>
        </div>
        <Swatches colors={FLOWER_COLORS} value={plant.petalAlt} onPick={(color) => patch({ petalAlt: color })} />
      </div>
      <div className="space-y-2">
        <p className="text-[0.8rem] text-[#9a6572]">Center</p>
        <Swatches colors={CENTER_COLORS} value={plant.center} onPick={(color) => patch({ center: color })} />
      </div>
      <div className="space-y-2">
        <p className="text-[0.8rem] text-[#9a6572]">Stem and leaves</p>
        <Swatches colors={[...STEM_COLORS, ...SUCCULENT_COLORS]} value={plant.stem} onPick={(color) => patch({ stem: color })} />
      </div>

      <Field label={countLabel(plant.kind)} value={`${plant.count}`}>
        <Slider min={min} max={max} step={1} value={[plant.count]} onValueChange={(value) => patch({ count: numberOf(value) })} />
      </Field>
      <Field label="Height" value={plant.height.toFixed(2)}>
        <Slider min={0.35} max={1.75} step={0.01} value={[plant.height]} onValueChange={(value) => patch({ height: numberOf(value) })} />
      </Field>
      <Field label="Spread" value={plant.spread.toFixed(2)}>
        <Slider min={0.45} max={1.75} step={0.01} value={[plant.spread]} onValueChange={(value) => patch({ spread: numberOf(value) })} />
      </Field>

      <div className="flex gap-2 pt-1">
          <Button
          variant="outline"
          className="paper-button flex-1"
          onClick={() => reroll(plant.vaseId)}
        >
          Another bunch
        </Button>
        <Button
          variant="outline"
          className="paper-button"
          onClick={() => removePlant(plant.id)}
        >
          Pull it out
        </Button>
      </div>
    </div>
  )
}

function JarCount({ value, onChange }: { value: number; onChange: (count: number) => void }) {
  const track = useRef<HTMLDivElement>(null)
  const pick = (clientX: number) => {
    const rect = track.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return
    const pad = 16
    const span = Math.max(1, rect.width - pad * 2)
    const t = Math.min(1, Math.max(0, (clientX - rect.left - pad) / span))
    onChange(1 + Math.round(t * 7))
  }
  return (
    <div
      ref={track}
      role="slider"
      aria-label="Number of jars"
      aria-valuemin={1}
      aria-valuemax={8}
      aria-valuenow={value}
      tabIndex={0}
      className="relative h-11 w-44 cursor-ew-resize touch-none"
      onPointerDown={(event) => {
        warmAudio()
        event.currentTarget.setPointerCapture(event.pointerId)
        pick(event.clientX)
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) pick(event.clientX)
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowUp') onChange(Math.min(8, value + 1))
        if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') onChange(Math.max(1, value - 1))
      }}
    >
      <div className="absolute top-1/2 right-4 left-4 h-px -translate-y-1/2 bg-[#7a3044]" />
      <div
        className="absolute top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-[#c4a36a] bg-[#fbf6ec] text-xl leading-none text-[#7a3044] shadow-[0_1px_0_#e7d7c4]"
        style={{ left: `calc(1rem + ${(value - 1) / 7} * (100% - 2rem))` }}
      >
        {value}
      </div>
    </div>
  )
}

export function Hud() {
  const clothPattern = useStore((state) => state.clothPattern)
  const clothColor = useStore((state) => state.clothColor)
  const clothOpen = useStore((state) => state.clothOpen)
  const setCloth = useStore((state) => state.setCloth)
  const vaseCount = useStore((state) => state.vaseCount)
  const setVaseCount = useStore((state) => state.setVaseCount)
  const refreshJars = useStore((state) => state.refreshJars)
  const bloomAll = useStore((state) => state.bloomAll)
  const clearPlants = useStore((state) => state.clearPlants)
  const clearSelection = useStore((state) => state.clearSelection)
  const selectedVaseId = useStore((state) => state.selectedVaseId)
  const selectedPlantId = useStore((state) => state.selectedPlantId)
  const vase = useStore((state) => state.vases.find((item) => item.id === selectedVaseId) ?? null)
  const plant = useStore((state) => state.plants.find((item) => item.id === selectedPlantId) ?? null)
  const doodles = useStore((state) => (selectedVaseId ? (state.strokes[selectedVaseId]?.length ?? 0) : 0))
  const eraseVase = useStore((state) => state.eraseVase)
  const plants = useStore((state) => state.plants.length)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') clearSelection()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [clearSelection])

  return (
    <div className="pointer-events-none absolute inset-0 z-10 font-sans text-[#6d2e40] select-none">
      <header className="flex flex-col gap-2 p-3 sm:flex-row sm:items-start sm:justify-between sm:gap-3 sm:p-5">
        <NoteCard>
          {vase && !plant
            ? 'Draw a petal on the pad. The stems grow as usual, and the flowers take that shape. Hold the jar to drag it.'
            : plant
              ? 'Draw again to change the petals. The stems stay put. Hold the jar, or the flowers, to slide it.'
              : 'Tap a jar, then draw a petal on the pad. The stems are their own. Hold a jar to slide it. Tug a hem, or sweep the flowers and they lean.'}
        </NoteCard>
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <JarCount
            value={vaseCount}
            onChange={(count) => {
              if (count !== vaseCount) setVaseCount(count)
            }}
          />
          <Button
            variant="outline"
            className="paper-button"
            onClick={() => {
              warmAudio()
              refreshJars()
            }}
          >
            Refresh the jars
          </Button>
          <Button
            variant="outline"
            className="paper-button"
            disabled={plants === 0}
            onClick={() => clearPlants()}
          >
            Clear the flowers
          </Button>
          <Button
            className="ink-button"
            onClick={() => bloomAll()}
          >
            Let the table bloom
          </Button>
        </div>
      </header>

      {clothOpen && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-3">
          <div className="cloth-in paper-card pointer-events-auto w-full max-w-4xl rounded-[0.55rem] p-4">
            <div className="mb-2 px-1">
              <p className="text-2xl leading-none text-[#7a3044]">Tablecloth</p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              {CLOTH_PATTERNS.map((pattern) => (
                <button
                  key={pattern.id}
                  type="button"
                  onClick={() => setCloth(pattern.id)}
                  className="shrink-0"
                >
                  <span
                    className="block h-12 w-16 rounded-[0.35rem] shadow-sm"
                    style={{
                      ...patternPreview(pattern.id, clothColor),
                      outline: clothPattern === pattern.id ? '2px solid #7a3044' : '2px solid transparent',
                      outlineOffset: 2,
                    }}
                  />
                  <span className="mt-1 block text-center text-lg leading-none text-[#8a5360]">{pattern.name}</span>
                </button>
              ))}
              <span className="mx-1 hidden h-12 w-px shrink-0 bg-[#e4d0a4] sm:block" />
              {CLOTH_COLORS.map((swatch) => (
                <button key={swatch.id} type="button" onClick={() => setCloth(clothPattern, swatch.color)} className="shrink-0">
                  <span
                    className="block size-12 rounded-full shadow-sm"
                    style={{
                      background: swatch.color,
                      outline: clothColor === swatch.color ? '2px solid #7a3044' : '2px solid #fffaf2',
                      outlineOffset: 2,
                    }}
                  />
                  <span className="mt-1 block text-center text-lg leading-none text-[#8a5360]">{swatch.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {vase && (
        <aside className="jar-panel rise-in paper-card pointer-events-auto absolute inset-x-0 bottom-0 z-20 flex max-h-[40.8vh] flex-col overflow-hidden rounded-t-[0.55rem] md:inset-x-auto md:top-24 md:right-4 md:bottom-auto md:h-[calc(60vh-4.2rem)] md:w-[14.4rem] md:max-h-none md:rounded-[0.55rem]">
          <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-2">
            <div>
              <p className="text-[0.9rem] leading-none text-[#c48996]">{plant ? KIND_META[plant.kind].hint : 'an empty jar'}</p>
              <h2 className="text-2xl leading-none text-[#7a3044]">{plant ? KIND_META[plant.kind].name : vaseTitle(vase)}</h2>
            </div>
            <button
              type="button"
              aria-label="Close"
              onClick={clearSelection}
              className="rounded-[0.35rem] bg-[#fffaf2] px-3 pt-1 pb-1.5 text-[0.9rem] leading-none text-[#7a3044] shadow-sm"
            >
              Close
            </button>
          </div>
          <div className="px-5 pb-3">
            <SketchPad vaseId={vase.id} />
          </div>
          <div className="panel-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-5">
            {plant ? (
              <PlantEditor plant={plant} />
            ) : (
              <div className="rounded-[0.4rem] bg-[#fffdfb] px-3 py-3 text-[0.9rem] leading-snug text-[#8a5360] shadow-[inset_0_0_0_1px_#eadcc4]">
                This {vaseTitle(vase).toLowerCase()} is selected. Draw a petal. The stems grow on their own, and every flower uses that shape.
              </div>
            )}
            <Button
              variant="outline"
              className="paper-button w-full"
              disabled={doodles === 0}
              onClick={() => eraseVase(vase.id)}
            >
              Wipe the doodles{doodles > 0 ? ` (${doodles})` : ''}
            </Button>
          </div>
        </aside>
      )}
    </div>
  )
}
