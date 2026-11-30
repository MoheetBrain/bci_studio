// The atmospheric score of the Neuroverse — the pure part: no browser, no AudioContext (tests/world-audio.test.ts).
//
// This is MUSIC, not data. Nothing here (or in engine.ts) reads a model, a spike, a field or a decoder: no sound of this
// module represents neural activity. A scientific sonification, if the world ever has one, is a different module and
// must stay audibly distinct from this one.
//
// One slow piece in D Dorian, written as a function of time. `notesFor(scene, fromBeat, toBeat, seed)` returns the
// notes whose onsets fall in a window, and every note is computed from ABSOLUTE positions (the bar number, the bell
// slot, the pulse step) hashed with the seed — there is no running state and no Math.random. So the same inputs give
// the same notes, two adjacent windows give exactly the notes of the joined window, and the engine may ask for any
// window at any moment (after a stall, or when it joins a scene half-way through a chord).
//
// The harmony is a cycle of six chords (96 beats); what is played over it is keyed on the absolute bar and slot, not on
// the place in the cycle, so the voicings and the bell line do not come round again with the chords: it never restarts.
//
// The four scenes are four orchestrations of the SAME piece at the same moment — same chord, same bell line, same pulse
// grid — thinned or thickened by thresholds. The bells of 'bay' are a subset of the bells of 'brain'; the pulses of
// 'cortex' are a subset of those of 'pilot'. That is what lets the engine cross-fade two scenes without a seam.

export type Scene = 'bay' | 'brain' | 'cortex' | 'pilot';
export type Voice = 'pad' | 'bell' | 'pulse' | 'sub';
export const SCENE_IDS: readonly Scene[] = ['bay', 'brain', 'cortex', 'pilot'];
export const VOICES: readonly Voice[] = ['sub', 'pad', 'pulse', 'bell'];

/** One scheduled note. `t` and `dur` are in beats; `dur` is the whole sounding length, fades included. */
export interface NoteEvent {
  t: number;
  dur: number;
  midi: number;
  voice: Voice;
  /** Relative level within its voice, in (0, 1]. */
  gain: number;
}

/** One beat, in seconds. The piece has no audible metre; a beat is only its unit of time. */
export const BEAT_SEC = 1;

/** D4. The mode is D Dorian: D E F G A B C. */
export const TONIC_MIDI = 62;
/** The scale, in semitones above the tonic. A "step" below is an index into this. */
export const SCALE_DEGREES: readonly number[] = [0, 2, 3, 5, 7, 9, 10];
/** The pitch classes of the scale (0 = C). */
export const SCALE_PCS: readonly number[] = SCALE_DEGREES.map((d) => (TONIC_MIDI + d) % 12);
/** The bells use a pentatonic subset of the scale — D F G A C — so that no bell can form a semitone with another. */
export const BELL_STEPS: readonly number[] = [0, 2, 3, 4, 6];

export const inScale = (midi: number): boolean => Number.isInteger(midi) && SCALE_PCS.includes(((midi % 12) + 12) % 12);

/** A chord, in scale steps: its root, then its tones in the order root, fifth-like, third-like, colour. */
export interface Chord { name: string; root: number; tones: readonly number[]; beats: number }
export const CHORDS: readonly Chord[] = [
  { name: 'Dm(add9)', root: 0, tones: [0, 4, 2, 1], beats: 16 }, // D A F E
  { name: 'Fmaj7', root: 2, tones: [2, 6, 4, 1], beats: 16 }, //    F C A E
  { name: 'C(add9)', root: 6, tones: [6, 3, 1, 0], beats: 12 }, //  C G E D
  { name: 'G(add9)', root: 3, tones: [3, 0, 5, 4], beats: 20 }, //  G D B A — the major IV, the bright moment of the mode
  { name: 'Am7', root: 4, tones: [4, 1, 6, 3], beats: 16 }, //      A E C G
  { name: 'A7sus4', root: 4, tones: [4, 1, 0, 3], beats: 16 }, //   A E D G — left open, so that the D minor after it is an arrival
];
export const CYCLE_BEATS = CHORDS.reduce((s, c) => s + c.beats, 0);
const BAR_START: number[] = [];
{ let s = 0; for (const c of CHORDS) { BAR_START.push(s); s += c.beats; } }

/** How a scene orchestrates the piece. Probabilities are per slot; levels are relative within the voice. */
export interface SceneSpec {
  /** Pad notes per chord, and the voicing: lowest note at or above `padLo`, each next one at least `padGap` higher, none above `padHi`. */
  padVoices: number; padLo: number; padGap: number; padHi: number;
  pad: number;
  /** Level of the low root under each chord (0 = none). */
  sub: number;
  /** Chance of a bell in a four-beat slot, and of a softer answering bell after it. */
  bell: number; bellEcho: number;
  /** Chance that a step of the pulse grid (one every 1.5 beats) sounds. */
  pulse: number;
}
export const SCENES: Record<Scene, SceneSpec> = {
  // the research bay: warm and close, three low voices on a firm root, a bell now and then, no pulse
  bay: { padVoices: 3, padLo: 50, padGap: 3, padHi: 69, pad: 1, sub: 1, bell: 0.2, bellEcho: 0, pulse: 0 },
  // the whole brain: four voices spread wide, little weight underneath, the most bells and their answers
  brain: { padVoices: 4, padLo: 50, padGap: 5, padHi: 76, pad: 0.85, sub: 0.45, bell: 0.6, bellEcho: 0.4, pulse: 0 },
  // inside the tissue: a soft pulse appears, with rests, on a grid that does not line up with the chords
  cortex: { padVoices: 3, padLo: 50, padGap: 4, padHi: 72, pad: 0.9, sub: 0.7, bell: 0.38, bellEcho: 0.15, pulse: 0.6 },
  // the decoder task: an open fifth, the pulse a little steadier, few bells — nothing that asks for attention
  pilot: { padVoices: 2, padLo: 50, padGap: 4, padHi: 69, pad: 0.8, sub: 0.8, bell: 0.15, bellEcho: 0, pulse: 0.9 },
};

/** The most notes of one voice that ever sound at once in one scene (checked over long stretches by the tests). */
export const MAX_POLY: Record<Voice, number> = { pad: 8, bell: 4, pulse: 2, sub: 2 };
/** The longest note, in beats — how far back the engine must look to find what is still sounding. */
export const LONGEST_BEATS = 24;

const PAD_TAIL = 4; //      a pad is released over the first beats of the next chord: the two chords cross-fade
const PAD_BLOOM_MAX = 3; // the last voice of a chord enters at most this long after the first
const PAD_INNER_LO = 55;
const SUB_TAIL = 1;
const BELL_SLOT = 4, BELL_ECHO_AFTER = 0.75, BELL_LO = 69, BELL_HI = 88, BELL_CONTOUR = 5;
const PULSE_STEP = 1.5, PULSE_BEATS = 0.5, PULSE_LO = 57;
const SUB_LO = 38;
const S_PAD = 1, S_BELL = 2, S_PULSE = 3;

const fmix = (h: number): number => {
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
};
/** A number in [0, 1) that depends only on its four arguments. */
export function rand(seed: number, stream: number, index: number, salt = 0): number {
  let h = fmix((seed | 0) ^ 0x9e3779b9);
  h = fmix(h ^ Math.imul(stream | 0, 0x27d4eb2d));
  h = fmix(h ^ (index | 0));
  h = fmix(h ^ Math.imul(salt | 0, 0x165667b1));
  return h / 4294967296;
}

const pcOf = (step: number): number => SCALE_PCS[((step % 7) + 7) % 7];
/** The lowest note at or above `lo` that is the given scale step. */
const atOrAbove = (step: number, lo: number): number => lo + ((pcOf(step) - (lo % 12) + 12) % 12);
const stepOfMidi = (midi: number): number => SCALE_PCS.indexOf(((midi % 12) + 12) % 12);

const BELL_LADDER: number[] = [];
for (let m = BELL_LO; m <= BELL_HI; m++) { const s = stepOfMidi(m); if (s >= 0 && BELL_STEPS.includes(s)) BELL_LADDER.push(m); }

/** The bar that contains a beat: its absolute number, its chord and where it starts. The piece begins at beat 0. */
export function barAt(beat: number): { bar: number; chord: Chord; start: number } {
  const b = Math.max(0, beat), cycle = Math.floor(b / CYCLE_BEATS), within = b - cycle * CYCLE_BEATS;
  let i = CHORDS.length - 1;
  while (i > 0 && BAR_START[i] > within) i--;
  return { bar: cycle * CHORDS.length + i, chord: CHORDS[i], start: cycle * CYCLE_BEATS + BAR_START[i] };
}
const barStart = (bar: number): number => Math.floor(bar / CHORDS.length) * CYCLE_BEATS + BAR_START[bar % CHORDS.length];

function padsOfBar(bar: number, spec: SceneSpec, seed: number, push: (e: NoteEvent) => void): void {
  const chord = CHORDS[bar % CHORDS.length], start = barStart(bar), end = start + chord.beats + PAD_TAIL;
  // which tones: the root (sometimes the fifth) underneath; with three voices the colour sometimes stands in for the third
  const order = chord.tones.slice();
  if (rand(seed, S_PAD, bar, 1) < 0.3) { order[0] = chord.tones[1]; order[1] = chord.tones[0]; }
  if (spec.padVoices === 3 && rand(seed, S_PAD, bar, 2) < 0.35) { order[2] = chord.tones[3]; order[3] = chord.tones[2]; }
  const stagger = 0.5 + 0.25 * Math.floor(rand(seed, S_PAD, bar, 3) * 3); // 0.5, 0.75 or 1 beat between entries
  const used: number[] = [];
  const clear = (m: number): boolean => used.every((u) => Math.abs(u - m) >= 3); // no seconds between pad notes
  // stacked upwards while there is room; a tone that would go over the top takes the highest clear place below instead,
  // but not under PAD_INNER_LO — only the root or the fifth sits at the bottom, next to the low root
  const place = (step: number): number => {
    const up = atOrAbove(step, used.length ? Math.max(...used) + spec.padGap : spec.padLo);
    if (up <= spec.padHi) return up;
    let found = -1;
    for (let m = atOrAbove(step, PAD_INNER_LO); m <= spec.padHi; m += 12) if (clear(m)) found = m;
    return found;
  };
  for (let i = 0; i < Math.min(spec.padVoices, order.length); i++) {
    let midi = place(order[i]);
    if (midi < 0 && i === 2 && spec.padVoices === 3) midi = place(order[3]); // the other of third and colour, if this one has no place
    if (midi < 0) continue; //                                                  (a chord may be one voice short; never fewer than two)
    used.push(midi);
    const t = start + Math.min(PAD_BLOOM_MAX, i * stagger);
    push({ t, dur: end - t, midi, voice: 'pad', gain: spec.pad * (1 - 0.1 * i) });
  }
}

function bellsOfSlot(slot: number, spec: SceneSpec, seed: number, push: (e: NoteEvent) => void): void {
  if (!(rand(seed, S_BELL, slot, 1) < spec.bell)) return;
  const t = slot * BELL_SLOT + 0.5 * Math.floor(rand(seed, S_BELL, slot, 2) * 6); // 0 … 2.5 beats into its slot
  // the line: a slow contour (smoothed noise over the slots) plus a step of ornament, then drawn to a tone of the chord
  const x = slot / BELL_CONTOUR, i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f);
  const contour = rand(seed, S_BELL, i, 3) * (1 - s) + rand(seed, S_BELL, i + 1, 3) * s;
  const last = BELL_LADDER.length - 1, clamp = (n: number): number => Math.max(0, Math.min(last, n));
  // every chord has three of the five bell notes, and an absent one always has a present neighbour on the ladder
  const drawn = (n: number, at: number): number => {
    const tones = barAt(at).chord.tones, isTone = (k: number): boolean => tones.includes(stepOfMidi(BELL_LADDER[k]));
    return isTone(n) ? n : n < last && isTone(n + 1) ? n + 1 : n > 0 && isTone(n - 1) ? n - 1 : n;
  };
  const idx = drawn(clamp(Math.floor(contour * BELL_LADDER.length) + Math.floor(rand(seed, S_BELL, slot, 4) * 3) - 1), t);
  const level = 0.55 + 0.45 * rand(seed, S_BELL, slot, 5);
  push({ t, dur: 4 + 0.5 * Math.floor(rand(seed, S_BELL, slot, 6) * 3), midi: BELL_LADDER[idx], voice: 'bell', gain: level });
  if (rand(seed, S_BELL, slot, 7) < spec.bellEcho) {
    const up = drawn(clamp(idx + (rand(seed, S_BELL, slot, 8) < 0.5 ? 1 : 2)), t + BELL_ECHO_AFTER);
    push({ t: t + BELL_ECHO_AFTER, dur: 4, midi: BELL_LADDER[up], voice: 'bell', gain: level * 0.55 });
  }
}

function pulseOfStep(step: number, spec: SceneSpec, seed: number, push: (e: NoteEvent) => void): void {
  if (!(rand(seed, S_PULSE, step, 1) < spec.pulse)) return;
  const t = step * PULSE_STEP, chord = barAt(t).chord;
  const tone = rand(seed, S_PULSE, step, 2) < 0.25 ? chord.tones[1] : chord.root;
  const gain = step % 4 === 0 ? 1 : 0.6 + 0.3 * rand(seed, S_PULSE, step, 3);
  push({ t, dur: PULSE_BEATS, midi: atOrAbove(tone, PULSE_LO), voice: 'pulse', gain });
}

const byTime = (a: NoteEvent, b: NoteEvent): number =>
  a.t - b.t || VOICES.indexOf(a.voice) - VOICES.indexOf(b.voice) || a.midi - b.midi || a.dur - b.dur;

/**
 * The notes of a scene whose onsets lie in [fromBeat, toBeat), in order of time. Nothing sounds before beat 0.
 * Identical for identical arguments; notesFor(a, b) followed by notesFor(b, c) is notesFor(a, c).
 */
export function notesFor(scene: Scene, fromBeat: number, toBeat: number, seed = 1): NoteEvent[] {
  const spec = SCENES[scene], out: NoteEvent[] = [];
  const a = Math.max(0, fromBeat), b = toBeat;
  if (!spec || !(b > a) || !Number.isFinite(a) || !Number.isFinite(b)) return out;
  const push = (e: NoteEvent): void => { if (e.t >= a && e.t < b) out.push(e); };

  for (let bar = barAt(a - PAD_BLOOM_MAX).bar; barStart(bar) < b; bar++) {
    padsOfBar(bar, spec, seed, push);
    if (spec.sub > 0) {
      const chord = CHORDS[bar % CHORDS.length];
      push({ t: barStart(bar), dur: chord.beats + SUB_TAIL, midi: atOrAbove(chord.root, SUB_LO), voice: 'sub', gain: spec.sub });
    }
  }
  if (spec.bell > 0) for (let slot = Math.max(0, Math.floor(a / BELL_SLOT) - 1); slot * BELL_SLOT < b; slot++) bellsOfSlot(slot, spec, seed, push);
  if (spec.pulse > 0) for (let step = Math.max(0, Math.floor(a / PULSE_STEP)); step * PULSE_STEP < b; step++) pulseOfStep(step, spec, seed, push);
  return out.sort(byTime);
}
