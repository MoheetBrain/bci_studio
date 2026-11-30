# Mission 01 — Restore movement

Branch `feature/neuroverse-mission01`, cut from `feature/neuroverse-embodied` @ `058cad6` on 2026-11-26.
`#/world` is the mission. `#/world/free` is the free exploration it grew from (the previous build, unchanged in what it does).

This is the decision record of one playable level: what it is, what decides its results, what was read, what was
checked, and what was not. Numbers in it were measured on this code; where something was not measured it says so.

## 0. Status

| Claim | Status |
|---|---|
| One connected session can be played: bay → objective → brain → tissue → timing experiment → two contacts → model boundary → rig → signal chain → calibration → reach test → the arm through the decoder → fault drills → reload → start over | **Works.** Played end to end by `tests/e2e/mission.mjs` in a real Chrome against the production build, with a simulated controller (§9). |
| The mission's result comes from the models, not from a script | **Checked.** The baseline (3 of 8) and every later reach test equal an independent run in Node — the later ones by replaying the session's whole command log (§2, §9). |
| A supported intervention makes an achievable improvement under matched held-out conditions | **Checked.** Same 8 targets, same random numbers: as found 3 of 8; array at 75 µm and recalibrated 8 of 8 in 1.56 s per reach (§2). |
| The effector depends on the decoder only | **Checked** in unit tests (the endpoint's step is the decoded velocity; with all contacts silent the operator's intention moves nothing) and in the browser (76 sampled bins in the last run; the endpoint’s step equalled the decoded velocity to within 1e-5 in each). |
| Flight and decoder control do not interfere | **Checked.** With the arm taken and the craft at rest, the craft moved less than 0.05 units while three targets were reached; with the arm given back no bin of the task ran and the arm did not move. |
| Works with a game controller | **Checked against a simulated controller only**, for everything new here (A to begin / use, the d-pad to change a value, the board's drill selector). The owner reported on 2026-11-26 that a real controller flies the craft in the previous build; nothing in this build has been tried on a real one by me. |
| It is enjoyable, it teaches, the controller feels right, the models are biologically valid | **Not tested.** Automated checks cannot establish any of these. |
| Frame times | **Measured in headless Chrome only** (§9): not on the owner's pane (721 × 1324 at DPR 2). |
| A physical controller's feel (dead zone, turn rate, acceleration) was retuned | **No.** The owner said they enjoy the flight as it is; its constants were left alone. What was added is feedback (a throttle wake, a scan line), not a different response. |

## 1. What the mission is

**Who you are.** The operator of a virtual neuroprobe: the pearl craft. It is an instrument for looking and for
handling instruments; it records nothing and touches nothing itself.

**Where.** Three places at three scales, with a stated change of kind between each:

| Place | What it is | What is real about it |
|---|---|---|
| Research Bay | a staging room of the game: the arm on its table, the reach-test board, the decoder console, the brain under glass, the chip on a stand, the craft's pad | nothing: a fiction that gives the simulation a purpose. Not a clinic, no patient, no procedure. Not to scale with the tissue, and the way between says so. |
| Whole brain | the atlas's own surface (the previous build's brain stage) | **measured** anatomy. Regions are named as they are pointed at; only the left precentral gyrus can be entered, with the statement that the atlas does not draw the border of primary motor cortex inside it. |
| Cortex | one block of **illustrative** tissue with two models running in it, one reconstructed neuron (H01, structure only), and the mission's designed places | the reconstructed neuron's shape. Everything else is illustration, model, or designed place — and labelled as such. |

**What is wrong, and what to do.** A virtual two-joint arm is driven by a decoder that reads a simulated motor cortex.
As found, it reaches 3 of 8 targets. Find out why and build a link that reaches at least 7.

**Why it is a game and not a tour.** Every step is ticked by a fact (never by a button pressed in order), the player
has several real ways to succeed with different costs, can fail and be told why from the model's own numbers, and the
result is a number the same models compute again whenever asked.

### The acts, and the fact that ticks each step (`src/world/model/mission.ts`)

| Act | Step | Ticked when |
|---|---|---|
| I See the problem | Watch the arm try to reach | the baseline test's replay has been shown on the arm |
| | Fly to the brain and go in | the tissue has been entered |
| II How neurons compute | Aim at a branch of the large neuron | a branch (not a cell body) has been aimed at for 0.45 s **after the craft has been flown by the player**, or selected |
| | Make cell T fire | in the present run, with its causes changed from the baseline, T fired (LIF model) |
| III Build the recording | Record T from outside, twice | both contacts placed and T's spike differs by ≥ 1 µV between them (observation model) |
| | Fly to the array and move it | at the array (the "different model" statement made) and the rig differs from the baseline |
| IV Into the electronics | Follow a spike through the electronics | three stages of the chain have been selected |
| V Decode movement | Calibrate the decoders | the player has calibrated and the decoders fit the present set-up |
| | Pass the reach test: 7 of 8 | the last reach test, with no fault in force, gave ≥ 7 |
| VI Restore control | Reach 3 targets yourself | 3 targets ended as hits while the player's own intent was driving, after the link test was passed |
| Drill | Something has failed. Test the link | a fault is in force and a test has been run under it |
| | Hold 7 of 8 with the fault in force | a test under the fault gave ≥ 7 |

A tick is never taken back. Steps can be done in any order; the drill cannot be ticked before the mission is done.

## 2. What decides a result

Three models take part. They are **not** one physiological model and nothing computed in one feeds another:

| Model | Where | Used for |
|---|---|---|
| the atlas (measured anatomy, no cells) | whole brain | where the mission is entered |
| five-cell circuit, leaky integrate-and-fire | tissue, circuit side | timing (Act II) and what a contact picks up (Act III) |
| 24 tuned units at 8 contacts — feature-level surrogate of the Experiment scene's motor chain (`model/pilot.ts`) | tissue, array side; the bay | the rig, the decoders, the arm |

The crossing from the second to the third is a place in the scene (the model boundary, a ring at z = −170 µm) and a
sentence on screen: *"Nothing computed in the five-cell circuit feeds it."* P1 and P2 never feed the decoder.

**The rig** — two parameters of the Experiment scene's recording model, with that model's own limits, opened to the
player in the surrogate (which fixed them before):

- `nearUm`, 25–200 µm: distance from each contact to its nearest unit. Spike size at a contact
  = 120 µV × 30 µm ÷ (d₀ + near − 45 µm). Acts at once.
- `threshK`, 3–7: the detection threshold as a multiple of the detector noise at the last calibration. Moves the
  thresholds at once; the decoders stay as fitted.

**As found:** 150 µm, K = 4.5, linear decoder fitted under those conditions. A declared starting condition, chosen
because it fails.

**The reach test** (`PilotSession.reachTest`): 8 targets from a fixed seed, 6 s each; a scripted operator pushes towards
the target (nearest of 8 directions, 45 % speed within 0.3); the decoder's output moves the endpoint. Its own decoder
state, rate filter and noise stream — the live task is not touched, and a test is not a command of the session. The
same targets and the same random numbers every time, so two set-ups are compared on exactly the same trials.

**What the choices do** (measured; hits of 8 / mean seconds per reach; linear decoder unless stated; the game's own
order of commands):

| Set-up | Fitted for it | Lose 3 contacts (not refitted → refitted) | Tuning drift (not refitted → refitted) | Noise × 2.5 (not refitted → refitted) |
|---|---|---|---|---|
| 150 µm, K 4.5 (as found) | **3** / 2.6 | — | — | — |
| 45 µm, K 4.5 | 8 / 1.5 | 8 / 2.2 → 8 / 1.3 | **1** / 2.4 (Kalman: 8 / 3.1) → 8 / 1.3 | **0** → 8 / 2.2 |
| 60 µm, K 4.5 | 8 / 1.4 | 7 / 2.9 → 8 / 1.4 | **1** / 2.1 (Kalman: 8 / 3.0) → 8 / 1.4 | **0** → **0** |
| 75 µm, K 4.5 | 8 / 1.6 | 8 / 2.5 → 8 / 1.6 | 8 / 2.9 → 8 / 1.5 | **0** → **0** |
| 105 µm, K 4 | 8 / 2.0 | 7 / 3.7 → 8 / 2.3 | 6 / 3.7 → 8 / 2.5 | **0** → **0** |
| 120 µm, K 3.5 | 8 / 2.5 | **0** → 8 / 3.3 | 7 / 4.2 → 8 / 2.8 | **0** → **0** |
| 135 µm, K 3 | 8 / 3.7 | **1** / 2.3 → **6** / 3.6 | 5 / 3.5 → 8 / 2.9 | **0** → **0** |

So the choices are real and they have consequences later: leaving the array far away and lowering the threshold
passes the mission, slowly — and then does not survive the loss of three contacts, and cannot be recovered from the
noise drill without moving the array. Moving the array to 75 µm passes easily and still fails the noise drill until it
is moved closer. Which decoder is in use matters under drift and not otherwise.

Other measured facts the game relies on: with the array at 150 µm the contacts count about 0.5 spikes a second each;
moving the array without calibrating leaves "old weights on new signals" (flagged on screen; sometimes it still passes,
more slowly — the test runs the set-up exactly as it is, so a pass is a pass).

**The assistant** is authored logic over a test's own numbers (`explainTest`, `hintFor`): which sentence is shown
follows from the hits, the spikes counted per contact, the noise, the lost contacts and whether the decoders fit the
set-up. It is not a language model and nothing is sent anywhere.

**After a reload** the session starts as found again, measures the baseline again (the same test fingerprint,
`f82eebf2`), then puts the saved rig, decoder and fault back and refits where they were fitted. Calibration numbers
restart, so a result can differ slightly from the one before the reload; stored results are the ones that were measured.

## 3. The designed places (not anatomy)

In the tissue (`mission/Stations.tsx`): the **arrival ring** (the way back); the **reconstructed neuron** as the
branching landmark; the **vessel** as a path from the circuit towards the array; the **five-cell circuit** as the
observation area; the **model boundary** ring to fly through; the **electrode array** with the **signal chain** as a
row of eight blocks above it; the brain map bottom-left as the return. From the arrival point the boundary ring and
the chain behind it are in view: the destination is visible from the start.

The eight blocks of the chain are drawn in three ways, without relying on colour: computed in the running task
(solid, a lit slot), a statistical stand-in there (banded), not in the running task at all (ghosted). The front end
and the converter are **bypassed** in the running task and say so; their card gives the full chain's reference values
and where the full chain is (the studio's Experiment scene).

The array is drawn standing back along its shanks by the rig's distance. The model adds that distance to every unit;
the picture is a withdrawal of the whole array, which is the nearest drawing of it.

## 4. The loop

Every few seconds: **fly** (sticks) → **aim** (the centre mark; a scan line from the craft's lens shows which thing an
action would apply to, at its depth) → **select** (A) → **read** (the strip names it; the one result card shows what
goes in and out of it) → **use or change** (A again on it; d-pad ← → for its value).

Every few minutes: change the rig or the decoder → calibrate → test → read the board and the assistant → change again.

Over the mission: the timing experiment → the two contacts → the rig → the decoder → the arm.

One rule for the whole world: *what is selected says what the d-pad changes and what A does.* Input B's spike time;
the array's distance (on the contact stage or any array contact); the threshold (on the detector); the decoder (on the
decoder block or the console); the fault drill (on the board, after the mission). With nothing to change selected, the
d-pad takes P1 or P2 in hand as before. Keyboard: `[` `]` and Enter. Pointer: the buttons in the strip.

## 5. What is on screen

Top left: the place (and the model that runs there), the act, the objective in one line and one more sentence, the
progress, the assistant's last sentence. Top right: one result. Bottom centre: what is selected and what it lets you
do — or the handful of controls that matter here. Bottom left in the tissue: the brain map. Nothing else by default.
Measured: these pieces cover 10 % of a 1440 × 900 view and 13 % of a 721 × 1324 view, inside it and off each other.

Three levels, as before, now meaning: **Observe** — the above. **Understand** — the linked trace under the scene (it
opens by itself the first time a cause is changed, and closes again at the model boundary). **Inspect** — the full
card of a cell or contact, the transport, and "What is this?", which opens with the mission's rules, equations,
present values and limits (`mission/MissionNotes.tsx`).

The classic studio and the prototypes are under "Studio ▾"; the chip stand in the bay opens the chip's engineering
view (RTL evidence). The free exploration with every instrument panel is `#/world/free`.

## 6. Controller

Unchanged: the flight itself (response, braking, dead zones, look curve, camera follow), every earlier binding.
Added: A answers the card that is open (Begin, the next drill) or uses the selected thing when the centre mark is on
it; d-pad ← → changes the selected thing's value; View from the bay goes straight back to where the craft was left in
the tissue; B on the whole brain goes back to the bay; B ends a replay. Taking the arm puts the endpoint in the middle
of the table (the task's own logged reset). When a result card opens, the controls go back to the craft so that A and
B answer the card. While the stick is the intention nothing is aimed at: the centre mark and its tag are hidden.

Sound is off by default; "Sound on" gives short tones on a step, a reached target and a test result. They are
interface feedback, not the sound of anything neural, and say so.

## 7. What is what

| Kind | In this build |
|---|---|
| Measured anatomy | the brain's surface and region labels (the atlas) |
| Reconstructed morphology | one neuron (H01 release, CC BY 4.0), structure only, no model attached |
| Illustrative geometry | every other cell, fibre and vessel of the block; the array; the chain's blocks |
| Designed places | the bay and everything in it; the rings; the chain's row |
| Mathematical models | the five-cell LIF circuit; the population of 24 units; the three decoders |
| Synthetic recordings | what P1 and P2 record (observation model); what the 8 contacts count (surrogate) |
| Bypassed / stood in for | the waveform chain, front end, converter, sample-by-sample detector (see §2) |
| Recorded RTL traces | not used by the mission; reached through the chip stand → the studio |
| Fiction | the research scenario, the volunteer, the arm as an object |
| Conceptual, not built | any write / stimulation path; any other mission |

Not claimed anywhere: clinical recovery, a prosthesis, electrode physics, a placement recommendation, a continuous
physiological model from circuit to population to anatomy, fabricated hardware.

## 8. What was read, and what it changed

The seven design books named in the brief that are on this machine were read **by keyword into specific passages**
(their text extracted locally with the system's own indexer; no page images could be opened here). The earlier
reading audit (`HAMILTONIAN_NEUROVERSE_SOURCE_READING_AUDIT.md`, rows B01–B08) was read for its chapter-level
conclusions. Whole chapters were **not** re-read in this session.

| Source | Passage actually read this session | What it changed here |
|---|---|---|
| Swink, *Game Feel* | ch. 1 "The Three Building Blocks of Game Feel" (real-time control, simulated space, polish) and the definition of polish as effects that do not change the underlying simulation; ch. 7 "Attack, Decay, Sustain and Release" | The flight's response was left as the owner likes it. What was added is polish in Swink's sense only — the throttle wake, the scan line, tones — none of which changes a model. Stated as such in the code. |
| Schell, *The Art of Game Design* | Lens #17 (the Toy: would it be worth playing with if it had no goal?) and Lens #32 (Goals: clear, related, concrete, achievable, short- and long-term) | The craft can be flown before "Begin" is pressed. One ultimate goal (7 of 8), a visible chain of short goals each leading to it, and after it goals the player sets (beat the time, survive a drill). |
| Fullerton, *Game Design Workshop* | "Setting Player Experience Goals"; "Objectives" (challenging but achievable; the objective sets the tone) | The objective is a number the player can see being missed first (3 of 8) and can reach by more than one route. |
| Totten, *An Architectural Approach to Level Design* | the passage on Lynch's elements of a legible space — landmarks, paths, nodes, districts, boundaries — and "Landmarks" | The tissue's designed places are those five: the reconstructed neuron and the chain (landmarks), the vessel (path), the circuit and the array (nodes), the two models' sides (districts), the boundary ring (boundary). The destination is in view from the arrival point. |
| LaViola et al., *3D User Interfaces* | the definitions of travel and wayfinding; ch. 7 tip "Use pointing techniques for selection…"; ch. 8 tips (match the travel technique to the application; target-based techniques for goal-oriented travel, steering for exploration; the commonest tasks need the least effort); ch. 9.10 (do not disturb the flow of action; prevent unnecessary focus and context switching) | Selection stays pointing with the centre mark. Steering for exploration plus target-based travel for known places (View; "back to where you were"). The value of a thing is changed on the thing, with the same two buttons everywhere, instead of in a panel elsewhere. |
| Adams & Dormans, *Game Mechanics* | "Missions and Game Spaces" (a level seen as tasks, and seen as a layout; the two are different) ; "Feedback loops can stabilize or destabilize a system" | The mission (steps ticked by facts) is kept apart from the space (free to fly anywhere, in any order). The loop change → test → compare is the game's feedback loop, and the test is its only judge. |
| Ware, *Information Visualization* | the passage on pop-out (colour, motion; degrees of difference) | The one result card and one moving thing (the arm, or the spikes down the chain) per place; the chain's three kinds of block differ in form, not only in colour. |
| Munzner; Ecological Interface Design; NASA SE Handbook | **not opened in this session.** (Munzner and EID are not on this machine by those names; the NASA handbook is, and was not opened.) | Their use here is second-hand, through the earlier audit and the brief: one result per task rather than many panels; the threshold picture shows a constraint (spike size against threshold) rather than a readout; the mission's computation was built and tested before the bay was drawn. |

These books are practitioners' frameworks. They guided what to build; they do not show that this level is enjoyable.

## 9. Verification (on this code)

| Check | Result |
|---|---|
| `npm run typecheck` | clean |
| `npm test` | 178 of 178 (11 new in `tests/world-mission.test.ts`; 167 before) |
| `npm run check:rtl` | the three model-versus-RTL checks pass (unchanged code) |
| `tests/e2e/mission.mjs` — Mission 01, production build, headless Chrome, simulated controller | **22 of 22**, no console errors (`docs/evidence/mission/e2e-report.txt`) |
| `tests/e2e/world.mjs` — the free exploration (the previous build's suite, now at `#/world/free`) | **32 of 32** (`docs/evidence/world/e2e-report.txt`) |
| `tests/e2e/neuroverse.mjs` — the three prototypes (they share the controller and the renderer) | **29 of 29** (`docs/evidence/neuroverse/e2e-report.txt`) |
| Classic-studio and experiment suites | **not re-run**: neither loads anything under `src/world/` |
| Frame times, 6 s of stick flight each, headless Chrome at 1440 × 900 and a pixel ratio of 1 | tissue: median 16.6 ms, 95th percentile 17.5, worst 18.1 · bay: median 16.7, 95th 17.4, worst 17.8 · main-thread work about 1 ms a frame · the aim query 0.2 ms |
| `tests/e2e/mission-walkthrough.mjs` — one continuous take | `docs/evidence/mission/video/mission-walkthrough.mp4`, 5 min 9 s, 34 MB (see below) |

The walkthrough is one take of a script playing with the simulated controller: the bay, Begin, the whole baseline
replay, the brain, the tissue, the timing experiment, both contacts, the boundary, the array moved, three stages,
calibration, the reach test, back to the bay, three targets through the decoder, the result, and the first drill. The
script flies between places with the sticks; where the centre mark must rest exactly on a small thing it then places
the craft there, which shows as a jump. It is not a person playing and is not evidence of how the mission feels.

What the mission suite checks that the screen states, against this process's own run of the model: the baseline
fingerprint; when T fires for the chosen spike time (and that one millisecond later it does not); the spike sizes in
the contact stage's card; the threshold drawn; every reach test's fingerprint by replaying the session's command log;
the failing and the passing test of the noise drill.

## 10. Limits, and what was not done

- **Not played by a person.** The session target of 8–12 minutes is a design intent; it has not been timed on anyone.
- **A real controller has not been used on this build by me.** Everything new was driven by a simulated one.
- **Frame times on the owner's pane are not measured** (it draws about 3.5 times the pixels of the measured view).
- The whole brain is the previous build's: regions are named and selectable, one can be entered. No change to its
  rendering was made in this build, and no deep structure the atlas does not expose is shown.
- The arm is rigid beyond its two joints: a hand shape that points. No finger moves, because none is decoded.
- The array's distance is one number for all eight contacts (the model's own definition). No cost of moving it is
  modelled, and the game says so where it is changed.
- The front end and the converter cannot be changed in the mission: they are not in the running task. Changing them
  with a computed consequence is what the studio's Experiment scene does.
- The drills' outcomes depend on the calibration's own random draw; the table in §2 is for the game's order of
  commands from a fresh session.
- The bay is modest: procedural geometry, no imported assets, no mannequin (the brain under glass stands in for an
  anatomical specimen).
- The mission's objective column and the old "route" of the free exploration are separate things; the free
  exploration keeps its route and its record.
- No backend, no account, no generated media, no new dependency.

## 11. Files

New: `src/world/model/mission.ts` (rules, pure) · `src/world/mission/mission.ts` (state, facts, feed, commands,
contextual actions, tones) · `mission/Bay.tsx` · `mission/Stations.tsx` · `mission/MissionHud.tsx` ·
`mission/MissionNotes.tsx` · `mission/mission.css` · `tests/world-mission.test.ts` · `tests/e2e/mission.mjs` ·
`docs/MISSION01.md` · `docs/evidence/mission/`.

Changed: `model/pilot.ts` (the rig, the reach test; defaults reproduce the earlier behaviour bin for bin) ·
`pilotHost.ts`, `journey/decoderTask.ts` (rig and test operations) · `journey/Journey.tsx` (the bay as a place, the
ways between places, the boundary, the contextual buttons) · `journey/journeyStore.ts` (the mission's own saved
record) · `journey/Hud.tsx` (steps aside in the mission; devices; the notes; sound) · `journey/CortexStage.tsx` (the
array where the rig puts it; the stations) · `journey/pad.ts`, `gamepad.ts` (the bay; help text) · `WorldCanvas.tsx`,
`pickRegistry.ts`, `controller.ts` (two scenes mounted, one attached) · `Craft.tsx` (wake, scan line) ·
`flight.ts`, `worldStore.ts` (the `device` kind) · `WorldWorkspace.tsx` (the `free` route) · `tests/e2e/world.mjs`.

Saved records (this browser only): `hbci.world.mission.v1` (mission), `hbci.world.m01.journey.v2` (the mission's
craft pose, experiment and contacts), `hbci.world.journey.v2` (the free exploration's — untouched by the mission).

## 12. Run it

```
npm run dev            # http://127.0.0.1:5180/#/world        Mission 01
                       # http://127.0.0.1:5180/#/world/free   free exploration
npm test               # unit tests
npm run build && node tests/e2e/mission.mjs     # the mission, end to end
```
