import { Component, Suspense, useEffect, useMemo, useRef, type ComponentRef, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Stars, useTexture } from '@react-three/drei'
import { Color, DataTexture, LinearFilter, SRGBColorSpace, Vector3, type Group, type Mesh } from 'three'
import type { Destination } from './destination'

const bodies = [
  ['mercury', 2.2, .19, .64, '#92857a', '#483e39'],
  ['venus', 3.4, .36, .35, '#d9ae7b', '#9a643a'],
  ['earth-orbit', 4.7, .42, .24, '#527e9d', '#344e3d'],
  ['mars', 6, .29, .19, '#b26b47', '#563c34'],
  ['jupiter', 8.2, .86, .12, '#d3b296', '#755341'],
  ['saturn', 10.6, .68, .09, '#d5bf97', '#88755f'],
  ['uranus', 13, .52, .07, '#a0c6c6', '#5b8c98'],
  ['neptune', 15.3, .5, .05, '#7c9cbf', '#3d5482'],
  ['moon', .78, .14, .56, '#b6aea3', '#4c4946'],
] as const

type Body = (typeof bodies)[number]
type Props = {
  destinations: Destination[]
  selected: string
  onSelect: (slug: string) => void
  onUnavailable: () => void
  paused: boolean
  reduced: boolean
  reset: number
  zoom: number
  rotate: number
}

function position(body: Body, time: number, target: Vector3) {
  const [slug, orbit, , speed] = body
  const angle = bodies.indexOf(body) * 2.39996 + time * speed
  target.set(Math.cos(angle) * orbit, 0, Math.sin(angle) * orbit)
  if (slug === 'moon') {
    const earthAngle = 2 * 2.39996 + time * bodies[2][3]
    target.x += Math.cos(earthAngle) * bodies[2][1]
    target.z += Math.sin(earthAngle) * bodies[2][1]
  }
  return target
}

function proceduralMap(body: Body) {
  const width = 256
  const height = 128
  const bytes = new Uint8Array(width * height * 4)
  const bright = new Color(body[4])
  const dark = new Color(body[5])
  const mixed = new Color()
  const bands = body[0] === 'jupiter' || body[0] === 'saturn'
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x * Math.PI * 2 / width
      const v = y / height * Math.PI
      const clouds = Math.sin(u * 5 + Math.sin(v * 8) * 2) * Math.cos(v * 12)
        + Math.sin(u * 13 + v * 17) * .24
      const band = Math.sin(v * (body[0] === 'jupiter' ? 24 : 38) + clouds * .3)
      const grain = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
      const variation = bands ? band * .27 + clouds * .12 : clouds * .33
      mixed.copy(dark).lerp(bright, Math.max(0, Math.min(1, .58 + variation + ((grain % 1) * .06))))
      mixed.convertLinearToSRGB()
      const index = (y * width + x) * 4
      bytes.set([mixed.r * 255, mixed.g * 255, mixed.b * 255, 255], index)
    }
  }
  const texture = new DataTexture(bytes, width, height)
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

function Surface({ radius, path }: { radius: number; path: string }) {
  const source = useTexture(path)
  const map = useMemo(() => {
    const texture = source.clone()
    texture.colorSpace = SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }, [source])
  useEffect(() => () => map.dispose(), [map])
  return <mesh castShadow receiveShadow>
    <sphereGeometry args={[radius, 40, 28]} />
    <meshStandardMaterial map={map} roughness={1} />
  </mesh>
}

class SurfaceBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function Planet({ body, destination, selected, onSelect, clock }: {
  body: Body
  destination?: Destination
  selected: boolean
  onSelect: Props['onSelect']
  clock: { current: number }
}) {
  const group = useRef<Group>(null)
  const spin = useRef<Group>(null)
  const outline = useRef<Mesh>(null)
  const [slug, , radius, , color] = body
  const map = useMemo(() => proceduralMap(body), [body])
  useEffect(() => () => map.dispose(), [map])

  useFrame(() => {
    if (group.current) position(body, clock.current, group.current.position)
    if (spin.current) spin.current.rotation.y = clock.current * (slug === 'venus' || slug === 'uranus' ? -.29 : .29)
    if (outline.current) outline.current.rotation.z = clock.current * .35
  }, -1)

  const fallback = <mesh castShadow receiveShadow>
    <sphereGeometry args={[radius, 40, 28]} />
    <meshStandardMaterial map={map} roughness={1} />
  </mesh>

  return <group ref={group}>
    <group rotation={[slug === 'uranus' ? 1.48 : .36, 0, -.27]} onClick={event => {
      event.stopPropagation()
      if (destination) onSelect(slug)
    }}>
      <group ref={spin}>
        {destination?.texturePath
          ? <SurfaceBoundary key={destination.texturePath} fallback={fallback}>
              <Suspense fallback={fallback}><Surface path={destination.texturePath} radius={radius} /></Suspense>
            </SurfaceBoundary>
          : fallback}
      </group>
      {['earth-orbit', 'venus', 'uranus', 'neptune'].includes(slug) && <mesh>
        <sphereGeometry args={[radius * 1.035, 28, 20]} />
        <meshBasicMaterial color={color} transparent opacity={.12} depthWrite={false} />
      </mesh>}
      {slug === 'saturn' && [0, 1, 2, 3].map((band) => (
        <mesh key={band} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <ringGeometry args={[radius * (1.35 + band * .28), radius * (1.53 + band * .29), 80]} />
          <meshStandardMaterial color={['#a49078', '#b8a58a', '#d8c3a4', '#938069'][band]} side={2} transparent opacity={.65 + band * .08} />
        </mesh>
      ))}
    </group>
    {selected && <mesh ref={outline} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[radius * 1.18, radius * 1.25, 48, 1, 0, Math.PI * 1.7]} />
      <meshBasicMaterial color="#cbb6f5" side={2} transparent opacity={.8} />
    </mesh>}
  </group>
}

function System({ destinations, selected, onSelect, paused, reduced, reset, zoom, rotate, labels }: Props & {
  labels: { current: Map<string, HTMLSpanElement> }
}) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const clock = useRef(0)
  const target = useMemo(() => new Vector3(), [])
  const eye = useMemo(() => new Vector3(), [])
  const vertical = useMemo(() => new Vector3(0, 1, 0), [])
  const offset = useMemo(() => new Vector3(1.5, 2.8, 5.2), [])
  const projection = useRef(new Vector3())
  const last = useRef({ selected, reset, zoom, rotate })
  const transition = useRef<'overview' | 'destination' | null>(null)
  const elapsed = useRef(0)

  useFrame(({ camera, invalidate }, delta) => {
    if (!paused) clock.current += Math.min(delta, .05)
    const controller = controls.current
    if (!controller) return
    if (last.current.reset !== reset || last.current.selected !== selected) {
      transition.current = last.current.reset !== reset ? 'overview' : 'destination'
      elapsed.current = 0
    }
    if (last.current.zoom !== zoom) {
      camera.position.sub(controller.target).multiplyScalar(zoom < last.current.zoom ? .8 : 1.25).add(controller.target)
      transition.current = null
    }
    if (last.current.rotate !== rotate) {
      camera.position.sub(controller.target)
        .applyAxisAngle(vertical, (rotate - last.current.rotate) * .24).add(controller.target)
      transition.current = null
    }
    last.current = { selected, reset, zoom, rotate }

    const body = bodies.find(item => item[0] === selected)
    if (!transition.current) return
    if (transition.current === 'destination' && body) {
      position(body, clock.current, target)
      eye.copy(target).add(offset)
    } else {
      target.set(0, 0, 0)
      eye.set(0, 20, 24)
    }
    elapsed.current += Math.min(delta, .05)
    const factor = reduced ? 1 : 1 - Math.exp(-5 * delta)
    controller.target.lerp(target, factor)
    camera.position.lerp(eye, factor)
    controller.update()
    if (reduced || elapsed.current > 1.1) transition.current = null
    else invalidate()
  }, -2)

  useFrame(({ camera, size }) => {
    const projected = projection.current
    camera.updateMatrixWorld()
    for (const body of bodies) {
      const label = labels.current.get(body[0])
      if (!label) continue
      position(body, clock.current, projected)
      projected.y += body[2] + .18
      projected.project(camera)
      const visible = Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1
        && projected.z > -1 && projected.z < 1
      label.style.visibility = visible ? 'visible' : 'hidden'
      if (visible) {
        label.style.left = `${(projected.x + 1) * size.width / 2}px`
        label.style.top = `${(1 - projected.y) * size.height / 2}px`
      }
    }
  })

  return <>
    <color attach="background" args={['#08070e']} />
    <ambientLight intensity={.58} />
    <pointLight color="#fff0d8" intensity={46} decay={1.15} />
    <directionalLight position={[2, 8, 6]} color="#f1e4ff" intensity={1.05} castShadow shadow-mapSize={[512, 512]} />
    <Stars radius={52} depth={22} count={900} factor={2} saturation={0} speed={0} />
    <mesh>
      <sphereGeometry args={[.77, 32, 22]} />
      <meshBasicMaterial color="#ffdbad" />
    </mesh>
    {bodies.filter(body => body[0] !== 'moon').map(body => <mesh key={body[0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[body[1] - .015, body[1] + .015, 96]} />
      <meshBasicMaterial color="#817399" transparent opacity={.29} side={2} />
    </mesh>)}
    {bodies.map(body => <Planet key={body[0]} body={body}
      destination={destinations.find(item => item.slug === body[0])}
      selected={selected === body[0]} onSelect={onSelect} clock={clock} />)}
    <OrbitControls ref={controls} enablePan={false} enableDamping={!reduced}
      minDistance={2.8} maxDistance={66} maxPolarAngle={Math.PI * .86} />
  </>
}

function ContextMonitor({ onUnavailable }: Pick<Props, 'onUnavailable'>) {
  const canvas = useThree(state => state.gl.domElement)
  useEffect(() => {
    canvas.addEventListener('webglcontextlost', onUnavailable, { once: true })
    return () => canvas.removeEventListener('webglcontextlost', onUnavailable)
  }, [canvas, onUnavailable])
  return null
}

export default function SolarSystem(props: Props) {
  const labels = useRef(new Map<string, HTMLSpanElement>())
  return <>
    <Canvas
      camera={{ position: [0, 20, 24], fov: 53, near: .1, far: 110 }}
      dpr={[1, 1.45]} shadows frameloop={props.paused ? 'demand' : 'always'}
      gl={{ alpha: false, antialias: true, powerPreference: 'low-power' }}
      fallback={<p>3D rendering is unavailable. Use the destination list.</p>}
    >
      <ContextMonitor onUnavailable={props.onUnavailable} />
      <System {...props} labels={labels} />
    </Canvas>
    <div className="de-planet-labels">
      {props.destinations.filter(item => bodies.some(body => body[0] === item.slug)).map(item =>
        <span key={item.slug}
          className={item.slug === props.selected ? 'de-planet-label de-planet-selected' : 'de-planet-label'}
          ref={label => {
            if (label) labels.current.set(item.slug, label)
            else labels.current.delete(item.slug)
          }}>
          {item.name}
        </span>,
      )}
    </div>
  </>
}
