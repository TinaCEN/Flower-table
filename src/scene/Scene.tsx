import { useEffect, useMemo, useRef } from 'react'
import { OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import {
  CanvasTexture,
  CircleGeometry,
  Color,
  DoubleSide,
  MeshBasicMaterial,
  Plane,
  PlaneGeometry,
  Raycaster,
  Vector2,
  Vector3,
  type Group,
  type Mesh,
} from 'three'
import { growthOf } from '@/lib/plants'
import { mulberry32 } from '@/lib/random'
import { ensureVaseTexture, makeClothBump, makeClothTexture } from '@/lib/textures'
import { aimJar, bodyReach, clampSpot, heldAim, heldJar, holdJar, relaxCrowd } from '@/lib/crowd'
import { collarOf, crowdBody, metricsFor, spreadScale } from '@/lib/vases'
import { pushGust, stepBreeze, windAt } from '@/scene/breeze'
import { CLOTH_DEPTH, CLOTH_SEG_X, CLOTH_SEG_Z, CLOTH_WIDTH, createCloth } from '@/scene/clothSim'
import { beginTravel, flushNudges, takeRise, travelY } from '@/scene/emerge'
import { bumpMouth, chime, jarFill, leanOf, nudgeVase, poseOf, relocate, stepPhysics, strikeVoice, syncBodies, warmAudio, type JarFill } from '@/scene/physics'
import { soilMaterial, soilStyle, waterBodyMaterial, waterLevel, waterMaterial } from '@/scene/medium'
import { petalMaterial } from '@/scene/paint'
import { buildBouquet } from '@/scene/plantGeometry'
import { Atmosphere } from '@/scene/weather'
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
      const x = hit.current.x - grab.current.x
      const z = hit.current.z - grab.current.z
      const reach = bodyReach(crowdBody(vase))
      const [cx, cz] = clampSpot(x, z, reach)
      aimJar(cx, cz)
    }
    holdJar(vase.id)
    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      holdJar(null)
      document.body.style.cursor = 'grab'
      if (!sliding) nudgeVase(vase.id)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
}

function useArmDrag(vase: Vase) {
  const slide = useSlideVase(vase)
  return (point: Vector3, clientX: number, clientY: number) => {
    const origin = { x: clientX, y: clientY }
    let started = false
    const timer = window.setTimeout(() => {
      started = true
      slide(point, clientX, clientY)
    }, 340)
    const move = (event: PointerEvent) => {
      if (started) return
      if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 12) {
        window.clearTimeout(timer)
        window.removeEventListener('pointermove', move)
      }
    }
    const up = () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('pointermove', move)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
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

function fillOf(id: string): JarFill {
  const plant = useStore.getState().plants.find((item) => item.vaseId === id)
  return plant?.medium ?? 'empty'
}

function presentVases() {
  const { vases, vaseCount } = useStore.getState()
  return vases.filter((vase, index) => {
    if (index >= vaseCount) return false
    const base = travelY(vase.id, 0.045)
    return base + collarOf(vase).mouthY > 0.02
  })
}

function Simulation() {
  useFrame((_, delta) => {
    const held = heldJar()
    const present = presentVases()
    syncBodies(
      present.map((vase) => {
        const collar = collarOf(vase)
        const wide = spreadScale(vase)
        return {
          id: vase.id,
          home: vase.home,
          mouthY: collar.mouthY,
          rim: collar.rimR * wide,
          bellyY: collar.bellyY,
          bellyR: collar.bellyR * wide,
          fill: fillOf(vase.id),
        }
      }),
    )
    flushNudges()
    const aim = heldAim()
    const bodies = present.map((vase) => {
      const body = crowdBody(vase, travelY(vase.id, 0.045), vase.id === held)
      const lean = leanOf(vase.id)
      body.leanX = lean.x
      body.leanZ = lean.z
      return body
    })
    const before = bodies.map((body) => [body.x, body.z])
    if (held && aim) {
      const dragged = bodies.find((body) => body.id === held)
      if (dragged) {
        dragged.x = aim.x
        dragged.z = aim.z
      }
    }
    const { bumps } = relaxCrowd(bodies, delta)
    if (held) {
      const dragged = bodies.find((body) => body.id === held)
      if (dragged) aimJar(dragged.x, dragged.z)
    }
    const homes: Record<string, [number, number]> = {}
    let moved = false
    bodies.forEach((body, index) => {
      if (Math.hypot(body.x - before[index][0], body.z - before[index][1]) < 0.00005) return
      homes[body.id] = [body.x, body.z]
      relocate(body.id, body.x, body.z)
      moved = true
    })
    if (moved) useStore.getState().placeVases(homes)
    if (bumps.length > 0) {
      chime(bumps.reduce<JarFill>((voice, bump) => strikeVoice(voice, jarFill(bump.id)), 'empty'))
      for (const bump of bumps) bumpMouth(bump.id, bump.nx, bump.nz)
    }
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
      presentVases().map((vase) => ({
        x: vase.home[0],
        z: vase.home[1],
        r: Math.max(0.16, collarOf(vase).bellyR * 0.92),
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
      userData={{ keep: 'cloth' }}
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

const SHADOW_Y = 0.032

const jarShadow = (() => {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const fade = ctx.createRadialGradient(64, 64, 4, 64, 64, 62)
    fade.addColorStop(0, '#ffffff')
    fade.addColorStop(0.45, '#6e6e6e')
    fade.addColorStop(1, '#000000')
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, 128, 128)
  }
  const map = new CanvasTexture(canvas)
  map.needsUpdate = true
  return {
    geometry: new CircleGeometry(1, 40),
    material: new MeshBasicMaterial({
      color: '#8d4d5c',
      opacity: 0.7,
      alphaMap: map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  }
})()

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
  const arm = useArmDrag(vase)
  const geometry = useMemo(() => buildBouquet(plant, mouthR), [mouthR, plant])
  useEffect(() => () => geometry.dispose(), [geometry])
  const pick = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation()
    warmAudio()
    if (useStore.getState().selectedVaseId !== vase.id) {
      nudgeVase(plant.vaseId)
      useStore.getState().selectPlant(plant.id)
    }
    arm(event.point, event.nativeEvent.clientX, event.nativeEvent.clientY)
  }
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
      <mesh geometry={geometry} material={petalMaterial} userData={{ keep: 'jar' }} onPointerDown={pick} />
      <group position={[0, 0.28 + plant.height * 0.22, 0]}>
        <Spark plant={plant} />
      </group>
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

function spanRadius(pts: Vector2[], y0: number, y1: number) {
  let radius = Infinity
  for (let i = 0; i <= 6; i++) radius = Math.min(radius, radiusAt(pts, y0 + ((y1 - y0) * i) / 6))
  return radius
}

function PotFill({ pts, square, floor, plant }: { pts: Vector2[]; square: boolean; floor: string; plant: Plant | undefined }) {
  const mouthY = pts[pts.length - 1]?.y ?? 0.4
  const style = useMemo(() => (plant?.medium === 'soil' ? soilStyle(plant.seed) : null), [plant?.medium, plant?.seed])
  const soil = useMemo(() => (style ? soilMaterial(style) : null), [style])
  const pebbles = useMemo(() => {
    if (!plant || !style?.grain) return []
    const rng = mulberry32((plant.seed || 1) ^ 0x9e3779b9)
    const y = mouthY * style.level
    const radius = Math.max(0.04, radiusAt(pts, y) * (square ? 0.5 : 0.58))
    return Array.from({ length: 12 }, () => {
      const angle = rng() * Math.PI * 2
      const reach = Math.sqrt(rng()) * radius
      return {
        x: Math.cos(angle) * reach,
        z: Math.sin(angle) * reach,
        s: 0.008 + rng() * 0.014,
        color: rng() < 0.5 ? style.light : style.dark,
      }
    })
  }, [mouthY, plant, pts, square, style])

  if (!plant) {
    const radius = Math.max(0.045, (pts[0]?.x ?? 0.08) * (square ? 1.04 : 0.98))
    return (
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, square ? Math.PI / 4 : 0, 0]} userData={{ keep: 'jar' }}>
        <circleGeometry args={[radius, square ? 4 : 28]} />
        <meshStandardMaterial color={floor} roughness={0.94} />
      </mesh>
    )
  }

  if (plant.medium === 'water') {
    const top = mouthY * waterLevel(plant.seed)
    const bottom = Math.max(0.05, top * 0.55)
    const surface = Math.max(0.045, radiusAt(pts, top) * (square ? 0.9 : 0.93))
    const body = Math.max(0.04, Math.min(surface * 0.92, spanRadius(pts, bottom, top) * 0.84))
    const height = Math.max(0.035, top - bottom)
    const floorR = Math.max(0.04, (pts[0]?.x ?? 0.08) * (square ? 0.7 : 0.86))
    return (
      <group>
        <mesh position={[0, 0.028, 0]} rotation={square ? [0, 0, 0] : [-Math.PI / 2, 0, 0]} userData={{ keep: 'jar' }}>
          {square ? <boxGeometry args={[floorR * 2, 0.008, floorR * 2]} /> : <circleGeometry args={[floorR, 24]} />}
          <meshStandardMaterial color={floor} roughness={0.18} metalness={0.08} />
        </mesh>
        <mesh position={[0, bottom + height / 2, 0]} renderOrder={2} userData={{ keep: 'jar' }}>
          {square ? <boxGeometry args={[body * 2, height, body * 2]} /> : <cylinderGeometry args={[body, body * 0.92, height, 32]} />}
          <primitive object={waterBodyMaterial} attach="material" />
        </mesh>
        <mesh position={[0, top, 0]} rotation={square ? [0, 0, 0] : [-Math.PI / 2, 0, 0]} renderOrder={3} userData={{ keep: 'jar' }}>
          {square ? <boxGeometry args={[surface * 2, 0.01, surface * 2]} /> : <circleGeometry args={[surface, 40]} />}
          <primitive object={waterMaterial} attach="material" />
        </mesh>
        <mesh
          position={[surface * (square ? 0.12 : 0.18), top + 0.006, -surface * 0.14]}
          rotation={[-Math.PI / 2, 0, -0.6]}
          renderOrder={4}
        >
          <circleGeometry args={[surface * 0.2, square ? 4 : 18]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.72} depthWrite={false} />
        </mesh>
        {!square && (
          <mesh position={[0, top + 0.002, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={4}>
            <torusGeometry args={[surface * 0.62, 0.004, 8, 36]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.45} depthWrite={false} />
          </mesh>
        )}
      </group>
    )
  }

  const y = mouthY * (style?.level ?? 0.95)
  const radius = Math.max(0.045, radiusAt(pts, y) * (square ? 0.9 : 0.93))
  const depth = 0.014
  return (
    <group>
      <mesh position={[0, y - depth / 2, 0]} userData={{ keep: 'jar' }}>
        {square ? <boxGeometry args={[radius * 2, depth, radius * 2]} /> : <cylinderGeometry args={[radius, radius, depth, 40]} />}
        {soil && <primitive object={soil} attach="material" />}
      </mesh>
      {pebbles.map((pebble, index) => (
        <mesh key={index} position={[pebble.x, y + pebble.s * 0.2, pebble.z]} userData={{ keep: 'jar' }}>
          <sphereGeometry args={[pebble.s, 8, 6]} />
          <meshStandardMaterial color={pebble.color} roughness={1} />
        </mesh>
      ))}
    </group>
  )
}

function VaseMesh({ vase, shown }: { vase: Vase; shown: boolean }) {
  const ref = useRef<Group>(null)
  const lean = useRef<Group>(null)
  const shadow = useRef<Mesh>(null)
  const metrics = useMemo(() => metricsFor(vase), [vase])
  const shadowRadius = useMemo(() => collarOf(vase).bellyR * spreadScale(vase) * 1.05, [vase])
  const strokes = useStore((state) => state.strokes[vase.id])
  const texture = useMemo(() => ensureVaseTexture(vase, strokes ?? []), [strokes, vase])
  const plant = useStore((state) => state.plants.find((item) => item.vaseId === vase.id))
  const selected = useStore((state) => state.selectedVaseId === vase.id)
  const arm = useArmDrag(vase)
  const wasShown = useRef<boolean | null>(null)

  useFrame(() => {
    const node = ref.current
    if (!node) return
    const buried = -metrics.mouthY - 0.06
    if (shown && takeRise(vase.id)) beginTravel(vase.id, buried, 0.045)
    if (wasShown.current !== null && wasShown.current !== shown) beginTravel(vase.id, wasShown.current ? 0.045 : buried, shown ? 0.045 : buried)
    wasShown.current = shown
    const pose = poseOf(vase.id, vase.home)
    const rise = travelY(vase.id, shown ? 0.045 : buried)
    node.position.set(pose.x, rise, pose.z)
    const body = lean.current
    if (body) {
      body.rotation.set(pose.rotX, 0, pose.rotZ)
      body.scale.set(1 + pose.squash, 1 - pose.squash * 2, 1 + pose.squash)
    }
    const blot = shadow.current
    if (blot) {
      const emerge = shown ? Math.min(1, Math.max(0, (rise + 0.02) / 0.07)) : 0
      blot.visible = emerge > 0.04
      blot.scale.set(shadowRadius * emerge, shadowRadius * emerge, 1)
      blot.position.y = SHADOW_Y - rise
    }
  })

  const square = vase.squish > 1
  const floorColor = useMemo(() => '#' + new Color(vase.body).multiplyScalar(0.58).getHexString(), [vase.body])

  return (
    <group ref={ref}>
      <mesh
        ref={shadow}
        geometry={jarShadow.geometry}
        material={jarShadow.material}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={-1}
        raycast={() => null}
      />
      <group ref={lean}>
      <group
        rotation={[0, vase.yaw, 0]}
        onPointerOver={(event) => {
          event.stopPropagation()
          document.body.style.cursor = selected ? 'grab' : 'pointer'
        }}
        onPointerOut={() => {
          document.body.style.cursor = ''
        }}
        onPointerDown={(event) => {
          event.stopPropagation()
          warmAudio()
          if (useStore.getState().selectedVaseId !== vase.id) {
            nudgeVase(vase.id)
            useStore.getState().selectVase(vase.id)
          }
          arm(event.point, event.nativeEvent.clientX, event.nativeEvent.clientY)
        }}
      >
        <mesh geometry={metrics.geometry} userData={{ keep: 'jar' }}>
          <meshStandardMaterial map={texture} color="#ffffff" roughness={0.62} metalness={0.02} side={DoubleSide} />
        </mesh>
        {vase.shape === 'pitcher' && (
          <mesh position={[vase.radius * 0.86, vase.height * 0.52, 0]} rotation={[0, 0, 0]} userData={{ keep: 'jar' }}>
            <torusGeometry args={[vase.height * 0.15, 0.026, 8, 18, Math.PI * 1.25]} />
            <meshStandardMaterial color={vase.body} roughness={0.66} />
          </mesh>
        )}
        <PotFill pts={metrics.pts} square={square} floor={floorColor} plant={plant} />
        {plant && (
          <group position={[0, metrics.mouthY - 0.03, 0]}>
            <Bouquet plant={plant} mouthR={metrics.mouthR} home={vase.home} vase={vase} />
          </group>
        )}
        {selected && (
          <mesh position={[0, metrics.mouthY + 0.012, 0]} rotation={[Math.PI / 2, 0, 0]} userData={{ keep: 'jar' }}>
            <torusGeometry args={[Math.max(metrics.rimR * 0.92, 0.08), 0.012, 8, 40]} />
            <meshBasicMaterial color="#ffe14a" />
          </mesh>
        )}
      </group>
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
        <Atmosphere />
        <Simulation />
        <BreezeField />
        <Cloth />
        <Table />
        <Vases />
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
