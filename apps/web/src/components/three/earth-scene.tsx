import { Canvas } from '@react-three/fiber'
import { Stars } from '@react-three/drei'

import { EarthGlobe } from './earth-globe'

type EarthSceneProps = {
  paused: boolean
  maxDpr: number
}

export function EarthScene({
  paused,
  maxDpr,
}: EarthSceneProps) {
  return (
    <Canvas
      dpr={[1, maxDpr]}
      frameloop={paused ? 'demand' : 'always'}
      camera={{
        position: [0, 0, 12],
        fov: 36,
      }}
      gl={{
        antialias: true,
        alpha: true,
      }}
    >
      {/* Deep space background */}

      <color
        attach="background"
        args={['#030208']}
      />

      {/* Ambient illumination */}

      <ambientLight intensity={0.18} />

      {/* Primary sunlight */}

      <directionalLight
        position={[-3, 6, -2]}
        color="#ffffff"
        intensity={3.5}
      />

      {/* Soft secondary illumination */}

      <directionalLight
        position={[4, 1, 5]}
        color="#dce5ff"
        intensity={0.35}
      />

      {/* Stationary background stars */}

      <Stars
        radius={60}
        depth={20}
        count={2500}
        factor={2}
        saturation={0}
        fade
        speed={0}
      />

      {/* Cinematic close-up Earth */}

      <group
        position={[5.2, -3.2, 0]}
        scale={2.4}
      >
        <EarthGlobe paused={paused} />
      </group>

    </Canvas>
  )
}

export default EarthScene