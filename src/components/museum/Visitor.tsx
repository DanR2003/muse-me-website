// The visitor: a stylized person built from simple shapes, seen from behind, with a procedural
// walk cycle. Faces -z at yaw 0.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

export type Motion = {
  pos: THREE.Vector3;
  yaw: number;
  walk: number; // 0 = standing, 1 = walking (blended)
  phase: number; // walk cycle phase
};

const COAT = "#3f5a78";
const TROUSERS = "#34373d";
const SKIN = "#d6a588";
const HAIR = "#2e2119";
const SHOES = "#151515";

export function Visitor({ motion }: { motion: Motion }) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const chest = useRef<THREE.Mesh>(null);
  const hipL = useRef<THREE.Group>(null);
  const hipR = useRef<THREE.Group>(null);
  const kneeL = useRef<THREE.Group>(null);
  const kneeR = useRef<THREE.Group>(null);
  const shL = useRef<THREE.Group>(null);
  const shR = useRef<THREE.Group>(null);
  const elL = useRef<THREE.Group>(null);
  const elR = useRef<THREE.Group>(null);
  const shadow = useMemo(makeShadowTexture, []);

  useFrame(({ clock }) => {
    const { walk: w, phase } = motion;
    const swing = Math.sin(phase) * 0.55 * w;
    root.current!.position.copy(motion.pos);
    root.current!.rotation.y = motion.yaw;
    body.current!.position.y = Math.abs(Math.sin(phase)) * 0.035 * w;
    body.current!.rotation.z = Math.sin(phase) * 0.025 * w;
    chest.current!.scale.y = 1 + Math.sin(clock.elapsedTime * 1.6) * 0.008 * (1 - w);
    hipL.current!.rotation.x = swing;
    hipR.current!.rotation.x = -swing;
    // knees bend while that leg swings forward
    kneeL.current!.rotation.x = -Math.max(0, Math.cos(phase)) * 0.75 * w;
    kneeR.current!.rotation.x = -Math.max(0, -Math.cos(phase)) * 0.75 * w;
    shL.current!.rotation.x = -swing * 0.8;
    shR.current!.rotation.x = swing * 0.8;
    elL.current!.rotation.x = 0.18 + 0.25 * w * Math.max(0, -Math.sin(phase));
    elR.current!.rotation.x = 0.18 + 0.25 * w * Math.max(0, Math.sin(phase));
  });

  const coat = <meshStandardMaterial color={COAT} roughness={0.8} />;
  const skin = <meshStandardMaterial color={SKIN} roughness={0.6} />;
  const trousers = <meshStandardMaterial color={TROUSERS} roughness={0.85} />;

  const arm = (
    side: 1 | -1,
    sh: React.RefObject<THREE.Group | null>,
    el: React.RefObject<THREE.Group | null>,
  ) => (
    <group ref={sh} position={[0.235 * side, 1.47, 0]} rotation-z={0.07 * side}>
      <mesh position-y={-0.16}>
        <capsuleGeometry args={[0.058, 0.22, 4, 10]} />
        {coat}
      </mesh>
      <group ref={el} position-y={-0.31}>
        <mesh position-y={-0.14}>
          <capsuleGeometry args={[0.05, 0.2, 4, 10]} />
          {coat}
        </mesh>
        <mesh position-y={-0.3}>
          <sphereGeometry args={[0.048, 12, 10]} />
          {skin}
        </mesh>
      </group>
    </group>
  );

  const leg = (
    side: 1 | -1,
    hip: React.RefObject<THREE.Group | null>,
    knee: React.RefObject<THREE.Group | null>,
  ) => (
    <group ref={hip} position={[0.1 * side, 0.95, 0]}>
      <mesh position-y={-0.22}>
        <capsuleGeometry args={[0.078, 0.3, 4, 10]} />
        {trousers}
      </mesh>
      <group ref={knee} position-y={-0.45}>
        <mesh position-y={-0.21}>
          <capsuleGeometry args={[0.066, 0.3, 4, 10]} />
          {trousers}
        </mesh>
        <mesh position={[0, -0.455, -0.045]}>
          <boxGeometry args={[0.1, 0.075, 0.25]} />
          <meshStandardMaterial color={SHOES} roughness={0.4} />
        </mesh>
      </group>
    </group>
  );

  return (
    <group ref={root}>
      {/* soft contact shadow */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.005}>
        <planeGeometry args={[1.1, 1.1]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} />
      </mesh>
      <group ref={body}>
        {/* coat: torso flaring slightly to the hips */}
        <mesh ref={chest} position-y={1.24} scale={[1.15, 1, 0.72]}>
          <capsuleGeometry args={[0.18, 0.36, 6, 16]} />
          {coat}
        </mesh>
        <mesh position-y={0.98} scale={[1, 1, 0.75]}>
          <cylinderGeometry args={[0.2, 0.23, 0.22, 16]} />
          {coat}
        </mesh>
        {/* collar, neck, head, hair */}
        <mesh position-y={1.56}>
          <cylinderGeometry args={[0.085, 0.11, 0.06, 14]} />
          {coat}
        </mesh>
        <mesh position-y={1.6}>
          <cylinderGeometry args={[0.048, 0.055, 0.09, 12]} />
          {skin}
        </mesh>
        <mesh position-y={1.74} scale={[0.88, 1.05, 0.95]}>
          <sphereGeometry args={[0.112, 20, 16]} />
          {skin}
        </mesh>
        <mesh position={[0, 1.765, 0.022]} scale={[0.93, 1.02, 0.95]}>
          <sphereGeometry args={[0.118, 20, 16]} />
          <meshStandardMaterial color={HAIR} roughness={0.9} />
        </mesh>
        {/* ears */}
        <mesh position={[0.098, 1.73, 0.0]}>
          <sphereGeometry args={[0.022, 8, 8]} />
          {skin}
        </mesh>
        <mesh position={[-0.098, 1.73, 0.0]}>
          <sphereGeometry args={[0.022, 8, 8]} />
          {skin}
        </mesh>
        {arm(1, shR, elR)}
        {arm(-1, shL, elL)}
        {leg(1, hipR, kneeR)}
        {leg(-1, hipL, kneeL)}
      </group>
    </group>
  );
}

function makeShadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(0,0,0,0.45)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
