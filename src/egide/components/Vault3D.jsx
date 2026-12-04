import { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Html, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { SENSOR_BY_ID, LEVEL } from '../config/sensors.js';
import { fmt, LEVEL_UI, thresholdText } from '../format.js';
import { Sparkline, trendOf } from './SensorCard.jsx';
import { sfx } from '../sound.js';
import MuseumRoom, { Spot } from './MuseumRoom.jsx';
import { Person, idlePose, crowdLook } from './People.jsx';

// 3D digital twin of the ÉGIDE vault, built from primitives and lathe profiles (no external assets,
// so it works offline at the jury venue). Every visual state is driven by the
// simulated flags, values and alert levels.

const COLORS = { normal: '#3FC1C9', warning: '#F2B134', critical: '#E5484D', offline: '#6B7280' };
const levelColor = (l, online = true) => (online ? COLORS[LEVEL_UI[l].key] : COLORS.offline);

const GLASS_R = 0.85;
const GLASS_H = 2.2;
const BASE_H = 0.72;
const GLASS_Y = BASE_H + 0.06 + GLASS_H / 2;
const SAMPLE_Y = 1.62;
const SAMPLE_RETRACTED_Y = 0.42;

// Sensor pods, in object space (they turn with the vault).
const PODS = [
  { id: 'o2', pos: [0.62, 2.55, 0.6] },
  { id: 'pressure', pos: [-0.62, 2.55, 0.6] },
  { id: 'temp', pos: [0.62, 1.15, 0.6] },
  { id: 'frost', pos: [-0.62, 1.15, 0.6] },
  { id: 'vibration', pos: [0, 0.42, 1.27] },
  { id: 'n2', pos: [1.75, 1.55, 0] },
  { id: 'visitors', pos: [-2.25, 0.05, 0.9] },
  { id: 'lightDose', pos: [0, 3.22, 0.45] },
];

// Drill core, like the samples Perseverance cored at Jezero: a cylinder with a
// broken, uneven top and bottom, slightly irregular walls and sedimentary bands
// (vertex colours), so it reads as layered Martian rock.
const CORE_R = 0.1;
const CORE_L = 0.5;
function useRockGeometry() {
  return useMemo(() => {
    const g = new THREE.CylinderGeometry(CORE_R, CORE_R, CORE_L, 28, 14, false);
    const p = g.attributes.position;
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const v = new THREE.Vector3();
    const jitter = new Map();
    const colors = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    const rust = new THREE.Color('#B5562A');
    const dark = new THREE.Color('#6E3018');
    const pale = new THREE.Color('#D08A5A');
    const half = CORE_L / 2;
    for (let i = 0; i < p.count; i += 1) {
      v.fromBufferAttribute(p, i);
      // same random values for vertices shared by several faces (no cracks)
      const k = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
      if (!jitter.has(k)) jitter.set(k, [rand(), rand()]);
      const [a, b] = jitter.get(k);
      const end = Math.abs(Math.abs(v.y) - half) < 1e-4;
      const ang = Math.atan2(v.z, v.x);
      const rad = Math.hypot(v.x, v.z);
      // walls: a drilled core is smooth, so only a light wobble
      if (rad > 1e-4) {
        const w = 1 + (a - 0.5) * 0.06 + Math.sin(v.y * 60 + ang * 2) * 0.012;
        v.x *= w;
        v.z *= w;
      }
      // ends: fractured, tilted surfaces
      if (end) {
        const sign = Math.sign(v.y);
        v.y += sign * ((b - 0.5) * 0.03 + Math.sin(ang * 3 + sign) * 0.012 * (rad / CORE_R)) - sign * 0.01 * Math.cos(ang);
      }
      // strata: bands across the core axis
      const band = Math.sin(v.y * 95 + Math.sin(ang) * 0.6) * 0.5 + 0.5;
      c.copy(rust).lerp(dark, band * 0.55).lerp(pale, Math.max(0, Math.sin(v.y * 31) - 0.6) * 0.9);
      c.offsetHSL(0, 0, (a - 0.5) * 0.05);
      colors.set([c.r, c.g, c.b], i * 3);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, []);
}

// Name plate (canvas texture, so no font download is needed).
function usePlateTexture() {
  return useMemo(() => {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 40;
    const g = cv.getContext('2d');
    g.fillStyle = '#141A28';
    g.fillRect(0, 0, 512, 40);
    g.fillStyle = '#E8DCC0';
    g.font = '600 26px "Space Grotesk", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('ÉGIDE  ·  CHR-MARS-01', 256, 21);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, []);
}

function lathe(points, segments = 64) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

// Pedestal profile: plinth foot, chamfered body, lip under the glass.
const BASE_PROFILE = [[0, 0.06], [1.3, 0.06], [1.32, 0.09], [1.32, 0.13], [1.25, 0.15], [1.27, 0.19], [1.27, 0.6], [1.22, 0.65], [1.18, BASE_H], [0, BASE_H]];
// Crown profile (above the glass): rim, sensor band, dome.
const CAP_PROFILE = [[0, 0], [0.98, 0], [1.0, 0.02], [1.0, 0.11], [0.96, 0.14], [0.78, 0.19], [0.5, 0.24], [0.2, 0.265], [0, 0.27]];
// Nitrogen cylinder: body, round shoulder and neck.
const TANK_PROFILE = [[0, 0.08], [0.18, 0.08], [0.2, 0.11], [0.2, 1.22], [0.19, 1.3], [0.16, 1.37], [0.11, 1.42], [0.06, 1.445], [0.055, 1.48], [0, 1.48]];
const SHOULDER_PROFILE = [[0.202, 1.2], [0.202, 1.22], [0.192, 1.3], [0.162, 1.37], [0.112, 1.42], [0.062, 1.446], [0.057, 1.481], [0, 1.481]];

const STEEL = { color: '#B8C0CC', metalness: 0.95, roughness: 0.22 };
const BRASS_MAT = { color: '#C9A25C', metalness: 0.9, roughness: 0.25 };

// Pedestal (safe drawer, vents, damping feet) and crown (sensor band, lamp,
// IoT gateway with antenna). The glass, rings and sensors stay in Vault.
function VaultBody({ drawerRetracted, online }) {
  const geo = useMemo(() => ({ base: lathe(BASE_PROFILE), cap: lathe(CAP_PROFILE) }), []);
  const plate = usePlateTexture();
  const led = useRef();
  useFrame(({ clock }) => {
    // the uplink LED blinks while data is being sent
    if (led.current) led.current.emissiveIntensity = online ? (Math.sin(clock.elapsedTime * 3) > 0.6 ? 3 : 0.4) : 0;
  });
  const vents = useMemo(() => {
    const out = [];
    for (let i = 0; i < 40; i += 1) {
      const a = (i / 40) * Math.PI * 2;
      if (Math.abs(THREE.MathUtils.euclideanModulo(a + Math.PI, Math.PI * 2) - Math.PI) < 0.42) continue; // drawer side (+z)
      out.push(a);
    }
    return out;
  }, []);
  const capY = BASE_H + GLASS_H + 0.03;
  const drawerColor = drawerRetracted ? '#E0763C' : '#3FC1C9';
  return (
    <group>
      {/* damping feet under the plinth */}
      {[0.25, 1.82, 3.39, 4.96].map((a) => (
        <mesh key={a} position={[Math.sin(a) * 1.05, 0.03, Math.cos(a) * 1.05]} castShadow>
          <cylinderGeometry args={[0.14, 0.16, 0.06, 20]} />
          <meshStandardMaterial color="#141820" roughness={0.9} />
        </mesh>
      ))}
      {/* pedestal */}
      <mesh geometry={geo.base} castShadow receiveShadow>
        <meshStandardMaterial color="#34436B" metalness={0.6} roughness={0.38} />
      </mesh>
      {/* brushed steel trims */}
      {[[0.15, 1.262], [0.605, 1.258]].map(([y, r]) => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[r, 0.012, 8, 96]} />
          <meshStandardMaterial {...STEEL} />
        </mesh>
      ))}
      {/* cooling vents */}
      {vents.map((a) => (
        <mesh key={a} position={[Math.sin(a) * 1.268, 0.4, Math.cos(a) * 1.268]} rotation={[0, a, 0]}>
          <boxGeometry args={[0.028, 0.24, 0.012]} />
          <meshStandardMaterial color="#0E121C" roughness={0.8} />
        </mesh>
      ))}
      {/* safe drawer: recess, armoured face, handle, keypad and status LED */}
      <mesh position={[0, 0.39, 1.235]}>
        <boxGeometry args={[1.02, 0.42, 0.08]} />
        <meshStandardMaterial color="#0C1018" roughness={0.7} />
      </mesh>
      <RoundedBox args={[0.92, 0.34, 0.08]} radius={0.025} position={[0, 0.39, 1.285]} castShadow>
        <meshStandardMaterial color={drawerRetracted ? '#3A2A18' : '#1B2333'} metalness={0.75} roughness={0.32} emissive={drawerRetracted ? '#E0763C' : '#000000'} emissiveIntensity={drawerRetracted ? 0.35 : 0} />
      </RoundedBox>
      <mesh position={[-0.1, 0.4, 1.36]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <capsuleGeometry args={[0.018, 0.34, 4, 10]} />
        <meshStandardMaterial {...STEEL} />
      </mesh>
      {[-0.27, 0.07].map((x) => (
        <mesh key={x} position={[x, 0.4, 1.34]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.02, 0.02, 0.04, 12]} />
          <meshStandardMaterial {...STEEL} />
        </mesh>
      ))}
      <mesh position={[0.32, 0.4, 1.327]}>
        <boxGeometry args={[0.16, 0.2, 0.01]} />
        <meshStandardMaterial color="#0A0D14" metalness={0.3} roughness={0.25} emissive="#1E3A5A" emissiveIntensity={0.4} />
      </mesh>
      {[0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => (
        <mesh key={row * 3 + col} position={[0.28 + col * 0.04, 0.46 - row * 0.045, 1.334]}>
          <boxGeometry args={[0.028, 0.03, 0.006]} />
          <meshStandardMaterial color="#5B6B86" metalness={0.6} roughness={0.4} />
        </mesh>
      )))}
      <mesh position={[0.32, 0.32, 1.334]}>
        <sphereGeometry args={[0.012, 10, 8]} />
        <meshStandardMaterial color={drawerColor} emissive={drawerColor} emissiveIntensity={2} />
      </mesh>

      {/* seal gasket at the foot of the glass */}
      <mesh position={[0, BASE_H + 0.03, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[GLASS_R + 0.02, 0.03, 10, 96]} />
        <meshStandardMaterial color="#10131A" roughness={0.85} />
      </mesh>

      {/* crown */}
      <group position={[0, capY, 0]}>
        <mesh geometry={geo.cap} castShadow>
          <meshStandardMaterial color="#2A3556" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.065, 0]}>
          <cylinderGeometry args={[1.004, 1.004, 0.05, 96, 1, true]} />
          <meshStandardMaterial color="#141A28" metalness={0.5} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.065, 1.007]}>
          <planeGeometry args={[0.62, 0.048]} />
          <meshStandardMaterial map={plate} metalness={0.3} roughness={0.5} />
        </mesh>
        {/* lamp housing hanging into the glass */}
        <mesh position={[0, -0.05, 0]}>
          <cylinderGeometry args={[0.2, 0.26, 0.1, 40]} />
          <meshStandardMaterial color="#1B2235" metalness={0.8} roughness={0.35} />
        </mesh>
        <mesh position={[0, -0.101, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.17, 40]} />
          <meshStandardMaterial color="#FFF3D6" emissive="#FFF3D6" emissiveIntensity={0.6} side={THREE.DoubleSide} />
        </mesh>
        {/* IoT gateway module and antenna (uplink of every sensor) */}
        <group position={[-0.42, 0.2, -0.32]} rotation={[0, 0.6, -0.08]}>
          <RoundedBox args={[0.26, 0.08, 0.17]} radius={0.02} castShadow>
            <meshStandardMaterial color="#1B2235" metalness={0.7} roughness={0.35} />
          </RoundedBox>
          <mesh position={[0.07, 0.25, 0]} castShadow>
            <cylinderGeometry args={[0.012, 0.018, 0.44, 10]} />
            <meshStandardMaterial color="#111111" roughness={0.6} />
          </mesh>
          <mesh position={[0.07, 0.475, 0]}>
            <sphereGeometry args={[0.022, 12, 10]} />
            <meshStandardMaterial ref={led} color={online ? '#3FC1C9' : '#6B7280'} emissive={online ? '#3FC1C9' : '#000000'} emissiveIntensity={1} />
          </mesh>
          <mesh position={[-0.06, 0, 0.086]}>
            <boxGeometry args={[0.08, 0.02, 0.004]} />
            <meshStandardMaterial color={online ? '#4ADE80' : '#E5484D'} emissive={online ? '#4ADE80' : '#E5484D'} emissiveIntensity={1.5} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

// Nitrogen reserve: grey body with the black shoulder that marks nitrogen
// (EN 1089-3), valve and handwheel, a dial gauge and a sight gauge that both
// follow the live reserve, and the feed line into the pedestal.
function N2Tank({ ratio, color }) {
  const geo = useMemo(() => {
    const line = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.09, 1.56, 0),
      new THREE.Vector3(-0.2, 1.54, 0),
      new THREE.Vector3(-0.3, 1.32, 0),
      new THREE.Vector3(-0.34, 0.62, 0),
      new THREE.Vector3(-0.42, 0.46, 0),
      new THREE.Vector3(-0.5, 0.45, 0),
    ]);
    return { body: lathe(TANK_PROFILE, 40), shoulder: lathe(SHOULDER_PROFILE, 40), line: new THREE.TubeGeometry(line, 48, 0.014, 8, false) };
  }, []);
  // dial needle: -120° (empty) to +120° (full)
  const needle = ((-120 + 240 * ratio) * Math.PI) / 180;
  return (
    <group>
      <mesh position={[0, 0.04, 0]} castShadow>
        <cylinderGeometry args={[0.24, 0.25, 0.08, 32]} />
        <meshStandardMaterial color="#141820" roughness={0.8} />
      </mesh>
      <mesh geometry={geo.body} castShadow receiveShadow>
        <meshStandardMaterial color="#5E6672" metalness={0.35} roughness={0.45} />
      </mesh>
      <mesh geometry={geo.shoulder}>
        <meshStandardMaterial color="#141414" metalness={0.3} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.95, 0]}>
        <cylinderGeometry args={[0.203, 0.203, 0.12, 40, 1, true]} />
        <meshStandardMaterial color="#ECE7DC" roughness={0.6} />
      </mesh>
      {/* valve, handwheel, outlet */}
      <mesh position={[0, 1.53, 0]} castShadow>
        <cylinderGeometry args={[0.045, 0.05, 0.1, 16]} />
        <meshStandardMaterial {...BRASS_MAT} />
      </mesh>
      <mesh position={[0, 1.6, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.055, 0.01, 8, 24]} />
        <meshStandardMaterial color="#1D1D1D" roughness={0.6} />
      </mesh>
      <mesh position={[-0.06, 1.56, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.03, 0.03, 0.07, 12]} />
        <meshStandardMaterial {...BRASS_MAT} />
      </mesh>
      {/* pressure gauge, facing outwards */}
      <group position={[0.08, 1.56, 0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 0.03, 24]} />
          <meshStandardMaterial {...STEEL} />
        </mesh>
        <mesh position={[0, 0, 0.016]}>
          <circleGeometry args={[0.052, 24]} />
          <meshStandardMaterial color="#F4F1EA" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.018]} rotation={[0, 0, -needle]}>
          <boxGeometry args={[0.006, 0.09, 0.002]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} />
        </mesh>
      </group>
      <mesh geometry={geo.line}>
        <meshStandardMaterial {...STEEL} />
      </mesh>
      {/* sight gauge on the outer side: live reserve level */}
      <group position={[0.225, 0, 0]}>
        <mesh position={[0, 0.66, 0]}>
          <cylinderGeometry args={[0.026, 0.026, 1.06, 14, 1, true]} />
          <meshPhysicalMaterial color="#DDF3F6" transparent opacity={0.25} roughness={0.05} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.14 + (1.02 * ratio) / 2, 0]}>
          <cylinderGeometry args={[0.018, 0.018, 1.02 * ratio, 12]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.7} />
        </mesh>
        {[0.12, 1.2].map((y) => (
          <mesh key={y} position={[0, y, 0]}>
            <cylinderGeometry args={[0.034, 0.034, 0.03, 14]} />
            <meshStandardMaterial {...STEEL} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Particles({ purge }) {
  const ref = useRef();
  const count = 140;
  const data = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const speed = new Float32Array(count);
    let s = 11;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i += 1) {
      const a = r() * Math.PI * 2;
      const rad = Math.sqrt(r()) * (GLASS_R - 0.08);
      pos[i * 3] = Math.cos(a) * rad;
      pos[i * 3 + 1] = BASE_H + 0.1 + r() * (GLASS_H - 0.2);
      pos[i * 3 + 2] = Math.sin(a) * rad;
      speed[i] = 0.05 + r() * 0.08;
    }
    return { pos, speed };
  }, []);
  useFrame((_, dt) => {
    const geo = ref.current?.geometry;
    if (!geo) return;
    const arr = geo.attributes.position.array;
    const k = purge ? 14 : 1;
    for (let i = 0; i < count; i += 1) {
      arr[i * 3 + 1] += data.speed[i] * k * dt;
      if (arr[i * 3 + 1] > BASE_H + GLASS_H - 0.1) arr[i * 3 + 1] = BASE_H + 0.1;
    }
    geo.attributes.position.needsUpdate = true;
    ref.current.material.opacity = purge ? 0.95 : 0.45;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[data.pos, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.03} color="#BFF4F7" transparent opacity={0.45} depthWrite={false} />
    </points>
  );
}

function Pod({ id, pos, value, series, level, online, selected, onSelect }) {
  const [hover, setHover] = useState(false);
  const def = SENSOR_BY_ID[id];
  const color = levelColor(level, online);
  const mat = useRef();
  const anchor = useRef();
  const label = useRef();
  const world = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    if (mat.current) {
      mat.current.emissiveIntensity = level === LEVEL.CRITICAL ? 0.6 + 0.6 * Math.abs(Math.sin(clock.elapsedTime * 5)) : 0.9;
    }
    // labels that turn to the back of the vault fade out
    if (anchor.current && label.current) {
      anchor.current.getWorldPosition(world);
      label.current.style.opacity = world.z < -0.25 ? '0.25' : '1';
    }
  });
  return (
    <group position={pos} ref={anchor}>
      <mesh
        onClick={(e) => { e.stopPropagation(); onSelect(id); }}
        onPointerOver={() => { document.body.style.cursor = 'pointer'; if (!hover) sfx.hover(); setHover(true); }}
        onPointerOut={() => { document.body.style.cursor = ''; setHover(false); }}
      >
        <sphereGeometry args={[selected ? 0.075 : 0.06, 20, 20]} />
        <meshStandardMaterial ref={mat} color={color} emissive={color} emissiveIntensity={0.9} />
      </mesh>
      <Html position={[0, 0.1, 0]} distanceFactor={6.5} zIndexRange={hover ? [100, 90] : [20, 0]}>
        <button
          ref={label}
          type="button"
          className={`eg-3d-label s-${online ? LEVEL_UI[level].key : 'offline'} ${selected ? 'is-selected' : ''} ${hover ? 'is-open' : ''}`}
          onClick={() => { sfx.click(); onSelect(id); }}
          onPointerEnter={() => { sfx.hover(); setHover(true); }}
          onPointerLeave={() => setHover(false)}
          onFocus={() => setHover(true)}
          onBlur={() => setHover(false)}
          aria-expanded={hover}
          aria-label={`${def.label} : ${fmt(def, value)} ${def.unit}, ${LEVEL_UI[level].word}. Cliquer pour la courbe.`}
        >
          <span className="eg-3d-label-row">
            <span className="eg-3d-label-name">{def.short}</span>
            <span className="eg-3d-label-val">{fmt(def, value)} {def.unit}</span>
          </span>
          {hover && (
            <span className="eg-3d-detail">
              <span className="eg-3d-detail-top">
                <span className="eg-3d-detail-label">{def.label}</span>
                <span className={`eg-level s-${online ? LEVEL_UI[level].key : 'offline'}`}>
                  <span aria-hidden="true">{online ? LEVEL_UI[level].icon : '⦸'}</span> {online ? LEVEL_UI[level].word : 'Hors ligne'}
                </span>
              </span>
              <span className="eg-card-value">
                <span className="eg-num">{fmt(def, value)}</span> <span className="eg-unit">{def.unit}</span>
                <span className="eg-trend" title="tendance sur 30 s">{series ? trendOf(def, value, series) : ''}</span>
              </span>
              {series && <Sparkline data={series} def={def} />}
              <span className="eg-3d-detail-hint">{def.hint}</span>
              <span className="eg-3d-detail-meta">Plage normale : {def.normal} {def.unit}</span>
              <span className="eg-3d-detail-meta">{thresholdText(def)}</span>
              <span className="eg-3d-detail-cta">Clic : ouvrir la courbe</span>
            </span>
          )}
        </button>
      </Html>
    </group>
  );
}

// Visitors in the zone stand round the floor halo, facing the vault. Spots
// beside the vault fill first, then behind it, so the crowd hides neither the
// sample (through the glass) nor the front of the vault.
const CROWD_SLOTS = (() => {
  const slots = [];
  const ring = (n, r, off, extra) => {
    for (let i = 0; i < n; i += 1) {
      const a = off + (i / n) * Math.PI * 2;
      const rr = r + (((i * 37) % 7) / 7 - 0.5) * 0.18;
      // sides first, then the back (seen through the glass), the front last
      const c = Math.cos(a);
      slots.push({ a, r: rr, score: Math.abs(c) + Math.max(0, c) * 1.5 + extra });
    }
  };
  ring(22, 2.4, 0.07, 0);
  ring(26, 2.98, 0.19, 0.12);
  return slots
    .sort((p, q) => p.score - q.score)
    .slice(0, 36)
    .map(({ a, r }, i) => {
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      return {
        pos: [x, 0, z],
        rot: Math.atan2(-x, -z) + (((i * 13) % 5) - 2) * 0.08,
        arms: ['down', 'behind', 'down', 'chin', 'down', 'behind'][i % 6],
        look: crowdLook(i),
        seed: i * 1.7,
      };
    });
})();

function CrowdMember({ pos, rot, arms, look, seed }) {
  const rig = useRef({});
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    idlePose(rig.current, t, seed, arms);
    if (rig.current.head) {
      rig.current.head.rotation.y = Math.sin(t * 0.23 + seed) * 0.3;
      rig.current.head.rotation.x = -0.1;
    }
  });
  return (
    <group position={pos} rotation={[0, rot, 0]}>
      <Person rig={rig} {...look} lite />
    </group>
  );
}

function Visitors({ count }) {
  const n = Math.max(0, Math.min(Math.round(count), CROWD_SLOTS.length));
  return CROWD_SLOTS.slice(0, n).map((s, i) => <CrowdMember key={i} {...s} />);
}

function Vault({ reading, levels, online, selected, onSelect, yawRef, sliderRef, seriesOf }) {
  const f = reading.flags;
  const v = reading.values;
  const root = useRef();
  const sampleGroup = useRef();
  const haloMat = useRef();
  const isoMat = useRef();
  const crackLight = useRef();
  const edgeA = useRef();
  const edgeB = useRef();
  const rock = useRockGeometry();

  const atmo = Math.max(levels.o2, levels.pressure, levels.frost, levels.temp);
  const zone = Math.max(levels.visitors, levels.vibration);
  const atmoColor = levelColor(atmo, online);
  const zoneColor = levelColor(zone, online);
  const n2Ratio = Math.max(0.02, Math.min(1, v.n2 / 200));

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    // yaw: smooth towards target, auto-rotate adds to the target
    const y = yawRef.current;
    if (y.auto && !y.dragging) y.target += dt * 0.35;
    y.current += (y.target - y.current) * Math.min(1, dt * 8);
    if (root.current) {
      root.current.rotation.y = y.current;
      // vibration shakes the whole vault (amplitude grows above 60 µm/s)
      const amp = Math.max(0, v.vibration - 60) / 500 * 0.035;
      root.current.position.x = (Math.random() - 0.5) * amp;
      root.current.position.z = (Math.random() - 0.5) * amp;
    }
    if (sliderRef.current && document.activeElement !== sliderRef.current) {
      const deg = (((y.current * 180) / Math.PI) % 360 + 360) % 360;
      sliderRef.current.value = String(Math.round(deg));
      const out = sliderRef.current.parentElement?.querySelector('output');
      if (out) out.textContent = `${Math.round(deg)}°`;
    }
    // sample drawer slides down into the safe
    if (sampleGroup.current) {
      const goal = f.drawerRetracted ? SAMPLE_RETRACTED_Y : SAMPLE_Y;
      sampleGroup.current.position.y += (goal - sampleGroup.current.position.y) * Math.min(1, dt * 2.2);
      sampleGroup.current.rotation.y += dt * (f.hologram ? 0.8 : 0.15);
    }
    const pulse = atmo === LEVEL.CRITICAL ? 0.5 + 0.5 * Math.abs(Math.sin(t * 5)) : 0.75 + 0.25 * Math.sin(t * 1.6);
    if (haloMat.current) haloMat.current.emissiveIntensity = zone === LEVEL.CRITICAL ? 0.6 + 0.8 * Math.abs(Math.sin(t * 4)) : 1.1;
    if (isoMat.current) isoMat.current.emissiveIntensity = f.isolationBoost ? 0.8 + 0.7 * Math.abs(Math.sin(t * 9)) : 0.25;
    if (crackLight.current) crackLight.current.intensity = f.leak ? 2 + 2 * Math.abs(Math.sin(t * 6)) : 0;
    [edgeA.current, edgeB.current].forEach((m) => { if (m) m.emissiveIntensity = pulse * 1.4; });
  });

  return (
    <group ref={root}>
      {/* floor halo + visitors */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]}>
        <ringGeometry args={[1.9, 2.02, 96]} />
        <meshStandardMaterial ref={haloMat} color={zoneColor} emissive={zoneColor} emissiveIntensity={1.1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
        <circleGeometry args={[1.9, 96]} />
        <meshStandardMaterial color={zoneColor} transparent opacity={0.06} />
      </mesh>

      {/* base with active isolation and safe drawer */}
      <VaultBody drawerRetracted={f.drawerRetracted} online={online} />
      <mesh position={[0, BASE_H + 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.02, 0.035, 12, 96]} />
        <meshStandardMaterial ref={isoMat} color={f.isolationBoost ? COLORS.warning : '#4A5680'} emissive={f.isolationBoost ? COLORS.warning : '#4A5680'} emissiveIntensity={0.25} />
      </mesh>

      {/* glass cylinder */}
      <mesh position={[0, GLASS_Y, 0]}>
        <cylinderGeometry args={[GLASS_R, GLASS_R, GLASS_H, 64, 1, true]} />
        <meshPhysicalMaterial color="#BFEFF4" transparent opacity={0.16} roughness={0.05} metalness={0.1} clearcoat={1} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh position={[0, BASE_H + 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[GLASS_R, 0.028, 12, 96]} />
        <meshStandardMaterial ref={edgeA} color={atmoColor} emissive={atmoColor} emissiveIntensity={1} />
      </mesh>
      <mesh position={[0, BASE_H + GLASS_H + 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[GLASS_R, 0.028, 12, 96]} />
        <meshStandardMaterial ref={edgeB} color={atmoColor} emissive={atmoColor} emissiveIntensity={1} />
      </mesh>
      {f.leak && (
        <mesh position={[0.55, BASE_H + GLASS_H + 0.03, 0.55]} rotation={[0, Math.PI / 4, 0.3]}>
          <boxGeometry args={[0.32, 0.025, 0.025]} />
          <meshStandardMaterial color={COLORS.critical} emissive={COLORS.critical} emissiveIntensity={2} />
        </mesh>
      )}
      <pointLight ref={crackLight} position={[0.6, BASE_H + GLASS_H, 0.6]} color={COLORS.critical} intensity={0} distance={2.5} />

      {/* viewing light */}
      {f.viewing && !f.hologram && !f.drawerRetracted && (
        <>
          <mesh position={[0, BASE_H + GLASS_H - 0.55, 0]}>
            <coneGeometry args={[0.45, 1.05, 48, 1, true]} />
            <meshBasicMaterial color="#FFF3D6" transparent opacity={0.12} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <pointLight position={[0, SAMPLE_Y + 0.5, 0]} color="#FFF3D6" intensity={3} distance={2} />
        </>
      )}

      <Particles purge={f.purge} />

      {/* stage + sample (retracts into the safe) */}
      <group ref={sampleGroup} position={[0, SAMPLE_Y, 0]}>
        <mesh position={[0, -0.2, 0]}>
          <cylinderGeometry args={[0.32, 0.32, 0.04, 48]} />
          <meshStandardMaterial color="#4A5680" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0, -0.75, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 1.1, 16]} />
          <meshStandardMaterial color="#4A5680" metalness={0.8} roughness={0.3} />
        </mesh>
        {/* V-cradle the core lies on */}
        {[-0.15, 0.15].map((x) => (
          <group key={x} position={[x, -0.16, 0]}>
            {[-1, 1].map((sd) => (
              <mesh key={sd} position={[0, 0, sd * 0.065]} rotation={[-sd * 0.6, 0, 0]}>
                <boxGeometry args={[0.04, 0.06, 0.014]} />
                <meshStandardMaterial {...BRASS_MAT} />
              </mesh>
            ))}
          </group>
        ))}
        <mesh geometry={rock} position={[0, -0.075, 0]} rotation={[0.04, 0, Math.PI / 2]} castShadow>
          {f.hologram ? (
            <meshBasicMaterial color={COLORS.normal} wireframe transparent opacity={0.7} />
          ) : (
            <meshStandardMaterial vertexColors roughness={0.92} metalness={0.04} />
          )}
        </mesh>
      </group>

      {/* nitrogen reserve: dial and sight gauge follow the level */}
      <group position={[1.75, 0, 0]}>
        <N2Tank ratio={n2Ratio} color={levelColor(levels.n2, online)} />
      </group>

      {PODS.map((p) => (
        <Pod key={p.id} {...p} value={v[p.id]} series={seriesOf?.(p.id)} level={levels[p.id]} online={online} selected={selected === p.id} onSelect={onSelect} />
      ))}
    </group>
  );
}

// Orbits the camera around the vault (middle-button drag) and keeps it inside
// the gallery walls; backs off on portrait screens so the vault stays in frame.
const LOOK_AT = new THREE.Vector3(0, 1.25, 0);
const ROOM_BOX = { x: 8.3, yMin: 0.5, yMax: 6.4, zMin: -5.3, zMax: 10.3 };
const dir = new THREE.Vector3();

function maxDistInRoom(d) {
  let t = Infinity;
  const lim = (o, v, lo, hi) => {
    if (v > 1e-6) t = Math.min(t, (hi - o) / v);
    else if (v < -1e-6) t = Math.min(t, (lo - o) / v);
  };
  lim(LOOK_AT.x, d.x, -ROOM_BOX.x, ROOM_BOX.x);
  lim(LOOK_AT.y, d.y, ROOM_BOX.yMin, ROOM_BOX.yMax);
  lim(LOOK_AT.z, d.z, ROOM_BOX.zMin, ROOM_BOX.zMax);
  return t;
}

function CameraRig({ camRef }) {
  const { camera, size } = useThree();
  useFrame((_, dt) => {
    const aspect = size.width / size.height;
    const base = aspect < 1.15 ? 9.84 * Math.min(1.45, (1.15 / aspect) ** 0.8) : 9.84;
    const c = camRef?.current ?? { theta: 0, phi: 0.22 };
    /*DBG*/ const q = new URLSearchParams(location.search); if (q.has("th")) { c.tTheta = +q.get("th"); c.tPhi = +(q.get("ph") ?? 0.22); }
    if (camRef) {
      const k = 1 - Math.exp(-dt * 8);
      c.theta += (c.tTheta - c.theta) * k;
      c.phi += (c.tPhi - c.phi) * k;
    }
    dir.set(Math.sin(c.theta) * Math.cos(c.phi), Math.sin(c.phi), Math.cos(c.theta) * Math.cos(c.phi));
    const dist = Math.min(base, maxDistInRoom(dir));
    camera.position.copy(LOOK_AT).addScaledVector(dir, dist);
    camera.lookAt(LOOK_AT);
  });
  return null;
}

export default function Vault3D(props) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, 3.4, 9.6], fov: 34 }}
      onCreated={({ camera }) => camera.lookAt(0, 1.25, 0)}
      gl={{ antialias: true, preserveDrawingBuffer: false }}
    >
      <color attach="background" args={['#16141A']} />
      <fog attach="fog" args={['#16141A', 16, 30]} />
      <ambientLight intensity={0.35} />
      <hemisphereLight args={['#FFE9CC', '#2A1A10', 0.45]} />
      <directionalLight position={[4, 7, 5]} intensity={1.3} castShadow shadow-mapSize={[1024, 1024]} color="#FFF1DC" />
      <directionalLight position={[-5, 3, -4]} intensity={0.4} color="#E0763C" />
      <Spot position={[0, 6.5, 2.5]} target={[0, 1.2, 0]} angle={0.5} penumbra={0.6} intensity={40} distance={14} color="#FFF4E2" />
      <CameraRig camRef={props.camRef} />
      <Vault {...props} />
      <Visitors count={props.reading.values.visitors} />
      <MuseumRoom />
      <ContactShadows position={[0, 0.03, 0]} opacity={0.55} scale={7} blur={2.2} far={3} />
    </Canvas>
  );
}
