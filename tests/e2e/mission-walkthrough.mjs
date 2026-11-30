// One continuous screen recording of Mission 01 (production build), for review:
// the bay and the opening card → Begin → the baseline replayed on the arm → flying to the brain → in → the
// reconstructed neuron → the timing experiment (input B moved until T fires) → P1 and P2 → through the model boundary
// → the array moved at its contact stage → the detector → calibrate → the reach test → out to the bay → the arm taken
// and three targets reached through the decoder → the result → a fault drill and its test.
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

// Act I — the bay
await pad({}); await wait(300); await press('rs'); await wait(1400); await press('rs'); await wait(500);        // the controls panel, briefly
await press('a');                                                                                            // Begin
await page.waitForFunction(() => window.__mission.feed.mode === 'replay', null, { timeout: 15000 });
await page.waitForFunction(() => window.__mission.store.getState().sawBaseline, null, { timeout: 40000 });   // the whole baseline replay
await wait(3500);
await pad({ ly: 0.6, rx: -0.5 }); await wait(900); await pad({}); await wait(300);                           // fly a little, freely
await selectDevice('bay:specimen', 300); await wait(1200);
await press('a'); await inPlace('brain');
await page.waitForSelector(`${T('brain-stage')}[data-ready="1"]`, { timeout: 30000 }); await wait(1500);
await pad({ rx: 0.7 }); await wait(1300); await pad({ rx: -0.7 }); await wait(1300); await pad({}); await wait(600);   // turn the brain
await press('a'); await inPlace('cortex');
await page.waitForFunction(() => window.__world.rt.frames > 8 && !window.__world.controller.auto, null, { timeout: 30000 }); await wait(1800);

// Act II — the neuron and the timing experiment
await third();
await pad({ ly: -0.7 }); await wait(700); await pad({ rx: 0.4, ry: -0.3 }); await wait(700); await pad({}); await wait(500);
const seg = await page.evaluate(() => { const b = window.__world.controller.bodies.find((x) => x.id === 'h01'), s = b.segs, c = b.centre; let best = null; for (let i = 0; i + 6 < s.length; i += 7) { const m = [(s[i] + s[i + 3]) / 2, (s[i + 1] + s[i + 4]) / 2, (s[i + 2] + s[i + 5]) / 2], d = Math.hypot(m[0] - c[0], m[1] - c[1], m[2] - c[2]); if (d > 60 && d < 140 && s[i + 6] > 0.6 && (!best || s[i + 6] > best.r)) best = { m, r: s[i + 6] }; } return best; });
await flyTo(seg.m, 70); await wait(300);
if ((await hov())?.id !== 'h01') { await first(); await placeAt(seg.m, [seg.m[0] + 10, seg.m[1] + 6, seg.m[2] + 55]); }
await wait(2200);
await third();
const bPos = await cellPos('B'), tPos = await cellPos('T'), dPos = await cellPos('D');
await flyTo(bPos, 90); await first(); await placeAt(bPos, [bPos[0] + 8, bPos[1] + 8, bPos[2] + 70]); await wait(600);
await press('a'); await wait(1500);
for (let i = 0; i < 6 && !(await page.evaluate(() => window.__lab.store.getState().lab.result.firedMs != null)); i++) { await press('left'); await wait(1300); }
await wait(4500);                                                                                            // the replay with T firing, and the trace
// Act III — two contacts
await press('b'); await wait(400);
await press('left'); await wait(900);
await placeAt(tPos, [tPos[0] + 20, tPos[1] + 14, tPos[2] + 90]); await wait(1400); await press('a'); await wait(1200);
await press('right'); await wait(700);
await placeAt(dPos, [dPos[0] + 20, dPos[1] + 14, dPos[2] + 90]); await wait(1400); await press('a'); await wait(2200);
await third(); await wait(400);

// through the model boundary to the array
await flyTo([110, 50, -120], 30, 12000);
await flyTo([140, 150, -420], 60, 12000); await wait(3200);
await selectDevice('stage:contact', 230); await wait(1200);
for (let i = 0; i < 5; i++) { await press('left'); await wait(650); }
await wait(1500);
await third();
await selectDevice('stage:afe', 200); await wait(2600);
await selectDevice('stage:detector', 200); await wait(1500);
await press('right'); await wait(900); await press('left'); await wait(900);
await selectDevice('stage:decoder', 200); await wait(900);
await press('a'); await idle(); await wait(3000);                                                            // calibrate
await selectDevice('stage:arm', 200); await wait(700);
await press('a');                                                                                            // the reach test
await page.waitForFunction(() => window.__mission.store.getState().last?.rig.nearUm === 75, null, { timeout: 15000 }); await wait(5000);
await press('b'); await wait(500);

// Act VI — back to the bay
await third(); await pad({ buttons: { [BTN.view]: 1 } }); await wait(950); await pad({});
await inPlace('brain'); await wait(1800);
await press('b'); await inPlace('bay'); await wait(1500);
await selectDevice('bay:arm', 300); await wait(900);
await press('a');
await page.waitForFunction(() => window.__world.controller.context === 'pilot', null, { timeout: 8000 }); await wait(1500);
await drive(async () => (await page.evaluate(() => window.__mission.store.getState().pilotHits)) >= 3);
await wait(6000);                                                                                            // the result
await press('a'); await idle(); await wait(2500);                                                            // the first drill: lose three contacts
await third();
await selectDevice('bay:board', 330); await wait(700);
await press('a');
await page.waitForFunction(() => (window.__mission.store.getState().last?.lost ?? 0) > 0, null, { timeout: 15000 });
await page.waitForFunction(() => !window.__mission.feed.label, null, { timeout: 60000 }).catch(() => {});
await wait(5000);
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
