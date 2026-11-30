# PROJECT_STATE — Hamiltonian Interface BCI Studio / Hamiltonian Neuroverse

**Last updated:** 2026-11-30, by the engineering agent (Claude), at the owner's request, before starting a fresh session.
**Checked against:** branch `feature/neuroverse-mission01` @ `cdaaa04`, the working tree, `gh pr list`, and the
records in `docs/`. Facts below were looked up, not remembered. Where something is not known, it says so.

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
- **Current focus:** **Mission 01 — "Restore movement"** at `http://127.0.0.1:5180/#/world`. The player flies a small
  craft (keyboard/mouse or a game controller) from a research bay into the brain and into a block of illustrative
  cortex, and builds a simulated decoding link until a virtual arm passes a reach test (as found 3 of 8; pass mark
  7 of 8). Record: `docs/MISSION01.md`.
- **State:** built, committed, pushed, pull request #4 open (stacked). Typecheck clean, 178/178 unit tests, mission
  browser suite 22/22 with a *simulated* controller.
- **The biggest unknown:** **nobody has played Mission 01.** Whether it is enjoyable, teaches anything, or feels right
  on a real controller is untested. The owner's next act is to play it; the agent's next act is to respond to what
  they report (§9).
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

---

## 2 · The owner's standing rules (apply to every session)

Stated across the owner's build prompts (2026-11-17, -19, -25, -26) and corrections in conversation:

1. **One agent.** Do the engineering yourself: no subagents, agent teams, delegated AI work or second models.
   Ordinary tools (tests, scripts, browser automation, ffmpeg) are fine.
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

**Mission 01 layer** (`src/world/mission/` + `src/world/model/mission.ts`):
- **Places:** `'bay' | 'brain' | 'entering' | 'cortex' | 'leaving'`. Two R3F canvases (`mission/Bay.tsx` `BayStage`,
  `journey/CortexStage.tsx`) are mounted in `.jc-stage` divs; only one `Driver` (`WorldCanvas.tsx`) is attached to the
  controller at a time.
- **The rig:** `PilotRig { nearUm 25–200, threshK 3–7 }`, steps 15 µm / 0.5. Spike size at a contact
  = 120 µV × 30 µm ÷ (d₀ + near − 45 µm). `setRig` acts at once; decoders are stale until calibrated
  (`session.current`).
- **Reach test** `reachTest(seed = 2026, targets = 8)`: scripted operator, 6 s timeout, its own decoder state and
  noise stream, deterministic, not a session command. **Baseline** `{nearUm 150, threshK 4.5}` + linear = **3 of 8**,
  fingerprint **`f82eebf2`**. Pass = **≥ 7 of 8**, however reached.
- **Steps** `see, enter, identify, timing, record, array, chain, calibrate, link, pilot, fault, recover`, ticked by
  sticky `Facts` (any order; drills only after `pilot`). `missionDone = link && pilot`. Three drills: `lost`,
  `drift`, `noise`, each starting from the link refitted without fault.
- **One interaction rule:** *what is selected says what the d-pad changes and what A does* — `adjustFor(sel)` and
  `useFor(sel)` in `mission/mission.ts`. A = answer the open card / use the selected thing when the centre mark is on
  it, else select. Keyboard: Enter, `[` `]`.
- **The assistant** is authored rules over a test's numbers (`explainTest`, `hintFor`) — not a language model.
- **Debug handle:** `window.__mission = { store, feed, facts, sync, test, calibrate, drill, restart, adjustFor, useFor }`.

**Saved state (browser `localStorage` only):** `hbci.world.mission.v1` (mission), `hbci.world.m01.journey.v2`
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
| 11-26 | `feature/neuroverse-mission01` | **Mission 01** at `#/world`: research bay (arm, reach-test board, decoder console, brain under glass, chip stand, launch pad), objectives in six acts, rig + calibration + reach test, signal-chain stations (bypassed stages shown as such), the arm driven only by the decoder, three fault drills, mission HUD (Observe / Understand / Inspect), optional tones; free exploration kept at `#/world/free` | `docs/MISSION01.md` |

---

## 6 · Current development progress

**Mission 01 — built and verified by code; not played by a person.**

Measured consequences of choices (same 8 targets, same random numbers; full table `docs/MISSION01.md` §2):

| Set-up | Reach test | Later drills |
|---|---|---|
| As found: 150 µm, K 4.5, linear | 3 / 8 | — |
| 75 µm, K 4.5, recalibrated | 8 / 8, 1.56 s per reach | fails noise ×2.5 until moved to ≤ 45 µm |
| 45 µm | 8 / 8, 1.5 s | the only rig that recovers from noise (after recalibration) |
| 135 µm, K 3 (lower threshold instead of moving) | 8 / 8, 3.7 s | does not survive losing 3 contacts (1 → 6 / 8) |
| drift fault at 45–60 µm | linear 1 / 8; Kalman 8 / 3.1 | decoder choice matters under drift only |

Verification on the final mission build (2026-11-26; unit tests and typecheck re-run 2026-11-30 before committing):

| Check | Result |
|---|---|
| `npx tsc --noEmit -p .` | clean |
| `npm test` | **178 / 178** (21 files; 11 new in `tests/world-mission.test.ts`) |
| `npm run check:rtl` | 3 model-versus-RTL checks pass |
| `tests/e2e/mission.mjs` (prod build, headless Chrome, simulated controller; results recomputed independently in Node) | **22 / 22**, no console errors |
| `tests/e2e/world.mjs` (free exploration at `#/world/free`) | **32 / 32** |
| `tests/e2e/neuroverse.mjs` (prototypes) | **29 / 29** |
| Classic walkthrough (27) and experiment (17) suites | **not re-run** for the mission (they load nothing from `src/world/`) |
| Frame times, headless Chrome 1440 × 900 DPR 1 | tissue median 16.6 ms / p95 17.5 / worst 18.1; bay 16.7 / 17.4 / 17.8; main thread ≈ 1 ms; aim query 0.2 ms |
| HUD coverage | 10 % of 1440 × 900; 13 % of 721 × 1324 |
| Continuous walkthrough | `docs/evidence/mission/video/mission-walkthrough.mp4`, 5 min 9 s, 34 MB — a script, not a person (shows jumps where it places the craft exactly) |

**Not established:** enjoyment, learning, controller feel on this build, frame times on the owner's pane or any real
display, biological validity.

---

## 7 · Outstanding problems, bugs and limits

**Mission 01** (`docs/MISSION01.md` §10)
- Not played by a person; the 8–12 minute session length is a design intent, untimed.
- Nothing new (A to begin/use, d-pad values, drill selector) tried on a **physical controller** by the agent.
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
  neuroverse-walkthrough 5195; neuroverse-perf 5199. Do not rebuild `dist/` while a suite runs.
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

---

## 9 · Prioritised next steps

1. **Owner plays Mission 01** in the browser pane with their controller (`npm run dev` → `#/world`; press a button
   so the page sees the controller, then A). Ask only what they noticed; turn their report into concrete fixes.
   Do not pre-empt this with speculative redesign.
2. **Fix what that play reveals**, keeping the flight feel unless they say otherwise. Re-run `tests/e2e/mission.mjs`
   and the unit tests after each change; check at 721 × 1324 as well as 1440 × 900.
3. **Measure frame times at the owner's pane size and DPR 2** (and on a real display if possible); report the machine.
4. **Low-risk known fixes:** a hint when contacts are placed before T fires; tighten drag-arrow grab; give the
   controller the circuit's cause controls / undo in free exploration if the owner uses it.
5. **Visual depth of the tissue** (the stated next bottleneck in `docs/WORLD.md` §10): a shadowed, layered lighting
   pass, or more licensed reconstructed morphologies (provenance review first; downloads need permission).
6. **Owner decisions pending:** merge order of the PR stack (§11) — nothing is merged into `main`; whether
   `feature/cinematic-rebuild` replaces or stacks on PR #1; DANDI attribution wording; whether to download a public
   electrophysiology dataset for a real-data decoder benchmark (needs go-ahead + licence review).
7. **Scientific hardening** (spec stage 5): expert review of region cards, lesson text and model statements; replace
   prior-knowledge statements with text-checked ones.
8. **Later, only after the mission is judged:** one carefully chosen expansion (spec stage 6) — e.g. a second mission
   reusing the proven controls, or the full waveform chain (AFE/ADC) made playable. Not before item 1.

---

## 10 · Files and their purposes

**Top level:** `README.md` (run, test, scenes, layout) · `PROJECT_STATE.md` (this) · `CLAUDE.md` (pointer + rules for
agents) · `THIRD_PARTY_NOTICES.md` · `index.html` · `vite.config.ts` (127.0.0.1 binding, search plugin,
`dedupe: ['three']`, chip snapshot paths) · `package.json` (scripts §12).

**Records (`docs/`):** `MISSION01.md` (current build) · `EMBODIED.md` (craft, picking, H01, contacts, controller §3b) ·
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
| `model/mission.ts` | **mission rules (pure):** steps, facts, pass marks, drills, assistant sentences, chain readouts |
| `model/saved.ts`, `fieldRun.ts`, `workshopRun.ts` | versioned saves; prototype runs |
| `journey/Journey.tsx` | the world's orchestrator: places, transitions, boundary, keys/pad actions, renders stages + HUD |
| `journey/BrainStage.tsx`, `brainLook.ts`, `CortexStage.tsx` | whole brain (relit atlas); the tissue block (hardware drawn at the rig's distance, stations) |
| `journey/Hud.tsx`, `Dock.tsx`, `journey.css` | HUD (mission mode hides most of it), dock, styles |
| `journey/circuitLab.ts`, `decoderTask.ts`, `exemplar.ts`, `journeyStore.ts` | timing experiment runtime; decoder task; H01 loader; place + saves |
| `mission/mission.ts` | mission store, facts, replay feed, commands (`testNow`, `calibrateNow`, drills), `adjustFor`/`useFor`, tones, `window.__mission` |
| `mission/Bay.tsx` | the research bay scene (room, specimen, arm with IK, board, console, chip stand, pad) |
| `mission/Stations.tsx` | arrival ring, model-boundary ring (`BOUNDARY_Z = -170`), the 8 chain blocks |
| `mission/MissionHud.tsx`, `MissionNotes.tsx`, `mission.css` | objective, result card, context strip, start/outcome cards; "What is this?" notes |
| `toys/Flight.tsx`, `Workshop.tsx`, `Pilot.tsx` | the three prototypes (`#/world/dev`) |

**Tests:** `tests/*.test.ts` (21 files, 178 tests; `world-mission`, `world-pilot`, `world-gamepad`, `world-embodied`,
`world-flight`, `world-journey`, `world-lif`, `world-manifest`, plus atlas/chip/corpus/experiment/HH/decoder/chain).
`tests/e2e/`: `mission.mjs` (22 steps), `mission-walkthrough.mjs` (recording), `world.mjs` (32), `neuroverse.mjs` (29),
`walkthrough.mjs` (classic, 27), `experiment.mjs` (17), perf and recording scripts.

**Data:** `public/atlas/` (atlas + specimen + licence), `public/world/h01-exemplar.json`, `public/artifacts/` (chip
hierarchy, RTL traces, verification, `studio_checks.json`), `public/corpus/manifest.json`.
**Git-ignored, local only:** `reference/` (`spl-brain-atlas`, `brain-atlas` clones — needed only to rebuild the atlas;
one unit test skips without it), `corpus/index.sqlite`, `corpus/private/` (abstracts — never ship), `dist/`,
`tools/morph/.cache/`.

---

## 11 · Git, branches, worktrees and pull requests (as of 2026-11-30)

- **Checkout:** `~/bci_studio` on `feature/neuroverse-mission01`, tracking `origin/feature/neuroverse-mission01`.
  **One worktree** (no others). When this file was written, the only uncommitted changes were this file, `CLAUDE.md`
  and a one-line status correction in `docs/HANDOVER.md` — check `git status` and `git log` for whether they have
  been committed since. If you are on another branch, these two files may not exist there.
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
| `feature/neuroverse-mission01` | `cdaaa04` (mission) on `9ddbc8b` | yes | **#4** → `feature/neuroverse-embodied`, open (1 commit) |

Linear stack: `main` ← brain-atlas-studio ← cinematic-rebuild ← bci-experiment ← neuroverse-toys ← neuroverse-world
← neuroverse-embodied ← neuroverse-mission01. Merging any PR, or deciding the stack's order, is the owner's call.
The repository has **no CI checks**. Auto-fix monitoring for PR #4 was offered and declined (2026-11-30).

**Local-only ref:** `refs/snapshots/controller-2026-11-26` → `b16d360` (same tree as `9ddbc8b`; kept for safety; not
pushed; deletable only with the owner's permission).

---

## 12 · Run and test

```sh
cd ~/bci_studio
npm install                      # first time only
npm run corpus:build             # first time only: local search index (Research scene)
npm run dev                      # http://127.0.0.1:5180/#/world       Mission 01
                                 # http://127.0.0.1:5180/#/world/free  free exploration
                                 # http://127.0.0.1:5180/#/world/dev   prototypes
                                 # http://127.0.0.1:5180/              classic studio (Brain scene)
npx tsc --noEmit -p .            # typecheck  (or npm run typecheck)
npm test                         # 178 unit tests
npm run check                    # typecheck + unit tests + model-versus-RTL checks (rewrites studio_checks.json)
npm run test:e2e:mission         # build + 22-step mission test (port 5196)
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
- **Bay** — the research bay: a game staging room, not to scale with tissue; fiction, not a clinic.
