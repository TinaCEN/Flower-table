import { useEffect, useMemo, useRef } from 'react'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { toast } from 'sonner'
import { Color, DoubleSide, Plane, PlaneGeometry, Raycaster, Vector2, Vector3, type Group, type Mesh } from 'three'
import { describePlant, growthOf } from '@/lib/plants'
import { makeClothBump, makeClothTexture } from '@/lib/textures'
import {
  beginStroke,
  ensureVaseTexture,
  extendStroke,
  finishStroke,
} from '@/lib/textures'
import { collarOf, metricsFor } from '@/lib/vases'
import { pushGust, stepBreeze, windAt } from '@/scene/breeze'
import { CLOTH_DEPTH, CLOTH_SEG_X, CLOTH_SEG_Z, CLOTH_WIDTH, createCloth } from '@/scene/clothSim'
import { aboveCloth, beginTravel, flushNudges, travelY } from '@/scene/emerge'
import { nudgeVase, poseOf, stepPhysics, syncBodies, warmAudio } from '@/scene/physics'
import { petalMaterial } from '@/scene/paint'
import { buildBouquet } from '@/scene/plantGeometry'
import { useStore } from '@/store'
import type { Plant, Vase } from '@/types'

function useSlideVase(vase: Vase) {
  const { camera, gl } = useThree()
  const holdOrbit = useHoldOrbit()
  const raycaster = useMemo(() => new Raycaster(), [])
  const plane = useMemo(() => new Plane(new Vector3(0, 1, 0), -0.045), [])
  const hit = useRef(new Vector3())
  const grab = useRef({ x: 0, z: 0 })
  const start = useRef({ x: 0, y: 0 })

  return (point: Vector3, clientX: number, clientY: number) => {
    grab.current = { x: point.x - vase.home[0], z: point.z - vase.home[1] }
    start.current = { x: clientX, y: clientY }
    let sliding = false
    holdOrbit()
    document.body.style.cursor = 'grabbing'
    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - start.current.x, ev.clientY - start.current.y) < 7) return
      sliding = true
      const rect = gl.domElement.getBoundingClientRect()
      const ndc = new Vector2(
        ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        -((ev.clientY - rect.top) / rect.height) * 2 + 1,
      )
      raycaster.setFromCamera(ndc, camera)
      if (!raycaster.ray.intersectPlane(plane, hit.current)) return
      let x = hit.current.x - grab.current.x
      let z = hit.current.z - grab.current.z
      const others = useStore.getState().vases
      for (let pass = 0; pass < 2; pass++) {
        for (const other of others) {
          if (other.id === vase.id) continue
          const dx = x - other.home[0]
          const dz = z - other.home[1]
          const gap = (vase.footprint + other.footprint) * 0.72 + 0.05
          const dist = Math.hypot(dx, dz)
          if (dist >= gap || dist < 0.0001) continue
          const push = (gap - dist) / dist
          x += dx * push
          z += dz * push
        }
      }
      useStore.getState().moveVase(vase.id, Math.max(-1.55, Math.min(1.55, x)), Math.max(-1.08, Math.min(1.08, z)))
    }
    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      document.body.style.cursor = 'grab'
      if (!sliding) nudgeVase(vase.id)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
}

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

function seatedVases() {
  const { vases, vaseCount } = useStore.getState()
  return vases.filter((vase, index) => index < vaseCount && aboveCloth(vase.id))
}

function Simulation() {
  useFrame((_, delta) => {
    syncBodies(
      seatedVases().map((vase) => {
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
    flushNudges()
    stepPhysics(Math.min(0.033, delta))
  })
  return null
}

function BreezeField() {
  const { camera, gl } = useThree()
  useEffect(() => {
    const plane = new Plane(new Vector3(0, 1, 0), -0.35)
    const hit = new Vector3()
    const ndc = new Vector3()
    let lastX = 0
    let lastZ = 0
    let lastT = 0
    const onMove = (event: PointerEvent) => {
      if (event.buttons !== 0) return
      const rect = gl.domElement.getBoundingClientRect()
      const x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      const y = -((event.clientY - rect.top) / rect.height) * 2 + 1
      ndc.set(x, y, 0.5).unproject(camera)
      const origin = camera.position
      const direction = ndc.sub(origin).normalize()
      const denom = plane.normal.dot(direction)
      if (Math.abs(denom) < 1e-5) return
      const distance = -(plane.normal.dot(origin) + plane.constant) / denom
      if (distance < 0) return
      hit.copy(origin).addScaledVector(direction, distance)
      const now = performance.now()
      if (now - lastT > 140) {
        lastX = hit.x
        lastZ = hit.z
        lastT = now
        return
      }
      const dt = Math.max(0.008, (now - lastT) / 1000)
      pushGust(hit.x, hit.z, (hit.x - lastX) / dt, (hit.z - lastZ) / dt)
      lastX = hit.x
      lastZ = hit.z
      lastT = now
    }
    gl.domElement.addEventListener('pointermove', onMove)
    return () => gl.domElement.removeEventListener('pointermove', onMove)
  }, [camera, gl])
  useFrame((_, delta) => {
    stepBreeze(Math.min(0.033, delta))
  })
  return null
}

function Cloth() {
  const pattern = useStore((state) => state.clothPattern)
  const color = useStore((state) => state.clothColor)
  const texture = useMemo(() => makeClothTexture(pattern, color), [pattern, color])
  const bump = useMemo(() => makeClothBump(), [])
  const sim = useMemo(() => createCloth(), [])
  const geometry = useMemo(() => {
    const geo = new PlaneGeometry(CLOTH_WIDTH, CLOTH_DEPTH, CLOTH_SEG_X, CLOTH_SEG_Z)
    geo.rotateX(-Math.PI / 2)
    sim.write(geo.attributes.position)
    geo.computeVertexNormals()
    return geo
  }, [sim])
  const dragging = useRef(false)
  const pulled = useRef(false)
  const start = useRef({ x: 0, y: 0 })
  const dragPlane = useRef(new Plane())
  const hit = useRef(new Vector3())
  const normal = useRef(new Vector3())
  const camera = useThree((state) => state.camera)
  const holdOrbit = useHoldOrbit()

  useEffect(() => () => texture.dispose(), [texture])
  useEffect(() => () => bump.dispose(), [bump])
  useEffect(() => () => geometry.dispose(), [geometry])

  useFrame(({ clock }, delta) => {
    sim.step(
      delta,
      clock.elapsedTime,
      seatedVases().map((vase) => ({
        x: vase.home[0],
        z: vase.home[1],
        r: Math.max(0.14, vase.footprint * 0.7),
      })),
    )
    const position = geometry.attributes.position
    sim.write(position)
    position.needsUpdate = true
    geometry.computeVertexNormals()
  })

  return (
    <mesh
      geometry={geometry}
      onPointerOver={() => {
        if (!dragging.current) document.body.style.cursor = 'grab'
      }}
      onPointerOut={() => {
        if (!dragging.current) document.body.style.cursor = ''
      }}
      onPointerDown={(event) => {
        event.stopPropagation()
        dragging.current = true
        pulled.current = false
        start.current = { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY }
        camera.getWorldDirection(normal.current)
        dragPlane.current.setFromNormalAndCoplanarPoint(normal.current, event.point)
        sim.beginGrab(event.point.x, event.point.y, event.point.z)
        holdOrbit()
        document.body.style.cursor = 'grabbing'
        const finish = (ev: PointerEvent) => {
          window.removeEventListener('pointerup', finish)
          window.removeEventListener('pointercancel', finish)
          dragging.current = false
          document.body.style.cursor = ''
          if (ev.type === 'pointercancel' || !pulled.current) {
            sim.cancelGrab()
            if (ev.type !== 'pointercancel') useStore.getState().toggleCloth()
            return
          }
          sim.endGrab()
        }
        window.addEventListener('pointerup', finish)
        window.addEventListener('pointercancel', finish)
      }}
      onPointerMove={(event) => {
        if (!dragging.current) return
        const dist = Math.hypot(event.nativeEvent.clientX - start.current.x, event.nativeEvent.clientY - start.current.y)
        if (dist > 8) pulled.current = true
        if (!pulled.current) return
        if (!event.ray.intersectPlane(dragPlane.current, hit.current)) return
        sim.dragGrab(hit.current.x, hit.current.y, hit.current.z)
      }}
    >
      <meshPhysicalMaterial
        map={texture}
        bumpMap={bump}
        bumpScale={0.04}
        roughness={0.82}
        metalness={0}
        sheen={0.85}
        sheenRoughness={0.42}
        sheenColor="#fff7ef"
        side={DoubleSide}
      />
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

function radiusAt(pts: Vector2[], y: number) {
  let best = pts[0]?.x ?? 0.1
  let gap = Infinity
  for (const point of pts) {
    const next = Math.abs(point.y - y)
    if (next < gap) {
      gap = next
      best = point.x
    }
  }
  return best
}

function Bouquet({ plant, mouthR, home, vase }: { plant: Plant; mouthR: number; home: [number, number]; vase: Vase }) {
  const ref = useRef<Group>(null)
  const lean = useRef({ x: 0, z: 0 })
  const holdOrbit = useHoldOrbit()
  const slide = useSlideVase(vase)
  const geometry = useMemo(() => buildBouquet(plant, mouthR), [plant, mouthR])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ clock }) => {
    const node = ref.current
    if (!node) return
    const grown = growthOf(plant.born)
    const time = clock.elapsedTime
    const wind = windAt(home[0], home[1], time)
    lean.current.x += (-wind.z * 0.7 - lean.current.x) * 0.18
    lean.current.z += (wind.x * 0.7 - lean.current.z) * 0.18
    node.scale.set(0.4 + 0.6 * grown, Math.max(0.04, grown), 0.4 + 0.6 * grown)
    node.rotation.z = Math.sin(time * 1.2 + plant.seed) * 0.012 * grown + lean.current.z * grown
    node.rotation.x = Math.cos(time * 1.05 + plant.seed) * 0.01 * grown + lean.current.x * grown
  })
  return (
    <group ref={ref} position={[0, 0, 0]}>
      <mesh
        geometry={geometry}
        material={petalMaterial}
        onPointerDown={(event) => {
          event.stopPropagation()
          warmAudio()
          if (useStore.getState().selectedVaseId === vase.id) {
            slide(event.point, event.nativeEvent.clientX, event.nativeEvent.clientY)
            return
          }
          nudgeVase(plant.vaseId)
          useStore.getState().selectPlant(plant.id)
          holdOrbit()
        }}
      />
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

function VaseMesh({ vase, shown }: { vase: Vase; shown: boolean }) {
  const ref = useRef<Group>(null)
  const metrics = useMemo(() => metricsFor(vase), [vase])
  const strokes = useStore((state) => state.strokes[vase.id])
  const texture = useMemo(() => ensureVaseTexture(vase, strokes ?? []), [strokes, vase])
  const plant = useStore((state) => state.plants.find((item) => item.vaseId === vase.id))
  const selected = useStore((state) => state.selectedVaseId === vase.id)
  const holdOrbit = useHoldOrbit()
  const slide = useSlideVase(vase)
  const wasShown = useRef<boolean | null>(null)

  useFrame(() => {
    const node = ref.current
    if (!node) return
    const buried = -metrics.mouthY - 0.06
    if (wasShown.current !== null && wasShown.current !== shown) beginTravel(vase.id, wasShown.current ? 0.045 : buried, shown ? 0.045 : buried)
    wasShown.current = shown
    const pose = poseOf(vase.id, vase.home)
    node.position.set(pose.x, travelY(vase.id, shown ? 0.045 : buried), pose.z)
    node.rotation.set(pose.rotX, 0, pose.rotZ)
    node.scale.set(1 + pose.squash, 1 - pose.squash * 2, 1 + pose.squash)
  })

  const draw = (event: ThreeEvent<PointerEvent>) => {
    if (!event.uv) return
    extendStroke(vase.id, event.uv.x, event.uv.y)
  }

  const shell = useRef<Mesh>(null)
  const square = vase.squish > 1
  const floorColor = useMemo(() => '#' + new Color(vase.body).multiplyScalar(0.58).getHexString(), [vase.body])
  const waterLine = metrics.mouthY * 0.4
  const interiorY = plant?.medium === 'water' ? waterLine : 0.03
  const interiorR =
    (plant?.medium === 'water' ? radiusAt(metrics.pts, waterLine) : metrics.pts[0].x) * (square ? 1.04 : 0.98)

  return (
    <group ref={ref}>
      <group
        rotation={[0, vase.yaw, 0]}
        onPointerOver={(event) => {
          event.stopPropagation()
          document.body.style.cursor = selected ? 'grab' : 'crosshair'
        }}
        onPointerOut={() => {
          document.body.style.cursor = ''
        }}
        onPointerDown={(event) => {
          event.stopPropagation()
          warmAudio()
          const already = useStore.getState().selectedVaseId === vase.id
          if (already && (plant || event.object !== shell.current)) {
            slide(event.point, event.nativeEvent.clientX, event.nativeEvent.clientY)
            return
          }
          nudgeVase(vase.id)
          useStore.getState().selectVase(vase.id)
          if (event.object !== shell.current) {
            holdOrbit()
            return
          }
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
        onPointerMove={(event) => {
          if (event.object === shell.current) draw(event)
        }}
      >
        <mesh ref={shell} geometry={metrics.geometry}>
          <meshStandardMaterial map={texture} color="#ffffff" roughness={0.62} metalness={0.02} side={DoubleSide} />
        </mesh>
        {vase.shape === 'pitcher' && (
          <mesh position={[vase.radius * 0.86, vase.height * 0.52, 0]} rotation={[0, 0, 0]}>
            <torusGeometry args={[vase.height * 0.15, 0.026, 8, 18, Math.PI * 1.25]} />
            <meshStandardMaterial color={vase.body} roughness={0.66} />
          </mesh>
        )}
        <group position={[0, interiorY, 0]} rotation={[0, square ? Math.PI / 4 : 0, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[Math.max(0.045, interiorR), square ? 4 : 28]} />
            <meshStandardMaterial
              color={plant ? (plant.medium === 'water' ? '#7ecfee' : '#5c4032') : floorColor}
              roughness={plant?.medium === 'water' ? 0.08 : 0.94}
              metalness={plant?.medium === 'water' ? 0.04 : 0}
              transparent={plant?.medium === 'water'}
              opacity={plant?.medium === 'water' ? 0.72 : 1}
            />
          </mesh>
        </group>
        {plant && (
          <group position={[0, metrics.mouthY - 0.03, 0]}>
            <Bouquet plant={plant} mouthR={metrics.mouthR} home={vase.home} vase={vase} />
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
  const count = useStore((state) => state.vaseCount)
  return (
    <>
      {vases.map((vase, index) => (
        <VaseMesh key={vase.id} vase={vase} shown={index < count} />
      ))}
    </>
  )
}

export function Scene() {
  return (
    <div className="absolute inset-0">
      <Canvas
        dpr={[1, 1.75]}
        camera={{ position: [5.19, 10.74, 9.27], fov: 32, near: 0.1, far: 50 }}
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
        <BreezeField />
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
          minDistance={6}
          maxDistance={20}
        />
      </Canvas>
    </div>
  )
}
