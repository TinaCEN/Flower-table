import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending,
  CanvasTexture,
  Object3D,
  type InstancedMesh,
  type Sprite,
} from 'three'
import type { WeatherId } from '@/lib/weather'
import { useStore } from '@/store'

const RAIN_COUNT = 280

function glowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (!ctx) return new CanvasTexture(canvas)
  const fade = ctx.createRadialGradient(32, 32, 2, 32, 32, 30)
  fade.addColorStop(0, 'rgba(244, 255, 186, 1)')
  fade.addColorStop(0.35, 'rgba(186, 230, 92, 0.85)')
  fade.addColorStop(1, 'rgba(186, 230, 92, 0)')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 64, 64)
  const map = new CanvasTexture(canvas)
  map.needsUpdate = true
  return map
}

const fireflyMap = glowTexture()

function Drizzle() {
  const ref = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const drops = useMemo(
    () =>
      Array.from({ length: RAIN_COUNT }, () => ({
        x: (Math.random() - 0.5) * 6.4,
        z: (Math.random() - 0.5) * 5.1,
        speed: 1.15 + Math.random() * 0.85,
        offset: Math.random() * 3.2,
        tilt: (Math.random() - 0.5) * 0.35,
      })),
    [],
  )

  useFrame(({ clock }) => {
    const mesh = ref.current
    if (!mesh) return
    const time = clock.elapsedTime
    for (let index = 0; index < drops.length; index++) {
      const drop = drops[index]
      const y = 2.85 - ((time * drop.speed + drop.offset) % 2.75)
      dummy.position.set(drop.x, y, drop.z)
      dummy.rotation.set(0.22, 0, drop.tilt)
      dummy.scale.set(1, 0.55 + (drop.speed - 1.15) * 0.35, 1)
      dummy.updateMatrix()
      mesh.setMatrixAt(index, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, RAIN_COUNT]} renderOrder={4} raycast={() => null}>
      <boxGeometry args={[0.01, 0.34, 0.01]} />
      <meshBasicMaterial color="#d5e6f4" transparent opacity={0.72} depthWrite={false} />
    </instancedMesh>
  )
}

function Fireflies() {
  const refs = useRef<Array<Sprite | null>>([])
  const bugs = useMemo(
    () =>
      Array.from({ length: 18 }, (_, index) => ({
        centerX: (Math.random() - 0.5) * 2.4,
        centerZ: (Math.random() - 0.5) * 1.7,
        radius: 0.55 + Math.random() * 1.5,
        height: 0.55 + Math.random() * 1.15,
        speed: 0.22 + Math.random() * 0.38,
        phase: index * 0.7 + Math.random(),
        drift: 0.6 + Math.random() * 0.8,
      })),
    [],
  )

  useFrame(({ clock }) => {
    const time = clock.elapsedTime
    bugs.forEach((bug, index) => {
      const node = refs.current[index]
      if (!node) return
      const travel = time * bug.speed + bug.phase
      const arrive = Math.min(1, time * 0.18 + (index % 5) * 0.04)
      const reach = bug.radius * (1.7 - arrive * 0.7)
      node.position.set(
        bug.centerX + Math.sin(travel) * reach,
        bug.height + Math.sin(travel * bug.drift) * 0.22,
        bug.centerZ + Math.cos(travel * 0.73) * reach * 0.75,
      )
      const blink = 0.25 + 0.75 * Math.max(0, Math.sin(travel * 2.8)) ** 2
      node.material.opacity = blink
      const scale = 0.11 + blink * 0.08
      node.scale.set(scale, scale, 1)
    })
  })

  return (
    <group>
      {bugs.map((bug, index) => (
        <sprite
          key={index}
          ref={(node) => {
            refs.current[index] = node
          }}
          position={[bug.centerX + 2.4, bug.height, bug.centerZ]}
          renderOrder={5}
          raycast={() => null}
        >
          <spriteMaterial map={fireflyMap} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
        </sprite>
      ))}
    </group>
  )
}

function Lights({ weather }: { weather: WeatherId }) {
  if (weather === 'drizzle') {
    return (
      <>
        <hemisphereLight args={['#e7eef4', '#b7c4bc', 0.85]} />
        <ambientLight intensity={0.42} color="#d5e0e8" />
        <directionalLight position={[3.2, 6.5, 2]} intensity={1.15} color="#f4f7fb" />
        <directionalLight position={[-3, 2.4, -1]} intensity={0.35} color="#c5d5e4" />
        <fog attach="fog" args={['#d5dee6', 12, 30]} />
      </>
    )
  }
  if (weather === 'sunset') {
    return (
      <>
        <hemisphereLight args={['#ffbf86', '#e07a92', 0.95]} />
        <ambientLight intensity={0.28} color="#ffb089" />
        <directionalLight position={[-6.5, 2.4, -3.5]} intensity={2.6} color="#ff8a3d" />
        <directionalLight position={[3, 4.5, 4]} intensity={0.55} color="#ffd0e0" />
        <fog attach="fog" args={['#e89aaa', 16, 34]} />
      </>
    )
  }
  if (weather === 'night') {
    return (
      <>
        <hemisphereLight args={['#6d7ea8', '#1a2030', 0.28]} />
        <ambientLight intensity={0.05} color="#9aafd4" />
        <directionalLight position={[-2.5, 7, 3]} intensity={0.42} color="#c9d7ff" />
        <fog attach="fog" args={['#121826', 9, 24]} />
      </>
    )
  }
  return (
    <>
      <hemisphereLight args={['#fff6ec', '#f0b7aa', 1.15]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[4.5, 7.5, 2.5]} intensity={2.2} color="#fff4e5" />
      <directionalLight position={[-4, 3.2, -2]} intensity={0.7} color="#ffc2d8" />
    </>
  )
}

export function Atmosphere() {
  const weather = useStore((state) => state.weather)
  return (
    <>
      <Lights weather={weather} />
      {weather === 'drizzle' && <Drizzle />}
      {weather === 'night' && <Fireflies />}
    </>
  )
}
