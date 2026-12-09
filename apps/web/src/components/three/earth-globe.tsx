import { useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'

import {
  TextureLoader,
  SRGBColorSpace,
  type Mesh,
} from 'three'

import { EarthAtmosphere } from './earth-atmosphere'
import { EarthClouds } from './earth-clouds'

type EarthGlobeProps = {
  paused: boolean
}

const EARTH_ROTATION_DURATION = 600

export function EarthGlobe({
  paused,
}: EarthGlobeProps) {
  const earth = useRef<Mesh>(null)

  const [dayMap, nightMap] = useLoader(
    TextureLoader,
    [
      '/media/textures/earth/earth-day.jpg',
      '/media/textures/earth/earth-night.jpg',
    ]
  )

  useFrame((_, delta) => {
    if (!paused && earth.current) {
      earth.current.rotation.y +=
        (Math.PI * 2 / EARTH_ROTATION_DURATION) *
        Math.min(delta, 0.1)
    }
  })

  return (
    <group rotation={[0, 0, -0.4091]}>

      <mesh
        ref={earth}
        rotation={[0, -Math.PI / 2, 0]}
      >
        <sphereGeometry args={[2.7, 128, 128]} />

        <meshStandardMaterial
          map={dayMap}
          map-colorSpace={SRGBColorSpace}
          emissiveMap={nightMap}
          emissiveMap-colorSpace={SRGBColorSpace}
          emissive="#ffd4a0"
          emissiveIntensity={0.9}
          roughness={1}
          metalness={0}
        />
      </mesh>

      <EarthClouds paused={paused} />

      <EarthAtmosphere />

    </group>
  )
}