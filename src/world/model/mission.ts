// MISSION 01 — RESTORE MOVEMENT. The rules of the mission, as a pure module (tests/world-mission.test.ts).
//
// What the mission is: a simulated interface between a SYNTHETIC movement intention and a virtual two-joint arm is found
// in a state in which it does not work. The player finds out why by flying to the things it is made of, changes what the
// declared models allow to be changed, and tests the result on exactly the trials the first test used.
//
// What decides anything here is a number a model computed:
//   · a step of the mission is done when a FACT read from a model or from the scene says so (never because a button
//     was pressed in a certain order);
//   · "the link works" means the reach test (model/pilot.ts) gave at least REACH_TEST.passHits of REACH_TEST.targets.
//     The test runs the set-up exactly as it is — rig, thresholds, condition, decoder weights — so a pass is a pass
//     however it was reached (a decoder that tolerates a fault without being refitted has earned it);
//   · the baseline is the same test on the set-up as found: the same targets, the same random numbers.
//
// Three models take part and they are NOT one physiological model:
//   the five-cell circuit (leaky integrate-and-fire)      acts II and III — timing, and what a contact picks up;
//   the population of 24 tuned units at 8 contacts         acts III to VI — the recording rig, the decoder, the arm;
//   the atlas (measured anatomy)                           where the mission is entered. No cell of it is modelled.
// Nothing computed in the circuit feeds the population. The mission says so where the player crosses from one to the other.
//
// Nothing here is a clinical claim: the "movement" is a cursor's two velocity components drawn as an arm's endpoint.
import { BIN_MS, DEFAULT_MOTOR, DSP_BAND_HZ, N_CH, VMAX, VREF_V, layoutUnits, unitAmpUv } from '../../experiment/model/motor.ts';
import { lsbOf } from '../../experiment/model/dsp.ts';
import { PEAK_KEPT, PILOT_BASE, PILOT_TAU_MS, REACH_TEST, RIG_LIMITS, detectProb, detectorNoiseUv, falseRateHz, type PilotCondition, type PilotFault, type PilotRig, type ReachTest } from './pilot.ts';

export const MISSION = { n: 1, id: 'restore-movement', title: 'Restore movement', goal: 'Establish a reliable neural control link.' } as const;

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
/** Everything a step is judged by. Each field is read from a model, a store or the scene by mission/facts.ts. */
export interface Facts {
  /** The baseline reach test has been run and its replay has been shown to the end. */
  sawBaseline: boolean;
  /** The tissue has been entered. */
  inTissue: boolean;
  /** A branch of a neuron (not its cell body) has been aimed at. */
  pointedAtBranch: boolean;
  /** In the present run of the five-cell circuit, with its causes changed from the baseline, T fired. */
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
export const NO_FACTS: Facts = { sawBaseline: false, inTissue: false, pointedAtBranch: false, tFiredAfterChange: false, contactsCompared: false, atArray: false, rigChanged: false, stagesSeen: 0, recalibrated: false, current: true, test: null, pilotHits: 0, faulted: false };

export type StepId = 'see' | 'enter' | 'identify' | 'timing' | 'record' | 'array' | 'chain' | 'calibrate' | 'link' | 'pilot' | 'fault' | 'recover';
export interface Step {
  id: StepId; act: 1 | 2 | 3 | 4 | 5 | 6;
  /** Where it is done. */
  where: 'bay' | 'tissue' | 'either';
  /** The objective, as one short imperative. */
  goal: string;
  /** One more sentence, shown under it. */
  more: string;
  done: (f: Facts) => boolean;
  /** Part of the fault drill that follows the mission, not of the mission itself. */
  drill?: boolean;
}
export const ACTS: Record<number, string> = { 1: 'See the problem', 2: 'How neurons compute', 3: 'Build the recording', 4: 'Into the electronics', 5: 'Decode movement', 6: 'Restore control' };
export const STEPS: Step[] = [
  { id: 'see', act: 1, where: 'bay', goal: 'Watch the arm try to reach.', more: 'The interface as it was found: the bright ring is where the intention points, the arm is where the decoder puts it.', done: (f) => f.sawBaseline },
  { id: 'enter', act: 1, where: 'bay', goal: 'Fly to the brain and go in.', more: 'The glowing strip is the left precentral gyrus — where this simulated interface records from.', done: (f) => f.inTissue },
  { id: 'identify', act: 2, where: 'tissue', goal: 'Aim at a branch of the large neuron.', more: 'Whose branch is it? Put the centre mark on one and the whole cell answers.', done: (f) => f.pointedAtBranch },
  { id: 'timing', act: 2, where: 'tissue', goal: 'Make cell T fire.', more: 'Two inputs reach T too far apart, and it stays silent. Select input B and move its spike in time.', done: (f) => f.tFiredAfterChange },
  { id: 'record', act: 3, where: 'tissue', goal: 'Record T from outside, twice.', more: 'Put contact P1 close to T and P2 further away. Same spike, two sizes: distance decides what a contact picks up.', done: (f) => f.contactsCompared },
  { id: 'array', act: 3, where: 'tissue', goal: 'Fly to the electrode array and move it.', more: 'A different model starts here: 24 tuned units, 8 contacts. They sit 150 µm from their nearest units and hear almost nothing.', done: (f) => f.atArray && f.rigChanged },
  { id: 'chain', act: 4, where: 'tissue', goal: 'Follow a spike through the electronics.', more: 'Select three stages of the chain above the array: each shows what goes in and what comes out.', done: (f) => f.stagesSeen >= 3 },
  { id: 'calibrate', act: 5, where: 'either', goal: 'Calibrate the decoders.', more: 'They were fitted to the old signals. Fit them again on 20 scripted reaches; 10 others are kept back to score them.', done: (f) => f.recalibrated && f.current },
  { id: 'link', act: 5, where: 'either', goal: `Pass the reach test: ${PASS_HITS} of ${REACH_TEST.targets}.`, more: 'The same targets and the same noise as the baseline. Only your set-up is different.', done: (f) => passes(f.test) && faultOf(f.test!) === 'none' },
  { id: 'pilot', act: 6, where: 'either', goal: `Reach ${PILOT_HITS} targets yourself.`, more: 'Take the arm: your stick is the intended movement, the decoder moves the arm. Nothing else does.', done: (f) => f.pilotHits >= PILOT_HITS },
  { id: 'fault', act: 6, where: 'either', drill: true, goal: 'Something has failed. Test the link.', more: 'A declared fault is in force. Run the reach test and see what is left of the link.', done: (f) => f.faulted && !!f.test && faultOf(f.test) !== 'none' },
  { id: 'recover', act: 6, where: 'either', drill: true, goal: `Hold ${PASS_HITS} of ${REACH_TEST.targets} with the fault in force.`, more: 'Another decoder, a new calibration, a different threshold, a different place for the array — find what brings control back.', done: (f) => passes(f.test) && faultOf(f.test!) !== 'none' },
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

/** A hint for the step being worked on, chosen by the state of the models. One sentence; shown on request or after a pause. */
export function hintFor(step: StepId, f: Facts, rig: PilotRig): string {
  switch (step) {
    case 'see': return 'The arm is on the left of the bay. Aim the centre mark at it and select it to run the baseline again.';
    case 'enter': return 'The brain stands under glass in the middle of the bay. Fly up to it and select it.';
    case 'identify': return 'The large pale neuron ahead is a real reconstruction. Aim at one of its long branches, not its round body.';
    case 'timing': return 'Select the input cell marked B, then move its spike earlier until the two inputs overlap at T.';
    case 'record': return 'Take P1 in hand and put the centre mark on T’s cell body; then put P2 a few cells away.';
    case 'array': return f.atArray ? 'Select a shank of the array and move it: every spike grows as the contacts come nearer.' : 'The array is past the circuit, along the vessel. Its gold tips are easy to spot.';
    case 'chain': return 'The row of blocks above the array is the electronics. Aim at one and select it.';
    case 'calibrate': return 'Select the decoder block at the end of the chain (or the console in the bay) and calibrate.';
    case 'link': return !f.current ? 'The set-up changed after the last calibration. Calibrate first.' : rig.nearUm > 110 && rig.threshK > 3.5 ? 'Spikes that arrive smaller than the threshold are never counted. Compare their size with the threshold at the detector.' : 'Run the reach test from the decoder block or from the console in the bay.';
    case 'pilot': return 'Select the arm in the bay — or the decoder block in the tissue — and take the controls.';
    case 'fault': return 'Run the reach test from the board in the bay, or from the arm block at the end of the chain.';
    case 'recover': return 'Look at what the test says the contacts counted. Then try, in this order: another decoder, a calibration, a lower threshold, the array closer.';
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
