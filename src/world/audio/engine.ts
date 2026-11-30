// The sound of the Neuroverse: the atmospheric score (score.ts) played through the Web Audio API, and a handful of
// short feedback sounds. Everything is synthesised here at run time from oscillators, filters and delays — there is no
// sample, no impulse response, no audio file and no third-party asset.
//
// This is ATMOSPHERE, not data. Nothing in this module reads a model, a spike, a field or a decoder, and no sound it
// makes represents neural activity. A scientific sonification, if the world gets one, must be a separate module and
// must not borrow these timbres.
//
// Shape:   notes of the current scene ─▶ its layer (pad filter, levels) ─▶ music fader ─┐
//          feedback sounds ───────────────────────────────────────────▶ effects fader ─┼▶ soft limiter ▶ mute ▶ gate ▶ out
//          both, a little ───────────────────────────▶ four feedback delays (the room) ─┘
// The music and the effects have their own faders; "muted" silences both; the gate closes while the game is paused or
// the page is hidden. Nothing sounds, and no AudioContext exists, until unlock() is called inside a user gesture.
//
// Time: the piece is a function of time (score.ts). A timer looks about 0.6 s ahead and hands the notes of that window
// to the audio clock; a stalled timer or a change of scene joins the notes that are already sounding instead of waiting
// for the next chord. A scene is a layer; changing scene cross-fades two layers that are playing the same harmony.
//
// Nobody has listened to it yet: see docs/AUDIO.md for what was checked instead (the score and the scheduling by
// tests/world-audio.test.ts; the output levels on an offline render, renderOffline below).

import { BEAT_SEC, LONGEST_BEATS, SCALE_DEGREES, TONIC_MIDI, notesFor, type NoteEvent, type Scene, type Voice } from './score.ts';

export type { Scene } from './score.ts';
export type Sfx = 'select' | 'scan' | 'step' | 'arrive' | 'depart' | 'nav' | 'hit' | 'miss' | 'pass' | 'fail';
/** Volumes are 0…1 (the fader position, which is also the gain). */
export interface AudioPrefs { music: number; sfx: number; muted: boolean }

const STORE = 'hbci.world.audio.v1';
const DEFAULTS: AudioPrefs = { music: 0.35, sfx: 0.5, muted: false };

const TICK_MS = 150; //     how often the timer looks ahead
const HORIZON_S = 0.6; //   how far ahead it schedules
const XFADE_S = 3.5; //     a change of scene
const FADER_TAU = 0.04; //  a volume or mute change settles in about a tenth of a second, without a click
const GATE_TAU = 0.09; //   pause / hidden
const SLEEP_MS = 400; //    after the gate has closed (and before the scheduled horizon runs out) the context is suspended
const MAX_LIVE = 40; //     live music notes, both layers of a cross-fade together (the score needs at most 16 a layer)
const MAX_SFX = 14; //      live feedback tones

// Levels. A voice at full gain peaks at its level; the sums are kept low so that both faders at 1 stay well under 0 dBFS
// (measured −8 dBFS at most: docs/AUDIO.md). The limiter is a net for the unforeseen, not part of the sound.
const LEVEL: Record<Voice, number> = { pad: 0.135, bell: 0.12, pulse: 0.08, sub: 0.13 };
const SEND: Record<Voice, number> = { pad: 0.5, bell: 0.8, pulse: 0.45, sub: 0 }; // how much of each voice goes to the room
const OUT_TRIM = 0.84;
const PAD_ATTACK_S = 4, PAD_RELEASE_S = 5, SUB_FADE_S = 3;

/** How a scene sounds (what it plays is in score.ts): the pad filter, the stereo width, the amount of room. */
const TONE: Record<Scene, { cutoff: number; width: number; room: number }> = {
  bay: { cutoff: 900, width: 0.45, room: 0.7 },
  brain: { cutoff: 1900, width: 1, room: 1.25 },
  cortex: { cutoff: 1400, width: 0.75, room: 1 },
  pilot: { cutoff: 1100, width: 0.5, room: 0.8 },
};

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
const noop = (): void => { /* stays silent */ };

// ───────────────────────────────────────────────────────────────────────────────────────────── preferences

const unit = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);
function loadPrefs(): AudioPrefs {
  try {
    if (typeof localStorage === 'undefined') return DEFAULTS;
    const o = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Partial<Record<keyof AudioPrefs, unknown>> | null;
    if (!o || typeof o !== 'object') return DEFAULTS;
    return { music: unit(o.music, DEFAULTS.music), sfx: unit(o.sfx, DEFAULTS.sfx), muted: o.muted === true };
  } catch { return DEFAULTS; }
}
let current: AudioPrefs = loadPrefs();
const listeners = new Set<(p: AudioPrefs) => void>();

// ───────────────────────────────────────────────────────────────────────────────────────────── the graph

interface Layer {
  scene: Scene;
  dry: GainNode; wet: GainNode;
  into: Record<Voice, AudioNode>;
  /** 'in' sounding, 'out' fading away until `endsAt`, 'off' silent and not scheduled. */
  state: 'in' | 'out' | 'off';
  endsAt: number;
  /** Scheduled up to this beat. */
  upTo: number;
  /** The notes of this layer that are sounding or scheduled, by `voice|t|midi`. */
  keys: Set<string>;
}
interface Live { layer: Layer | null; sources: OscillatorNode[] }
interface Graph {
  ctx: BaseAudioContext;
  music: GainNode; musicRoom: GainNode; sfx: GainNode; sfxRoom: GainNode;
  sfxIn: GainNode; sfxSend: GainNode;
  mute: GainNode; gate: GainNode;
  layers: Map<Scene, Layer>;
  live: Set<Live>;
  sfxLive: number;
  /** The most live music notes and the most live feedback tones (no limit when rendering offline). */
  cap: number; sfxCap: number;
  seed: number;
  /** The audio-clock time of beat 0. */
  t0: number;
}

function panner(ctx: BaseAudioContext, p: number): AudioNode {
  if (typeof ctx.createStereoPanner !== 'function') return ctx.createGain();
  const n = ctx.createStereoPanner();
  n.pan.value = Math.max(-1, Math.min(1, p));
  return n;
}
function gainNode(ctx: BaseAudioContext, value: number, to?: AudioNode): GainNode {
  const n = ctx.createGain();
  n.gain.value = value;
  if (to) n.connect(to);
  return n;
}

/** The room: four damped feedback delays of unrelated lengths, spread left and right, their lengths drifting a little. */
function room(ctx: BaseAudioContext, out: AudioNode): GainNode {
  const input = gainNode(ctx, 1), ret = gainNode(ctx, 0.15, out);
  const lines = [{ s: 0.1531, pan: -0.75 }, { s: 0.2137, pan: 0.75 }, { s: 0.2713, pan: -0.3 }, { s: 0.3391, pan: 0.3 }];
  lines.forEach((line, i) => {
    const delay = ctx.createDelay(0.5), damp = ctx.createBiquadFilter(), back = gainNode(ctx, 0.66), side = panner(ctx, line.pan);
    delay.delayTime.value = line.s;
    damp.type = 'lowpass'; damp.frequency.value = 2600; damp.Q.value = 0.3;
    input.connect(delay); delay.connect(damp); damp.connect(back); back.connect(delay);
    damp.connect(side); side.connect(ret);
    const drift = ctx.createOscillator(), depth = gainNode(ctx, 0.0012);
    drift.frequency.value = 0.09 + 0.045 * i;
    drift.connect(depth); depth.connect(delay.delayTime);
    drift.start();
  });
  return input;
}

function build(ctx: BaseAudioContext, prefs: AudioPrefs, seed: number): Graph {
  const gate = gainNode(ctx, 1, ctx.destination);
  const mute = gainNode(ctx, prefs.muted ? 0 : OUT_TRIM, gate);
  // a soft limiter: nothing in normal use reaches its threshold (a low threshold would also add make-up gain)
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -4; limit.knee.value = 4; limit.ratio.value = 12; limit.attack.value = 0.004; limit.release.value = 0.25;
  limit.connect(mute);
  const sum = gainNode(ctx, 1, limit);
  const roomIn = room(ctx, sum);
  const music = gainNode(ctx, prefs.music, sum), musicRoom = gainNode(ctx, prefs.music, roomIn);
  const sfx = gainNode(ctx, prefs.sfx, sum), sfxRoom = gainNode(ctx, prefs.sfx, roomIn);
  const sfxIn = gainNode(ctx, 1, sfx), sfxSend = gainNode(ctx, 1, sfxRoom);
  return { ctx, music, musicRoom, sfx, sfxRoom, sfxIn, sfxSend, mute, gate, layers: new Map(), live: new Set(), sfxLive: 0, cap: MAX_LIVE, sfxCap: MAX_SFX, seed, t0: 0 };
}

function layerOf(g: Graph, scene: Scene): Layer {
  const had = g.layers.get(scene);
  if (had) return had;
  const { ctx } = g, tone = TONE[scene];
  const dry = gainNode(ctx, 0, g.music), wet = gainNode(ctx, 0, g.musicRoom);
  const voiceBus = (v: Voice, input: AudioNode): AudioNode => {
    input.connect(gainNode(ctx, LEVEL[v], dry));
    if (SEND[v] > 0) input.connect(gainNode(ctx, LEVEL[v] * SEND[v], wet));
    return input;
  };
  // pads go through one low-pass per scene, its cutoff breathing slowly
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = 'lowpass'; padFilter.frequency.value = tone.cutoff; padFilter.Q.value = 0.5;
  const breath = ctx.createOscillator(), depth = gainNode(ctx, tone.cutoff * 0.22);
  breath.frequency.value = 0.045 + 0.008 * g.layers.size;
  breath.connect(depth); depth.connect(padFilter.frequency);
  breath.start();
  const pulseFilter = ctx.createBiquadFilter();
  pulseFilter.type = 'lowpass'; pulseFilter.frequency.value = 1100; pulseFilter.Q.value = 0.4;
  const layer: Layer = {
    scene, dry, wet, state: 'off', endsAt: 0, upTo: -Infinity, keys: new Set(),
    into: { pad: voiceBus('pad', padFilter), bell: voiceBus('bell', gainNode(ctx, 1)), pulse: voiceBus('pulse', pulseFilter), sub: voiceBus('sub', gainNode(ctx, 1)) },
  };
  g.layers.set(scene, layer);
  return layer;
}

// ───────────────────────────────────────────────────────────────────────────────────────────── voices

/** Starts the sources, stops them at `end`, and takes everything apart when they have ended. */
function run(g: Graph, layer: Layer | null, sources: OscillatorNode[], nodes: AudioNode[], when: number, end: number, done?: () => void): void {
  const live: Live = { layer, sources };
  g.live.add(live);
  sources[0].onended = () => {
    g.live.delete(live);
    for (const n of [...sources, ...nodes]) { try { n.disconnect(); } catch { /* already apart */ } }
    done?.();
  };
  for (const s of sources) { s.start(Math.max(0, when)); s.stop(end); }
}

function osc(ctx: BaseAudioContext, type: OscillatorType, freq: number, cents = 0): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type; o.frequency.value = freq; o.detune.value = cents;
  return o;
}

/**
 * One note of the score. `when` is its start on the audio clock; `lateBeats`, when given, is what is left of a note
 * that began before now (a pad joined half-way through its chord).
 */
function play(g: Graph, layer: Layer, ev: NoteEvent, when: number, lateBeats?: number): void {
  const key = `${ev.voice}|${ev.t}|${ev.midi}`;
  if (layer.keys.has(key)) return;
  if (g.live.size >= g.cap) return;
  const { ctx } = g, f = hz(ev.midi), dur = (lateBeats ?? ev.dur) * BEAT_SEC, end = when + dur;
  const width = TONE[layer.scene].width, into = layer.into[ev.voice];
  const env = ctx.createGain();
  env.gain.value = 0;
  const sources: OscillatorNode[] = [], nodes: AudioNode[] = [env];
  const swell = (peak: number, attack: number, release: number): void => { // slow in, hold, slow out
    const k = Math.min(1, dur / (attack + release));
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(peak, when + attack * k);
    env.gain.setValueAtTime(peak, end - release * k);
    env.gain.linearRampToValueAtTime(0, end);
  };

  if (ev.voice === 'pad') {
    // two triangles a few cents apart and a sine between them: a slow shimmer, no edge
    sources.push(osc(ctx, 'triangle', f, -4), osc(ctx, 'triangle', f, 4), osc(ctx, 'sine', f));
    swell(ev.gain / 3, lateBeats === undefined ? PAD_ATTACK_S : 1.5, PAD_RELEASE_S);
    const side = panner(ctx, (ev.midi < 57 ? 0.3 : 1) * width * ((((ev.midi * 7) % 5) - 2) / 2));
    for (const s of sources) s.connect(env);
    env.connect(side); side.connect(into); nodes.push(side);
  } else if (ev.voice === 'sub') {
    sources.push(osc(ctx, 'sine', f));
    swell(ev.gain, lateBeats === undefined ? SUB_FADE_S : 1.5, SUB_FADE_S);
    sources[0].connect(env); env.connect(into);
  } else if (ev.voice === 'bell') {
    // a sine, and a quiet partial that is not a harmonic and dies first: struck softly, then a long decay
    const partial = osc(ctx, 'sine', f * 2.756), pEnv = ctx.createGain();
    sources.push(osc(ctx, 'sine', f), partial);
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(ev.gain * 0.86, when + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    pEnv.gain.setValueAtTime(0, when);
    pEnv.gain.linearRampToValueAtTime(ev.gain * 0.14, when + 0.008);
    pEnv.gain.exponentialRampToValueAtTime(0.0001, when + dur * 0.3);
    const side = panner(ctx, width * 0.8 * ((((ev.midi * 5 + Math.round(ev.t * 2)) % 7) - 3) / 3));
    sources[0].connect(env); partial.connect(pEnv); pEnv.connect(side); env.connect(side); side.connect(into);
    nodes.push(pEnv, side);
  } else {
    // the pulse: a soft low-passed sine blip
    sources.push(osc(ctx, 'sine', f));
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(ev.gain, when + 0.018);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    const side = panner(ctx, width * 0.3 * (Math.round(ev.t / 1.5) % 2 === 0 ? -1 : 1));
    sources[0].connect(env); env.connect(side); side.connect(into); nodes.push(side);
  }
  layer.keys.add(key);
  run(g, layer, sources, nodes, when, end + 0.05, () => layer.keys.delete(key));
}

// ───────────────────────────────────────────────────────────────────────────────────────────── feedback sounds

const note = (step: number, octave = 0): number => TONIC_MIDI + 12 * octave + SCALE_DEGREES[step]; // a note of the score's scale

interface Tone { midi: number; at?: number; gain: number; attack?: number; decay: number; type?: OscillatorType; pan?: number; room?: number; shimmer?: number }
/** One soft tone: in over `attack`, away over `decay`; `shimmer` adds a second voice that many cents above. */
function tone(g: Graph, t: number, o: Tone): void {
  if (g.sfxLive >= g.sfxCap) return;
  const { ctx } = g, when = t + (o.at ?? 0), attack = o.attack ?? 0.006, end = when + attack + o.decay;
  const env = ctx.createGain(), side = panner(ctx, o.pan ?? 0), send = gainNode(ctx, o.room ?? 0.25, g.sfxSend);
  const sources = [osc(ctx, o.type ?? 'sine', hz(o.midi))];
  if (o.shimmer) sources.push(osc(ctx, o.type ?? 'sine', hz(o.midi), o.shimmer));
  env.gain.value = 0;
  env.gain.setValueAtTime(0, when);
  env.gain.linearRampToValueAtTime(o.gain / sources.length, when + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, end);
  for (const s of sources) s.connect(env);
  env.connect(side); side.connect(g.sfxIn); side.connect(send);
  g.sfxLive++;
  run(g, null, sources, [env, side, send], when, end + 0.03, () => { g.sfxLive--; });
}

/** All short and soft, and all made of notes of the score's scale, so that they sit in the music. */
const SFX: Record<Sfx, (g: Graph, t: number) => void> = {
  // a tiny tick
  select: (g, t) => tone(g, t, { midi: note(4, 1), gain: 0.16, attack: 0.003, decay: 0.07, room: 0.1 }),
  // a rising two-note shimmer: D5, then A5
  scan: (g, t) => {
    tone(g, t, { midi: note(0, 1), gain: 0.2, decay: 0.55, shimmer: 7, pan: -0.2, room: 0.6 });
    tone(g, t, { midi: note(4, 1), at: 0.11, gain: 0.2, decay: 0.85, shimmer: 7, pan: 0.2, room: 0.6 });
  },
  // a soft confirm: A4 up to D5
  step: (g, t) => {
    tone(g, t, { midi: note(4), gain: 0.2, decay: 0.2 });
    tone(g, t, { midi: note(0, 1), at: 0.07, gain: 0.2, decay: 0.3 });
  },
  // arriving: a gentle swell opening upwards (D4, A4, E5)
  arrive: (g, t) => [note(0), note(4), note(1, 1)].forEach((midi, i) => tone(g, t, { midi, at: 0.12 * i, gain: 0.12, attack: 0.45, decay: 1.5, type: 'triangle', pan: (i - 1) * 0.4, room: 0.7 })),
  // leaving: the same, closing downwards (A4, D4, G3)
  depart: (g, t) => [note(4), note(0), note(3, -1)].forEach((midi, i) => tone(g, t, { midi, at: 0.12 * i, gain: 0.12, attack: 0.3, decay: 1.4, type: 'triangle', pan: (1 - i) * 0.4, room: 0.7 })),
  // a light ping
  nav: (g, t) => tone(g, t, { midi: note(1, 1), gain: 0.16, decay: 0.3, room: 0.4 }),
  // warm: an open fourth, A4 with D5
  hit: (g, t) => { tone(g, t, { midi: note(4), gain: 0.15, decay: 0.4, type: 'triangle' }); tone(g, t, { midi: note(0, 1), gain: 0.13, decay: 0.45 }); },
  // warm and complete: G4 B4 D5, the major chord of the mode, rising
  pass: (g, t) => [note(3), note(5), note(0, 1)].forEach((midi, i) => tone(g, t, { midi, at: 0.09 * i, gain: 0.17, decay: 0.9, shimmer: 5, pan: (i - 1) * 0.25, room: 0.6 })),
  // low and unalarming: one soft D3
  miss: (g, t) => tone(g, t, { midi: note(0, -1), gain: 0.24, attack: 0.012, decay: 0.26, room: 0.1 }),
  // low, two notes settling: F3 down to D3
  fail: (g, t) => {
    tone(g, t, { midi: note(2, -1), gain: 0.22, attack: 0.015, decay: 0.4, room: 0.2 });
    tone(g, t, { midi: note(0, -1), at: 0.17, gain: 0.22, attack: 0.015, decay: 0.55, room: 0.2 });
  },
};

// ───────────────────────────────────────────────────────────────────────────────────────────── the live engine

let g: Graph | null = null;
let live: AudioContext | null = null;
let started = false; //  the context has run at least once (so: a gesture has happened)
let paused = false; //   the game asked
let hidden = false; //   the page is hidden
let playing = false; //  started, not paused, not hidden
let wanted: Scene = 'bay';
let timer: ReturnType<typeof setInterval> | null = null;
let sleep: ReturnType<typeof setTimeout> | null = null;
const lastSfx: Partial<Record<Sfx, number>> = {};

function fade(l: Layer, to: number, now: number): void {
  l.dry.gain.setTargetAtTime(to, now, XFADE_S / 4);
  l.wet.gain.setTargetAtTime(to * TONE[l.scene].room, now, XFADE_S / 4);
}

function enter(G: Graph, scene: Scene): void {
  const now = G.ctx.currentTime;
  for (const l of G.layers.values()) if (l.scene !== scene && l.state === 'in') { l.state = 'out'; l.endsAt = now + XFADE_S + 1.5; fade(l, 0, now); }
  const l = layerOf(G, scene);
  if (l.state !== 'in') { l.state = 'in'; fade(l, 1, now); }
}

function tick(): void {
  const G = g;
  if (!G || !live || !playing) return;
  if (live.state !== 'running') { void live.resume().catch(noop); return; } // the browser took it away; ask for it back
  const now = live.currentTime, nowBeat = (now - G.t0) / BEAT_SEC, until = nowBeat + HORIZON_S / BEAT_SEC;
  for (const l of G.layers.values()) {
    if (l.state === 'off') continue;
    if (l.state === 'out' && now >= l.endsAt) { // faded away: stop what it still holds
      l.state = 'off'; l.upTo = -Infinity;
      for (const v of G.live) if (v.layer === l) for (const s of v.sources) { try { s.stop(now + 0.03); } catch { /* ended */ } }
      continue;
    }
    if (l.upTo < nowBeat) {
      // new to this layer, or the timer stalled: join the pads and roots that are sounding now, drop what has passed
      for (const ev of notesFor(l.scene, nowBeat - LONGEST_BEATS, nowBeat, G.seed)) {
        const left = ev.t + ev.dur - nowBeat;
        if ((ev.voice === 'pad' || ev.voice === 'sub') && left >= 2) play(G, l, ev, now + 0.02, left);
      }
      l.upTo = nowBeat;
    }
    for (const ev of notesFor(l.scene, l.upTo, until, G.seed)) play(G, l, ev, G.t0 + ev.t * BEAT_SEC);
    l.upTo = until;
  }
}

/** Opens or closes the gate to match started / paused / hidden; a closed gate also puts the context to sleep. */
function settle(): void {
  const should = started && !paused && !hidden;
  if (should === playing) return;
  playing = should;
  if (sleep !== null) { clearTimeout(sleep); sleep = null; }
  if (timer !== null) { clearInterval(timer); timer = null; }
  const G = g, ctx = live;
  if (!G || !ctx) return;
  if (playing) {
    if (ctx.state !== 'running') void ctx.resume().catch(noop);
    G.gate.gain.setTargetAtTime(1, ctx.currentTime, GATE_TAU);
    timer = setInterval(guarded(tick), TICK_MS);
    tick();
  } else {
    G.gate.gain.setTargetAtTime(0, ctx.currentTime, GATE_TAU);
    // what is already scheduled reaches past this; the clock then stops, and the piece goes on from here on return
    sleep = setTimeout(() => { sleep = null; if (!playing && ctx.state === 'running') void ctx.suspend().catch(noop); }, SLEEP_MS);
  }
}

function guarded(fn: () => void): () => void { return () => { try { fn(); } catch { /* silent rather than broken */ } }; }

function onRunning(): void {
  const G = g, ctx = live;
  if (!G || !ctx || started || ctx.state !== 'running') return;
  started = true;
  G.t0 = ctx.currentTime + 0.15;
  enter(G, wanted);
  settle();
}

function contextCtor(): (new () => AudioContext) | null {
  const w = globalThis as unknown as { AudioContext?: new () => AudioContext; webkitAudioContext?: new () => AudioContext };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export const audio = {
  /** The current preferences. The same object until something changes (usable with useSyncExternalStore). */
  prefs(): AudioPrefs { return current; },

  /** Changes, saves (key 'hbci.world.audio.v1') and applies at once, with a short ramp. */
  setPrefs(p: Partial<AudioPrefs>): void {
    const next: AudioPrefs = {
      music: unit(p.music, current.music),
      sfx: unit(p.sfx, current.sfx),
      muted: typeof p.muted === 'boolean' ? p.muted : current.muted,
    };
    if (next.music === current.music && next.sfx === current.sfx && next.muted === current.muted) return;
    current = next;
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* not remembered */ }
    try {
      if (g) {
        const now = g.ctx.currentTime;
        g.music.gain.setTargetAtTime(next.music, now, FADER_TAU);
        g.musicRoom.gain.setTargetAtTime(next.music, now, FADER_TAU);
        g.sfx.gain.setTargetAtTime(next.sfx, now, FADER_TAU);
        g.sfxRoom.gain.setTargetAtTime(next.sfx, now, FADER_TAU);
        g.mute.gain.setTargetAtTime(next.muted ? 0 : OUT_TRIM, now, FADER_TAU);
      }
    } catch { /* silent */ }
    for (const fn of [...listeners]) { try { fn(next); } catch { /* a listener's own trouble */ } }
  },

  subscribe(fn: (p: AudioPrefs) => void): () => void {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },

  /**
   * Call inside a user gesture — a click, a touch, a key. Safe to call on every gesture; never throws. Browsers do not
   * count a controller button as a gesture: a player who has only touched a controller hears nothing until a key or a click.
   */
  unlock(): void {
    try {
      if (!g) {
        const Ctor = contextCtor();
        if (!Ctor) return; // no Web Audio here: stay silent
        const ctx = new Ctor();
        live = ctx;
        g = build(ctx, current, (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0); // which bells, not which harmony
        ctx.onstatechange = guarded(onRunning);
        if (typeof document !== 'undefined') {
          hidden = document.hidden === true;
          document.addEventListener('visibilitychange', guarded(() => { hidden = document.hidden === true; settle(); }));
        }
      }
      const ctx = live;
      if (!ctx) return;
      if (ctx.state !== 'running' && (!started || playing)) void ctx.resume().then(guarded(onRunning)).catch(noop);
      onRunning();
    } catch { /* silent rather than broken */ }
  },

  /** True once the audio has actually started (unlock() was called in a gesture and the browser agreed). */
  unlocked(): boolean { return started; },

  /** Cross-fades to a scene over about 3.5 s. Before unlock it is remembered. */
  setScene(s: Scene): void {
    if (!(s in TONE)) return;
    wanted = s;
    try { if (g && started) { enter(g, s); tick(); } } catch { /* silent */ }
  },

  /** A feedback sound. Nothing before unlock, when muted, when the effects volume is 0, or while paused / hidden. */
  sfx(name: Sfx): void {
    try {
      const G = g, make = SFX[name];
      if (!G || !live || !make || !playing || live.state !== 'running' || current.muted || current.sfx <= 0) return;
      const now = live.currentTime;
      if (now - (lastSfx[name] ?? -1) < 0.04) return; // the same sound twice in one frame is one sound
      lastSfx[name] = now;
      make(G, now + 0.01);
    } catch { /* silent */ }
  },

  /** Leaving the game (or any reason to be quiet): fades out, stops scheduling, lets the context sleep. */
  pause(): void { paused = true; try { settle(); } catch { /* silent */ } },
  /** Back: the piece goes on from where it stopped. */
  resume(): void { paused = false; try { settle(); } catch { /* silent */ } },
};

/**
 * A measuring hook, not part of the game: renders `seconds` of one scene — and, if asked, every feedback sound, one a
 * second from 1 s on — through the same graph and the same voices into a buffer, with both faders at `fader`. It is how
 * the levels in docs/AUDIO.md were measured without anyone listening. Null where there is no OfflineAudioContext.
 */
export function renderOffline(scene: Scene, seconds: number, seed = 1, fader = 1, sounds: Sfx[] = []): Promise<AudioBuffer> | null {
  const Ctor = (globalThis as unknown as { OfflineAudioContext?: new (channels: number, length: number, rate: number) => OfflineAudioContext }).OfflineAudioContext;
  if (!Ctor) return null;
  const ctx = new Ctor(2, Math.ceil(seconds * 44100), 44100);
  const G = build(ctx, { music: fader, sfx: fader, muted: false }, seed);
  G.cap = Infinity; G.sfxCap = Infinity;
  const l = layerOf(G, scene);
  l.dry.gain.value = 1; l.wet.gain.value = TONE[scene].room;
  for (const ev of notesFor(scene, 0, seconds / BEAT_SEC, seed)) play(G, l, ev, ev.t * BEAT_SEC);
  sounds.forEach((name, i) => SFX[name](G, 1 + i));
  return ctx.startRendering();
}
