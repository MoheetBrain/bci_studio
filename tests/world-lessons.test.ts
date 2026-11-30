// The two small experiments the mission offers (src/world/model/lessons.ts): a pulse given to the Hodgkin–Huxley point
// model, and one spike through an ideal gain and the ideal quantiser. Checked here on the models themselves — what the
// game says about them (a threshold, a pulse that hardly grows, an invisible spike, saturation) must be what they compute.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lsbOf } from '../src/experiment/model/dsp.ts';
import { HH } from '../src/neuro/model/hh.ts';
import { ADC, ADC_GAINS, PULSE, clampPulse, digitise, explainDigitised, pulseRun, pulseThreshold } from '../src/world/model/lessons.ts';

test('the pulse: below a threshold the membrane sinks back; above it, an action potential whose size hardly depends on the push', () => {
  const weak = pulseRun(PULSE.start);
  assert.equal(weak.fired, false, 'the pulse a player starts with does not fire the model');
  assert.ok(weak.peakMv < -55 && weak.peakMv > HH.rest, `sub-threshold peak ${weak.peakMv.toFixed(1)} mV`);
  assert.equal(weak.latencyMs, null);
  const thr = pulseThreshold();
  assert.equal(thr, 7, 'the smallest pulse on the player’s steps that fires the model');
  assert.equal(pulseRun(thr - PULSE.step).fired, false); assert.equal(pulseRun(thr).fired, true);
  const just = pulseRun(thr), hard = pulseRun(PULSE.max);
  assert.ok(just.peakMv > 30 && hard.peakMv > 30, `spike peaks ${just.peakMv.toFixed(1)} and ${hard.peakMv.toFixed(1)} mV`);
  // more than twice the current: the spike grows by a few millivolts out of about a hundred — and comes sooner
  assert.ok(PULSE.max / thr > 2 && Math.abs(hard.peakMv - just.peakMv) < 8, 'nearly all-or-nothing');
  assert.ok(hard.latencyMs! < just.latencyMs! - 1, `latency ${just.latencyMs!.toFixed(1)} → ${hard.latencyMs!.toFixed(1)} ms`);
  assert.ok(just.peakMv - HH.rest > 95 && just.peakMv - HH.rest < 110, 'about 100 mV from rest to peak (what the game states)');
  // every step between the threshold and the maximum fires; none below it does
  for (let a = PULSE.min; a <= PULSE.max; a += PULSE.step) assert.equal(pulseRun(a).fired, a >= thr, `${a} µA/cm²`);
  // the trace starts at rest, is deterministic, and the same amplitude gives the same object (cached)
  assert.ok(Math.abs(just.v[0] - HH.rest) < 0.01); assert.equal(pulseRun(thr), just);
  assert.equal(just.v.length, Math.floor(PULSE.durationMs * just.perMs) + 1);
  assert.equal(clampPulse(99), PULSE.max); assert.equal(clampPulse(-3), PULSE.min); assert.equal(clampPulse(NaN), PULSE.start); assert.equal(clampPulse(6.4), 6);
});

test('the invisible spike: without gain a 40 µV spike falls inside one step of a 12-bit converter and is not in the numbers at all', () => {
  const d = digitise(1);
  assert.equal(d.verdict, 'invisible'); assert.equal(d.levels, 1, 'every sample has the same code');
  assert.ok(Math.abs(d.lsbUv - (lsbOf(ADC.bits, ADC.vrefV) * 1e6)) < 1e-6 && d.lsbUv > 10 * ADC.ampUv, `one step is ${d.lsbUv.toFixed(0)} µV`);
  assert.ok(d.digitalUv.every((v) => v === 0), 'what the numbers say: nothing');
  assert.ok(Math.min(...d.analogueUv) < -0.99 * ADC.ampUv, 'while the spike at the electrode is all there');
  assert.equal(d.clipped, 0);
});

test('gain brings the spike into the converter’s range; too much gain runs it into the rail', () => {
  const by = Object.fromEntries(ADC_GAINS.map((g) => [g, digitise(g)]));
  assert.deepEqual(ADC_GAINS.map((g) => by[g].verdict), ['invisible', 'coarse', 'coarse', 'resolved', 'resolved', 'resolved', 'saturated']);
  // the step referred to the electrode shrinks in proportion to the gain; the steps a spike spans grow with it
  for (const g of ADC_GAINS) { assert.ok(Math.abs(by[g].lsbUv * g - by[1].lsbUv) < 1e-6); assert.ok(Math.abs(by[g].steps - ADC.ampUv / by[g].lsbUv) < 1e-9); }
  assert.ok(Math.abs(by[500].lsbUv - 0.9766) < 1e-3 && Math.abs(by[500].steps - 41) < 0.1, 'at × 500: one step is about 1 µV, the spike spans 41 steps');
  // while nothing clips, the numbers are within half a step of the spike
  for (const g of ADC_GAINS) if (by[g].clipped === 0) for (let i = 0; i < by[g].analogueUv.length; i++) assert.ok(Math.abs(by[g].digitalUv[i] - by[g].analogueUv[i]) <= by[g].lsbUv / 2 + 1e-4, `gain ${g}, sample ${i}`);
  // at the rail the peak is cut off: the numbers say less than the spike was
  const sat = by[50000];
  assert.ok(sat.clipped > 0 && Math.min(...sat.digitalUv) > Math.min(...sat.analogueUv) + 10, 'the peak is lost');
  assert.ok(Math.abs(Math.min(...sat.digitalUv) + (ADC.vrefV / 50000) * 1e6) < 0.01, 'stuck at the converter’s negative rail');
  // three presses from where the player starts reach a resolved spike; three more reach saturation
  assert.equal(ADC_GAINS.indexOf(ADC.startGain as 1), 0); assert.equal(by[ADC_GAINS[3]].verdict, 'resolved'); assert.equal(by[ADC_GAINS[6]].verdict, 'saturated');
  for (const g of ADC_GAINS) assert.ok(explainDigitised(by[g]).length > 60);
  assert.match(explainDigitised(by[1]), /not in the data at all/); assert.match(explainDigitised(sat), /stuck at the rail/);
  // a bigger spike saturates sooner (the same rule, another input)
  assert.equal(digitise(10000, 120).verdict, 'saturated'); assert.equal(digitise(10000, 40).verdict, 'resolved');
});
