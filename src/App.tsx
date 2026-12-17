import { Toaster } from '@/components/ui/sonner'
import { Hud } from '@/components/Hud'
import { backgroundFor } from '@/lib/colors'
import { skyFor } from '@/lib/weather'
import { Scene } from '@/scene/Scene'
import { useStore } from '@/store'

export default function App() {
  const clothColor = useStore((state) => state.clothColor)
  const weather = useStore((state) => state.weather)
  const background = skyFor(weather, backgroundFor(clothColor))

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ background: `radial-gradient(980px 720px at 50% 24%, ${background.from}, ${background.to})` }}
    >
      <div className="page-grain pointer-events-none absolute inset-0" />
      <Scene />
      <Hud />
      <Toaster position="top-center" />
    </div>
  )
}
