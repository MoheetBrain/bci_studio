# Evidence — Mission 01, “Restore movement” (branch `feature/neuroverse-mission01`, 2026-11-26)

Everything here was produced by running the code on this machine (Apple M5 Ultra, macOS 27.0.1, the installed Chrome).
It shows that the software does what `docs/MISSION01.md` says. It does **not** show that anyone enjoys the mission,
learns from it, that a real controller feels right, or that its models are biologically right: no person has played
it and no expert has reviewed it.

| File | What it is | How to reproduce |
|---|---|---|
| `e2e-report.txt` | The 22-step browser test of `#/world` (headless Chrome, production build): one whole session, played with a **simulated** game controller; where the screen states a result, the same result is recomputed in the test process from the model’s source | `npm run test:e2e:mission` |
| `screens/*.png` | Screenshots taken by that test at the moments it asserts on (the number is the step) | same |
| `video/mission-walkthrough.mp4` | One continuous take (5 min 9 s, 1280 × 800) of a script playing the mission with the simulated controller, from the browser’s own screencast, joined untouched by ffmpeg. The script flies between places and places the craft where the centre mark must rest exactly on a small thing (a visible jump). Not a person playing | `npm run build && node tests/e2e/mission-walkthrough.mjs` |
| `checks.txt` | Typecheck, unit tests, the model-versus-RTL checks and the three browser suites on this code | `npm run check`, then the suites |

Frame times are in the report’s notes: headless Chrome at 1440 × 900 and a pixel ratio of 1. The owner’s pane is
721 × 1324 at a pixel ratio of 2 and was not measured.

The controller in the suite is simulated (`navigator.getGamepads` is replaced). The owner reported on 2026-11-26 that a
physical controller flies the craft in the build this mission runs on; nothing added in the mission has been tried on
a physical controller by the agent.
