// The wayfinding model (src/world/model/places.ts): destinations, districts, routes, gates and the local map.
// What is checked: that the places a player is sent to exist where the scene draws them, that a route leads there
// without turning back, that the two models' sides are crossed through the boundary ring, and that being at a
// destination's viewpoint counts as having reached it. Navigation only — no model reads any of this.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARRAY_CENTRE, BLOCK, CIRCUIT_CENTRE, EXEMPLAR } from '../src/world/model/layout.ts';
import {
  ARRIVAL, ARRIVAL_GATE, BAY, BOUNDARY, BOUNDARY_Z, DEST, DESTS, EXIT_GATE, MAP_BOX, RAIL, destsOf, dist, districtAt, legTowards, lengthOf, mapXY, passedGate, railX, reachedAt,
  routeTo, sayDistance, type DestId,
} from '../src/world/model/places.ts';

const inBlock = (p: readonly number[]) => [0, 1, 2].every((k) => p[k] >= BLOCK.min[k] && p[k] <= BLOCK.max[k]);
const BAY_BOUNDS = { min: [-560, -84, -400], max: [560, 240, 600] };

test('every destination has a number, a purpose and an action; ids are unique; each place is numbered 1…n', () => {
  assert.equal(new Set(DESTS.map((d) => d.id)).size, DESTS.length);
  for (const place of ['bay', 'brain', 'cortex'] as const) assert.deepEqual(destsOf(place).map((d) => d.n), destsOf(place).map((_, i) => i + 1));
  for (const d of DESTS) { assert.ok(d.name.length > 3 && d.short.length > 2 && d.purpose.length > 30 && d.action.length > 15 && d.kind.length > 5, d.id); assert.equal(DEST[d.id], d); }
  assert.deepEqual(destsOf('cortex').map((d) => d.id), ['cx-arrival', 'cx-neuron', 'cx-circuit', 'cx-population', 'cx-recording', 'cx-exit'], 'six places in the tissue, in the order a signal is followed');
  assert.equal(destsOf('bay').length, 4);
});

test('the tissue’s destinations stand where the scene’s own layout puts their landmarks, inside the block', () => {
  for (const d of destsOf('cortex')) { assert.ok(inBlock(d.at), `${d.id} beacon`); assert.ok(inBlock(d.view.pos), `${d.id} viewpoint`); }
  assert.ok(dist(DEST['cx-neuron'].at, EXEMPLAR.origin) < 40, 'the neuron’s beacon is at the reconstructed neuron');
  assert.ok(dist(DEST['cx-circuit'].at, CIRCUIT_CENTRE) < 40, 'the circuit’s beacon is at the five cells');
  assert.ok(Math.hypot(DEST['cx-population'].at[0] - ARRAY_CENTRE[0], DEST['cx-population'].at[2] - ARRAY_CENTRE[2]) < 1, 'the population’s beacon is over the array');
  assert.equal(DEST['cx-recording'].at[2], RAIL.z);
  assert.ok(inBlock(EXIT_GATE) && inBlock(ARRIVAL_GATE));
  assert.ok(EXIT_GATE[0] > railX(RAIL.stages - 1) + 100, 'the uplink gate is past the last block of the rail');
  for (const d of destsOf('bay')) assert.ok([0, 1, 2].every((k) => d.view.pos[k] >= BAY_BOUNDS.min[k] && d.view.pos[k] <= BAY_BOUNDS.max[k]), `${d.id} viewpoint is in the room`);
  assert.ok(dist(DEST['hq-brain'].view.lookAt, BAY.specimen) < 1);
});

test('districts follow the block’s long axis, and a destination’s viewpoint is in its own district and within its reach', () => {
  assert.equal(districtAt(ARRIVAL.pos), 'arrival');
  assert.equal(districtAt([40, 10, 330]), 'neuron');
  assert.equal(districtAt(CIRCUIT_CENTRE), 'circuit');
  assert.equal(districtAt([85, 10, BOUNDARY_Z + 1]), 'circuit'); assert.equal(districtAt([85, 10, BOUNDARY_Z - 1]), 'population');
  assert.equal(districtAt([140, 220, -400]), 'recording');
  assert.equal(districtAt(EXIT_GATE), 'exit');
  for (const d of destsOf('cortex')) {
    assert.equal(districtAt(d.view.pos), d.district, `${d.id}: its viewpoint is in its district`);
    assert.equal(reachedAt('cortex', d.view.pos)?.id, d.id, `${d.id}: arriving at its viewpoint counts as reaching it`);
  }
  for (const d of destsOf('bay')) assert.equal(reachedAt('bay', d.view.pos)?.id, d.id, d.id);
  // arriving in the tissue is not yet being at the neuron, and nothing is "reached" on the whole brain
  assert.equal(reachedAt('cortex', ARRIVAL.pos)?.id, 'cx-arrival');
  assert.equal(reachedAt('brain', [0, 0, 0]), null);
  // far from everything: nowhere
  assert.equal(reachedAt('cortex', [-700, -300, 100]), null);
});

test('a route starts at the craft, ends at the destination’s viewpoint, and crosses the model boundary through the ring', () => {
  const r = routeTo('cortex', ARRIVAL.pos, 'cx-exit')!;
  assert.deepEqual(r.points[0], ARRIVAL.pos);
  assert.deepEqual(r.points.at(-1), DEST['cx-exit'].view.pos);
  assert.ok(r.points.some((p) => p === BOUNDARY), 'it goes through the middle of the boundary ring');
  assert.ok(r.length >= dist(ARRIVAL.pos, DEST['cx-exit'].view.pos) - 1e-9 && Math.abs(r.length - lengthOf(r.points)) < 1e-9);
  // along the route the craft only ever goes forward along the block
  for (let i = 1; i < r.points.length; i++) assert.ok(r.points[i][2] <= r.points[i - 1][2] + 1e-9, `corner ${i} is not behind corner ${i - 1}`);
  // and back again, the other way
  const back = routeTo('cortex', DEST['cx-recording'].view.pos, 'cx-neuron')!;
  assert.ok(back.points.some((p) => p === BOUNDARY));
  for (let i = 1; i < back.points.length; i++) assert.ok(back.points[i][2] >= back.points[i - 1][2] - 1e-9);
  // a destination of the same district is one straight leg
  assert.equal(routeTo('cortex', [100, 60, 450], 'cx-neuron')!.points.length, 2);
});

test('a route never asks the player to turn back: a corner already passed is dropped, wherever the craft has wandered', () => {
  const to: DestId = 'cx-recording';
  // half-way between the circuit's viewpoint and the ring: the circuit's own corner is behind, the ring is next
  const mid: [number, number, number] = [78, 30, 20], r = routeTo('cortex', mid, to)!;
  assert.equal(r.points[1], BOUNDARY, 'the next corner is the ring, not the circuit viewpoint behind the craft');
  // from anywhere in the block a route exists, begins where the craft is, and is no shorter than the straight line
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let k = 0; k < 300; k++) {
    const p: [number, number, number] = [BLOCK.min[0] + rnd() * (BLOCK.max[0] - BLOCK.min[0]), BLOCK.min[1] + rnd() * (BLOCK.max[1] - BLOCK.min[1]), BLOCK.min[2] + rnd() * (BLOCK.max[2] - BLOCK.min[2])];
    for (const d of destsOf('cortex')) {
      const x = routeTo('cortex', p, d.id)!;
      assert.deepEqual(x.points[0], p); assert.deepEqual(x.points.at(-1), d.view.pos);
      assert.ok(x.points.length >= 2 && x.points.length <= 6);
      assert.ok(x.length >= dist(p, d.view.pos) - 1e-6);
      assert.ok(x.points.every((q) => q.every(Number.isFinite)));
    }
  }
  // in the bay a route is one straight leg; on the whole brain there is none; a destination of another place has none here
  assert.equal(routeTo('bay', BAY.home.pos, 'hq-brain')!.points.length, 2);
  assert.equal(routeTo('brain', [0, 0, 0], 'brain-motor'), null);
  assert.equal(routeTo('bay', BAY.home.pos, 'cx-neuron'), null);
});

test('a trip to another place names its first leg: bay → brain map → entrance → tissue, and back through the uplink gate', () => {
  assert.deepEqual(legTowards('bay', 'cx-circuit').via, 'hq-brain');
  assert.deepEqual(legTowards('brain', 'cx-circuit').via, 'brain-motor');
  assert.deepEqual(legTowards('cortex', 'hq-arm').via, 'cx-exit');
  assert.deepEqual(legTowards('cortex', 'brain-motor').via, 'cx-arrival');
  assert.equal(legTowards('brain', 'hq-arm').via, null);
  assert.deepEqual(legTowards('cortex', 'cx-neuron'), { via: 'cx-neuron', say: '' });
});

test('a gate is passed only by flying through its ring in its direction', () => {
  const g = EXIT_GATE;
  assert.equal(passedGate([g[0] - 10, g[1], g[2]], [g[0] + 10, g[1], g[2]], g, 74, 0, 1), true);
  assert.equal(passedGate([g[0] + 10, g[1], g[2]], [g[0] - 10, g[1], g[2]], g, 74, 0, 1), false, 'not backwards');
  assert.equal(passedGate([g[0] - 10, g[1] + 90, g[2]], [g[0] + 10, g[1] + 90, g[2]], g, 74, 0, 1), false, 'not past its rim');
  assert.equal(passedGate([g[0] - 30, g[1], g[2]], [g[0] - 10, g[1], g[2]], g, 74, 0, 1), false, 'not before reaching it');
  // the arrival ring: leaving is flying back out (towards +z); arriving through it from behind does not count
  const a = ARRIVAL_GATE;
  assert.equal(passedGate([a[0], a[1], a[2] - 5], [a[0], a[1], a[2] + 5], a, 70, 2, 1), true);
  assert.equal(passedGate([a[0], a[1] + 40, a[2] + 40], ARRIVAL.pos, a, 70, 2, 1), false, 'the arrival glide does not leave');
  assert.ok(ARRIVAL.pos[2] < ARRIVAL_GATE[2], 'the craft arrives in front of the ring it came through');
});

test('the local map shows every destination of its place inside its frame; distances are said in the place’s units', () => {
  for (const place of ['bay', 'cortex'] as const) {
    for (const d of destsOf(place)) { const [x, y] = mapXY(place, d.at); assert.ok(x > 0.02 && x < 0.98 && y > 0.02 && y < 0.98, `${d.id} at ${x.toFixed(2)}, ${y.toFixed(2)}`); }
    assert.ok(MAP_BOX[place].x[1] > MAP_BOX[place].x[0] && MAP_BOX[place].z[1] > MAP_BOX[place].z[0]);
  }
  // further along the block is further up the map
  assert.ok(mapXY('cortex', DEST['cx-recording'].at)[1] < mapXY('cortex', DEST['cx-arrival'].at)[1]);
  assert.equal(sayDistance('cortex', 243), '245 µm'); assert.equal(sayDistance('cortex', 1330), '1.33 mm'); assert.equal(sayDistance('bay', 490), '4.9 m');
});
