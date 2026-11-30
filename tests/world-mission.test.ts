// Mission 01 — RESTORE MOVEMENT. What the mission's claims rest on, checked on the models themselves:
//   · the two things the rig lets the player change act through the declared model and through nothing else;
//   · the reach test is deterministic and matched (same targets, same random numbers), and does not disturb the live task;
//   · the baseline fails, a supported intervention passes, and each of those is a computed result;
//   · the arm's endpoint in a test is moved by the decoder's output only;
//   · a step of the mission is ticked by facts, never taken back, and the fault drill cannot be ticked before the mission.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NEAR0_UM, N_CH, VMAX, layoutUnits, unitAmpUv } from '../src/experiment/model/motor.ts';
import { defaultSetup, runWorkshop, workshopCircuit } from '../src/world/model/circuits.ts';
import { DEST } from '../src/world/model/places.ts';
import {
  ACTS, BASELINE, DRILLS, MISSION, NO_FACTS, PASS_HITS, STAGES, STEPS, advance, better, currentStep, explainFor, explainTest, faultOf, firstLook, hintFor, missionDone, passes, readStage, summarise, unitsAt,
  type Facts, type TestSummary,
} from '../src/world/model/mission.ts';
import {
  PEAK_KEPT, PILOT_BASE, PILOT_RIG, PilotSession, REACH_TEST, RIG_LIMITS, clampRig, detectProb, detectorNoiseUv, genBin, intentOf, operatorCode, scriptedDataset,
  type PilotExport,
} from '../src/world/model/pilot.ts';

const asFound = () => { const s = new PilotSession(7); s.setRig(BASELINE.rig); s.calibrate(); return s; };
const sum = (s: PilotSession): TestSummary => summarise(s.reachTest()!);

test('the rig: its defaults are the reference the surrogate always used, and its limits are the recording model’s own', () => {
  assert.deepEqual(PILOT_RIG, { nearUm: NEAR0_UM, threshK: 4.5 });
  assert.deepEqual(RIG_LIMITS.nearUm, [25, 200]); assert.deepEqual(RIG_LIMITS.threshK, [3, 7]);
  assert.deepEqual(clampRig({ nearUm: 5, threshK: 99 }), { nearUm: 25, threshK: 7 });
  assert.deepEqual(clampRig({ nearUm: NaN, threshK: NaN }), PILOT_RIG);
  // with the default rig a bin of the population is exactly what it was before the rig existed
  const thr = new Float32Array(N_CH).fill(4.5 * detectorNoiseUv(7)), a = new Float32Array(N_CH), b = new Float32Array(N_CH);
  for (let k = 0; k < 40; k++) {
    genBin(11, k, 0.6, -0.3, PILOT_BASE, thr, new Float64Array(24).fill(-1), a);
    genBin(11, k, 0.6, -0.3, PILOT_BASE, thr, new Float64Array(24).fill(-1), b, undefined, NEAR0_UM);
    assert.deepEqual(Array.from(a), Array.from(b));
  }
});

test('distance acts through the 1/distance rule only: further away, every spike is smaller and fewer are counted', () => {
  const u = layoutUnits().filter((x) => x.ch === 0);
  for (const x of u) assert.ok(unitAmpUv(x, 150) < unitAmpUv(x, 45));
  const near = unitsAt(0, { nearUm: 45, threshK: 4.5 }, 7), far = unitsAt(0, { nearUm: 150, threshK: 4.5 }, 7);
  assert.equal(near.length, 3);
  near.forEach((n, i) => { assert.ok(n.atContactUv > far[i].atContactUv && n.pCounted >= far[i].pCounted); assert.ok(Math.abs(n.atDetectorUv - PEAK_KEPT * n.atContactUv) < 1e-9); });
  assert.ok(near[0].pCounted > 0.95 && far[0].pCounted < 0.1, `nearest unit: ${near[0].pCounted} at 45 µm, ${far[0].pCounted} at 150 µm`);
  const count = (nearUm: number) => { const d = scriptedDataset(3, 6, PILOT_BASE, new Float32Array(N_CH).fill(4.5 * detectorNoiseUv(7)), nearUm); let n = 0; for (const c of d.counts) n += c; return n; };
  assert.ok(count(45) > 5 * count(150), `${count(45)} spikes counted at 45 µm, ${count(150)} at 150 µm`);
});

test('the threshold factor moves the thresholds at once, as multiples of the noise at calibration, and leaves the decoders alone', () => {
  const s = asFound(), id = s.calibration!.id, sigma = detectorNoiseUv(7);
  assert.equal(s.current, true);
  const p0 = unitsAt(0, s.rig, 7)[0].pCounted;
  s.setRig({ threshK: 3 });
  assert.equal(s.rig.threshK, 3); assert.equal(s.calibration!.id, id, 'no calibration happened'); assert.equal(s.current, false, 'the decoders are now out of date');
  assert.ok(unitsAt(0, s.rig, 7)[0].pCounted > p0, 'a lower threshold counts more of the same spikes');
  assert.ok(Math.abs(detectProb(30, 3 * sigma, sigma) - unitsAt(0, { nearUm: 45, threshK: 3 }, 7).find(() => true)!.pCounted) < 1, 'same rule');
  assert.equal(s.commands.at(-1)!.kind, 'rig'); assert.equal(s.commands.at(-1)!.target, '150|3');
  s.setRig({ threshK: 3 });
  assert.equal(s.commands.filter((c) => c.kind === 'rig').length, 2, 'setting the same rig again is not a command');
});

test('the reach test: deterministic, matched, and it leaves the live task exactly as it was', () => {
  const s = asFound(), bin = s.bin, cursor = [...s.cursor], digest = s.digest(), cmds = s.commands.length;
  const a = s.reachTest()!, b = s.reachTest()!;
  assert.equal(a.digest, b.digest); assert.deepEqual(a.trials.map((t) => t.target), b.trials.map((t) => t.target));
  assert.equal(s.bin, bin); assert.deepEqual(s.cursor, cursor); assert.equal(s.digest(), digest); assert.equal(s.commands.length, cmds, 'a test is not a command of the session');
  assert.equal(a.targets, REACH_TEST.targets); assert.equal(a.trials.length, REACH_TEST.targets);
  // matched: a different set-up is tested on the same first target, and on the same random numbers
  const t = new PilotSession(7); t.setRig({ nearUm: 60, threshK: 4.5 }); t.calibrate();
  const c = t.reachTest()!;
  assert.deepEqual(c.trials[0].target, a.trials[0].target); assert.deepEqual(c.trials[0].start, [0, 0]);
  assert.notEqual(c.digest, a.digest);
  // a different seed is a different test
  assert.notEqual(s.reachTest(5)!.digest, a.digest);
  // before any calibration there is nothing to test
  assert.equal(new PilotSession(7).reachTest(), null);
});

test('the baseline fails and a supported intervention passes — both computed, on the same trials', () => {
  const s = asFound(), base = sum(s);
  assert.equal(base.hits, 3, 'the interface as found reaches 3 of 8'); assert.equal(passes(base), false);
  assert.ok(base.meanRateHz < 1, `the contacts count ${base.meanRateHz} spikes a second each`);
  assert.equal(faultOf(base), 'none'); assert.equal(base.current, true);
  // 1 · move the array closer without calibrating: old weights on new signals (whatever that gives, it is flagged)
  s.setRig({ nearUm: 75 });
  const stale = sum(s);
  assert.equal(stale.current, false);
  // 2 · calibrate: the same eight targets are reached, and sooner than with the old weights
  s.calibrate();
  const fixed = sum(s);
  assert.ok(passes(fixed) && fixed.hits === 8 && fixed.current, `after calibration: ${fixed.hits} of 8`);
  assert.ok(fixed.meanTimeS! < 2 && fixed.meanTimeS! < (stale.meanTimeS ?? Infinity), `${fixed.meanTimeS} s per reach (old weights: ${stale.hits} of 8, ${stale.meanTimeS} s)`);
  assert.ok(better(base, fixed) && !better(fixed, base));
  // another route: leave the array where it is and lower the threshold. It passes, more slowly
  const k = asFound(); k.setRig({ nearUm: 135, threshK: 3 }); k.calibrate();
  const low = sum(k);
  assert.ok(passes(low) && low.meanTimeS! > fixed.meanTimeS!, `far array, low threshold: ${low.hits} of 8 in ${low.meanTimeS} s`);
  // and one that does not help: a higher threshold with the array where it was found
  const h = asFound(); h.setRig({ threshK: 6 }); h.calibrate();
  assert.equal(passes(sum(h)), false);
  assert.equal(PASS_HITS, 7);
});

test('in a test the arm’s endpoint is moved by the decoder’s output and by nothing else', () => {
  const s = new PilotSession(7); s.setRig({ nearUm: 60, threshK: 4.5 }); s.calibrate();
  const t = s.reachTest()!;
  // every step of the path is at most one bin of the largest velocity a decoder may give (they are not clipped: allow 3×)
  for (const tr of t.trials) for (let i = 2; i < tr.path.length; i += 2) assert.ok(Math.hypot(tr.path[i] - tr.path[i - 2], tr.path[i + 1] - tr.path[i - 1]) < 3 * VMAX * 0.05 + 1e-9);
  // with every contact silent the same decoder gives no usable movement: the operator's intention alone moves nothing
  s.cond = { ...s.cond, lost: [0, 1, 2, 3, 4, 5, 6, 7] };
  const dead = s.reachTest()!;
  assert.equal(dead.hits, 0); assert.ok(dead.rateHz.every((r) => r === 0));
  // the ghost is where the intention alone would have gone — and it does reach the targets
  const g = t.trials[0], n = g.ghost.length;
  assert.ok(Math.hypot(g.ghost[n - 2] - g.target[0], g.ghost[n - 1] - g.target[1]) < 0.35);
  // the scripted operator: towards the target, slowly when close, nothing when on it
  assert.deepEqual(intentOf(operatorCode([0, 0], [1, 0])), [1, 0]);
  assert.ok(Math.abs(Math.hypot(...intentOf(operatorCode([0, 0], [0.2, 0]))) - 0.45) < 1e-9);
  assert.equal(operatorCode([0.5, 0.5], [0.5, 0.52]), 0);
});

test('a session with rig changes replays exactly from its command log', () => {
  const s = asFound();
  for (let k = 0; k < 30; k++) s.step(1);
  s.setRig({ nearUm: 60 }); s.calibrate(); s.setDecoder('kalman');
  for (let k = 0; k < 60; k++) s.step(3);
  s.setRig({ threshK: 3.5 });
  for (let k = 0; k < 30; k++) s.step(12);
  const x = JSON.parse(JSON.stringify(s.export())) as PilotExport, r = PilotSession.import(x);
  assert.equal(r.matches, true);
  assert.deepEqual(r.session.rig, s.rig); assert.deepEqual(r.session.cursor, s.cursor);
  assert.equal(r.session.reachTest()!.digest, s.reachTest()!.digest, 'and gives the same test result');
});

test('the three fault drills, from a link at 45 µm: what breaks, and what brings it back', () => {
  // as the game does it: the session as found first, then the player's rig, then a calibration
  const at = (nearUm: number, threshK = 4.5) => { const s = asFound(); s.setRig({ nearUm, threshK }); s.calibrate(); return s; };
  const link = () => at(45);
  assert.deepEqual(DRILLS.map((d) => d.id), ['lost', 'drift', 'noise']);
  // noise: the old thresholds let noise through; a calibration sets them again
  const n = link(); n.fault('noise');
  const n0 = sum(n);
  assert.equal(faultOf(n0), 'noise'); assert.equal(n0.hits, 0); assert.ok(n0.meanRateHz > 100);
  assert.match(explainTest(n0, null), /noise has risen/);
  n.calibrate(); assert.ok(passes(sum(n)), 'recalibrated under the noise');
  // …but from further away the spikes no longer reach the new thresholds: calibration alone does not help
  const far = at(75); far.fault('noise'); far.calibrate();
  const f = sum(far);
  assert.equal(passes(f), false); assert.match(explainTest(f, null), /bring the array closer/);
  // drift: the linear decoder loses the link, the Kalman filter keeps it without being refitted
  const d = link(); d.fault('drift');
  assert.equal(passes(sum(d)), false);
  d.setDecoder('kalman'); assert.ok(passes(sum(d)), 'Kalman tolerates the drift');
  // lost contacts: a link that leans on a low threshold with the array far away does not survive; a strong one does
  const weak = at(120, 3.5); assert.ok(passes(sum(weak)));
  weak.fault('lost'); assert.equal(sum(weak).hits, 0);
  const strong = link(); strong.fault('lost'); assert.ok(passes(sum(strong)));
  assert.equal(faultOf({ lost: 3, noiseUv: 17.5, drift: 0 }), 'several'); assert.equal(faultOf({ lost: 0, noiseUv: 7, drift: 0 }), 'none');
});

test('steps are ticked by facts, in any order, never taken back; the drill cannot come before the mission', () => {
  assert.deepEqual(STEPS.map((s) => s.id), ['see', 'enter', 'neuron', 'one', 'timing', 'record', 'chain', 'array', 'calibrate', 'link', 'pilot', 'fault', 'recover']);
  assert.deepEqual(advance({}, NO_FACTS), {});
  assert.equal(currentStep({})!.id, 'see');
  const pass: TestSummary = { hits: 8, targets: 8, meanTimeS: 1.5, fit: 0.6, rig: { nearUm: 60, threshK: 4.5 }, decoderId: 'linear', lost: 0, noiseUv: 7, drift: 0, current: true, meanRateHz: 20, digest: 'x' };
  // a later step whose fact holds is ticked although earlier ones are open
  let done = advance({}, { ...NO_FACTS, tFiredAfterChange: true });
  assert.deepEqual(done, { timing: true }); assert.equal(currentStep(done)!.id, 'see');
  // a fact that stops holding does not untick
  assert.equal(advance(done, NO_FACTS), done);
  // the array step needs both: being there, and a rig that differs from the baseline
  assert.equal(advance({}, { ...NO_FACTS, atArray: true }).array, undefined);
  assert.equal(advance({}, { ...NO_FACTS, atArray: true, rigChanged: true }).array, true);
  // a passing test with a fault in force does not make the link step; nor does a drill tick before the mission is done
  const faulted: Facts = { ...NO_FACTS, faulted: true, test: { ...pass, lost: 3 } };
  done = advance({}, faulted);
  assert.equal(done.link, undefined); assert.equal(done.fault, undefined); assert.equal(done.recover, undefined);
  done = advance({}, { ...NO_FACTS, test: pass, pilotHits: 3 });
  assert.ok(done.link && done.pilot && missionDone(done));
  assert.equal(currentStep(done, false)!.id, 'see', 'the open steps are still offered');
  done = advance(done, faulted);
  assert.ok(done.fault && done.recover);
  // a failed test under a fault ticks "fault" only
  const d2 = advance({ link: true, pilot: true }, { ...NO_FACTS, faulted: true, test: { ...pass, hits: 2, drift: 1 } });
  assert.ok(d2.fault && !d2.recover);
  for (const s of STEPS) assert.ok(hintFor(s.id, NO_FACTS, BASELINE.rig).length > 20);
});

test('First contact: eight chapters in the order of the signal chain; every step has a place, a reason and an idea behind it', () => {
  assert.equal(MISSION.title, 'First contact'); assert.match(MISSION.question, /information inside a biological neural system/);
  assert.deepEqual(Object.keys(ACTS).map(Number), [1, 2, 3, 4, 5, 6, 7, 8]);
  // chapters never go backwards, and every chapter has a step
  for (let i = 1; i < STEPS.length; i++) assert.ok(STEPS[i].act >= STEPS[i - 1].act, STEPS[i].id);
  assert.deepEqual([...new Set(STEPS.map((s) => s.act))], [1, 2, 3, 4, 5, 6, 7, 8]);
  for (const s of STEPS) {
    assert.ok(DEST[s.dest], `${s.id} is done at a destination that exists`);
    assert.ok(s.why.length > 40 && s.more.length > 30 && s.goal.length > 10, s.id);
    const e = explainFor(s.id);
    assert.ok(e.title.length > 5 && e.text.length >= 2 && e.text.every((t) => t.length > 60), `${s.id} has an explanation of the idea`);
  }
  // where a step is done agrees with where its destination is
  for (const s of STEPS) if (s.where !== 'either') assert.equal(DEST[s.dest].place === 'cortex' ? 'tissue' : 'bay', s.where === 'bay' ? 'bay' : 'tissue', s.id);
  // the steps that teach a principle may be passed over on a later play-through; the ones that produce the result may not
  assert.deepEqual(STEPS.filter((s) => s.skippable).map((s) => s.id), ['neuron', 'one', 'timing', 'record']);
  // the new steps are ticked by their own facts
  assert.deepEqual(advance({}, { ...NO_FACTS, apFired: true }), { neuron: true });
  assert.deepEqual(advance({}, { ...NO_FACTS, sawOneInput: true }), { one: true });
  assert.equal(currentStep({ see: true, enter: true })!.id, 'neuron');
  assert.equal(currentStep({ see: true, enter: true, neuron: true, one: true, timing: true, record: true })!.id, 'chain', 'the chain is followed before the array is moved');
});

test('what the explanations say about the five-cell circuit is what the circuit computes', () => {
  const c = workshopCircuit(0), ti = c.cells.findIndex((x) => x.id === 'T'), T = c.cells[ti];
  const peak = (s: Partial<ReturnType<typeof defaultSetup>>) => { const r = runWorkshop({ ...defaultSetup(0), ...s }); let m = -Infinity; for (const v of r.v[ti]) m = Math.max(m, v); return { rise: m - T.el, fired: r.spikes[ti].length > 0 }; };
  const need = T.vth - T.el;
  assert.equal(need, 16, 'T needs 16 mV');
  const one = peak({ bMs: null });
  assert.ok(Math.abs(one.rise - 10) < 0.1 && !one.fired, `one input lifts T by ${one.rise.toFixed(2)} mV: “about 10 mV”, and it stays silent`);
  assert.ok(Math.abs(peak({ aMs: null }).rise - one.rise) < 1e-6, 'either input alone does the same');
  const both = peak({});
  assert.ok(!both.fired && Math.abs(need - both.rise - 0.7) < 0.05, `at the start the two together are ${(need - both.rise).toFixed(2)} mV short: “0.7 mV short”`);
  // “bring them within 10 ms of each other and T fires”
  assert.equal(peak({ bMs: 20 }).fired, true); assert.equal(peak({ bMs: 20.25 }).fired, false);
  assert.equal(peak({ bMs: 10 }).fired, true); assert.equal(peak({ bMs: 0 }).fired, true);
  // the membrane time constant the explanation gives: C / g = 15 ms
  assert.ok(Math.abs(T.cm / T.gl - 15) < 1e-9);
});

test('what the assistant says follows from the result’s own numbers', () => {
  const s = asFound(), base = sum(s);
  // the first look at the baseline says what is seen and uses no term of the chain that has not been met yet
  assert.match(firstLook(base), /^3 of 8\. /); assert.doesNotMatch(firstLook(base), /threshold|µV|contact|calibrat/);
  assert.match(explainTest(base, null), /^3 of 8\. The contacts counted about 0\.\d spikes a second each/);
  s.setRig({ nearUm: 60 });
  assert.match(explainTest(sum(s), base), /fitted for a different set-up/);
  s.calibrate();
  const ok = explainTest(sum(s), base);
  assert.match(ok, /^8 of 8, \d\.\d s per reach: a reliable link\./); assert.match(ok, /The baseline was 3 of 8 on the same targets\./);
  s.setRig({ threshK: 3 }); s.setRig({ nearUm: 200 }); s.calibrate();
  // (whatever the outcome, the sentence quotes the result it was given)
  const t = sum(s); assert.ok(explainTest(t, base).startsWith(`${t.hits} of 8`));
});

test('the signal chain: every stage reads from the declared models, and says which stages the running task does not compute', () => {
  assert.deepEqual(STAGES.map((s) => s.id), ['contact', 'afe', 'adc', 'filter', 'detector', 'counts', 'decoder', 'arm']);
  assert.deepEqual(STAGES.filter((s) => s.status === 'bypassed').map((s) => s.id), ['afe', 'adc']);
  assert.deepEqual(STAGES.filter((s) => s.param).map((s) => [s.id, s.param]), [['contact', 'nearUm'], ['detector', 'threshK'], ['decoder', 'decoder']]);
  const rig = { nearUm: 75, threshK: 4.5 }, u = unitsAt(0, rig, 7);
  const c = readStage('contact', 0, rig, PILOT_BASE, 7);
  for (const x of u) assert.ok(c.leaves.includes(x.atContactUv >= 100 ? x.atContactUv.toFixed(0) : x.atContactUv.toFixed(1)), `${c.leaves} names ${x.atContactUv}`);
  assert.match(readStage('afe', 0, rig, PILOT_BASE, 7).note, /^BYPASSED/); assert.match(readStage('adc', 0, rig, PILOT_BASE, 7).note, /^BYPASSED/);
  assert.match(readStage('filter', 0, rig, PILOT_BASE, 7).note, /^STAND-IN/);
  // the detector's line changes with the threshold, and with the noise
  const d1 = readStage('detector', 0, rig, PILOT_BASE, 7), d2 = readStage('detector', 0, { ...rig, threshK: 3 }, PILOT_BASE, 7), d3 = readStage('detector', 0, rig, { ...PILOT_BASE, noiseUv: 17.5 }, 7);
  assert.notEqual(d1.leaves, d2.leaves); assert.match(d3.leaves, /times a second/); assert.match(d1.leaves, /about once every \d+ s/);
  assert.match(readStage('detector', 0, { ...rig, threshK: 6 }, PILOT_BASE, 7).leaves, /less than once in 20 s/);
  assert.match(readStage('arm', 0, rig, PILOT_BASE, 7).note, /No finger, grip or force is decoded/);
  for (const s of STAGES) { const r = readStage(s.id, 3, rig, PILOT_BASE, 7, 'Linear'); assert.ok(r.enters && r.does && r.leaves && r.note); }
});
