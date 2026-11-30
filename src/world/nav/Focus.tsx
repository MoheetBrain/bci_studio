// Selective illumination: what belongs to the place the craft is in stays as it is; the rest of the tissue steps back
// (greyer, darker, deeper in the haze). This is context fading for legibility — a display choice. Nothing is removed
// from a model, nothing becomes unselectable, and "What is this?" says so.
//
// Which cells belong where (numbers are the scene's: circuit cells 0–4 = A, B, I, T, D · units 5–28 · the reconstructed
// neuron 29):
//   overview     everything shown, the scenery a little back;
//   the neuron   the reconstructed neuron;
//   the circuit  the five cells — and of those, only the ones the present step of the investigation is about;
//   population, recording, uplink   the 24 units (and the array, which is not a cell).
import { useFrame } from '@react-three/fiber';
import { rt } from '../runtime';
import { useMission } from '../mission/mission';
import { useNav } from './nav';

const N_CIRCUIT = 5, FIRST_UNIT = 5, EXEMPLAR = 29;
const want = new Float32Array(32);
export function Focus() {
  useFrame((_, dt) => {
    const d = useNav.getState().district ?? 'arrival', done = useMission.getState().done;
    let scenery = 0.3, circuit = 0, units = 0, neuron = 0;
    if (d === 'neuron') { scenery = 0.72; circuit = 0.6; units = 0.85; }
    else if (d === 'circuit') { scenery = 0.66; neuron = 0.62; units = 0.85; }
    else if (d !== 'arrival') { scenery = d === 'recording' ? 0.7 : 0.58; circuit = 0.8; neuron = 0.8; }
    for (let i = 0; i < N_CIRCUIT; i++) want[i] = circuit;
    for (let i = FIRST_UNIT; i < EXEMPLAR; i++) want[i] = units;
    want[EXEMPLAR] = neuron;
    if (d === 'circuit') {
      // the circuit is introduced a cell at a time: first one input and the target, then the second input, then the rest
      if (!done.one) { want[1] = 0.7; want[2] = 0.8; want[4] = 0.8; }
      else if (!done.timing) { want[2] = 0.7; want[4] = 0.55; }
    }
    const k = 1 - Math.exp(-dt * 3.2);
    for (let i = 0; i < 32; i++) rt.quiet[i] += (want[i] - rt.quiet[i]) * k;
    rt.quietAll += (scenery - rt.quietAll) * k;
  });
  return null;
}
