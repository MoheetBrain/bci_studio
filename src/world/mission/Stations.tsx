// What the mission adds to the block of tissue: places to find your way by, and the electronics of the array as a row
// of things that can be flown to, aimed at and selected.
//
//   the arrival ring        where the craft comes in and where the way back to the brain is;
//   the model boundary      a ring between the five-cell circuit and the array. Flying through it changes WHICH MODEL
//                           RUNS — the two are separate models and nothing computed in one feeds the other;
//   the signal chain        eight blocks above the array, in the order a spike passes through them. Three kinds, drawn
//                           differently: computed in the running task (solid), summarised there by a statistical rule
//                           (banded), not in the running task at all (ghosted).
// These are DESIGNED places of the game. They are not anatomy and nothing in tissue corresponds to them.
import { useEffect, useMemo, useRef } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Color, type Group, type Mesh, type MeshStandardMaterial } from 'three';
import type { PickBody, V3 } from '../flight';
import { ARRAY_CENTRE } from '../model/layout';
import { ARRIVAL_GATE, BOUNDARY as BOUNDARY_AT, BOUNDARY_Z as BOUNDARY_AT_Z, EXIT_GATE } from '../model/places';
import { STAGES, type Stage } from '../model/mission';
import { setBodies } from '../pickRegistry';
import { rt } from '../runtime';
import { useWorld } from '../worldStore';
import { useJourney } from '../journey/journeyStore';
import { useMission } from './mission';

/** Where the model boundary is crossed (z), with a little slack either way so that hovering on it does not flicker. */
export const BOUNDARY_Z = BOUNDARY_AT_Z;
export const BOUNDARY: V3 = BOUNDARY_AT;
const RAIL_Y = ARRAY_CENTRE[1] + 196, RAIL_Z = ARRAY_CENTRE[2], PITCH = 84;
export const stagePos = (i: number): V3 => [ARRAY_CENTRE[0] + (i - (STAGES.length - 1) / 2) * PITCH, RAIL_Y, RAIL_Z];
/** A pose from which the whole chain can be read. */
export const CHAIN_VIEW = { pos: [ARRAY_CENTRE[0], RAIL_Y + 60, RAIL_Z + 470] as V3, lookAt: [ARRAY_CENTRE[0], RAIL_Y - 10, RAIL_Z] as V3 };

const STATUS_COL: Record<Stage['status'], string> = { live: '#7FE7FF', 'stand-in': '#C9B8FF', bypassed: '#7C879C' };
const SHORT: Record<string, string> = { contact: 'contact', afe: 'front end', adc: 'ADC', filter: 'filter', detector: 'threshold', counts: 'counts', decoder: 'decoder', arm: 'arm' };

function Block({ stage, i, near }: { stage: Stage; i: number; near: boolean }) {
  const id = `stage:${stage.id}`, p = stagePos(i);
  const lit = useWorld((s) => (s.selected?.kind === 'device' && s.selected.id === id ? 2 : s.hovered?.kind === 'device' && s.hovered.id === id ? 1 : 0));
  const seen = useMission((s) => s.seen.includes(stage.id));
  const core = useRef<Mesh>(null), col = STATUS_COL[stage.status], ghost = stage.status === 'bypassed';
  useFrame(({ clock }) => {
    const m = core.current?.material as MeshStandardMaterial | undefined;
    if (!m) return;
    // a counted spike runs down the chain: each live stage answers a little later than the one before it
    let s = 0;
    for (let c = 1; c <= 8; c++) s = Math.max(s, rt.site[c]);
    const wave = ghost ? 0 : Math.max(0, s - i * 0.09);
    // the body stays dark: what a block is, is said by its frame and its slot; a counted spike only warms it for a moment
    m.emissiveIntensity = (ghost ? 0.015 : 0.04) + 0.3 * wave + (lit === 2 ? 0.05 : lit ? 0.03 : 0) + 0.01 * Math.sin(clock.elapsedTime * 1.6 + i);
  });
  return (
    <group position={p} name={id}>
      <mesh ref={core}><boxGeometry args={[44, 30, 30]} /><meshStandardMaterial color="#101827" emissive={col} emissiveIntensity={0.04} roughness={0.42} metalness={0.55} transparent={ghost} opacity={ghost ? 0.38 : 1} /></mesh>
      {/* a lit slot on the face the craft comes from, so that the block reads as a device and not as a slab */}
      {!ghost && <mesh position={[0, 0, 15.3]}><planeGeometry args={[26, 3.2]} /><meshBasicMaterial color={col} fog={false} /></mesh>}
      {/* a frame that says what kind of stage it is without relying on colour: solid, banded, or open */}
      <mesh><boxGeometry args={[47, 33, 33]} /><meshBasicMaterial color={lit ? '#FFFFFF' : col} wireframe transparent opacity={lit ? 0.95 : ghost ? 0.3 : 0.55} fog={false} /></mesh>
      {stage.status === 'stand-in' && [-9, 0, 9].map((y) => <mesh key={y} position={[0, y, 15.4]}><planeGeometry args={[40, 1.6]} /><meshBasicMaterial color="#0F1624" fog={false} /></mesh>)}
      {(near || lit > 0) && <Html position={[0, 27, 0]} center zIndexRange={[4, 0]}><span className={`w-tag${lit === 2 ? ' accent' : ''}`} data-testid={`stage-tag-${stage.id}`}>{lit === 2 ? '◉ ' : seen ? '✓ ' : ''}{SHORT[stage.id]}{lit > 0 ? (ghost ? ' · bypassed' : stage.status === 'stand-in' ? ' · stand-in' : '') : ''}</span></Html>}
    </group>
  );
}

function Chain() {
  const near = useJourney((s) => s.station === 'array');
  useEffect(() => {
    setBodies('stages', STAGES.map((s, i): PickBody => { const c = stagePos(i); return { kind: 'device', id: `stage:${s.id}`, centre: c, radius: 27, spherePart: s.status === 'live' ? 'signal chain' : s.status === 'stand-in' ? 'signal chain · stand-in' : 'signal chain · bypassed', bound: { c, r: 27 } }; }));
    return () => setBodies('stages', null);
  }, []);
  const a = stagePos(0), b = stagePos(STAGES.length - 1);
  return (
    <group name="signal-chain">
      {/* the rail the blocks sit on, and the ribbon that comes up to it from the array's shanks */}
      <mesh position={[(a[0] + b[0]) / 2, RAIL_Y - 19, RAIL_Z]}><boxGeometry args={[b[0] - a[0] + 70, 3, 40]} /><meshStandardMaterial color="#2A3142" roughness={0.36} metalness={0.9} /></mesh>
      <mesh position={[(a[0] + b[0]) / 2, RAIL_Y, RAIL_Z]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[1.6, 1.6, b[0] - a[0], 8]} /><meshStandardMaterial color="#0F1624" emissive="#7FE7FF" emissiveIntensity={0.9} /></mesh>
      {STAGES.map((s, i) => <Block key={s.id} stage={s} i={i} near={near} />)}
      {near && <Html position={[(a[0] + b[0]) / 2, RAIL_Y + 62, RAIL_Z]} center zIndexRange={[3, 0]}><span className="w-tag" data-testid="chain-tag">the electronics · a spike passes left to right</span></Html>}
    </group>
  );
}

/** A ring to fly through, with what it means written on it when the craft is near. */
function Gate({ at, r, col, text, testid, turn = 0 }: { at: V3; r: number; col: string; text: string; testid: string; /** Turned about the vertical: 0 = flown through along z, π/2 = along x. */ turn?: number }) {
  const g = useRef<Group>(null), show = useRef(false), tag = useRef<HTMLSpanElement | null>(null);
  const c = useMemo(() => new Color(col), [col]);
  useFrame(({ camera, clock }) => {
    if (g.current) g.current.rotation.z = clock.elapsedTime * 0.05;
    const d = Math.hypot(camera.position.x - at[0], camera.position.y - at[1], camera.position.z - at[2]), on = d < 620;
    if (on !== show.current) { show.current = on; if (tag.current) tag.current.style.opacity = on ? '1' : '0'; }
  });
  return (
    <group position={at} rotation={[0, turn, 0]}>
      <group ref={g}>
        <mesh><torusGeometry args={[r, 1.5, 8, 96]} /><meshBasicMaterial color={c} transparent opacity={0.75} fog={false} /></mesh>
        {Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return <mesh key={i} position={[Math.cos(a) * r, Math.sin(a) * r, 0]}><sphereGeometry args={[3, 10, 8]} /><meshBasicMaterial color={c} fog={false} /></mesh>; })}
      </group>
      <Html position={[0, r + 16, 0]} center zIndexRange={[3, 0]}><span ref={tag} className="w-tag" style={{ opacity: 0, transition: 'opacity .3s' }} data-testid={testid}>{text}</span></Html>
    </group>
  );
}

export function MissionStations() {
  return (
    <>
      <Gate at={ARRIVAL_GATE} r={70} col="#F3A6D8" text="arrival ring · fly back through it to return to the whole brain" testid="gate-arrival" />
      <Gate at={EXIT_GATE} r={74} col="#9CF6FF" turn={Math.PI / 2} text="uplink · the counts leave the tissue here · fly through: to the decoder and the arm" testid="gate-exit" />
      <Gate at={BOUNDARY} r={150} col="#C9B8FF" text="model boundary · the five-cell circuit ends here · beyond: 24 tuned units at 8 contacts" testid="gate-boundary" />
      <Chain />
    </>
  );
}
