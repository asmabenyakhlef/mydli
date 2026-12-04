import { useRef } from 'react';
import * as THREE from 'three';

// Articulated people built from primitives (no model files, works offline).
// One shared set of geometries and a material cache keep dozens of figures cheap.
// Proportions are for a ~1.75 m adult at scale 1; the figure faces +Z.
//
// Joints (filled into `rig.current`): hipL/hipR, kneeL/kneeR, shL/shR, elL/elR,
// chest (upper body) and head. Pose them with walkPose/idlePose or by hand.

const HIP_Y = 0.9;
const SHOULDER_Y = 1.37;

function lathe(points, segments = 18) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

const GEO = {
  thigh: new THREE.CapsuleGeometry(0.068, 0.3, 4, 10),
  shin: new THREE.CapsuleGeometry(0.054, 0.32, 4, 10),
  shoe: new THREE.SphereGeometry(1, 14, 10),
  sole: new THREE.BoxGeometry(0.11, 0.026, 0.27),
  pelvis: new THREE.SphereGeometry(1, 18, 12),
  // chest: waist → ribs → shoulders → base of neck
  torso: lathe([[0.135, 0], [0.145, 0.07], [0.16, 0.2], [0.172, 0.32], [0.17, 0.38], [0.14, 0.44], [0.075, 0.48], [0.045, 0.49]]),
  skirt: lathe([[0.15, 0.08], [0.17, 0], [0.24, -0.42]], 20),
  belt: new THREE.CylinderGeometry(0.142, 0.142, 0.035, 20),
  collar: new THREE.TorusGeometry(0.055, 0.016, 6, 16),
  neck: new THREE.CylinderGeometry(0.042, 0.05, 0.1, 12),
  head: new THREE.SphereGeometry(0.105, 22, 16),
  hair: new THREE.SphereGeometry(0.113, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
  hairLong: new THREE.CapsuleGeometry(0.095, 0.14, 4, 12),
  eye: new THREE.SphereGeometry(0.011, 8, 6),
  nose: new THREE.ConeGeometry(0.016, 0.04, 8),
  ear: new THREE.SphereGeometry(0.022, 8, 6),
  upperArm: new THREE.CapsuleGeometry(0.05, 0.2, 4, 10),
  foreArm: new THREE.CapsuleGeometry(0.042, 0.19, 4, 10),
  hand: new THREE.SphereGeometry(1, 10, 8),
  capCrown: new THREE.CylinderGeometry(0.125, 0.112, 0.07, 20),
  capTop: new THREE.CylinderGeometry(0.135, 0.125, 0.025, 20),
  capVisor: new THREE.CylinderGeometry(0.1, 0.1, 0.012, 20, 1, false, -Math.PI / 2, Math.PI),
  badge: new THREE.CircleGeometry(0.022, 12),
  bag: new THREE.BoxGeometry(0.16, 0.13, 0.05),
  strap: new THREE.BoxGeometry(0.02, 0.6, 0.012),
  radio: new THREE.BoxGeometry(0.05, 0.09, 0.03),
};

const MATS = new Map();
export function mat(color, roughness = 0.75, metalness = 0) {
  const key = `${color}|${roughness}|${metalness}`;
  if (!MATS.has(key)) MATS.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  return MATS.get(key);
}
// skirts are open cones: draw the inside too
const SKIRTS = new Map();
function skirtMat(color) {
  if (!SKIRTS.has(color)) SKIRTS.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide }));
  return SKIRTS.get(color);
}
const DARK = '#1A1614';
const WHITE = '#F2EEE8';

function M({ g, m, cast = true, ...props }) {
  return <mesh geometry={GEO[g]} material={m} castShadow={cast} {...props} />;
}

function Leg({ side, rig, pants, skin, shoes, bare, skirt }) {
  const s = side === 'L' ? -1 : 1;
  return (
    <group ref={(o) => { rig.current[`hip${side}`] = o; }} position={[s * 0.092, HIP_Y, 0]}>
      <M g="thigh" m={mat(skirt ? skin : pants)} position={[0, -0.21, 0]} />
      <group ref={(o) => { rig.current[`knee${side}`] = o; }} position={[0, -0.42, 0]}>
        <M g="shin" m={mat(bare ? skin : pants)} position={[0, -0.2, 0]} />
        <group position={[0, -0.4, 0]}>
          <M g="shoe" m={mat(shoes, 0.5)} position={[0, -0.03, 0.04]} scale={[0.056, 0.045, 0.125]} />
          <M g="sole" m={mat(DARK, 0.9)} position={[0, -0.069, 0.035]} />
        </group>
      </group>
    </group>
  );
}

function Arm({ side, rig, sleeve, skin, longSleeves }) {
  const s = side === 'L' ? -1 : 1;
  return (
    <group position={[s * 0.205, SHOULDER_Y - HIP_Y - 0.05, 0]} rotation={[0, 0, s * 0.07]}>
      <group ref={(o) => { rig.current[`sh${side}`] = o; }}>
        <M g="upperArm" m={mat(sleeve)} position={[0, -0.14, 0]} />
        <group ref={(o) => { rig.current[`el${side}`] = o; }} position={[0, -0.28, 0]}>
          <M g="foreArm" m={mat(longSleeves ? sleeve : skin)} position={[0, -0.13, 0]} />
          <M g="hand" m={mat(skin, 0.6)} position={[0, -0.29, 0.005]} scale={[0.033, 0.058, 0.022]} />
        </group>
      </group>
    </group>
  );
}

/**
 * @param shirt, pants, skin, hair, shoes  colours
 * @param build  'm' | 'f' | 'child'
 * @param hairStyle 'short' | 'long' | 'bald'
 * @param outfit 'casual' | 'skirt' | 'shorts' | 'guard'
 * @param lite   drop the face details (for distant crowds)
 */
export function Person({
  rig: rigProp, shirt = '#3F6FB5', pants = '#2B2B33', skin = '#E2B48C', hair = '#2A1C14', shoes = '#3A3330',
  build = 'm', hairStyle = 'short', outfit = 'casual', bag, h = 1, lite = false,
}) {
  const own = useRef({});
  const rig = rigProp ?? own;
  const female = build === 'f';
  const child = build === 'child';
  const guard = outfit === 'guard';
  const longSleeves = guard || outfit === 'skirt' || female;
  const headScale = child ? 1.18 : 1;
  return (
    <group scale={h}>
      <Leg side="L" rig={rig} pants={pants} skin={skin} shoes={shoes} bare={outfit === 'shorts' || outfit === 'skirt'} skirt={outfit === 'skirt'} />
      <Leg side="R" rig={rig} pants={pants} skin={skin} shoes={shoes} bare={outfit === 'shorts' || outfit === 'skirt'} skirt={outfit === 'skirt'} />
      {outfit === 'skirt' && <M g="skirt" m={skirtMat(pants)} position={[0, HIP_Y + 0.05, 0]} scale={[1, 1, 0.8]} />}

      <group ref={(o) => { rig.current.chest = o; }} position={[0, HIP_Y, 0]}>
        <M g="pelvis" m={mat(pants)} position={[0, 0.04, 0]} scale={[female ? 0.165 : 0.152, 0.1, 0.105]} />
        <M g="belt" m={mat(guard ? DARK : '#3B2A20', 0.5)} position={[0, 0.1, 0]} scale={[female ? 0.95 : 1, 1, 0.72]} />
        <M g="torso" m={mat(shirt)} position={[0, 0.06, 0]} scale={[female ? 0.9 : 1, 1, 0.64]} />
        <Arm side="L" rig={rig} sleeve={shirt} skin={skin} longSleeves={longSleeves} />
        <Arm side="R" rig={rig} sleeve={shirt} skin={skin} longSleeves={longSleeves} />
        {guard && (
          <>
            <M g="badge" m={mat('#D9DDE3', 0.3, 0.9)} position={[-0.08, 0.4, 0.106]} cast={false} />
            <M g="radio" m={mat(DARK, 0.6)} position={[0.12, 0.08, 0.07]} />
          </>
        )}
        {bag && (
          <>
            <M g="strap" m={mat(bag)} position={[0, 0.33, 0.11]} rotation={[0, 0, 0.62]} />
            <M g="bag" m={mat(bag, 0.6)} position={[0.15, 0.04, 0.08]} />
          </>
        )}

        <group position={[0, 0.58, 0]}>
          {!child && outfit !== 'guard' && <M g="collar" m={mat(shirt)} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.025, 0]} scale={[1, 0.75, 1]} />}
          <M g="neck" m={mat(skin, 0.6)} />
          <group ref={(o) => { rig.current.head = o; }} position={[0, 0.03, 0]} scale={headScale}>
            <M g="head" m={mat(skin, 0.6)} position={[0, 0.12, 0]} scale={[0.92, 1.1, 1]} />
            {hairStyle !== 'bald' && !guard && (
              <M g="hair" m={mat(hair, 0.9)} position={[0, 0.135, -0.006]} rotation={[-0.25, 0, 0]} scale={[0.95, 1.05, 1.03]} />
            )}
            {hairStyle === 'long' && <M g="hairLong" m={mat(hair, 0.9)} position={[0, 0.06, -0.05]} scale={[1.05, 1, 0.55]} />}
            {guard && (
              <group position={[0, 0.22, 0]}>
                <M g="capCrown" m={mat('#141A2A', 0.6)} />
                <M g="capTop" m={mat('#141A2A', 0.6)} position={[0, 0.045, 0]} />
                <M g="capVisor" m={mat(DARK, 0.3)} position={[0, -0.03, 0.06]} rotation={[0.15, 0, 0]} scale={[1, 1, 0.9]} />
                <M g="badge" m={mat('#C9A25C', 0.3, 0.9)} position={[0, 0.005, 0.12]} scale={0.6} cast={false} />
              </group>
            )}
            {!lite && (
              <>
                <M g="eye" m={mat(WHITE, 0.3)} position={[-0.034, 0.135, 0.092]} cast={false} />
                <M g="eye" m={mat(WHITE, 0.3)} position={[0.034, 0.135, 0.092]} cast={false} />
                <M g="eye" m={mat(DARK, 0.3)} position={[-0.034, 0.135, 0.101]} scale={0.6} cast={false} />
                <M g="eye" m={mat(DARK, 0.3)} position={[0.034, 0.135, 0.101]} scale={0.6} cast={false} />
                <M g="nose" m={mat(skin, 0.6)} position={[0, 0.11, 0.105]} rotation={[Math.PI / 2.4, 0, 0]} cast={false} />
                <M g="ear" m={mat(skin, 0.6)} position={[-0.096, 0.12, 0]} scale={[0.45, 1, 0.75]} cast={false} />
                <M g="ear" m={mat(skin, 0.6)} position={[0.096, 0.12, 0]} scale={[0.45, 1, 0.75]} cast={false} />
              </>
            )}
          </group>
        </group>
      </group>
    </group>
  );
}

/** Natural gait: hip swing, knee flex on the swing leg, counter-swinging arms. */
export function walkPose(r, phase, amount = 1) {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  if (!r.hipL) return;
  r.hipL.rotation.x = -s * 0.48 * amount;
  r.hipR.rotation.x = s * 0.48 * amount;
  r.kneeL.rotation.x = (0.08 + Math.max(0, c) * 0.75) * amount;
  r.kneeR.rotation.x = (0.08 + Math.max(0, -c) * 0.75) * amount;
  r.shL.rotation.x = s * 0.42 * amount;
  r.shR.rotation.x = -s * 0.42 * amount;
  r.elL.rotation.x = -(0.25 + Math.max(0, -s) * 0.35) * amount;
  r.elR.rotation.x = -(0.25 + Math.max(0, s) * 0.35) * amount;
  r.chest.rotation.y = s * 0.06 * amount;
  r.chest.rotation.z = 0;
}

/** Standing still: weight shifts slowly from one leg to the other, slight breathing. */
export function idlePose(r, t, seed = 0, arms = 'down') {
  if (!r.hipL) return;
  const w = Math.sin(t * 0.5 + seed) * 0.5 + 0.5;
  r.hipL.rotation.x = -0.02;
  r.hipR.rotation.x = 0.02;
  r.kneeL.rotation.x = 0.04 + w * 0.12;
  r.kneeR.rotation.x = 0.04 + (1 - w) * 0.12;
  r.chest.rotation.z = (w - 0.5) * 0.04;
  r.chest.rotation.y = 0;
  if (arms === 'behind') {
    // hands joined behind the back
    r.shL.rotation.set(0.38, 0, 0.12);
    r.shR.rotation.set(0.38, 0, -0.12);
    r.elL.rotation.set(0.9, 0, 0.5);
    r.elR.rotation.set(0.9, 0, -0.5);
  } else if (arms === 'front') {
    // hands clasped in front (guard stance)
    r.shL.rotation.set(-0.3, 0, 0.18);
    r.shR.rotation.set(-0.3, 0, -0.18);
    r.elL.rotation.set(-0.75, 0, -0.55);
    r.elR.rotation.set(-0.75, 0, 0.55);
  } else if (arms === 'chin') {
    // one hand on the chin, thinking
    r.shL.rotation.set(-0.2, 0, 0.1);
    r.shR.rotation.set(-0.55, 0, -0.25);
    r.elL.rotation.set(-1.1, 0, -0.5);
    r.elR.rotation.set(-2.2, 0, 0.35);
  } else {
    const b = Math.sin(t * 1.1 + seed) * 0.02;
    r.shL.rotation.set(b, 0, 0);
    r.shR.rotation.set(-b, 0, 0);
    r.elL.rotation.set(-0.12, 0, 0);
    r.elR.rotation.set(-0.12, 0, 0);
  }
}

// Varied looks for crowds, deterministic per index.
const SHIRTS = ['#3F6FB5', '#B5523F', '#4C9A6A', '#D9B44A', '#7A4F9A', '#5A7A8A', '#C8C2B6', '#2F4858', '#A8556F', '#E07A3C', '#355C3A', '#8C8C94'];
const PANTS = ['#2B2B33', '#3A3A44', '#24242A', '#3B4A6B', '#5A4A3A', '#1F2E4A', '#6B6258'];
const SKINS = ['#F0C8A4', '#E2B48C', '#C08A62', '#9C6A4A', '#8D5A3B', '#5E3B26', '#D7A27E'];
const HAIRS = ['#2A1C14', '#4A3020', '#151210', '#7A5A38', '#B9A07A', '#8A8A8A', '#5C2A18'];
const SHOES = ['#3A3330', '#EDEAE4', '#1C1C20', '#6B4A30', '#2F3D55'];

export function crowdLook(i) {
  const k = (n, arr) => arr[(i * n + 3) % arr.length];
  const kind = i % 7;
  const build = kind === 3 ? 'child' : kind % 2 ? 'f' : 'm';
  return {
    shirt: k(5, SHIRTS),
    pants: k(3, PANTS),
    skin: k(4, SKINS),
    hair: k(2, HAIRS),
    shoes: k(3, SHOES),
    build,
    hairStyle: build === 'f' ? (i % 3 ? 'long' : 'short') : i % 9 === 4 ? 'bald' : 'short',
    outfit: build === 'child' ? 'shorts' : build === 'f' && i % 4 === 1 ? 'skirt' : 'casual',
    bag: i % 5 === 2 ? '#5A3A24' : undefined,
    h: build === 'child' ? 0.72 + (i % 3) * 0.04 : (build === 'f' ? 0.93 : 0.98) + ((i * 7) % 5) * 0.02,
  };
}
