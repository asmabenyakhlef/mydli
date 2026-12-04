import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Person, walkPose, idlePose } from './People.jsx';

// The front half of the gallery (seen when the camera turns round) and the
// things that move: walking visitors, a rover whose mast scans the room, a
// hanging Mars globe, a guard, an info kiosk and dust in the light.

const BRASS = '#C9A25C';
const STONE = '#ECE7DC';

// ── visitors ────────────────────────────────────────────────────────────
const WALKERS = [
  { look: { shirt: '#3F6FB5', pants: '#2B2B33', skin: '#E2B48C', hair: '#4A3020', shoes: '#EDEAE4' }, speed: 0.11, phase: 0, h: 1 },
  { look: { shirt: '#B5523F', pants: '#1F2E4A', skin: '#8D5A3B', hair: '#151210', shoes: '#6B4A30', build: 'f', hairStyle: 'long', bag: '#5A3A24' }, speed: 0.085, phase: 2.1, h: 0.95 },
  { look: { shirt: '#4C9A6A', pants: '#24242A', skin: '#F0C8A4', hair: '#B9A07A', shoes: '#3A3330', hairStyle: 'short' }, speed: 0.1, phase: 4.0, h: 1.03 },
  { look: { shirt: '#D9B44A', pants: '#2F4858', skin: '#C08A62', hair: '#2A1C14', shoes: '#E07A3C', build: 'child', outfit: 'shorts' }, speed: 0.07, phase: 5.2, h: 0.74 },
];
// Loop through the front half of the room, clear of the vault’s barrier.
const PATH = { cx: 0, cz: 6.3, rx: 5.6, rz: 2.2 };
const STRIDE = 0.62; // metres per step for an adult

function Walker({ look, speed, phase, h }) {
  const root = useRef();
  const rig = useRef({});
  const st = useRef({ a: phase, pause: 0, nextStop: 6 + phase * 3, gait: phase, blend: 1 });
  useFrame(({ clock }, dt) => {
    const s = st.current;
    const t = clock.elapsedTime;
    let walking = true;
    if (s.pause > 0) {
      s.pause -= dt;
      walking = false;
    } else if (t > s.nextStop) {
      s.pause = 3 + ((phase * 7) % 4); // stop to look at something
      s.nextStop = t + 10 + ((phase * 13) % 9);
    }
    if (walking) s.a += speed * dt;
    // gait cycle follows the distance actually covered, so feet do not slide
    const v = Math.hypot(Math.sin(s.a) * PATH.rx, Math.cos(s.a) * PATH.rz) * speed;
    if (walking) s.gait += (v * dt / (STRIDE * h)) * Math.PI;
    s.blend += ((walking ? 1 : 0) - s.blend) * Math.min(1, dt * 5);
    const x = PATH.cx + Math.cos(s.a) * PATH.rx;
    const z = PATH.cz + Math.sin(s.a) * PATH.rz;
    const g = root.current;
    g.position.set(x, Math.abs(Math.cos(s.gait)) * 0.025 * h * s.blend, z);
    // face the walking direction, or the vault while paused
    const target = walking
      ? Math.atan2(-Math.sin(s.a) * PATH.rx, Math.cos(s.a) * PATH.rz)
      : Math.atan2(-x, -z);
    const diff = THREE.MathUtils.euclideanModulo(target - g.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
    g.rotation.y += diff * Math.min(1, dt * (walking ? 8 : 2));
    if (s.blend > 0.05) walkPose(rig.current, s.gait, s.blend);
    else idlePose(rig.current, t, phase, 'down');
    if (rig.current.head) rig.current.head.rotation.x = walking ? 0 : -0.08; // looks up at the vault
  });
  return (
    <group ref={root}>
      <Person rig={rig} {...look} h={h} />
    </group>
  );
}

// A visitor standing in front of an exhibit, shifting weight from time to time.
function Looker({ position, rotation, look, arms = 'behind', seed = 0 }) {
  const rig = useRef({});
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    idlePose(rig.current, t, seed, arms);
    if (rig.current.head) {
      rig.current.head.rotation.y = Math.sin(t * 0.3 + seed) * 0.25;
      rig.current.head.rotation.x = -0.06;
    }
  });
  return (
    <group position={position} rotation={rotation}>
      <Person rig={rig} {...look} />
    </group>
  );
}

function Guard({ position }) {
  const rig = useRef({});
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    idlePose(rig.current, t, 1.3, 'front');
    // scans the room slowly
    if (rig.current.head) rig.current.head.rotation.y = Math.sin(t * 0.35) * 0.8;
  });
  return (
    <group position={position} rotation={[0, Math.PI, 0]}>
      <Person rig={rig} shirt="#1D2B4A" pants="#141A2A" skin="#B98463" shoes="#0E0E10" outfit="guard" h={1.05} />
    </group>
  );
}

// ── exhibits ────────────────────────────────────────────────────────────
function Rover({ position, rotation }) {
  const mast = useRef();
  const eye = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    mast.current.rotation.y = Math.sin(t * 0.4) * 1.1;
    eye.current.emissiveIntensity = 0.6 + Math.abs(Math.sin(t * 2)) * 1.4;
  });
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0.2, 0]} receiveShadow castShadow>
        <boxGeometry args={[2.6, 0.4, 1.8]} />
        <meshStandardMaterial color={STONE} roughness={0.5} />
      </mesh>
      {/* a patch of Martian ground */}
      <mesh position={[0, 0.41, 0]} receiveShadow>
        <boxGeometry args={[2.4, 0.02, 1.6]} />
        <meshStandardMaterial color="#9A4A26" roughness={1} />
      </mesh>
      <group position={[0, 0.42, 0]} scale={0.8}>
        <mesh position={[0, 0.55, 0]} castShadow>
          <boxGeometry args={[1.3, 0.35, 0.8]} />
          <meshStandardMaterial color="#D9D4C6" metalness={0.3} roughness={0.5} />
        </mesh>
        <mesh position={[-0.1, 0.75, 0]} castShadow>
          <boxGeometry args={[1.5, 0.04, 1]} />
          <meshStandardMaterial color="#1E2A52" metalness={0.6} roughness={0.3} />
        </mesh>
        {[-0.55, 0, 0.55].flatMap((x) => [-0.5, 0.5].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 0.2, z]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.18, 0.18, 0.14, 18]} />
            <meshStandardMaterial color="#2B2B30" roughness={0.9} />
          </mesh>
        )))}
        <group ref={mast} position={[0.45, 0.75, 0.2]}>
          <mesh position={[0, 0.35, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 0.7, 10]} />
            <meshStandardMaterial color="#B8B2A4" metalness={0.5} />
          </mesh>
          <mesh position={[0, 0.75, 0]}>
            <boxGeometry args={[0.22, 0.14, 0.14]} />
            <meshStandardMaterial color="#D9D4C6" />
          </mesh>
          <mesh position={[0.12, 0.75, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.035, 0.035, 0.03, 12]} />
            <meshStandardMaterial ref={eye} color="#3FC1C9" emissive="#3FC1C9" emissiveIntensity={1} />
          </mesh>
        </group>
        <mesh position={[-0.5, 0.95, -0.25]} rotation={[0.3, 0, 0]}>
          <cylinderGeometry args={[0.18, 0.02, 0.08, 20]} />
          <meshStandardMaterial color="#E8E4DA" metalness={0.4} />
        </mesh>
      </group>
    </group>
  );
}

function Astronaut({ position, rotation }) {
  const visor = useRef();
  useFrame(({ clock }) => {
    visor.current.emissiveIntensity = 0.15 + Math.sin(clock.elapsedTime * 1.3) * 0.08;
  });
  const suit = '#EDEDEF';
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.7, 0.75, 0.5, 32]} />
        <meshStandardMaterial color={STONE} roughness={0.5} />
      </mesh>
      <group position={[0, 0.5, 0]}>
        {[-0.14, 0.14].map((x) => (
          <mesh key={x} position={[x, 0.45, 0]} castShadow>
            <capsuleGeometry args={[0.11, 0.6, 4, 12]} />
            <meshStandardMaterial color={suit} roughness={0.7} />
          </mesh>
        ))}
        <mesh position={[0, 1.25, 0]} castShadow>
          <capsuleGeometry args={[0.28, 0.55, 4, 16]} />
          <meshStandardMaterial color={suit} roughness={0.7} />
        </mesh>
        <mesh position={[0, 1.3, -0.3]} castShadow>
          <boxGeometry args={[0.5, 0.6, 0.22]} />
          <meshStandardMaterial color="#D6D6DA" roughness={0.6} />
        </mesh>
        {[-0.37, 0.37].map((x) => (
          <mesh key={x} position={[x, 1.2, 0]} rotation={[0, 0, x > 0 ? 0.15 : -0.15]} castShadow>
            <capsuleGeometry args={[0.09, 0.55, 4, 12]} />
            <meshStandardMaterial color={suit} roughness={0.7} />
          </mesh>
        ))}
        <mesh position={[0, 1.88, 0]} castShadow>
          <sphereGeometry args={[0.24, 24, 18]} />
          <meshStandardMaterial color={suit} roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.88, 0.06]}>
          <sphereGeometry args={[0.2, 24, 18, -Math.PI / 2.6, Math.PI / 1.3, Math.PI / 3.2, Math.PI / 2.6]} />
          <meshStandardMaterial ref={visor} color={BRASS} metalness={1} roughness={0.08} emissive="#E0763C" emissiveIntensity={0.15} />
        </mesh>
        {/* mission patch */}
        <mesh position={[0.15, 1.4, 0.28]}>
          <circleGeometry args={[0.06, 20]} />
          <meshStandardMaterial color="#E0763C" emissive="#E0763C" emissiveIntensity={0.3} />
        </mesh>
      </group>
    </group>
  );
}

function HangingGlobe({ position }) {
  const globe = useRef();
  const moons = useRef();
  useFrame((_, dt) => {
    globe.current.rotation.y += dt * 0.12;
    moons.current.rotation.y -= dt * 0.35;
  });
  const top = 7 - position[1];
  return (
    <group position={position}>
      <mesh position={[0, top / 2, 0]}>
        <cylinderGeometry args={[0.008, 0.008, top, 6]} />
        <meshStandardMaterial color="#888" />
      </mesh>
      <mesh ref={globe} rotation={[0.2, 0, 0.44]}>
        <icosahedronGeometry args={[0.85, 5]} />
        <meshStandardMaterial color="#B5582E" roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0, 0.8, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.28, 24]} />
        <meshStandardMaterial color="#F2EDE4" side={THREE.DoubleSide} />
      </mesh>
      <group ref={moons}>
        <mesh position={[1.45, 0.1, 0]}>
          <dodecahedronGeometry args={[0.09, 0]} />
          <meshStandardMaterial color="#8A7A6C" flatShading />
        </mesh>
        <mesh position={[-1.9, -0.15, 0.4]}>
          <dodecahedronGeometry args={[0.06, 0]} />
          <meshStandardMaterial color="#9C8E80" flatShading />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.45, 0.004, 4, 80]} />
          <meshBasicMaterial color="#C9A25C" transparent opacity={0.5} />
        </mesh>
      </group>
    </group>
  );
}

function Kiosk({ position, rotation }) {
  const screen = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    screen.current.emissiveIntensity = 0.7 + Math.sin(t * 1.7) * 0.15;
    screen.current.color.setHSL(0.5 + Math.sin(t * 0.2) * 0.05, 0.6, 0.45);
    screen.current.emissive.copy(screen.current.color);
  });
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0.55, 0]} castShadow>
        <boxGeometry args={[0.18, 1.1, 0.18]} />
        <meshStandardMaterial color="#1B1B1F" metalness={0.6} />
      </mesh>
      <mesh position={[0, 1.3, 0.02]} rotation={[-0.35, 0, 0]} castShadow>
        <boxGeometry args={[0.8, 0.55, 0.06]} />
        <meshStandardMaterial color="#1B1B1F" metalness={0.6} />
      </mesh>
      <mesh position={[0, 1.31, 0.056]} rotation={[-0.35, 0, 0]}>
        <planeGeometry args={[0.7, 0.45]} />
        <meshStandardMaterial ref={screen} color="#2FA8B0" emissive="#2FA8B0" emissiveIntensity={0.8} />
      </mesh>
      <pointLight position={[0, 1.4, 0.4]} intensity={1.5} distance={2.5} color="#7FE3EA" />
    </group>
  );
}

function Bench({ position, rotation }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.2, 0.12, 0.6]} />
        <meshStandardMaterial color="#8A5A33" roughness={0.5} />
      </mesh>
      {[-0.9, 0.9].map((lx) => (
        <mesh key={lx} position={[lx, 0.2, 0]} castShadow>
          <boxGeometry args={[0.1, 0.4, 0.5]} />
          <meshStandardMaterial color="#1B1B1F" metalness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

function Plant({ position }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.3, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.22, 0.6, 20]} />
        <meshStandardMaterial color="#2A2A30" roughness={0.6} />
      </mesh>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <mesh key={i} position={[Math.cos(i * 0.9) * 0.12, 0.95 + (i % 3) * 0.18, Math.sin(i * 0.9) * 0.12]} rotation={[Math.cos(i) * 0.5, i, Math.sin(i) * 0.5]} castShadow>
          <coneGeometry args={[0.16, 0.7, 5]} />
          <meshStandardMaterial color={i % 2 ? '#2F6B3A' : '#3D8048'} roughness={0.8} flatShading />
        </mesh>
      ))}
    </group>
  );
}

// Dust drifting through the light beams.
function Dust({ count = 260 }) {
  const ref = useRef();
  const { positions, speeds } = useMemo(() => {
    let s = 9;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const p = new Float32Array(count * 3);
    const v = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      p[i * 3] = (r() - 0.5) * 17;
      p[i * 3 + 1] = r() * 6.5;
      p[i * 3 + 2] = -5.5 + r() * 16;
      v[i] = 0.02 + r() * 0.05;
    }
    return { positions: p, speeds: v };
  }, [count]);
  useFrame(({ clock }, dt) => {
    const a = ref.current.geometry.attributes.position;
    const t = clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      let y = a.array[i * 3 + 1] - speeds[i] * dt;
      if (y < 0) y = 6.5;
      a.array[i * 3 + 1] = y;
      a.array[i * 3] += Math.sin(t * 0.3 + i) * 0.0015;
    }
    a.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.025} color="#FFE6C2" transparent opacity={0.5} depthWrite={false} />
    </points>
  );
}

export default function MuseumLife() {
  return (
    <group>
      <HangingGlobe position={[0, 4.9, 6.2]} />
      <Rover position={[-7.2, 0, 3.4]} rotation={[0, Math.PI / 2.4, 0]} />
      <Astronaut position={[7.3, 0, 3.4]} rotation={[0, -Math.PI / 2.4, 0]} />
      <Kiosk position={[3.6, 0, 10.2]} rotation={[0, Math.PI, 0]} />
      <Kiosk position={[-3.6, 0, 10.2]} rotation={[0, Math.PI, 0]} />
      <Bench position={[-7.6, 0, 7.6]} rotation={[0, Math.PI / 2, 0]} />
      <Bench position={[7.6, 0, 7.6]} rotation={[0, -Math.PI / 2, 0]} />
      <Plant position={[-8.3, 0, 10.3]} />
      <Plant position={[8.3, 0, 10.3]} />
      <Plant position={[-8.3, 0, -5.3]} />
      <Plant position={[8.3, 0, -5.3]} />

      {WALKERS.map((w, i) => <Walker key={i} {...w} />)}
      <Looker position={[-7.9, 0, 6]} rotation={[0, -Math.PI / 2, 0]} arms="behind" seed={0.4} look={{ shirt: '#7A4F9A', pants: '#2A2A30', skin: '#D7A27E', hair: '#8A8A8A', hairStyle: 'short', shoes: '#3A3330' }} />
      <Looker position={[5.3, 0, 9.6]} rotation={[0, 0, 0]} arms="chin" seed={2.2} look={{ shirt: '#5A7A8A', pants: '#3B4A6B', skin: '#9C6A4A', hair: '#151210', build: 'f', hairStyle: 'long', outfit: 'skirt', shoes: '#1C1C20' }} />
      <Guard position={[-1.7, 0, 10.2]} />

      <Dust />
    </group>
  );
}
