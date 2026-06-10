import { memo } from 'react'

// Visual anchor for the galaxy — not a stock, no data type.
// Radius 1.5 is ~2.5× a large-cap star (0.6).
function GalacticCore() {
  return (
    <mesh position={[0, 0, 0]}>
      <sphereGeometry args={[1.5, 24, 24]} />
      <meshStandardMaterial
        color="#ffffff"
        emissive="#ffc96e"
        emissiveIntensity={1.2}
        roughness={0.3}
        metalness={0.1}
      />
    </mesh>
  )
}

export default memo(GalacticCore)
