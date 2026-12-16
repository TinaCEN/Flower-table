import { Toaster } from '@/components/ui/sonner'
import { Hud } from '@/components/Hud'
import { backgroundFor } from '@/lib/colors'
import { Scene } from '@/scene/Scene'
import { useStore } from '@/store'

export default function App() {
  const clothColor = useStore((state) => state.clothColor)
  const background = backgroundFor(clothColor)

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ background: `radial-gradient(980px 720px at 50% 24%, ${background.from}, ${background.to})` }}
    >
      <Scene />
      <Hud />
      <Toaster position="top-center" />
    </div>
  )
}
