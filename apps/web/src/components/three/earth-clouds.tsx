import { useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { TextureLoader, type Mesh } from 'three'

type EarthCloudsProps = {
  paused: boolean
}

export function EarthClouds({
  paused,
}: EarthCloudsProps) {
  const clouds = useRef<Mesh>(null)

  const texture = useLoader(
    TextureLoader,
    '/media/textures/earth/earth-clouds.jpg'
  )

  useFrame((_, delta) => {
    if (!paused && clouds.current) {
      clouds.current.rotation.y +=
        (Math.PI * 2 / 590) * Math.min(delta, 0.1)
    }
  })

  return (
    <mesh ref={clouds} rotation={[0, -Math.PI / 2, 0]}>
      <sphereGeometry args={[2.715, 96, 96]} />

      <meshStandardMaterial
        color="#e2dcff"
        alphaMap={texture}
        transparent
        opacity={0.45}
        depthWrite={false}
        roughness={1}
      />
    </mesh>
  )
}