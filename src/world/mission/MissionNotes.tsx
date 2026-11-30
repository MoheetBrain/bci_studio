// "Inspect" for Mission 01: what is computed, by which rule, with which numbers — and what is not.
// Shown at the top of the "What is this?" panel. Every value is read from the models' own constants.
import { BIN_MS, DEFAULT_MOTOR, NEAR0_UM, REF_AMP_UV, REF_DIST_UM, TARGET_RADIUS, VMAX } from '../../experiment/model/motor';
import { BASELINE, PASS_HITS, PILOT_HITS } from '../model/mission';
import { PEAK_KEPT, PILOT_HELD_REACHES, PILOT_TRAIN_REACHES, REACH_TEST, RIG_LIMITS, detectorNoiseUv } from '../model/pilot';
import { useTask } from '../journey/decoderTask';
import { useMission } from './mission';

export function MissionNotes() {
  const info = useTask((s) => s.info), m = useMission();
  const sigma = detectorNoiseUv(info?.cond.noiseUv ?? 7);
  return (
    <section className="m-notes" data-testid="m-notes" aria-label="Mission 01: what is computed">
      <h3>Mission 01 · First contact — what decides a result</h3>
      <p>A step is done when a model or the scene says so. “The link works” means the <b>reach test</b> gave at least {PASS_HITS} of {REACH_TEST.targets}; then {PILOT_HITS} targets reached with your own intent, through the decoder.</p>
      <table className="j-table">
        <tbody>
          <tr><th>Four models, not one</th><td>the atlas (measured anatomy; no cells) · a membrane model at the neuron (Hodgkin–Huxley, one point — shown beside a reconstructed neuron, not a model of it) · the five-cell circuit (leaky integrate-and-fire) · 24 tuned units at 8 contacts (population model, feature-level surrogate). Nothing computed in one feeds another.</td></tr>
          <tr><th>Guidance is not anatomy</th><td>the numbered beacons, the cyan route and the local map are navigation aids of the game. A route is not an axon or a tract. Tissue outside the place you are in is drawn fainter (context fading); nothing is removed from a model.</td></tr>
          <tr><th>The invisible spike</th><td>at the converter block: one 40 µV spike through an ideal gain and an ideal 12-bit converter over ±1 V. A separate calculation for understanding resolution and saturation — not part of the live decoder task, which bypasses the converter.</td></tr>
          <tr><th>Spike size at a contact</th><td>a = {REF_AMP_UV} µV × {REF_DIST_UM} µm ÷ (d₀ + near − {NEAR0_UM} µm), d₀ = the unit’s own distance in the reference placement. “near” is the rig’s distance, {RIG_LIMITS.nearUm[0]}–{RIG_LIMITS.nearUm[1]} µm; now <b>{info?.rig.nearUm ?? '–'} µm</b> (as found: {BASELINE.rig.nearUm}).</td></tr>
          <tr><th>Is a spike counted?</th><td>with probability Φ((κ·a − θ) ÷ σ): κ = {PEAK_KEPT.toFixed(2)} (what the chain’s filters leave of a spike’s peak), σ = {sigma.toFixed(1)} µV (noise at the detector now), θ = K × σ at the last calibration, K {RIG_LIMITS.threshK[0]}–{RIG_LIMITS.threshK[1]}; now <b>K = {info?.rig.threshK ?? '–'}</b>. Noise alone crosses at Rice’s rate f₀·exp(−θ² ÷ 2σ²).</td></tr>
          <tr><th>Not in the running task</th><td>waveforms, the analogue front end (gain {DEFAULT_MOTOR.gain}, {DEFAULT_MOTOR.hpHz} Hz–{DEFAULT_MOTOR.lpHz / 1000} kHz), the {DEFAULT_MOTOR.bits}-bit converter, the sample-by-sample detector. They are computed in full in the studio’s Experiment scene; here two numbers stand in for them (κ and the noise scaling).</td></tr>
          <tr><th>Calibration</th><td>thresholds re-estimated; three decoders (linear, Kalman filter, a network with 8 hidden units) fitted on {PILOT_TRAIN_REACHES} scripted reaches and scored on {PILOT_HELD_REACHES} others generated from a different seed. Fitting data are never scoring data.</td></tr>
          <tr><th>Reach test</th><td>{REACH_TEST.targets} targets from seed {REACH_TEST.seed}, {REACH_TEST.timeoutS} s each, radius {TARGET_RADIUS}, held for 0.3 s. A scripted operator pushes towards the target in one of 8 directions, at 45 % speed within {REACH_TEST.slowWithin}. The same targets and the same random numbers every time; its own decoder state and noise stream, so the live task is not touched.</td></tr>
          <tr><th>The arm</th><td>endpoint ← endpoint + decoded velocity × {VMAX} × {BIN_MS} ms, every {BIN_MS} ms — from the decoder’s output and nothing else. Its two joint angles follow from that point by geometry. No finger, grip or force is decoded.</td></tr>
          <tr><th>Baseline</th><td>{m.baseline ? <>{m.baseline.hits} of {m.baseline.targets}, test fingerprint {m.baseline.digest}</> : 'being measured'} — the interface as found ({BASELINE.rig.nearUm} µm, K {BASELINE.rig.threshK}, linear), measured again at the start of every visit.</td></tr>
          <tr><th>After a reload</th><td>the decoders are fitted again for the saved rig (calibration numbers restart), so a result can differ slightly from the one before the reload. Stored results are the ones that were measured.</td></tr>
          <tr><th>Not modelled</th><td>any cost of moving an array (tissue response, damage), spike overlap, detector dead time, reference leakage, clipping; why tuning drifts. The “drift” fault is a declared stand-in.</td></tr>
        </tbody>
      </table>
      <p className="j-fine">A simulation for learning. The volunteer of the story is fictional; no signal here comes from a person, and no result here says anything about a device, a treatment or a patient.</p>
    </section>
  );
}
