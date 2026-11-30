# Mission 01 — First contact

Branch `feature/neuroverse-first-contact`, cut from `feature/neuroverse-mission01` @ `62cc1ad` on 2026-11-30.
`#/world` is the mission. `#/world/free` is the free exploration, unchanged in what it does.

This is the record of one build: the previous mission ("Restore movement", `docs/MISSION01.md`) reorganised into a
world with places, routes and one coherent investigation. It adds almost no science. It says what was kept, what was
moved, what was hidden, what was added, what was checked and what was not. Numbers in it were measured on this code.

## 0. Why this build exists — the owner's report (2026-11-30)

The owner played the previous build with a physical controller and reported (their report, not a check made here):
flying the craft is enjoyable, the bay, the brain and the craft look promising — and **the game is confusing**. Inside
the brain: "an enormous disorganised forest of neurons, floating instruments, labels and experimental instructions";
no sense of where to go, what is being investigated, why a neuron matters, or how any of it relates to building a
brain–computer interface. "Make cell T fire" is not an objective if one does not know what T is or why it should fire.

Their diagnosis: the problem is **game design, level design and educational sequencing — not a shortage of features**.
Their instruction: organise, filter, integrate, simplify, polish. Do not add another collection of systems.

## 1. The short design plan that was followed

| Question | Answer |
|---|---|
| What stays? | The flight and every controller binding of it; the bay, the brain, the tissue and their look; both models in the tissue and the boundary between them; the rig, calibration, the matched reach test, the drills; the signal-chain blocks; Observe / Understand / Inspect; every save. |
| What is reorganised? | The tissue becomes six numbered places along its long axis, in the order a signal is followed. The mission becomes eight chapters with one question. The bay becomes a headquarters of four stations. The whole brain becomes a labelled map with one marked entrance. |
| What is hidden from ordinary play? | The linked multi-trace dock (it no longer opens by itself: one focused trace is on the result card; the dock is "Understand"). Tissue that does not belong to the place the craft is in (faded, not removed). Stage notes, equations, sources (Inspect, as before). |
| Which experiments are connected, and how honestly? | Neuron → circuit → recording → chain → decoder → arm are connected **as a sequence of places and ideas**, not as one computation. Four models take part and none feeds another; each crossing says so (§4). |
| The smallest new functionality | A wayfinding model and its drawing (destinations, route, beacons, local map, list, two gates); two small experiments that only call existing models (a pulse into the Hodgkin–Huxley point model; one spike through the existing ideal quantiser); switching one circuit input off (an existing parameter); authored "why" and "explain" text; procedural music. |

## 2. Structure of the game

**Headquarters (the bay)** — four stations, each a destination: 1 Arm and reach test (the BCI experiment) · 2 Decoder
lab · 3 Engineering workbench (a menu into the studio's precise scenes: signal chain, BCI experiment, decoder on the
chip, chip, neuron membrane) · 4 Brain map. The mission log (progress, results, saved set-up) is one press away.

**The whole brain is the world map.** Nine atlas structures are named on the surface (both sides where lateralised).
They are the atlas's own labels — anatomy. The one region with something to enter carries a numbered entrance.
Pointing at any region (pointer, or the centre of the view with a controller) names it; where the studio's region
cards hold a source-backed summary it is shown, marked as literature and "not a functional map of this brain"; where
none exists, the game says so and makes no statement. Every other region is stated to be anatomy only in this build.

**The tissue: six places, in the order a signal is followed** (`src/world/model/places.ts`):

| # | Place | What it is recognised by | Purpose | The one action |
|---|---|---|---|---|
| 1 | Arrival · cortical overview | the arrival ring behind; the whole block ahead | one view of everything, numbered | look, then follow the route |
| 2 | The neuron | the reconstructed human neuron (H01) | one cell and its all-or-nothing pulse | send it a pulse of current |
| 3 | The circuit | five model cells and their connections | integration and threshold; what a contact outside gets | switch an input, move it in time, place two contacts |
| — | *the model boundary* | *the ring* | *a different model runs beyond it* | *fly through* |
| 4 | The population | 24 units around eight gold tips | movement is carried by many cells | watch |
| 5 | Recording array and electronics | the rail of eight blocks above the tips | what an instrument gets, stage by stage | select stages; move the array; set the threshold |
| 6 | Uplink | a cyan ring past the end of the rail | where counts leave for the decoder and the arm | fly through → the bay |

Lynch's elements, as Totten applies them: **districts** = the six stretches of the block (which one the craft is in
decides the place line, the local map's title and what is lit); **nodes** = the destinations; **landmarks** = what each
is recognised by; **paths** = the guidance route; **edges** = the boundary ring and the two gates.

**Travel and wayfinding** (LaViola et al.'s distinction): travel was already there (steering). Wayfinding is what was
added — where am I (place line, district, local map), where is it (numbered beacons visible across the block, the
destination chip with distance and a turning arrow), how do I get there (the route), and target-based travel for
places already found (the list's "take me there").

- **The route** is a line of small arrowheads from the craft to the destination, drifting towards it. It is recomputed
  from wherever the craft is five times a second, so leaving it never breaks it; it never asks the player to turn
  back; it crosses between the two models through the boundary ring. It is cool white-cyan, flat and evenly spaced —
  unlike anything biological in the scene — and the map's key, the controls panel and "What is this?" all say:
  **guidance, not anatomy; not an axon or a tract; no model reads it.**
- **The destination** follows the mission's present step unless the player chooses another place (map click, or the
  list: `G` / View). A chosen destination is kept until reached or cleared. A destination in another place is routed
  to by its first leg ("through the brain map", "through the uplink gate").
- **Direct travel** ("take me there": `T` / the brake button in the list) takes the craft to any place already found,
  through the places in between. It moves the observer only.
- **Two gates.** Flying through the uplink ring goes from the tissue straight to the bay; flying back out through the
  arrival ring goes to the whole brain. Hold View still backs out to the brain as before.
- **The local map** is a plan of designed places seen from above (districts, the two models' sides, landmarks, the
  craft, the route). It is labelled "designed places"; the whole brain beside it stays the anatomical map.

**Selective illumination** (`src/world/nav/Focus.tsx`, one shader term): tissue that does not belong to the district
the craft is in is drawn greyer, darker and deeper in the haze; in the circuit, the five cells are introduced a few at
a time (first one input and the target, then the second input, then the rest). Nothing is removed from a model and
everything stays selectable.

## 3. The mission: eight chapters, one question

*How can information inside a biological neural system become useful information inside a computer?*

| Ch. | Chapter | Step (ticked by a fact) | The fact |
|---|---|---|---|
| 1 | Why this matters | Watch the arm try to reach | the baseline test's replay was shown |
| 2 | Enter the brain | Go to the brain and enter the motor cortex | the tissue was entered |
| 3 | The neuron | Make the neuron fire | the membrane model fired after a pulse the player sent |
| 4 | Biological computation | Fire one input alone | a run with exactly one of the two inputs was computed |
| 4 | | Make the target fire with both inputs | both inputs on, causes changed from the baseline, T fired |
| 5 | Record it | Record T from outside, twice | both contacts placed; T's spike differs by ≥ 1 µV between them |
| 6 | Follow the information | Follow a spike through the electronics | three stages of the chain selected |
| 7 | Decode and improve | Move the array closer | at the array and the rig differs from the baseline |
| 7 | | Calibrate · pass the reach test, 7 of 8 | as before |
| 8 | Return | Return to the bay and reach 3 targets yourself | 3 targets reached by the player's own intent, through the decoder |

Every step carries: **where** (its destination — the route goes there), **why** it matters for a brain–computer
interface (one sentence, shown first), **what to do** (one sentence), a **next** hint on request or after 50 s, and
**"Explain this"** — the idea itself in a few paragraphs of ordinary words with the models' own numbers (authored
text; not a language model). The recurring shape is predict → manipulate → observe → explain → apply, carried by the
world rather than by quizzes: the weak pulse that does nothing before the one that fires; one input before two; the
gap that fails before the gap that works; the same spike at two distances; no gain, enough gain, too much gain.

Steps are still ticked by facts in any order and never taken back. The four steps that teach a principle (chapters
3–5) can be **passed over on a later play-through** once done in this browser. Nothing has to be repeated to reach an
experiment: the destinations list, direct travel and the workbench are available from the opening card.

**What was removed from the path:** "Aim at a branch of the large neuron" as a required step (the fact is still
computed); the linked trace opening by itself.

## 4. What is connected to what — honestly

Four models. None feeds another. Where the player goes from one to the next, the game says so.

| Model | Where | Class | What it is used for | What it is not |
|---|---|---|---|---|
| Atlas | whole brain | measured anatomy, one volunteer | the map and the entrance | not a functional map; no cells |
| Membrane pulse — Hodgkin–Huxley, one point (`src/neuro/model/hh.ts`, unchanged; called by `model/lessons.ts`) | the neuron | published model (squid axon, 1952) | a threshold and an action potential | **not a model of the reconstructed neuron it is shown beside**; one point has no branches; the cell lights all at once and the card says why |
| Five-cell circuit — LIF (unchanged) | the circuit | published model, toy parameters | integration, threshold, timing; what P1 / P2 pick up | no spike shape; not joined to the population |
| 24 tuned units at 8 contacts (unchanged) | population, recording, the bay | feature-level surrogate of the Experiment scene | rig, decoders, reach test, the arm | bypasses waveform, front end, converter |
| The invisible spike — ideal gain + the studio's ideal quantiser (`model/lessons.ts`) | the converter block | arithmetic on one spike | why a microvolt signal needs gain; saturation | **not part of the live decoder task**; no filter, no amplifier noise; not any particular chip |

The reconstructed neuron remains structure only. The pulse's trace is on the mission's result card, titled "Membrane
model · Hodgkin–Huxley · one point · not this cell"; the neuron's own Inspect card still shows no trace.

**Two views, one state.** The workbench opens the studio's existing scenes. They are separate models from the mission's
live task and are labelled as such in the menu; the mission's own state (rig, decoder, results, contacts) is one
store read by the bay and the tissue alike, as before. No experiment was duplicated: the two small experiments call
the studio's existing functions.

## 5. Audio

Procedural ambient music synthesised in the browser (`src/world/audio/`, record: `docs/AUDIO.md`): one slow generative
piece in four orchestrations that cross-fade with the place (bay, brain, tissue, the arm), and ten short cues
(selection, scan, step, arrive, depart, …). Separate music and effects volumes, mute, saved preferences; it starts
with the first key press or click (a browser does not count a controller button as that gesture — stated in the
panel). **Atmosphere, not data:** no sound represents a model quantity. No sample, no file, no third-party asset, so no
licence attaches. The two CC0 tracks named in the brief were looked up (page text through a crawler; the live pages
refused a direct fetch) and both pages list CC0 as their only licence; **nothing was downloaded** (downloads need the
owner's go-ahead). **Nobody has listened to it for this record.**

## 6. Controller

Unchanged: the flight, its feel, every earlier binding except one. **Changed:** a tap of View opens the destinations
list (it used to jump to "the other place", which the list replaces); hold View still backs out to the brain. In the
list: d-pad or left stick chooses, A = guide me there, the brake button = take me there, B closes. Added: d-pad ↑
with nothing selected = "Explain this"; A on the selected thing now also sends the pulse, switches an input, puts a
contact beside a cell and opens a workbench; d-pad ← → also sets the pulse and the gain and chooses a workbench. On
the brain the region under the centre of the view is named. Keyboard: `G` list, `N` route on/off, `X` explain, `T`
take me there (in the list); Enter and `[ ]` as before.

## 7. What was read

| Source | Passage actually read this session (by keyword, text extracted locally) | What it changed |
|---|---|---|
| Lowe & Boucheix, "A Composition Approach to Design of Educational Animations", ch. 1 of Lowe & Ploetzner (eds.), *Learning from Dynamic Visualization* (2017) | the passages defining an *event unit* (an entity plus its behaviour), *relation sets* (a "kit of parts": small assemblies of two or more interconnected event units, supplied in series so that simple events are built progressively into the whole), and the passage on piecemeal, serial extraction and the cost of extensive simultaneity | the circuit is introduced as relation sets — one input and the target, then the second input, then timing — with the rest of the tissue faded; one focused trace instead of the simultaneous multi-trace dock; one place, one action |
| Totten, *An Architectural Approach to Level Design* | not re-opened this session; Lynch's five elements as recorded in `docs/MISSION01.md` §8 | §2 above |
| LaViola et al., *3D User Interfaces* | not re-opened this session; travel vs wayfinding and target-based travel as recorded in `docs/MISSION01.md` §8 | §2 above |

Whole chapters were not read. These are frameworks that guided what to build; they do not show that this level is
understandable or enjoyable.

## 8. Verification (on this code)

| Check | Result |
|---|---|
| `npx tsc --noEmit -p .` | clean |
| `npm test` | **201 of 201** (24 files). New: `world-places` 8, `world-lessons` 3, `world-audio` 10; 2 added to `world-mission`, 3 assertions to `world-manifest` |
| `npm run check:rtl` | **not re-run** — nothing it checks was touched |
| `tests/e2e/mission.mjs` — the mission, production build, headless Chrome, simulated controller | **23 of 23**, no console errors (`docs/evidence/mission/e2e-report.txt`) |
| `tests/e2e/world.mjs` — the free exploration at `#/world/free` | **32 of 32** (`docs/evidence/world/e2e-report.txt`) |
| `tests/e2e/neuroverse.mjs` — the three prototypes | **29 of 29** (`docs/evidence/neuroverse/e2e-report.txt`) |
| Classic-studio and experiment suites | **not re-run**: neither loads anything under `src/world/` |
| `tests/e2e/mission-perf.mjs` — frame times, 6 s of stick flight each, headless Chrome, Apple M5 Ultra (`docs/evidence/first-contact/performance.txt`) | **1440 × 900 at pixel ratio 1:** bay median 16.7 ms / 95th 17.4 / worst 17.8 · tissue overview 16.7 / 17.3 / 17.8 · recording array 16.7 / 17.3 / 18.1. **721 × 1324 at pixel ratio 2** (the owner's pane size; 1442 × 2648 device px): bay 16.7 / 17.4 / 17.9 · overview 16.7 / 17.3 / 17.8 · recording array 16.7 / 17.5 / 18.4. Main-thread work about 1 ms a frame; the aim query 0.1–0.2 ms; the game did not lower its detail level |
| Interface coverage (objective, result, context strip, destination chip, local map) | 16 % of a 1440 × 900 view, 22 % of 721 × 1324; inside the view and off each other (mission suite, step 20) |
| `tests/e2e/mission-walkthrough.mjs` — one continuous take | `docs/evidence/mission/video/mission-walkthrough.mp4`, 6 min 22 s, 47.8 MB (see below) |

**What the mission suite checks against this process's own run of the models:** the baseline's fingerprint; that the
pulse a player starts with does not fire the membrane model and that it fires at the smallest step an independent run
fires at, with the same peak; that "A alone" is the run this process computes and T does not fire in it; when T fires
for the chosen spike time (and that one millisecond later it does not); the verdict of the invisible-spike experiment
at every gain; the spike sizes in the contact stage's card; the threshold drawn; every reach test's fingerprint by
replaying the session's command log; the failing and the passing test of the noise drill. It also checks that the
route exists and leads where the step is done, that six beacons are in the scene, that flying through the uplink ring
(and only flying through it) goes to the bay, that a found place can be travelled to from the list with the
controller, that regions are named on the brain and say whether they can be entered, and that the first reading of
the failed test uses no term that has not been introduced.

**Three things the suites caught that were then fixed:** the uplink's viewpoint lay outside its own district (so
arriving there did not count as finding it); the brain's name labels had been added to the free exploration's
entrance (they are the mission's only); with a controller connected the pointer could not name a region on the brain.
A fourth was found in the same runs and fixed in the game rather than in the test: when a result card opened while the
stick was still pushed, the push that had been an intention for the arm flew the craft for a moment (the craft now
waits for the stick to come back to rest).

The walkthrough is one take of a script playing with the simulated controller. It flies between places with the
sticks along the routes; where the centre mark must rest exactly on a small thing it then places the craft there,
which shows as a jump. Nine frames from it were looked at to confirm that it shows the journey. It is not a person
playing and is not evidence of how the mission feels. Frames in `docs/evidence/mission/screens/` whose names belong
to the previous mission's steps (for example `07-branch.png`) are from that build and were left as they were.

Frame times near 16.7 ms mean that headless Chrome's 60 Hz frame clock was met on this machine at both sizes. They do
not say how much headroom there is, and they are not a measurement of the owner's pane in the desktop app.

## 9. Limits, and what was not done

- **Not played by a person.** Whether it is now understandable, enjoyable or teaches anything is untested. Automated
  checks cannot establish any of that.
- **Nothing new was tried on a physical controller by the agent** (the list, the gates, the new uses of A and the
  d-pad were driven by a simulated one).
- **The music has not been heard by anyone for this record.**
- The whole brain is still orbited, not flown through: the craft does not appear on it. Labels are placed at one
  exposed point per region and hidden when that side faces away; they are not occlusion-tested against folds.
- Regions other than the left precentral gyrus have no playable content, and say so.
- The membrane model is squid-axon Hodgkin–Huxley at one point: "all-or-nothing" is approximate in it (stated).
- The invisible-spike experiment is ideal arithmetic; the full waveform chain is the Signal and Experiment scenes.
- Close-range morphology was not changed in this build; only what is lit changed.
- The destinations list is one flat list; direct travel passes through the transition screens of the places between.
- No backend, no account, no generated media, no new dependency, no download.

## 10. Files

New: `src/world/model/places.ts` · `src/world/model/lessons.ts` · `src/world/nav/` (`nav.ts`, `NavScene.tsx`,
`NavHud.tsx`, `Focus.tsx`, `nav.css`) · `src/world/audio/` (`score.ts`, `engine.ts`) · `tests/world-places.test.ts` ·
`tests/world-lessons.test.ts` · `tests/world-audio.test.ts` · `docs/FIRST_CONTACT.md` · `docs/AUDIO.md`.

Changed: `model/mission.ts` (chapters, steps, facts, why / explain) · `mission/mission.ts` (save v2 with migration,
pulse, input switch, contact beside a cell, gain, skip, cues) · `mission/MissionHud.tsx` (objective, explain, result
cards, workbench, log, audio, brain prompt) · `mission/Stations.tsx` (gates) · `mission/Bay.tsx` (stations from
`places.ts`, beacons) · `mission/MissionNotes.tsx` · `journey/Journey.tsx` (navigation, gates, uplink, travel, list,
audio) · `journey/pad.ts`, `gamepad.ts` (the list) · `journey/BrainStage.tsx` (labels, centre pick) ·
`journey/CortexStage.tsx` · `journey/Hud.tsx` (sound, wayfinding help) · `fieldMaterial.ts`, `runtime.ts`,
`WorldCanvas.tsx` (context fading) · `manifest.ts` · tests and e2e scripts.

Saved records (this browser only): `hbci.world.mission.v2` (reads a `v1` record once and carries over what kept its
meaning) · `hbci.world.mastery.v1` (steps done in any play-through) · `hbci.world.nav.v1` (places found, route on/off)
· `hbci.world.audio.v1` (volumes, mute) · the others as before.
