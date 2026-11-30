# Neuroverse audio — the atmospheric score and the feedback sounds

Written 2026-11-30. **Nobody has listened to it** — its author is a program and cannot hear. What follows was checked by tests and by measuring rendered samples, not by ear.

## What it is
- `src/world/audio/score.ts` — pure. One slow generative piece in D Dorian: six chords (12–20 s each, a 96 s round),
  pads, a low root, a sparse bell line (D-minor pentatonic, always a chord tone) and a soft pulse. `notesFor(scene,
  fromBeat, toBeat, seed)` is a function of time only (hashed absolute positions; no `Math.random`, no state), so
  windows tile and it never restarts: the chords come round, the voicings and the bell line do not.
- `src/world/audio/engine.ts` — Web Audio: oscillators, filters, four feedback delays (the "room"); a look-ahead timer
  (150 ms tick, 0.6 s horizon); separate music and effects faders → soft limiter → mute → pause gate.
- **Original procedural synthesis.** No sample, impulse response, audio file, generator service or third-party asset
  is used or shipped; nothing was downloaded. It is this project's own code, so no third-party licence attaches.
- **Atmosphere only, never data.** No sound here represents neural activity or any model value; a scientific sonification must be a separate module with its own timbres.

## Scenes — one piece, four orchestrations (same chord at the same moment, so scenes cross-fade without a seam)
| Scene | Pads | Root | Bells (chance per 4 s) | Pulse (chance per 1.5 s) | Tone |
|---|---|---|---|---|---|
| `bay` | 3 voices, low, close | full | 0.2 | none | warm (900 Hz low-pass), narrow, little room |
| `brain` | 4 voices, wide | light | 0.6, with answers | none | airy (1900 Hz), widest, most room |
| `cortex` | 3 voices | medium | 0.38 | 0.6, with rests; never faster than one soft blip per 1.5 s, off the chords' grid | 1400 Hz |
| `pilot` | 2 voices (open fifth) | firm | 0.15 | 0.9 (steadier) | 1100 Hz, narrow |

## API — `import { audio } from './audio/engine'` (from `src/world`)
`prefs()` · `setPrefs(partial)` (saved under `hbci.world.audio.v1`; ~0.1 s ramp) · `subscribe(fn)` · `unlock()` ·
`unlocked()` · `setScene('bay'|'brain'|'cortex'|'pilot')` (3.5 s cross-fade; remembered before unlock) ·
`sfx('select'|'scan'|'step'|'arrive'|'depart'|'nav'|'hit'|'miss'|'pass'|'fail')` · `pause()` · `resume()`.
Defaults: music 0.35, effects 0.5, not muted. `renderOffline(...)` is a measuring hook, not for the game. Notes:
- Call `unlock()` from real gesture handlers (`pointerdown`, `keydown`, `touchend`); every gesture is fine. Browsers do
  **not** count a controller button as a gesture: a controller-only player is silent until a key or a click.
- `prefs()` returns the same object until a change, so `useSyncExternalStore(audio.subscribe, audio.prefs)` works.
- `pause()` on leaving the world, `resume()` on entering. A hidden page is handled inside (one `visibilitychange`
  listener, added at first unlock). Paused or hidden, the AudioContext is suspended and the piece later continues from
  where it stopped. `sfx()` is silent before unlock, when muted, at volume 0 and while paused.

## Verified
- `node --test tests/world-audio.test.ts`, 10 tests. Score: determinism; every note in the scale and a tone of its
  chord; windows tile; polyphony within the caps (pad 8, bell 4, pulse 2, sub 2) over an hour per scene; pads in every
  chord; gains in (0, 1]; the scene differences; no repeat with the chord round. Engine, against a strict stand-in for
  Web Audio: silent without Web Audio and until the context runs; plays exactly the score's notes, once each; a scene
  change joins the sounding chord and stops the old layer; effects are scale notes, dropped when muted / at 0 /
  paused; prefs clamped, saved, announced; pause and hidden suspend and resume with no gap; a stalled timer plays nothing late.
- Measured in headless Chrome (OfflineAudioContext, 600 s per scene, two seeds; ad-hoc script, not in the repo). Both
  faders at 1: music peaks −8.0 … −10.9 dBFS, RMS −20 … −24 dBFS; with every effect on top, highest peak −8.7 dBFS.
  Defaults: music peak −17 … −20.5 dBFS, RMS −29 … −33.5 dBFS. No NaN, no sample discontinuity (click).
- A 105 s live run in headless Chrome (click, scene changes, effects, mute, pause, hidden): no errors; mute is silence.

## Not verified
- How it sounds: whether it is beautiful or calm, and whether the defaults are too quiet or too loud.
- Safari, Firefox, mobile; real speakers (the low root, 73–131 Hz, vanishes on small ones); CPU cost on slow machines;
  the gesture rule in a real browser (headless Chrome ran the context without one — only the stand-in checked it).
- It is not wired into the game: nothing calls it yet.

## Licence check of the two suggested tracks (information only — nothing downloaded, nothing adopted)
Checked 2026-11-30. A direct fetch of both pages was refused (HTTP 403); the page text was read through a third-party
page-reading service and a web search — a crawled copy, not the live page. Confirm on the live page before adopting.
| Asset | Page | Author shown | Licence field | Notes from the page |
|---|---|---|---|---|
| Exploration Theme | https://opengameart.org/content/exploration-theme | CleytonKauffman (Cleyton Kauffman), submitted 2026-02-22 | **CC0**, the only one listed | attribution optional; 2:14, loops seamlessly; zip of WAV/OGG/FLAC, 32.5 MB |
| Dark Sci-Fi Audio Pack | https://opengameart.org/content/dark-sci-fi-audio-pack | SRG774, submitted 2026-05-17 | **CC0**, the only one listed (text repeats CC0 1.0 Universal) | 5 music tracks + 3 UI sounds, MP3; described there as cold, mysterious and tense; credit not required |
