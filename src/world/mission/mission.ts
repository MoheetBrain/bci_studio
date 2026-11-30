// Mission 01 as it runs: what is remembered of it, what the selected thing lets the player do, and the feed that the
// arm in the bay (and its small picture in the tissue) is drawn from.
//
// The rules are model/mission.ts (pure). This file reads the facts those rules are judged by from the stores and the
// models, and never writes a scientific value except through the models' own commands (a change of the circuit's
// causes, a change of the rig, a calibration, a fault, a choice of decoder).
//
// Kept apart on purpose, each in its own store and its own saved record:
//   mission state      this file (hbci.world.mission.v1): which steps were shown to be done, test results, the rig chosen;
//   simulation state   circuitLab.ts and the pilot session in its worker;
//   player state       the craft's pose and the view (journeyStore.ts);
//   presentation       how much explanation is shown (journeyStore.ts, worldStore.ts).
import { create } from 'zustand';
import { controller } from '../controller';
import { changesBetween, type ContactId } from '../model/journey';
import { PROBE_TIP, sceneToModel } from '../model/layout';
import { ADC, ADC_GAINS, PULSE, clampPulse, digitise, pulseRun, type Digitised, type PulseRun } from '../model/lessons';
import { workshopCircuit } from '../model/circuits';
import { rt } from '../runtime';
import { audio, type Sfx } from '../audio/engine';
import { useNav } from '../nav/nav';
import { EXEMPLAR_ID } from '../journey/exemplar';
import {
  BASELINE, DRILLS, NO_FACTS, STAGES, STEPS, advance, faultOf, better, currentStep, explainTest, firstLook, missionDone, passes, summarise,
  type Done, type Facts, type StageId, type StepId, type TestSummary,
} from '../model/mission';
import { PILOT_BASE, PILOT_DECODERS, RIG_LIMITS, RIG_STEP, type PilotDecoderId, type PilotFault, type PilotRig, type PilotSnapshot, type ReachTest } from '../model/pilot';
import { allBodies } from '../pickRegistry';
import { useWorld, type Selection } from '../worldStore';
import { useLab, isContactId, replay } from '../journey/circuitLab';
import { applyFault, calibrate, clearFaults, resetTask, runTest, setDecoder, setRig, startTask, task, useTask } from '../journey/decoderTask';
import { useJourney } from '../journey/journeyStore';

const KEY = 'hbci.world.mission.v2', KEY_V1 = 'hbci.world.mission.v1', MASTERY = 'hbci.world.mastery.v1';
export const DECODER_NAME: Record<string, string> = { linear: 'Linear', kalman: 'Kalman filter', mlp8: 'Small network' };

interface SavedMission {
  v: 2;
  started: boolean; done: Done;
  baseline: TestSummary | null; last: TestSummary | null; best: TestSummary | null; tests: number;
  rig: PilotRig; decoderId: PilotDecoderId;
  seen: StageId[];
  sawBaseline: boolean; inTissue: boolean; pointed: boolean; pilotHits: number;
  /** The player has calibrated (beyond the fitting every session starts with). */
  recal: boolean;
  /** The decoders were fitted for the saved rig when it was saved. */
  fitted: boolean;
  /** A fault drill has been started (ever), which fault is in force now, and how each drill ended. */
  drill: boolean;
  fault: PilotFault | null;
  /** Per drill: the passing test, and whether the link held without anything being changed (`untouched`). */
  drills: Partial<Record<PilotFault, { result: TestSummary; untouched: boolean; tests: number }>>;
  /** Tests run and changes made since the present fault began. */
  sinceFault: { tests: number; changes: number };
  sound: boolean;
  /** At the neuron: the membrane model fired after a pulse the player sent; the pulse's amplitude as last set. */
  apFired: boolean; pulseAmp: number;
  /** At the converter: the gain of the "invisible spike" experiment as last set, and whether it was tried. */
  adcGain: number; adcTried: boolean;
  /** Steps passed over because they were done in an earlier play-through. */
  skipped: StepId[];
}
const FRESH: SavedMission = {
  v: 2, started: false, done: {}, baseline: null, last: null, best: null, tests: 0, rig: { ...BASELINE.rig }, decoderId: BASELINE.decoderId,
  seen: [], sawBaseline: false, inTissue: false, pointed: false, pilotHits: 0, recal: false, fitted: true, drill: false, fault: null, drills: {}, sinceFault: { tests: 0, changes: 0 }, sound: false,
  apFired: false, pulseAmp: PULSE.start, adcGain: ADC.startGain, adcTried: false, skipped: [],
};
function load(): SavedMission {
  const fresh = (): SavedMission => ({ ...FRESH, rig: { ...FRESH.rig } });
  try {
    let x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as (Partial<SavedMission> & { v?: number }) | null;
    if (!x) {
      // a record of the earlier mission ("Restore movement"): its results and rig carry over; its steps are mapped to
      // the chapters that kept their meaning, and the ones that are new here start undone
      const old = JSON.parse(localStorage.getItem(KEY_V1) ?? 'null') as (Record<string, unknown> & { v?: number; done?: Record<string, true> }) | null;
      if (old && old.v === 1 && typeof old.done === 'object') {
        const keep: Done = {};
        for (const k of ['see', 'enter', 'timing', 'record', 'chain', 'array', 'calibrate', 'link', 'pilot'] as const) if (old.done?.[k]) keep[k] = true;
        x = { ...(old as Partial<SavedMission>), v: 2, done: keep };
      }
    }
    if (!x || x.v !== 2 || typeof x.done !== 'object' || !x.rig || !Number.isFinite(x.rig.nearUm) || !Number.isFinite(x.rig.threshK)) return fresh();
    return { ...fresh(), ...x, v: 2, decoderId: (PILOT_DECODERS as readonly string[]).includes(x.decoderId ?? '') ? x.decoderId! : 'linear', seen: Array.isArray(x.seen) ? x.seen : [],
      pulseAmp: clampPulse(x.pulseAmp ?? PULSE.start), adcGain: (ADC_GAINS as readonly number[]).includes(x.adcGain ?? -1) ? x.adcGain! : ADC.startGain, skipped: Array.isArray(x.skipped) ? x.skipped : [] };
  } catch { return fresh(); }
}
/** Steps that were done in ANY play-through in this browser: what a later one may pass over. */
function loadMastery(): Partial<Record<StepId, true>> { try { return (JSON.parse(localStorage.getItem(MASTERY) ?? '{}') ?? {}) as Partial<Record<StepId, true>>; } catch { return {}; } }
const mastery = loadMastery();
export const mastered = (id: StepId): boolean => !!mastery[id];
function learn(done: Done): void {
  let changed = false;
  for (const s of STEPS) if (s.skippable && done[s.id] && !mastery[s.id]) { mastery[s.id] = true; changed = true; }
  if (changed) try { localStorage.setItem(MASTERY, JSON.stringify(mastery)); } catch { /* not remembered */ }
}

interface MissionState extends SavedMission {
  /** What the assistant last said about a result, and a counter so that the same sentence can be shown again. */
  told: { text: string; n: number } | null;
  /** A long task of the mission that is running now. */
  busy: null | 'calibrating' | 'testing';
  /** The mission's outcome card is open. */
  outcome: boolean;
  /** The hint for the present step is shown. */
  hint: boolean;
  /** The idea behind the present step is open ("Explain"). */
  explain: boolean;
  /** The workbench menu is open (the bay's engineering station). */
  bench: boolean; benchIndex: number;
  /** The mission log is open. */
  log: boolean;
  /** The last pulse sent to the membrane model, and a counter so that the same amplitude can be sent again. */
  pulse: { run: PulseRun; n: number } | null;
  patch: (p: Partial<SavedMission>) => void;
  tell: (text: string) => void;
}
let timer: ReturnType<typeof setTimeout> | null = null;
function persist(): void {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    const s = useMission.getState(), out: Record<string, unknown> = {};
    for (const k of Object.keys(FRESH)) out[k] = (s as unknown as Record<string, unknown>)[k];
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* storage unavailable: the mission is not remembered */ }
  }, 300);
}
export const useMission = create<MissionState>((set, get) => ({
  ...load(), told: null, busy: null, outcome: false, hint: false, explain: false, bench: false, benchIndex: 0, log: false, pulse: null,
  patch: (p) => { set(p); persist(); },
  tell: (text) => set({ told: { text, n: (get().told?.n ?? 0) + 1 } }),
}));

// ── the facts ───────────────────────────────────────────────────────────────────────────────────────────────────
export function readFacts(): Facts {
  const m = useMission.getState(), l = useLab.getState(), t = useTask.getState(), j = useJourney.getState(), info = t.info;
  const changed = changesBetween(l.lab.baseline.recipe.parameters, l.lab.setup).length > 0;
  const a1 = l.rec.P1?.ampsUv.T, a2 = l.rec.P2?.ampsUv.T;
  return {
    ...NO_FACTS,
    sawBaseline: m.sawBaseline, inTissue: m.inTissue, pointedAtBranch: m.pointed,
    apFired: m.apFired,
    sawOneInput: (l.lab.setup.aMs == null) !== (l.lab.setup.bMs == null),
    tFiredAfterChange: changed && l.lab.setup.aMs != null && l.lab.setup.bMs != null && l.lab.result.firedMs != null,
    contactsCompared: a1 != null && a2 != null && Math.abs(a1 - a2) >= 1,
    atArray: j.place === 'cortex' && j.station === 'array' && j.declared,
    rigChanged: !!info && (info.rig.nearUm !== BASELINE.rig.nearUm || info.rig.threshK !== BASELINE.rig.threshK),
    stagesSeen: m.seen.length,
    recalibrated: m.recal, current: info?.current ?? false,
    test: m.last, pilotHits: m.pilotHits, faulted: !!info && (info.cond.lost.length > 0 || info.cond.noiseUv !== PILOT_BASE.noiseUv || info.cond.drift !== 0),
  };
}
/** Tick whatever the facts show to be done. Called a few times a second and after every command of the mission. */
export function syncMission(): void {
  const m = useMission.getState();
  if (!m.started) { useNav.getState().setTarget(null, 'mission'); return; }
  const done = advance(m.done, readFacts());
  // the route goes to where the present step is done (unless the player has asked for somewhere else)
  { const step = currentStep(done, !!m.fault); useNav.getState().setTarget(step ? step.dest : null, 'mission'); }
  if (done === m.done) return;
  learn(done);
  const was = missionDone(m.done), now = missionDone(done);
  m.patch({ done });
  // the mission's result is shown: the controls go back to the craft, so that the card can be answered
  if (!was && now) { controller.setContext('explore'); useMission.setState({ outcome: true }); }
  cue('step');
}
export const stepNow = () => { const m = useMission.getState(); return currentStep(m.done, !!m.fault); };
/** May the present step be passed over? Only one that teaches a principle, and only if it was done in an earlier play-through. */
export function canSkip(): boolean { const s = stepNow(); return !!s && !!s.skippable && mastered(s.id) && !useMission.getState().done[s.id]; }
export function skipStep(): void {
  const s = stepNow(), m = useMission.getState();
  if (!s || !canSkip()) return;
  m.patch({ done: { ...m.done, [s.id]: true }, skipped: [...m.skipped.filter((x) => x !== s.id), s.id] });
  cue('step'); syncMission();
}

/** The reconstructed neuron's number among the scene's cells (after the 5 circuit cells and the 24 units). */
const EXEMPLAR_SLOT = 29;
// ── the feed: where the arm's endpoint, the intention and the target are ────────────────────────────────────────
/** Positions are in the task's own units (the table is −1.15 … 1.15 on both axes). */
export const feed = {
  mode: 'rest' as 'rest' | 'live' | 'replay',
  pos: [0, 0] as [number, number], ghost: [0, 0] as [number, number], target: null as [number, number] | null,
  /** 0…1, falls after a target was reached. */
  flash: 0,
  /** For a replay: which reach is being shown and how they went so far. */
  trial: 0, results: [] as boolean[], label: '',
};
const REPLAY_SPEED = 2.5;
let rp: null | { test: ReachTest; t: number; onEnd?: () => void; baseline: boolean } = null;
export function startReplay(test: ReachTest, label: string, baseline = false, onEnd?: () => void): void {
  rp = { test, t: 0, onEnd, baseline };
  feed.mode = 'replay'; feed.label = label; feed.trial = 0; feed.results = []; feed.flash = 0;
}
export function stopReplay(): void { if (rp) { const end = rp.onEnd; rp = null; feed.mode = 'rest'; feed.label = ''; end?.(); } }
export const replaying = () => !!rp;
/** Once per drawn frame. */
export function feedFrame(dt: number): void {
  feed.flash *= Math.exp(-dt / 0.35);
  if (rt.flash[EXEMPLAR_SLOT] > 0.001) rt.flash[EXEMPLAR_SLOT] *= Math.exp(-dt / 0.5); else rt.flash[EXEMPLAR_SLOT] = 0;
  if (rp) {
    rp.t += dt * REPLAY_SPEED;
    let t = rp.t, k = 0;
    const tr = rp.test.trials;
    // each reach is followed by a short pause on its outcome
    while (k < tr.length && t >= tr[k].timeS + 0.5) { t -= tr[k].timeS + 0.5; k++; }
    if (k !== feed.trial) { for (let i = feed.results.length; i < Math.min(k, tr.length); i++) { feed.results.push(tr[i].hit); if (tr[i].hit) { feed.flash = 1; cue('hit'); } else cue('miss'); } feed.trial = k; }
    if (k >= tr.length) { const end = rp.onEnd; rp = null; feed.mode = 'rest'; feed.target = null; end?.(); return; }
    const x = tr[k], n = x.path.length / 2, f = Math.min(n - 1, Math.max(0, t / 0.05 - 1)), i = Math.floor(f), u = f - i, j = Math.min(n - 1, i + 1);
    feed.pos = [x.path[i * 2] + (x.path[j * 2] - x.path[i * 2]) * u, x.path[i * 2 + 1] + (x.path[j * 2 + 1] - x.path[i * 2 + 1]) * u];
    feed.ghost = [x.ghost[i * 2] + (x.ghost[j * 2] - x.ghost[i * 2]) * u, x.ghost[i * 2 + 1] + (x.ghost[j * 2 + 1] - x.ghost[i * 2 + 1]) * u];
    feed.target = x.target;
    return;
  }
  const cur = task.cur, prev = task.prev, live = controller.context === 'pilot' && !!cur;
  if (!live || !cur) { feed.mode = 'rest'; feed.target = cur ? cur.target : null; if (cur) { feed.pos = cur.cursor; feed.ghost = cur.ghost; } return; }
  const u = Math.min(1, (performance.now() - task.arrived) / 50), a = prev && prev.bin === cur.bin - 1 ? prev : cur;
  feed.mode = 'live';
  feed.pos = [a.cursor[0] + (cur.cursor[0] - a.cursor[0]) * u, a.cursor[1] + (cur.cursor[1] - a.cursor[1]) * u];
  feed.ghost = [a.ghost[0] + (cur.ghost[0] - a.ghost[0]) * u, a.ghost[1] + (cur.ghost[1] - a.ghost[1]) * u];
  feed.target = cur.target;
}
/** Called by the task for every 50 ms bin it reports. */
export function onTaskSnap(s: PilotSnapshot): void {
  if (!s.ended) return;
  if (s.ended.hit) { feed.flash = 1; cue('hit'); }
  const m = useMission.getState();
  // a target counts for the mission only if the player's own intent was driving, after the link was shown to work
  if (s.ended.hit && controller.context === 'pilot' && m.started && m.done.link) { m.patch({ pilotHits: m.pilotHits + 1 }); syncMission(); }
}

// ── starting a session ──────────────────────────────────────────────────────────────────────────────────────────
export const boot = { baselineRun: null as ReachTest | null, done: null as Promise<void> | null, ready: false };
/**
 * Every session starts with the interface AS FOUND — the baseline rig, its decoders fitted under it — and measures
 * the baseline on it. Only then is the set-up the player had saved put back (and fitted again, if it was fitted when
 * it was saved). So the baseline is the same test of the same thing in every session.
 */
export function bootMission(): Promise<void> {
  return (boot.done ??= (async () => {
    task.startRig = BASELINE.rig;
    await startTask(7, BASELINE.rig);
    const t = await runTest();
    if (t) { boot.baselineRun = t; useMission.getState().patch({ baseline: summarise(t) }); }
    const m = useMission.getState(), info = useTask.getState().info;
    const fitted = m.fitted, moved = !!info && (m.rig.nearUm !== info.rig.nearUm || m.rig.threshK !== info.rig.threshK);
    if (moved) await setRig(m.rig);
    // the link as it was without any fault (fitted, if it was fitted or a drill was running on it) …
    if (moved && (fitted || m.fault)) await calibrate();
    if (m.decoderId !== 'linear') await setDecoder(m.decoderId);
    // … then the fault that was in force, and the fit under it if there was one
    if (m.fault) { await applyFault(m.fault); if (fitted) await calibrate(); }
    boot.ready = true;
    useMission.getState().patch({ fitted: useTask.getState().info?.current ?? fitted });
    syncMission();
  })());
}
/** Where a device is, for looking at it. */
export function deviceBound(id: string): { c: [number, number, number]; r: number } | null { return allBodies().find((b) => b.kind === 'device' && b.id === id)?.bound ?? null; }

// ── commands of the mission ─────────────────────────────────────────────────────────────────────────────────────
const say = (text: string) => useWorld.getState().say(text);
const ready = () => useTask.getState().status === 'ready' && !!useTask.getState().info?.calibration && !useMission.getState().busy;

/** Run the reach test on the set-up as it is, remember the result, show it on the arm, and say what it means. */
export async function testNow(): Promise<TestSummary | null> {
  if (!ready()) { say('The decoders are still being fitted — a moment.'); return null; }
  useMission.setState({ busy: 'testing' });
  const t = await runTest();
  useMission.setState({ busy: null });
  if (!t) return null;
  const m = useMission.getState(), sum = summarise(t), fault = faultOf(sum), isBase = fault === 'none' && sum.current && sum.rig.nearUm === BASELINE.rig.nearUm && sum.rig.threshK === BASELINE.rig.threshK && sum.decoderId === BASELINE.decoderId && sum.digest === m.baseline?.digest;
  const since = { tests: m.sinceFault.tests + 1, changes: m.sinceFault.changes };
  // a drill ends with the first test that passes with its fault in force
  const won = m.fault && fault === m.fault && passes(sum) && !m.drills[m.fault] ? { drills: { ...m.drills, [m.fault]: { result: sum, untouched: since.changes === 0, tests: since.tests } } } : {};
  m.patch({ last: sum, tests: m.tests + 1, sinceFault: since, ...won, ...(passes(sum) && fault === 'none' && better(m.best, sum) ? { best: sum } : {}) });
  if ('drills' in won) { controller.setContext('explore'); useMission.setState({ outcome: true }); }
  const text = isBase && !m.done.chain ? firstLook(sum) : explainTest(sum, isBase ? null : useMission.getState().baseline);
  m.tell(text);
  cue(passes(sum) ? 'pass' : 'fail');
  startReplay(t, isBase ? 'Baseline — the interface as found' : `Your set-up — ${DECODER_NAME[sum.decoderId] ?? sum.decoderId}`, isBase, () => { if (isBase) useMission.getState().patch({ sawBaseline: true }); syncMission(); });
  syncMission();
  return sum;
}
export async function calibrateNow(): Promise<void> {
  if (useTask.getState().status !== 'ready' || useMission.getState().busy) return;
  useMission.setState({ busy: 'calibrating' });
  await calibrate();
  useMission.setState({ busy: null });
  { const mm = useMission.getState(); mm.patch({ recal: true, fitted: true, sinceFault: { ...mm.sinceFault, changes: mm.sinceFault.changes + 1 } }); }
  const info = useTask.getState().info, sc = info?.calibration?.scores[info.decoderId];
  useMission.getState().tell(`Calibrated for this set-up: fitted on 20 scripted reaches, scored on 10 others. ${DECODER_NAME[info?.decoderId ?? ''] ?? 'The decoder'} explains ${sc ? `${Math.round(Math.max(0, sc.r2) * 100)} %` : 'an unknown share'} of the held-out movement. Now test it.`);
  cue('step');
  syncMission();
}
/** The drill to offer next: the first one not yet passed. */
export const nextDrill = (): PilotFault | null => DRILLS.find((d) => !useMission.getState().drills[d.id])?.id ?? null;
/**
 * Start a fault drill. Each drill starts from the player's link as it is WITHOUT any fault and freshly fitted — so
 * that what breaks is the fault's doing and nothing left over from the drill before.
 */
export async function startDrill(f: PilotFault | null = nextDrill()): Promise<void> {
  if (!ready() || !f) return;
  useMission.setState({ outcome: false, busy: 'calibrating' });
  await clearFaults();
  if (!useTask.getState().info?.current) await calibrate();
  await applyFault(f);
  useMission.setState({ busy: null });
  const m = useMission.getState(), d = { ...m.drills };
  delete d[f];
  m.patch({ drill: true, fault: f, drills: d, sinceFault: { tests: 0, changes: 0 }, done: { ...m.done, fault: undefined, recover: undefined } as Done });
  m.tell(`Fault drill — ${DRILLS.find((x) => x.id === f)!.name.toLowerCase()}. ${DRILLS.find((x) => x.id === f)!.what} The decoders are the ones you had. Test the link.`);
  cue('fail');
  syncMission();
}
/** End the drill: the fault is cleared and the decoders are fitted again for the set-up without it. */
export async function endDrill(): Promise<void> {
  if (!ready()) return;
  useMission.setState({ busy: 'calibrating' });
  await clearFaults();
  if (!useTask.getState().info?.current) await calibrate();
  useMission.setState({ busy: null });
  useMission.getState().patch({ fault: null });
  syncMission();
}

/** Begin the mission from nothing: every step, every result and the rig are as they were found. The circuit experiment is reset too. */
export async function restartMission(): Promise<void> {
  stopReplay();
  useLab.getState().reset();
  if (controller.context === 'pilot') controller.setContext('explore');
  useMission.getState().patch({ ...FRESH, rig: { ...FRESH.rig }, started: true, sound: useMission.getState().sound });
  useMission.setState({ told: null, outcome: false, hint: false, explain: false, bench: false, log: false, pulse: null });
  await resetTask(BASELINE.rig);
  const t = await runTest();
  if (t) { boot.baselineRun = t; useMission.getState().patch({ baseline: summarise(t) }); }
}

async function changeRig(p: Partial<PilotRig>): Promise<void> {
  if (useTask.getState().status !== 'ready') return;
  await setRig(p);
  const rig = useTask.getState().info?.rig;
  if (rig) { const mm = useMission.getState(); mm.patch({ rig: { ...rig }, fitted: useTask.getState().info?.current ?? false, sinceFault: { ...mm.sinceFault, changes: mm.sinceFault.changes + 1 } }); }
  syncMission();
}
async function chooseDecoder(by: number): Promise<void> {
  const info = useTask.getState().info;
  if (!info || useTask.getState().status !== 'ready') return;
  const i = PILOT_DECODERS.indexOf(info.decoderId), id = PILOT_DECODERS[(i + by + PILOT_DECODERS.length) % PILOT_DECODERS.length];
  await setDecoder(id);
  { const mm = useMission.getState(); mm.patch({ decoderId: id, sinceFault: { ...mm.sinceFault, changes: mm.sinceFault.changes + 1 } }); }
  const sc = useTask.getState().info?.evaluation?.scores[id];
  say(`${DECODER_NAME[id]} now drives the arm${sc ? ` — it explains ${Math.round(Math.max(0, sc.r2) * 100)} % of fresh scripted reaches under the present conditions` : ''}.`);
  syncMission();
}

// ── the small experiments at a place ────────────────────────────────────────────────────────────────────────────
const CIRCUIT_IDS = workshopCircuit(0).cells.map((c) => c.id);
/** Give the membrane model one pulse of the amplitude that is set, and show what it computed. */
export function sendPulse(): void {
  const m = useMission.getState(), run = pulseRun(m.pulseAmp), before = m.pulse?.run ?? null;
  useMission.setState({ pulse: { run, n: (m.pulse?.n ?? 0) + 1 } });
  if (run.fired) {
    // the whole reconstructed cell lights at once: the model is one point and says nothing about travel along branches
    rt.flash[EXEMPLAR_SLOT] = 1;
    if (!m.apFired) m.patch({ apFired: true });
    cue('hit');
    const mv = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(0)} mV`;
    if (before?.fired && before.ampUaCm2 !== run.ampUaCm2) m.tell(`${run.ampUaCm2} µA/cm² instead of ${before.ampUaCm2}: the spike peaks at ${mv(run.peakMv)} (it was ${mv(before.peakMv)}) and comes ${run.latencyMs! < before.latencyMs! ? 'sooner' : 'later'} — ${run.latencyMs!.toFixed(1)} ms after the pulse instead of ${before.latencyMs!.toFixed(1)}. Its size hardly depends on the push: a spike is close to all-or-nothing. A neuron signals with whether and when it fires, not with how big.`);
    else m.tell(`It fired. ${run.ampUaCm2} µA/cm² pushed the membrane past its threshold, and the membrane did the rest: up to ${mv(run.peakMv)} and back within a few milliseconds. A prediction before you try it: will a stronger pulse make a bigger spike?`);
  } else {
    cue('miss');
    m.tell(`No spike. ${run.ampUaCm2} µA/cm² lifted the membrane from ${run.restMv.toFixed(0)} to ${run.peakMv.toFixed(0)} mV, and it sank back. Below the threshold nothing is passed on — try a stronger pulse.`);
  }
  syncMission();
}
/** After an input was moved in time: say it when the outcome at T changed, from the run's own numbers. */
function sayTiming(firedBefore: boolean): void {
  const l = useLab.getState().lab, r = l.result, a = l.setup.aMs, b = l.setup.bMs;
  if (a == null || b == null || (r.firedMs != null) === firedBefore) return;
  const gap = Math.abs(b - a).toFixed(1);
  useMission.getState().tell(r.firedMs != null
    ? `T fires, at ${r.firedMs.toFixed(1)} ms. With the inputs ${gap} ms apart, enough of the first push is still there when the second lands: together they cross the threshold. That is integration — and the threshold makes it a decision. To find the edge, move it later again until T falls silent.`
    : `T is silent again, ${(r.thresholdMv - r.peakMv).toFixed(1)} mV short: ${gap} ms apart is too far. The first push has leaked away before the second arrives.`);
  cue(r.firedMs != null ? 'hit' : 'miss');
}
const REST_MV = workshopCircuit(0).cells.find((c) => c.id === 'T')!.el;
/** Switch one of the circuit's two inputs off (no pulse on it in the next run) or on again at its usual time. */
export function switchInput(id: 'A' | 'B', on: boolean): void {
  const which = id === 'A' ? 'aMs' : 'bMs', l = useLab.getState(), m = useMission.getState();
  l.change({ [which]: on ? (id === 'A' ? 10 : 22) : null }); replay();
  const r = useLab.getState().lab.result, other = id === 'A' ? 'B' : 'A';
  if (!on) m.tell(`Input ${id} is off: ${other} acts alone. T rises ${(r.peakMv - REST_MV).toFixed(1)} mV and needs ${(r.thresholdMv - REST_MV).toFixed(0)} — one input is a nudge, not enough to fire it. A prediction before you switch ${id} back on: will two inputs, 12 ms apart, be enough?`);
  else m.tell(r.firedMs != null ? `Both inputs are on and T fires at ${r.firedMs.toFixed(1)} ms.` : `Both inputs are on — and T is still silent, ${(r.thresholdMv - r.peakMv).toFixed(1)} mV short. A’s push has partly leaked away before B’s arrives. Move B’s spike in time (← →).`);
  cue('select'); syncMission();
}
/** Put a contact down just outside a circuit cell (beside T: the suggested site that hears T well and the others weakly). */
export function placeBeside(id: ContactId, cellId: string): void {
  const c = workshopCircuit(0).cells.find((x) => x.id === cellId);
  if (!c) return;
  const at = cellId === 'T' ? PROBE_TIP : [c.pos[0] - 20, c.pos[1] - 27, c.pos[2] + 5];
  useLab.getState().place(id, sceneToModel(at));
  const rec = useLab.getState().rec[id], a = rec?.ampsUv.T, fires = useLab.getState().lab.result.firedMs != null;
  useWorld.getState().select({ kind: 'site', id });
  useMission.getState().tell(`${id} is beside ${cellId}. From there T’s spike is ${a != null ? a.toFixed(0) : '—'} µV${fires ? '' : ' (T does not fire in this run, so there is nothing of T to hear yet)'}. Inside the cell the same spike is about 100 000 µV: a contact outside gets a small echo.${id === 'P1' ? ' Now put P2 beside a cell further away.' : ''}`);
  cue('select'); syncMission();
}
/** The "invisible spike" experiment at the gain that is set. */
export const adcNow = (): Digitised => digitise(useMission.getState().adcGain);

// ── what the selected thing lets the player do ──────────────────────────────────────────────────────────────────
/** Things of the mission that can be aimed at and selected (kind 'device'). */
export const DEVICES: Record<string, { label: string; role: string; stage?: StageId }> = {
  'bay:arm': { label: 'Virtual arm', role: 'the effector · moved by the decoder only', stage: 'arm' },
  'bay:board': { label: 'Reach-test board', role: 'runs the test · shows every result' },
  'bay:console': { label: 'Decoder console', role: 'choose and calibrate the decoder', stage: 'decoder' },
  'bay:specimen': { label: 'The brain', role: 'atlas anatomy · go in from here' },
  'bay:chip': { label: 'Hamiltonian chip', role: 'engineering view · RTL evidence' },
  ...Object.fromEntries(STAGES.map((s) => [`stage:${s.id}`, { label: s.name, role: s.status === 'live' ? 'signal chain' : s.status === 'stand-in' ? 'signal chain · statistical stand-in' : 'signal chain · bypassed in the running task', stage: s.id }])),
};
export const stageOf = (sel: Selection | null): StageId | null => (sel?.kind === 'device' ? DEVICES[sel.id]?.stage ?? null : sel?.kind === 'site' && /^ch\d$/.test(sel.id) ? 'contact' : null);
export const channelOf = (sel: Selection | null): number => (sel?.kind === 'site' && /^ch\d$/.test(sel.id) ? +sel.id.slice(2) - 1 : 0);

export interface Adjust { what: string; value: string; less: string; more: string; step: (by: 1 | -1) => void; atMin: boolean; atMax: boolean }
export interface Use { label: string; run: () => void; busy?: boolean }
export interface MissionHooks { toBrain: () => void; pilot: () => void; studio: (workspace?: string) => void }
export const hooks: MissionHooks = { toBrain: () => undefined, pilot: () => undefined, studio: () => undefined };

/** The value the selected thing lets the player change with ← →, if any. */
export function adjustFor(sel: Selection | null): Adjust | null {
  if (!sel) return null;
  // the neuron: the amplitude of the pulse given to the membrane model
  if (sel.kind === 'context' && sel.id === EXEMPLAR_ID && useJourney.getState().place === 'cortex') {
    const v = useMission.getState().pulseAmp;
    return { what: 'Pulse of current (1 ms)', value: `${v} µA/cm²`, less: 'weaker', more: 'stronger', atMin: v <= PULSE.min, atMax: v >= PULSE.max, step: (by) => { useMission.getState().patch({ pulseAmp: clampPulse(v + by * PULSE.step) }); } };
  }
  // the converter: the gain in front of it, for the "invisible spike" experiment (a separate calculation; not the live task)
  if (sel.kind === 'device' && sel.id === 'stage:adc') {
    const g = useMission.getState().adcGain, i = (ADC_GAINS as readonly number[]).indexOf(g);
    return { what: 'Gain before the converter', value: `× ${g.toLocaleString('en-GB')}`, less: 'less', more: 'more', atMin: i <= 0, atMax: i >= ADC_GAINS.length - 1, step: (by) => { const n = ADC_GAINS[Math.max(0, Math.min(ADC_GAINS.length - 1, i + by))]; useMission.getState().patch({ adcGain: n, adcTried: true }); cue('select'); } };
  }
  if (sel.kind === 'cell' && (sel.id === 'A' || sel.id === 'B') && useJourney.getState().place === 'cortex') {
    const which = sel.id === 'A' ? 'aMs' : 'bMs', l = useLab.getState(), raw = l.lab.setup[which];
    // an input that is switched off has no time to move: switch it on first (use)
    if (raw == null) return null;
    const v = raw;
    return {
      what: `Input ${sel.id} fires at`, value: `${v.toFixed(1)} ms`, less: 'earlier', more: 'later', atMin: v <= 0, atMax: v >= 50,
      step: (by) => { const fine = controller.held.has('brake') || controller.pad.brake ? 0.25 : 1, was = useLab.getState().lab.result.firedMs != null; useLab.getState().change({ [which]: Math.max(0, Math.min(50, Math.round((v + by * fine) * 4) / 4)) }); replay(); sayTiming(was); syncMission(); },
    };
  }
  // after the mission the board and the arm block also choose the fault drill
  if (sel?.kind === 'device' && (sel.id === 'bay:board' || sel.id === 'stage:arm') && missionDone(useMission.getState().done)) {
    const m = useMission.getState(), ids: Array<PilotFault | null> = [null, ...DRILLS.map((d) => d.id)], i = ids.indexOf(m.fault);
    return { what: 'Fault drill', value: m.fault ? DRILLS.find((d) => d.id === m.fault)!.name : 'none', less: 'previous', more: 'next', atMin: false, atMax: false, step: (by) => { if (useMission.getState().busy) return; const f = ids[(i + by + ids.length) % ids.length]; void (f ? startDrill(f) : endDrill()); } };
  }
  const st = stageOf(sel), info = useTask.getState().info;
  if (!st || !info) return null;
  if (st === 'contact') {
    const v = info.rig.nearUm, [lo, hi] = RIG_LIMITS.nearUm;
    return { what: 'Contacts to nearest units', value: `${v} µm`, less: 'closer', more: 'further', atMin: v <= lo, atMax: v >= hi, step: (by) => void changeRig({ nearUm: v + by * RIG_STEP.nearUm }) };
  }
  if (st === 'detector') {
    const v = info.rig.threshK, [lo, hi] = RIG_LIMITS.threshK;
    return { what: 'Threshold', value: `${v} × noise`, less: 'lower', more: 'higher', atMin: v <= lo, atMax: v >= hi, step: (by) => void changeRig({ threshK: v + by * RIG_STEP.threshK }) };
  }
  if (st === 'decoder') return { what: 'Decoder', value: DECODER_NAME[info.decoderId] ?? info.decoderId, less: 'previous', more: 'next', atMin: false, atMax: false, step: (by) => void chooseDecoder(by) };
  return null;
}
/** What "use" does on the selected thing, if anything. */
export function useFor(sel: Selection | null): Use | null {
  if (!sel) return null;
  const inTissue = useJourney.getState().place === 'cortex';
  if (inTissue && sel.kind === 'context' && sel.id === EXEMPLAR_ID) return { label: 'Send the pulse', run: sendPulse };
  if (inTissue && sel.kind === 'cell' && (sel.id === 'A' || sel.id === 'B') && !useMission.getState().done.timing) {
    const which = sel.id === 'A' ? 'aMs' : 'bMs', off = useLab.getState().lab.setup[which] == null;
    return { label: off ? `Switch input ${sel.id} on` : `Switch input ${sel.id} off`, run: () => switchInput(sel.id as 'A' | 'B', off) };
  }
  if (inTissue && sel.kind === 'cell' && CIRCUIT_IDS.includes(sel.id)) {
    const c = useLab.getState().lab.contacts, id: ContactId = !c.P1 ? 'P1' : 'P2';
    return { label: `Put contact ${id} beside ${sel.id}`, run: () => placeBeside(id, sel.id) };
  }
  if (sel.kind !== 'device') return null;
  const m = useMission.getState(), busy = !!m.busy || useTask.getState().status !== 'ready';
  switch (sel.id) {
    case 'bay:specimen': return { label: 'Go to the brain', run: hooks.toBrain };
    case 'bay:board': case 'stage:arm': return { label: m.busy === 'testing' ? 'Testing…' : 'Run the reach test', run: () => void testNow(), busy };
    case 'bay:console': case 'stage:decoder': return { label: m.busy === 'calibrating' ? 'Calibrating…' : 'Calibrate', run: () => void calibrateNow(), busy };
    case 'bay:arm': return { label: controller.context === 'pilot' ? 'Release the arm' : 'Take the arm', run: hooks.pilot, busy };
    case 'bay:chip': return { label: 'Open the workbench menu', run: () => useMission.setState({ bench: true }) };
    case 'stage:adc': case 'stage:afe': return { label: 'Open the signal workbench', run: () => hooks.studio('signal') };
    default: return null;
  }
}
/** A selection was made: what the mission notes about it. */
export function noteSelection(sel: Selection | null): void {
  const st = stageOf(sel), m = useMission.getState();
  if (st && sel?.kind === 'device' && sel.id.startsWith('stage:') && !m.seen.includes(st)) { m.patch({ seen: [...m.seen, st] }); syncMission(); }
}
export const isContactSel = (sel: Selection | null): sel is Selection & { id: ContactId } => sel?.kind === 'site' && isContactId(sel.id);

// ── sound: small confirmation cues, played by the audio engine (audio/engine.ts) at its effects volume. They are
// feedback of the interface only — not the sound of anything neural.
type Cue = Extract<Sfx, 'step' | 'hit' | 'miss' | 'pass' | 'fail' | 'select'>;
export function cue(c: Cue): void { audio.sfx(c); }

task.onSnap = onTaskSnap;
// whether the decoders fit the set-up is remembered with it, so that a later visit can put the same state back
useTask.subscribe((s, p) => { if (boot.ready && s.info && s.info !== p.info && s.info.current !== useMission.getState().fitted) useMission.getState().patch({ fitted: s.info.current }); });
if (typeof window !== 'undefined') (window as unknown as { __mission?: unknown }).__mission = { store: useMission, feed, facts: readFacts, sync: syncMission, test: testNow, calibrate: calibrateNow, drill: startDrill, restart: restartMission, adjustFor, useFor, sendPulse, switchInput, placeBeside, adcNow, skip: skipStep };
