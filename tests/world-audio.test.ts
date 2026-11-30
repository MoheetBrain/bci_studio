// The atmospheric score, checked on the pure module (no browser, no AudioContext — and nobody listening):
//   · the same scene, window and seed give the same notes, note for note; another seed gives another bell line over
//     the same harmony;
//   · every note is a whole MIDI number of the declared scale (D Dorian), every bell is of its pentatonic subset, and
//     every pad, low root, pulse and bell is a tone of the chord it is struck over; no two pad notes of a chord are a
//     second apart;
//   · windows tile: notesFor(a, b) followed by notesFor(b, c) is notesFor(a, c) — nothing lost, nothing twice — for
//     tidy cuts and for the ragged ones a look-ahead timer makes; no note has an onset outside its window;
//   · no voice ever sounds more notes at once than its declared cap, over an hour of each scene;
//   · every scene has pads all the way through (never a silent chord) and every gain is in (0, 1];
//   · the scenes differ as they are meant to: 'cortex' and 'pilot' have a pulse and 'bay' has fewer (none); 'pilot' is
//     the steadier pulse; 'brain' has the most bells and 'pilot' the fewest; the bells of 'bay' are among those of 'brain';
//   · the pulse cannot be marched to: it has rests, and its grid is not the grid of the chords;
//   · the chord table is what it says: 4–8 chords of 12–20 s, all of the scale; the piece does not come round with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BEAT_SEC, BELL_STEPS, CHORDS, CYCLE_BEATS, LONGEST_BEATS, MAX_POLY, SCALE_DEGREES, SCALE_PCS, SCENES, SCENE_IDS, TONIC_MIDI, VOICES, barAt, inScale, notesFor, rand,
  type NoteEvent, type Scene, type Voice,
} from '../src/world/audio/score.ts';

const HOUR = 3600 / BEAT_SEC;
const key = (e: NoteEvent) => `${e.t}|${e.voice}|${e.midi}`;
const of = (ev: NoteEvent[], v: Voice) => ev.filter((e) => e.voice === v);
/** The most notes of one voice sounding at once (a note sounds over [t, t + dur)). */
function polyphony(ev: NoteEvent[]): number {
  const edges = ev.flatMap((e) => [[e.t, 1], [e.t + e.dur, -1]] as [number, number][]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let now = 0, most = 0;
  for (const [, d] of edges) { now += d; if (now > most) most = now; }
  return most;
}

test('the scale and the chord table are what they say', () => {
  assert.equal(TONIC_MIDI, 62, 'D4');
  assert.deepEqual([...SCALE_DEGREES], [0, 2, 3, 5, 7, 9, 10], 'the Dorian mode');
  assert.deepEqual([...SCALE_PCS].sort((a, b) => a - b), [0, 2, 4, 5, 7, 9, 11], 'D Dorian has the notes of C major');
  assert.ok(BELL_STEPS.every((s) => s >= 0 && s < 7) && new Set(BELL_STEPS).size === 5, 'a pentatonic subset');
  const bellPcs = BELL_STEPS.map((s) => SCALE_PCS[s]);
  for (const a of bellPcs) for (const b of bellPcs) assert.ok(a === b || ((a - b + 12) % 12 !== 1 && (b - a + 12) % 12 !== 1), 'no two bells a semitone apart');
  assert.ok(CHORDS.length >= 4 && CHORDS.length <= 8);
  for (const c of CHORDS) {
    const sec = c.beats * BEAT_SEC;
    assert.ok(sec >= 12 && sec <= 20, `${c.name} lasts ${sec} s`);
    assert.ok(c.tones.length >= 3 && c.tones.every((s) => Number.isInteger(s) && s >= 0 && s < 7), `${c.name} is made of scale steps`);
    assert.equal(c.tones[0], c.root);
  }
  assert.equal(CYCLE_BEATS, CHORDS.reduce((s, c) => s + c.beats, 0));
  assert.ok(Math.max(...CHORDS.map((c) => c.beats)) + 4 <= LONGEST_BEATS, 'the look-back covers the longest pad');
  assert.deepEqual(barAt(0), { bar: 0, chord: CHORDS[0], start: 0 });
  assert.equal(barAt(CYCLE_BEATS + CHORDS[0].beats).bar, CHORDS.length + 1);
  assert.equal(barAt(CYCLE_BEATS + CHORDS[0].beats - 0.001).bar, CHORDS.length);
  assert.ok(inScale(62) && inScale(71) && inScale(48) && !inScale(63) && !inScale(66) && !inScale(62.5));
  const r = rand(7, 1, 2, 3);
  assert.ok(r >= 0 && r < 1 && r === rand(7, 1, 2, 3) && r !== rand(8, 1, 2, 3) && r !== rand(7, 1, 3, 3));
});

test('the same inputs give the same notes; another seed gives another line over the same harmony', () => {
  for (const scene of SCENE_IDS) {
    const a = notesFor(scene, 0, 600, 42), b = notesFor(scene, 0, 600, 42);
    assert.ok(a.length > 0);
    assert.deepEqual(a, b, scene);
    assert.notEqual(a, b, 'a fresh array each time');
    assert.deepEqual(notesFor(scene, 123.4, 321.7, 9), notesFor(scene, 123.4, 321.7, 9));
  }
  const one = notesFor('brain', 0, 600, 1), two = notesFor('brain', 0, 600, 2);
  assert.notDeepEqual(of(one, 'bell').map(key), of(two, 'bell').map(key), 'the bells depend on the seed');
  assert.deepEqual(of(one, 'sub').map(key), of(two, 'sub').map(key), 'the roots do not');
  assert.deepEqual(notesFor('bay', 0, 300), notesFor('bay', 0, 300, 1), 'the seed has a default');
});

test('every note is of the scale; bells are of the pentatonic subset; pads and roots are tones of their chord', () => {
  const bellPcs = BELL_STEPS.map((s) => SCALE_PCS[s]);
  for (const scene of SCENE_IDS) for (const seed of [1, 2, 77, -5, 123456789]) {
    for (const e of notesFor(scene, 0, 1500, seed)) {
      assert.ok(Number.isInteger(e.midi) && inScale(e.midi), `${scene}: ${e.voice} ${e.midi} is of D Dorian`);
      assert.ok(e.midi >= 36 && e.midi <= 90, `${e.voice} ${e.midi} is in a gentle register`);
      const pc = e.midi % 12, chord = barAt(e.t).chord;
      if (e.voice === 'bell') assert.ok(bellPcs.includes(pc), `bell ${e.midi}`);
      assert.ok(chord.tones.some((s) => SCALE_PCS[s] === pc), `${e.voice} ${e.midi} is a tone of ${chord.name}`);
      if (e.voice === 'sub') { assert.equal(pc, SCALE_PCS[chord.root], 'the low note is the root'); assert.ok(e.midi < 50); }
    }
    // within one chord no two pad notes are a second apart (open voicings, no clusters)
    const bars = new Map<number, number[]>();
    for (const e of of(notesFor(scene, 0, 1500, seed), 'pad')) bars.set(barAt(e.t).bar, [...(bars.get(barAt(e.t).bar) ?? []), e.midi]);
    for (const [bar, m] of bars) for (const x of m) for (const y of m) assert.ok(x === y || Math.abs(x - y) >= 3, `${scene} bar ${bar}: ${m}`);
  }
});

test('windows tile without gaps or duplicates, however they are cut', () => {
  for (const scene of SCENE_IDS) {
    const whole = notesFor(scene, 0, 800, 5);
    assert.equal(new Set(whole.map(key)).size, whole.length, `${scene}: no note twice`);
    for (let i = 1; i < whole.length; i++) assert.ok(whole[i].t >= whole[i - 1].t, 'in order of time');
    for (const cut of [0.3, 16, 31.99, 32, 96, 100.125, 444.4, 799.9]) {
      const a = notesFor(scene, 0, cut, 5), b = notesFor(scene, cut, 800, 5);
      assert.ok(a.every((e) => e.t >= 0 && e.t < cut) && b.every((e) => e.t >= cut && e.t < 800), 'onsets inside their window');
      assert.deepEqual([...a, ...b], whole, `${scene} cut at ${cut}`);
    }
    // the cuts a look-ahead timer makes: a few hundred ragged steps of about 0.15 beat
    const pieces: NoteEvent[] = [];
    let at = 37.03;
    for (let i = 0; at < 180; i++) { const next = at + 0.11 + 0.09 * rand(3, 9, i); pieces.push(...notesFor(scene, at, next, 5)); at = next; }
    assert.deepEqual(pieces, notesFor(scene, 37.03, at, 5), `${scene} in small steps`);
    // three-way, far into the piece
    const far = 50_000.5;
    assert.deepEqual([...notesFor(scene, far, far + 40, 5), ...notesFor(scene, far + 40, far + 41, 5), ...notesFor(scene, far + 41, far + 200, 5)], notesFor(scene, far, far + 200, 5));
  }
  assert.deepEqual(notesFor('brain', 10, 10), []);
  assert.deepEqual(notesFor('brain', 20, 10), []);
  assert.deepEqual(notesFor('brain', Number.NaN, 10), []);
  assert.deepEqual(notesFor('brain', -50, 0), [], 'nothing sounds before beat 0');
  assert.deepEqual(notesFor('brain', -50, 30, 4), notesFor('brain', 0, 30, 4));
  assert.deepEqual(notesFor('nowhere' as Scene, 0, 100), []);
});

test('no voice ever exceeds its declared polyphony, over an hour of each scene', () => {
  assert.deepEqual(Object.keys(MAX_POLY).sort(), [...VOICES].sort());
  for (const scene of SCENE_IDS) for (const seed of [1, 2, 3, 99]) {
    const ev = notesFor(scene, 0, HOUR, seed);
    for (const v of VOICES) {
      const p = polyphony(of(ev, v));
      assert.ok(p <= MAX_POLY[v], `${scene}/${seed}: ${p} ${v} notes at once (cap ${MAX_POLY[v]})`);
    }
    assert.ok(ev.every((e) => e.dur > 0 && e.dur <= LONGEST_BEATS), 'no note longer than the look-back');
    assert.ok(polyphony(ev) <= 16, 'and never more than sixteen notes in all');
  }
});

test('every scene has pads all the way through, and every gain is in (0, 1]', () => {
  for (const scene of SCENE_IDS) {
    const ev = notesFor(scene, 0, HOUR, 11), pads = of(ev, 'pad');
    assert.ok(ev.every((e) => e.gain > 0 && e.gain <= 1 && Number.isFinite(e.t) && Number.isFinite(e.dur)), scene);
    assert.ok(pads.length > 0);
    // every bar of the hour has at least two pad notes starting in its first beats, and pads overlap across the bar line
    for (let b = 0, n = 0; b < HOUR - 30; n++) {
      const { chord, start } = barAt(b);
      const here = pads.filter((e) => e.t >= start && e.t < start + 3.01);
      assert.ok(here.length >= 2 && here.length <= SCENES[scene].padVoices, `${scene}: bar ${n} has ${here.length} pads`);
      assert.equal(Math.min(...here.map((e) => e.t)), start, 'the first voice enters with the chord');
      assert.ok(here.every((e) => e.t + e.dur > start + chord.beats), 'held past the end of the chord');
      b = start + chord.beats;
    }
    assert.ok(of(ev, 'sub').length > 0, `${scene} has a root underneath`);
    assert.ok(of(ev, 'bell').length > 0, `${scene} has some bells`);
  }
});

test('the scenes differ gently, as meant: the pulse, the bells, the width', () => {
  const N = 1920; // twenty cycles
  const count = (scene: Scene, v: Voice, seed = 3) => of(notesFor(scene, 0, N, seed), v).length;
  for (const seed of [3, 4, 5]) {
    const bay = count('bay', 'pulse', seed), cortex = count('cortex', 'pulse', seed), pilot = count('pilot', 'pulse', seed);
    assert.ok(cortex > 0 && pilot > 0, 'cortex and pilot have a pulse');
    assert.ok(bay < cortex && bay < pilot, 'bay has fewer');
    assert.equal(bay, 0);
    assert.equal(count('brain', 'pulse', seed), 0);
    assert.ok(pilot > cortex, 'the pilot pulse is the steadier one');
    const bells = SCENE_IDS.map((s) => count(s, 'bell', seed));
    assert.ok(bells[1] > bells[2] && bells[2] > bells[0] && bells[0] > bells[3], `brain > cortex > bay > pilot in bells (${bells})`);
  }
  // one piece, four orchestrations: a bay bell is also a brain bell, a cortex pulse is also a pilot pulse
  const brainBells = new Set(of(notesFor('brain', 0, N, 3), 'bell').map(key));
  assert.ok(of(notesFor('bay', 0, N, 3), 'bell').every((e) => brainBells.has(key(e))));
  const pilotPulse = new Set(of(notesFor('pilot', 0, N, 3), 'pulse').map(key));
  assert.ok(of(notesFor('cortex', 0, N, 3), 'pulse').every((e) => pilotPulse.has(key(e))));
  assert.ok(count('brain', 'pad') > count('bay', 'pad') && count('bay', 'pad') > count('pilot', 'pad'), 'brain is the fullest, pilot the barest');
  // brain is the widest voicing, and pads stay out of the mud and out of the bells
  const span = (scene: Scene) => { const p = of(notesFor(scene, 0, N, 3), 'pad').map((e) => e.midi); return Math.max(...p) - Math.min(...p); };
  assert.ok(span('brain') > span('bay'));
  for (const s of SCENE_IDS) assert.ok(of(notesFor(s, 0, N, 3), 'pad').every((e) => e.midi >= 50 && e.midi <= 76), `${s} pads in D3…E5`);
  assert.ok(SCENES.bay.sub > SCENES.brain.sub, 'the bay is the grounded one');
});

test('the pulse is calm: slow, with rests, never two at once, and off the grid of the chords', () => {
  for (const scene of ['cortex', 'pilot'] as Scene[]) {
    const p = of(notesFor(scene, 0, 1920, 8), 'pulse');
    const gaps = p.slice(1).map((e, i) => e.t - p[i].t);
    assert.ok(Math.min(...gaps) * BEAT_SEC >= 1.5 - 1e-9, 'never faster than one every 1.5 s (40 a minute)');
    assert.ok(gaps.some((g) => g > 1.5 + 1e-9), `${scene}: it has rests`);
    assert.ok(polyphony(p) === 1);
    assert.ok(p.every((e) => e.dur * BEAT_SEC <= 0.6 && e.midi >= 57 && e.midi <= 68), 'short and in the middle register');
    // the chords change on whole beats 16, 32, 44, 64 …; the pulse falls on a chord change only some of the time
    const onChange = p.filter((e) => barAt(e.t).start === e.t).length;
    assert.ok(onChange < p.length / 8);
  }
  const rate = (s: Scene) => of(notesFor(s, 0, 1920, 8), 'pulse').length / (1920 / 1.5);
  assert.ok(rate('cortex') > 0.5 && rate('cortex') < 0.7 && rate('pilot') > 0.84 && rate('pilot') < 0.95, 'about 0.6 and 0.9 of the steps');
});

test('it does not come round again with the chords', () => {
  for (const scene of SCENE_IDS) {
    const cycle = (n: number) => notesFor(scene, n * CYCLE_BEATS, (n + 1) * CYCLE_BEATS, 6).map((e) => `${e.t - n * CYCLE_BEATS}|${e.voice}|${e.midi}`).join(' ');
    const seen = new Set(Array.from({ length: 40 }, (_, n) => cycle(n)));
    assert.equal(seen.size, 40, `${scene}: forty cycles, forty different`);
    // but the harmony underneath is the same every time
    const roots = (n: number) => of(notesFor(scene, n * CYCLE_BEATS, (n + 1) * CYCLE_BEATS, 6), 'sub').map((e) => e.midi).join(',');
    assert.equal(roots(0), roots(17));
  }
});

// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The live engine (src/world/audio/engine.ts) against a stand-in for the Web Audio API. The stand-in makes no sound: it
// records what was asked of it and when, and it is strict where browsers are (an oscillator starts once, an exponential
// ramp cannot end at 0, every time is a finite number). The engine swallows its own exceptions so that a sound can
// never break the game — which is why what it DID is checked here, not merely that nothing was thrown.

class FakeParam {
  value: number; target: number | null = null;
  constructor(v: number) { this.value = v; }
  private ok(v: number, t: number) { if (!Number.isFinite(v) || !Number.isFinite(t) || t < 0) throw new RangeError(`bad automation ${v} @ ${t}`); }
  setValueAtTime(v: number, t: number) { this.ok(v, t); this.value = v; return this; }
  linearRampToValueAtTime(v: number, t: number) { this.ok(v, t); return this; }
  exponentialRampToValueAtTime(v: number, t: number) { this.ok(v, t); if (!(v > 0)) throw new RangeError('an exponential ramp cannot reach 0'); return this; }
  setTargetAtTime(v: number, t: number, tau: number) { this.ok(v, t); if (!(tau > 0)) throw new RangeError('bad time constant'); this.target = v; return this; }
}
class FakeNode {
  outs: unknown[] = []; apart = false;
  gain = new FakeParam(1); frequency = new FakeParam(440); detune = new FakeParam(0); Q = new FakeParam(1); pan = new FakeParam(0);
  delayTime = new FakeParam(0); threshold = new FakeParam(-24); knee = new FakeParam(30); ratio = new FakeParam(12); attack = new FakeParam(0.003); release = new FakeParam(0.25);
  type = '';
  connect(to: unknown) { if (!(to instanceof FakeNode) && !(to instanceof FakeParam)) throw new TypeError('connect to what?'); this.outs.push(to); return to; }
  disconnect() { this.outs.length = 0; this.apart = true; }
}
class FakeOsc extends FakeNode {
  startAt: number | undefined; stopAt: number | undefined; ended = false; free = false; onended: (() => void) | null = null;
  ctx: FakeContext;
  constructor(ctx: FakeContext) { super(); this.ctx = ctx; }
  start(t?: number) {
    if (this.startAt !== undefined) throw new Error('an oscillator starts once');
    if (t === undefined) { this.free = true; this.startAt = this.ctx.currentTime; } else { if (!Number.isFinite(t) || t < 0) throw new RangeError('bad start'); this.startAt = t; }
    this.ctx.oscs.push(this);
  }
  stop(t: number) { if (this.startAt === undefined) throw new Error('stopped before it started'); if (!Number.isFinite(t) || t < 0) throw new RangeError('bad stop'); this.stopAt = t; }
}
class FakeContext {
  static made: FakeContext[] = [];
  /** A browser lets a context run only once there has been a gesture on the page; until then resume() just waits. */
  static gesture = false;
  currentTime = 0; state = 'suspended'; destination = new FakeNode(); onstatechange: (() => void) | null = null;
  oscs: FakeOsc[] = []; nodes: FakeNode[] = []; resumes = 0; suspends = 0;
  constructor() { FakeContext.made.push(this); }
  private node() { const n = new FakeNode(); this.nodes.push(n); return n; }
  createGain() { return this.node(); }
  createBiquadFilter() { return this.node(); }
  createDelay() { return this.node(); }
  createDynamicsCompressor() { return this.node(); }
  createStereoPanner() { return this.node(); }
  createOscillator() { return new FakeOsc(this); }
  private to(state: string) { return Promise.resolve().then(() => { if (this.state !== state) { this.state = state; this.onstatechange?.(); } }); } // asynchronous, as in a browser
  resume() { this.resumes++; return FakeContext.gesture ? this.to('running') : new Promise<void>(() => {}); }
  suspend() { this.suspends++; return this.to('suspended'); }
  /** The audio clock moves only while the context runs; sources whose stop time has passed end. */
  advance(sec: number) {
    if (this.state !== 'running') return;
    this.currentTime += sec;
    for (const o of this.oscs) if (!o.ended && o.stopAt !== undefined && o.stopAt <= this.currentTime) { o.ended = true; o.onended?.(); }
  }
}

test('the live engine: silent until a gesture, plays exactly the score, changes scene, pauses without losing its place', async (t) => {
  const define = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
  const KEY = 'hbci.world.audio.v1', SEED = 4242, OSCS: Record<Voice, number> = { pad: 3, bell: 2, pulse: 1, sub: 1 };
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: SEED });
  t.mock.method(Math, 'random', () => 0); // the engine's seed is then the mocked clock
  const store = new Map<string, string>();
  define('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, String(v)); } });
  const page = { hidden: false, changed: () => {} };
  define('document', { get hidden() { return page.hidden; }, addEventListener: (type: string, fn: () => void) => { if (type === 'visibilitychange') page.changed = fn; } });

  // ── preferences: defaults; stored rubbish is clamped; changes are saved, announced once, and the object is stable
  const fresh = await import('../src/world/audio/engine.ts?defaults');
  assert.deepEqual(fresh.audio.prefs(), { music: 0.35, sfx: 0.5, muted: false }, 'the defaults');
  store.set(KEY, JSON.stringify({ music: 7, sfx: 'loud', muted: 'yes' }));
  const { audio } = await import('../src/world/audio/engine.ts');
  assert.deepEqual(audio.prefs(), { music: 1, sfx: 0.5, muted: false }, 'what was stored is not trusted');
  const heard: unknown[] = [];
  const off = audio.subscribe((p) => heard.push(p));
  const before = audio.prefs();
  assert.equal(audio.prefs(), before, 'the same object while nothing changes');
  audio.setPrefs({ music: 0.35 });
  assert.deepEqual(audio.prefs(), { music: 0.35, sfx: 0.5, muted: false });
  assert.notEqual(audio.prefs(), before);
  assert.deepEqual(JSON.parse(store.get(KEY) ?? ''), { music: 0.35, sfx: 0.5, muted: false }, 'saved');
  audio.setPrefs({ music: 0.35 }); audio.setPrefs({});
  assert.equal(heard.length, 1, 'announced once, and not when nothing changed');
  audio.setPrefs({ music: -3, sfx: Number.NaN, muted: 'no' as unknown as boolean });
  assert.deepEqual(audio.prefs(), { music: 0, sfx: 0.5, muted: false }, 'clamped; rubbish ignored');
  audio.setPrefs({ music: 0.35 });
  off(); audio.setPrefs({ sfx: 0.6 }); audio.setPrefs({ sfx: 0.5 });
  assert.equal(heard.length, 3, 'an unsubscribed listener hears nothing more');

  // ── a browser without Web Audio stays silent, and nothing throws
  audio.setScene('brain'); audio.unlock(); audio.sfx('scan'); audio.pause(); audio.resume(); audio.setPrefs({ muted: true }); audio.setPrefs({ muted: false });
  assert.equal(audio.unlocked(), false);

  // ── unlock: one context; nothing sounds until the browser lets it run, which it does only for a gesture; the scene
  //    asked for earlier is the one that then plays
  define('AudioContext', FakeContext);
  audio.unlock(); await settle(); // not in a gesture (a timer, say): the browser keeps the context suspended
  assert.equal(FakeContext.made.length, 1);
  const ctx = FakeContext.made[0];
  assert.equal(audio.unlocked(), false, 'not until the context runs');
  audio.sfx('scan'); t.mock.timers.tick(1000);
  assert.equal(ctx.oscs.filter((o) => !o.free).length, 0, 'no note and no feedback sound before that');
  FakeContext.gesture = true;
  audio.unlock();
  assert.equal(audio.unlocked(), false, 'the browser answers asynchronously');
  await settle();
  assert.equal(audio.unlocked(), true);
  audio.unlock(); audio.unlock(); await settle();
  assert.equal(FakeContext.made.length, 1, 'unlock is idempotent: still one context');

  const T0 = 0.15; // beat 0 is a moment after the start
  const voices = () => ctx.oscs.filter((o) => !o.free);
  const until = () => (ctx.currentTime - T0) / BEAT_SEC + 0.6; // what the engine has scheduled up to, after a tick at this time
  const run = (sec: number) => { for (let i = 0, n = Math.round(sec / 0.15); i < n; i++) { ctx.advance(0.15); t.mock.timers.tick(150); } };
  const starts = (scene: Scene, a: number, b: number) => notesFor(scene, a, b, SEED).flatMap((e) => new Array<number>(OSCS[e.voice]).fill(T0 + e.t * BEAT_SEC)).sort((x, y) => x - y);
  const startedIn = (from: number, a: number, b: number) => voices().slice(from).map((o) => o.startAt as number).filter((s) => s >= T0 + a * BEAT_SEC && s < T0 + b * BEAT_SEC).sort((x, y) => x - y);

  // ── it schedules exactly the notes of the score, each once, each at its time on the audio clock
  assert.deepEqual(startedIn(0, 0, 1e9), starts('brain', 0, until()), 'the first window');
  assert.ok(voices().length >= 4, 'the first chord is on its way');
  run(60);
  assert.deepEqual(startedIn(0, 0, 1e9), starts('brain', 0, until()), 'a minute of brain: nothing missing, nothing twice');
  assert.ok(voices().every((o) => (o.stopAt as number) > (o.startAt as number)), 'every note has an end');
  const ended = voices().filter((o) => o.ended);
  assert.ok(ended.length > 0 && ended.every((o) => o.apart), 'ended notes are taken apart');
  assert.ok(voices().filter((o) => !o.ended).length <= 40, 'live notes are capped');
  assert.ok(voices().every((o) => o.ended || !o.apart), 'and only ended ones');

  // ── a change of scene: the new layer joins the chord that is sounding (pads and root, not stale bells), the old one is stopped
  const gate = ctx.nodes.find((n) => n.outs.includes(ctx.destination)) as FakeNode, mute = ctx.nodes.find((n) => n.outs.includes(gate)) as FakeNode;
  let mark = voices().length;
  const beatNow = (ctx.currentTime - T0) / BEAT_SEC, nowS = ctx.currentTime;
  audio.setScene('cortex');
  const joined = voices().slice(mark).filter((o) => o.startAt === nowS + 0.02);
  const sounding = notesFor('cortex', beatNow - LONGEST_BEATS, beatNow, SEED).filter((e) => (e.voice === 'pad' || e.voice === 'sub') && e.t + e.dur - beatNow >= 2);
  assert.ok(sounding.length >= 3);
  assert.equal(joined.length, sounding.reduce((s, e) => s + OSCS[e.voice], 0), 'joined at once, half-way through the chord');
  assert.ok(joined.every((o) => (o.stopAt as number) <= T0 + (beatNow + LONGEST_BEATS) * BEAT_SEC), 'for what is left of each note');
  const old = voices().slice(0, mark);
  run(5.4);
  assert.ok(old.every((o) => (o.stopAt as number) <= ctx.currentTime + 0.05), 'the old layer is stopped once it has faded');
  const afterFade = until(); mark = voices().length;
  run(40);
  assert.deepEqual(startedIn(mark, afterFade, 1e9), starts('cortex', afterFade, until()), 'then only cortex, exactly');
  audio.setScene('cortex'); audio.setScene('nowhere' as Scene);
  assert.equal(voices().length, mark + starts('cortex', afterFade, until()).length, 'asking for the same scene, or no scene, changes nothing');

  // ── feedback sounds: soft tones of the scale; not when muted, not at volume 0, not twice in one frame
  const midiOf = (o: FakeOsc) => 69 + 12 * Math.log2(o.frequency.value / 440);
  for (const name of ['select', 'scan', 'step', 'arrive', 'depart', 'nav', 'hit', 'miss', 'pass', 'fail'] as const) {
    mark = voices().length;
    audio.sfx(name);
    const made = voices().slice(mark);
    assert.ok(made.length >= 1 && made.length <= 6, `${name} makes a sound`);
    for (const o of made) {
      const m = midiOf(o);
      assert.ok(Math.abs(m - Math.round(m)) < 1e-6 && inScale(Math.round(m)), `${name}: ${m} is a note of the scale`);
      assert.ok((o.startAt as number) >= ctx.currentTime && (o.stopAt as number) - (o.startAt as number) < 2.2, `${name} is short`);
    }
    if (name === 'miss' || name === 'fail') assert.ok(made.every((o) => midiOf(o) < 56), `${name} is low`);
    audio.sfx(name);
    assert.equal(voices().length, mark + made.length, 'the same sound again in the same instant is dropped');
    run(0.3);
  }
  const quiet = (what: string) => { mark = voices().length; audio.sfx('scan'); const n = voices().slice(mark).filter((o) => o.startAt === ctx.currentTime + 0.01).length; assert.equal(n, 0, what); };
  audio.setPrefs({ muted: true }); assert.equal(mute.gain.target, 0); quiet('muted'); run(0.3);
  audio.setPrefs({ muted: false, sfx: 0 }); assert.ok((mute.gain.target as number) > 0.5); quiet('effects at 0'); run(0.3);
  audio.setPrefs({ sfx: 0.5, music: 0.8 });
  assert.equal(ctx.nodes.filter((n) => n.gain.target === 0.8).length, 2, 'the music fader (and its share of the room) moved, with a ramp');

  // ── pause: the gate closes, the context is put to sleep, the piece goes on from where it stopped
  run(3);
  const atPause = until(); mark = voices().length;
  audio.pause();
  assert.equal(gate.gain.target, 0);
  run(0.6); await settle();
  assert.equal(ctx.state, 'suspended'); assert.equal(ctx.suspends, 1);
  const frozen = ctx.currentTime;
  run(30); quiet('paused');
  assert.equal(ctx.currentTime, frozen); assert.equal(voices().length, mark, 'nothing is scheduled while paused');
  audio.resume(); await settle();
  assert.equal(ctx.state, 'running'); assert.equal(gate.gain.target, 1);
  run(20);
  assert.deepEqual(startedIn(mark, atPause, 1e9), starts('cortex', atPause, until()), 'no gap and no repeat across a pause');

  // ── a hidden page is a pause of its own, and does not undo the game's pause
  const atHide = until(); mark = voices().length;
  page.hidden = true; page.changed();
  run(0.6); await settle();
  assert.equal(ctx.state, 'suspended');
  audio.pause(); page.hidden = false; page.changed(); await settle();
  assert.equal(ctx.state, 'suspended', 'visible again, but the game is still paused');
  audio.resume(); await settle(); run(10);
  assert.deepEqual(startedIn(mark, atHide, 1e9), starts('cortex', atHide, until()));

  // ── a stalled timer: what was missed is not played late, but the chord that began meanwhile is joined, once
  const stalledFrom = until(); mark = voices().length;
  ctx.advance(25);
  const lateBeat = (ctx.currentTime - T0) / BEAT_SEC, lateS = ctx.currentTime;
  t.mock.timers.tick(150);
  const missed = notesFor('cortex', stalledFrom, lateBeat, SEED);
  const rejoin = missed.filter((e) => (e.voice === 'pad' || e.voice === 'sub') && e.t + e.dur - lateBeat >= 2);
  assert.ok(missed.some((e) => e.voice === 'bell' || e.voice === 'pulse') && rejoin.length > 0);
  assert.equal(voices().slice(mark).filter((o) => o.startAt === lateS + 0.02).length, rejoin.reduce((s, e) => s + OSCS[e.voice], 0));
  assert.equal(startedIn(mark, stalledFrom, lateBeat).filter((s) => s !== lateS + 0.02).length, 0, 'nothing is started in the past');
  run(30);
  assert.deepEqual(startedIn(mark, lateBeat + 0.03, 1e9), starts('cortex', lateBeat, until()).filter((s) => s >= T0 + (lateBeat + 0.03) * BEAT_SEC), 'and it carries on exactly');

  audio.pause(); // leaves no timer behind
});
