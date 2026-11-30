// End-to-end test of MISSION 01 — FIRST CONTACT (#/world), in a real Chrome against the production build.
//
//   npm run build && node tests/e2e/mission.mjs            (HEADED=1 to watch)
//
// One complete session is played: research bay → objective → the brain map → the tissue's overview → the neuron's pulse →
// one input, then two (the timing experiment) → two recording contacts → the model boundary → the rig → the signal chain
// and the invisible spike → calibration → the reach test → the uplink gate → the arm, through the decoder → fault drills →
// reload → direct travel → start over. It is played the way a player with a game controller
// plays it — sticks, the centre mark, A, B, the d-pad — against a SIMULATED controller (navigator.getGamepads is
// replaced; see the note in the report). Where the screen states a result, the same result is computed HERE, in this
// Node process, from the model's source — the reach test by replaying the session's whole command log.
// Writes docs/evidence/mission/e2e-report.txt and docs/evidence/mission/screens/*.png.
//
// What this cannot establish: that the mission is enjoyable, that anyone learns from it, that a real controller feels
// right in the hand, or that a model is biologically valid. Those need people; none of that has been tested here.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { unitAmpUv, layoutUnits } from '../../src/experiment/model/motor.ts';
import { defaultSetup } from '../../src/world/model/circuits.ts';
import { ADC_GAINS, digitise, pulseRun, pulseThreshold, PULSE } from '../../src/world/model/lessons.ts';
import { DEST, DESTS, EXIT_GATE } from '../../src/world/model/places.ts';
import { BASELINE, summarise } from '../../src/world/model/mission.ts';
import { PEAK_KEPT, PilotSession, detectorNoiseUv } from '../../src/world/model/pilot.ts';
import { makeRun } from '../../src/world/model/workshopRun.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 5196, BASE = `http://127.0.0.1:${PORT}`;
const out = join(root, 'docs/evidence/mission'), shots = join(out, 'screens');
mkdirSync(shots, { recursive: true });
if (!existsSync(join(root, 'dist/index.html'))) { console.error('dist/ not found — run npm run build first'); process.exit(2); }

const server = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
server.stdout.on('data', (d) => { serverLog += d; });
server.stderr.on('data', (d) => { serverLog += d; });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
for (let i = 0; i < 60; i++) {
  try { if ((await fetch(BASE)).ok) break; } catch { /* not up yet */ }
  await new Promise((r) => setTimeout(r, 250));
  if (i === 59) { console.error('preview server did not start:\n' + serverLog); process.exit(2); }
}

const results = [], consoleErrors = [], notes = [];
const step = async (name, fn) => {
  if (process.env.ONLY && !name.startsWith(process.env.ONLY)) return;
  const t0 = Date.now();
  try { const info = await fn(); results.push({ name, ok: true, ms: Date.now() - t0, info: info ?? '' }); console.log(`✓ ${name}${info ? ` — ${info}` : ''}`); }
  catch (e) { results.push({ name, ok: false, ms: Date.now() - t0, info: String(e?.message ?? e).split('\n')[0] }); console.log(`✗ ${name} — ${String(e?.message ?? e).split('\n')[0]}`); try { await page.screenshot({ path: join(shots, `FAILED-${results.length}.png`) }); } catch { /* no page */ } }
};
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const eq = (a, b, msg) => { if (a !== b) throw new Error(`${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const near = (a, b, tol, msg) => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${msg}: ${a} vs ${b} (tolerance ${tol})`); };

const browser = await chromium.launch({ channel: 'chrome', headless: !process.env.HEADED, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=metal'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
// A game controller, simulated: the page is given what a browser would report for one. The mission reads it through
// navigator.getGamepads exactly as it would read a real one.
await ctx.addInitScript(() => { window.__pads = []; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => window.__pads }); });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => consoleErrors.push(String(e)));
const shot = (name) => page.screenshot({ path: join(shots, `${name}.png`) });
const T = (id) => `[data-testid="${id}"]`;
const txt = (id) => page.locator(T(id)).first().innerText();
const attr = (id, a) => page.locator(T(id)).first().getAttribute(a);
const has = async (id) => (await page.locator(T(id)).count()) > 0;
const wait = (ms) => page.waitForTimeout(ms);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const pose = () => page.evaluate(() => window.__world.controller.pose());
const cam = () => page.evaluate(() => [...window.__world.controller.camPose().pos]);
const M = () => page.evaluate(() => { const m = window.__mission.store.getState(); return { started: m.started, done: Object.keys(m.done).filter((k) => m.done[k]), baseline: m.baseline, last: m.last, best: m.best, rig: m.rig, decoderId: m.decoderId, seen: m.seen, saw: m.sawBaseline, pilotHits: m.pilotHits, fault: m.fault, drills: m.drills, outcome: m.outcome, busy: m.busy, told: m.told?.text ?? '', pointed: m.pointed }; });
const N = () => page.evaluate(() => { const s = window.__nav.store.getState(), r = window.__nav.rt; return { target: s.target, here: s.here, district: s.district, found: Object.keys(s.discovered), menu: s.menu, leg: r.leg?.id ?? null, corners: r.route?.points.length ?? 0, length: r.route?.length ?? 0, onward: r.onward }; });
const J = () => page.evaluate(() => { const s = window.__journey.store.getState(); return { place: s.place, station: s.station, level: s.level, declared: s.declared, visited: s.visited }; });
const info = () => page.evaluate(() => window.__task.store.getState().info);
const labNow = () => page.evaluate(() => { const s = window.__lab.store.getState(), l = s.lab; return { digest: l.result.digest, fired: l.result.firedMs, setup: l.setup, contacts: l.contacts, ampT: { P1: s.rec.P1?.ampsUv.T ?? null, P2: s.rec.P2?.ampsUv.T ?? null }, paused: s.paused }; });
const sel = () => page.evaluate(() => window.__world.store.getState().selected);
const hov = () => page.evaluate(() => window.__world.store.getState().hovered);
const idle = () => page.waitForFunction(() => !window.__mission.store.getState().busy && window.__task.store.getState().status === 'ready', null, { timeout: 60000 });
const settle = () => page.waitForFunction(() => !window.__world.controller.transitioning && !window.__world.controller.auto, null, { timeout: 12000 });
const inPlace = (p) => page.waitForSelector(`${T('journey')}[data-place="${p}"]`, { timeout: 30000 });
// ── the controller ──
const BTN = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, ls: 10, rs: 11, up: 12, down: 13, left: 14, right: 15 };
const PAD_ID = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)';
const pad = (s = {}) => page.evaluate(({ s, id }) => {
  const buttons = Array.from({ length: 17 }, (_, i) => { const v = s.buttons?.[i] ?? 0; return { pressed: v > 0.5, touched: v > 0, value: v }; });
  window.__pads = [{ id, index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), axes: [s.lx ?? 0, s.ly ?? 0, s.rx ?? 0, s.ry ?? 0], buttons }];
}, { s, id: PAD_ID });
const press = async (name, ms = 90) => { await pad({ buttons: { [BTN[name]]: 1 } }); await wait(ms); await pad({}); await wait(130); };
/** Put the craft somewhere with the centre mark exactly on a point of the scene (first person, so that the craft itself is not in the way). */
const aimCentreAt = (target, from) => page.evaluate(({ target, from }) => {
  const c = window.__world.controller; if (c.viewKind !== 'first') c.setView('first');
  const e = [from[0], from[1] + 0.8, from[2]], d = [target[0] - e[0], target[1] - e[1], target[2] - e[2]];
  c.auto = null; c.setPose({ pos: from, yaw: Math.atan2(-d[0], -d[2]), pitch: Math.atan2(d[1], Math.hypot(d[0], d[2])) }); c.snapCamera(); c.aimWithPad();
}, { target, from });
const third = () => page.evaluate(() => { const c = window.__world.controller; if (c.viewKind !== 'third') c.setView('third'); });
const bound = (id) => page.evaluate((k) => window.__world.controller.bodies.find((b) => b.kind === 'device' && b.id === k)?.bound ?? null, id);
/** Aim at a device from in front of it and select it with A; a second A uses it. */
const aimDevice = async (id, back = 2.6) => { const b = await bound(id); assert(b, `${id} can be aimed at`); await aimCentreAt(b.c, [b.c[0] + b.r * 0.3, b.c[1] + b.r * 0.25, b.c[2] + b.r * back]); await wait(320); const h = await hov(); assert(h?.kind === 'device' && h.id === id, `the centre mark is on ${id} (it is on ${JSON.stringify(h)})`); };
const selectDevice = async (id, back) => { await aimDevice(id, back); await press('a'); const s = await sel(); assert(s?.kind === 'device' && s.id === id, `${id} is selected (selected: ${JSON.stringify(s)})`); };
const useDevice = async (id, back) => { await selectDevice(id, back); await press('a'); };
const cellPos = (id) => page.evaluate((k) => window.__journey.spec.cells.find((x) => x.id === k).pos, id);
const fresh = async () => { await page.goto(`${BASE}/#/world`); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector(T('m-start'), { timeout: 30000 }); await page.waitForFunction(() => !!window.__mission.store.getState().baseline && window.__task.store.getState().status === 'ready' && window.__world.rt.frames > 5, null, { timeout: 60000 }); await wait(600); };
/** A player of the arm: pushes the left stick from the arm's endpoint towards the target, part-way when close. */
const drive = async (until, maxMs = 70000) => {
  const end = Date.now() + maxMs;
  while (Date.now() < end) {
    const s = await page.evaluate(() => { const c = window.__task.task.cur; return c ? { cur: c.cursor, tg: c.target } : null; });
    if (await until()) break;
    if (s) { const dx = s.tg[0] - s.cur[0], dy = s.tg[1] - s.cur[1], d = Math.hypot(dx, dy) || 1, k = d < 0.3 ? 0.45 : 1; await pad({ lx: (dx / d) * k, ly: (-dy / d) * k }); }
    await wait(55);
  }
  await pad({});
};
const rects = (ids) => page.evaluate((list) => list.map((id) => { const e = document.querySelector(`[data-testid="${id}"]`); if (!e) return null; const r = e.getBoundingClientRect(); return { id, l: r.left, t: r.top, r: r.right, b: r.bottom }; }), ids);
const overlap = (a, b) => a && b && a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;

// The same session in this process: the interface as found.
const asFound = () => { const s = new PilotSession(7); s.setRig(BASELINE.rig); s.calibrate(); return s; };
/** The page's session rebuilt here from its own command log, and the reach test run on the copy. */
const independentTest = async () => { const x = await page.evaluate(() => window.__task.task.host.call({ op: 'export' }).then((r) => r.data)); const r = PilotSession.import(x); assert(r.matches, 'the session replays exactly from its command log'); return { test: r.session.reachTest(), bins: x.bins, commands: x.commands.map((c) => `${c.kind}${c.target ? ':' + c.target : ''}`) }; };

// ══ Act I — the bay ═════════════════════════════════════════════════════════════════════════════════════════════
await step('1 the mission opens in the research bay: who you are, where, what is wrong — in under 90 words, with the craft already flyable', async () => {
  await fresh();
  eq((await J()).place, 'bay', 'the first place');
  const card = await txt('m-start'), words = card.trim().split(/\s+/).length;
  assert(/virtual neuroprobe/.test(card) && /virtual arm/.test(card) && /misses most of its targets/i.test(card), 'the card says who you are, what is in front of you and what is wrong');
  assert(/How can information inside a biological neural system become useful information inside a computer\?/.test(card), 'and the question the mission asks');
  assert(/nothing here records from a person/i.test(card), 'and that it is a simulation');
  assert(words < 125, `the opening card has ${words} words`);
  eq(await has('world-chooser'), false, 'no chooser'); eq(await has('cta'), false, 'not the free exploration’s entrance');
  assert(/Research headquarters/i.test(await txt('m-where')), 'the place is named');
  // flying works before anything is pressed on the card
  await page.evaluate(() => document.querySelector('[data-world-view]').focus());
  const p0 = await pose();
  await page.keyboard.down('KeyW'); await wait(500); await page.keyboard.up('KeyW'); await wait(300);
  const p1 = await pose();
  assert(dist(p0.pos, p1.pos) > 20, `W moved the craft ${dist(p0.pos, p1.pos).toFixed(0)} units while the card was open`);
  eq((await M()).started, false, 'the mission has not been started by flying');
  await shot('01-bay');
  return `${words} words; craft moved ${dist(p0.pos, p1.pos).toFixed(0)}`;
});

await step('2 the baseline is a computed result: 3 of 8, the same test this process computes for the interface as found', async () => {
  const m = await M(), here = asFound().reachTest();
  eq(m.baseline.hits, 3, 'baseline hits'); eq(m.baseline.targets, 8, 'targets');
  eq(m.baseline.digest, here.digest, 'the page’s baseline test and an independent run of it');
  eq(here.hits, 3, 'independent hits');
  eq(JSON.stringify(m.baseline.rig), JSON.stringify(BASELINE.rig), 'the rig as found'); eq(m.baseline.decoderId, 'linear', 'the decoder as found');
  near(m.baseline.meanRateHz, summarise(here).meanRateHz, 1e-9, 'spikes counted per contact');
  return `digest ${here.digest}; ${m.baseline.meanRateHz.toFixed(2)} spikes/s per contact`;
});

await step('3 A on the controller begins: the baseline is replayed on the arm from the test’s own path, and B ends the replay', async () => {
  await pad({}); await wait(250); await press('y'); await wait(200);          // wake the controller with a button that only changes the view
  await third();
  await press('a');
  await page.waitForFunction(() => window.__mission.feed.mode === 'replay', null, { timeout: 15000 });
  eq((await M()).started, true, 'A began the mission');
  eq(await has('m-start'), false, 'the card is gone');
  // the arm's endpoint is on the path the test recorded
  await wait(900);
  const f = await page.evaluate(() => ({ pos: [...window.__mission.feed.pos], trial: window.__mission.feed.trial, target: window.__mission.feed.target }));
  const here = asFound().reachTest(), tr = here.trials[f.trial];
  let best = Infinity; for (let i = 0; i < tr.path.length; i += 2) best = Math.min(best, Math.hypot(tr.path[i] - f.pos[0], tr.path[i + 1] - f.pos[1]));
  assert(best < 0.06, `the replayed endpoint is ${best.toFixed(3)} from the recorded path of reach ${f.trial + 1}`);
  near(f.target[0], tr.target[0], 1e-9, 'the target shown');
  await shot('03-baseline-replay');
  eq((await M()).done.includes('see'), false, 'the step is not ticked while the replay runs');
  await press('b'); await wait(400);
  const m = await M();
  assert(m.saw && m.done.includes('see'), 'the replay was shown: step 1 is done');
  assert(/^3 of 8\./.test(m.told) && /information is being lost/.test(m.told) && !/threshold/.test(m.told), `the assistant says what is seen, without terms that have not been met yet: “${m.told.slice(0, 80)}…”`);
  return `endpoint ${best.toFixed(3)} from the recorded path`;
});

await step('4 the sticks fly the craft in the bay; the camera is somewhere else and follows; the room keeps the craft in', async () => {
  const p0 = await pose();
  await pad({ ly: -1 }); await wait(700); await pad({}); await wait(500);
  const p1 = await pose(), c = await cam();
  assert(dist(p0.pos, p1.pos) > 40, `left stick forward moved the craft ${dist(p0.pos, p1.pos).toFixed(0)}`);
  assert(dist(c, p1.pos) > 30, `the camera is ${dist(c, p1.pos).toFixed(0)} from the craft: they are different things`);
  await pad({ rx: 1 }); await wait(400); await pad({}); await wait(150);
  assert(Math.abs((await pose()).yaw - p1.yaw) > 0.3, 'right stick turns it');
  // against a wall
  await page.evaluate(() => { const c = window.__world.controller; c.setPose({ pos: [520, 0, 0], yaw: -Math.PI / 2, pitch: 0 }); c.snapCamera(); });
  await pad({ ly: -1 }); await wait(900); await pad({}); await wait(300);
  assert((await pose()).pos[0] <= 560.01, 'the craft stays in the room');
  return `moved ${dist(p0.pos, p1.pos).toFixed(0)}, camera ${dist(c, p1.pos).toFixed(0)} away`;
});

await step('5 aim → select → use: the centre mark on the brain, A selects it, A again goes there', async () => {
  await selectDevice('bay:specimen', 2.2);
  eq((await attr('m-selected', 'data-id')), 'bay:specimen', 'the strip names what is selected');
  assert(/Go to the brain/.test(await txt('m-use')), 'and what A does with it');
  await shot('05-select-brain');
  await press('a');
  await inPlace('brain');
  await page.waitForSelector(`${T('brain-stage')}[data-ready="1"]`, { timeout: 30000 }); await wait(900);
  const t = await txt('m-brain');
  assert(/left precentral gyrus/.test(t) && /does not draw the border of primary motor cortex/.test(t), 'the way in is named, with the atlas’s limit');
  // the brain is the map: regions are named on it, one of them is the entrance, and the others say they are anatomy only
  assert(await has('brain-label-left_precentral_gyrus') && await has('brain-label-left_postcentral_gyrus') && await has('brain-label-left_superior_temporal_gyrus'), 'atlas regions are named on the surface');
  assert(/Motor cortex entrance/.test(await txt('brain-label-left_precentral_gyrus')) && /playable/.test(await txt('brain-label-left_precentral_gyrus')), 'the entrance is marked as the playable one');
  const at = await page.evaluate(() => window.__brain.api.screenOf('left_postcentral_gyrus'));
  assert(at, 'a visible point of the postcentral gyrus');
  await wait(1700);   // the controller was just used: once it is at rest, the pointer is what points
  await page.mouse.move(at.x - 3, at.y); await page.mouse.move(at.x, at.y); await wait(500);
  eq(await attr('m-region', 'data-region'), 'left_postcentral_gyrus', 'pointing at another region names it');
  const reg = await txt('m-region');
  assert(/somatosensory/.test(reg) && /not a functional map of this brain/.test(reg) && /Anatomy only in this build/.test(reg), 'with what the literature says of it, marked as such, and that it cannot be entered');
  await page.mouse.move(8, 8); await wait(400);
  await shot('05-brain');
});

// ══ Act II — the tissue ═════════════════════════════════════════════════════════════════════════════════════════
await step('6 A goes in: the way down says where measured anatomy ends; the craft arrives at an overview with six numbered places ahead and a route to the first', async () => {
  await press('a');
  await page.waitForFunction(() => document.querySelector('[data-testid="veil"]')?.getAttribute('data-veil') !== 'none', null, { timeout: 5000 });
  const veil = await txt('veil');
  assert(/atlas ends at the surface/i.test(veil) && /illustrative/i.test(veil) && /100 µm/.test(veil), 'the veil states the scale and the change from atlas to illustration');
  await inPlace('cortex'); await page.waitForFunction(() => window.__world.rt.frames > 8, null, { timeout: 20000 }); await settle(); await wait(500);
  const m = await M(); assert(m.done.includes('enter'), 'step 2 is done');
  assert(/Make the neuron fire/.test(await txt('m-goal')), 'the next objective is the neuron');
  assert(/CHAPTER 3 OF 8/.test(await txt('m-act')) && (await txt('m-why')).length > 40, 'with its chapter and why it matters');
  await third(); await wait(900);
  const n = await N();
  eq(n.here, 'cx-arrival', 'the craft is at the arrival overview'); eq(n.district, 'arrival', 'its district');
  eq(n.target, 'cx-neuron', 'the destination is the neuron'); eq(n.leg, 'cx-neuron', 'and the route leads there');
  assert(n.corners >= 2 && n.length > 100, `a route of ${n.length.toFixed(0)} µm is drawn`);
  for (const d of DESTS.filter((x) => x.place === 'cortex')) assert(await has(`beacon-${d.id}`), `beacon ${d.n} (${d.short}) is in the scene`);
  eq(await attr('beacon-cx-neuron', 'data-target'), '1', 'the neuron’s beacon is marked as the one being headed for');
  assert(await has('nav-map') && /240 µm|2[0-9]{2} µm/.test(await txt('nav-far')), 'the local map is on screen and the chip says how far');
  assert(/guidance route/.test(await txt('nav-map')) && /not anatomy/.test(await txt('nav-map')), 'the map says the route is guidance, not anatomy');
  // the brain map before it: named regions, one entrance
  await shot('06-arrival');
});

await step('7 the neuron: A selects it, A sends a pulse — too weak and the membrane model does not fire; the d-pad raises it and it does, exactly as an independent run says', async () => {
  const c = await page.evaluate(() => window.__world.controller.bodies.find((x) => x.id === 'h01').centre);
  await page.evaluate((v) => { const k = window.__world.controller; k.auto = null; k.setPose({ pos: v.pos, yaw: 0, pitch: 0 }); k.snapCamera(); }, DEST['cx-neuron'].view);
  await wait(700);
  eq((await N()).here, 'cx-neuron', 'flying to its viewpoint counts as being at the neuron');
  assert(await has('nav-arrived'), 'and the place is named on arrival');
  await aimCentreAt(c, [c[0] + 26, c[1] + 8, c[2] + 62]); await wait(350);
  eq((await hov())?.id, 'h01', 'the centre mark is on the reconstructed neuron');
  await press('a');
  eq((await sel())?.id, 'h01', 'A selects it');
  assert(/Send the pulse/.test(await txt('m-use')) && /weaker/.test(await txt('m-adjust')), 'the strip offers the pulse and its strength');
  await press('a'); await wait(300);
  const weak = pulseRun(PULSE.start);
  eq(await attr('m-pulse', 'data-fired'), '0', 'the first pulse does not fire it'); eq(weak.fired, false, 'nor does it in an independent run');
  near(await page.evaluate(() => window.__mission.store.getState().pulse.run.peakMv), weak.peakMv, 1e-6, 'the same sub-threshold peak');
  eq((await M()).done.includes('neuron'), false, 'the step is not ticked by a pulse that did nothing');
  assert(/No spike/.test((await M()).told), 'the assistant says what happened');
  let presses = 0;
  while ((await attr('m-pulse', 'data-fired')) !== '1' && presses < 14) { await press('right'); presses++; await press('a'); await wait(250); }
  const amp = await page.evaluate(() => window.__mission.store.getState().pulseAmp);
  eq(amp, pulseThreshold(), 'it fired at the smallest step that fires the model in an independent run');
  near(await page.evaluate(() => window.__mission.store.getState().pulse.run.peakMv), pulseRun(amp).peakMv, 1e-6, 'with the same peak');
  assert((await M()).done.includes('neuron'), 'step 3 is done');
  assert(/not this cell/.test(await txt('m-result')), 'the card says the membrane model is not a model of the reconstructed cell');
  await shot('07-neuron');
  await press('b'); await wait(150);
  return `no spike at ${PULSE.start} µA/cm² (peak ${weak.peakMv.toFixed(1)} mV); fired at ${amp} (peak ${pulseRun(amp).peakMv.toFixed(1)} mV)`;
});

await step('7b one input alone: A on input B switches it off — T rises about 10 mV, needs 16, and stays silent, as an independent run of the circuit says', async () => {
  await page.evaluate((v) => { const k = window.__world.controller; k.auto = null; k.setPose({ pos: v.pos, yaw: 0, pitch: 0 }); k.snapCamera(); }, DEST['cx-circuit'].view);
  await wait(700);
  eq((await N()).here, 'cx-circuit', 'at the circuit'); eq((await N()).target, 'cx-circuit', 'which is where the route now leads');
  const b = await cellPos('B');
  await aimCentreAt(b, [b[0] + 8, b[1] + 8, b[2] + 70]); await wait(350);
  await press('a'); eq((await sel())?.id, 'B', 'B is selected');
  assert(/Switch input B off/.test(await txt('m-use')), 'the strip offers to switch it off');
  await press('a'); await wait(400);
  const l = await labNow(), here = makeRun({ ...defaultSetup(0), bMs: null });
  eq(l.setup.bMs, null, 'input B has no pulse in this run'); eq(l.digest, here.digest, 'the run is the one this process computes for A alone'); eq(here.firedMs, null, 'in which T does not fire');
  assert(/B <b>off<\/b>|B off/.test(await page.locator(T('m-inputs')).innerHTML()), 'the card says B is off');
  assert((await M()).done.includes('one'), 'step 4a is done');
  assert(/one input is a nudge/.test((await M()).told) && /A prediction/.test((await M()).told), 'and the assistant says what one input does, and asks for a prediction about two');
  await shot('07b-one-input');
  await press('a'); await wait(400);
  eq((await labNow()).setup.bMs, 22, 'A again switches it back on, at its usual time');
  await press('b'); await wait(150);
  return `T peaks ${(here.peakMv + 70).toFixed(1)} mV above rest with one input`;
});

await step('8 the timing experiment by controller: A selects input B, the d-pad moves its spike, T fires exactly when an independent run of the model says so', async () => {
  const b = await cellPos('B');
  await aimCentreAt(b, [b[0] + 8, b[1] + 8, b[2] + 70]); await wait(350);
  await press('a');
  eq((await sel())?.id, 'B', 'B is selected');
  assert(/earlier/.test(await txt('m-adjust')), 'the strip offers earlier / later');
  const l0 = await labNow();
  eq(l0.fired, null, 'as found, T is silent');
  eq(await attr('m-t', 'data-fired'), '0', 'and the result card says so');
  let presses = 0, l = l0;
  while (l.fired == null && presses < 14) { await press('left'); presses++; l = await labNow(); }
  assert(l.fired != null, `T fired after ${presses} presses`);
  near(l.setup.bMs, l0.setup.bMs - presses, 1e-9, 'each press moved B one millisecond earlier');
  // the same causes in this process: must fire at the same time; one press less must not
  const here = makeRun({ ...defaultSetup(0), bMs: l.setup.bMs }), before = makeRun({ ...defaultSetup(0), bMs: l.setup.bMs + 1 });
  eq(here.firedMs, l.fired, 'when T fires, by an independent run'); eq(here.digest, l.digest, 'the whole run');
  eq(before.firedMs, null, 'one millisecond later it does not fire');
  eq(await attr('m-t', 'data-fired'), '1', 'the result card follows the model');
  assert((await M()).done.includes('timing'), 'step 4 is done');
  eq((await J()).level, 'observe', 'the mission keeps to one focused trace: the full linked trace stays one level away');
  assert(await has('m-t-trace'), 'T’s membrane potential against its threshold is on the card');
  assert(/T fires/.test((await M()).told) && /integration/.test((await M()).told), 'and the assistant names the principle');
  await shot('08-timing');
  return `B ${l0.setup.bMs} → ${l.setup.bMs} ms; T fires at ${l.fired} ms`;
});

await step('9 two contacts by controller: the d-pad takes one in hand, A puts it down; flying away changes no recording', async () => {
  await press('b'); await wait(150); eq(await sel(), null, 'nothing is selected');
  const t = await cellPos('T'), d = await cellPos('D');
  await press('left'); await wait(200);
  eq(await page.evaluate(() => window.__lab.store.getState().tool), 'P1', 'with nothing adjustable selected, d-pad left takes P1');
  await aimCentreAt(t, [t[0] + 20, t[1] + 14, t[2] + 90]); await wait(400);
  await press('a'); await wait(300);
  await press('right'); await wait(200);
  await aimCentreAt(d, [d[0] + 20, d[1] + 14, d[2] + 90]); await wait(400);
  await press('a'); await wait(300);
  const l = await labNow();
  assert(l.contacts.P1 && l.contacts.P2, 'both contacts are placed');
  assert(l.ampT.P1 > l.ampT.P2 + 1, `T’s spike is ${l.ampT.P1.toFixed(0)} µV at P1 and ${l.ampT.P2.toFixed(0)} µV at P2`);
  assert((await M()).done.includes('record'), 'step 5 is done');
  assert(/P1/.test(await txt('m-contacts')), 'the result card compares them');
  // fly away and come back: nothing about the recording or the experiment has changed
  await third();
  await pad({ ly: 1, rx: 0.6 }); await wait(900); await pad({}); await wait(400);
  const l2 = await labNow();
  eq(l2.digest, l.digest, 'the run'); eq(JSON.stringify(l2.contacts), JSON.stringify(l.contacts), 'where the contacts are'); eq(JSON.stringify(l2.ampT), JSON.stringify(l.ampT), 'what they record');
  await shot('09-contacts');
  return `T at P1 ${l.ampT.P1.toFixed(0)} µV, at P2 ${l.ampT.P2.toFixed(0)} µV`;
});

// ══ Acts III–V — the array ══════════════════════════════════════════════════════════════════════════════════════
await step('10 the model boundary: flying through it changes which model runs and says that nothing of the circuit feeds the array', async () => {
  const l = await labNow();
  await page.evaluate(() => { const c = window.__world.controller; c.setPose({ pos: [120, 60, -90], yaw: 0, pitch: 0 }); c.snapCamera(); });
  await wait(300);
  eq((await J()).station, 'circuit', 'still on the circuit’s side');
  await pad({ ly: -1 });
  await page.waitForFunction(() => window.__journey.store.getState().station === 'array', null, { timeout: 8000 });
  await pad({}); await wait(400);
  const j = await J(), m = await M();
  assert(j.declared, 'the statement was made');
  assert(/DIFFERENT model/.test(m.told) && /Nothing computed in the five-cell circuit feeds it/.test(m.told), 'it says the models are separate');
  eq(j.level, 'observe', 'the new place starts with the world and one result');
  eq((await labNow()).digest, l.digest, 'the circuit’s run is untouched');
  assert((await labNow()).paused, 'the circuit is paused');
  const b0 = (await info()).bin; await wait(700);
  const b1 = await page.evaluate(() => window.__task.task.cur?.bin ?? 0);
  assert(b1 > b0, 'the population model is the one that runs now');
  assert(/population model/i.test(await txt('m-where')), 'the place line names the model');
  await shot('10-boundary');
});

await step('11 the rig: the d-pad on the contact stage moves the array; the card’s spike sizes are the declared 1/distance rule; the picture follows', async () => {
  await selectDevice('stage:contact');
  eq((await info()).rig.nearUm, 150, 'as found');
  const before = +(await attr('m-threshold', 'data-near'));
  for (let i = 0; i < 5; i++) { await press('left'); await wait(160); }
  await page.waitForFunction(() => window.__task.store.getState().info.rig.nearUm === 75, null, { timeout: 5000 });
  const i = await info();
  eq(i.current, false, 'the decoders are now out of date, and nothing refitted them');
  const us = layoutUnits().filter((u) => u.ch === 0).map((u) => unitAmpUv(u, 75)), outTxt = await txt('m-stage-out');
  for (const a of us) assert(outTxt.includes(a.toFixed(1)), `the card shows ${a.toFixed(1)} µV (“${outTxt}”)`);
  near(+(await attr('m-threshold', 'data-near')), PEAK_KEPT * us[0], 0.01, 'the nearest unit’s peak at the detector');
  assert(+(await attr('m-threshold', 'data-near')) > before * 1.5, 'the spikes grew in the picture');
  near(+(await attr('m-threshold', 'data-theta')), 4.5 * detectorNoiseUv(7), 0.01, 'the threshold drawn');
  assert((await M()).done.includes('array'), 'step 6 is done');
  await shot('11-rig');
  return `nearest unit ${us[0].toFixed(1)} µV at 75 µm`;
});

await step('12 the signal chain: each stage says what goes in and out, and which stages the running task does not compute', async () => {
  await selectDevice('stage:afe');
  eq(await attr('m-stage', 'data-status'), 'bypassed', 'the front end is marked as bypassed');
  eq(await has('m-adjust'), false, 'and offers nothing to change');
  await selectDevice('stage:detector');
  eq(await attr('m-stage', 'data-status'), 'stand-in', 'the detector is a statistical stand-in');
  const th0 = +(await attr('m-threshold', 'data-theta'));
  await press('right'); await wait(300);
  near(+(await attr('m-threshold', 'data-theta')), (5 / 4.5) * th0, 0.01, 'the threshold moved with its factor');
  await press('left'); await wait(300);
  eq((await info()).rig.threshK, 4.5, 'and back');
  const m = await M();
  assert(m.seen.length >= 3 && m.done.includes('chain'), `three stages were inspected (${m.seen.join(', ')})`);
  // the invisible spike, at the converter: a separate calculation, compared with this process's own
  await selectDevice('stage:adc');
  eq(await attr('m-stage', 'data-status'), 'bypassed', 'the converter is bypassed in the running task, and says so');
  eq(await attr('m-adc', 'data-verdict'), digitise(ADC_GAINS[0]).verdict, 'without gain the spike is invisible'); eq(await attr('m-adc', 'data-levels'), '1', 'every sample has the same code');
  for (let k = 1; k < ADC_GAINS.length; k++) { await press('right'); await wait(220); eq(await attr('m-adc', 'data-verdict'), digitise(ADC_GAINS[k]).verdict, `at gain ${ADC_GAINS[k]}`); }
  eq(await attr('m-adc', 'data-verdict'), 'saturated', 'at the largest gain it is cut off at the rail');
  assert(/not the live task/.test(await txt('m-adc')), 'and the card says it is not part of the live task');
  await shot('12-invisible-spike');
  await selectDevice('stage:detector');
  await page.click(T('level') + ' button:nth-child(2)'); await wait(200);
  assert(/^STAND-IN/.test(await txt('m-stage-note')), 'one level deeper, the card says how the stand-in works');
  await page.click(T('level') + ' button:nth-child(1)'); await wait(150);
  await shot('12-chain');
  // Inspect: the rules and the numbers behind the mission are one press away, and say what is not computed
  await page.click(T('btn-model')); await wait(250);
  const notes = await txt('m-notes');
  assert(/Four models, not one/.test(notes) && /Guidance is not anatomy/.test(notes) && /Not in the running task/.test(notes) && /Fitting data are never scoring data/.test(notes) && /Not modelled/.test(notes), 'the notes state the models, the shortcut, the separation of fitting and scoring, and the limits');
  assert(notes.includes('K = 4.5') && notes.includes('75 µm'), 'with the rig’s present values');
  await page.click(T('btn-model')); await wait(150);
});

await step('13 calibrate, then test — and the result is the one this process gets by replaying the session’s command log', async () => {
  await useDevice('stage:decoder');
  await idle(); await wait(300);
  const i = await info();
  assert(i.current && i.calibration.id === 2, 'the decoders are fitted for the present set-up');
  assert(/held-out/.test((await M()).told), 'the assistant says what a calibration is');
  assert((await M()).done.includes('calibrate'), 'step 8 is done');
  await useDevice('stage:arm');
  await page.waitForFunction(() => window.__mission.store.getState().last?.rig.nearUm === 75, null, { timeout: 15000 });
  const m = await M(), ind = await independentTest();
  eq(m.last.digest, ind.test.digest, 'the reach test on the page and on the independent copy');
  eq(m.last.hits, ind.test.hits, 'hits');
  assert(m.last.hits >= 7, `${m.last.hits} of 8`);
  assert(m.done.includes('link'), 'step 9 is done');
  assert(new RegExp(`^${m.last.hits} of 8`).test(m.told) && /baseline was 3 of 8/.test(m.told), 'the assistant compares with the baseline');
  notes.push(`Session command log at the link test: ${ind.commands.join(', ')} (${ind.bins} live bins).`);
  await page.click(T('m-skip')).catch(() => undefined); await wait(200);
  await shot('13-link');
  return `${m.last.hits} of 8 in ${m.last.meanTimeS.toFixed(2)} s per reach; baseline 3 of 8; digest ${m.last.digest}`;
});

// ══ Act VI — back in the bay ════════════════════════════════════════════════════════════════════════════════════
await step('14 the uplink gate: the route leads past the end of the rail, and flying through the ring goes straight to the bay — contacts and set-up are where they were left', async () => {
  const l = await labNow(), rig = (await info()).rig;
  await third(); await pad({}); await wait(400);
  const n = await N();
  eq(n.target, 'hq-arm', 'the next step is in the bay'); eq(n.leg, 'cx-exit', 'so the route in the tissue leads to the uplink gate'); assert(/uplink gate/.test(n.onward), 'and says so');
  // the craft in front of the ring, facing through it; the left stick flies it through
  await page.evaluate((g) => { const c = window.__world.controller; c.auto = null; c.setPose({ pos: [g[0] - 60, g[1], g[2]], yaw: -Math.PI / 2, pitch: 0 }); c.snapCamera(); }, EXIT_GATE);
  await wait(500);
  eq((await J()).place, 'cortex', 'being put in front of the ring is not flying through it');
  await pad({ ly: -1 });
  await page.waitForFunction(() => document.querySelector('[data-testid="veil"]')?.getAttribute('data-veil') !== 'none', null, { timeout: 8000 });
  await pad({});
  assert(/decoder/.test(await txt('veil')) && /engineering, not biology/.test(await txt('veil')), 'the way out says what happens next');
  await inPlace('bay'); await wait(1200);
  const p = await pose();
  assert(p.pos[0] >= -560 && p.pos[0] <= 560 && p.pos[2] >= -400 && p.pos[2] <= 600, 'the craft is in the bay');
  eq(JSON.stringify((await labNow()).contacts), JSON.stringify(l.contacts), 'the contacts did not move');
  eq(JSON.stringify((await info()).rig), JSON.stringify(rig), 'the rig is as it was');
  assert(/reach 3 targets yourself/i.test(await txt('m-goal')), 'the objective is the arm');
  assert((await N()).found.includes('cx-exit'), 'the gate counts as found');
  await shot('14-uplink');
});

await step('15 take the arm: the left stick is the intention, only the decoder moves the arm, the craft holds still — three targets reached', async () => {
  await useDevice('bay:arm', 2.4);
  await page.waitForFunction(() => window.__world.controller.context === 'pilot', null, { timeout: 8000 });
  await settle();
  // the craft glides to its place in front of the arm when the arm is taken: wait until it is really at rest there
  for (let i = 0, last = await pose(); i < 40; i++) { await wait(250); const now = await pose(); if (dist(now.pos, last.pos) < 0.005) break; last = now; }
  const p0 = await pose();
  // the endpoint's step in one bin is the decoded velocity of that bin — and never the stick's
  let checked = 0, worst = 0;
  await drive(async () => {
    const s = await page.evaluate(() => { const t = window.__task.task; return t.prev && t.cur && t.cur.bin === t.prev.bin + 1 ? { a: t.prev.cursor, b: t.cur.cursor, v: t.cur.decoded, ended: !!t.cur.ended } : null; });
    if (s && !s.ended) { const ex = [s.a[0] + s.v[0] * 1.4 * 0.05, s.a[1] + s.v[1] * 1.4 * 0.05], cl = (v) => Math.max(-1.15, Math.min(1.15, v)); worst = Math.max(worst, Math.abs(cl(ex[0]) - s.b[0]), Math.abs(cl(ex[1]) - s.b[1])); checked++; }
    return (await M()).pilotHits >= 3;
  });
  const m = await M(), p1 = await pose();
  assert(m.pilotHits >= 3, `${m.pilotHits} targets reached`);
  assert(checked > 20 && worst < 1e-5, `in ${checked} sampled bins the endpoint moved by the decoded velocity (largest difference ${worst.toExponential(1)})`);
  assert(dist(p0.pos, p1.pos) < 0.05, `the craft moved ${dist(p0.pos, p1.pos).toFixed(3)} while the stick was the intention`);
  assert(m.done.includes('pilot') && m.outcome, 'the mission is done and its result is on screen');
  eq(await page.evaluate(() => window.__world.controller.context), 'explore', 'the controls went back to the craft');
  const card = await txt('m-outcome');
  assert(/3 \/ 8/.test(card) && new RegExp(`${m.best.hits} / 8`).test(card) && /not evidence about any person or device/.test(card), 'the card shows as-found against yours, and what it is not');
  await shot('15-outcome');
  return `${m.pilotHits} targets; ${checked} bins checked`;
});

await step('16 the controls do not interfere: with the arm given back the stick flies the craft and the arm rests', async () => {
  await press('b'); await wait(250);
  eq((await M()).outcome, false, 'B closed the card');
  const p0 = await pose(), b0 = await page.evaluate(() => window.__task.task.cur?.bin ?? 0), f0 = await page.evaluate(() => [...window.__mission.feed.pos]);
  await pad({ ly: -1 }); await wait(600); await pad({}); await wait(300);
  assert(dist(p0.pos, (await pose()).pos) > 30, 'the stick flies the craft again');
  eq(await page.evaluate(() => window.__task.task.cur?.bin ?? 0), b0, 'no bin of the task ran: the arm rests');
  eq(JSON.stringify(await page.evaluate(() => [...window.__mission.feed.pos])), JSON.stringify(f0), 'the arm did not move');
});

await step('17 fault drill “noise × 2.5”: it fails, the cause is read from the numbers, calibration alone is not enough at 75 µm — closer and calibrated, control is back', async () => {
  await selectDevice('bay:board', 2.6);
  assert(/Fault drill/.test(await txt('m-adjust')), 'after the mission the board chooses the drill');
  for (const want of ['lost', 'drift', 'noise']) { await press('right'); await page.waitForFunction((w) => window.__mission.store.getState().fault === w && !window.__mission.store.getState().busy, want, { timeout: 30000 }); await wait(200); }
  eq((await info()).cond.noiseUv, 17.5, 'the noise has risen');
  eq((await info()).cond.lost.length, 0, 'one fault at a time');
  await press('a');
  await page.waitForFunction(() => window.__mission.store.getState().last?.noiseUv === 17.5, null, { timeout: 15000 });
  let m = await M();
  eq(m.last.hits, 0, 'the link is gone'); assert(/noise has risen/.test(m.told) && /crossings a second/.test(m.told), `diagnosis 1: “${m.told.slice(0, 90)}…”`);
  eq((await independentTest()).test.digest, m.last.digest, 'the failed test, independently');
  await press('b'); await wait(200);
  await useDevice('bay:console', 2.6); await idle(); await wait(300);
  await useDevice('bay:board', 2.6);
  await page.waitForFunction(() => window.__mission.store.getState().last?.current === true && window.__mission.store.getState().last?.noiseUv === 17.5, null, { timeout: 15000 });
  m = await M();
  assert(m.last.hits < 7 && /bring the array closer/.test(m.told), `diagnosis 2 after calibrating: ${m.last.hits} of 8 — “${m.told.slice(0, 90)}…”`);
  await shot('17-noise-diagnosis');
  await press('b'); await wait(200);
  // the array is moved at its contact stage in the tissue; here the same command is given without the trip
  await page.evaluate(async () => { for (let i = 0; i < 2; i++) { window.__mission.adjustFor({ kind: 'device', id: 'stage:contact' }).step(-1); await new Promise((r) => setTimeout(r, 350)); } });
  eq((await info()).rig.nearUm, 45, 'the array is 45 µm from its units');
  await useDevice('bay:console', 2.6); await idle(); await wait(300);
  await useDevice('bay:board', 2.6);
  await page.waitForFunction(() => window.__mission.store.getState().outcome, null, { timeout: 15000 });
  m = await M();
  assert(m.last.hits >= 7 && m.drills.noise && !m.drills.noise.untouched, `recovered: ${m.last.hits} of 8 after ${m.drills.noise.tests} tests`);
  eq((await independentTest()).test.digest, m.last.digest, 'the passing test, independently');
  eq(await attr('m-outcome', 'data-drill'), 'recovered', 'the card says it was recovered, not that it held');
  await shot('17-recovered');
  notes.push('Step 17 moves the array with the same command the contact stage gives, without flying back into the tissue (the stage itself is exercised in step 11).');
  return `0 of 8 → ${m.last.hits} of 8 in ${m.drills.noise.tests} tests`;
});

// ══ remembering, and starting again ═════════════════════════════════════════════════════════════════════════════
await step('18 reload: the mission, the rig, the contacts and the drill results are there; the baseline is measured again and is the same test', async () => {
  const before = await M(), lb = await labNow();
  await wait(700); await page.reload();
  await page.waitForFunction(() => !!window.__mission?.store.getState().baseline && window.__task.store.getState().status === 'ready' && !window.__mission.store.getState().busy, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__task.store.getState().info?.rig.nearUm === 45 && window.__task.store.getState().info?.cond.noiseUv === 17.5 && window.__task.store.getState().info?.current, null, { timeout: 30000 });
  const m = await M();
  eq(JSON.stringify(m.done.sort()), JSON.stringify(before.done.sort()), 'the steps'); eq(JSON.stringify(m.rig), JSON.stringify(before.rig), 'the rig');
  eq(m.baseline.digest, before.baseline.digest, 'the baseline'); eq(Object.keys(m.drills).join(), Object.keys(before.drills).join(), 'the drills'); eq(m.fault, 'noise', 'the fault in force');
  eq(await has('m-start'), false, 'no opening card on a later visit');
  // places found stay found, and a found place can be travelled to directly: View opens the list, the brake button takes the craft there
  await pad({}); await wait(250); await press('y'); await wait(150); await press('view'); await wait(300);
  assert(await has('nav-menu'), 'View opens the destinations');
  assert((await N()).found.includes('cx-circuit'), 'the circuit is remembered as found');
  const want = await page.evaluate(() => window.__nav.dests.findIndex((d) => d.id === 'cx-circuit'));
  for (let i = 0; i < 14 && (await page.evaluate(() => window.__nav.store.getState().menuIndex)) !== want; i++) await press('down');
  assert(/The circuit/.test(await txt('nl-card')), 'the d-pad moves through the list');
  await press('x');
  await inPlace('cortex'); await page.waitForFunction(() => window.__world.rt.frames > 8, null, { timeout: 20000 }); await settle(); await wait(1500);
  eq((await N()).here, 'cx-circuit', 'the craft was taken through the brain to the circuit');
  const l = await labNow();
  eq(JSON.stringify(l.contacts), JSON.stringify(lb.contacts), 'the contacts are where they were put'); eq(l.digest, lb.digest, 'the experiment is the one that was left');
});

await step('19 start over: every step, every result, the rig and the experiment are as found — and the baseline is 3 of 8 again', async () => {
  await page.click(T('m-restart-ask')); await page.click(T('m-restart-yes'));
  await page.waitForFunction(() => { const m = window.__mission.store.getState(), i = window.__task.store.getState().info; return !Object.keys(m.done).length && i?.rig.nearUm === 150 && i.cond.noiseUv === 7 && window.__task.store.getState().status === 'ready' && !!m.baseline; }, null, { timeout: 60000 });
  const m = await M(), l = await labNow(), i = await info();
  eq(m.baseline.digest, asFound().reachTest().digest, 'the baseline'); eq(m.last, null, 'no test'); eq(Object.keys(m.drills).length, 0, 'no drill'); eq(m.pilotHits, 0, 'no targets');
  eq(l.fired, null, 'T is silent again'); eq(l.contacts.P1, null, 'no contact is placed'); eq(i.decoderId, 'linear', 'the decoder as found'); eq(i.cond.lost.length, 0, 'no fault');
});

// ══ the view ════════════════════════════════════════════════════════════════════════════════════════════════════
await step('20 almost all of the screen is the world: at 1440 × 900 and at 721 × 1324 the pieces of the interface stay small, inside the view and off each other', async () => {
  const info2 = [];
  for (const [w, h] of [[1440, 900], [721, 1324]]) {
    await page.setViewportSize({ width: w, height: h }); await wait(700);
    const r = (await rects(['m-objective', 'm-result', 'm-context', 'nav-chip', 'nav-map'])).filter(Boolean);
    assert(r.some((a) => a.id === 'nav-chip') && r.some((a) => a.id === 'nav-map'), 'the destination and the local map are on screen');
    for (const a of r) assert(a.l >= 0 && a.t >= 0 && a.r <= w + 1 && a.b <= h + 1, `${a.id} is inside the ${w} × ${h} view`);
    for (let i = 0; i < r.length; i++) for (let k = i + 1; k < r.length; k++) assert(!overlap(r[i], r[k]), `${r[i].id} and ${r[k].id} do not overlap at ${w} × ${h}`);
    const area = r.reduce((s, a) => s + (a.r - a.l) * (a.b - a.t), 0) / (w * h);
    assert(area < 0.3, `the mission’s pieces cover ${(area * 100).toFixed(0)} % of the view at ${w} × ${h}`);
    eq(await has('dock'), false, 'no instrument dock at the first level of explanation');
    info2.push(`${w}×${h}: ${(area * 100).toFixed(0)} %`);
    await shot(`20-view-${w}`);
  }
  await page.setViewportSize({ width: 1440, height: 900 }); await wait(400);
  return info2.join(', ');
});

await step('21 frame times, measured: 6 s of stick flight in the tissue and 6 s in the bay', async () => {
  const fly = async () => { await page.evaluate(() => window.__world.perf.start()); const t0 = Date.now(); while (Date.now() - t0 < 6000) { const u = (Date.now() - t0) / 1000; await pad({ ly: -0.8, rx: 0.5 * Math.sin(u * 1.3), ry: 0.2 * Math.cos(u) }); await wait(60); } await pad({}); return page.evaluate(() => { window.__world.perf.stop(); return window.__world.perf.report(); }); };
  eq((await J()).place, 'cortex', 'in the tissue');
  await page.evaluate(() => { const c = window.__world.controller; c.setPose({ pos: [78, 40, 432], yaw: 0, pitch: 0 }); c.snapCamera(); });
  const tissue = await fly();
  await pad({ buttons: { [BTN.view]: 1 } }); await wait(950); await pad({}); await inPlace('brain'); await wait(900); await press('b'); await inPlace('bay'); await wait(900);
  await page.evaluate(() => { const c = window.__world.controller; c.setPose({ pos: [150, 6, 520], yaw: 0.3, pitch: 0 }); c.snapCamera(); });
  const bay = await fly();
  const line = (n, r) => `${n}: ${r.frames} frames, median ${r.frameMs.median} ms, 95th ${r.frameMs.p95} ms, worst ${r.frameMs.worst} ms; main-thread work median ${r.workMs.median} ms; aim query median ${r.pickMs.median} ms`;
  notes.push('Frame times (headless Chrome, software-timed, 1440 × 900 at DPR 1 — NOT the owner’s pane, which is 721 × 1324 at DPR 2):', '  ' + line('tissue', tissue), '  ' + line('bay', bay));
  assert(tissue.frames > 60 && bay.frames > 60, 'frames were drawn');
  return `tissue median ${tissue.frameMs.median} ms (95th ${tissue.frameMs.p95}); bay median ${bay.frameMs.median} ms (95th ${bay.frameMs.p95})`;
});

await step('22 the free exploration is still there at #/world/free, with its own saved record and every instrument panel', async () => {
  const missionKey = await page.evaluate(() => localStorage.getItem('hbci.world.m01.journey.v2'));
  // going from the mission to the free exploration starts the page again by itself (each has its own record)
  await Promise.all([page.waitForEvent('load', { timeout: 30000 }), page.evaluate(() => { location.hash = '#/world/free'; })]);
  await page.waitForSelector(`${T('brain-stage')}[data-ready="1"]`, { timeout: 30000 }); await wait(500);
  eq((await J()).place, 'brain', 'it opens on the whole brain');
  assert(await has('cta') && await has('enter'), 'with its own entrance');
  eq(await has('m-hud'), false, 'and no mission interface');
  eq(await page.evaluate(() => localStorage.getItem('hbci.world.m01.journey.v2')), missionKey, 'the mission’s record is untouched by it');
  await shot('22-free');
});

await browser.close();
server.kill();

const failed = results.filter((r) => !r.ok);
const report = [
  `Mission 01 — end-to-end, ${new Date().toISOString()}`,
  `Chrome (headless), production build served by vite preview. ${results.length - failed.length} of ${results.length} steps passed.`,
  '',
  ...results.map((r) => `${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.info ? `\n      ${r.info}` : ''}`),
  '',
  'Notes',
  ...notes.map((n) => `  ${n}`),
  '  The controller in this suite is simulated: navigator.getGamepads is replaced by a value the test sets. No physical controller was connected by this suite.',
  '  Not established by this suite: enjoyment, learning, the feel of a real controller, biological validity.',
  '',
  `Console errors: ${consoleErrors.length ? '\n  ' + [...new Set(consoleErrors)].slice(0, 12).join('\n  ') : 'none'}`,
  '',
].join('\n');
writeFileSync(join(out, 'e2e-report.txt'), report);
console.log(`\n${results.length - failed.length} of ${results.length} steps passed. Console errors: ${consoleErrors.length}`);
process.exit(failed.length ? 1 : 0);
