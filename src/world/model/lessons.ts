// Two small experiments the mission offers at a place, each a direct call of a model the studio already has.
// Pure module (tests/world-lessons.test.ts). Nothing here is new science: the functions below choose inputs, call
// the existing model, and report what it returned.
//
//   the neuron's pulse      the Hodgkin–Huxley point model (src/neuro/model/hh.ts — Hodgkin & Huxley 1952, squid giant
//                           axon parameters) given one brief pulse of current. It shows a threshold and a pulse whose
//                           size hardly depends on how hard it was pushed. It is ONE POINT: it has no branches, so it
//                           says nothing about how a spike travels through the reconstructed neuron it is shown beside,
//                           and it was not fitted to that cell (or to any human neuron);
//   the invisible spike     an ideal amplifier and the studio's ideal mid-tread quantiser (experiment/model/dsp.ts) applied
//                           to the studio's spike shape (experiment/model/template.ts). It shows why a microvolt signal
//                           needs gain before a converter can represent it, and that too much gain runs into the rails.
//                           It is NOT part of the live decoder task (which bypasses the converter) and is not a model of
//                           any particular chip's front end: no filter, no amplifier noise, no settling.
import { lsbOf, quantise } from '../../experiment/model/dsp.ts';
import { spikeTemplate } from '../../experiment/model/template.ts';
import { HH, simulateHH } from '../../neuro/model/hh.ts';

// ── the neuron's pulse ──────────────────────────────────────────────────────────────────────────────────────────
/** The pulse: 1 ms of current starting 2 ms into a 20 ms run. Amplitude is what the player sets, µA/cm². */
export const PULSE = { onMs: 2, widthMs: 1, durationMs: 20, min: 2, max: 16, step: 1, start: 4 } as const;
export interface PulseRun {
  ampUaCm2: number;
  /** Membrane potential, mV, at `perMs` samples per millisecond (downsampled for drawing). */
  v: Float32Array; perMs: number;
  restMv: number; peakMv: number;
  /** An action potential happened (the model's own criterion: an upward crossing of 0 mV). */
  fired: boolean;
  /** Time from the start of the pulse to the 0 mV crossing, ms (null when it did not fire). */
  latencyMs: number | null;
}
const pulseCache = new Map<number, PulseRun>();
export const clampPulse = (a: number): number => Math.max(PULSE.min, Math.min(PULSE.max, Math.round((Number.isFinite(a) ? a : PULSE.start) / PULSE.step) * PULSE.step));
/** Run the membrane model for one pulse of the given amplitude. Deterministic; cached per amplitude. */
export function pulseRun(amp: number): PulseRun {
  const a = clampPulse(amp), hit = pulseCache.get(a);
  if (hit) return hit;
  const r = simulateHH({ currentUaCm2: a, onMs: PULSE.onMs, offMs: PULSE.onMs + PULSE.widthMs, durationMs: PULSE.durationMs });
  const every = 5, n = Math.floor((r.v.length - 1) / every) + 1, v = new Float32Array(n);
  let peak = -Infinity;
  for (let i = 0; i < r.v.length; i++) peak = Math.max(peak, r.v[i]);
  for (let i = 0; i < n; i++) v[i] = r.v[i * every];
  const out: PulseRun = { ampUaCm2: a, v, perMs: r.perMs / every, restMv: HH.rest, peakMv: peak, fired: r.spikesMs.length > 0, latencyMs: r.spikesMs.length ? r.spikesMs[0] - PULSE.onMs : null };
  pulseCache.set(a, out);
  return out;
}
/** The smallest amplitude on the player's own steps at which the model fires (found by running it). */
export function pulseThreshold(): number {
  for (let a = PULSE.min; a <= PULSE.max; a += PULSE.step) if (pulseRun(a).fired) return a;
  return NaN;
}

// ── the invisible spike ─────────────────────────────────────────────────────────────────────────────────────────
/** The gains the player steps through (an ideal amplifier: gain only). */
export const ADC_GAINS = [1, 10, 100, 500, 2000, 10000, 50000] as const;
export const ADC = { bits: 12, vrefV: 1, fsHz: 30000, ampUv: 40, startGain: 1 } as const;
export interface Digitised {
  gain: number; bits: number; vrefV: number; ampUv: number;
  /** One converter step, referred back to the electrode, µV. */
  lsbUv: number;
  /** How many steps the spike's peak spans (its size ÷ one step). */
  steps: number;
  /** The spike as it is at the electrode, µV, and what the converter's codes say it was (codes × step ÷ gain), µV. */
  analogueUv: Float32Array; digitalUv: Float32Array;
  /** Distinct codes the converter produced over the spike. 1 = a flat line: the spike is not in the numbers at all. */
  levels: number;
  /** Samples that hit a rail of the converter. */
  clipped: number;
  verdict: 'invisible' | 'coarse' | 'resolved' | 'saturated';
}
/** A spike of `ampUv` (peak, at the electrode) through an ideal gain and the ideal converter. */
export function digitise(gain: number, ampUv: number = ADC.ampUv, bits: number = ADC.bits, vrefV: number = ADC.vrefV): Digitised {
  const t = spikeTemplate(ADC.fsHz), n = t.ec.length, half = 2 ** (bits - 1), lsbV = lsbOf(bits, vrefV);
  const analogueUv = new Float32Array(n), digitalUv = new Float32Array(n), seen = new Set<number>();
  let clipped = 0;
  for (let i = 0; i < n; i++) {
    const uv = t.ec[i] * ampUv, code = quantise(uv * 1e-6 * gain, bits, vrefV);
    analogueUv[i] = uv; digitalUv[i] = ((code * lsbV) / gain) * 1e6;
    seen.add(code);
    if (code <= -half || code >= half - 1) clipped++;
  }
  const lsbUv = (lsbV / gain) * 1e6, steps = ampUv / lsbUv;
  const verdict = clipped > 0 ? 'saturated' : seen.size <= 1 ? 'invisible' : steps < 16 ? 'coarse' : 'resolved';
  return { gain, bits, vrefV, ampUv, lsbUv, steps, analogueUv, digitalUv, levels: seen.size, clipped, verdict };
}
/** What a result means, in one sentence chosen from its own numbers. */
export function explainDigitised(d: Digitised): string {
  const step = d.lsbUv >= 10 ? d.lsbUv.toFixed(0) : d.lsbUv >= 1 ? d.lsbUv.toFixed(1) : d.lsbUv.toFixed(2);
  switch (d.verdict) {
    case 'invisible': return `One step of the converter is worth ${step} µV at the electrode. The whole ${d.ampUv} µV spike fits inside a single step, so every number is the same: the spike is not in the data at all. Amplify first.`;
    case 'coarse': return `One step is ${step} µV: the spike spans only ${d.steps < 10 ? d.steps.toFixed(1) : d.steps.toFixed(0)} steps. It is there, but as a staircase — its shape is mostly lost.`;
    case 'resolved': return `One step is ${step} µV: the spike spans ${d.steps.toFixed(0)} steps and keeps its shape. Gain made a microvolt signal fit the converter’s range.`;
    case 'saturated': return `Too much gain: the amplified spike is larger than the converter’s ±${d.vrefV} V range, so ${d.clipped} samples are stuck at the rail. The peak is cut off.`;
  }
}
