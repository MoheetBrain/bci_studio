// Frame times of Mission 01 at two view sizes, in a real Chrome against the production build:
//   1440 × 900 at a pixel ratio of 1, and 721 × 1324 at a pixel ratio of 2 (the owner's pane, as measured 2026-11-26).
//
//   npm run build && node tests/e2e/mission-perf.mjs            (HEADED=1 for a visible window)
//
// For each size: 6 s of stick flight at the tissue's overview (every beacon and the route in view), 6 s at the recording
// array, and 6 s in the bay — flown by a SIMULATED controller. Frame intervals, main-thread work per frame and the aim
// query come from the world's own recorder (src/world/perf.ts). Writes docs/evidence/first-contact/performance.txt.
//
// What this is: a measurement on THIS machine, in headless Chrome, which draws to an off-screen surface. It is not a
// measurement of the owner's pane in the desktop app, of a display's refresh, or of another machine.
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 5192, BASE = `http://127.0.0.1:${PORT}`;
const out = join(root, 'docs/evidence/first-contact');
mkdirSync(out, { recursive: true });
if (!existsSync(join(root, 'dist/index.html'))) { console.error('dist/ not found — run npm run build first'); process.exit(2); }
const server = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* wait */ } await new Promise((r) => setTimeout(r, 250)); }

const T = (id) => `[data-testid="${id}"]`;
const lines = [];
const browser = await chromium.launch({ channel: 'chrome', headless: !process.env.HEADED, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=metal'] });
const gpu = await (async () => { const p = await browser.newPage(); const r = await p.evaluate(() => { const c = document.createElement('canvas').getContext('webgl2'); const e = c?.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; }); await p.close(); return r; })();
for (const [w, h, dpr] of [[1440, 900, 1], [721, 1324, 2]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  await ctx.addInitScript(() => { window.__pads = []; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => window.__pads }); });
  const page = await ctx.newPage();
  const wait = (ms) => page.waitForTimeout(ms);
  const pad = (s = {}) => page.evaluate((s) => { const buttons = Array.from({ length: 17 }, (_, i) => { const v = s.buttons?.[i] ?? 0; return { pressed: v > 0.5, touched: v > 0, value: v }; }); window.__pads = [{ id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), axes: [s.lx ?? 0, s.ly ?? 0, s.rx ?? 0, s.ry ?? 0], buttons }]; }, s);
  const poseAt = (v) => page.evaluate((v) => { const c = window.__world.controller, d = [v.lookAt[0] - v.pos[0], v.lookAt[1] - v.pos[1], v.lookAt[2] - v.pos[2]]; c.auto = null; c.setPose({ pos: v.pos, yaw: Math.atan2(-d[0], -d[2]), pitch: Math.atan2(d[1], Math.hypot(d[0], d[2])) }); c.snapCamera(); }, v);
  const view = (id) => page.evaluate((k) => window.__nav.dests.find((d) => d.id === k).view, id);
  const fly = async () => { await page.evaluate(() => window.__world.perf.start()); const t0 = Date.now(); while (Date.now() - t0 < 6000) { const u = (Date.now() - t0) / 1000; await pad({ ly: -0.6, rx: 0.5 * Math.sin(u * 1.3), ry: 0.2 * Math.cos(u) }); await wait(60); } await pad({}); return page.evaluate(() => { window.__world.perf.stop(); return window.__world.perf.report(); }); };
  await page.goto(`${BASE}/#/world`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector(T('m-start'), { timeout: 60000 });
  await page.waitForFunction(() => !!window.__mission.store.getState().baseline && window.__task.store.getState().status === 'ready' && window.__world.rt.frames > 5, null, { timeout: 90000 });
  await page.click(T('m-begin')); await wait(1200); await page.click(T('m-skip')).catch(() => {}); await wait(600);
  await pad({}); await wait(200); await pad({ buttons: { 3: 1 } }); await wait(120); await pad({}); await wait(300);
  await poseAt({ pos: [150, 6, 520], lookAt: [-70, 8, 20] }); await wait(500);
  const bay = await fly();
  await page.click(T('m-to-brain')).catch(async () => { await page.evaluate(() => window.__world.store.getState().select(null)); await wait(200); await page.click(T('m-to-brain')); });
  await page.waitForSelector(`${T('journey')}[data-place="brain"]`, { timeout: 30000 });
  await page.waitForSelector(`${T('brain-stage')}[data-ready="1"]`, { timeout: 60000 }); await wait(1200);
  await page.click(T('m-enter'));
  await page.waitForSelector(`${T('journey')}[data-place="cortex"]`, { timeout: 30000 });
  await page.waitForFunction(() => window.__world.rt.frames > 8 && !window.__world.controller.auto, null, { timeout: 30000 }); await wait(2500);
  const quality0 = await page.evaluate(() => window.__world.store.getState().quality);
  await poseAt(await view('cx-arrival')); await wait(600);
  const overview = await fly();
  await poseAt(await view('cx-recording')); await wait(900);
  const recording = await fly();
  const quality1 = await page.evaluate(() => window.__world.store.getState().quality);
  const line = (n, r) => `  ${n.padEnd(34)} ${String(r.frames).padStart(4)} frames · median ${r.frameMs.median} ms · 95th ${r.frameMs.p95} ms · worst ${r.frameMs.worst} ms · main-thread work median ${r.workMs.median} ms · aim query median ${r.pickMs.median} ms`;
  lines.push(`${w} × ${h} CSS px at pixel ratio ${dpr}  (${w * dpr} × ${h * dpr} device px) — detail level: ${quality0}${quality1 !== quality0 ? ` → ${quality1} (lowered by the game during the run)` : ''}`, line('bay', bay), line('tissue · overview (beacons, route)', overview), line('tissue · recording array', recording), '');
  console.log(lines.slice(-5).join('\n'));
  await ctx.close();
}
await browser.close(); server.kill();
let machine = 'unknown';
try { machine = `${execFileSync('sysctl', ['-n', 'machdep.cpu.brand_string']).toString().trim()} · macOS ${execFileSync('sw_vers', ['-productVersion']).toString().trim()}`; } catch { /* not macOS */ }
writeFileSync(join(out, 'performance.txt'), [
  `Mission 01 — First contact · frame times, ${new Date().toISOString()}`,
  `Chrome (${process.env.HEADED ? 'headed' : 'headless'}), production build served by vite preview. Renderer: ${gpu}. Machine: ${machine}.`,
  'Each row: 6 s of stick flight by a simulated controller. Frame times are intervals between drawn frames as recorded by src/world/perf.ts.',
  '',
  ...lines,
  'Not measured: the owner’s pane in the desktop app, a physical display, another machine, a physical controller.',
  'Headless Chrome draws to an off-screen surface: an interval near 16.7 ms means the 60 Hz frame clock was met, not how much headroom there is.',
  '',
].join('\n'));
process.exit(0);
