// One continuous screen recording of Mission 01 — First contact (production build), for review:
// the bay and the opening card → Begin → the baseline replayed on the arm → "Explain this" → the destinations list →
// along the route to the brain map → the labelled brain and its entrance → the tissue's overview with six beacons →
// along the route to the neuron: a weak pulse (nothing), a stronger one (a spike) → the circuit: one input alone, then
// two, then moved in time until the target fires → two contacts beside two cells → through the model boundary to the
// rail: the stages, the invisible spike at the converter → the array moved, calibration, the reach test → through the
// uplink gate to the bay → the arm taken and three targets reached through the decoder → the result → the workbench menu.
//
//   npm run build && node tests/e2e/mission-walkthrough.mjs
//
// Writes docs/evidence/mission/video/mission-walkthrough.mp4 (1280 × 800). The frames come from the browser's own
// screencast of the page (Chrome DevTools Protocol) while a script plays with a SIMULATED game controller; they are
// joined, untouched, by the ffmpeg already installed on this machine. It is ONE take.
//
// What is real flight and what is not: the script flies the craft with the sticks between places (a simple steering
// rule turns towards a point and pushes forward). Where the centre mark has to rest exactly on a small thing, the
// script then PLACES the craft with the mark on it (as the tests do) — a visible jump in the take, not an edit.
//
// A recording shows that the pieces work together. It does not show that the mission is enjoyable.
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 5193, BASE = `http://127.0.0.1:${PORT}`;
const outDir = join(root, 'docs/evidence/mission/video'), tmp = join(outDir, '_tmp');
if (!existsSync(join(root, 'dist/index.html'))) { console.error('dist/ not found — run npm run build first'); process.exit(2); }
mkdirSync(outDir, { recursive: true });
const server = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* wait */ } await new Promise((r) => setTimeout(r, 250)); }

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=metal', '--window-size=1280,887'] });   // 887: leaves an 800 px page in headless Chrome
const T = (id) => `[data-testid="${id}"]`;
rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
const ctx = await browser.newContext({ viewport: null });
await ctx.addInitScript(() => { window.__pads = []; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => window.__pads }); });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page), frames = [];
cdp.on('Page.screencastFrame', (f) => {
  const file = `f${String(frames.length).padStart(5, '0')}.jpg`;
  writeFileSync(join(tmp, file), Buffer.from(f.data, 'base64'));
  frames.push({ file, t: f.metadata.timestamp });
  cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
});
const wait = (ms) => page.waitForTimeout(ms);
const BTN = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, ls: 10, rs: 11, up: 12, down: 13, left: 14, right: 15 };
const pad = (s = {}) => page.evaluate((s) => {
  const buttons = Array.from({ length: 17 }, (_, i) => { const v = s.buttons?.[i] ?? 0; return { pressed: v > 0.5, touched: v > 0, value: v }; });
  window.__pads = [{ id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), axes: [s.lx ?? 0, s.ly ?? 0, s.rx ?? 0, s.ry ?? 0], buttons }];
}, s);
const press = async (name, ms = 110) => { await pad({ buttons: { [BTN[name]]: 1 } }); await wait(ms); await pad({}); await wait(160); };
const inPlace = (p) => page.waitForSelector(`${T('journey')}[data-place="${p}"]`, { timeout: 30000 });
const idle = () => page.waitForFunction(() => !window.__mission.store.getState().busy && window.__task.store.getState().status === 'ready', null, { timeout: 60000 });
const hov = () => page.evaluate(() => window.__world.store.getState().hovered);
const bound = (id) => page.evaluate((k) => window.__world.controller.bodies.find((b) => b.kind === 'device' && b.id === k)?.bound ?? null, id);
const cellPos = (id) => page.evaluate((k) => window.__journey.spec.cells.find((x) => x.id === k).pos, id);
/** Fly with the sticks: turn so that the centre mark comes onto `target`, push forward until `stop` away from it. */
const flyTo = async (target, stop, maxMs = 9000) => {
  const end = Date.now() + maxMs;
  while (Date.now() < end) {
    const s = await page.evaluate((t) => { const c = window.__world.controller, cam = c.camPose(), p = c.s.pos, d = [t[0] - cam.pos[0], t[1] - cam.pos[1], t[2] - cam.pos[2]]; const yaw = Math.atan2(-d[0], -d[2]), pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])), w = (a) => Math.atan2(Math.sin(a), Math.cos(a)); return { dy: w(yaw - c.s.yaw), dp: pitch - c.s.pitch, dist: Math.hypot(t[0] - p[0], t[1] - p[1], t[2] - p[2]) }; }, target);
    const turn = Math.max(-1, Math.min(1, -s.dy * 2.2)), tilt = Math.max(-1, Math.min(1, -s.dp * 2.2)), aligned = Math.abs(s.dy) < 0.35 && Math.abs(s.dp) < 0.35;
    if (s.dist <= stop && Math.abs(s.dy) < 0.04 && Math.abs(s.dp) < 0.04) break;
    await pad({ rx: turn, ry: tilt, ly: aligned && s.dist > stop ? -Math.min(1, 0.35 + (s.dist - stop) / 160) : 0 });
    await wait(50);
  }
  await pad({}); await wait(350);
};
/** Place the craft with the centre mark exactly on a point (a jump in the take). */
const placeAt = (target, from) => page.evaluate(({ target, from }) => {
  const c = window.__world.controller, e = c.viewKind === 'first' ? [from[0], from[1] + 0.8, from[2]] : from, d = [target[0] - e[0], target[1] - e[1], target[2] - e[2]];
  c.auto = null; c.setPose({ pos: from, yaw: Math.atan2(-d[0], -d[2]), pitch: Math.atan2(d[1], Math.hypot(d[0], d[2])) }); c.snapCamera(); c.aimWithPad();
}, { target, from });
const first = () => page.evaluate(() => { const c = window.__world.controller; if (c.viewKind !== 'first') c.setView('first'); });
const third = () => page.evaluate(() => { const c = window.__world.controller; if (c.viewKind !== 'third') c.setView('third'); });
/** The centre mark on a device: fly up to it, then (if the mark is not on it yet) place the craft; A selects. */
const selectDevice = async (id, stop) => {
  const b = await bound(id);
  await flyTo(b.c, stop ?? b.r * 2.4);
  let h = await hov();
  if (!(h?.kind === 'device' && h.id === id)) { await first(); await placeAt(b.c, [b.c[0] + b.r * 0.3, b.c[1] + b.r * 0.25, b.c[2] + b.r * 2.6]); await wait(400); }
  await press('a'); await wait(500);
};
const drive = async (until, maxMs = 60000) => {
  const end = Date.now() + maxMs;
  while (Date.now() < end) {
    const s = await page.evaluate(() => { const c = window.__task.task.cur; return c ? { cur: c.cursor, tg: c.target } : null; });
    if (await until()) break;
    if (s) { const dx = s.tg[0] - s.cur[0], dy = s.tg[1] - s.cur[1], d = Math.hypot(dx, dy) || 1, k = d < 0.3 ? 0.45 : 1; await pad({ lx: (dx / d) * k, ly: (-dy / d) * k }); }
    await wait(55);
  }
  await pad({});
};

await page.goto(`${BASE}/#/world`);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector(T('m-start'), { timeout: 30000 });
await page.waitForFunction(() => !!window.__mission.store.getState().baseline && window.__world.rt.frames > 5, null, { timeout: 60000 });
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 84, maxWidth: 1280, maxHeight: 800, everyNthFrame: 2 });
await wait(3500);

const view = (id) => page.evaluate((k) => window.__nav.dests.find((d) => d.id === k).view, id);
const at = (id) => page.evaluate((k) => window.__nav.dests.find((d) => d.id === k).at, id);
/** Fly along the route to a destination's viewpoint with the sticks, then turn to what it looks at. */
const flyToDest = async (id, maxMs = 14000) => { const v = await view(id); await flyTo(v.pos, 34, maxMs); await flyTo(v.lookAt, 1e9, 2500); await wait(500); };
/** The centre mark on a cell (a jump in the take), then A. */
const selectCell = async (id) => { const c = await cellPos(id); await first(); await placeAt(c, [c[0] + 20, c[1] + 14, c[2] + 90]); await wait(700); await press('a'); await wait(900); };

// Chapter 1 — why this matters (the bay)
await pad({}); await wait(300); await press('rs'); await wait(1600); await press('rs'); await wait(500);        // the controls panel, briefly
await press('a');                                                                                            // Begin
await page.waitForFunction(() => window.__mission.feed.mode === 'replay', null, { timeout: 15000 });
await page.waitForFunction(() => window.__mission.store.getState().sawBaseline, null, { timeout: 40000 });   // the whole baseline replay
await wait(3000);
await press('up'); await wait(5500); await press('b'); await wait(500);                                      // "Explain this": the idea behind the step
await press('view'); await wait(1800); for (let i = 0; i < 6; i++) { await press('down'); await wait(450); } await wait(1500); await press('b'); await wait(500);   // the destinations list
// Chapter 2 — along the route to the brain map, and in
await third();
await selectDevice('bay:specimen', 300); await wait(1200);
await press('a'); await inPlace('brain');
await page.waitForSelector(`${T('brain-stage')}[data-ready="1"]`, { timeout: 30000 }); await wait(2000);
await pad({ rx: 0.7 }); await wait(1500); await pad({ rx: -0.7 }); await wait(1500); await pad({ ry: 0.5 }); await wait(700); await pad({ ry: -0.5 }); await wait(700); await pad({}); await wait(1500);   // turn the brain: regions are named
await press('a'); await inPlace('cortex');
await page.waitForFunction(() => window.__world.rt.frames > 8 && !window.__world.controller.auto, null, { timeout: 30000 }); await wait(4500);   // the overview: six beacons, the route

// Chapter 3 — the neuron
await third();
await flyToDest('cx-neuron'); await wait(1500);
{ const c = await page.evaluate(() => window.__world.controller.bodies.find((x) => x.id === 'h01').centre); await first(); await placeAt(c, [c[0] + 26, c[1] + 8, c[2] + 62]); await wait(900); }
await press('a'); await wait(1200);
await press('a'); await wait(3500);                                                                          // a weak pulse: nothing
for (let i = 0; i < 8 && !(await page.evaluate(() => window.__mission.store.getState().apFired)); i++) { await press('right'); await wait(500); await press('a'); await wait(1800); }
await wait(3500);
await press('b'); await wait(300);
// Chapter 4 — the circuit: one input, then two, then their timing
await third();
await flyToDest('cx-circuit'); await wait(2500);
await selectCell('B');
await press('a'); await wait(5000);                                                                          // B off: A alone
await press('a'); await wait(4000);                                                                          // B on again: still silent
for (let i = 0; i < 6 && !(await page.evaluate(() => window.__lab.store.getState().lab.result.firedMs != null)); i++) { await press('left'); await wait(1500); }
await wait(5000);                                                                                            // T fires
await press('b'); await wait(300);
// Chapter 5 — record it: two contacts
await selectCell('T'); await press('a'); await wait(3500);                                                   // P1 beside T
await selectCell('A'); await press('a'); await wait(4000);                                                   // P2 beside A
await press('b'); await wait(300); await third(); await wait(600);

// Chapter 6 — through the model boundary, along the rail
await flyToDest('cx-recording', 20000); await wait(3500);
await selectDevice('stage:contact', 230); await wait(2200);
await third(); await selectDevice('stage:afe', 200); await wait(2200);
await selectDevice('stage:adc', 200); await wait(3000);                                                      // the invisible spike
for (let i = 0; i < 6; i++) { await press('right'); await wait(1700); }
await selectDevice('stage:detector', 200); await wait(2500);
// Chapter 7 — decode and improve
await third(); await selectDevice('stage:contact', 230); await wait(900);
for (let i = 0; i < 5; i++) { await press('left'); await wait(650); }
await wait(1800);
await third(); await selectDevice('stage:decoder', 200); await wait(900);
await press('a'); await idle(); await wait(3000);                                                            // calibrate
await selectDevice('stage:arm', 200); await wait(700);
await press('a');                                                                                            // the reach test
await page.waitForFunction(() => window.__mission.store.getState().last?.rig.nearUm === 75, null, { timeout: 15000 }); await wait(5000);
await press('b'); await wait(500); await press('b'); await wait(300);

// Chapter 8 — through the uplink gate to the bay
await third();
await flyToDest('cx-exit', 16000); await wait(1200);
{ const g = await at('cx-exit'); await flyTo([g[0] + 60, g[1], g[2]], 8, 9000).catch(() => {}); }
await inPlace('bay'); await wait(2500);
await selectDevice('bay:arm', 300); await wait(900);
await press('a');
await page.waitForFunction(() => window.__world.controller.context === 'pilot', null, { timeout: 8000 }); await wait(1500);
await drive(async () => (await page.evaluate(() => window.__mission.store.getState().pilotHits)) >= 3);
await wait(8000);                                                                                            // the result, and what was found
await press('b'); await wait(800);
await third(); await selectDevice('bay:chip', 220); await wait(900);
await press('a'); await wait(4500);                                                                          // the workbench menu
await press('right'); await wait(900); await press('right'); await wait(1500); await press('b'); await wait(1500);
await cdp.send('Page.stopScreencast'); await wait(200);
await ctx.close(); await browser.close();

if (frames.length < 200) { console.error(`only ${frames.length} frames were captured`); process.exit(1); }
// each frame is shown until the next one arrives (the screencast only sends a frame when the page changes)
writeFileSync(join(tmp, 'list.txt'), frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.01, (frames[i + 1]?.t ?? f.t + 0.5) - f.t).toFixed(4)}`).join('\n') + `\nfile '${frames[frames.length - 1].file}'\n`);
const out = join(outDir, 'mission-walkthrough.mp4');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(tmp, 'list.txt'), '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p', '-c:v', 'libx264', '-crf', '28', '-preset', 'slow', '-movflags', '+faststart', out]);
rmSync(tmp, { recursive: true, force: true });
console.log(`mission-walkthrough.mp4  ${frames.length} screencast frames over ${(frames[frames.length - 1].t - frames[0].t).toFixed(1)} s, ${(statSync(out).size / 1048576).toFixed(1)} MB`);
process.exit(0);
