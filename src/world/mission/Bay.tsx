// The Hamiltonian Research Bay: where Mission 01 begins and where its result is seen.
//
// A STAGING ROOM of this application — a fiction that gives the simulation a purpose and a place to come back to:
//   the virtual arm        a two-joint planar arm over a table. Its endpoint is the decoder task's cursor: two numbers.
//                          The joint angles follow from that point by geometry; nothing else about it is decoded;
//   the reach-test board   every test's result, drawn from the test itself;
//   the decoder console    which decoder is in use and whether it was fitted for the present set-up;
//   the brain              the atlas's own surface (measured anatomy), enlarged about ten times, under glass;
//   the chip               a way into the studio's engineering view (RTL evidence). A model, not fabricated hardware;
//   the craft              the player, at the size of a small drone here. In the tissue the same craft is 17 µm long:
//                          the bay and the tissue are not drawn to one scale, and the way between them says so.
// Nothing in this room is a clinical setting, a patient or a procedure. No recording comes from a person.
import { useEffect, useMemo, useRef } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { BufferGeometry, CanvasTexture, Color, DoubleSide, Group, LinearFilter, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { useAtlas } from '../../atlas/atlasStore';
import { controller } from '../controller';
import { Craft } from '../Craft';
import { boundOf, type V3 } from '../flight';
import { PASS_HITS } from '../model/mission';
import { REACH_TEST } from '../model/pilot';
import { setBodies } from '../pickRegistry';
import type { SceneSpec } from '../runtime';
import { Driver } from '../WorldCanvas';
import { useWorld } from '../worldStore';
import { useTask } from '../journey/decoderTask';
import { DECODER_NAME, feed, useMission } from './mission';
import { BAY } from '../model/places';
import { NavScene } from '../nav/NavScene';

// ── where things are (1 unit is about a centimetre in this room) ────────────────────────────────────────────────
const FLOOR = -110;
export const BAY_BOUNDS = { min: [-560, -84, -400] as V3, max: [560, 240, 600] as V3 };
export const BAY_HOME = BAY.home;
export const BAY_OVERVIEW = { pivot: [-60, 0, 40] as V3, dist: 900, az: 0.42, el: 0.36 };
const SPECIMEN: V3 = BAY.specimen;
const TABLE: V3 = BAY.table;               // centre of the table top
const TABLE_HALF = 96, UNIT = TABLE_HALF / 1.15;  // the task's ±1.15 maps to the table's edge
const SHOULDER: V3 = [TABLE[0], TABLE[1] + 34, TABLE[2] - TABLE_HALF - 22], LINK = 112, HAND_Y = TABLE[1] + 13;
const BOARD: V3 = [TABLE[0], 62, TABLE[2] - TABLE_HALF - 92];
const CONSOLE: V3 = BAY.console;
const CHIP: V3 = BAY.chip;
/** Where the craft goes to watch the arm: further back in a narrow view, so that the table and the board both fit. */
export function armView(aspect: number): { pos: V3; lookAt: V3 } {
  const back = aspect < 1 ? 1 + (1 - aspect) * 1.5 : 1;
  return { pos: [TABLE[0] + 40 * back, 60 + 26 * back, TABLE[2] + 300 * back], lookAt: [TABLE[0], TABLE[1] + 26 + (back - 1) * 40, TABLE[2] - 30] };
}
export const BAY_SPEC: SceneSpec = { key: 'bay-1', cells: [], links: [], sites: [], home: BAY_HOME, overview: BAY_OVERVIEW };
/** A point of the task (x right, y up, ±1.15) on the table: up on the screen is away from the player. */
const onTable = (x: number, y: number): V3 => [TABLE[0] + x * UNIT, TABLE[1], TABLE[2] - y * UNIT];

const UP = new Vector3(0, 1, 0);
function useScreen(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, key: string): CanvasTexture {
  const made = useMemo(() => {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const tex = new CanvasTexture(cv); tex.colorSpace = SRGBColorSpace; tex.minFilter = LinearFilter; tex.generateMipmaps = false;
    return { cv, tex };
  }, [w, h]);
  useEffect(() => () => made.tex.dispose(), [made]);
  useEffect(() => {
    const c = made.cv.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, w, h); draw(c, w, h); made.tex.needsUpdate = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, made]);
  return made.tex;
}
const FONT = '"Inter", "Helvetica Neue", Arial, sans-serif', MONO = '"JetBrains Mono", "SF Mono", Menlo, monospace';

/** Is this device aimed at or selected? */
const useLit = (id: string) => useWorld((s) => (s.selected?.kind === 'device' && s.selected.id === id ? 2 : s.hovered?.kind === 'device' && s.hovered.id === id ? 1 : 0));
/** A thin ring on the floor under a thing that can be selected: it brightens when the thing is aimed at. */
function FocusRing({ id, at, r }: { id: string; at: V3; r: number }) {
  const lit = useLit(id);
  return (
    <mesh position={[at[0], FLOOR + 0.6, at[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[r, r + (lit ? 5 : 2.2), 72]} />
      <meshBasicMaterial color={lit === 2 ? '#9FF3FF' : lit ? '#7FE7FF' : '#4E6A8C'} transparent opacity={lit ? 0.95 : 0.5} toneMapped={false} />
    </mesh>
  );
}

// ── the room ────────────────────────────────────────────────────────────────────────────────────────────────────
function Room() {
  const mats = useMemo(() => ({
    floor: new MeshStandardMaterial({ color: '#0E1420', roughness: 0.32, metalness: 0.86 }),
    wall: new MeshStandardMaterial({ color: '#131A28', roughness: 0.62, metalness: 0.35 }),
    metal: new MeshStandardMaterial({ color: '#8E9BB0', roughness: 0.34, metalness: 0.95 }),
    dark: new MeshStandardMaterial({ color: '#1B2230', roughness: 0.45, metalness: 0.8 }),
    strip: new MeshStandardMaterial({ color: '#0A1626', emissive: '#A9CCFF', emissiveIntensity: 2.2, toneMapped: false }),
    warm: new MeshStandardMaterial({ color: '#1A130C', emissive: '#FFD2A0', emissiveIntensity: 1.3, toneMapped: false }),
    glass: new MeshStandardMaterial({ color: '#9CC4F0', roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.11, side: DoubleSide, depthWrite: false }),
    inlay: new MeshStandardMaterial({ color: '#0A1626', emissive: '#3C6AA8', emissiveIntensity: 0.9, toneMapped: false }),
  }), []);
  useEffect(() => () => { for (const m of Object.values(mats)) m.dispose(); }, [mats]);
  const W = 1320, D = 1180, H = 430, zc = 90;
  return (
    <group name="bay-room">
      <mesh position={[0, FLOOR, zc]} rotation={[-Math.PI / 2, 0, 0]} material={mats.floor}><planeGeometry args={[W, D]} /></mesh>
      {/* fine inlaid lines in the floor: they give the eye a ground to judge height and speed by */}
      {Array.from({ length: 9 }, (_, i) => <mesh key={`fx${i}`} position={[(i - 4) * 150, FLOOR + 0.3, zc]} rotation={[-Math.PI / 2, 0, 0]} material={mats.inlay}><planeGeometry args={[1.1, D]} /></mesh>)}
      {Array.from({ length: 8 }, (_, i) => <mesh key={`fz${i}`} position={[0, FLOOR + 0.3, zc + (i - 3.5) * 150]} rotation={[-Math.PI / 2, 0, 0]} material={mats.inlay}><planeGeometry args={[W, 1.1]} /></mesh>)}
      <mesh position={[0, FLOOR + H, zc]} rotation={[Math.PI / 2, 0, 0]} material={mats.wall}><planeGeometry args={[W, D]} /></mesh>
      <mesh position={[0, FLOOR + H / 2, zc - D / 2]} material={mats.wall}><planeGeometry args={[W, H]} /></mesh>
      <mesh position={[0, FLOOR + H / 2, zc + D / 2]} rotation={[0, Math.PI, 0]} material={mats.wall}><planeGeometry args={[W, H]} /></mesh>
      <mesh position={[-W / 2, FLOOR + H / 2, zc]} rotation={[0, Math.PI / 2, 0]} material={mats.wall}><planeGeometry args={[D, H]} /></mesh>
      <mesh position={[W / 2, FLOOR + H / 2, zc]} rotation={[0, -Math.PI / 2, 0]} material={mats.wall}><planeGeometry args={[D, H]} /></mesh>
      {/* ceiling light bars, and a ring of light above the specimen */}
      {[-360, -120, 120, 360].map((x) => <mesh key={x} position={[x, FLOOR + H - 6, zc + 40]} material={mats.strip}><boxGeometry args={[14, 3, D * 0.72]} /></mesh>)}
      <mesh position={[SPECIMEN[0], FLOOR + H - 10, SPECIMEN[2]]} rotation={[Math.PI / 2, 0, 0]} material={mats.strip}><torusGeometry args={[150, 4, 10, 80]} /></mesh>
      {/* tall glass bays in the back wall, lit from behind, between metal fins */}
      {[-480, -288, -96, 96, 288, 480].map((x) => (
        <group key={x} position={[x, FLOOR + H / 2, zc - D / 2 + 3]}>
          <mesh material={mats.glass}><planeGeometry args={[150, H - 70]} /></mesh>
          <mesh position={[0, -(H - 70) / 2 + 3, 1]} material={mats.strip}><boxGeometry args={[150, 2.4, 1.4]} /></mesh>
          <mesh position={[96, 0, 6]} material={mats.metal}><boxGeometry args={[10, H, 14]} /></mesh>
        </group>
      ))}
      {/* side wall light slots */}
      {[-1, 1].map((sx) => [-260, 40, 340].map((z) => <mesh key={`${sx}${z}`} position={[sx * (W / 2 - 2), FLOOR + 150, z]} material={sx < 0 ? mats.strip : mats.warm}><boxGeometry args={[2, 190, 5]} /></mesh>))}
      {/* a glass partition behind the arm station: a second layer of depth */}
      <mesh position={[-470, FLOOR + 150, 150]} rotation={[0, Math.PI / 2, 0]} material={mats.glass}><planeGeometry args={[420, 300]} /></mesh>
      <mesh position={[-470, FLOOR + 2, 150]} material={mats.metal}><boxGeometry args={[6, 4, 424]} /></mesh>
      <mesh position={[-470, FLOOR + 300, 150]} material={mats.metal}><boxGeometry args={[6, 4, 424]} /></mesh>
    </group>
  );
}

// ── the brain under glass ───────────────────────────────────────────────────────────────────────────────────────
function Specimen() {
  const specimen = useAtlas((s) => s.specimen), lit = useLit('bay:specimen');
  const grp = useRef<Group>(null), halo = useRef<Mesh>(null);
  const built = useMemo(() => {
    if (!specimen) return null;
    const [lo, hi] = specimen.meta.mesh.boundsMm, c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    // atlas millimetres → this room: x right, z (superior) up, y (anterior) towards −z; about ten times life size at 1 unit ≈ 1 cm
    const m = new Matrix4().set(1, 0, 0, -c[0], 0, 0, 1, -c[2], 0, -1, 0, c[1], 0, 0, 0, 1);
    const material = new MeshStandardMaterial({ color: '#E3A9C6', roughness: 0.5, metalness: 0.05, emissive: '#5A2A66', emissiveIntensity: 0.32 });
    const mesh = new Mesh(specimen.geometry as BufferGeometry, material);
    mesh.matrixAutoUpdate = false; mesh.matrix.copy(m); mesh.frustumCulled = false;
    return { mesh, material };
  }, [specimen]);
  useEffect(() => () => built?.material.dispose(), [built]);
  useEffect(() => {
    setBodies('bay-specimen', [{ kind: 'device', id: 'bay:specimen', centre: SPECIMEN, radius: 112, spherePart: 'the atlas surface', bound: { c: SPECIMEN, r: 112 } }]);
    return () => setBodies('bay-specimen', null);
  }, []);
  useFrame(({ clock }) => {
    if (grp.current) grp.current.rotation.y = -0.62 + 0.05 * Math.sin(clock.elapsedTime * 0.25);
    if (halo.current) (halo.current.material as MeshStandardMaterial).emissiveIntensity = (lit ? 2.6 : 1.5) + 0.35 * Math.sin(clock.elapsedTime * 1.4);
  });
  return (
    <group name="bay-specimen">
      <group ref={grp} position={SPECIMEN}>{built && <primitive object={built.mesh} />}</group>
      {!built && <mesh position={SPECIMEN}><sphereGeometry args={[70, 32, 20]} /><meshStandardMaterial color="#3A2A4A" emissive="#5A2A66" emissiveIntensity={0.5} wireframe /></mesh>}
      {/* the glass, the plinth and the ring it stands in */}
      <mesh position={SPECIMEN}><sphereGeometry args={[124, 48, 32]} /><meshStandardMaterial color="#BFD9FF" roughness={0.03} metalness={0.25} transparent opacity={0.085} depthWrite={false} /></mesh>
      <mesh position={[SPECIMEN[0], (FLOOR + SPECIMEN[1] - 92) / 2, SPECIMEN[2]]}><cylinderGeometry args={[58, 74, SPECIMEN[1] - 92 - FLOOR, 48]} /><meshStandardMaterial color="#1B2230" roughness={0.36} metalness={0.9} /></mesh>
      <mesh ref={halo} position={[SPECIMEN[0], SPECIMEN[1] - 90, SPECIMEN[2]]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[62, 2.2, 10, 64]} /><meshStandardMaterial color="#0A1626" emissive="#F3A6D8" emissiveIntensity={1.5} toneMapped={false} /></mesh>
      <pointLight position={[SPECIMEN[0] - 60, SPECIMEN[1] + 150, SPECIMEN[2] + 120]} intensity={2.4} color="#CFE0FF" decay={0} />
      <pointLight position={[SPECIMEN[0] + 130, SPECIMEN[1] - 20, SPECIMEN[2] - 90]} intensity={1.5} color="#FF7FC4" decay={0} />
      <FocusRing id="bay:specimen" at={SPECIMEN} r={96} />
    </group>
  );
}

// ── the arm, its table and its board ────────────────────────────────────────────────────────────────────────────
function Arm() {
  const upper = useRef<Group>(null), fore = useRef<Group>(null), elbow = useRef<Mesh>(null), hand = useRef<Group>(null), tip = useRef<Mesh>(null);
  const target = useRef<Group>(null), ghost = useRef<Mesh>(null), ring = useRef<Mesh>(null);
  const lit = useLit('bay:arm');
  const v = useMemo(() => ({ s: new Vector3(...SHOULDER), e: new Vector3(), w: new Vector3(), d: new Vector3(), q: new Quaternion(), shown: [0, 0] as [number, number] }), []);
  const mats = useMemo(() => ({
    shell: new MeshStandardMaterial({ color: '#E7EDF5', roughness: 0.28, metalness: 0.1 }),
    joint: new MeshStandardMaterial({ color: '#262B36', roughness: 0.38, metalness: 0.85 }),
    tip: new MeshStandardMaterial({ color: '#2A1A10', emissive: '#FFC56B', emissiveIntensity: 1.6, toneMapped: false }),
    top: new MeshStandardMaterial({ color: '#0C111B', roughness: 0.22, metalness: 0.7 }),
    edge: new MeshStandardMaterial({ color: '#0A1626', emissive: '#6FA8E8', emissiveIntensity: 1.1, toneMapped: false }),
  }), []);
  useEffect(() => () => { for (const m of Object.values(mats)) m.dispose(); }, [mats]);
  useEffect(() => {
    // the table (a flat capsule across it) and the shoulder post: low enough that the board behind can be aimed at over them
    const segs = Float32Array.of(TABLE[0] - 62, TABLE[1] + 6, TABLE[2], TABLE[0] + 62, TABLE[1] + 6, TABLE[2], 60, SHOULDER[0], TABLE[1], SHOULDER[2], SHOULDER[0], SHOULDER[1], SHOULDER[2], 24);
    setBodies('bay-arm', [{ kind: 'device', id: 'bay:arm', segs, partNames: ['arm and table'], bound: boundOf(segs) }]);
    return () => setBodies('bay-arm', null);
  }, []);
  const place = (g: Group | null, a: Vector3, b: Vector3) => {
    if (!g) return;
    v.d.copy(b).sub(a);
    const len = v.d.length();
    g.position.copy(a).addScaledVector(v.d, 0.5);
    g.quaternion.copy(v.q.setFromUnitVectors(UP, v.d.normalize()));
    g.scale.set(1, len, 1);
  };
  useFrame(({ clock }, dt) => {
    // the endpoint is the task's cursor and nothing else; a little smoothing only between the 50 ms steps it arrives in
    const k = 1 - Math.exp(-dt / 0.045);
    v.shown[0] += (feed.pos[0] - v.shown[0]) * k; v.shown[1] += (feed.pos[1] - v.shown[1]) * k;
    const p = onTable(v.shown[0], v.shown[1]);
    v.w.set(p[0], HAND_Y + 22, p[2]);
    // two links of equal length: the elbow is where two circles meet (the solution that bends away from the board)
    const dx = v.w.x - v.s.x, dz = v.w.z - v.s.z, dy = v.w.y - v.s.y, flat = Math.hypot(dx, dz), d = Math.min(2 * LINK - 0.5, Math.max(8, Math.hypot(flat, dy)));
    const a = Math.acos(d / (2 * LINK)), phi = Math.atan2(dz, dx), lift = Math.atan2(dy, flat), h = LINK * Math.cos(a), off = LINK * Math.sin(a);
    // along the shoulder→wrist line by h, then sideways (in the horizontal plane) and a little upwards by `off`
    const ux = Math.cos(phi) * Math.cos(lift), uz = Math.sin(phi) * Math.cos(lift), uy = Math.sin(lift), sx = -Math.sin(phi), sz = Math.cos(phi);
    v.e.set(v.s.x + ux * h + sx * off * 0.86, v.s.y + uy * h + off * 0.5, v.s.z + uz * h + sz * off * 0.86);
    place(upper.current, v.s, v.e); place(fore.current, v.e, v.w);
    elbow.current?.position.copy(v.e);
    if (hand.current) { hand.current.position.copy(v.w); hand.current.rotation.y = -phi + Math.PI / 2; }
    if (tip.current) (tip.current.material as MeshStandardMaterial).emissiveIntensity = 1.5 + 4 * feed.flash + (feed.mode === 'live' ? 0.6 : 0);
    const t = feed.target;
    if (target.current) { target.current.visible = !!t; if (t) { const q = onTable(t[0], t[1]); target.current.position.set(q[0], TABLE[1] + 0.8, q[2]); const s = 1 + 0.5 * feed.flash; target.current.scale.set(s, 1, s); } }
    if (ghost.current) { ghost.current.visible = feed.mode !== 'rest'; const g = onTable(feed.ghost[0], feed.ghost[1]); ghost.current.position.set(g[0], TABLE[1] + 1.4, g[2]); }
    if (ring.current) (ring.current.material as MeshStandardMaterial).emissiveIntensity = (lit ? 2 : 1.1) + 0.2 * Math.sin(clock.elapsedTime * 2);
  });
  const R = REACH_TEST.targets ? 0.16 * UNIT : 14;
  return (
    <group name="bay-arm">
      {/* the table: a dark glass top with a lit edge, on a pedestal */}
      <mesh position={[TABLE[0], TABLE[1] - 4, TABLE[2]]} material={mats.top}><boxGeometry args={[TABLE_HALF * 2 + 26, 8, TABLE_HALF * 2 + 26]} /></mesh>
      <mesh ref={ring} position={[TABLE[0], TABLE[1] + 0.4, TABLE[2]]} rotation={[-Math.PI / 2, 0, 0]} material={mats.edge}><ringGeometry args={[TABLE_HALF + 4, TABLE_HALF + 6.5, 4, 1, Math.PI / 4]} /></mesh>
      <mesh position={[TABLE[0], TABLE[1] + 0.3, TABLE[2]]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.7 * UNIT - 0.5, 0.7 * UNIT + 0.5, 64]} /><meshBasicMaterial color="#35507A" transparent opacity={0.7} toneMapped={false} /></mesh>
      <mesh position={[TABLE[0], (FLOOR + TABLE[1] - 8) / 2, TABLE[2]]} material={mats.joint}><cylinderGeometry args={[30, 44, TABLE[1] - 8 - FLOOR, 36]} /></mesh>
      {/* the shoulder post behind the table */}
      <mesh position={[SHOULDER[0], (TABLE[1] + SHOULDER[1]) / 2 - 4, SHOULDER[2]]} material={mats.joint}><cylinderGeometry args={[11, 15, SHOULDER[1] - TABLE[1] + 8, 28]} /></mesh>
      <mesh position={SHOULDER} material={mats.shell}><sphereGeometry args={[14, 28, 20]} /></mesh>
      {/* each link is a unit-length cylinder stretched to the distance between its two joints */}
      <group ref={upper}><mesh material={mats.shell}><cylinderGeometry args={[7.2, 8.6, 1, 24]} /></mesh></group>
      <mesh ref={elbow} material={mats.joint}><sphereGeometry args={[10.5, 24, 18]} /></mesh>
      <group ref={fore}><mesh material={mats.shell}><cylinderGeometry args={[5.4, 6.6, 1, 24]} /></mesh></group>
      {/* a rigid hand: a palm and one extended finger that points at the table. No finger is decoded, so none moves. */}
      <group ref={hand}>
        <mesh material={mats.joint}><sphereGeometry args={[7.4, 20, 16]} /></mesh>
        <mesh position={[0, -8, 0]} material={mats.shell}><boxGeometry args={[11, 12, 6.5]} /></mesh>
        <mesh position={[0, -18, 0]} material={mats.shell}><capsuleGeometry args={[2.3, 8, 6, 12]} /></mesh>
        {[-3.6, 3.6].map((x) => <mesh key={x} position={[x, -14, 0.6]} rotation={[0.9, 0, 0]} material={mats.shell}><capsuleGeometry args={[2, 4, 6, 10]} /></mesh>)}
        <mesh ref={tip} position={[0, -24.5, 0]} material={mats.tip}><sphereGeometry args={[2.7, 16, 12]} /></mesh>
        <pointLight position={[0, -24, 0]} intensity={0.5} color="#FFC56B" distance={90} decay={1.4} />
      </group>
      {/* the target, and the ring that shows where the intention alone would have gone */}
      <group ref={target} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[R - 2.2, R, 48]} /><meshBasicMaterial color="#7CF5C4" toneMapped={false} /></mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[R - 2.2, 48]} /><meshBasicMaterial color="#7CF5C4" transparent opacity={0.16} toneMapped={false} /></mesh>
      </group>
      <mesh ref={ghost} visible={false} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[4.2, 5.6, 32]} /><meshBasicMaterial color="#8FB7FF" toneMapped={false} /></mesh>
      <FocusRing id="bay:arm" at={[TABLE[0], 0, TABLE[2]]} r={TABLE_HALF + 46} />
    </group>
  );
}

function Board() {
  const m = useMission(), lit = useLit('bay:board');
  const n = useRef(0), shown = useRef('');
  const key = useRef(0);
  // the replay's progress is not React state: look a few times a second whether the board must be drawn again
  useFrame(() => { if (++n.current % 8) return; const k = `${feed.mode}|${feed.label}|${feed.results.join('')}|${feed.trial}`; if (k !== shown.current) { shown.current = k; key.current++; useMission.setState({}); } });
  const tex = useScreen(1024, 512, (c, w, h) => {
    c.fillStyle = 'rgba(8,13,22,0.86)'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(140,190,255,0.5)'; c.lineWidth = 3; c.strokeRect(1.5, 1.5, w - 3, h - 3);
    c.fillStyle = '#8FB7FF'; c.font = `600 30px ${MONO}`; c.fillText('MISSION 01 · REACH TEST', 44, 62);
    const replay = feed.mode === 'replay', last = m.last, base = m.baseline;
    c.fillStyle = '#E8EEF8'; c.font = `600 40px ${FONT}`;
    c.fillText(replay ? feed.label : last ? (last.digest === base?.digest ? 'Baseline — the interface as found' : 'Your set-up') : 'No test yet', 44, 122);
    // eight targets
    const res: Array<boolean | null> = Array.from({ length: REACH_TEST.targets }, (_, i) => (replay ? feed.results[i] ?? null : null));
    const hits = replay ? feed.results.filter(Boolean).length : last?.hits ?? 0;
    for (let i = 0; i < res.length; i++) {
      const x = 76 + i * 78, y = 206, r = replay ? res[i] : last ? i < last.hits : null;
      c.beginPath(); c.arc(x, y, 26, 0, Math.PI * 2);
      if (r === true) { c.fillStyle = '#7CF5C4'; c.fill(); } else { c.lineWidth = 4; c.strokeStyle = r === false ? '#FF8A9B' : replay && i === feed.trial ? '#FFFFFF' : '#51607A'; c.stroke(); }
    }
    c.fillStyle = '#FFFFFF'; c.font = `700 150px ${FONT}`; c.textAlign = 'right';
    c.fillText(replay || last ? `${hits}` : '–', w - 190, 250);
    c.fillStyle = '#9FB0C8'; c.font = `500 58px ${FONT}`; c.fillText(`/ ${REACH_TEST.targets}`, w - 50, 250);
    c.textAlign = 'left';
    c.fillStyle = '#C9D4E4'; c.font = `500 30px ${FONT}`;
    const time = !replay && last?.meanTimeS != null ? `${last.meanTimeS.toFixed(1)} s per reach` : replay ? 'replaying at 2.5 ×' : '';
    c.fillText(time, 44, 300);
    c.fillStyle = '#9FB0C8'; c.font = `500 27px ${FONT}`;
    c.fillText(base ? `Baseline ${base.hits} / ${base.targets}` + (m.best ? `   ·   best ${m.best.hits} / ${m.best.targets} in ${m.best.meanTimeS?.toFixed(1) ?? '–'} s` : '') : 'The baseline has not been measured yet', 44, 372);
    c.fillText(`${PASS_HITS} of ${REACH_TEST.targets} is a reliable link`, 44, 412);
    c.fillStyle = '#6F7F98'; c.font = `500 22px ${FONT}`;
    c.fillText('Same 8 targets and the same noise every time · a scripted operator · simulated', 44, 470);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, `${key.current}|${m.last?.digest}|${m.baseline?.digest}|${m.best?.digest}|${m.tests}`);
  useEffect(() => {
    const segs = Float32Array.of(BOARD[0] - 100, BOARD[1], BOARD[2], BOARD[0] + 100, BOARD[1], BOARD[2], 58);
    setBodies('bay-board', [{ kind: 'device', id: 'bay:board', segs, partNames: ['screen'], bound: boundOf(segs) }]);
    return () => setBodies('bay-board', null);
  }, []);
  return (
    <group name="bay-board" position={BOARD}>
      <mesh><planeGeometry args={[256, 128]} /><meshBasicMaterial map={tex} transparent toneMapped={false} /></mesh>
      <mesh position={[0, 0, -1.2]}><planeGeometry args={[262, 134]} /><meshStandardMaterial color={lit ? '#9FF3FF' : '#35507A'} emissive={lit ? '#7FE7FF' : '#1B2C48'} emissiveIntensity={lit ? 1.4 : 0.6} roughness={0.3} metalness={0.6} /></mesh>
      {[-118, 118].map((x) => <mesh key={x} position={[x, -(BOARD[1] - FLOOR) / 2 - 62, -3]}><boxGeometry args={[5, BOARD[1] - FLOOR - 62, 5]} /><meshStandardMaterial color="#8E9BB0" roughness={0.34} metalness={0.95} /></mesh>)}
    </group>
  );
}

function Console() {
  const info = useTask((s) => s.info), status = useTask((s) => s.status), busy = useMission((s) => s.busy), lit = useLit('bay:console');
  const id = info?.decoderId ?? 'linear', fitted = info?.calibration?.scores[id]?.r2, now = info?.evaluation?.scores[id]?.r2;
  const pct = (v: number | undefined) => (v == null ? '–' : `${Math.round(Math.max(0, v) * 100)} %`);
  const tex = useScreen(512, 320, (c, w, h) => {
    c.fillStyle = 'rgba(8,13,22,0.92)'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#8FB7FF'; c.font = `600 22px ${MONO}`; c.fillText('DECODER', 28, 44);
    c.fillStyle = '#FFFFFF'; c.font = `700 46px ${FONT}`; c.fillText(DECODER_NAME[id] ?? id, 28, 104);
    c.fillStyle = '#C9D4E4'; c.font = `500 25px ${FONT}`;
    c.fillText(`Held-out fit: ${pct(fitted)} when fitted`, 28, 158);
    c.fillText(`${pct(now)} under present conditions`, 28, 194);
    const ok = info?.current;
    c.fillStyle = status !== 'ready' || busy === 'calibrating' ? '#FFD08A' : ok ? '#7CF5C4' : '#FF8A9B'; c.font = `600 25px ${FONT}`;
    c.fillText(status !== 'ready' || busy === 'calibrating' ? 'Fitting…' : ok ? 'Fitted for this set-up' : 'Out of date: calibrate', 28, 250);
    c.fillStyle = '#6F7F98'; c.font = `500 19px ${FONT}`; c.fillText(`rig ${info?.rig.nearUm ?? '–'} µm · threshold ${info?.rig.threshK ?? '–'} × noise`, 28, 292);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, `${id}|${fitted}|${now}|${info?.current}|${status}|${busy}|${info?.rig.nearUm}|${info?.rig.threshK}`);
  useEffect(() => {
    const c: V3 = [CONSOLE[0], CONSOLE[1] + 26, CONSOLE[2]];
    setBodies('bay-console', [{ kind: 'device', id: 'bay:console', centre: c, radius: 52, spherePart: 'console', bound: { c, r: 52 } }]);
    return () => setBodies('bay-console', null);
  }, []);
  return (
    <group name="bay-console" position={CONSOLE} rotation={[0, -0.5, 0]}>
      <mesh position={[0, (FLOOR - CONSOLE[1]) / 2, -8]}><boxGeometry args={[16, CONSOLE[1] - FLOOR, 12]} /><meshStandardMaterial color="#262B36" roughness={0.38} metalness={0.85} /></mesh>
      <group position={[0, 28, 0]} rotation={[-0.5, 0, 0]}>
        <mesh position={[0, 0, -1.6]}><boxGeometry args={[86, 56, 3]} /><meshStandardMaterial color={lit ? '#9FF3FF' : '#1B2230'} emissive={lit ? '#7FE7FF' : '#101826'} emissiveIntensity={lit ? 1.2 : 0.4} roughness={0.36} metalness={0.9} /></mesh>
        <mesh><planeGeometry args={[80, 50]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
      </group>
      <FocusRing id="bay:console" at={[0, 0, 0]} r={40} />
    </group>
  );
}

/** The chip on its stand: a way into the studio's engineering view. */
function ChipStand() {
  const lit = useLit('bay:chip'), die = useRef<Mesh>(null);
  useEffect(() => {
    const c: V3 = [CHIP[0], CHIP[1] + 30, CHIP[2]];
    setBodies('bay-chip', [{ kind: 'device', id: 'bay:chip', centre: c, radius: 46, spherePart: 'chip', bound: { c, r: 46 } }]);
    return () => setBodies('bay-chip', null);
  }, []);
  useFrame(({ clock }) => { if (die.current) die.current.rotation.y = clock.elapsedTime * 0.25; });
  return (
    <group name="bay-chip" position={CHIP}>
      <mesh position={[0, (FLOOR - CHIP[1]) / 2, 0]}><cylinderGeometry args={[20, 30, CHIP[1] - FLOOR, 32]} /><meshStandardMaterial color="#1B2230" roughness={0.36} metalness={0.9} /></mesh>
      <mesh position={[0, 3, 0]}><cylinderGeometry args={[34, 34, 6, 40]} /><meshStandardMaterial color="#8E9BB0" roughness={0.3} metalness={0.95} /></mesh>
      <group ref={die as never} position={[0, 34, 0]} rotation={[0.5, 0, 0]}>
        <mesh><boxGeometry args={[30, 2.4, 30]} /><meshStandardMaterial color="#10151F" roughness={0.25} metalness={0.9} /></mesh>
        <mesh position={[0, 1.4, 0]}><boxGeometry args={[19, 0.8, 19]} /><meshStandardMaterial color="#3A2F12" emissive="#FFB060" emissiveIntensity={lit ? 1.6 : 0.8} roughness={0.3} metalness={0.9} toneMapped={false} /></mesh>
        {Array.from({ length: 28 }, (_, i) => { const side = i % 4, k = Math.floor(i / 4) - 3, p = k * 3.6; const x = side === 0 ? p : side === 1 ? 13.4 : side === 2 ? p : -13.4, z = side === 0 ? 13.4 : side === 1 ? p : side === 2 ? -13.4 : p; return <mesh key={i} position={[x, 1.3, z]}><boxGeometry args={[1.8, 0.5, 1.8]} /><meshStandardMaterial color="#F0C590" roughness={0.3} metalness={0.9} /></mesh>; })}
      </group>
      <mesh position={[0, 34, 0]}><sphereGeometry args={[30, 32, 20]} /><meshStandardMaterial color="#BFD9FF" roughness={0.03} metalness={0.25} transparent opacity={0.08} depthWrite={false} /></mesh>
      <FocusRing id="bay:chip" at={[0, 0, 0]} r={44} />
    </group>
  );
}

/** The pad the craft leaves from and comes back to. */
function LaunchPad() {
  const at: V3 = [BAY_HOME.pos[0], FLOOR, BAY_HOME.pos[2]];
  return (
    <group position={at}>
      <mesh position={[0, 1.2, 0]}><cylinderGeometry args={[44, 50, 2.4, 48]} /><meshStandardMaterial color="#1B2230" roughness={0.36} metalness={0.9} /></mesh>
      <mesh position={[0, 2.6, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[30, 33, 64]} /><meshBasicMaterial color="#7FE7FF" toneMapped={false} /></mesh>
      <mesh position={[0, 2.6, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[10, 11.2, 48]} /><meshBasicMaterial color="#7FE7FF" transparent opacity={0.6} toneMapped={false} /></mesh>
    </group>
  );
}

const BAY_KEYS = (k: string) => k.startsWith('bay-');
export function BayStage({ active }: { active: boolean }) {
  const quality = useWorld((s) => s.quality);
  const bg = useMemo(() => new Color('#070A11'), []);
  return (
    <Canvas frameloop={active ? 'always' : 'never'} dpr={quality === 'high' ? [1, 2] : quality === 'balanced' ? [1, 1.5] : [1, 1]} camera={{ fov: (controller.fovY * 180) / Math.PI, near: 0.6, far: 5200, position: BAY_HOME.pos }} gl={{ antialias: true, powerPreference: 'high-performance' }} data-testid="bay-canvas">
      <color attach="background" args={[bg]} />
      <Driver spec={BAY_SPEC} embodied on={active} scope={BAY_KEYS} fog={{ color: '#070A11', density: 0.00062 }} />
      <hemisphereLight args={['#BFD4FF', '#11151F', 0.85]} />
      <directionalLight position={[-300, 620, 420]} intensity={1.5} color="#E8F0FF" />
      <directionalLight position={[420, 260, -380]} intensity={0.5} color="#FFB9DC" />
      <Environment resolution={quality === 'low' ? 64 : 128} frames={1}>
        <color attach="background" args={['#05070B']} />
        <Lightformer form="rect" intensity={3.2} color="#BFD6FF" position={[0, 320, 60]} rotation={[Math.PI / 2, 0, 0]} scale={[900, 260, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#9FC2FF" position={[0, 90, -520]} scale={[1200, 320, 1]} />
        <Lightformer form="rect" intensity={1.1} color="#FFD2A0" position={[640, 60, 60]} rotation={[0, -Math.PI / 2, 0]} scale={[900, 200, 1]} />
        <Lightformer form="rect" intensity={1.0} color="#A9CCFF" position={[-640, 60, 60]} rotation={[0, Math.PI / 2, 0]} scale={[900, 200, 1]} />
        <Lightformer form="circle" intensity={1.4} color="#F3A6D8" position={[SPECIMEN[0], 20, SPECIMEN[2]]} scale={140} />
      </Environment>
      <Room />
      <Specimen />
      <Arm />
      <Board />
      <Console />
      <ChipStand />
      <LaunchPad />
      <NavScene place="bay" />
      <Craft />
    </Canvas>
  );
}
