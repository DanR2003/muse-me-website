// The 3D gallery: a closed room with one painting on the left, back and right walls, and the
// visitor (seen from behind) who walks to whichever painting is chosen.
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Hanging, Wall } from "@/lib/museum";
import { Visitor, type Motion } from "./Visitor";

// A long, narrow gallery made for phones held upright: from the entrance all three works are in
// view (small, so they invite walking up to them) even with a portrait screen's narrow field of view.
const HALF_W = 3.5;
const HALF_D = 12;
const HEIGHT = 5;
const HANG_Y = 1.75;
const STAND_DIST = 3; // how far from a painting the visitor stops
const START = new THREE.Vector3(0, 0, 6);
const WALK_SPEED = 9; // m/s (brisk, because the room is big)
const TURN_SPEED = 5; // rad/s
const ZOOM_SECONDS = 1.1; // camera glide into the painting before the artwork view opens

type Spot = { pos: THREE.Vector3; normal: THREE.Vector3; rotY: number };
const SPOTS: Record<Wall, Spot> = {
  center: {
    pos: new THREE.Vector3(0, HANG_Y, -HALF_D + 0.02),
    normal: new THREE.Vector3(0, 0, 1),
    rotY: 0,
  },
  left: {
    pos: new THREE.Vector3(-HALF_W + 0.02, HANG_Y, -4),
    normal: new THREE.Vector3(1, 0, 0),
    rotY: Math.PI / 2,
  },
  right: {
    pos: new THREE.Vector3(HALF_W - 0.02, HANG_Y, -4),
    normal: new THREE.Vector3(-1, 0, 0),
    rotY: -Math.PI / 2,
  },
};

// "start" is where the visitor entered; they walk back there after leaving a painting.
export type Destination = Wall | "start";

function standPoint(dest: Destination) {
  if (dest === "start") return START.clone();
  const s = SPOTS[dest];
  return new THREE.Vector3(s.pos.x, 0, s.pos.z).addScaledVector(s.normal, STAND_DIST);
}

// Yaw that makes the visitor (who faces -z at yaw 0) look along direction (dx, dz).
const yawFor = (dx: number, dz: number) => Math.atan2(-dx, -dz);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export type MuseumSceneProps = {
  hangings: Hanging[];
  destination: Destination | null; // where the visitor should go (null = stay)
  onSelect: (wall: Wall) => void; // a painting was tapped
  onArrive: (wall: Wall) => void; // reached the painting and the camera has glided in
  onHome: () => void; // walked back to the starting spot
  paused: boolean; // stop rendering while the artwork view covers the scene
  intro: boolean; // pan around the room once to show all three works
};

export default function MuseumScene(props: MuseumSceneProps) {
  return (
    <Canvas
      className="settle"
      dpr={[1, 2]}
      frameloop={props.paused ? "never" : "always"}
      camera={{ fov: 60, near: 0.1, far: 80, position: [0, 2.4, START.z + 3.6] }}
      style={{ touchAction: "none" }}
    >
      <color attach="background" args={["#1d1916"]} />
      <Suspense fallback={null}>
        <Gallery {...props} />
      </Suspense>
    </Canvas>
  );
}

function Gallery({ hangings, destination, onSelect, onArrive, onHome, intro }: MuseumSceneProps) {
  const motion = useRef<Motion>({ pos: START.clone(), yaw: 0, walk: 0, phase: 0 }).current;
  // faceYaw: where the visitor wants to face while standing (set by dragging; can go all the way round).
  // lookYaw: extra camera orbit around the visitor, only used by the intro pan.
  const state = useRef({
    arrived: false,
    zoom: 0,
    notified: false,
    walking: false,
    faceYaw: 0,
    lookYaw: 0,
    dragging: false,
    introT: intro ? 0 : -1,
  }).current;
  const camLook = useRef(new THREE.Vector3(0, 1.4, -2)).current;
  const { camera, size, gl } = useThree();

  // New destination: start walking.
  useEffect(() => {
    state.arrived = false;
    state.zoom = 0;
    state.notified = false;
  }, [destination, state]);

  // Portrait screens see much less of the room sideways, so widen the view a little there.
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = size.width < size.height ? 72 : 58;
    cam.updateProjectionMatrix();
  }, [camera, size]);

  // Drag horizontally to turn the visitor around (a full 360°); the camera stays behind them.
  useEffect(() => {
    const el = gl.domElement;
    let lastX = 0;
    const down = (e: PointerEvent) => {
      state.dragging = true;
      lastX = e.clientX;
      if (state.introT >= 0 || state.lookYaw !== 0) {
        // Take over from the intro pan: face wherever the camera is looking now.
        state.introT = -1;
        if (!state.walking) state.faceYaw += state.lookYaw;
        state.lookYaw = 0;
      }
    };
    const move = (e: PointerEvent) => {
      if (!state.dragging) return;
      if (!state.walking) state.faceYaw += (e.clientX - lastX) * 0.006;
      lastX = e.clientX;
    };
    const up = () => {
      state.dragging = false;
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [gl, state]);

  const tmp = useMemo(
    () => ({ goal: new THREE.Vector3(), look: new THREE.Vector3(), off: new THREE.Vector3() }),
    [],
  );

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);

    // --- Visitor movement ---
    let moving = false;
    if (destination && !state.arrived) {
      const target = standPoint(destination);
      const dx = target.x - motion.pos.x;
      const dz = target.z - motion.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.03) {
        const diff = wrap(yawFor(dx, dz) - motion.yaw);
        motion.yaw += THREE.MathUtils.clamp(diff, -TURN_SPEED * dt, TURN_SPEED * dt);
        if (Math.abs(diff) < 0.8) {
          const step = Math.min(dist, WALK_SPEED * dt);
          motion.pos.x += (dx / dist) * step;
          motion.pos.z += (dz / dist) * step;
          moving = true;
        }
      } else {
        // At the spot: turn to face the painting (or, back at the start, the back wall).
        const n = destination === "start" ? SPOTS.center.normal : SPOTS[destination].normal;
        const diff = wrap(yawFor(-n.x, -n.z) - motion.yaw);
        motion.yaw += THREE.MathUtils.clamp(diff, -TURN_SPEED * dt, TURN_SPEED * dt);
        if (Math.abs(diff) < 0.02) state.arrived = true;
      }
    }
    state.walking = destination !== null;
    let turning = false;
    if (state.walking) {
      state.faceYaw = motion.yaw;
    } else {
      // Standing: turn on the spot towards where the visitor has been dragged to face.
      const diff = wrap(state.faceYaw - motion.yaw);
      motion.yaw += THREE.MathUtils.clamp(diff, -TURN_SPEED * 1.4 * dt, TURN_SPEED * 1.4 * dt);
      turning = Math.abs(diff) > 0.05;
    }
    motion.walk = THREE.MathUtils.damp(motion.walk, moving ? 1 : turning ? 0.35 : 0, 8, dt);
    motion.phase += dt * 7.5 * motion.walk;

    // --- Look-around: an intro pan, user drags, and easing back while walking ---
    if (state.introT >= 0) {
      state.introT += dt;
      const t = state.introT;
      // a glance left, hold, right, hold, back to center over ~7 s
      const keys = [
        [0, 0],
        [1.4, 0.45],
        [2.6, 0.45],
        [4.4, -0.45],
        [5.6, -0.45],
        [7.0, 0],
      ] as const;
      let yaw = 0;
      for (let i = 1; i < keys.length; i++) {
        const [t0, y0] = keys[i - 1]!;
        const [t1, y1] = keys[i]!;
        if (t <= t1) {
          const s = THREE.MathUtils.smoothstep(t, t0, t1);
          yaw = y0 + (y1 - y0) * s;
          break;
        }
      }
      state.lookYaw = yaw;
      if (t > keys[keys.length - 1]![0]) state.introT = -1;
    }
    if (destination && !state.dragging)
      state.lookYaw = THREE.MathUtils.damp(state.lookYaw, 0, 3, dt);

    // --- Camera ---
    const zooming = destination !== null && destination !== "start" && state.arrived;
    if (zooming) state.zoom += dt;
    const k = 1 - Math.exp(-dt * (zooming ? 2.2 : 3));
    if (zooming) {
      const s = SPOTS[destination as Wall];
      tmp.goal.copy(s.pos).addScaledVector(s.normal, 1.3);
      tmp.look.copy(s.pos);
    } else {
      // While standing, follow the direction being turned to (not the body) so dragging feels immediate.
      const yaw = (state.walking ? motion.yaw : state.faceYaw) + state.lookYaw;
      tmp.off.set(0, 2.25, 3.4).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
      tmp.goal.copy(motion.pos).add(tmp.off);
      tmp.off.set(0, 1.35, -3.2).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
      tmp.look.copy(motion.pos).add(tmp.off);
    }
    tmp.goal.x = THREE.MathUtils.clamp(tmp.goal.x, -HALF_W + 0.3, HALF_W - 0.3);
    tmp.goal.z = THREE.MathUtils.clamp(tmp.goal.z, -HALF_D + 0.3, HALF_D - 0.3);
    camera.position.lerp(tmp.goal, k);
    camLook.lerp(tmp.look, k);
    camera.lookAt(camLook);

    if (destination === "start" && state.arrived && !state.notified) {
      state.notified = true;
      onHome();
    }
    if (zooming && !state.notified && state.zoom > ZOOM_SECONDS) {
      state.notified = true;
      onArrive(destination as Wall);
    }
  });

  return (
    <>
      <hemisphereLight args={["#fff6e8", "#6b5a48", 1.1]} />
      <ambientLight intensity={0.25} />
      <Room />
      {hangings.map((h) => (
        <group key={h.wall}>
          <Painting hanging={h} onSelect={onSelect} />
          <PaintingLight wall={h.wall} />
        </group>
      ))}
      <Visitor motion={motion} />
    </>
  );
}

function Painting({ hanging, onSelect }: { hanging: Hanging; onSelect: (w: Wall) => void }) {
  const tex = useTexture(hanging.art.image);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const img = tex.image as { width: number; height: number };
  const aspect = img.width / img.height;
  const maxW = aspect > 3 ? 5.2 : 3.1;
  const w = Math.min(maxW, 2.3 * aspect);
  const h = w / aspect;
  const s = SPOTS[hanging.wall];
  const [hover, setHover] = useState(false);
  useEffect(() => {
    document.body.style.cursor = hover ? "pointer" : "";
  }, [hover]);
  useEffect(
    () => () => {
      document.body.style.cursor = "";
    },
    [],
  );

  const select = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 8) return; // that was a drag to look around, not a tap
    onSelect(hanging.wall);
  };

  return (
    <group
      position={s.pos}
      rotation-y={s.rotY}
      onClick={select}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
      }}
      onPointerOut={() => setHover(false)}
    >
      {/* invisible, generous tap target (thin works like Water Lilies are hard to hit on a phone) */}
      <mesh position-z={0.1}>
        <planeGeometry args={[w + 1, Math.max(h + 1, 2)]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {/* soft halo when hovered */}
      <mesh position-z={0.005} visible={hover}>
        <planeGeometry args={[w + 0.55, h + 0.55]} />
        <meshBasicMaterial color="#f3c58f" transparent opacity={0.2} />
      </mesh>
      <mesh position-z={0.04}>
        <boxGeometry args={[w + 0.18, h + 0.18, 0.08]} />
        <meshStandardMaterial color="#2a2018" roughness={0.55} metalness={0.1} />
      </mesh>
      <mesh position-z={0.081}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={tex} roughness={0.8} />
      </mesh>
    </group>
  );
}

// A ceiling spotlight aimed at each painting.
function PaintingLight({ wall }: { wall: Wall }) {
  const s = SPOTS[wall];
  const light = useMemo(() => new THREE.SpotLight("#ffe9cc", 28, 10, 0.55, 0.65, 1.4), []);
  const pos = useMemo(
    () =>
      s.pos
        .clone()
        .addScaledVector(s.normal, 2.2)
        .setY(HEIGHT - 0.15),
    [s],
  );
  return (
    <>
      <primitive object={light} position={pos} />
      <primitive object={light.target} position={s.pos} />
    </>
  );
}

function Room() {
  const floorTex = useMemo(makeFloorTexture, []);
  const wall = "#ece5d9";
  const base = "#cbbfae";
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[HALF_W * 2, HALF_D * 2]} />
        <meshStandardMaterial map={floorTex} roughness={0.75} />
      </mesh>
      <mesh position={[0, HEIGHT, 0]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[HALF_W * 2, HALF_D * 2]} />
        <meshStandardMaterial color="#f4f1ec" emissive="#e9e3d8" emissiveIntensity={0.55} />
      </mesh>
      {/* back, front, left, right walls */}
      {(
        [
          [[0, HEIGHT / 2, -HALF_D], 0, HALF_W * 2],
          [[0, HEIGHT / 2, HALF_D], Math.PI, HALF_W * 2],
          [[-HALF_W, HEIGHT / 2, 0], Math.PI / 2, HALF_D * 2],
          [[HALF_W, HEIGHT / 2, 0], -Math.PI / 2, HALF_D * 2],
        ] as const
      ).map(([p, r, len], i) => (
        <group key={i} position={p} rotation-y={r}>
          <mesh>
            <planeGeometry args={[len, HEIGHT]} />
            <meshStandardMaterial color={wall} roughness={0.95} />
          </mesh>
          <mesh position={[0, -HEIGHT / 2 + 0.07, 0.015]}>
            <boxGeometry args={[len, 0.14, 0.03]} />
            <meshStandardMaterial color={base} />
          </mesh>
        </group>
      ))}
      {/* ceiling light panels */}
      {[-9, -6, -3, 0, 3, 6, 9].flatMap((z) =>
        [0].map((x) => (
          <mesh key={`${x},${z}`} position={[x, HEIGHT - 0.01, z]} rotation-x={Math.PI / 2}>
            <planeGeometry args={[1.4, 2]} />
            <meshBasicMaterial color="#fffaf0" />
          </mesh>
        )),
      )}
      {[-7, 0, 7].map((z) => (
        <pointLight
          key={z}
          position={[0, HEIGHT - 0.4, z]}
          intensity={14}
          distance={18}
          decay={1.4}
          color="#fff3e2"
        />
      ))}
    </group>
  );
}

// Light oak planks, drawn once into a canvas.
function makeFloorTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const g = c.getContext("2d")!;
  const rows = 8;
  const h = c.height / rows;
  for (let r = 0; r < rows; r++) {
    let x = -Math.random() * 300;
    while (x < c.width) {
      const len = 300 + Math.random() * 350;
      const l = 62 + Math.random() * 8;
      g.fillStyle = `hsl(32, 38%, ${l}%)`;
      g.fillRect(x, r * h, len, h);
      g.globalAlpha = 0.08;
      for (let k = 0; k < 6; k++) {
        g.fillStyle = Math.random() > 0.5 ? "#5a3d22" : "#ffffff";
        g.fillRect(x, r * h + Math.random() * h, len, 1 + Math.random() * 2);
      }
      g.globalAlpha = 1;
      g.fillStyle = "rgba(60,40,20,0.45)";
      g.fillRect(x, r * h, 2, h);
      x += len;
    }
    g.fillStyle = "rgba(60,40,20,0.5)";
    g.fillRect(0, r * h, c.width, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(HALF_W, HALF_D); // about one tile per 2 m, as before
  tex.anisotropy = 8;
  return tex;
}
