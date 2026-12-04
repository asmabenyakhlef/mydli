import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import MuseumLife from './MuseumLife.jsx';

// Museum gallery around the vault, built from primitives and canvas-drawn
// textures (no external assets, so it still works offline). It stays still
// while the vault turns.

const ROOM = { halfW: 9, back: -6, front: 11, height: 7 };
const WALL = '#2A2630';
const WOOD = '#8A5A33';
const BRASS = '#C9A25C';
const VELVET = '#7A1E2B';

function useCanvasTexture(draw, w, h, repeat) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat[0], repeat[1]);
    }
    return t;
    // draw functions are module-level constants
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

// Seeded pseudo-random, so the room looks the same at every load.
function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// A spotlight aimed at a fixed point (three.js ignores a target that is not
// in the scene graph unless its matrix is updated by hand).
export function Spot({ target, ...props }) {
  const ref = useRef();
  useLayoutEffect(() => {
    ref.current.target.position.set(...target);
    ref.current.target.updateMatrixWorld();
  }, [target]);
  return <spotLight ref={ref} {...props} />;
}

function drawParquet(g, w, h) {
  const rnd = seeded(7);
  const plankW = w / 4;
  const plankH = h / 16;
  for (let col = 0; col < 4; col++) {
    const offset = (col % 2) * plankH * 0.5;
    for (let row = -1; row < 17; row++) {
      const l = 30 + rnd() * 10;
      g.fillStyle = `hsl(${24 + rnd() * 6}, ${38 + rnd() * 10}%, ${l}%)`;
      const x = col * plankW;
      const y = row * plankH + offset;
      g.fillRect(x, y, plankW, plankH);
      g.strokeStyle = 'rgba(0,0,0,0.08)';
      for (let k = 0; k < 6; k++) {
        const yy = y + rnd() * plankH;
        g.beginPath();
        g.moveTo(x, yy);
        g.bezierCurveTo(x + plankW * 0.3, yy + 3, x + plankW * 0.7, yy - 3, x + plankW, yy);
        g.stroke();
      }
      g.strokeStyle = 'rgba(0,0,0,0.45)';
      g.lineWidth = 2;
      g.strokeRect(x, y, plankW, plankH);
      g.lineWidth = 1;
    }
  }
}

function drawWall(g, w, h) {
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#24212A');
  grd.addColorStop(0.75, '#302B35');
  grd.addColorStop(0.76, '#1A171D');
  grd.addColorStop(1, '#1A171D');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  // dado rail
  g.fillStyle = '#4A3B2C';
  g.fillRect(0, h * 0.745, w, h * 0.02);
  // soft plaster noise
  const rnd = seeded(11);
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = `rgba(255,255,255,${rnd() * 0.025})`;
    g.fillRect(rnd() * w, rnd() * h * 0.74, 2, 2);
  }
}

// Artworks: a Martian landscape, an orbit diagram and an old-map style Mars globe.
function drawLandscape(g, w, h) {
  const sky = g.createLinearGradient(0, 0, 0, h * 0.6);
  sky.addColorStop(0, '#3B2A3F');
  sky.addColorStop(1, '#D9915A');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#F3E2C0';
  g.beginPath();
  g.arc(w * 0.72, h * 0.28, w * 0.05, 0, Math.PI * 2);
  g.fill();
  const layers = ['#8E4A2A', '#A8552C', '#6E3420'];
  layers.forEach((c, i) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(0, h);
    const base = h * (0.55 + i * 0.12);
    for (let x = 0; x <= w; x += w / 12) g.lineTo(x, base - Math.sin(x * 0.02 + i * 2) * h * 0.06 - (i === 0 ? Math.abs(Math.sin(x * 0.007)) * h * 0.18 : 0));
    g.lineTo(w, h);
    g.fill();
  });
}

function drawOrbits(g, w, h) {
  g.fillStyle = '#0F1430';
  g.fillRect(0, 0, w, h);
  const rnd = seeded(3);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.6})`;
    g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5);
  }
  const cx = w / 2;
  const cy = h / 2;
  g.fillStyle = '#F2C14E';
  g.beginPath();
  g.arc(cx, cy, w * 0.06, 0, Math.PI * 2);
  g.fill();
  [[0.2, '#5B8DEF', 0.6], [0.32, '#D9673A', 2.2], [0.44, '#C9A25C', 4]].forEach(([r, c, a]) => {
    g.strokeStyle = 'rgba(220,220,255,0.35)';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(cx, cy, w * r, h * r * 0.9, 0, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = c;
    g.beginPath();
    g.arc(cx + Math.cos(a) * w * r, cy + Math.sin(a) * h * r * 0.9, w * 0.025, 0, Math.PI * 2);
    g.fill();
  });
}

function drawGlobe(g, w, h) {
  g.fillStyle = '#E8D9B5';
  g.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.38;
  const grd = g.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
  grd.addColorStop(0, '#D97B4A');
  grd.addColorStop(1, '#7A3A1E');
  g.fillStyle = grd;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(60,30,15,0.5)';
  for (let i = 1; i < 6; i++) {
    g.beginPath();
    g.ellipse(cx, cy, r * (i / 6), r, 0, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(cx - r * Math.sin((i / 6) * Math.PI), cy - r * Math.cos((i / 6) * Math.PI));
    g.lineTo(cx + r * Math.sin((i / 6) * Math.PI), cy - r * Math.cos((i / 6) * Math.PI));
    g.stroke();
  }
  g.fillStyle = '#F5F0E6';
  g.beginPath();
  g.ellipse(cx, cy - r * 0.92, r * 0.3, r * 0.08, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#4A3524';
  g.font = `${Math.round(h * 0.07)}px Georgia, serif`;
  g.textAlign = 'center';
  g.fillText('MARS', cx, h * 0.95);
}

function Painting({ draw, size, position, rotation = [0, 0, 0] }) {
  const tex = useCanvasTexture(draw, 512, Math.round((512 * size[1]) / size[0]));
  const [w, h] = size;
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0, 0.03]} castShadow>
        <boxGeometry args={[w + 0.28, h + 0.28, 0.08]} />
        <meshStandardMaterial color={BRASS} metalness={0.75} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0, 0.075]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={tex} roughness={0.8} />
      </mesh>
      {/* label plaque */}
      <mesh position={[w / 2 + 0.45, -h / 2 + 0.1, 0.02]}>
        <boxGeometry args={[0.36, 0.22, 0.02]} />
        <meshStandardMaterial color="#E8E1D3" roughness={0.7} />
      </mesh>
    </group>
  );
}

function drawSign(g, w, h) {
  g.fillStyle = '#16141A';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#C9A25C';
  g.lineWidth = 4;
  g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = '#E3CF9F';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `600 ${Math.round(h * 0.34)}px Georgia, 'Times New Roman', serif`;
  g.fillText('G A L E R I E   M A R S', w / 2, h * 0.4);
  g.fillStyle = '#9C8E73';
  g.font = `${Math.round(h * 0.15)}px Georgia, serif`;
  g.fillText('ÉCHANTILLON CHR-MARS-01 · PREMIER RETOUR MARTIEN', w / 2, h * 0.75);
}

function Sign({ position }) {
  const tex = useCanvasTexture(drawSign, 1024, 160);
  return (
    <mesh position={position}>
      <planeGeometry args={[4.6, 0.72]} />
      <meshStandardMaterial map={tex} roughness={0.6} emissive="#FFFFFF" emissiveMap={tex} emissiveIntensity={0.15} />
    </mesh>
  );
}

function Pillar({ position }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.2, 0]} receiveShadow castShadow>
        <boxGeometry args={[1.1, 0.4, 1.1]} />
        <meshStandardMaterial color="#D8D2C4" roughness={0.6} />
      </mesh>
      <mesh position={[0, ROOM.height / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.38, 0.42, ROOM.height - 0.8, 24]} />
        <meshStandardMaterial color="#E4DED0" roughness={0.55} />
      </mesh>
      <mesh position={[0, ROOM.height - 0.2, 0]} castShadow>
        <boxGeometry args={[1.1, 0.4, 1.1]} />
        <meshStandardMaterial color="#D8D2C4" roughness={0.6} />
      </mesh>
    </group>
  );
}

// Side display: a plinth with a small glass case and an exhibit inside.
function Plinth({ position, children }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.9, 1.1, 0.9]} />
        <meshStandardMaterial color="#ECE7DC" roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.45, 0]}>
        <boxGeometry args={[0.78, 0.7, 0.78]} />
        <meshPhysicalMaterial color="#DDF3F6" transparent opacity={0.14} roughness={0.05} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <group position={[0, 1.1, 0]}>{children}</group>
      <Spot position={[0, 4.2, 0.6]} target={[position[0], 1.2, position[2]]} angle={0.35} penumbra={0.7} intensity={18} distance={7} color="#FFE2B8" />
    </group>
  );
}

function Stanchions() {
  const posts = useMemo(() => {
    const n = 10;
    const r = 3.55;
    // posts on the front arc only, so the barrier never hides the vault
    return Array.from({ length: n }, (_, i) => {
      const a = Math.PI * 0.05 + (i / (n - 1)) * Math.PI * 0.9;
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
  }, []);
  const ropes = useMemo(
    () =>
      posts.slice(0, -1).map(([x1, z1], i) => {
        const [x2, z2] = posts[i + 1];
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(x1, 0.82, z1),
          new THREE.Vector3((x1 + x2) / 2, 0.55, (z1 + z2) / 2),
          new THREE.Vector3(x2, 0.82, z2)
        );
        return new THREE.TubeGeometry(curve, 16, 0.025, 8, false);
      }),
    [posts]
  );
  useEffect(() => () => ropes.forEach((r) => r.dispose()), [ropes]);
  return (
    <group>
      {posts.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.02, 0]} castShadow>
            <cylinderGeometry args={[0.16, 0.18, 0.04, 20]} />
            <meshStandardMaterial color={BRASS} metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.43, 0]} castShadow>
            <cylinderGeometry args={[0.03, 0.03, 0.82, 12]} />
            <meshStandardMaterial color={BRASS} metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.87, 0]}>
            <sphereGeometry args={[0.055, 16, 12]} />
            <meshStandardMaterial color={BRASS} metalness={0.85} roughness={0.25} />
          </mesh>
        </group>
      ))}
      {ropes.map((geo, i) => (
        <mesh key={i} geometry={geo}>
          <meshStandardMaterial color={VELVET} roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
}

function TrackLight({ position, target }) {
  return (
    <group>
      <mesh position={position} rotation={[0.6, 0, 0]}>
        <cylinderGeometry args={[0.1, 0.16, 0.35, 16]} />
        <meshStandardMaterial color="#1B1B1F" metalness={0.6} roughness={0.4} emissive="#FFE2B8" emissiveIntensity={0.15} />
      </mesh>
      <Spot position={position} target={target} angle={0.42} penumbra={0.8} intensity={30} distance={12} color="#FFE6C2" />
    </group>
  );
}

export default function MuseumRoom() {
  const floorTex = useCanvasTexture(drawParquet, 512, 1024, [6, 3]);
  const wallTex = useCanvasTexture(drawWall, 512, 512, [4, 1]);
  const { halfW, back, front, height } = ROOM;
  const depth = front - back;
  const midZ = (front + back) / 2;
  const wallY = height / 2;

  return (
    <group>
      {/* floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, midZ]} receiveShadow>
        <planeGeometry args={[halfW * 2, depth]} />
        <meshStandardMaterial map={floorTex} roughness={0.55} metalness={0.05} />
      </mesh>
      {/* low dais under the vault */}
      <mesh position={[0, -0.03, 0]} receiveShadow>
        <cylinderGeometry args={[3.3, 3.4, 0.1, 64]} />
        <meshStandardMaterial color="#1B1D26" roughness={0.35} metalness={0.3} />
      </mesh>

      {/* walls */}
      <mesh position={[0, wallY, back]} receiveShadow>
        <planeGeometry args={[halfW * 2, height]} />
        <meshStandardMaterial map={wallTex} color={WALL} roughness={0.9} />
      </mesh>
      <mesh position={[-halfW, wallY, midZ]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[depth, height]} />
        <meshStandardMaterial map={wallTex} color={WALL} roughness={0.9} />
      </mesh>
      <mesh position={[halfW, wallY, midZ]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[depth, height]} />
        <meshStandardMaterial map={wallTex} color={WALL} roughness={0.9} />
      </mesh>
      <mesh position={[0, wallY, front]} rotation={[0, Math.PI, 0]} receiveShadow>
        <planeGeometry args={[halfW * 2, height]} />
        <meshStandardMaterial map={wallTex} color={WALL} roughness={0.9} />
      </mesh>
      {/* doorway in the front wall */}
      <mesh position={[0, 1.6, front - 0.02]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[2.2, 3.2]} />
        <meshBasicMaterial color="#0A090C" />
      </mesh>
      <mesh position={[0, 3.3, front - 0.05]} rotation={[0, Math.PI, 0]}>
        <boxGeometry args={[2.6, 0.2, 0.1]} />
        <meshStandardMaterial color={WOOD} roughness={0.6} />
      </mesh>
      {/* skirting */}
      <mesh position={[0, 0.12, back + 0.03]}>
        <boxGeometry args={[halfW * 2, 0.24, 0.06]} />
        <meshStandardMaterial color={WOOD} roughness={0.6} />
      </mesh>
      {/* ceiling */}
      <mesh position={[0, height, midZ]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[halfW * 2, depth]} />
        <meshStandardMaterial color="#121116" roughness={1} />
      </mesh>
      {/* light track */}
      <mesh position={[0, height - 0.6, -2]}>
        <boxGeometry args={[16, 0.06, 0.08]} />
        <meshStandardMaterial color="#1B1B1F" metalness={0.6} />
      </mesh>

      {/* artworks on the back wall (kept below ~4.5 m, the top of the camera's view) */}
      <Painting draw={drawLandscape} size={[2.8, 1.75]} position={[-4.6, 2.55, back + 0.01]} />
      <Painting draw={drawGlobe} size={[1.6, 2.05]} position={[4.6, 2.6, back + 0.01]} />
      <Painting draw={drawOrbits} size={[1.2, 1.2]} position={[-1.9, 3.75, back + 0.01]} />
      <Sign position={[1.2, 3.85, back + 0.02]} />

      {/* side and front walls */}
      <Painting draw={drawOrbits} size={[2, 2]} position={[-halfW + 0.01, 2.8, 1]} rotation={[0, Math.PI / 2, 0]} />
      <Painting draw={drawLandscape} size={[3, 1.9]} position={[-halfW + 0.01, 2.7, 6]} rotation={[0, Math.PI / 2, 0]} />
      <Painting draw={drawGlobe} size={[1.7, 2.2]} position={[halfW - 0.01, 2.8, 1]} rotation={[0, -Math.PI / 2, 0]} />
      <Painting draw={drawLandscape} size={[3, 1.9]} position={[halfW - 0.01, 2.7, 6]} rotation={[0, -Math.PI / 2, 0]} />
      <Painting draw={drawGlobe} size={[1.6, 2]} position={[-4.5, 2.7, front - 0.01]} rotation={[0, Math.PI, 0]} />
      <Painting draw={drawOrbits} size={[1.9, 1.9]} position={[4.5, 2.7, front - 0.01]} rotation={[0, Math.PI, 0]} />
      <pointLight position={[-6, 5.5, 3.5]} intensity={12} distance={10} color="#FFE6C2" />
      <pointLight position={[6, 5.5, 3.5]} intensity={12} distance={10} color="#FFE6C2" />
      <pointLight position={[0, 5.5, 8.5]} intensity={10} distance={9} color="#FFE6C2" />

      <TrackLight position={[-4.6, height - 0.75, -2]} target={[-4.6, 2.55, back]} />
      <TrackLight position={[0, height - 0.75, -2]} target={[0, 3.8, back]} />
      <TrackLight position={[4.6, height - 0.75, -2]} target={[4.6, 2.6, back]} />

      <Pillar position={[-6.6, 0, -4.6]} />
      <Pillar position={[6.6, 0, -4.6]} />

      {/* side exhibits */}
      <Plinth position={[-4.3, 0, -1.6]}>
        <mesh position={[0, 0.2, 0]} castShadow>
          <dodecahedronGeometry args={[0.18, 0]} />
          <meshStandardMaterial color="#3A2E2A" roughness={0.95} flatShading />
        </mesh>
      </Plinth>
      <Plinth position={[4.3, 0, -1.6]}>
        <mesh position={[0, 0.22, 0]} castShadow>
          <sphereGeometry args={[0.2, 24, 16]} />
          <meshStandardMaterial color="#E6E6EA" metalness={0.3} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.22, 0.12]}>
          <sphereGeometry args={[0.14, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2.4]} />
          <meshStandardMaterial color="#C9A25C" metalness={0.9} roughness={0.15} />
        </mesh>
      </Plinth>

      {/* benches facing the artworks */}
      {[-4.6, 4.6].map((x) => (
        <group key={x} position={[x, 0, -4.4]}>
          <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.2, 0.12, 0.6]} />
            <meshStandardMaterial color={WOOD} roughness={0.5} />
          </mesh>
          {[-0.9, 0.9].map((lx) => (
            <mesh key={lx} position={[lx, 0.2, 0]} castShadow>
              <boxGeometry args={[0.1, 0.4, 0.5]} />
              <meshStandardMaterial color="#1B1B1F" metalness={0.6} />
            </mesh>
          ))}
        </group>
      ))}

      <Stanchions />
      <MuseumLife />
    </group>
  );
}
