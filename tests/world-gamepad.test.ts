// A game controller as an input of the world, checked on the pure module (no browser, no real controller):
//   · a stick at rest — or not quite at rest, as worn sticks are — asks for nothing; past the dead zone the response
//     starts at zero (no step), reaches exactly 1 at the full throw and is never longer than 1, in any direction;
//   · up on the left stick is forward and up on the right stick looks up (the browser reports both downwards); the
//     inverted option flips only the look; small turns are slower than proportional, the full throw is the full rate;
//   · the triggers are up minus down; a button is down past half-way, whichever form the browser reports it in;
//   · a press and a release are told from held; a tap and a hold of one button are two different things, each once;
//   · the controller in use stays in use, and another takes over only by one of its buttons, while the first is at rest;
//   · in Decoder Pilot the stick gives a direction and one of the task's two speeds — and the task's own code for it
//     is one of its eight directions;
//   · a controller that reports nothing usable, or rubbish, asks for nothing;
//   · every button the help lists has a name on every kind of controller.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  B, BUTTON_NAME, LOOK_CURVE, PAD_BUTTONS, PAD_HELP, PILOT_SLOW_BELOW, REST, STICK_DEAD, controlName, curved, familyOf, holdStep, newHold, pickPad, pilotIntent, pressed, readPad,
  released, shortName, stick, trigger, type PadButton, type RawPad,
} from '../src/world/gamepad.ts';
import { intentCode, intentOf } from '../src/world/model/pilot.ts';

const raw = (o: { lx?: number; ly?: number; rx?: number; ry?: number; down?: number[]; values?: Record<number, number>; id?: string; mapping?: string; connected?: boolean } = {}): RawPad => ({
  id: o.id ?? 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', mapping: o.mapping ?? 'standard', connected: o.connected ?? true,
  axes: [o.lx ?? 0, o.ly ?? 0, o.rx ?? 0, o.ry ?? 0],
  buttons: Array.from({ length: 17 }, (_, i) => { const v = o.values?.[i] ?? (o.down?.includes(i) ? 1 : 0); return { pressed: v > 0.5, value: v }; }),
});
const close = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test('a stick: nothing at rest or inside the dead zone, no step at its edge, exactly 1 at the full throw, never more', () => {
  assert.deepEqual(stick(0, 0), [0, 0]);
  assert.deepEqual(stick(0.1, -0.1), [0, 0], 'a worn stick that does not centre asks for nothing');
  assert.deepEqual(stick(STICK_DEAD, 0), [0, 0]);
  const just = stick(STICK_DEAD + 0.001, 0);
  assert.ok(just[0] > 0 && just[0] < 0.002, 'the response starts from zero at the edge of the dead zone');
  close(stick(1, 0)[0], 1); close(stick(0, -1)[1], -1);
  // a square-gated stick reports a corner as (1, 1): the request is still one unit long, on the diagonal
  const corner = stick(1, 1);
  close(Math.hypot(corner[0], corner[1]), 1); close(corner[0], corner[1]);
  for (let a = 0; a < 6.3; a += 0.37) for (const r of [0.2, 0.5, 0.9, 1.3]) {
    const v = stick(Math.cos(a) * r, Math.sin(a) * r), n = Math.hypot(v[0], v[1]);
    assert.ok(n <= 1 + 1e-12, 'never longer than 1');
    if (n > 0) close(Math.atan2(v[1], v[0]), Math.atan2(Math.sin(a), Math.cos(a)), 1e-9);
  }
  // monotonic along a ray
  let last = -1;
  for (let r = 0; r <= 1.0001; r += 0.02) { const n = stick(r, 0)[0]; assert.ok(n >= last); last = n; }
  assert.deepEqual(stick(NaN, Infinity), [0, 0], 'rubbish asks for nothing');
});

test('directions as the player means them: stick up is forward, and looks up; inverting flips the look only', () => {
  const f = readPad(raw({ ly: -1, ry: -1 }));
  close(f.move[1], 1); close(f.move[0], 0); assert.ok(f.look[1] > 0.99, 'right stick up looks up');
  const g = readPad(raw({ lx: 1, rx: 1 }));
  close(g.move[0], 1); close(g.look[0], 1);
  const inv = readPad(raw({ ly: -1, ry: -1 }), { invertY: true });
  close(inv.move[1], 1); assert.ok(inv.look[1] < -0.99, 'inverted: up looks down — and the left stick is unchanged');
  // no negative zero leaks out (it would compare unequal in a deep comparison of states)
  assert.ok(Object.is(readPad(raw({ lx: 1 })).move[1], 0) && Object.is(readPad(raw({ rx: 1 })).look[1], 0));
});

test('turning: a small deflection turns more slowly than in proportion, the full throw is the full rate', () => {
  const half = curved([0.5, 0]), full = curved([1, 0]);
  close(full[0], 1); close(half[0], Math.pow(0.5, LOOK_CURVE));
  assert.ok(half[0] < 0.5 && half[0] > 0.2);
  const d = curved([0.3, 0.4]);
  close(Math.atan2(d[1], d[0]), Math.atan2(0.4, 0.3)); close(Math.hypot(d[0], d[1]), Math.pow(0.5, LOOK_CURVE));
  assert.deepEqual(curved([0, 0]), [0, 0]);
  // the left stick is NOT curved: half-way is half speed
  close(readPad(raw({ ly: -(STICK_DEAD + (1 - STICK_DEAD) / 2) })).move[1], 0.5);
});

test('triggers and buttons: up minus down; a button is down past half-way in either form the browser may use', () => {
  close(trigger(0), 0); close(trigger(0.05), 0); close(trigger(1), 1); assert.ok(trigger(0.5) > 0.4 && trigger(0.5) < 0.5);
  close(readPad(raw({ values: { [B.rt]: 1 } })).lift, 1);
  close(readPad(raw({ values: { [B.lt]: 1 } })).lift, -1);
  close(readPad(raw({ values: { [B.rt]: 1, [B.lt]: 1 } })).lift, 0);
  const f = readPad(raw({ down: [B.south, B.left] }));
  assert.ok(f.down[B.south] && f.down[B.left] && !f.down[B.east] && f.active);
  assert.equal(f.down.length, PAD_BUTTONS);
  // some browsers give bare numbers for buttons
  const bare = readPad({ id: 'x', axes: [0, 0, 0, 0], buttons: [1, 0, 0.4, 0.6, 0, 0, 0, 0, 0, 0, 0, 0] });
  assert.ok(bare.down[0] && !bare.down[1] && !bare.down[2] && bare.down[3] && !bare.down[15]);
  // a trigger pulled a little is "pressed" to the browser long before it is fully in: its VALUE is how far
  const soft = readPad({ id: 'x', axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, (_, i) => (i === B.rt ? { pressed: true, value: 0.3 } : { pressed: false, value: 0 })) });
  close(soft.lift, trigger(0.3)); assert.ok(soft.lift > 0.2 && soft.lift < 0.3 && !soft.down[B.rt], 'a third of the way is a third of the lift, and not yet "down"');
  // …and "pressed" without a value still counts
  assert.ok(readPad({ id: 'x', axes: [0, 0, 0, 0], buttons: [{ pressed: true }] }).down[0]);
});

test('at rest, missing or unplugged: nothing is asked', () => {
  for (const r of [null, undefined, raw({ connected: false, ly: -1, down: [0] })]) { const f = readPad(r); assert.equal(f, REST); assert.equal(f.active, false); }
  const f = readPad(raw());
  assert.deepEqual([f.move, f.look, f.lift, f.active], [[0, 0], [0, 0], 0, false]);
  assert.ok(!readPad({ id: 'short', axes: [], buttons: [] }).active, 'a device with no axes and no buttons asks for nothing');
});

test('presses and releases are edges: held is neither', () => {
  const a = readPad(raw()), b = readPad(raw({ down: [B.south] })), c = readPad(raw({ down: [B.south, B.north] })), d = readPad(raw({ down: [B.north] }));
  assert.deepEqual(pressed(a, b), [B.south]); assert.deepEqual(released(a, b), []);
  assert.deepEqual(pressed(b, c), [B.north], 'the button that was already down is not pressed again');
  assert.deepEqual(pressed(c, d), []); assert.deepEqual(released(c, d), [B.south]);
  assert.deepEqual(pressed(b, b), []); assert.deepEqual(released(b, b), []);
});

test('one button, two meanings: a tap acts on release, a hold acts once while held and is then not a tap', () => {
  const h = newHold();
  assert.equal(holdStep(h, false, 0.016), null);
  assert.equal(holdStep(h, true, 0.016), null); assert.equal(holdStep(h, true, 0.1), null);
  assert.equal(holdStep(h, false, 0.016), 'tap');
  assert.equal(holdStep(h, false, 0.016), null, 'once');
  const got: Array<string | null> = [];
  for (let i = 0; i < 60; i++) got.push(holdStep(h, true, 1 / 60));
  assert.equal(got.filter((x) => x === 'hold').length, 1, 'a hold acts once however long it lasts');
  assert.ok(got.indexOf('hold') >= 40 && got.indexOf('hold') <= 43, 'after about 0.7 s');
  assert.equal(holdStep(h, false, 0.016), null, 'letting go after a hold is not a tap as well');
  // a press that lasts a single reading with no time passing is still a tap
  assert.equal(holdStep(h, true, 0), null); assert.equal(holdStep(h, false, 0), 'tap');
});

test('which controller: the one in use stays; another takes over by a button, and only while the first is at rest', () => {
  assert.equal(pickPad([], -1), -1); assert.equal(pickPad([null, null], -1), -1);
  assert.equal(pickPad([null, raw()], -1), 1, 'the first usable one');
  assert.equal(pickPad([raw(), raw({ ly: -1 })], 0), 0, 'a stick on another controller does not take over');
  assert.equal(pickPad([raw(), raw({ down: [B.south] })], 0), 1, 'a button on another one does');
  assert.equal(pickPad([raw({ ly: -1 }), raw({ down: [B.south] })], 0), 0, 'not while the one in use is being used');
  assert.equal(pickPad([null, raw()], 0), 1, 'the one in use was unplugged: the other is used');
  assert.equal(pickPad([{ id: 'thing', axes: [0, 0], buttons: [0, 0] }, raw()], -1), 1, 'a device with too few axes and buttons is not a controller here');
  assert.equal(pickPad([raw({ connected: false })], 0), -1);
});

test('Decoder Pilot: the stick is a direction at one of two speeds, and the task codes it as one of its eight directions', () => {
  assert.deepEqual(pilotIntent([0, 0], false), { x: 0, y: 0, slow: false });
  assert.equal(pilotIntent([1, 0], false).slow, false);
  assert.equal(pilotIntent([PILOT_SLOW_BELOW - 0.01, 0], false).slow, true, 'pushed part-way: the slow intent');
  assert.equal(pilotIntent([1, 0], true).slow, true, 'or with brake held');
  // through the task's own code: 8 directions, 2 speeds, nothing in between
  const seen = new Set<number>();
  for (let a = 0; a < 6.3; a += 0.05) for (const r of [0.3, 1]) {
    const f = readPad(raw({ lx: Math.cos(a) * (STICK_DEAD + r * (1 - STICK_DEAD)), ly: -Math.sin(a) * (STICK_DEAD + r * (1 - STICK_DEAD)) })), i = pilotIntent(f.move, false), code = intentCode(i.x, i.y, i.slow);
    assert.ok(code >= 1 && code <= 17 && code !== 9, `a code of the task (${code})`);
    seen.add(code);
    const [vx, vy] = intentOf(code), want = Math.atan2(Math.sin(a), Math.cos(a)), got = Math.atan2(vy, vx);
    assert.ok(Math.abs(Math.atan2(Math.sin(got - want), Math.cos(got - want))) <= Math.PI / 8 + 1e-6, 'the nearest of the eight directions');
    assert.equal(code > 9, r < PILOT_SLOW_BELOW, 'slow only when pushed part-way');
  }
  assert.equal(seen.size, 16, 'all eight directions at both speeds can be reached');
  assert.equal(intentCode(0, 0, false), 0, 'a stick at rest is no intent');
});

test('what the buttons are called: by maker, with a name for everything the help lists', () => {
  assert.equal(familyOf('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'), 'xbox');
  assert.equal(familyOf('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'playstation');
  assert.equal(familyOf('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'), 'nintendo');
  assert.equal(familyOf('Some Pad 3000'), 'generic');
  assert.equal(shortName('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'), 'Xbox Wireless Controller');
  assert.equal(shortName('054c-0ce6-DualSense Wireless Controller'), 'DualSense Wireless Controller');
  assert.equal(shortName(''), 'Controller');
  // by POSITION: the bottom face button selects on every controller, whatever letter is printed on it
  assert.deepEqual([BUTTON_NAME.xbox.south, BUTTON_NAME.playstation.south, BUTTON_NAME.nintendo.south], ['A', '✕', 'B']);
  const used = new Set<string>();
  for (const g of PAD_HELP) for (const [controls, what] of g.rows) {
    assert.ok(what.length > 3);
    for (const c of controls) { used.add(c); for (const fam of ['xbox', 'playstation', 'nintendo', 'generic'] as const) assert.ok(controlName(fam, c).length > 0); }
  }
  // every button of the layout is either listed or deliberately unused — none is listed that does not exist
  for (const c of used) assert.ok(c === 'lstick' || c === 'rstick' || c in B, c);
  const unlisted = (Object.keys(B) as PadButton[]).filter((b) => !used.has(b));
  assert.deepEqual(unlisted, [], 'every button of the standard layout has a stated use');
});
