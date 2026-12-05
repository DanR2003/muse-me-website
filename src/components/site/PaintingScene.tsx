// The Starry Night as an object: a stretched canvas you can turn around. Scroll moves it between
// five poses (front, back, its label, raking light, the village) that match the questions beside it.
// Loaded only in the browser; the page shows a flat picture until it is ready.
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import starry from "@/assets/art-starry-night.jpg";

// 73.7 × 92.1 cm, at two scene units per metre, on a stretcher about 2.5 cm deep.
const W = 1.842;
const H = 1.474;
const D = 0.05;
const TAU = Math.PI * 2;

type Pose = { ry: number; rx: number; x: number; y: number; z: number; rake: number };

// One pose per block of text. x and y move a spot of the painting to the middle (the village).
const POSES: Pose[] = [
  { ry: -0.34, rx: 0.05, x: 0, y: 0, z: 0, rake: 0 },
  { ry: Math.PI + 0.3, rx: 0.04, x: 0, y: 0, z: 0.25, rake: 0 },
  // Close to the label on the back (seen from behind, it sits lower left).
  { ry: Math.PI + 0.12, rx: 0.02, x: 0.44, y: 0.3, z: 1.35, rake: 0 },
  { ry: TAU - 1.1, rx: 0.08, x: 0, y: 0, z: 0.75, rake: 1 },
  { ry: TAU, rx: 0, x: -0.24, y: 0.3, z: 1.45, rake: 0.25 },
];

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function poseAt(p: number): Pose {
  const i = Math.min(POSES.length - 2, Math.max(0, Math.floor(p)));
  const t = smooth(0.2, 0.85, p - i);
  const a = POSES[i]!;
  const b = POSES[i + 1]!;
  const mix = (k: keyof Pose) => a[k] + (b[k] - a[k]) * t;
  return { ry: mix("ry"), rx: mix("rx"), x: mix("x"), y: mix("y"), z: mix("z"), rake: mix("rake") };
}

// Unprimed linen: a warm weave, drawn once.
function makeLinen(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#c9b48f";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 2) {
    g.fillStyle = `rgba(90,70,40,${0.05 + Math.random() * 0.09})`;
    g.fillRect(0, i, 256, 1);
    g.fillStyle = `rgba(255,245,220,${0.04 + Math.random() * 0.07})`;
    g.fillRect(i, 0, 1, 256);
  }
  for (let n = 0; n < 900; n++) {
    g.fillStyle = `rgba(80,60,35,${Math.random() * 0.12})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// The catalogue label on the back, typed.
function makeLabel(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 520;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const draw = () => {
    const g = c.getContext("2d")!;
    g.fillStyle = "#efe6d2";
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = "rgba(60,45,30,.55)";
    g.lineWidth = 3;
    g.strokeRect(22, 22, c.width - 44, c.height - 44);
    g.fillStyle = "#2a2219";
    g.font = "700 50px 'Courier New', Courier, monospace";
    g.fillText("VINCENT VAN GOGH", 70, 128);
    g.font = "italic 600 58px Fraunces, Georgia, serif";
    g.fillText("The Starry Night", 70, 222);
    g.font = "500 38px 'Courier New', Courier, monospace";
    g.fillText("Saint-Rémy-de-Provence, June 1889", 70, 318);
    g.fillText("Oil on canvas", 70, 378);
    g.fillText("73.7 × 92.1 cm", 70, 438);
    t.needsUpdate = true;
  };
  draw();
  // Redraw once the display font has loaded, so the title is set in it.
  document.fonts?.ready.then(draw).catch(() => {});
  return t;
}

function Painting({
  progress,
  pointer,
  still,
}: {
  progress: MutableRefObject<number>;
  pointer: MutableRefObject<{ x: number; y: number }>;
  still: boolean;
}) {
  const { gl, size, camera } = useThree();
  const art = useLoader(THREE.TextureLoader, starry);
  const group = useRef<THREE.Group>(null);
  const rake = useRef<THREE.DirectionalLight>(null);
  const current = useRef<Pose>({ ...POSES[0]! });

  const { materials, wood, back } = useMemo(() => {
    art.colorSpace = THREE.SRGBColorSpace;
    art.anisotropy = gl.capabilities.getMaxAnisotropy();
    const linen = makeLinen();
    const edge = linen.clone();
    edge.repeat.set(4, 0.25);
    const backLinen = linen.clone();
    backLinen.repeat.set(4, 3.2);
    const side = new THREE.MeshStandardMaterial({ map: edge, roughness: 0.95 });
    // The paint: its own light and dark values become the relief a raking light picks out.
    const front = new THREE.MeshStandardMaterial({
      map: art,
      bumpMap: art,
      bumpScale: 4,
      roughness: 0.55,
    });
    const rear = new THREE.MeshStandardMaterial({ map: backLinen, roughness: 1 });
    return {
      materials: [side, side, side, side, front, rear],
      wood: new THREE.MeshStandardMaterial({ color: "#a7845a", roughness: 0.8 }),
      back: new THREE.MeshStandardMaterial({ map: makeLabel(), roughness: 0.9 }),
    };
  }, [art, gl]);

  // Where the painting sits: to the right of the text on wide screens, in its own area on phones.
  const layout = useMemo(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const visH = 2 * cam.position.z * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const visW = visH * (size.width / size.height);
    if (size.width >= 1024) {
      const s = Math.min(1.2, (visW * 0.4) / W, (visH * 0.56) / H);
      return { x: visW * 0.21, y: 0, s };
    }
    // Phones: the painting has the top of the screen to itself, below the header.
    const s = Math.min((visW * 0.8) / W, (visH * 0.66) / H);
    return { x: 0, y: -visH * 0.09, s };
  }, [camera, size]);

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const target = poseAt(progress.current);
    const k = still ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 5);
    const c = current.current;
    for (const key of Object.keys(c) as (keyof Pose)[]) c[key] += (target[key] - c[key]) * k;

    // In the opening view the painting follows the pointer a little and drifts.
    const hero = Math.max(0, 1 - progress.current) * (still ? 0 : 1);
    const t = state.clock.elapsedTime;
    g.rotation.set(
      c.rx - pointer.current.y * 0.12 * hero,
      c.ry + pointer.current.x * 0.18 * hero,
      0,
    );
    g.scale.setScalar(layout.s);
    // Coming closer, the painting keeps its place on screen; x and y then bring a spot of it
    // (in its own units, scaled with it) to that place: the village, in the last pose.
    const persp = (6 - c.z) / 6;
    const push = 1 + 0.2 * smooth(0.8, 1.45, c.z);
    g.position.set(
      layout.x * persp * push + c.x * layout.s,
      layout.y * persp + c.y * layout.s + Math.sin(t * 0.6) * 0.02 * hero,
      c.z,
    );
    if (rake.current) rake.current.intensity = 0.2 + c.rake * 3.2;
  });

  return (
    <>
      <ambientLight intensity={0.35} />
      <spotLight
        position={[1.2, 3.6, 5]}
        angle={0.55}
        penumbra={0.9}
        intensity={42}
        color="#fff0d8"
      />
      <directionalLight ref={rake} position={[-5, 0.4, 0.5]} color="#ffe2bd" intensity={0.2} />
      <directionalLight position={[2, -1, -4]} intensity={0.6} color="#f3e6d2" />
      <group ref={group}>
        <mesh material={materials}>
          <boxGeometry args={[W, H, D]} />
        </mesh>
        {/* The stretcher: four bars and a centre brace, behind the canvas. */}
        <group position={[0, 0, -D / 2 - 0.02]}>
          <mesh material={wood} position={[0, H / 2 - 0.04, 0]}>
            <boxGeometry args={[W - 0.01, 0.08, 0.04]} />
          </mesh>
          <mesh material={wood} position={[0, -H / 2 + 0.04, 0]}>
            <boxGeometry args={[W - 0.01, 0.08, 0.04]} />
          </mesh>
          <mesh material={wood} position={[W / 2 - 0.04, 0, 0]}>
            <boxGeometry args={[0.08, H - 0.17, 0.04]} />
          </mesh>
          <mesh material={wood} position={[-W / 2 + 0.04, 0, 0]}>
            <boxGeometry args={[0.08, H - 0.17, 0.04]} />
          </mesh>
          <mesh material={wood} position={[0, 0, 0.002]}>
            <boxGeometry args={[0.07, H - 0.17, 0.034]} />
          </mesh>
        </group>
        {/* The label, on the linen between the bars (seen from behind, so on the left there). */}
        <mesh
          material={back}
          position={[W / 4 + 0.02, -H / 4 + 0.02, -D / 2 - 0.002]}
          rotation={[0, Math.PI, 0.015]}
        >
          <planeGeometry args={[0.66, 0.335]} />
        </mesh>
      </group>
    </>
  );
}

export default function PaintingScene({
  progress,
  active,
  still,
}: {
  progress: MutableRefObject<number>;
  active: boolean;
  still: boolean;
}) {
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={[1, 1.75]}
      camera={{ fov: 32, position: [0, 0, 6] }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      className="!absolute inset-0"
    >
      <Painting progress={progress} pointer={pointer} still={still} />
    </Canvas>
  );
}
