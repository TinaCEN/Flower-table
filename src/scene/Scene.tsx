import { useEffect, useMemo, useRef } from 'react'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { toast } from 'sonner'
import { DoubleSide, PlaneGeometry, type Group, type Mesh } from 'three'
import { describePlant, growthOf } from '@/lib/plants'
import { makeClothTexture } from '@/lib/textures'
import {
  beginStroke,
  ensureVaseTexture,
  extendStroke,
  finishStroke,
} from '@/lib/textures'
import { collarOf, metricsFor } from '@/lib/vases'
import { nudgeVase, poseOf, stepPhysics, syncBodies, warmAudio } from '@/scene/physics'
import { buildBouquet } from '@/scene/plantGeometry'
import { useStore } from '@/store'
import type { Plant, Vase } from '@/types'

function useHoldOrbit() {
  const controls = useThree((state) => state.controls) as { enabled?: boolean } | null
  return () => {
    if (controls) controls.enabled = false
    const release = () => {
      if (controls) controls.enabled = true
      window.removeEventListener('pointerup', release)
    }
    window.addEventListener('pointerup', release)
  }
}

function Simulation() {
  const vases = useStore((state) => state.vases)
  useEffect(() => {
    syncBodies(
      vases.map((vase) => {
        const collar = collarOf(vase)
        const wide = vase.squish > 1 ? 1.16 : 1
        return {
          id: vase.id,
          home: vase.home,
          mouthY: collar.mouthY,
          rim: collar.rimR * wide,
          bellyY: collar.bellyY,
          bellyR: collar.bellyR * wide,
        }
      }),
    )
  }, [vases])
  useFrame((_, delta) => {
    stepPhysics(Math.min(0.033, delta))
  })
  return null
}

function makeClothGeometry() {
  const width = 6.5
  const depth = 5.05
  const geometry = new PlaneGeometry(width, depth, 48, 36)
  geometry.rotateX(-Math.PI / 2)
  const position = geometry.attributes.position
  const halfW = width / 2
  const halfD = depth / 2
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const z = position.getZ(i)
    const edge = Math.max(Math.abs(x) / halfW, Math.abs(z) / halfD)
    let y = 0.035 + Math.sin(x * 1.6 + z) * 0.012 + Math.cos(z * 2.1) * 0.01
    if (edge > 0.67) {
      const t = (edge - 0.67) / 0.33
      y -= t * t * 0.58
    }
    position.setY(i, y)
  }
  geometry.computeVertexNormals()
  return geometry
}

function Cloth() {
  const pattern = useStore((state) => state.clothPattern)
  const color = useStore((state) => state.clothColor)
  const texture = useMemo(() => makeClothTexture(pattern, color), [pattern, color])
  const geometry = useMemo(() => makeClothGeometry(), [])
  useEffect(() => () => texture.dispose(), [texture])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh
      geometry={geometry}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        document.body.style.cursor = ''
      }}
      onPointerDown={(event) => {
        event.stopPropagation()
        const startX = event.nativeEvent.clientX
        const startY = event.nativeEvent.clientY
        const finish = (ev: PointerEvent) => {
          window.removeEventListener('pointerup', finish)
          window.removeEventListener('pointercancel', finish)
          if (ev.type === 'pointercancel') return
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 8) return
          useStore.getState().toggleCloth()
        }
        window.addEventListener('pointerup', finish)
        window.addEventListener('pointercancel', finish)
      }}
    >
      <meshStandardMaterial map={texture} roughness={0.94} side={DoubleSide} />
    </mesh>
  )
}

function Table() {
  return (
    <group>
      <mesh position={[0, -0.1, 0]}>
        <boxGeometry args={[4.4, 0.2, 3.28]} />
        <meshStandardMaterial color="#f7f1e8" roughness={0.88} />
      </mesh>
      <mesh position={[0, -0.64, 0]}>
        <boxGeometry args={[3.95, 0.88, 2.9]} />
        <meshStandardMaterial color="#efe2d4" roughness={0.92} />
      </mesh>
    </group>
  )
}

function Bouquet({ plant, mouthR }: { plant: Plant; mouthR: number }) {
  const ref = useRef<Group>(null)
  const holdOrbit = useHoldOrbit()
  const geometry = useMemo(() => buildBouquet(plant, mouthR), [plant, mouthR])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ clock }) => {
    const node = ref.current
    if (!node) return
    const grown = growthOf(plant.born)
    node.scale.set(0.4 + 0.6 * grown, Math.max(0.04, grown), 0.4 + 0.6 * grown)
    const time = clock.elapsedTime
    node.rotation.z = Math.sin(time * 1.45 + plant.seed) * 0.04 * grown
    node.rotation.x = Math.cos(time * 1.15 + plant.seed) * 0.028 * grown
  })
  return (
    <group ref={ref} position={[0, 0, 0]}>
      <mesh
        geometry={geometry}
        onPointerDown={(event) => {
          event.stopPropagation()
          warmAudio()
          nudgeVase(plant.vaseId)
          useStore.getState().selectPlant(plant.id)
          holdOrbit()
        }}
      >
        <meshStandardMaterial vertexColors roughness={0.55} />
      </mesh>
      <Spark plant={plant} />
    </group>
  )
}

function Spark({ plant }: { plant: Plant }) {
  const ref = useRef<Group>(null)
  useFrame(() => {
    const node = ref.current
    if (!node) return
    const age = (Date.now() - plant.born) / 1000
    const visible = age > 0.15 && age < 1.05
    node.visible = visible
    const t = visible ? (age - 0.15) / 0.9 : 0
    node.scale.setScalar(0.35 + t * 1.3)
    const material = (node.children[0] as Mesh | undefined)?.material
    if (material && !Array.isArray(material)) material.opacity = visible ? 1 - t : 0
  })
  return (
    <group ref={ref} visible={false}>
      {Array.from({ length: 7 }, (_, index) => {
        const angle = (index / 7) * Math.PI * 2
        return (
          <mesh key={index} position={[Math.cos(angle) * 0.22, 0.18 + (index % 2) * 0.08, Math.sin(angle) * 0.22]}>
            <sphereGeometry args={[0.028, 8, 8]} />
            <meshBasicMaterial color={index % 2 ? plant.petal : plant.center} transparent opacity={0.95} />
          </mesh>
        )
      })}
    </group>
  )
}

function VaseMesh({ vase }: { vase: Vase }) {
  const ref = useRef<Group>(null)
  const metrics = useMemo(() => metricsFor(vase), [vase])
  const strokes = useStore((state) => state.strokes[vase.id])
  const texture = useMemo(() => ensureVaseTexture(vase, strokes ?? []), [strokes, vase])
  const plant = useStore((state) => state.plants.find((item) => item.vaseId === vase.id))
  const selected = useStore((state) => state.selectedVaseId === vase.id)
  const holdOrbit = useHoldOrbit()

  useFrame(() => {
    const node = ref.current
    if (!node) return
    const pose = poseOf(vase.id, vase.home)
    node.position.set(pose.x, 0.045, pose.z)
    node.rotation.set(pose.rotX, 0, pose.rotZ)
    node.scale.set(1 + pose.squash, 1 - pose.squash * 2, 1 + pose.squash)
  })

  const draw = (event: ThreeEvent<PointerEvent>) => {
    if (!event.uv) return
    extendStroke(vase.id, event.uv.x, event.uv.y)
  }

  const fill = !plant ? '#ead7c6' : plant.medium === 'water' ? '#3ec4ee' : '#5c4032'

  return (
    <group ref={ref}>
      <group rotation={[0, vase.yaw, 0]}>
        <mesh
          geometry={metrics.geometry}
          onPointerOver={(event) => {
            event.stopPropagation()
            document.body.style.cursor = 'crosshair'
          }}
          onPointerOut={() => {
            document.body.style.cursor = ''
          }}
          onPointerDown={(event) => {
            event.stopPropagation()
            warmAudio()
            nudgeVase(vase.id)
            useStore.getState().selectVase(vase.id)
            beginStroke(vase.id)
            if (event.uv) extendStroke(vase.id, event.uv.x, event.uv.y)
            holdOrbit()
            const end = () => {
              const stroke = finishStroke(vase.id)
              if (stroke) {
                const store = useStore.getState()
                store.addStroke(vase.id, stroke)
                const planted = store.sow(vase.id)
                if (planted) toast(describePlant(planted))
              }
              window.removeEventListener('pointerup', end)
            }
            window.addEventListener('pointerup', end)
          }}
          onPointerMove={draw}
        >
          <meshStandardMaterial map={texture} color="#ffffff" roughness={0.62} metalness={0.02} side={DoubleSide} />
        </mesh>
        {vase.shape === 'pitcher' && (
          <mesh position={[vase.radius * 0.86, vase.height * 0.52, 0]} rotation={[0, 0, 0]}>
            <torusGeometry args={[vase.height * 0.15, 0.026, 8, 18, Math.PI * 1.25]} />
            <meshStandardMaterial color={vase.body} roughness={0.66} />
          </mesh>
        )}
        <mesh position={[0, metrics.mouthY - 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[Math.max(0.05, metrics.mouthR * 0.9), 28]} />
          <meshStandardMaterial color={fill} roughness={plant?.medium === 'water' ? 0.08 : 0.95} transparent opacity={plant?.medium === 'water' ? 0.88 : 1} />
        </mesh>
        {plant?.medium === 'water' && (
          <mesh position={[0, metrics.mouthY - 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[Math.max(0.04, metrics.mouthR * 0.42), Math.max(0.06, metrics.mouthR * 0.82), 28]} />
            <meshBasicMaterial color="#f3fbff" transparent opacity={0.75} />
          </mesh>
        )}
        {plant && (
          <group position={[0, metrics.mouthY - 0.03, 0]}>
            <Bouquet plant={plant} mouthR={metrics.mouthR} />
          </group>
        )}
        {selected && (
          <mesh position={[0, metrics.mouthY + 0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[Math.max(metrics.rimR * 0.92, 0.08), 0.012, 8, 40]} />
            <meshBasicMaterial color="#ffe14a" />
          </mesh>
        )}
      </group>
    </group>
  )
}

function Vases() {
  const vases = useStore((state) => state.vases)
  return (
    <>
      {vases.map((vase) => (
        <VaseMesh key={vase.id} vase={vase} />
      ))}
    </>
  )
}

export function Scene() {
  return (
    <div className="absolute inset-0">
      <Canvas
        dpr={[1, 1.75]}
        camera={{ position: [2.55, 5.35, 4.55], fov: 32, near: 0.1, far: 40 }}
        gl={{ antialias: true, alpha: true }}
        onPointerMissed={() => useStore.getState().clearSelection()}
        onCreated={({ scene }) => {
          scene.background = null
        }}
      >
        <hemisphereLight args={['#fff6ec', '#f0b7aa', 1.15]} />
        <ambientLight intensity={0.35} />
        <directionalLight position={[4.5, 7.5, 2.5]} intensity={2.2} color="#fff4e5" />
        <directionalLight position={[-4, 3.2, -2]} intensity={0.7} color="#ffc2d8" />
        <Simulation />
        <Cloth />
        <Table />
        <Vases />
        <ContactShadows position={[0, 0.045, 0]} opacity={0.34} scale={12} blur={2.5} far={2.4} color="#c47b86" />
        <OrbitControls
          makeDefault
          target={[0, 0.15, 0]}
          enablePan={false}
          enableDamping
          dampingFactor={0.08}
          minPolarAngle={0.58}
          maxPolarAngle={1.08}
          minAzimuthAngle={-1.15}
          maxAzimuthAngle={1.15}
          minDistance={4.8}
          maxDistance={11}
        />
      </Canvas>
    </div>
  )
}
