# PROJECT_STATE — Hamiltonian Interface BCI Studio / Hamiltonian Neuroverse

**Last updated:** 2026-11-30 (second update of the day), by the engineering agent (Claude), after the "First contact" build.
**Checked against:** branch `feature/neuroverse-first-contact` (cut from `feature/neuroverse-mission01` @ `62cc1ad`), its
working tree — the build was **committed (`e7e4d40`) and pushed on 2026-11-30, each at the owner's request; no pull request** (§11) — and the records in
`docs/`. Facts below were looked up or measured, not remembered. Where something is not known, it says so.

> **Read this file first.** It is the single entry point. It summarises and points into the detailed records
> (`docs/*.md`), which stay authoritative for their own build. Where an older record's status line (e.g. "not pushed")
> disagrees with §11 here, §11 is current: older records were written before later pushes and are kept as written.
>
> **Keep it current.** When you finish a piece of work, update §6 (progress), §7 (problems), §9 (next steps) and §11
> (git) in the same commit. Never write "works" for something only a script has checked; say which check.

---

## 0 · In sixty seconds

- **What it is:** a browser app (React + three.js, no backend except a localhost search service) in `~/bci_studio`,
  remote `MoheetBrain/bci_studio`. It began as an evidence-grounded neuroscience/BCI **research studio** (seven scenes:
  brain atlas → experiment → neurons → signal chain → chip RTL → decoder → research search) and is becoming a
  **game**: the *Hamiltonian Neuroverse*.
- **Current focus:** **Mission 01 — "First contact"** at `http://127.0.0.1:5180/#/world`. One question — *how can
  information inside a biological neural system become useful information inside a computer?* — answered by following
  the signal chain once, in eight chapters, through a world with **named places and visible routes**: a headquarters
  (the bay), the whole brain as a labelled map with one entrance, and six numbered places in a block of illustrative
  cortex (overview → neuron → circuit → population → recording array → uplink). Record: `docs/FIRST_CONTACT.md`.
  It reorganises the earlier "Restore movement" mission (`docs/MISSION01.md`); the science is the same four models.
- **Why it changed:** the owner played "Restore movement" with a physical controller and reported that flying is
  enjoyable but the game was **confusing** — "an enormous disorganised forest of neurons, floating instruments,
  labels and experimental instructions", no sense of where to go or why. Their diagnosis: game design, level design
  and educational sequencing — **not** a shortage of features (§1).
- **State:** built and verified by code on a new branch; **committed and pushed to GitHub** (`e7e4d40`), no pull request, nothing merged. Typecheck clean, 201/201 unit
  tests, mission browser suite 23 / 23 with a *simulated* controller.
- **The biggest unknown:** **nobody has played "First contact".** Whether it is now understandable, enjoyable or
  teaches anything is untested, and nobody has listened to the music. The owner's next act is to play it; the agent's
  next act is to respond to what they report (§9).
- **Owner's standing rules** are in §2 — read them before any action, especially git and agent rules.

---

## 1 · Ultimate objective and vision

**Owner / brand:** Hamiltonian Interface. The chip project it serves is `MoheetBrain/Hamiltonian-BCI-Chip`
(local `~/Hamiltonian-BCI-Chip`), an RTL design of a BCI acquisition/decoder chip (HBCI-02, on-chip decoder).

**The original studio brief** (`~/Downloads/HAMILTONIAN_BCI_STUDIO_CLAUDE_MASTER_PROMPT_V2.txt`, 2026-11-17):
a *persistent interactive neuroscience and brain–computer-interface research studio*, for understanding and eventually
designing BCI systems. Its first screen must be a real, anatomically grounded, interactive 3D human brain. It replaces
"repeatedly generating explanatory videos" with **one reusable interactive scientific environment**, in which a learner
follows: brain → cortical region → neural activity → electrode contact → acquisition electronics → ADC → digital
processing → decoder → AI/host output. The long-term research direction is **bidirectional human–AI integration**,
without portraying thought reading, memory writing or cognitive fusion as established capabilities. Educational and
research software — not a medical device, surgical planner or stimulator.

**The Neuroverse specification** (`~/Downloads/HAMILTONIAN_NEUROVERSE_MASTER_SPECIFICATION.md`, v0.1, 2026-11-25):
build **an inhabitable scientific field laboratory**. Promise: *"Enter a neural world, change a cause, and follow a
consequence you can replay, compare and explain."* Defining experience: agency — "I can go there; I can act on this;
I can discover why it behaved that way; I can try something different." Three pleasures as a hypothesis: instrument
flight, causal manipulation of time and circuitry, engineering a useful controller. Success = a player who returns
because acting is rewarding, can explain a consequence with evidence, and can apply it to a new condition — three
separate outcomes to demonstrate. Its stage plan (§22): 0 baseline → 1 controller slice → 2 competing toys → 3 owner's
comparison by play → 4 first polished journey → 5 scientific hardening → 6 one carefully chosen expansion.
Companion files: `HAMILTONIAN_NEUROVERSE_CLAUDE_FABLE_PROMPT.txt`, `HAMILTONIAN_NEUROVERSE_SOURCE_READING_AUDIT.md`
(book/source keys B01–B28, P01–P04, G01–G07, T01…). These files are in `~/Downloads`, **not** in the repository.

**The owner's own direction, in their words (Mission 01 brief, 2026-11-26)** — these matter most:
- "I enjoy flying the craft through the neurons using my controller. **Keep that.**"
- The problem was "aimlessly flying through a collection of neurons with an experiment interface attached."
- They want "a compelling game about neuroscience and BCI engineering, **not a dashboard, an anatomy textbook, a
  collection of tutorials** or a larger demonstration of the same five-cell circuit."
- Build ONE polished, replayable vertical slice; do not expand scope (no "ten brain districts").
- "Do not ask me another design questionnaire. Make reasonable, reversible design decisions and implement."
- Strict scientific honesty; no real electrode/stimulation control, surgical workflows, placement recommendations or
  human stimulation settings.

**The owner's report after playing, and the "First contact" brief (2026-11-30)** — the current direction:
- "I genuinely enjoy flying the neuroprobe around using my physical controller." Keep the bay, the pink brain, the
  craft and the flight.
- "When I enter the brain, I encounter an enormous disorganised forest of neurons, floating instruments, labels and
  experimental instructions. I do not know where I am supposed to go, what I am investigating, why a particular
  neuron matters, or how the current activity relates to building a brain–computer interface."
- "Telling me to make cell T fire is insufficient if I do not understand what cell T represents, why it should fire,
  what is preventing it from firing and why that knowledge matters."
- "The main problem is now game design, level design and educational sequencing — not a shortage of features. …
  Organise, filter, integrate, simplify and polish what already exists."
- Three layers: **research headquarters** → **the human brain as the world map** → **scientific exploration and
  engineering** in structured places with recognisable locations, experiments and routes. Navigation routes must be
  visibly distinct from neurons and never imply an anatomical pathway. Recurring loop: predict → manipulate → observe
  → explain → apply. Information flow as the engineering mechanic (input · transformation · output · constraints).
- Roadmap items (semiconductor construction, advanced decoders, closed loop, materials, neuromorphic/photonic,
  biohybrid, strategy, an AI companion) are **kept as ambitions and are not requirements now**: "Do not create six new
  laboratories … Do not add features that make the existing gameplay harder to understand."
- Priorities, in the owner's words: "learning velocity, spatial clarity, enjoyable interaction and scientific
  correctness over feature count."

---

## 2 · The owner's standing rules (apply to every session)

Stated across the owner's build prompts (2026-11-17, -19, -25, -26) and corrections in conversation:

1. **One agent** by default: do the engineering yourself — no subagents, agent teams, delegated AI work or second
   models. Ordinary tools (tests, scripts, browser automation, ffmpeg) are fine. **Exception stated per brief:** the
   2026-11-30 "First contact" brief allowed at most two subagents, no recursion; two were used (a read-only audit of the
   existing models, and the audio module in its own files). A later brief that does not say so falls back to one agent.
2. **Git:** commit only when asked. **No push, force-push, merge, publish, deploy, reset or delete without explicit
   authorisation — each push needs its own go-ahead.** Pull requests were opened only when asked. Never rewrite
   pushed history. Commit as the repo's existing author (take name/email from `git log -1 --format='%an'/'%ae'` into
   `GIT_AUTHOR_*`/`GIT_COMMITTER_*`); **never print the email**. End commit messages with the
   `Co-Authored-By:` line your harness specifies.
3. **Evidence first, never overclaim.** Real anatomy only (no invented brain geometry presented as anatomy); chip
   claims traced to RTL (file:line); nothing shown as implemented that is not in source; citations never invented;
   reading levels stated honestly (indexed ≠ read); no claim of improved learning without learner data. Enjoyment,
   learning, biological validity are **untested** until a person or expert says otherwise. A user's report is a
   report, not a check you made — label it so.
4. **No paid or generative image/video services;** a generated still must never stand in for working 3D.
   No backend, authentication or generic game framework without a demonstrated need. **No new npm dependency** has
   been added since the first release; keep it that way unless clearly justified.
5. **Downloads need explicit permission** (datasets, models, assets). Never put the owner's name, email or project
   details into requests to outside services.
6. **Design is delegated:** make reversible choices and show rendered results; do not send questionnaires or
   playtest worksheets. (Outward-facing actions — pushes, PRs, downloads — are still asked.)
7. **Preserve existing work.** Do not restore older revisions or discard local changes.
   **Protected folders (the original chip studio, imported at `6975d11`):** `src/ui/`, `src/lab/`, `src/model/`,
   `src/artifacts/`, `src/state/`, `src/App.tsx`, and the imported `src/circuit/`, `src/gates/`, `src/layout/`,
   `src/micro/`, `src/three/`; and the read-only chip snapshot `chip/`. Since the import, only `src/main.tsx` (renders
   the shell), `src/lab/featureModel.ts` (exports `FState`, `freshFeature()`) and `chip/SNAPSHOT.json` changed.
   A stylesheet was once written over `src/ui/ui.css` by mistake and restored — new shared code goes in `src/kit/`.
8. **"Open it"** means the running studio in the Claude app's browser pane (preview config `bci-studio`, port 5180),
   not GitHub. The app stops the dev server between turns — restart it before saying it is open. The owner often
   plays in that pane: verify in headless Playwright or a background tab, not in their tab. **Their pane is narrow
   and tall: 721 × 1324 CSS px at DPR 2** (measured 2026-11-26); two real bugs once existed only at that shape —
   check anything they will play at ~720 × 1320 too.

---

## 3 · Scientific research and sources

### 3.1 What is measured data (everything else is model, illustration or fiction)

| Data | Source | Licence / status | Where |
|---|---|---|---|
| Brain surface, 251 structures, region labels, T1 MRI slices | SPL/NAC brain atlas, `mhalle/spl-brain-atlas` @ `bec24db` (Halle M, Talos I-F, … Kikinis R, 2017). **One healthy adult volunteer, scanner space, not MNI.** | 3D Slicer License: research use only, clinical use not advised; attribution + "modified" marking done. Counsel should confirm before commercial release. | `public/atlas/`, `docs/ATLAS_PROVENANCE.md`, `docs/LICENCES.md` §5 |
| One reconstructed human neuron (structure only, no model attached) | H01 release, entry `2252715458.0.swc` — Shapson-Coe A et al., *Science* 384, eadk4858 (2024), doi:10.1126/science.adk4858 | CC BY 4.0; changes stated; attribution in 4 places | `public/world/h01-exemplar.json`, `tools/morph/build-h01-exemplar.mjs`, `docs/LICENCES.md` §4b |
| Chip RTL, testbenches, docs | `Hamiltonian-BCI-Chip` @ `207285f` (HBCI-02), snapshot | own project | `chip/`, `chip/SNAPSHOT.json` |
| RTL simulation traces on recorded ECoG samples (Decoder scene) | chip repo's recorded traces; samples derived from DANDI 000019 | CC-BY-4.0 per `chip/docs/ML_EVALUATION.md`; **exact attribution wording unconfirmed** | `public/artifacts/rtl_trace*.json` |
| Verification results of 31 Verilog suites | chip repo's `verification.json` (2026-10-27) | **reported, not re-run** here (no simulator invoked) | `public/artifacts/verification.json` |

### 3.2 Models in the app (all computed, all labelled as models)

| Model | Basis | Code | Notes |
|---|---|---|---|
| Hodgkin–Huxley neuron (Neurons scene) | Hodgkin & Huxley 1952 | `src/neuro/` | integrator made 4th-order at current-step edges (spikes moved 1.7 µs; `docs/NEUROVERSE.md` §7) |
| Signal chain (Signal scene): 1/distance spike decay, templates, white noise, ideal ADC, one channel | teaching model | `src/journey/` | digital stage uses the RTL-checked `stepCore`/`stepFeature` from `src/lab/` |
| Experiment scene: motor model (24 units, three near each of 8 contacts; cosine direction tuning + speed term) and visual model; 8 stages; decoder lab with 5 decoders (`linear`, `mlp8`, `kalman`, `wiener5`, `mlp32`) | Georgopoulos 1982; Moran & Schwartz 1999; Wu 2006 (Kalman) | `src/experiment/model/` (run in the Web Worker `src/experiment/sim.worker.ts`; decoders in `model/decoders.ts`) | the full waveform→AFE→ADC→detector chain lives here |
| Five-cell leaky integrate-and-fire circuit (world, timing experiment) | Gerstner, Kistler, Naud & Paninski, *Neuronal Dynamics* §1.3–1.4 (sections read) | `src/world/model/lif.ts`, `circuits.ts` | parameters chosen for the toy; refractory rule added and stated |
| Observation model for contacts P1/P2 | declared 1/distance generator, fixed waveform, white noise | `src/world/model/journey.ts`, `observe.ts` | not a volume-conductor model; LFPy (Lindén et al. 2014) cited for why a forward model needs more |
| Decoder pilot population: 24 tuned units at 8 contacts, decoders `linear`, `kalman`, `mlp8` | **feature-level surrogate** of the Experiment scene's motor chain | `src/world/model/pilot.ts` (runs in `pilot.worker.ts`) | **bypasses waveform synthesis, AFE, ADC, band-pass, CAR and sample-by-sample detector** — stated in-game |
| Membrane pulse at the neuron (First contact) | the Hodgkin–Huxley model above, given one 1 ms pulse of 2–16 µA/cm² | `src/world/model/lessons.ts` → `src/neuro/model/hh.ts` (unchanged) | **one point; not a model of the reconstructed neuron it is shown beside**; fires from 7 µA/cm² on the game's steps; "all-or-nothing" is approximate (peak +35 → +39 mV over more than twice the current) |
| The invisible spike at the converter (First contact) | ideal gain × the studio's ideal 12-bit quantiser over ±1 V on one 40 µV spike | `src/world/model/lessons.ts` → `experiment/model/dsp.ts`, `template.ts` (unchanged) | **not part of the live decoder task**; arithmetic of amplitude and resolution only (no filter, no amplifier noise); gain 1 → every code equal; 500 → 41 steps; 50 000 → rail |

Model inventory with classes, units, assumptions, omissions and sources: `src/world/manifest.ts` (shown in-app under
"What is this?").

### 3.3 Bibliography

`src/science/sources.ts` holds **53 sources**, each with a reading level shown in-app. Topics: anatomy/atlases
(Desikan 2006, Penfield & Boldrey 1937, Geyer 1996/1999, Rademacher 2001, Yousry 1997, Gordon 2023, Amunts 2020,
Malikovic 2016), intracortical BCI (Hochberg 2006/2012, Collinger 2013, Willett 2021/2023, Flesher 2016, Gilja 2012,
Musk/Neuralink 2019), recording and electronics (Buzsáki 2012, Henze 2000, Maynard 1997, Jun 2017, Harrison 2003/2008,
Shannon 1949, Quiroga 2004, Christie 2015, Ludwig 2009, Perge 2013), decoding (Georgopoulos 1982, Moran & Schwartz 1999,
Wu 2006, Glaser 2020, Crone 1998), vision (Malach 1995, Grill-Spector 2001, Larsson & Heeger 2006, Wandell 2007, Kay
2008, Miller 2016, Manning 2009, Ray & Maunsell 2011, Brindley 1968, Beauchamp 2020, Fernández 2021), other regions
(Scoville & Milner 1957, Alexander 1986, Gazzaniga 2000, LeDoux 2000), Kandel *Principles of Neural Science* 6th ed.,
and the chip repo's own documents.

**Reading levels (be exact about these):** see `docs/SOURCE_AUDIT.md`. Of the first 27 cited articles: abstract read in
full 13, key sentences 7, **no abstract available 7** (statements citing those, and Kandel, were written from prior
knowledge and are **not checked against text**). The BCI experiment's dossiers were written from abstracts. DOIs
verified against Crossref (`npm run check:sources`; 49 DOIs at the BCI-experiment build). **No full texts retrieved;
no page numbers cited anywhere. No neuroscientist has reviewed any of it.** Abstracts live in git-ignored
`corpus/private/` and must never be shipped.

### 3.4 Design reading (for the game)

Seven design books are PDFs in `~/Downloads`: Swink *Game Feel*, Schell *The Art of Game Design*, Fullerton *Game
Design Workshop*, Totten *An Architectural Approach to Level Design*, LaViola et al. *3D User Interfaces*, Adams &
Dormans *Game Mechanics*, Ware *Information Visualization*; plus the NASA SE Handbook. **Read by keyword into specific
passages only** — exact passages and what each changed: `docs/MISSION01.md` §8. Munzner, Ecological Interface Design
and the NASA handbook were **not opened**. How to read the PDFs here: no poppler/pypdf is installed and the Read tool
cannot render them, but `mdimport -t -d3 <file.pdf>` prints the extracted text locally (`kMDItemTextContent`).

For "First contact" one more book in `~/Downloads` was read the same way: Lowe & Ploetzner (eds.), *Learning from
Dynamic Visualization* (2017), ch. 1 (Lowe & Boucheix, the Composition Approach) — the passages on event units,
relation sets and piecemeal extraction: `docs/FIRST_CONTACT.md` §7. Totten and LaViola were **not** re-opened then.

---

## 4 · Software architecture

**Stack** (exact pins in `package.json`): React 18.3.1, TypeScript 5.6.3, Vite 5.4.9, three 0.169.0,
@react-three/fiber 8.17.10, @react-three/drei 9.114.0, zustand 4.5.5, @xyflow/react 12.3.2, meshoptimizer 0.22.0;
dev: playwright-core 1.56.1 (drives the system Chrome; no browser download). Node ≥ 22.13 (needs `node:sqlite`);
the default `node` is Homebrew v26; earlier sessions used `export PATH="$HOME/.local/opt/node-v24.22.0-darwin-arm64/bin:$PATH"`.
Unit tests run TypeScript directly via `node --test` (type stripping) — **pure modules import with `.ts` extensions.**

**Routing** (`src/shell/shellStore.ts`, `Root.tsx`): hash `#/<workspace>` with workspaces `world`, `brain` (default
for an empty hash), `experiment`, `interface` (Neurons), `signal`, `chip`, `decoder`, `research`; each lazy-loaded.
Inside the world (`src/world/WorldWorkspace.tsx`): `#/world` = Mission 01, `#/world/free` = free exploration,
`#/world/dev` = the three prototypes. Switching between `#/world` and `#/world/free` **reloads the page** (the mode,
`MISSION_MODE`, is decided at load so each keeps its own save).

**Three layers:**
1. **Original chip studio** (protected, §2.7): System › Package › Die › Circuit › Gates › Layout, signal lab,
   lessons — reachable under "Our chip → Open the full chip studio".
2. **Studio scenes** (new, 2026-11-17/19): `src/atlas` (brain stage, tissue shader, picking, finder),
   `src/experiment` (BCI experiment + decoder lab), `src/neuro` (Neurons/HH), `src/journey` (signal chain),
   `src/chipmap` (source-traced chip map), `src/decoder` (RTL-trace stepping), `src/research` (search UI),
   `src/kit` (timeline, transport, detail levels, predict tasks), `src/shell`, `src/science` (sources, citations,
   evidence labels). New stylesheets are wrapped in `@scope` so they cannot restyle the original studio.
3. **The world / game** (`src/world/`, ~10.5k lines), described next.

**World architecture — principles that must hold:**
- **Pure science lives in `src/world/model/`** (no DOM, no three.js; unit-tested). UI and 3D read from it.
- **Models change only through logged commands** (replayable, exportable); navigation is never an input to a model.
- **The controller** (`controller.ts`): `controller.s` is the craft and `controller.cam` the camera when
  `controller.embodied` (the world); in the prototypes `s` is the camera. Movement arithmetic in `flight.ts` (pure).
- **Game controller:** `gamepad.ts` (pure: standard mapping, radial dead zone 0.16, `PAD_HELP` — a unit test fails if
  a button has no stated use) + `journey/pad.ts` (per-frame loop). **A controller is not a second input path:**
  `pad.ts` may only call `controller.setPad`, `aimDown/aimUp`, `controller.act(...)` and the journey's own actions.
- **Picking is a registry** (`pickRegistry.ts`): whatever draws something pointable registers stand-ins under a key
  and removes them on unmount. Keys starting `bay-` belong to the bay scene. `allBodies(of?)` filters by scope.
- **Shared per-frame state** in `runtime.ts` (plain mutable arrays); discrete UI state in zustand stores
  (`worldStore.ts`, `journey/journeyStore.ts`, `mission/mission.ts`).
- **Decoder pilot runs in a Web Worker** (`pilotHost.ts` ↔ `pilot.worker.ts`; ops `new`, `rig`, `test`, …);
  `journey/decoderTask.ts` is the in-world task (snapshots → `task.onSnap` → mission feed).
- **Two models in the tissue, never joined:** the five-cell circuit and the 24-unit population. **P1/P2 never feed the
  decoder;** the array's 8 contacts belong to the population. The **model boundary** is a ring at z = −170 µm
  (±30 hysteresis); crossing it switches station and shows "Nothing computed in the five-cell circuit feeds it."
- **Scene numbering:** circuit cells 0–4, the 24 units 5–28, the reconstructed neuron 29; `rt.site[0]` = P1,
  `rt.site[1…8]` = array, `rt.site[9]` = P2.

**Wayfinding layer** (`src/world/model/places.ts` pure + `src/world/nav/`) — added by "First contact":
- **Destinations** `DESTS` (4 in the bay `hq-*`, 1 on the brain `brain-motor`, 6 in the tissue `cx-arrival`,
  `cx-neuron`, `cx-circuit`, `cx-population`, `cx-recording`, `cx-exit`), each with `at` (its beacon), `view` (where a
  route ends and direct travel puts the craft), `reach`, a purpose and one action. **Districts** of the tissue follow
  z: `districtAt(pos)`; `reachedAt(place, pos)` = inside a destination's reach *and* in its district.
- **Routes** `routeTo(place, from, dest)`: in the tissue through a small graph of the destinations' viewpoints and
  the middle of the boundary ring; corners already passed are dropped. `legTowards` names the first leg of a trip to
  another place. **Gates:** `ARRIVAL_GATE` (back to the brain), `EXIT_GATE` (the uplink, straight to the bay),
  detected by `passedGate` in `Journey.tsx`'s frame — only for a craft flown by the player.
- `nav/nav.ts`: `useNav` (target, `auto` = follows the mission's step, `guide`, `discovered`, the list) and
  `navFrame` (recomputes the route 5 ×/s; `navRt` is what the scene reads). `nav/NavScene.tsx` draws beacons and the
  arrowhead route inside both canvases; `nav/NavHud.tsx` the destination chip, local map, list and arrival banner;
  `nav/Focus.tsx` sets `rt.quiet[]` / `rt.quietAll` (context fading — one term in `fieldMaterial.ts`).
- **Guidance is navigation only:** no model reads the craft's position, the route or what was found, and the route
  must stay visibly unlike anything biological (one cool white-cyan, flat arrowheads; said in the map's key, the
  controls panel and the manifest).
- **Audio** `src/world/audio/` (`score.ts` pure, `engine.ts` Web Audio): `audio.unlock()` in a gesture,
  `audio.setScene('bay'|'brain'|'cortex'|'pilot')`, `audio.sfx(name)`, `audio.setPrefs`. Atmosphere, never data.

**Mission 01 layer** (`src/world/mission/` + `src/world/model/mission.ts`):
- **Places:** `'bay' | 'brain' | 'entering' | 'cortex' | 'leaving'`. Two R3F canvases (`mission/Bay.tsx` `BayStage`,
  `journey/CortexStage.tsx`) are mounted in `.jc-stage` divs; only one `Driver` (`WorldCanvas.tsx`) is attached to the
  controller at a time. Ways between them: `toBrain`, `toBay`, `enter`, `leave`, `uplink` (tissue → bay), and
  `travel(dest)` (direct travel through whatever lies between) — all in `journey/Journey.tsx`.
- **The rig:** `PilotRig { nearUm 25–200, threshK 3–7 }`, steps 15 µm / 0.5. Spike size at a contact
  = 120 µV × 30 µm ÷ (d₀ + near − 45 µm). `setRig` acts at once; decoders are stale until calibrated
  (`session.current`).
- **Reach test** `reachTest(seed = 2026, targets = 8)`: scripted operator, 6 s timeout, its own decoder state and
  noise stream, deterministic, not a session command. **Baseline** `{nearUm 150, threshK 4.5}` + linear = **3 of 8**,
  fingerprint **`f82eebf2`**. Pass = **≥ 7 of 8**, however reached.
- **Steps** (chapters 1–8) `see, enter, neuron, one, timing, record, chain, array, calibrate, link, pilot` + drill
  `fault, recover`, ticked by sticky `Facts` (any order; drills only after `pilot`). Each `Step` has `dest` (where the
  route goes), `why`, `more`; `hintFor` (what to do) and `explainFor` (the idea). `neuron, one, timing, record` are
  `skippable` once done in any play-through (`hbci.world.mastery.v1`). `missionDone = link && pilot`.
- **One interaction rule:** *what is selected says what the d-pad changes and what A does* — `adjustFor(sel)` and
  `useFor(sel)` in `mission/mission.ts`. New uses: the reconstructed neuron (pulse amplitude · send the pulse), input
  cells A/B (their time · switch off/on until `timing` is done), any circuit cell (put contact P1/P2 beside it), the
  converter block (gain of the invisible-spike experiment), the bay's chip stand (the workbench menu).
  A = answer the open card / use the selected thing when the centre mark is on it, else select. Keyboard: Enter, `[` `]`.
- **The assistant** is authored rules over a model's numbers (`firstLook`, `explainTest`, `hintFor`, `explainFor`,
  and the sentences in `sendPulse` / `switchInput` / `sayTiming`) — not a language model. `firstLook` deliberately
  describes the first failed test without terms that have not been introduced yet.
- **Debug handles:** `window.__mission` (store, feed, facts, sync, test, calibrate, drill, restart, adjustFor, useFor,
  sendPulse, switchInput, placeBeside, adcNow, skip) and `window.__nav` (store, rt, dests).

**Saved state (browser `localStorage` only):** `hbci.world.mission.v2` (mission; reads a `v1` record once and carries
over the steps that kept their meaning), `hbci.world.mastery.v1` (steps done in any play-through), `hbci.world.nav.v1`
(places found, route on/off), `hbci.world.audio.v1` (volumes, mute), `hbci.world.m01.journey.v2`
(mission's craft pose, experiment, contacts), `hbci.world.journey.v2` (free exploration). Bump the version and extend
`readSaved` (`model/saved.ts`) rather than changing a shape in place. After a reload the mission re-measures the
baseline, then restores rig, decoder and fault and refits — numbers can differ slightly from before the reload.

**Search service** (`server/`): a Vite plugin serving SQLite FTS5/BM25 keyword search on 127.0.0.1 only (dev and
preview servers). Index `corpus/index.sqlite` is git-ignored — a fresh clone needs `npm run corpus:build`. No language
model, no embeddings, nothing generated.

**Asset/data tools** (`tools/`): `atlas/` (atlas bodies, continuous specimen surface, slice volumes; needs the
git-ignored `reference/` clones), `chip/` (hierarchy from RTL), `corpus/` (index, abstracts), `morph/` (H01 exemplar).
`scripts/`: model-versus-RTL checks and Crossref source check.

---

## 5 · Completed functionality (in build order)

| Date | Branch | What it added | Record |
|---|---|---|---|
| 11-17 | `feature/brain-atlas-studio` | Import of the chip studio; real 3D atlas brain with hover/search/select/isolate; region cards with citations; illustrative electrode + signal-chain lesson with computed traces; source-traced chip map (file:line); local research search; 29-step e2e | `docs/HANDOVER.md` §1–8 |
| 11-19 | `feature/cinematic-rebuild` | One continuous MRI-derived surface + tissue shader on a dark stage; finder (⌘K); real MRI on the cut; 3D Neurons scene (HH); Decoder scene stepping the RTL trace per clock; predict-then-check tasks | `docs/CINEMATIC_REBUILD.md` |
| 11-19 | `feature/bci-experiment` | "Add BCI" on the atlas surface; five-part region briefs (precentral, lateral occipital written in full); Experiment scene (8 stages, 3 synchronised views, trace-back); Decoder lab (5 decoders, held-out) | `docs/BCI_EXPERIMENT.md` |
| 11-25 | `feature/neuroverse-toys` (local) | Three prototypes at `#/world/dev`: A Instrument flight, B Time workshop, C Decoder pilot | `docs/NEUROVERSE.md` |
| 11-25 | `feature/neuroverse-world` | Integrated world: whole brain → dive into left precentral gyrus → flyable block; timing experiment; decoder task; one controller | `docs/WORLD.md` |
| 11-25/26 | `feature/neuroverse-embodied` | Player is a craft (follow / first person `V` / inspect); point at whole neurons; one real H01 neuron; contacts P1/P2 placed and moved with undo/redo and versioned save; **game controller** (`9ddbc8b`) — the owner connected a real one in the app's pane and reported "it works" | `docs/EMBODIED.md` (§3b controller) |
| 11-30 | `feature/neuroverse-first-contact` (`e7e4d40`, pushed) | **Mission 01 reorganised as "First contact"**: named destinations with beacons, an illuminated route, a local map, a destinations list with direct travel, two gates (arrival, uplink); the brain as a labelled map with one entrance; the bay as a headquarters with a workbench menu and a log; eight chapters with why / hint / explain; two small experiments on existing models (neuron pulse, invisible spike); context fading; procedural music | `docs/FIRST_CONTACT.md`, `docs/AUDIO.md` |
| 11-26 | `feature/neuroverse-mission01` | **Mission 01 ("Restore movement")** at `#/world`: research bay (arm, reach-test board, decoder console, brain under glass, chip stand, launch pad), objectives in six acts, rig + calibration + reach test, signal-chain stations (bypassed stages shown as such), the arm driven only by the decoder, three fault drills, mission HUD (Observe / Understand / Inspect), optional tones; free exploration kept at `#/world/free` | `docs/MISSION01.md` |

---

## 6 · Current development progress

**Mission 01 "First contact" — built and verified by code; not played by a person; committed and pushed (`e7e4d40`), no pull request.**

What a play-through computes (each is a model's own result; `docs/FIRST_CONTACT.md` §3–4, `docs/MISSION01.md` §2):

| Chapter | What the player does | What the model returns |
|---|---|---|
| 1 | watches the baseline | reach test 3 of 8, fingerprint `f82eebf2` |
| 3 | pulse of 4 µA/cm², then stronger | no spike (peak −61.7 mV); fires from 7 µA/cm² (peak +35.0 mV) |
| 4 | input B off, then on, then earlier | one input lifts T 10.0 mV of the 16 it needs; both at 12 ms apart: 0.7 mV short; T fires when they are ≤ 10 ms apart |
| 5 | P1 beside T, P2 beside another cell | T's spike differs between them by the declared 1/distance rule |
| 6 | gain × 1 … × 50 000 at the converter | invisible (1 code) · coarse · resolved (41 steps at × 500) · saturated |
| 7 | array 150 → 75 µm, calibrate, test | 8 of 8, 1.56 s per reach, on the same targets |
| 8 | takes the arm | endpoint step = decoded velocity, to within 1e-5 per bin |

The measured consequences of rig and decoder choices under the three fault drills are unchanged (`docs/MISSION01.md` §2).

Verification on this code (2026-11-30):

| Check | Result |
|---|---|
| `npx tsc --noEmit -p .` | clean |
| `npm test` | **201 / 201** (24 files; new: `world-places` 8, `world-lessons` 3, `world-audio` 10, 2 added to `world-mission`) |
| `npm run check:rtl` | **not re-run** (no code it checks was touched) |
| `tests/e2e/mission.mjs` (prod build, headless Chrome, simulated controller; results recomputed independently in Node) | **23 / 23**, no console errors |
| `tests/e2e/world.mjs` (free exploration at `#/world/free`) | **32 / 32** |
| `tests/e2e/neuroverse.mjs` (prototypes) | **29 / 29** |
| Classic walkthrough (27) and experiment (17) suites | **not re-run** (they load nothing from `src/world/`) |
| Frame times (`tests/e2e/mission-perf.mjs`, headless Chrome on this machine) | median 16.7 ms at both 1440 × 900 @ DPR 1 and **721 × 1324 @ DPR 2** (95th ≤ 17.5, worst ≤ 18.4), bay and tissue; main thread ≈ 1 ms; detail level not lowered (Apple M5 Ultra; `docs/evidence/first-contact/performance.txt`) |
| HUD coverage (objective, result, context strip, destination chip, local map) | 16 % of 1440 × 900; 22 % of 721 × 1324 — inside the view and off each other |
| Music | score tests + level measurement on an offline render (`docs/AUDIO.md`): peaks −17 to −20.5 dBFS at default volume. **Not listened to.** |
| Continuous walkthrough | `docs/evidence/mission/video/mission-walkthrough.mp4`, 6 min 22 s, 47.8 MB — a script with a simulated controller, not a person (it shows jumps where it places the craft exactly) |

**Not established:** that it is understandable, enjoyable or teaches anything; how the new controller actions feel on a
physical controller; how the music sounds; frame times on the owner's pane or a real display; biological validity.

---

## 7 · Outstanding problems, bugs and limits

**Mission 01 "First contact"** (`docs/FIRST_CONTACT.md` §9; the limits of `docs/MISSION01.md` §10 still hold)
- **Not played by a person.** Whether the confusion the owner reported is gone is unknown until they play it.
- Nothing new (the destinations list on View, the gates, the pulse, input switching, contact-beside-a-cell, the gain,
  d-pad ↑ = explain) has been tried on a **physical controller** by the agent. **View's tap changed meaning** (it
  opens the list; it used to jump to the other place) — the owner should be told.
- **Nobody has listened to the music.** A browser does not count a controller button as the gesture that lets sound
  start: a controller-only player hears nothing until a key press or click (said in the Sound panel).
- The whole brain is orbited, not flown: the craft is not drawn on it. Labels sit at one exposed point per region and
  hide when that side faces away; they are not occlusion-tested against folds.
- Only one region has an entrance. The others are named and described (where a source-backed card exists) and say
  they are anatomy only.
- Close-range morphology is unchanged; this build changed what is lit, not the shapes.
- The log, "skip — I know this", the audio panel and the opening card's Destinations / Workbench buttons need the
  pointer or keyboard (everything the mission requires is on the controller).
- Direct travel between places shows the same transition screens as flying would.
- A saved record of the earlier mission is read once: steps that kept their meaning stay done, the new ones (the
  neuron, one input) are open — so a returning player may see chapter 3 as the present step with later ones ticked.
- The Hud's Inspect card for an input cell shows 0 ms for an input that is switched off (cosmetic).

**Earlier mission limits that still apply**
- The 8–12 minute session length is a design intent, untimed.
- Frame times on the owner's pane (≈ 3.5× the measured pixels) unmeasured.
- Results after a reload can differ slightly (decoders are refitted; calibration draws restart).
- Drill outcomes depend on the calibration's random draw; the table is for the game's own command order.
- AFE and ADC cannot be changed in the mission (bypassed in the running task — the card says so; the full chain is
  the Experiment scene).
- The bay is modest procedural geometry; no mannequin; the arm is rigid beyond two joints (a pointing hand).
- The tissue and whole-brain rendering are unchanged from the embodied build (no visual refinement pass yet).
- No cost of moving the array is modelled (the game says so).

**Free exploration / embodied build** (`docs/EMBODIED.md` §9)
- The craft passes through tissue (no collision; only the camera avoids cell bodies).
- A contact near T hears nothing until T fires; a player who places contacts first sees two flat noise traces.
- Contact drag arrows grab generously (~20 px) and win while a contact is selected; a look-drag starting there moves
  the contact (undoable, but surprising).
- In free exploration the controller cannot change the circuit's causes, undo, or use the dock.
- Captured mouse look was **refused in the Claude app's browser pane** (drag-to-look works); Chrome grants it. In a
  Playwright-launched window that is not the active window, Chrome refuses pointer lock (`WrongDocumentError`).
- Not built: touch, collision, more than two contacts, named layouts, a second reconstructed cell, button remapping.

**Studio-wide** (`docs/HANDOVER.md` §6, `docs/BCI_EXPERIMENT.md` §8)
- No neuroscientist review; 7 cited statements + Kandel written from prior knowledge, unchecked.
- "Precentral gyrus" is a landmark label, not cytoarchitectonic M1 (the app says so).
- Atlas licence: research use only; commercial use needs counsel. DANDI 000019 attribution wording unconfirmed.
- 31 Verilog suites reported, not re-run. The on-chip decoder is not run on lesson data.
- Experiment scene: all simulated; simulated user is a rule; no stimulation anywhere (by design).
- Home JS is one 1.1 MB chunk; `npm install` reports advisories in the existing dependency set (left as is).
- No screen-reader session or contrast audit; no physical phone or low-end GPU tested.
- The corpus cannot ingest PDFs (no extractor installed).

**Documentation drift (known):** `docs/WORLD.md` and `docs/HANDOVER.md` §0 say `feature/neuroverse-world` is "not
pushed" — it was pushed with PR #2 later. Status lines in older records are as of their writing; §11 here is current.

**Engineering gotchas**
- `npm run check:rtl` rewrites `public/artifacts/studio_checks.json` — `git checkout -- public/artifacts/studio_checks.json`
  afterwards unless you mean to update it.
- e2e suites rewrite their evidence folders (e.g. the prototype suite re-captures `docs/evidence/neuroverse/screens`);
  restore with `git checkout --` if the run was only a check.
- **Never run two e2e suites at once** — they share ports: experiment, mission and record use **5196**; walkthrough
  and neuroverse **5197**; world and perf **5198**; mission-walkthrough and world-perf **5193**; world-walkthrough 5194;
  neuroverse-walkthrough 5195; neuroverse-perf 5199; mission-perf 5192. Do not rebuild `dist/` while a suite runs.
- Long runs exceed a 600 s background-job limit in the agent harness: run in background and wait on a marker file.
- Pointer capture cannot be granted in headless Chrome; suites simulate it and say so.

---

## 8 · Important technical and design decisions (and why)

1. **Stay in `bci_studio`** (owner, 2026-11-18); the chip repo stays the RTL's home and is snapshotted into `chip/`.
2. **Atlas = SPL/NAC** (real per-voxel labels, one subject, permissive-enough licence) — `docs/DECISION_ATLAS_FOUNDATION.md`.
3. **Evidence labels everywhere:** measured / synthetic / schematic / conceptual; "validated model" is never used.
4. **Keyword retrieval, no generated answers** — nothing measured shows semantic retrieval would beat it.
5. **Science in pure, unit-tested modules; models change only by logged commands;** replay and export are exact.
6. **Two models in the tissue are never joined;** the boundary is a place and a sentence. P1/P2 never feed the decoder.
7. **The decoder pilot is a feature-level surrogate** (fast enough for real-time play); the bypass is shown, not hidden.
8. **The prototype comparison (spec stage 3) was superseded by the owner** (2026-11-25): build and let them judge by
   playing rather than wait for a formal playtest.
9. **Mission design** (Swink, Schell, Fullerton, Totten, LaViola, Adams & Dormans, Ware passages — `docs/MISSION01.md` §8):
   steps ticked by facts not button order; one ultimate goal (7 of 8) with several real routes and later consequences;
   one result card per place; landmarks/paths/nodes/districts/boundary in the tissue; the destination visible from
   arrival; flight feel left unchanged (owner likes it) — only polish (wake, scan line, tones) added.
10. **Same targets, same noise for every test** so set-ups compare on identical trials; a declared failing start.
11. **Mission and free exploration keep separate saves**, so the mission cannot damage the owner's earlier record.
12. **Stacked pull requests** (each against its parent) so each diff shows one build — the base choice was the agent's.
13. **Controller work committed alone** (`9ddbc8b`, exactly the state the owner confirmed) before the mission commit.
14. **"First contact" reorganises; it does not add systems** (owner, 2026-11-30). The only new computations are two
    direct calls of existing models (a pulse into Hodgkin–Huxley; one spike through the existing quantiser).
15. **Places are a pure model** (`model/places.ts`) and **guidance is navigation only**: no model reads it; the route
    has one colour used by nothing else and is said, wherever it appears, not to be anatomy.
16. **The route follows the mission's step by default and the player's choice when they make one**; it is recomputed
    from the craft, so free flight never breaks it. Direct travel is for places already found.
17. **The tissue is laid out along one axis in the order a signal is followed**, so "further along" always means
    "later in the chain", and the way out (the uplink gate) is where the information leaves.
18. **Context fading instead of removal**: what does not belong to the present place is drawn fainter, never deleted;
    the circuit's cells are introduced a few at a time (Lowe & Boucheix's relation sets).
19. **One focused trace per place; the multi-trace dock no longer opens by itself** in the mission.
20. **The first failed test is described without the chain's vocabulary** (`firstLook`), because its meaning has not
    been established yet; the diagnosis in those terms comes once the player has been along the rail.
21. **The membrane model is shown beside the reconstructed neuron, not attached to it** — labelled "one point · not
    this cell" on the card; the manifest and the mission notes say the same.
22. **Music is original procedural synthesis**, so no asset or licence is involved. The CC0 tracks the owner named
    were looked up (both pages list CC0 only) and **not downloaded** — downloads need a go-ahead.
23. **Save formats were versioned, not changed in place**: mission `v2` with a one-time read of `v1`.

---

## 9 · Prioritised next steps

1. **Owner plays "First contact"** in the browser pane with their controller (`npm run dev` → `#/world`; press a key
   or click once so that sound can start; press a controller button so the page sees it). Ask only what they noticed:
   could they always tell where to go and why? Turn their report into concrete fixes. Do not pre-empt it with redesign.
2. **Pull request only when asked.** The build (`e7e4d40`) is on GitHub on `feature/neuroverse-first-contact`; no pull
   request exists. Opening one (it would stack on #4), and every later push, each need their own go-ahead (§2.2).
3. **Fix what that play reveals**, keeping the flight feel. After each change: `npm test`, `tests/e2e/mission.mjs`,
   and a look at 721 × 1324 as well as 1440 × 900.
4. **Listen to the music** (owner): too loud, too quiet, too present, wrong mood? Levels and character are one file
   each (`audio/engine.ts`, `audio/score.ts`). If they prefer a recorded track, the two CC0 ones are looked up
   (`docs/AUDIO.md`) and need only a go-ahead to download.
5. **Measure frame times on the owner's pane** (a headed run of `tests/e2e/mission-perf.mjs`, or the in-game recorder).
6. **Likely next refinements, in order of value for clarity** (none started): draw the craft on the whole brain and
   let it fly around it; a second pass on close-range morphology at the neuron (dendrite / soma / axon named in
   place); the population place made active (units lighting with a slowly turning intention); a predict-then-check
   card with a controller answer where the game now only invites a prediction in words.
7. **Then, and only then, the next chapter of the long campaign** — the owner's list: neural signals → biological
   computation → population coding → recording → electronic acquisition → decoding → encoding and feedback →
   integrated architectures. The first candidate that reuses what exists is **electronic signal acquisition made
   playable** (the full waveform chain's gain, filter and converter with computed consequences), because the
   invisible-spike experiment already points at it. One at a time, as a place with a route — not a new laboratory.
8. **Roadmap kept, not scheduled** (owner, 2026-11-30): semiconductor and analogue construction, advanced decoders,
   information theory and telemetry, closed-loop control, electrode materials, neuromorphic and photonic computing,
   acoustic / optical / biohybrid interfaces, research strategy, an AI research companion.
9. **Owner decisions pending:** merge order of the PR stack (§11) — nothing is merged into `main`; whether
   `feature/cinematic-rebuild` replaces or stacks on PR #1; DANDI attribution wording; whether to download a public
   electrophysiology dataset for a real-data decoder benchmark (needs go-ahead + licence review).
10. **Scientific hardening** (spec stage 5): expert review of region cards, lesson text, the new "why" and "explain"
    texts and model statements; replace prior-knowledge statements with text-checked ones.

---

## 10 · Files and their purposes

**Top level:** `README.md` (run, test, scenes, layout) · `PROJECT_STATE.md` (this) · `CLAUDE.md` (pointer + rules for
agents) · `THIRD_PARTY_NOTICES.md` · `index.html` · `vite.config.ts` (127.0.0.1 binding, search plugin,
`dedupe: ['three']`, chip snapshot paths) · `package.json` (scripts §12).

**Records (`docs/`):** `FIRST_CONTACT.md` (current build) · `AUDIO.md` (its music) · `MISSION01.md` (the mission before it: rig, reach test, drills) · `EMBODIED.md` (craft, picking, H01, contacts, controller §3b) ·
`WORLD.md` (integrated world, input ownership, time rules) · `NEUROVERSE.md` + `NEUROVERSE_PLAYTEST.md` (prototypes) ·
`BCI_EXPERIMENT.md` · `CINEMATIC_REBUILD.md` · `HANDOVER.md` (chronological handover, newest first) ·
`DECISION_ATLAS_FOUNDATION.md` · `ATLAS_PROVENANCE.md` · `LICENCES.md` · `SOURCE_AUDIT.md` ·
`docs/evidence/<build>/` (test reports, screens, performance, recordings).

**World code (`src/world/`):**

| File | Purpose |
|---|---|
| `WorldWorkspace.tsx` | `#/world` / `#/world/free` / `#/world/dev` routing; reload on mission ↔ free |
| `WorldCanvas.tsx` | R3F canvas + `Driver` (`on`, `scope`) that attaches a scene to the controller |
| `controller.ts`, `flight.ts`, `bindings.ts` | input → movement (craft and camera); pure flight arithmetic; key bindings |
| `gamepad.ts`, `journey/pad.ts` | game controller: pure mapping/dead zone/`PAD_HELP`; per-frame loop |
| `pickRegistry.ts`, `Craft.tsx`, `morph.ts`, `fieldMaterial.ts` | pointable registry; the craft (wake, scan line); generated cell shapes; tissue shader |
| `runtime.ts`, `worldStore.ts`, `perf.ts`, `manifest.ts` | per-frame shared arrays; discrete UI state; frame-time recorder; model/asset inventory |
| `pilotHost.ts`, `pilot.worker.ts` | decoder pilot session in a worker |
| `model/lif.ts`, `circuits.ts`, `layout.ts`, `journey.ts`, `observe.ts` | LIF circuit, its parameters, block geometry, experiment logic, contact observation |
| `model/pilot.ts` | population, decoders (`linear`, `kalman`, `mlp8`), rig, reach test, command log, export/import |
| `model/mission.ts` | **mission rules (pure):** chapters, steps (with `dest`, `why`), facts, pass marks, drills, assistant sentences (`firstLook`, `explainTest`, `hintFor`, `explainFor`), chain readouts |
| `model/places.ts` | **wayfinding (pure):** destinations, districts, routes, gates, the local map's geometry |
| `model/lessons.ts` | **two small experiments (pure):** the pulse into the Hodgkin–Huxley model; one spike through an ideal gain and quantiser |
| `nav/nav.ts`, `NavScene.tsx`, `NavHud.tsx`, `Focus.tsx`, `nav.css` | the route and what was found; beacons and arrowheads in the scenes; destination chip, local map, list, arrival banner; context fading |
| `audio/score.ts`, `audio/engine.ts` | the generative score (pure) and its Web Audio engine + ten cues; atmosphere only |
| `model/saved.ts`, `fieldRun.ts`, `workshopRun.ts` | versioned saves; prototype runs |
| `journey/Journey.tsx` | the world's orchestrator: places, transitions, boundary, keys/pad actions, renders stages + HUD |
| `journey/BrainStage.tsx`, `brainLook.ts`, `CortexStage.tsx` | whole brain (relit atlas); the tissue block (hardware drawn at the rig's distance, stations) |
| `journey/Hud.tsx`, `Dock.tsx`, `journey.css` | HUD (mission mode hides most of it), dock, styles |
| `journey/circuitLab.ts`, `decoderTask.ts`, `exemplar.ts`, `journeyStore.ts` | timing experiment runtime; decoder task; H01 loader; place + saves |
| `mission/mission.ts` | mission store, facts, replay feed, commands (`testNow`, `calibrateNow`, drills), `adjustFor`/`useFor`, tones, `window.__mission` |
| `mission/Bay.tsx` | the research bay scene (room, specimen, arm with IK, board, console, chip stand, pad) |
| `mission/Stations.tsx` | arrival ring and uplink ring (gates), model-boundary ring (`BOUNDARY_Z = -170`), the 8 chain blocks |
| `mission/MissionHud.tsx`, `MissionNotes.tsx`, `mission.css` | objective (chapter, why, explain, hint, skip), result cards (overview, neuron pulse, circuit trace, stages, invisible spike), context strip, start / outcome / workbench / log cards, sound panel, brain prompt; "What is this?" notes |
| `toys/Flight.tsx`, `Workshop.tsx`, `Pilot.tsx` | the three prototypes (`#/world/dev`) |

**Tests:** `tests/*.test.ts` (24 files, 201 tests; `world-places`, `world-lessons`, `world-audio`, `world-mission`, `world-pilot`, `world-gamepad`, `world-embodied`,
`world-flight`, `world-journey`, `world-lif`, `world-manifest`, plus atlas/chip/corpus/experiment/HH/decoder/chain).
`tests/e2e/`: `mission.mjs` (23 steps), `mission-walkthrough.mjs` (recording), `mission-perf.mjs` (frame times at two sizes), `world.mjs` (32), `neuroverse.mjs` (29),
`walkthrough.mjs` (classic, 27), `experiment.mjs` (17), perf and recording scripts.

**Data:** `public/atlas/` (atlas + specimen + licence), `public/world/h01-exemplar.json`, `public/artifacts/` (chip
hierarchy, RTL traces, verification, `studio_checks.json`), `public/corpus/manifest.json`.
**Git-ignored, local only:** `reference/` (`spl-brain-atlas`, `brain-atlas` clones — needed only to rebuild the atlas;
one unit test skips without it), `corpus/index.sqlite`, `corpus/private/` (abstracts — never ship), `dist/`,
`tools/morph/.cache/`.

---

## 11 · Git, branches, worktrees and pull requests (as of 2026-11-30, after "First contact")

- **Checkout:** `~/bci_studio` on **`feature/neuroverse-first-contact`**, a new local branch cut from
  `feature/neuroverse-mission01` @ `62cc1ad` (the owner chose a new branch when asked). The whole "First contact" build is **one
  commit** on it, `e7e4d40`, made on 2026-11-30 at the owner's request, followed by a docs commit recording
  the push. The branch was **pushed to GitHub the same day at the owner's request** (plain push, no force) and tracks
  `origin/feature/neuroverse-first-contact`. **No pull request was opened.** `feature/neuroverse-mission01` is untouched.
- **One worktree** (no others).
- **`main` (`3ffe43b`) is still the initial commit. Nothing has been merged anywhere. Nothing is deployed.**

| Branch | Tip | On GitHub | Pull request |
|---|---|---|---|
| `main` | `3ffe43b` Initial commit | yes | — |
| `feature/brain-atlas-studio` | `df9ba12` | yes | **#1** → `main`, open |
| `feature/cinematic-rebuild` | `be65709` | yes | none |
| `feature/bci-experiment` | `c605e3f` | yes | none |
| `feature/neuroverse-toys` | `6b33806` | **branch not pushed** (its commit is on GitHub as an ancestor of `neuroverse-world`) | none |
| `feature/neuroverse-world` | `3786e0d` | yes | **#2** → `feature/bci-experiment`, open |
| `feature/neuroverse-embodied` | `9ddbc8b` (controller) on `058cad6` | yes | **#3** → `feature/neuroverse-world`, open (2 commits) |
| `feature/neuroverse-mission01` | `62cc1ad` (state docs) on `cdaaa04` (mission) | yes | **#4** → `feature/neuroverse-embodied`, open |
| `feature/neuroverse-first-contact` | `e7e4d40` ("First contact") on `62cc1ad`, then a docs commit recording the push | yes | none |

Linear stack: `main` ← brain-atlas-studio ← cinematic-rebuild ← bci-experiment ← neuroverse-toys ← neuroverse-world
← neuroverse-embodied ← neuroverse-mission01 ← neuroverse-first-contact (pushed, no PR). Merging any PR, or deciding the stack's order, is the owner's call.
The repository has **no CI checks**. Auto-fix monitoring for PR #4 was offered and declined (2026-11-30).

**Local-only ref:** `refs/snapshots/controller-2026-11-26` → `b16d360` (same tree as `9ddbc8b`; kept for safety; not
pushed; deletable only with the owner's permission).

---

## 12 · Run and test

```sh
cd ~/bci_studio
npm install                      # first time only
npm run corpus:build             # first time only: local search index (Research scene)
npm run dev                      # http://127.0.0.1:5180/#/world       Mission 01 — First contact
                                 # http://127.0.0.1:5180/#/world/free  free exploration
                                 # http://127.0.0.1:5180/#/world/dev   prototypes
                                 # http://127.0.0.1:5180/              classic studio (Brain scene)
npx tsc --noEmit -p .            # typecheck  (or npm run typecheck)
npm test                         # 201 unit tests
npm run check                    # typecheck + unit tests + model-versus-RTL checks (rewrites studio_checks.json)
npm run test:e2e:mission         # build + 23-step mission test (port 5196)
npm run build && node tests/e2e/mission-perf.mjs          # frame times at 1440×900 @1 and 721×1324 @2 (port 5192)
npm run test:e2e:world           # build + 32-step free-exploration test (port 5198)
npm run test:e2e:neuroverse      # build + 29-step prototype test (port 5197)
npm run build && node tests/e2e/mission-walkthrough.mjs   # one continuous recording (needs ffmpeg; /opt/homebrew/bin/ffmpeg)
```

In the Claude desktop app the dev server is the preview config **`bci-studio`** (port 5180).

---

## 13 · Glossary

- **Craft** — the player's neuroprobe vehicle (the "pearl craft"); records and touches nothing itself.
- **P1 / P2** — two recording contacts the player places in the circuit; observation model only.
- **Rig** — `nearUm` (array-to-nearest-unit distance) and `threshK` (threshold in noise σ).
- **Reach test** — 8 fixed targets, scripted operator, decoder moves the endpoint; fingerprint identifies the run.
- **Current** — decoders fitted for the present rig/fault (`session.current`).
- **Model boundary** — the ring between the circuit model and the population model (z = −170 µm).
- **Drill** — a fault (`lost` contacts, tuning `drift`, `noise` ×2.5) applied after the mission, judged by the reach test.
- **Bay / headquarters** — the research bay: a game staging room, not to scale with tissue; fiction, not a clinic.
  Four stations: arm and reach test, decoder lab, engineering workbench, brain map.
- **Destination** — a named place with a beacon, a purpose and one action (`model/places.ts`); **district** — the
  stretch of the tissue the craft is in; **route** — the guidance line of arrowheads (never anatomy).
- **Uplink gate** — the ring past the end of the rail: tissue → bay. **Arrival ring** — tissue → whole brain.
- **Chapter** — one of the mission's eight parts of the signal chain; a **step** is ticked by a fact.
- **Explain / hint** — the idea behind a step (`explainFor`) / what to do next (`hintFor`); both authored.
- **Membrane pulse** — the Hodgkin–Huxley point model given one pulse at the neuron; not a model of that cell.
- **Invisible spike** — one spike through an ideal gain and converter at the ADC block; not the live task.
- **Workbench** — the bay's menu into the studio's precise scenes (signal, experiment, decoder, chip, neuron).
- **Context fading** — tissue outside the present district drawn fainter (`rt.quiet`); nothing is removed.
