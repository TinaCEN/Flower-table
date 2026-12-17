import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { toast } from 'sonner'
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
import { useStore } from '@/store'
import type { Plant } from '@/types'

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
      <span className="flex items-center justify-between text-xs text-stone-500">
        {label}
        <span className="tabular-nums text-stone-700">{value}</span>
      </span>
      {children}
    </label>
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
      <div className="grid grid-cols-3 gap-1.5">
        {KIND_ORDER.map((kind) => (
          <button
            key={kind}
            type="button"
            onClick={() => patch({ kind })}
            className="rounded-xl px-2 py-1.5 text-left text-xs transition"
            style={{
              background: plant.kind === kind ? plant.petal : '#fff',
              color: plant.kind === kind ? inkOn(plant.petal) : '#44403c',
              boxShadow: 'inset 0 0 0 1px rgba(80,50,30,0.08)',
            }}
          >
            <span className="block font-medium">{KIND_META[kind].name}</span>
            <span className="block opacity-70">{KIND_META[kind].hint}</span>
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        {(['soil', 'water'] as const).map((medium) => (
          <button
            key={medium}
            type="button"
            onClick={() => patch({ medium })}
            className="flex-1 rounded-full px-3 py-1.5 text-sm"
            style={{
              background: plant.medium === medium ? '#1f1a17' : '#fff',
              color: plant.medium === medium ? '#fffaf3' : '#44403c',
            }}
          >
            {medium === 'soil' ? '土培' : '水培'}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <p className="text-xs text-stone-500">花朵</p>
        <Swatches
          colors={FLOWER_COLORS}
          value={plant.petal}
          onPick={(color) => patch(plant.petal === plant.petalAlt ? { petal: color, petalAlt: color } : { petal: color })}
        />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs text-stone-500">另一瓣</p>
          <button
            type="button"
            className="text-xs text-stone-600 underline-offset-2 hover:underline"
            onClick={() => patch({ petalAlt: plant.petal === plant.petalAlt ? shiftHue(plant.petal, 32) : plant.petal })}
          >
            {plant.petal === plant.petalAlt ? '拆成双色' : '收成单色'}
          </button>
        </div>
        <Swatches colors={FLOWER_COLORS} value={plant.petalAlt} onPick={(color) => patch({ petalAlt: color })} />
      </div>
      <div className="space-y-2">
        <p className="text-xs text-stone-500">花心</p>
        <Swatches colors={CENTER_COLORS} value={plant.center} onPick={(color) => patch({ center: color })} />
      </div>
      <div className="space-y-2">
        <p className="text-xs text-stone-500">茎叶</p>
        <Swatches colors={[...STEM_COLORS, ...SUCCULENT_COLORS]} value={plant.stem} onPick={(color) => patch({ stem: color })} />
      </div>

      <Field label={countLabel(plant.kind)} value={`${plant.count}`}>
        <Slider min={min} max={max} step={1} value={[plant.count]} onValueChange={(value) => patch({ count: numberOf(value) })} />
      </Field>
      <Field label="高低" value={plant.height.toFixed(2)}>
        <Slider min={0.35} max={1.75} step={0.01} value={[plant.height]} onValueChange={(value) => patch({ height: numberOf(value) })} />
      </Field>
      <Field label="舒展" value={plant.spread.toFixed(2)}>
        <Slider min={0.45} max={1.75} step={0.01} value={[plant.spread]} onValueChange={(value) => patch({ spread: numberOf(value) })} />
      </Field>

      <div className="flex gap-2 pt-1">
        <Button
          variant="outline"
          className="flex-1 bg-white"
          onClick={() => {
            const next = reroll(plant.vaseId)
            toast(`换成了${KIND_META[next.kind].name}`)
          }}
        >
          换一束随机的
        </Button>
        <Button
          variant="outline"
          className="bg-white"
          onClick={() => {
            removePlant(plant.id)
            toast('这束花拔掉了')
          }}
        >
          拔掉
        </Button>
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
    <div className="pointer-events-none absolute inset-0 z-10 select-none">
      <header className="flex flex-col gap-2 p-3 sm:flex-row sm:items-start sm:justify-between sm:gap-3 sm:p-5">
        <div className="pointer-events-auto w-full rounded-3xl bg-[#fffaf4]/90 px-4 py-3 shadow-lg backdrop-blur-md sm:w-auto sm:max-w-md">
          <p className="text-xs tracking-[0.22em] text-stone-400">MEADOW TABLE</p>
          <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-stone-600 sm:line-clamp-none">
            {vase && !plant
              ? '按住，在瓶身上画一笔。松手就撒下一颗种子，长出来的花是随机的。'
              : plant
                ? '这束花可以在右边改颜色、朵数和高低。再在瓶上画画，只会留下涂鸦。'
                : '点桌布，可以换花纹和颜色。点一只罐子，瓶口会摇，碰到旁边的瓶口会叮一声。空瓶子上画一笔，就会长出花。'}
          </p>
        </div>
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 sm:justify-end">
          <div className="flex rounded-full bg-[#fffaf4]/90 p-1 shadow-lg backdrop-blur-md">
            {[6, 7, 8].map((count) => (
              <button
                key={count}
                type="button"
                aria-label={`${count} 个花瓶`}
                onClick={() => {
                  if (count === vaseCount) return
                  setVaseCount(count)
                  toast(`换成 ${count} 只新罐子了`)
                }}
                className="size-8 rounded-full text-sm"
                style={{
                  background: count === vaseCount ? '#1f1a17' : 'transparent',
                  color: count === vaseCount ? '#fffaf3' : '#44403c',
                }}
              >
                {count}
              </button>
            ))}
          </div>
          <Button
            className="shadow-lg"
            onClick={() => {
              bloomAll()
              toast('一整桌都开花了')
            }}
          >
            让桌子开花
          </Button>
          <Button
            variant="outline"
            className="bg-[#fffaf4]/90 shadow-lg"
            disabled={plants === 0}
            onClick={() => {
              clearPlants()
              toast('花清掉了，罐子上的涂鸦还在')
            }}
          >
            清空花朵
          </Button>
        </div>
      </header>

      {clothOpen && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-3">
          <div className="cloth-in pointer-events-auto w-full max-w-4xl rounded-3xl bg-[#fffaf4]/92 p-3 shadow-lg backdrop-blur-md">
            <div className="mb-2 px-1">
              <p className="text-sm font-medium text-stone-800">桌布</p>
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
                    className="block h-12 w-16 rounded-2xl shadow-sm"
                    style={{
                      ...patternPreview(pattern.id, clothColor),
                      outline: clothPattern === pattern.id ? '2px solid #1f1a17' : '2px solid transparent',
                      outlineOffset: 2,
                    }}
                  />
                  <span className="mt-1 block text-center text-xs text-stone-600">{pattern.name}</span>
                </button>
              ))}
              <span className="mx-1 hidden h-12 w-px shrink-0 bg-stone-200 sm:block" />
              {CLOTH_COLORS.map((swatch) => (
                <button key={swatch.id} type="button" onClick={() => setCloth(clothPattern, swatch.color)} className="shrink-0">
                  <span
                    className="block size-12 rounded-full shadow-sm"
                    style={{
                      background: swatch.color,
                      outline: clothColor === swatch.color ? '2px solid #1f1a17' : '2px solid white',
                      outlineOffset: 2,
                    }}
                  />
                  <span className="mt-1 block text-center text-xs text-stone-600">{swatch.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {vase && (
        <aside className="rise-in pointer-events-auto absolute inset-x-0 bottom-0 z-20 flex max-h-[62vh] flex-col rounded-t-3xl bg-[#fffaf4]/96 shadow-2xl backdrop-blur-md md:inset-x-auto md:top-24 md:right-4 md:bottom-4 md:w-[22.5rem] md:max-h-none md:rounded-3xl">
          <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-2">
            <div>
              <p className="text-xs tracking-widest text-stone-400">{plant ? KIND_META[plant.kind].hint : '空着的罐子'}</p>
              <h2 className="text-lg font-semibold text-stone-900">{plant ? KIND_META[plant.kind].name : vaseTitle(vase)}</h2>
            </div>
            <button
              type="button"
              aria-label="关闭"
              onClick={clearSelection}
              className="rounded-full bg-white px-3 py-1 text-sm text-stone-600 shadow-sm"
            >
              关闭
            </button>
          </div>
          <div className="panel-scroll flex-1 space-y-4 overflow-y-auto px-4 pb-4">
            {plant ? (
              <PlantEditor plant={plant} />
            ) : (
              <div className="rounded-2xl bg-white px-3 py-3 text-sm leading-relaxed text-stone-600">
                选中了这只{vaseTitle(vase)}。在瓶身上随便画一条线，种子就会自己决定：可能是一束彩色的花，也可能是野草、多肉，或者泡在水里的叶子。
              </div>
            )}
            <Button
              variant="outline"
              className="w-full bg-white"
              disabled={doodles === 0}
              onClick={() => {
                eraseVase(vase.id)
                toast('涂鸦擦掉了')
              }}
            >
              擦掉瓶上的涂鸦{doodles > 0 ? `（${doodles}）` : ''}
            </Button>
          </div>
        </aside>
      )}
    </div>
  )
}
