// WHERE THINGS ARE, AS PLACES A PLAYER CAN NAME AND GO TO. Pure module (tests/world-places.test.ts).
//
// The world had travel (fly anywhere) and little wayfinding (know where you are, where a thing is, how to get there).
// This file is the wayfinding model, after Lynch's five elements as Totten applies them to levels:
//
//   districts   regions the craft can be "in": in the tissue they follow the block's long axis, in the order the
//               signal chain is taught — arrival → neuron → circuit → (model boundary) → population → recording → exit;
//   nodes       the destinations themselves: a named point with a purpose and one meaningful action;
//   landmarks   what a destination is recognised by (the reconstructed neuron, the five cells, the gold tips, the rail);
//   paths       the guidance route: a line through the destinations' viewpoints, drawn in the world on request;
//   edges       the model boundary ring and the two gates (arrival, uplink).
//
// EVERYTHING HERE IS A DESIGNED PLACE OF THE GAME. A route is navigation guidance. It is not an axon, a tract or any
// other anatomical pathway, and nothing in a model reads it. Positions are scene units of the place they belong to
// (µm in the tissue; about a centimetre in the bay), taken from the layout the scenes already use.
import { ARRAY_CENTRE, CIRCUIT_CENTRE, EXEMPLAR, type V3 } from './layout.ts';

export type { V3 };
export type PlaceId = 'bay' | 'brain' | 'cortex';
export type DestId =
  | 'hq-arm' | 'hq-decoder' | 'hq-workbench' | 'hq-brain'
  | 'brain-motor'
  | 'cx-arrival' | 'cx-neuron' | 'cx-circuit' | 'cx-population' | 'cx-recording' | 'cx-exit';
export type District = 'arrival' | 'neuron' | 'circuit' | 'population' | 'recording' | 'exit';

export interface Dest {
  id: DestId;
  place: PlaceId;
  /** Order within its place (1…): the number drawn on its beacon and in the list. */
  n: number;
  name: string;
  /** Two or three words, for the beacon and the map. */
  short: string;
  /** What it is for — one sentence, in ordinary words. */
  purpose: string;
  /** The one meaningful thing to do there. */
  action: string;
  /** Where its beacon stands (and what "distance to it" is measured to). */
  at: V3;
  /** Where a route ends and assisted travel puts the craft: a pose from which the place reads. */
  view: { pos: V3; lookAt: V3 };
  /** Being this close to `at` (and in its district, in the tissue) counts as having been there. */
  reach: number;
  district?: District;
  /** The selectable thing of the scene this destination stands for, if any (pick id). */
  device?: string;
  /** What kind of thing it is, said honestly on its card. */
  kind: string;
}

// ── the research bay (headquarters) ─────────────────────────────────────────────────────────────────────────────
/** Layout of the bay's stations (the bay scene draws them from these). */
export const BAY = {
  specimen: [70, 34, -150] as V3,
  table: [-300, -34, 150] as V3,
  console: [-124, -52, 210] as V3,
  chip: [372, -42, 40] as V3,
  home: { pos: [150, 6, 520] as V3, lookAt: [-70, 8, 20] as V3 },
};

// ── the tissue ──────────────────────────────────────────────────────────────────────────────────────────────────
/** Where the mission's craft arrives: high and back, so that every destination of the block lies ahead in one view. */
export const ARRIVAL = { pos: [95, 150, 620] as V3, lookAt: [78, 0, 120] as V3 };
/** The ring the craft came in through: flying back out through it returns to the whole brain. */
export const ARRIVAL_GATE: V3 = [95, 158, 712];
/** Between the five-cell circuit and the population: flying through changes which model runs. */
export const BOUNDARY_Z = -170;
export const BOUNDARY: V3 = [85, 10, BOUNDARY_Z];
/** The signal chain's rail above the array (see mission/Stations.tsx). */
export const RAIL = { y: ARRAY_CENTRE[1] + 196, z: ARRAY_CENTRE[2], pitch: 84, stages: 8 };
export const railX = (i: number): number => ARRAY_CENTRE[0] + (i - (RAIL.stages - 1) / 2) * RAIL.pitch;
/** Past the last block of the chain: the uplink gate. Flying through it goes to the bay — where the decoded output is used. */
export const EXIT_GATE: V3 = [railX(RAIL.stages - 1) + 170, RAIL.y, RAIL.z];

export const DESTS: Dest[] = [
  // headquarters
  { id: 'hq-arm', place: 'bay', n: 1, name: 'Arm and reach test', short: 'BCI experiment', kind: 'designed place · fiction',
    purpose: 'The output a BCI exists for: a virtual arm that only the decoder can move, and the test that scores it.',
    action: 'Run the reach test, or take the arm yourself.',
    at: [BAY.table[0], BAY.table[1] + 40, BAY.table[2]], view: { pos: [BAY.table[0] + 40, 86, BAY.table[2] + 300], lookAt: [BAY.table[0], BAY.table[1] + 26, BAY.table[2] - 30] }, reach: 330, device: 'bay:arm' },
  { id: 'hq-decoder', place: 'bay', n: 2, name: 'Decoder lab', short: 'Decoder lab', kind: 'designed place · fitted models',
    purpose: 'Where spike counts become a movement command: choose a decoder and fit it to the present signals.',
    action: 'Choose a decoder and calibrate it.',
    at: [BAY.console[0], BAY.console[1] + 60, BAY.console[2]], view: { pos: [BAY.console[0] + 70, 10, BAY.console[2] + 170], lookAt: [BAY.console[0], BAY.console[1] + 30, BAY.console[2]] }, reach: 200, device: 'bay:console' },
  { id: 'hq-workbench', place: 'bay', n: 3, name: 'Engineering workbench', short: 'Workbench', kind: 'designed place · opens the precise tools',
    purpose: 'The precise side of the lab: the full waveform chain, the chip’s logic and the decoder bench, with every parameter.',
    action: 'Open a workbench — signal chain, experiment, decoder or chip.',
    at: [BAY.chip[0], BAY.chip[1] + 70, BAY.chip[2]], view: { pos: [BAY.chip[0] - 30, 14, BAY.chip[2] + 180], lookAt: [BAY.chip[0], BAY.chip[1] + 30, BAY.chip[2]] }, reach: 210, device: 'bay:chip' },
  { id: 'hq-brain', place: 'bay', n: 4, name: 'Brain map', short: 'Brain map', kind: 'measured anatomy (atlas)',
    purpose: 'The whole brain is the map of this world. Regions with something to investigate have an entrance.',
    action: 'Go to the brain and choose a region.',
    at: [BAY.specimen[0], BAY.specimen[1] + 130, BAY.specimen[2]], view: { pos: [BAY.specimen[0] + 60, 44, BAY.specimen[2] + 300], lookAt: BAY.specimen }, reach: 350, device: 'bay:specimen' },
  // the whole brain
  { id: 'brain-motor', place: 'brain', n: 1, name: 'Motor cortex entrance', short: 'Entrance', kind: 'atlas region: left precentral gyrus',
    purpose: 'The fold in front of the central sulcus. Movement-related activity is recorded here in intracortical BCI studies.',
    action: 'Go in: a block of illustrative cortex with two models running in it.',
    at: [0, 0, 0], view: { pos: [0, 0, 0], lookAt: [0, 0, 0] }, reach: 0 },
  // the tissue, in the order the signal chain is taught
  { id: 'cx-arrival', place: 'cortex', n: 1, name: 'Arrival · cortical overview', short: 'Overview', district: 'arrival', kind: 'designed place',
    purpose: 'One view of the whole block: a neuron, a small circuit, a population, the electrodes that listen, and the way out.',
    action: 'Look down the block, then follow the route to the neuron.',
    at: ARRIVAL.pos, view: ARRIVAL, reach: 130 },
  { id: 'cx-neuron', place: 'cortex', n: 2, name: 'The neuron', short: 'Neuron', district: 'neuron', kind: 'reconstructed shape + a separate membrane model',
    purpose: 'One cell, up close: branches that collect input, a body that adds it up, and an all-or-nothing pulse — the action potential.',
    action: 'Send it a pulse of current and watch whether it fires.',
    at: [EXEMPLAR.origin[0], EXEMPLAR.origin[1] + 34, EXEMPLAR.origin[2]], view: { pos: [150, 62, 404], lookAt: [EXEMPLAR.origin[0], EXEMPLAR.origin[1] + 30, EXEMPLAR.origin[2]] }, reach: 165 },
  { id: 'cx-circuit', place: 'cortex', n: 3, name: 'The circuit', short: 'Circuit', district: 'circuit', kind: 'five-cell model (leaky integrate-and-fire)',
    purpose: 'How cells compute together: inputs arrive through synapses, add up over a few milliseconds, and the target fires only if the sum crosses its threshold.',
    action: 'Change when an input arrives and see whether the target fires. Listen from outside with two contacts.',
    at: [CIRCUIT_CENTRE[0], CIRCUIT_CENTRE[1] + 30, CIRCUIT_CENTRE[2]], view: { pos: [72, 52, 196], lookAt: [22, 0, -12] }, reach: 250 },
  { id: 'cx-population', place: 'cortex', n: 4, name: 'The population', short: 'Population', district: 'population', kind: 'population model: 24 tuned units',
    purpose: 'Movement is not in one cell. Each of 24 units fires a little more for one direction; together they carry an intention.',
    action: 'Watch which units light as the intention changes direction.',
    at: [ARRAY_CENTRE[0], ARRAY_CENTRE[1] + 40, ARRAY_CENTRE[2]], view: { pos: [140, 44, -392], lookAt: [140, -36, -700] }, reach: 340 },
  { id: 'cx-recording', place: 'cortex', n: 5, name: 'Recording array and electronics', short: 'Recording', district: 'recording', kind: 'observation + signal-chain models',
    purpose: 'What an instrument gets is not what the neurons do: eight contacts hear spikes through distance and noise, and electronics turn that into counts.',
    action: 'Follow a spike along the rail, stage by stage. Move the array; set the threshold.',
    at: [ARRAY_CENTRE[0], RAIL.y + 40, RAIL.z], view: { pos: [140, RAIL.y + 52, -322], lookAt: [140, RAIL.y - 14, RAIL.z] }, reach: 400 },
  { id: 'cx-exit', place: 'cortex', n: 6, name: 'Uplink · to the decoder and the arm', short: 'Uplink', district: 'exit', kind: 'designed gate',
    purpose: 'Where the counts leave the tissue. Beyond the gate is the bay: the decoder, the arm and the workbench.',
    action: 'Fly through to return to the bay with your set-up.',
    at: EXIT_GATE, view: { pos: [EXIT_GATE[0] - 150, EXIT_GATE[1] + 26, EXIT_GATE[2] + 200], lookAt: EXIT_GATE }, reach: 285 },
];
export const DEST: Record<DestId, Dest> = Object.fromEntries(DESTS.map((d) => [d.id, d])) as Record<DestId, Dest>;
export const destsOf = (place: PlaceId): Dest[] => DESTS.filter((d) => d.place === place);
export const isDestId = (s: unknown): s is DestId => typeof s === 'string' && s in DEST;

export const dist = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// ── districts of the tissue ─────────────────────────────────────────────────────────────────────────────────────
export const DISTRICT_NAME: Record<District, string> = {
  arrival: 'Cortical overview', neuron: 'The neuron', circuit: 'The circuit', population: 'The population', recording: 'Recording array', exit: 'Uplink',
};
/** Which district of the tissue a point is in. The block is laid out along z, so this is mostly "how far along". */
export function districtAt(p: readonly number[]): District {
  if (p[2] > 505) return 'arrival';
  if (p[2] > 222) return 'neuron';
  if (p[2] > BOUNDARY_Z) return 'circuit';
  if (dist(p, EXIT_GATE) < 285) return 'exit';
  return p[1] > 84 ? 'recording' : 'population';
}
const DEST_OF_DISTRICT: Record<District, DestId> = { arrival: 'cx-arrival', neuron: 'cx-neuron', circuit: 'cx-circuit', population: 'cx-population', recording: 'cx-recording', exit: 'cx-exit' };
export const destOfDistrict = (d: District): Dest => DEST[DEST_OF_DISTRICT[d]];

/** The destination a craft at `p` has reached, if any: inside its reach and (in the tissue) in its district. */
export function reachedAt(place: PlaceId, p: readonly number[]): Dest | null {
  if (place === 'brain') return null;
  const here = place === 'cortex' ? districtAt(p) : null;
  let best: Dest | null = null, bd = Infinity;
  for (const d of DESTS) {
    if (d.place !== place) continue;
    if (here && d.district !== here) continue;
    const r = dist(p, d.at) / d.reach;
    if (r < 1 && r < bd) { bd = r; best = d; }
  }
  return best;
}

// ── routes ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** Waypoints of the tissue's guidance graph: the destinations' viewpoints, and the middle of the boundary ring. */
const NODES: Record<string, V3> = {
  'cx-arrival': DEST['cx-arrival'].view.pos, 'cx-neuron': DEST['cx-neuron'].view.pos, 'cx-circuit': DEST['cx-circuit'].view.pos,
  boundary: BOUNDARY, 'cx-population': DEST['cx-population'].view.pos, 'cx-recording': DEST['cx-recording'].view.pos, 'cx-exit': DEST['cx-exit'].view.pos,
};
const EDGES: Array<[string, string]> = [
  ['cx-arrival', 'cx-neuron'], ['cx-arrival', 'cx-circuit'], ['cx-neuron', 'cx-circuit'], ['cx-circuit', 'boundary'],
  ['boundary', 'cx-population'], ['boundary', 'cx-recording'], ['cx-population', 'cx-recording'], ['cx-recording', 'cx-exit'], ['cx-population', 'cx-exit'],
];
const NEIGH: Record<string, string[]> = (() => { const m: Record<string, string[]> = {}; for (const k of Object.keys(NODES)) m[k] = []; for (const [a, b] of EDGES) { m[a].push(b); m[b].push(a); } return m; })();
/** The graph node a point of the tissue belongs to: its district's own, or the boundary when the point is at the ring. */
function nodeAt(p: readonly number[]): string { return Math.abs(p[2] - BOUNDARY_Z) < 60 ? 'boundary' : DEST_OF_DISTRICT[districtAt(p)]; }
function shortest(from: string, to: string): string[] {
  const d: Record<string, number> = { [from]: 0 }, prev: Record<string, string> = {}, open = new Set(Object.keys(NODES));
  while (open.size) {
    let u = '', bu = Infinity;
    for (const k of open) if ((d[k] ?? Infinity) < bu) { bu = d[k]; u = k; }
    if (!u || u === to) break;
    open.delete(u);
    for (const v of NEIGH[u]) { const alt = bu + dist(NODES[u], NODES[v]); if (alt < (d[v] ?? Infinity)) { d[v] = alt; prev[v] = u; } }
  }
  const out = [to];
  while (out[0] !== from && prev[out[0]]) out.unshift(prev[out[0]]);
  return out[0] === from ? out : [to];
}

export interface Route {
  to: DestId;
  /** From the craft to the destination's viewpoint, corner by corner. The first point is the craft. */
  points: V3[];
  /** Length along the corners, in the place's units. */
  length: number;
  /** Straight-line distance from the craft to the destination's beacon. */
  direct: number;
}
export function lengthOf(points: readonly V3[]): number { let s = 0; for (let i = 1; i < points.length; i++) s += dist(points[i - 1], points[i]); return s; }

/**
 * The guidance route from `from` to a destination of the same place. In the bay it is one straight leg (an open room);
 * in the tissue it goes through the viewpoints of the districts in between, and through the boundary ring when the
 * destination is on the other side — so that the route itself takes the player through the model boundary.
 * Corners the craft has already passed are dropped, so the route never asks the player to turn back.
 */
export function routeTo(place: PlaceId, from: readonly number[], to: DestId): Route | null {
  const d = DEST[to];
  if (!d || d.place !== place || place === 'brain') return null;
  const start: V3 = [from[0], from[1], from[2]];
  let pts: V3[];
  if (place === 'bay') pts = [start, d.view.pos];
  else {
    const mid = shortest(nodeAt(from), to).map((k) => NODES[k]);
    // already nearer to the corner after next than this corner is: skip this corner
    while (mid.length > 1 && dist(start, mid[1]) < dist(mid[0], mid[1])) mid.shift();
    // standing on the first corner: nothing to draw up to it
    if (mid.length > 1 && dist(start, mid[0]) < 24) mid.shift();
    pts = [start, ...mid];
  }
  return { to, points: pts, length: lengthOf(pts), direct: dist(start, d.at) };
}

/** Which destination of the present place leads towards a destination of ANOTHER place (the first leg of a longer trip). */
export function legTowards(here: PlaceId, to: DestId): { via: DestId | null; say: string } {
  const d = DEST[to];
  if (d.place === here) return { via: to, say: '' };
  if (here === 'bay') return { via: 'hq-brain', say: d.place === 'brain' ? 'through the brain map' : 'through the brain map, then in at the motor cortex' };
  if (here === 'brain') return d.place === 'cortex' ? { via: 'brain-motor', say: 'in at the motor cortex entrance' } : { via: null, say: 'back to the bay' };
  // in the tissue: the bay is through the uplink gate, the brain through the arrival ring
  return d.place === 'bay' ? { via: 'cx-exit', say: 'through the uplink gate' } : { via: 'cx-arrival', say: 'back out through the arrival ring' };
}

// ── gates ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** Has the craft, moving from `a` to `b`, passed through a ring of radius `r` centred on `c` whose axis is `axis` (0 = x, 2 = z)? */
export function passedGate(a: readonly number[], b: readonly number[], c: readonly number[], r: number, axis: 0 | 2, dir: 1 | -1): boolean {
  const s0 = (a[axis] - c[axis]) * dir, s1 = (b[axis] - c[axis]) * dir;
  if (!(s0 < 0 && s1 >= 0)) return false;
  const t = s0 / (s0 - s1), o = axis === 0 ? 2 : 0;
  const y = a[1] + (b[1] - a[1]) * t - c[1], u = a[o] + (b[o] - a[o]) * t - c[o];
  return Math.hypot(y, u) <= r;
}

// ── the local map ───────────────────────────────────────────────────────────────────────────────────────────────
/** The part of each place that the local map shows, seen from above: [x0, x1] left→right, [z0, z1] top→bottom. */
export const MAP_BOX: Record<Exclude<PlaceId, 'brain'>, { x: [number, number]; z: [number, number] }> = {
  cortex: { x: [-430, 790], z: [-980, 800] },
  bay: { x: [-560, 560], z: [-330, 640] },
};
/** A point of a place on its local map, as fractions of the map's width and height (0…1; may fall outside). */
export function mapXY(place: Exclude<PlaceId, 'brain'>, p: readonly number[]): [number, number] {
  const b = MAP_BOX[place];
  return [(p[0] - b.x[0]) / (b.x[1] - b.x[0]), (p[2] - b.z[0]) / (b.z[1] - b.z[0])];
}
/** A distance in words: µm in the tissue (mm from 1000 up), metres in the bay (1 unit ≈ 1 cm). */
export function sayDistance(place: PlaceId, d: number): string {
  if (place === 'bay') return `${(d / 100).toFixed(d < 1000 ? 1 : 0)} m`;
  return d >= 1000 ? `${(d / 1000).toFixed(2)} mm` : `${Math.round(d / 5) * 5} µm`;
}
