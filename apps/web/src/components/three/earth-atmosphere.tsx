import { AdditiveBlending, BackSide, Color } from 'three'

export function EarthAtmosphere() {
  return (
    <mesh scale={1.018}>
      <sphereGeometry args={[2.72, 128, 128]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        side={BackSide}
        blending={AdditiveBlending}
        uniforms={{
          glowColor: { value: new Color('#f8fbff') },
        }}
        vertexShader={`
          varying vec3 vNormal;
          varying vec3 vViewDir;

          void main() {
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPosition.xyz);
            gl_Position = projectionMatrix * mvPosition;
          }
        `}
        fragmentShader={`
          uniform vec3 glowColor;
          varying vec3 vNormal;
          varying vec3 vViewDir;

          void main() {
            float rim = 1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);

            rim = pow(rim, 4.2);

            float alpha = rim * 0.58;

            gl_FragColor = vec4(glowColor, alpha);
          }
        `}
      />
    </mesh>
  )
}