// MISSION 01 — FIRST CONTACT. The rules of the mission, as a pure module (tests/world-mission.test.ts).
//
// The question the mission asks: HOW CAN INFORMATION INSIDE A BIOLOGICAL NEURAL SYSTEM BECOME USEFUL INFORMATION INSIDE
// A COMPUTER? It is answered by following the signal chain once, end to end, in eight chapters:
//
//   1 purpose        a virtual arm driven through an unreliable link: what a BCI has to do, seen failing;
//   2 enter          the whole brain as the map, the motor cortex entrance, the change of scale;
//   3 the neuron     one cell, its parts, and an all-or-nothing pulse (a separate membrane model);
//   4 computation    a small circuit: one input, then two, and when they arrive (integration and threshold);
//   5 recording      what an instrument outside the cell gets of it: size falls with distance;
//   6 the chain      contact → front end → converter → filter → threshold → counts → decoder → output;
//   7 decode         the population, the array, calibration, and a matched test of the improved link;
//   8 return         the decoder drives the arm; what was found; where to go next.
//
// What decides anything here is a number a model computed:
//   · a step of the mission is done when a FACT read from a model or from the scene says so (never because a button
//     was pressed in a certain order);
//   · "the link works" means the reach test (model/pilot.ts) gave at least REACH_TEST.passHits of REACH_TEST.targets.
//     The test runs the set-up exactly as it is — rig, thresholds, condition, decoder weights — so a pass is a pass
//     however it was reached (a decoder that tolerates a fault without being refitted has earned it);
//   · the baseline is the same test on the set-up as found: the same targets, the same random numbers.
//
// FOUR models take part and they are NOT one physiological model:
//   the membrane model (Hodgkin–Huxley, one point)          chapter 3 — a threshold and a pulse. Shown beside a
//                                                           reconstructed neuron; not fitted to it, not joined to it;
//   the five-cell circuit (leaky integrate-and-fire)        chapters 4 and 5 — timing, and what a contact picks up;
//   the population of 24 tuned units at 8 contacts          chapters 6 to 8 — the recording rig, the decoder, the arm;
//   the atlas (measured anatomy)                            where the mission is entered. No cell of it is modelled.
// Nothing computed in one feeds another. The mission says so where the player crosses from one to the next.
//
// Nothing here is a clinical claim: the "movement" is a cursor's two velocity components drawn as an arm's endpoint.
import { BIN_MS, DEFAULT_MOTOR, DSP_BAND_HZ, N_CH, VMAX, VREF_V, layoutUnits, unitAmpUv } from '../../experiment/model/motor.ts';
import { lsbOf } from '../../experiment/model/dsp.ts';
import type { DestId } from './places.ts';
import { PEAK_KEPT, PILOT_BASE, PILOT_TAU_MS, REACH_TEST, RIG_LIMITS, detectProb, detectorNoiseUv, falseRateHz, type PilotCondition, type PilotFault, type PilotRig, type ReachTest } from './pilot.ts';

export const MISSION = { n: 1, id: 'first-contact', title: 'First contact', question: 'How can information inside a biological neural system become useful information inside a computer?', goal: 'Follow a signal from one neuron to a decoded movement — and make the link reliable.' } as const;

/** The interface as the player finds it. A declared starting condition of the game, chosen because it fails. */
export const BASELINE: { rig: PilotRig; decoderId: 'linear' } = { rig: { nearUm: 150, threshK: 4.5 }, decoderId: 'linear' };
export const PASS_HITS = REACH_TEST.passHits;
/** Targets the player has to reach with their own hands before the mission counts as done. */
export const PILOT_HITS = 3;

// ── what a test result is remembered as ─────────────────────────────────────────────────────────────────────────
export interface TestSummary {
  hits: number; targets: number; meanTimeS: number | null; fit: number;
  rig: PilotRig; decoderId: string; lost: number; noiseUv: number; drift: number;
  /** The decoders were fitted for the set-up that was tested. */
  current: boolean;
  /** Mean spikes counted per contact per second during the test. */
  meanRateHz: number;
  digest: string;
}
/** Which declared fault a condition is, if it is exactly one of them. */
export function faultOf(c: Pick<TestSummary, 'lost' | 'noiseUv' | 'drift'>): PilotFault | 'none' | 'several' {
  const n = +(c.lost > 0) + +(c.noiseUv !== PILOT_BASE.noiseUv) + +(c.drift !== 0);
  return n === 0 ? 'none' : n > 1 ? 'several' : c.lost > 0 ? 'lost' : c.drift !== 0 ? 'drift' : 'noise';
}
export const DRILLS: Array<{ id: PilotFault; name: string; what: string }> = [
  { id: 'lost', name: 'Lose three contacts', what: 'Contacts 1, 4 and 6 deliver nothing.' },
  { id: 'drift', name: 'Tuning drift', what: 'Every unit’s preferred direction and resting rate shift — a stand-in for change between sessions.' },
  { id: 'noise', name: 'Noise × 2.5', what: 'Electrode noise rises from 7 to 17.5 µV. The thresholds stay where calibration put them.' },
];
export function summarise(t: ReachTest): TestSummary {
  const live = t.rateHz.filter((_, ch) => !t.cond.lost.includes(ch));
  return {
    hits: t.hits, targets: t.targets, meanTimeS: t.meanTimeS, fit: t.fit, rig: { ...t.rig }, decoderId: t.decoderId, lost: t.cond.lost.length, noiseUv: t.cond.noiseUv, drift: t.cond.drift,
    current: t.current, meanRateHz: live.length ? live.reduce((a, b) => a + b, 0) / live.length : 0, digest: t.digest,
  };
}
export const passes = (t: Pick<TestSummary, 'hits'> | null | undefined): boolean => !!t && t.hits >= PASS_HITS;
/** Is b a better result than a? More targets first, then less time. */
export function better(a: TestSummary | null, b: TestSummary): boolean {
  if (!a) return true;
  if (b.hits !== a.hits) return b.hits > a.hits;
  return (b.meanTimeS ?? Infinity) < (a.meanTimeS ?? Infinity);
}

// ── facts and steps ─────────────────────────────────────────────────────────────────────────────────────────────
/** Everything a step is judged by. Each field is read from a model, a store or the scene by mission/mission.ts. */
export interface Facts {
  /** The baseline reach test has been run and its replay has been shown to the end. */
  sawBaseline: boolean;
  /** The tissue has been entered. */
  inTissue: boolean;
  /** A branch of a neuron (not its cell body) has been aimed at. (Kept as a fact; no step depends on it.) */
  pointedAtBranch: boolean;
  /** At the neuron, the membrane model was given a pulse by the player and fired an action potential. */
  apFired: boolean;
  /** A run of the five-cell circuit with exactly one of its two inputs was computed at the player's request. */
  sawOneInput: boolean;
  /** In the present run of the five-cell circuit, with both inputs and its causes changed from the baseline, T fired. */
  tFiredAfterChange: boolean;
  /** Both contacts are placed, and the size of T's spike differs between them (µV, by the observation model). */
  contactsCompared: boolean;
  /** The array has been reached and the statement that it is a different model has been read. */
  atArray: boolean;
  /** The rig differs from the baseline rig. */
  rigChanged: boolean;
  /** Stages of the signal chain that have been selected. */
  stagesSeen: number;
  /** Calibrations in this session beyond the first, and whether the decoders fit the present set-up. */
  recalibrated: boolean; current: boolean;
  /** The last reach test, if any. */
  test: TestSummary | null;
  /** Targets reached by the player's own intent, through the decoder, since the link test was first passed. */
  pilotHits: number;
  /** A declared fault is in force right now. */
  faulted: boolean;
}
export const NO_FACTS: Facts = { sawBaseline: false, inTissue: false, pointedAtBranch: false, apFired: false, sawOneInput: false, tFiredAfterChange: false, contactsCompared: false, atArray: false, rigChanged: false, stagesSeen: 0, recalibrated: false, current: true, test: null, pilotHits: 0, faulted: false };

export type StepId = 'see' | 'enter' | 'neuron' | 'one' | 'timing' | 'record' | 'chain' | 'array' | 'calibrate' | 'link' | 'pilot' | 'fault' | 'recover';
export interface Step {
  id: StepId;
  /** The chapter of the signal chain it belongs to, 1…8. */
  act: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  /** Where it is done. */
  where: 'bay' | 'tissue' | 'either';
  /** The destination it is done at: the route is drawn to it while this is the step being worked on. */
  dest: DestId;
  /** The objective, as one short imperative. */
  goal: string;
  /** Why it matters for a brain–computer interface — one sentence, shown first. */
  why: string;
  /** What to do, in one more sentence. */
  more: string;
  done: (f: Facts) => boolean;
  /** Part of the fault drill that follows the mission, not of the mission itself. */
  drill?: boolean;
  /** It teaches a principle that stays known: once done in this browser, a later play-through may skip it. */
  skippable?: boolean;
}
export const ACTS: Record<number, string> = { 1: 'Why this matters', 2: 'Enter the brain', 3: 'The neuron', 4: 'Biological computation', 5: 'Record it', 6: 'Follow the information', 7: 'Decode and improve', 8: 'Return' };
export const STEPS: Step[] = [
  { id: 'see', act: 1, where: 'bay', dest: 'hq-arm', goal: 'Watch the arm try to reach.',
    why: 'A brain–computer interface has three jobs: observe neural activity, extract what matters, and turn it into an output. This one is failing.',
    more: 'The bright ring is where the intention points. The arm is where the decoder puts it. They should move together.', done: (f) => f.sawBaseline },
  { id: 'enter', act: 2, where: 'bay', dest: 'brain-motor', goal: 'Go to the brain and enter the motor cortex.',
    why: 'To see why the link fails, follow the signal from its source. Movement-related activity is recorded from the fold in front of the central sulcus.',
    more: 'Follow the route to the brain map, then go in where the entrance is marked.', done: (f) => f.inTissue },
  { id: 'neuron', act: 3, where: 'tissue', dest: 'cx-neuron', skippable: true, goal: 'Make the neuron fire.',
    why: 'Everything a BCI reads starts as this: a brief electrical pulse of one cell — an action potential, or spike.',
    more: 'Select the large neuron and send it a pulse of current. Too weak and nothing happens; strong enough and it fires.', done: (f) => f.apFired },
  { id: 'one', act: 4, where: 'tissue', dest: 'cx-circuit', skippable: true, goal: 'Fire one input alone. Does the target fire?',
    why: 'A neuron’s spike is not a message by itself. It becomes one when it reaches another cell through a synapse and nudges that cell towards its own threshold.',
    more: 'Two input cells reach one target, T. Select input B and switch it off, so that A acts alone.', done: (f) => f.sawOneInput },
  { id: 'timing', act: 4, where: 'tissue', dest: 'cx-circuit', skippable: true, goal: 'Make the target fire with both inputs.',
    why: 'This is computation: the target adds up what arrives within a few milliseconds and fires only if the sum crosses its threshold.',
    more: 'With both inputs on, T still stays silent — they arrive too far apart. Select input B and move its spike in time.', done: (f) => f.tFiredAfterChange },
  { id: 'record', act: 5, where: 'tissue', dest: 'cx-circuit', skippable: true, goal: 'Record T from outside, twice.',
    why: 'An electrode does not read a neuron’s voltage. It sits outside the cell and picks up a far smaller echo that shrinks with distance.',
    more: 'Select T and put contact P1 beside it; put P2 beside a cell further away. Same spike, two sizes.', done: (f) => f.contactsCompared },
  { id: 'chain', act: 6, where: 'tissue', dest: 'cx-recording', goal: 'Follow a spike through the electronics.',
    why: 'Between a contact and a computer is a chain of stages. Each takes something in, changes it, and passes something on — and each can lose the signal.',
    more: 'Fly through the boundary ring to the rail above the array. Select three stages: each shows what goes in and what comes out.', done: (f) => f.stagesSeen >= 3 },
  { id: 'array', act: 7, where: 'tissue', dest: 'cx-recording', goal: 'Move the array closer to its units.',
    why: 'Here is the failure you saw in the bay: the contacts stand 150 µm from their nearest units, so the spikes arrive smaller than the threshold and are never counted.',
    more: 'Select the first stage of the rail — the recording contact — or any gold tip, and bring the array closer.', done: (f) => f.atArray && f.rigChanged },
  { id: 'calibrate', act: 7, where: 'either', dest: 'cx-recording', goal: 'Calibrate the decoders.',
    why: 'A decoder is fitted to the signals it was shown. Change the signals and its weights are out of date.',
    more: 'Select the decoder stage (or the decoder lab in the bay) and calibrate: 20 scripted reaches to fit, 10 others kept back to score.', done: (f) => f.recalibrated && f.current },
  { id: 'link', act: 7, where: 'either', dest: 'cx-recording', goal: `Pass the reach test: ${PASS_HITS} of ${REACH_TEST.targets}.`,
    why: 'An improvement only counts if it is measured the same way: the same targets and the same noise as the test that failed.',
    more: 'Select the last stage of the rail — the arm — and run the reach test. Only your set-up differs from the baseline.', done: (f) => passes(f.test) && faultOf(f.test!) === 'none' },
  { id: 'pilot', act: 8, where: 'bay', dest: 'hq-arm', goal: `Return to the bay and reach ${PILOT_HITS} targets yourself.`,
    why: 'The point of the whole chain: an intention moves something in the world — through the decoder and nothing else.',
    more: 'Fly through the uplink gate past the end of the rail. In the bay, select the arm and take it: your stick is the intention.', done: (f) => f.pilotHits >= PILOT_HITS },
  { id: 'fault', act: 8, where: 'either', dest: 'hq-arm', drill: true, goal: 'Something has failed. Test the link.',
    why: 'Real links degrade. What matters is what is left when something breaks.',
    more: 'A declared fault is in force. Run the reach test and see what is left of the link.', done: (f) => f.faulted && !!f.test && faultOf(f.test) !== 'none' },
  { id: 'recover', act: 8, where: 'either', dest: 'hq-arm', drill: true, goal: `Hold ${PASS_HITS} of ${REACH_TEST.targets} with the fault in force.`,
    why: 'There is more than one way back: another decoder, a new calibration, a different threshold, a different place for the array.',
    more: 'Read what the test says the contacts counted, change one thing, and test again.', done: (f) => passes(f.test) && faultOf(f.test!) !== 'none' },
];
export type Done = Partial<Record<StepId, true>>;

/** Ticks every step whose fact holds. A tick is never taken back: the facts may change again, what was shown stays shown. */
export function advance(done: Done, f: Facts): Done {
  let out = done;
  for (const s of STEPS) {
    if (out[s.id] || !s.done(f)) continue;
    // the fault drill belongs after the mission: it cannot be ticked before the link has been made
    if (s.drill && !out.pilot) continue;
    out = { ...out, [s.id]: true };
  }
  return out;
}
/** The step to work on: the first one not done, in order. null = everything is done. */
export const currentStep = (done: Done, drill = true): Step | null => STEPS.find((s) => !done[s.id] && (drill || !s.drill)) ?? null;
export const missionDone = (done: Done): boolean => !!done.link && !!done.pilot;
export const drillDone = (done: Done): boolean => !!done.recover;

// ── the assistant: authored sentences chosen by what the models report ──────────────────────────────────────────
/**
 * What a test result means, in a sentence, from its own numbers. This is authored logic over model output — it is not
 * a language model and it knows nothing that is not in the result.
 */
export function explainTest(t: TestSummary, baseline: TestSummary | null): string {
  const of = `${t.hits} of ${t.targets}`;
  const vs = baseline && baseline.digest !== t.digest ? ` The baseline was ${baseline.hits} of ${baseline.targets} on the same targets.` : '';
  if (t.hits >= PASS_HITS) {
    const time = t.meanTimeS != null ? `, ${t.meanTimeS.toFixed(1)} s per reach` : '';
    const slow = t.meanTimeS != null && t.meanTimeS > 2.2 ? (t.current ? ' It works, slowly: the decoder is getting few spikes to go on.' : ' It works, slowly — and with weights fitted for a different set-up: a calibration may speed it up.') : '';
    return `${of}${time}: a reliable link${t.lost ? ` on ${8 - t.lost} contacts` : ''}.${slow}${vs}`;
  }
  const fault = faultOf(t);
  if (fault === 'noise' && !t.current) return `${of}. The noise has risen to ${t.noiseUv} µV, and the thresholds still stand where the old noise put them: each contact counted about ${t.meanRateHz.toFixed(0)} crossings a second, most of them noise. A calibration sets the thresholds again.${vs}`;
  if (fault === 'noise' && t.meanRateHz < 3) return `${of}. With thresholds set for ${t.noiseUv} µV of noise, the spikes no longer reach them (about ${t.meanRateHz.toFixed(1)} counted a second). Bigger spikes are needed: bring the array closer, then calibrate.${vs}`;
  if (fault === 'drift' && !t.current) return `${of}. The units’ tuning has shifted, and these weights were fitted to the old tuning. One decoder tolerates that better than the others; a calibration refits them all.${vs}`;
  if (!t.current && fault === 'none') return `${of} — but the decoders were fitted for a different set-up, so this is a test of old weights on new signals. Calibrate, then test again.`;
  if (t.meanRateHz < 2) return `${of}. The contacts counted about ${t.meanRateHz.toFixed(1)} spikes a second each: the spikes arrive smaller than the threshold. Bring the array closer to its units, or lower the threshold.${vs}`;
  if (t.meanRateHz > 80) return `${of}. Each contact counted about ${t.meanRateHz.toFixed(0)} crossings a second — far more than its units fire. Most of that is noise: the threshold is too low.${vs}`;
  if (t.lost > 0) return `${of}. ${t.lost} contacts are silent, and this decoder still expects all eight: their missing share pulls the arm off course. Another decoder may cope; a calibration refits them all.${vs}`;
  return `${of}. The decoder is following the intention only loosely (R² ${Number.isFinite(t.fit) ? t.fit.toFixed(2) : '—'}).${vs}`;
}

/**
 * The first reading of the baseline, for a player who has not yet followed the signal chain: what can be SEEN, in
 * ordinary words, and the question it raises. The diagnosis in the chain's own terms (spike size, threshold, counts)
 * is `explainTest`, used once those terms have been met at the recording array.
 */
export function firstLook(t: TestSummary): string {
  return `${t.hits} of ${t.targets}. The ring is where the intention points; the arm is where the decoder put it. It lags, wanders and misses most targets — so somewhere between the neurons and the arm, information is being lost. Where? Follow the signal from its source.`;
}
/** What to do next for the step being worked on, chosen by the state of the models. One sentence; shown on request or after a pause. */
export function hintFor(step: StepId, f: Facts, rig: PilotRig): string {
  switch (step) {
    case 'see': return 'The arm is on the left of the bay. Aim the centre mark at it and select it to run the baseline again.';
    case 'enter': return 'The brain stands under glass in the middle of the bay: select it and go. On the brain, the glowing fold is the way in.';
    case 'neuron': return 'Aim at the large pale neuron beside beacon 2 and select it. Raise the pulse with ← → and send it — try a weak one first.';
    case 'one': return 'Select the input cell marked B and use it: that switches its pulse off for the next run. Then watch T.';
    case 'timing': return 'Switch input B back on if it is off, then move its spike earlier until the two inputs overlap at T.';
    case 'record': return 'Select T and use it to put P1 beside it; then select a cell further away (A, B or D) and do the same for P2.';
    case 'chain': return 'The row of blocks above the gold electrode tips is the electronics. Aim at one and select it — three in all.';
    case 'array': return f.atArray ? 'Select the first block of the rail (the contact) and press ← : every spike grows as the contacts come nearer.' : 'The array is past the boundary ring. Follow the route to beacon 5.';
    case 'calibrate': return 'Select the decoder block near the end of the rail (or the decoder lab in the bay) and calibrate.';
    case 'link': return !f.current ? 'The set-up changed after the last calibration. Calibrate first.' : rig.nearUm > 110 && rig.threshK > 3.5 ? 'Spikes that arrive smaller than the threshold are never counted. Compare their size with the threshold at the detector block.' : 'Run the reach test from the arm block at the end of the rail, or from the board in the bay.';
    case 'pilot': return 'The uplink gate is the ring past the last block of the rail. In the bay, select the arm and take the controls.';
    case 'fault': return 'Run the reach test from the board in the bay, or from the arm block at the end of the rail.';
    case 'recover': return 'Look at what the test says the contacts counted. Then try, in this order: another decoder, a calibration, a lower threshold, the array closer.';
  }
}
/**
 * The idea behind a step, for a player who is missing it. Not which button to press (that is the hint): the concept
 * itself, in ordinary words, with the model's own numbers where they help. Authored text — not a language model.
 */
export function explainFor(step: StepId): { title: string; text: string[] } {
  switch (step) {
    case 'see': return { title: 'What a brain–computer interface does', text: [
      'A BCI does three things in a row. It OBSERVES activity of neurons with electrodes. It EXTRACTS the part of that activity that says something useful. It TRANSLATES that into an output — here, the movement of an arm.',
      'If any one of the three fails, the output fails. In this test the arm reached 3 of 8 targets. The mission is to find which part is failing, by following the signal from the neuron to the arm.' ] };
    case 'enter': return { title: 'Why the motor cortex', text: [
      'The fold of cortex in front of the central sulcus — the precentral gyrus — contains most of the primary motor cortex. Activity there changes with intended movement, which is why intracortical BCI studies record from it.',
      'The brain you see is measured anatomy from one volunteer’s MRI. It ends at the surface: it contains no cells. What you enter next is an illustrative block of cortex, about a thousand times smaller in scale, with models running in it.' ] };
    case 'neuron': return { title: 'The action potential', text: [
      'A neuron keeps a small voltage across its membrane — about −65 mV at rest in this model. Push it a little and it drifts back. Push it past a threshold and channels in the membrane open by themselves: the voltage shoots up by about 100 mV and falls back within two milliseconds. That is an action potential, or spike.',
      'It is close to all-or-nothing: a stronger push does not make a bigger spike, only an earlier one. So a neuron cannot signal “more” with a bigger spike — it signals with WHETHER and WHEN it fires. Everything downstream, including a BCI, works with spike times.',
      'The trace here comes from the Hodgkin–Huxley equations for one patch of membrane. The branching shape beside it is a real reconstructed human neuron. The two are shown together but are not one model: a point has no branches.' ] };
    case 'one': return { title: 'Synapses: one input is a nudge', text: [
      'When input cell A fires, its spike travels to a synapse on the target T and makes T’s voltage rise by about 10 mV for a few milliseconds. T needs 16 mV to reach its threshold. So one input is not enough: T rises, falls back, and stays silent.',
      'That rise leaks away with a time constant of 15 ms in this model. The leak is what makes timing matter in the next step.' ] };
    case 'timing': return { title: 'Integration and threshold', text: [
      'T adds up what arrives. If the second input lands while most of the first rise is still there, the two together cross the threshold and T fires. If it lands too late, the first has leaked away and T stays silent.',
      'At the start B arrives 12 ms after A: 5.5 mV of A’s rise is left, B adds 9.8 mV, the total is 15.3 mV — 0.7 mV short. Bring them within 10 ms of each other and T fires.',
      'This is the simplest biological computation: a cell that answers “did my inputs arrive together?”. Real neurons do this with thousands of inputs.' ] };
    case 'record': return { title: 'What an electrode gets', text: [
      'Inside the cell a spike is about 100 mV. An electrode is outside, in the fluid between cells. There the same spike is tens of microvolts — a thousand times smaller — and it shrinks further with every micrometre of distance (here by a declared 1 ÷ distance rule).',
      'So a recording is not the neuron’s voltage. It is a small, distance-dependent echo of spike times, mixed with noise. Where the contact sits decides what it can hear.' ] };
    case 'chain': return { title: 'The signal chain', text: [
      'Neural activity → recording contact → analogue front end → converter → digital filter → threshold → counts → decoder → output. Each stage has an input, does one thing, and has an output.',
      'In this game the live decoder task computes some stages exactly, stands in for two with a statistical rule, and skips two (the front end and the converter) — each block says which. The full waveform chain is a separate model, on the engineering workbench.' ] };
    case 'array': return { title: 'Why the link was failing', text: [
      'The detector counts a spike only when it crosses a threshold set at a few times the noise. With the array 150 µm from its nearest units, spike peaks at the detector are about 9 µV and the threshold is 18 µV: almost nothing is counted, so the decoder has almost nothing to go on.',
      'Bring the contacts closer and the same spikes arrive bigger. (A real implanted array cannot simply be moved; this model has no cost for it and says so.)' ] };
    case 'calibrate': return { title: 'Why a decoder must be calibrated', text: [
      'A decoder is a set of weights that turn eight spike counts into two numbers: velocity right and velocity up. The weights are fitted on examples where the intention is known.',
      'They fit the signals they were made on. After the array moves, every contact counts differently, and the old weights give the wrong answer. Calibration fits them again; reaches it never saw are used to score it.' ] };
    case 'link': return { title: 'A matched test', text: [
      'To know whether a change helped, test both set-ups on the same trials. The reach test uses the same eight targets and the same random numbers every time, so the only thing that differs is your set-up.',
      '7 of 8 counts as a reliable link here; the baseline was 3 of 8. A result that only appears on different trials, or after choosing the best of several runs, would not show that the change is what helped.' ] };
    case 'pilot': return { title: 'Closing the loop', text: [
      'Until now a script supplied the intention. Now you do: your stick is the intended movement, the model population fires accordingly, the contacts count spikes, the decoder turns counts into velocity, and the arm follows.',
      'The arm never reads your stick directly. If the link were broken, it would not move.' ] };
    case 'fault': case 'recover': return { title: 'When something breaks', text: [
      'Contacts fail, tuning drifts between sessions, noise rises. Each breaks a different stage, and each has a different remedy: a decoder that tolerates missing inputs, a new calibration, a different threshold, bigger spikes.',
      'The test result tells you which: read how many crossings each contact counted, and whether the weights fit the present signals.' ] };
  }
}

// ── the signal chain, stage by stage ────────────────────────────────────────────────────────────────────────────
export type StageId = 'contact' | 'afe' | 'adc' | 'filter' | 'detector' | 'counts' | 'decoder' | 'arm';
export interface Stage {
  id: StageId; name: string;
  /** live = computed in the running task · stand-in = summarised by a statistical rule there · bypassed = not in the running task at all. */
  status: 'live' | 'stand-in' | 'bypassed';
  /** What the player can change at this stage, if anything. */
  param?: 'nearUm' | 'threshK' | 'decoder';
}
export const STAGES: Stage[] = [
  { id: 'contact', name: 'Recording contact', status: 'live', param: 'nearUm' },
  { id: 'afe', name: 'Analogue front end', status: 'bypassed' },
  { id: 'adc', name: 'Analogue-to-digital converter', status: 'bypassed' },
  { id: 'filter', name: 'Band-pass and common reference', status: 'stand-in' },
  { id: 'detector', name: 'Threshold detector', status: 'stand-in', param: 'threshK' },
  { id: 'counts', name: 'Spike counts and rates', status: 'live' },
  { id: 'decoder', name: 'Decoder', status: 'live', param: 'decoder' },
  { id: 'arm', name: 'Virtual arm', status: 'live' },
];
const UNITS = layoutUnits();
/** The three units of one contact as that contact sees them: spike size at the contact, at the detector, and the chance of being counted. */
export function unitsAt(ch: number, rig: PilotRig, calNoiseUv: number): Array<{ unit: number; rank: number; atContactUv: number; atDetectorUv: number; pCounted: number }> {
  const sigma = detectorNoiseUv(calNoiseUv), theta = rig.threshK * sigma;
  return UNITS.filter((u) => u.ch === ch).map((u) => {
    const a = unitAmpUv(u, rig.nearUm);
    return { unit: u.id, rank: u.rank, atContactUv: a, atDetectorUv: PEAK_KEPT * a, pCounted: detectProb(a, theta, sigma) };
  });
}
export interface StageReadout { enters: string; does: string; leaves: string; note: string }
/** A rate of noise crossings in words. */
export const noiseRate = (hz: number): string => (hz < 0.05 ? 'less than once in 20 s' : hz < 1 ? `about once every ${Math.round(1 / hz)} s` : `${hz < 10 ? hz.toFixed(1) : hz.toFixed(0)} times a second`);
const uv = (v: number) => `${v >= 100 ? v.toFixed(0) : v.toFixed(1)} µV`;
/**
 * What enters a stage, what it does and what leaves it, for contact `ch` (0-based) under the present rig and condition.
 * Every number is computed here from the declared models; `calNoiseUv` is the electrode noise at the last calibration.
 */
export function readStage(id: StageId, ch: number, rig: PilotRig, cond: PilotCondition, calNoiseUv: number, decoderName = 'the decoder'): StageReadout {
  const us = unitsAt(ch, rig, calNoiseUv), near = us[0], D = DEFAULT_MOTOR;
  const sigmaNow = detectorNoiseUv(cond.noiseUv), theta = rig.threshK * detectorNoiseUv(calNoiseUv);
  switch (id) {
    case 'contact': return {
      enters: `Spikes of the 3 units around contact ${ch + 1}, ${rig.nearUm} µm to the nearest.`,
      does: 'A spike’s size falls with distance (the declared 1 / distance rule). Electrode noise is added.',
      leaves: `${us.map((u) => uv(u.atContactUv)).join(' · ')} spikes in ${uv(cond.noiseUv)} rms of noise.`,
      note: `Distance can be set from ${RIG_LIMITS.nearUm[0]} to ${RIG_LIMITS.nearUm[1]} µm. A real array cannot simply be moved, and this model has no cost for moving it: no tissue response is modelled.`,
    };
    case 'afe': return {
      enters: `${uv(near.atContactUv)} spikes on ${uv(cond.noiseUv)} noise.`,
      does: `High-pass ${D.hpHz} Hz, low-pass ${(D.lpHz / 1000).toFixed(1)} kHz, gain × ${D.gain}.`,
      leaves: `${((near.atContactUv * D.gain) / 1000).toFixed(1)} mV spikes on ${((cond.noiseUv * D.gain) / 1000).toFixed(1)} mV noise (limit ± 1 V).`,
      note: 'BYPASSED in the running task: no waveform is synthesised there. These are the reference values of the full chain in the studio’s Experiment scene; the running task keeps only what the filters do to a spike’s peak.',
    };
    case 'adc': {
      const lsbUv = (lsbOf(D.bits, VREF_V) / D.gain) * 1e6;
      return {
        enters: `${((near.atContactUv * D.gain) / 1000).toFixed(1)} mV spikes, sampled ${D.fsHz / 1000} 000 times a second.`,
        does: `${D.bits} bits over ± ${VREF_V} V: one step is ${(lsbOf(D.bits, VREF_V) * 1000).toFixed(2)} mV.`,
        leaves: `Numbers in steps worth ${lsbUv.toFixed(2)} µV at the electrode — ${(near.atContactUv / lsbUv).toFixed(0)} steps for the nearest unit’s spike.`,
        note: 'BYPASSED in the running task (reference values of the full chain). Quantisation is not part of what the live decoder sees.',
      };
    }
    case 'filter': return {
      enters: `${uv(near.atContactUv)} spikes, ${uv(cond.noiseUv)} noise (0.3–7.5 kHz).`,
      does: `Band-pass ${DSP_BAND_HZ[0]}–${DSP_BAND_HZ[1]} Hz, then the average of all ${N_CH} contacts is subtracted.`,
      leaves: `${uv(near.atDetectorUv)} spike peaks (× ${PEAK_KEPT.toFixed(2)}), ${uv(sigmaNow)} noise.`,
      note: 'STAND-IN in the running task: two numbers computed once from these same filters — how much of a spike’s peak survives, and how much of the noise.',
    };
    case 'detector': return {
      enters: `Peaks of ${us.map((u) => uv(u.atDetectorUv)).join(' · ')} in ${uv(sigmaNow)} noise.`,
      does: `Counts a crossing of ${uv(theta)} (${rig.threshK} × the noise at calibration).`,
      leaves: `Chance a spike is counted: ${us.map((u) => `${Math.round(u.pCounted * 100)} %`).join(' · ')}. Noise alone crosses ${noiseRate(falseRateHz(theta, sigmaNow))}.`,
      note: `STAND-IN in the running task: each spike is counted with the probability shown; noise crossings follow Rice’s rate. The threshold factor can be set from ${RIG_LIMITS.threshK[0]} to ${RIG_LIMITS.threshK[1]}.`,
    };
    case 'counts': return {
      enters: 'Counted crossings, as they happen.',
      does: `Counts per ${BIN_MS} ms bin; a running rate with a ${PILOT_TAU_MS} ms time constant.`,
      leaves: `${N_CH} counts and ${N_CH} rates, twenty times a second. This is everything the decoder gets.`,
      note: 'Which unit a spike came from is not known here: a contact counts crossings, whoever made them.',
    };
    case 'decoder': return {
      enters: `${N_CH} counts and ${N_CH} rates per ${BIN_MS} ms.`,
      does: `${decoderName}: weights fitted on scripted reaches turn them into a velocity.`,
      leaves: 'Two numbers: velocity to the right and upwards.',
      note: 'Fitted on 20 reaches, scored on 10 others it never saw. A fit belongs to the signals it was made on: change the rig and it is out of date.',
    };
    case 'arm': return {
      enters: 'The decoded velocity, twenty times a second.',
      does: `Adds it up into a position (full speed crosses the table in about ${(2 / VMAX).toFixed(1)} s).`,
      leaves: 'The arm’s endpoint in two dimensions. Its two joint angles follow from that point by geometry.',
      note: 'The arm is a drawing of two numbers. No finger, grip or force is decoded, and nothing here is a prosthesis.',
    };
  }
}
