// The world: one journey from the whole brain into a block of illustrative cortex and back.
//
//   brain    the atlas's surface, turned and picked with the pointer            (BrainStage)
//   cortex   a block the player flies a small craft through, with two models in it, one running at a time
//                                                                               (CortexStage + circuitLab / decoderTask)
// The two are different things at different scales, drawn by different canvases; the move between them is a camera
// dive, a caption that says what changes, and a cross-fade — and it runs backwards the same way. The brain stays on
// screen inside the tissue as a small map with a mark where you went in.
//
// Who the keys belong to is explicit and shown, and only four things change it:
//   Explore         the movement keys fly the craft (the default; selecting something does NOT change this);
//   Inspect         the camera has left the craft to look at one thing; a drag orbits; the first movement key flies again;
//   Decoder Pilot   the movement keys are the intended velocity of the decoder task; the craft holds still;
//   a control       a slider, list or field that has the keyboard focus keeps the keys until Escape or a click on the scene.
// A game controller is one more way of doing the same things (pad.ts): its sticks are the movement keys and a look, its
// select button a click at the centre mark, its back button Escape. In Decoder Pilot its left stick is the intent.
// Holding a contact ready to place is not a mode of the keys: the craft still flies; the next click puts the contact down.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAtlas } from '../../atlas/atlasStore';
import { controller, focusIsElsewhere } from '../controller';
import { lookAt, type BodyHit } from '../flight';
import { saveLab, type ContactId } from '../model/journey';
import { BLOCK, CIRCUIT_VIEW, HOME, arrayView, modelToScene, sceneToModel, type V3 } from '../model/layout';
import { perf } from '../perf';
import { rt } from '../runtime';
import { selectionOf, useWorld, type Selection } from '../worldStore';
import { BrainStage, ENTRY_ID, brain } from './BrainStage';
import { contactAt, isContactId, labFrame, replay, setPaused, stepOnce, togglePause, useLab } from './circuitLab';
import { CortexStage, EXEMPLAR_VIEW, SPEC, armPoint, isCircuitCell, nearestCell, stage } from './CortexStage';
import { Dock, dock } from './Dock';
import { centre, setTaskPaused, startTask, taskFrame, taskStep, useTask } from './decoderTask';
import { EXEMPLAR_ID, useExemplar } from './exemplar';
import { Hud, hud, labelOf, type HudActions } from './Hud';
import { MISSION_MODE, flushSaved, savedReveal, useJourney } from './journeyStore';
import { useShell } from '../../shell/shellStore';
import { BAY_BOUNDS, BAY_HOME, BAY_OVERVIEW, BayStage, armView } from '../mission/Bay';
import { BENCHES, MissionHud, type MissionActs } from '../mission/MissionHud';
import { adjustFor, boot, bootMission, deviceBound, feedFrame, hooks, nextDrill, replaying, startDrill, startReplay, stopReplay, syncMission, useFor, useMission } from '../mission/mission';
import { ARRIVAL, ARRIVAL_GATE, BOUNDARY_Z, DEST, EXIT_GATE, passedGate, type DestId } from '../model/places';
import { NavHud } from '../nav/NavHud';
import { MENU, navFrame, hooks as navHooks, useNav } from '../nav/nav';
import { audio } from '../audio/engine';
import { firstLook, summarise } from '../model/mission';
import { padNames, startPad } from './pad';
import './journey.css';

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const ARRIVE_FROM = { pos: [HOME.pos[0] + 40, HOME.pos[1] + 330, HOME.pos[2] + 190] as V3 };
/** The mission's craft comes in through the arrival ring, from behind it. */
const MISSION_FROM = { pos: [ARRIVAL_GATE[0], ARRIVAL_GATE[1] + 40, ARRIVAL_GATE[2] + 40] as V3 };
const poseAt = (v: { pos: V3; lookAt: V3 }) => ({ pos: v.pos, ...lookAt(v.pos, v.lookAt) });
/** Mission 01 (the bay, the objectives, the small interface) or the free exploration it grew from. Decided when the page loads. */
const MISSION = MISSION_MODE;

export default function Journey() {
  const place = useJourney((s) => s.place), station = useJourney((s) => s.station), level = useJourney((s) => s.level);
  const ctl = useWorld((s) => s.ctl), reduced = useWorld((s) => s.reducedMotion), reveal = useWorld((s) => s.reveal);
  const atlas = useAtlas((s) => s.status), tool = useLab((s) => s.tool);
  const [preload, setPreload] = useState(false), [veil, setVeil] = useState<'none' | 'in' | 'hold'>('none'), [studio, setStudio] = useState(false), [veilSays, setVeilSays] = useState<'scale' | 'bay' | 'uplink'>('scale');
  const bayPose = useRef<ReturnType<typeof controller.pose> | null>(null);
  const view = useRef<HTMLDivElement | null>(null), busy = useRef(false), back = useRef<() => void>(() => undefined);
  const dragLooks = useJourney((s) => s.dragLooks), lookScale = useJourney((s) => s.lookScale);

  // build the tissue once the brain is on screen, so that going in does not stall on it
  // (in the mission: not while the bay is on screen — the tissue is built once the player is on the way to it)
  useEffect(() => { if ((atlas === 'ready' || atlas === 'error') && place !== 'bay') { const t = setTimeout(() => setPreload(true), 500); return () => clearTimeout(t); } }, [atlas, place]);

  // ── the controller belongs to this world while it is mounted ───────────────────────────────────────────────────
  useEffect(() => {
    controller.bounds = useJourney.getState().place === 'bay' ? BAY_BOUNDS : BLOCK; controller.strictOwnership = true; controller.wheelMode = 'dolly'; controller.scaledGlides = true;
    controller.viewKind = useJourney.getState().viewKind;
    useWorld.setState({ selected: null, hovered: null, panel: null, notice: null, ready: false, reveal: savedReveal });
    controller.onChange = (v) => useWorld.setState({ ctl: v });
    controller.onInput = (t) => perf.input(t);
    controller.onRefused = () => useWorld.getState().say('The browser did not hand over the mouse (this window may not be in front, or capture is not available here). Dragging the scene looks around just the same.');
    // the experiment a previous visit left — its causes, its contacts, its baseline — is there again before anything is shown
    const left = useJourney.getState().resume?.lab, l = useLab.getState().lab;
    if (left && l.history.length === 1) useLab.getState().restore(left);
    return () => {
      controller.bounds = { min: [-760, -760, -760], max: [760, 760, 760] }; controller.strictOwnership = false; controller.wheelMode = 'speed'; controller.scaledGlides = false; controller.dragLooks = false; controller.lookScale = 1;
      controller.onChange = null; controller.onInput = null; controller.onRefused = null; controller.onPick = null; controller.onDouble = null; controller.setContext('explore'); controller.viewKind = 'third';
      rt.frame = null; rt.onPick = null; rt.tool = null;
      useWorld.setState({ reveal: 'explore' });
      // leaving the world for the studio: both models stop, and the entrance will offer the way back to this spot
      const j = useJourney.getState();
      setPaused(true); setTaskPaused(true); useLab.setState({ tool: null });
      if (j.place !== 'brain' && j.place !== 'bay') {
        const pose = controller.pose();
        j.remember({ pose });
        useJourney.setState({ place: MISSION ? 'bay' : 'brain', owner: 'observer', resume: { lab: saveLab(useLab.getState().lab), pose, station: j.station } });
      } else if (MISSION) useJourney.setState({ place: 'bay', owner: 'observer' });
      stopReplay();
      flushSaved();
    };
  }, []);
  useEffect(() => { controller.reducedMotion = reduced; }, [reduced]);
  // keys reach the rig and the models only while the tissue is what is on screen
  useEffect(() => { const flying = place === 'cortex' || place === 'bay'; controller.enabled = flying; if (!flying) controller.clearHeld(); controller.bounds = place === 'bay' ? BAY_BOUNDS : BLOCK; return () => { controller.enabled = true; }; }, [place]);
  // ── atmosphere: the score follows the place; short cues mark a selection and an arrival. Not data (audio/engine.ts).
  useEffect(() => {
    if (!MISSION) return;
    // a browser lets sound start only inside a gesture: the first key or click anywhere in the world
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock, true); window.addEventListener('keydown', unlock, true);
    audio.resume();
    navHooks.onArrive = (_d, first) => audio.sfx(first ? 'arrive' : 'nav');
    const un = useWorld.subscribe((w, p) => { if (w.selected && (w.selected.id !== p.selected?.id || w.selected.kind !== p.selected?.kind)) audio.sfx('scan'); });
    return () => { window.removeEventListener('pointerdown', unlock, true); window.removeEventListener('keydown', unlock, true); navHooks.onArrive = null; un(); audio.pause(); };
  }, []);
  useEffect(() => { if (MISSION) audio.setScene(ctl.context === 'pilot' ? 'pilot' : place === 'bay' ? 'bay' : place === 'cortex' ? 'cortex' : 'brain'); }, [place, ctl.context]);
  // the mission's session: the interface as found, its baseline measured, then the set-up the player had
  useEffect(() => { if (MISSION) void bootMission(); }, []);
  useEffect(() => { controller.dragLooks = dragLooks; controller.lookScale = lookScale; }, [dragLooks, lookScale]);
  useEffect(() => { useJourney.getState().remember({ reveal }); }, [reveal]);

  // ── selection ──────────────────────────────────────────────────────────────────────────────────────────────────
  const focusOn = (kind: Selection['kind'], id: string) => {
    const say = useWorld.getState().say;
    if (kind === 'link') return;
    if (kind === 'device') { const b = deviceBound(id); if (b) controller.focus(b.c, b.r, labelOf(kind, id), 3.2); return; }
    if (kind === 'landmark') { say('The vessel is a landmark to find your way by. Fly along it — there is nothing inside it to look at.'); return; }
    if (kind === 'site' && isContactId(id)) { const m = contactAt(id); if (m) controller.focus(modelToScene(m), 6, id, 11); else say(`${id} has not been placed yet.`); return; }
    if (kind === 'context' && id === EXEMPLAR_ID) { controller.focus(EXEMPLAR_VIEW.centre, EXEMPLAR_VIEW.radius, 'the reconstructed neuron', 2.5); return; }
    if (kind === 'context') { const i = +id.slice(3), p = rt.context?.pos[i]; if (p) controller.focus(p, rt.context!.radius[i] ?? 8, 'a context neuron'); return; }
    const c = kind === 'site' ? SPEC.sites?.find((s) => s.id === id) : SPEC.cells.find((x) => x.id === id);
    if (c) controller.focus(c.pos, c.radius, labelOf(kind, id));
  };
  // Selecting changes what is selected — and nothing about who owns the keys or where the craft is.
  const select = useCallback((kind: Selection['kind'], id: string, focus = false, part?: string) => {
    useWorld.getState().select({ kind, id, ...(part ? { part } : {}) });
    const j = useJourney.getState();
    if (kind === 'cell' && isCircuitCell(id)) { useLab.setState({ focus: id }); if (id === 'T') j.tick('notice'); }
    if ((kind === 'cell' || kind === 'context') && part && part !== 'cell body') { j.tick('point'); if (MISSION && j.place === 'cortex' && !useMission.getState().pointed) useMission.getState().patch({ pointed: true }); }
    if (focus) focusOn(kind, id);
  }, []);
  const putDown = useCallback((id: ContactId, at: V3) => {
    const l = useLab.getState(), was = l.lab.contacts[id], near = nearestCell(at);
    l.place(id, sceneToModel(at)); l.setTool(null);
    useWorld.getState().select({ kind: 'site', id });
    useWorld.getState().say(`${id} ${was ? 'moved' : 'placed'} ${near.distUm.toFixed(0)} µm from ${near.id}. It stays there when you fly away. The circuit’s spikes did not change — only what ${id} records of them.`);
  }, []);
  useEffect(() => {
    const pick = (hit: BodyHit | null) => {
      const held = useLab.getState().tool;
      // a contact held ready: this click puts it down where the preview shows it
      if (held) { if (stage.preview) putDown(held, stage.preview); return; }
      const s = selectionOf(hit);
      if (s) select(s.kind, s.id, false, s.part); else useWorld.getState().select(null);
    };
    controller.onPick = pick; rt.onPick = pick;
    controller.onDouble = (hit) => { const s = selectionOf(hit); if (s && s.kind !== 'link' && !useLab.getState().tool) select(s.kind, s.id, true, s.part); };
  }, [select, putDown]);

  // ── which model runs ───────────────────────────────────────────────────────────────────────────────────────────
  const releasePilot = useCallback(() => { if (controller.context === 'pilot') { controller.setContext('explore'); useWorld.getState().say(padNames() ? 'Explore: the sticks fly your craft again.' : 'Explore: the keys fly your craft again.'); } }, []);
  const pilot = useCallback(() => {
    const j = useJourney.getState();
    const pad = padNames();
    if (j.place === 'bay') {
      // at the arm: the same task, the same decoder — seen as the arm it is drawn as
      if (controller.context === 'pilot') { releasePilot(); return; }
      if (useTask.getState().status !== 'ready' || !useTask.getState().info?.calibration || useMission.getState().busy) { useWorld.getState().say('The decoders are still being fitted — a moment.'); return; }
      stopReplay();
      controller.glideTo(poseAt(armView(controller.aspect)), false);
      // the arm starts from the middle of the table (the task's own reset; no model is touched)
      void centre();
      controller.setContext('pilot'); setTaskPaused(false);
      view.current?.focus({ preventScroll: true });
      useWorld.getState().say(pad ? `You have the arm: the left stick is your intended movement (part-way = slow). The decoder moves the arm — nothing else does. ${pad.east} gives it back.` : 'You have the arm: the movement keys are your intended movement. The decoder moves the arm — nothing else does. Esc gives it back.');
      return;
    }
    if (j.station !== 'array') { useWorld.getState().say(pad ? `The decoder task runs at the electrode array. Press ${pad.view} to go there first.` : 'The decoder task runs at the electrode array. Use “Go to → The electrode array” first.'); return; }
    if (controller.context === 'pilot') { releasePilot(); return; }
    if (useTask.getState().status !== 'ready' || !useTask.getState().info?.calibration) { useWorld.getState().say('The decoders are still being fitted — a moment.'); return; }
    const el = view.current, r = el?.getBoundingClientRect(), covered = r ? Math.min(0.42, 300 / Math.max(1, r.width)) : 0.2;
    useLab.getState().setTool(null);
    controller.glideTo(poseAt(arrayView(controller.aspect, controller.fovY, covered)), false);
    controller.setContext('pilot');
    setTaskPaused(false);
    el?.focus({ preventScroll: true });
    useWorld.getState().say(pad ? `Decoder Pilot: the left stick is now your intended velocity (pushed part-way, it is the slow intent). Your craft holds still. ${pad.east} or ${pad.menu} gives it back.` : 'Decoder Pilot: the movement keys are now your intended velocity. Your craft holds still. Esc or P gives the keys back.');
  }, [releasePilot]);
  const goStation = useCallback((s: 'circuit' | 'array') => {
    const j = useJourney.getState();
    releasePilot();
    if (s === 'array') { useLab.getState().setTool(null); controller.glideTo(poseAt(arrayView(controller.aspect, controller.fovY, 0.2)), false); setPaused(true); setTaskPaused(false); }
    else { controller.glideTo(poseAt(CIRCUIT_VIEW), false); setTaskPaused(true); replay(); }
    if (j.station !== s) j.set({ station: s });
  }, [releasePilot]);
  /** Take a contact in hand (the next click puts it down), or put it away again. */
  const takeTool = useCallback((id: ContactId | null) => {
    const l = useLab.getState(), w = useWorld.getState();
    if (id === null || l.tool === id) { l.setTool(null); return; }
    if (useJourney.getState().place !== 'cortex') { w.say('P1 and P2 are recording contacts for the tissue. Take them in hand at the five-cell circuit.'); return; }
    if (useJourney.getState().station !== 'circuit') { w.say('P1 and P2 record the five-cell circuit. Go to the circuit first (they never feed the decoder).'); return; }
    releasePilot();
    if (controller.mode === 'orbit') controller.returnToFlight();
    l.setTool(id);
    view.current?.focus({ preventScroll: true });
    const pad = padNames();
    w.say(pad ? `${id} is in hand. Put the centre mark on a place and press ${pad.south} to put it down — it snaps to just outside whatever you aim at. ${pad.east} puts it away.` : `${id} is in hand. Aim at a place and click to put it down — it snaps to just outside whatever you aim at. Esc puts it away.`);
  }, [releasePilot]);

  // ── the frame: exactly one model advances ──────────────────────────────────────────────────────────────────────
  useEffect(() => {
    let flown = 0, last: V3 | null = null, pointed = 0, sincePose = 0, sinceSync = 0, steered = 0, at: V3 | null = null;
    const gate = { last: null as V3 | null, armed: false };
    // adaptive detail: if frames stay slow, draw less. Only ever downwards, and never anything a model depends on.
    const slow = { n: 0, over: 0, since: performance.now() };
    rt.frame = (wall) => {
      if (wall > 0 && wall < 0.25) { slow.n++; if (wall > 0.0225) slow.over++; }
      if (slow.n >= 150) {
        const w = useWorld.getState(), bad = slow.over / slow.n > 0.5 && performance.now() - slow.since > 4000;
        if (bad && w.quality !== 'low' && !document.hidden) { const next = w.quality === 'high' ? 'balanced' : 'low'; useWorld.setState({ quality: next }); w.say(`Frames were slow, so the scene is now drawn at ${next} detail (Controls → Detail). No model changed.`); slow.since = performance.now(); }
        slow.n = 0; slow.over = 0;
      }
      const j = useJourney.getState(), circuit = j.station === 'circuit', bay = j.place === 'bay';
      // the array's task does not start before the player has been told that it is a different model.
      // In the bay it runs only while the player has the arm: otherwise the arm rests.
      labFrame(wall, circuit && !bay); taskFrame(wall, bay ? controller.context === 'pilot' : !circuit && j.declared);
      dock.draw?.(); hud.draw?.(); hud.orient?.(); hud.aim?.();
      if (MISSION && (j.place === 'cortex' || j.place === 'bay')) {
        const p = controller.s.pos;
        navFrame(wall, j.place, p, controller.s.yaw);
        // the two gates of the tissue: flown through by the player (never by a guided glide that merely passes them)
        if (j.place === 'cortex' && gate.last && !busy.current && controller.context === 'explore') {
          if (passedGate(gate.last, p, EXIT_GATE, 74, 0, 1)) void act.current.uplink();
          else if (gate.armed && !controller.auto && passedGate(gate.last, p, ARRIVAL_GATE, 70, 2, 1)) void act.current.leave();
          if (p[2] < ARRIVAL_GATE[2] - 150) gate.armed = true;
        }
        gate.last = j.place === 'cortex' ? [p[0], p[1], p[2]] : null;
      }
      if (MISSION) {
        feedFrame(wall);
        sinceSync += wall;
        if (sinceSync > 0.25) { sinceSync = 0; syncMission(); }
        // flying through the model boundary changes which model runs (a little slack either side, so that it does not flicker)
        if (j.place === 'cortex' && controller.context === 'explore' && !busy.current) {
          const z = controller.s.pos[2];
          if (j.station === 'circuit' && z < BOUNDARY_Z - 30) cross.current('array'); else if (j.station === 'array' && z > BOUNDARY_Z + 30) cross.current('circuit');
        }
      }
      if (j.place !== 'cortex') return;
      // the route's "explore" step: the player has really flown the craft
      if (!j.beats.explore) {
        const p = controller.s.pos;
        if (last && controller.steering && controller.context === 'explore' && !controller.auto) flown += Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]);
        last = [p[0], p[1], p[2]];
        if (flown > 40) j.tick('explore');
      }
      // the route's "point" step: a branch (not a cell body) has been aimed at for a moment
      // (for the mission the craft must have been flown by the player first: arriving with the mark on a branch is not aiming at one)
      { const p = controller.s.pos; if (at && controller.steering && controller.context === 'explore' && !controller.auto) steered += Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]); at = [p[0], p[1], p[2]]; }
      if (!j.beats.point || (MISSION && !useMission.getState().pointed)) {
        const h = useWorld.getState().hovered;
        pointed = h && (h.kind === 'cell' || h.kind === 'context') && h.part && h.part !== 'cell body' ? pointed + wall : 0;
        if (pointed > 0.45) { j.tick('point'); if (MISSION && steered > 8 && !controller.auto) useMission.getState().patch({ pointed: true }); }
      }
      // where the craft is, for the next visit (navigation state: kept apart from the experiment)
      sincePose += wall;
      if (sincePose > 2.5) { sincePose = 0; j.remember({ pose: controller.pose() }); }
    };
    return () => { rt.frame = null; };
  }, []);
  // ticks that follow from the experiment's own state
  useEffect(() => useLab.subscribe((s, p) => {
    const j = useJourney.getState();
    if (s.watched > p.watched && s.watched >= 1) j.tick('notice');
    if (s.lab === p.lab) return;
    if (s.lab.setup !== p.lab.setup && s.lab.history.length > 1) { j.tick('notice'); j.tick('change'); }
    const a = p.lab.contacts, b = s.lab.contacts;
    if (b.P1 && b.P2) j.tick('place');
    for (const id of ['P1', 'P2'] as const) if (a[id] && b[id] && (a[id]![0] !== b[id]![0] || a[id]![1] !== b[id]![1] || a[id]![2] !== b[id]![2])) j.tick('move');
  }), []);
  useEffect(() => { const j = useJourney.getState(); if (level !== 'observe' && j.beats.change && useLab.getState().lab.history.length > 1) j.tick('compare'); }, [level]);
  // the first change of a cause opens the linked trace once, so that the consequence can be read against the baseline
  useEffect(() => useLab.subscribe((s, p) => { if (!MISSION && p.lab.history.length === 1 && s.lab.history.length === 2 && s.lab.setup !== p.lab.setup && useJourney.getState().level === 'observe' && !useJourney.getState().beats.compare) { useJourney.getState().set({ level: 'understand' }); useWorld.getState().say('The trace is open: your run against the baseline, on the same axes.'); } }), []);
  // a contact in hand belongs to flying: it is put away by anything that takes the keys or the camera elsewhere
  useEffect(() => { if (tool && (ctl.context === 'pilot' || ctl.mode === 'orbit' || station !== 'circuit' || place !== 'cortex')) useLab.getState().setTool(null); }, [tool, ctl.context, ctl.mode, station, place]);

  // ── keys that belong to the journey rather than to flying ──────────────────────────────────────────────────────
  useEffect(() => {
    const A = controller.actions;
    A.pause = () => (useJourney.getState().station === 'circuit' ? togglePause() : setTaskPaused(!useTask.getState().paused));
    A.step = () => (useJourney.getState().station === 'circuit' ? stepOnce() : taskStep());
    A.focus = () => { const s = useWorld.getState().selected; if (s && s.kind !== 'link') focusOn(s.kind, s.id); else if (MISSION && useMission.getState().started && controller.padAim) useMission.setState({ explain: !useMission.getState().explain }); else useWorld.getState().say(useJourney.getState().place === 'bay' ? 'Select something first: the arm, the board, the brain.' : 'Select something first: click a neuron, a contact or an electrode.'); };
    A.overview = () => { if (controller.orbitLabel === 'Overview') controller.returnToFlight(); else { releasePilot(); controller.overview(useJourney.getState().place === 'bay' ? BAY_OVERVIEW : SPEC.overview); } };
    A.help = () => useWorld.getState().setPanel(useWorld.getState().panel === 'controls' ? null : 'controls');
    A.context = pilot;
    A.view = () => { const v = controller.viewKind === 'third' ? 'first' : 'third'; controller.setView(v); useJourney.getState().set({ viewKind: v }); useWorld.getState().say(v === 'first' ? 'First person: you are looking out of the craft. It is in the same place, aimed the same way.' : 'Third person: the camera follows your craft.'); };
    A.tool = () => { const l = useLab.getState(), sel = useWorld.getState().selected; takeTool(l.tool ? null : !l.lab.contacts.P1 ? 'P1' : !l.lab.contacts.P2 ? 'P2' : sel?.kind === 'site' && isContactId(sel.id) ? sel.id : 'P1'); };
    // one step back — what Escape does, and a controller's back button
    const stepBack = () => {
      const w = useWorld.getState(), j = useJourney.getState(), l = useLab.getState();
      if (MISSION) {
        if (useNav.getState().menu) { useNav.getState().openMenu(false); return; }
        { const mm = useMission.getState(); if (mm.explain || mm.bench || mm.log) { useMission.setState({ explain: false, bench: false, log: false }); return; } }
        if (useMission.getState().outcome) { useMission.setState({ outcome: false }); return; }
        if (replaying() && controller.context !== 'pilot') { stopReplay(); return; }
      }
      // from the most momentary thing to the most lasting: a drag in progress, a contact in hand, the captured mouse…
      if (controller.manipulating) { controller.cancelManip(); w.say('Move cancelled: the contact is back where it was.'); return; }
      if (l.tool) { l.setTool(null); return; }
      // a captured mouse is given back — by the browser itself as a rule, and here in case the key reaches the page
      if (controller.captured) { controller.release(); return; }
      // a control that has the keyboard gives it back next
      if (focusIsElsewhere()) { view.current?.focus({ preventScroll: true }); (document.activeElement as HTMLElement | null)?.blur?.(); view.current?.focus({ preventScroll: true }); return; }
      if (w.panel) { w.setPanel(null); return; }
      if (j.place === 'brain') { if (j.region) useJourney.setState({ region: null }); else if (MISSION) act.current.toBay(); return; }
      if (controller.context === 'pilot') { releasePilot(); return; }
      if (controller.mode === 'orbit') { controller.returnToFlight(); return; }
      if (w.reveal === 'isolate') { useWorld.setState({ reveal: 'explore' }); return; }
      if (w.selected) w.select(null);
    };
    back.current = stepBack;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !controller.captureKey) stepBack(); };
    // on the whole brain: Enter goes in, the arrow keys turn it, + and − move closer and away, 0 is the opening view
    const enter = (e: KeyboardEvent) => {
      if (MISSION && !focusIsElsewhere(e.target) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const nav = useNav.getState();
        if (nav.menu) {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') nav.moveMenu(e.key === 'ArrowDown' ? 1 : -1);
          else if (e.key === 'Enter') menuAct.current('guide');
          else if (e.code === 'KeyT') menuAct.current('travel');
          else if (e.code === 'KeyG') nav.openMenu(false);
          else return;
          e.preventDefault(); e.stopImmediatePropagation();
          return;
        }
        if (e.code === 'KeyX' && !e.repeat && useMission.getState().started) { useMission.setState({ explain: !useMission.getState().explain }); e.preventDefault(); return; }
        if (e.code === 'KeyG' && !e.repeat) { nav.openMenu(true); controller.clearHeld(); e.preventDefault(); return; }
        if (e.code === 'KeyN' && !e.repeat) { nav.patch({ guide: !nav.guide }); useWorld.getState().say(nav.guide ? 'Route hidden. The beacons and the map stay; N shows it again.' : 'Route shown.'); e.preventDefault(); return; }
      }
      if (MISSION && useJourney.getState().place !== 'brain' && !focusIsElsewhere(e.target) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        // Enter uses what is selected (or answers the card that is open); [ and ] change the value it shows
        if (e.key === 'Enter') { if (accept.current(false)) e.preventDefault(); return; }
        if (e.key === '[' || e.key === ']') { if (adjust.current(e.key === '[' ? -1 : 1)) e.preventDefault(); return; }
      }
      if (useJourney.getState().place !== 'brain' || focusIsElsewhere(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key, step = e.shiftKey ? 0.06 : 0.22;
      if (k === 'Enter') void (useJourney.getState().resume && useJourney.getState().visited ? act.current.resume() : act.current.enter());
      else if (k === 'ArrowLeft') brain.api?.nudge(-step, 0); else if (k === 'ArrowRight') brain.api?.nudge(step, 0);
      else if (k === 'ArrowUp') brain.api?.nudge(0, step); else if (k === 'ArrowDown') brain.api?.nudge(0, -step);
      else if (k === '+' || k === '=') brain.api?.nudge(0, 0, 0.87); else if (k === '-' || k === '_') brain.api?.nudge(0, 0, 1 / 0.87);
      else if (k === '0') brain.api?.home();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', esc); window.addEventListener('keydown', enter, true);
    const owner = () => { const o = controller.context === 'pilot' ? 'pilot' : focusIsElsewhere() ? 'interface' : 'observer'; if (useJourney.getState().owner !== o) useJourney.setState({ owner: o }); };
    const ownerSoon = () => setTimeout(owner, 0);
    // leaving the page: remember where the craft was, and write everything that is waiting to be stored
    const bye = () => { if (useJourney.getState().place === 'cortex') useJourney.getState().remember({ pose: controller.pose() }); flushSaved(); };
    document.addEventListener('focusin', owner); document.addEventListener('focusout', ownerSoon); window.addEventListener('pagehide', bye);
    return () => {
      window.removeEventListener('keydown', esc); window.removeEventListener('keydown', enter, true); document.removeEventListener('focusin', owner); document.removeEventListener('focusout', ownerSoon); window.removeEventListener('pagehide', bye);
      for (const k of ['pause', 'step', 'focus', 'overview', 'help', 'context', 'tool', 'view'] as const) delete A[k];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pilot, releasePilot, takeTool]);
  useEffect(() => { useJourney.setState({ owner: ctl.context === 'pilot' ? 'pilot' : focusIsElsewhere() ? 'interface' : 'observer' }); }, [ctl.context]);

  // ── a game controller: the same actions, from its sticks and buttons ───────────────────────────────────────────
  useEffect(() => startPad({
    place: () => useJourney.getState().place,
    goIn: () => { const j = useJourney.getState(); if (j.resume && j.visited) act.current.resume(); else act.current.enter(); },
    fromSurface: () => act.current.enter(),
    leave: () => act.current.leave(),
    back: () => back.current(),
    otherStation: () => { const j = useJourney.getState(); if (j.place === 'bay') { if (useMission.getState().started) (j.visited ? act.current.resumeMission : act.current.toBrain)(); return; } act.current.goStation(j.station === 'circuit' ? 'array' : 'circuit'); },
    pilot: () => act.current.pilot(),
    // in the mission the d-pad's left and right change the value of what is selected, when it has one
    takeTool: (id) => { if (MISSION && adjust.current(id === 'P1' ? -1 : 1)) return; act.current.takeTool(id); },
    accept: () => { if (MISSION) return accept.current(true); const j = useJourney.getState(); if (j.place !== 'cortex' || j.station !== 'array' || j.declared) return false; j.set({ declared: true }); return true; },
    say: (text) => useWorld.getState().say(text),
    wake: () => audio.unlock(),
    pointRegion: (r) => { const cur = useJourney.getState().hoverRegion; if (cur?.id !== r?.id) useJourney.setState({ hoverRegion: r ? { id: r.id, name: r.name } : null }); },
    menu: MISSION ? { open: () => useNav.getState().menu, toggle: () => { const n = useNav.getState(); n.openMenu(!n.menu); if (!n.menu) audio.sfx('select'); }, move: (by) => { useNav.getState().moveMenu(by); audio.sfx('select'); }, act: (what) => menuAct.current(what) } : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  // ── going in and coming back out ───────────────────────────────────────────────────────────────────────────────
  const enter = useCallback(async (resume = false) => {
    const j = useJourney.getState();
    if (busy.current || j.place !== 'brain') return;
    busy.current = true;
    setStudio(false); useWorld.getState().setPanel(null);
    const entry = useAtlas.getState().structures.get(ENTRY_ID);
    j.tick('arrive'); j.tick('enter');
    j.set({ place: 'entering', region: null, hoverRegion: null, entry: entry ? { id: entry.id, name: entry.name } : j.entry });
    setPreload(true);
    void startTask();
    const still = useWorld.getState().reducedMotion;
    setVeilSays('scale'); setVeil('in'); audio.sfx('depart');
    await Promise.all([brain.api?.dive(still) ?? Promise.resolve(), wait(still ? 500 : 1500)]);
    setVeil('hold');
    await wait(still ? 250 : 520);
    // the tissue: the craft comes down from above (the side of the surface) and settles beside the reconstructed neuron
    // — or flies back to where it was left. Either way it is the craft that moves, and the first movement key takes it over.
    const saved = resume ? j.resume : null;
    const to = saved?.pose ?? poseAt(MISSION ? ARRIVAL : HOME);
    if (MISSION) controller.home(MISSION_FROM.pos, ARRIVAL.lookAt); else controller.home(ARRIVE_FROM.pos, HOME.lookAt);
    useJourney.getState().set({ place: 'cortex', visited: true, station: 'circuit' });
    if (MISSION && !useMission.getState().inTissue) useMission.getState().patch({ inTissue: true });
    setVeilSays('scale');
    setTaskPaused(true); replay();
    controller.glideTo(to, false);
    setVeil('none'); audio.sfx('arrive');
    requestAnimationFrame(() => view.current?.focus({ preventScroll: true }));
    busy.current = false;
  }, []);
  const leave = useCallback(async () => {
    const j = useJourney.getState();
    if (busy.current || j.place !== 'cortex') return;
    busy.current = true;
    releasePilot(); controller.release(); controller.cancelManip(); useLab.getState().setTool(null);
    j.remember({ pose: controller.pose() });
    useJourney.setState({ resume: { lab: saveLab(useLab.getState().lab), pose: controller.pose(), station: j.station } });
    const still = useWorld.getState().reducedMotion;
    setVeil('hold');
    await wait(still ? 200 : 420);
    setPaused(true); setTaskPaused(true);
    j.tick('return');
    useJourney.getState().set({ place: 'leaving' });
    // let the brain become the full stage again before its camera is asked to move
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    setVeil('none');
    await (brain.api?.rise(still) ?? Promise.resolve());
    useJourney.getState().set({ place: 'brain' });
    busy.current = false;
  }, [releasePilot]);
  const placeAtArm = useCallback((id: ContactId) => {
    if (useJourney.getState().station !== 'circuit') { useWorld.getState().say('P1 and P2 record the five-cell circuit. Go to the circuit first.'); return; }
    putDown(id, armPoint());
  }, [putDown]);
  // ── the mission: the bay, and the ways between the bay, the brain and the tissue ──────────────────────────────
  const toBrain = useCallback(async () => {
    const j = useJourney.getState();
    if (busy.current || j.place !== 'bay') return;
    busy.current = true;
    releasePilot(); stopReplay(); controller.release(); useWorld.getState().select(null); useWorld.getState().setPanel(null);
    bayPose.current = controller.pose();
    const still = useWorld.getState().reducedMotion;
    setVeilSays('bay'); setVeil('hold');
    await wait(still ? 250 : 620);
    useJourney.setState({ place: 'brain', region: null });
    await wait(still ? 200 : 520);
    setVeil('none');
    busy.current = false;
  }, [releasePilot]);
  const toBay = useCallback(async () => {
    const j = useJourney.getState();
    if (busy.current || j.place !== 'brain') return;
    busy.current = true;
    const still = useWorld.getState().reducedMotion;
    setVeilSays('bay'); setVeil('hold');
    await wait(still ? 250 : 520);
    useJourney.setState({ place: 'bay', region: null, hoverRegion: null });
    controller.setPose(bayPose.current ?? poseAt(BAY_HOME)); controller.snapCamera();
    await wait(still ? 200 : 420);
    setVeil('none'); setVeilSays('scale');
    requestAnimationFrame(() => view.current?.focus({ preventScroll: true }));
    busy.current = false;
  }, []);
  /** Through the uplink gate: from the tissue straight to the bay, where what was recorded is decoded and used. */
  const uplink = useCallback(async () => {
    const j = useJourney.getState();
    if (busy.current || j.place !== 'cortex') return;
    busy.current = true;
    releasePilot(); controller.release(); controller.cancelManip(); useLab.getState().setTool(null);
    // the craft is remembered at the recording array's viewpoint — not in the gate, where coming back would leave at once
    const pose = poseAt(DEST['cx-recording'].view);
    j.remember({ pose });
    useJourney.setState({ resume: { lab: saveLab(useLab.getState().lab), pose, station: 'array' } });
    const still = useWorld.getState().reducedMotion;
    setVeilSays('uplink'); setVeil('hold'); audio.sfx('depart');
    await wait(still ? 250 : 760);
    setPaused(true); setTaskPaused(true);
    j.tick('return');
    useWorld.getState().select(null);
    useJourney.setState({ place: 'bay', region: null, hoverRegion: null });
    controller.setPose(poseAt(DEST['hq-decoder'].view)); controller.snapCamera();
    await wait(still ? 200 : 520);
    setVeil('none'); setVeilSays('scale'); audio.sfx('arrive');
    requestAnimationFrame(() => view.current?.focus({ preventScroll: true }));
    busy.current = false;
  }, [releasePilot]);
  /**
   * Assisted travel: the craft is taken to a destination now — through the places in between when it is somewhere
   * else. Offered for places the player has found. It moves the observer only; no model is touched by it.
   */
  const travel = useCallback(async (id: DestId) => {
    const d = DEST[id];
    stopReplay(); releasePilot();
    for (let guard = 0; guard < 4; guard++) {
      const here = useJourney.getState().place;
      if (here === d.place || (d.place === 'brain' && here === 'brain')) break;
      if (here === 'bay') await toBrain();
      else if (here === 'brain') { if (d.place === 'bay') await toBay(); else await enter(false); }
      else if (here === 'cortex') { if (d.place === 'bay') await uplink(); else await leave(); }
      else await wait(300);
    }
    if (useJourney.getState().place !== d.place) return;
    useNav.getState().setTarget(id, 'player');
    if (d.place === 'brain') { brain.api?.face(ENTRY_ID); return; }
    controller.glideTo(poseAt(d.view), false);
    audio.sfx('nav');
    view.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [releasePilot]);
  /** Begin: show the problem. The arm, and the baseline test replayed on it. */
  const begin = useCallback(async () => {
    const m = useMission.getState();
    if (!m.started) m.patch({ started: true });
    view.current?.focus({ preventScroll: true });
    if (useJourney.getState().place !== 'bay') return;
    controller.glideTo(poseAt(armView(controller.aspect)), false);
    await bootMission();
    const run = boot.baselineRun;
    if (run && !useMission.getState().sawBaseline && useJourney.getState().place === 'bay') {
      startReplay(run, 'Baseline — the interface as found', true, () => { const mm = useMission.getState(); mm.patch({ sawBaseline: true, last: mm.last ?? summarise(run) }); mm.tell(firstLook(summarise(run))); syncMission(); });
    }
  }, []);
  /** Straight back to where the craft was left in the tissue (the brain is passed through, not stopped at). */
  const resumeMission = useCallback(async () => {
    if (useJourney.getState().place === 'bay') await toBrain();
    if (useJourney.getState().place === 'brain') await enter(true);
  }, [toBrain, enter]);
  // crossing the model boundary in the tissue: which model runs (nothing of one is handed to the other)
  const cross = useRef<(s: 'circuit' | 'array') => void>(() => undefined);
  cross.current = (to) => {
    const j = useJourney.getState();
    if (to === 'array') {
      useLab.getState().setTool(null); setPaused(true); setTaskPaused(false);
      const first = !j.declared;
      // each place starts with the world and one result on screen; the traces come back with one press
      j.set({ station: 'array', declared: true, level: 'observe' });
      if (first) useMission.getState().tell('Model boundary. From here a DIFFERENT model runs: 24 units, each firing more for one direction of an intended movement, recorded by 8 contacts. Nothing computed in the five-cell circuit feeds it — what the two share is one rule: a contact counts a spike that crosses its threshold.');
      else useWorld.getState().say('Model boundary: the population model runs from here. The five-cell circuit is paused.');
    } else {
      releasePilot(); setTaskPaused(true); replay();
      j.set({ station: 'circuit' });
      useWorld.getState().say('Model boundary: back at the five-cell circuit. The population model is paused.');
    }
  };
  /** A / Enter: answer the card that is open, or use the selected thing. `aimed` = only if the centre mark is on it (a controller). */
  const accept = useRef<(aimed: boolean) => boolean>(() => false);
  accept.current = (aimed) => {
    const j = useJourney.getState(), m = useMission.getState();
    if (m.bench) { hooks.studio(BENCHES[m.benchIndex].id); return true; }
    if (m.explain || m.log) { useMission.setState({ explain: false, log: false }); return true; }
    if (m.outcome) { if (nextDrill()) void startDrill(); else useMission.setState({ outcome: false }); return true; }
    if (j.place === 'bay' && !m.started) { void begin(); return true; }
    if (j.place !== 'bay' && j.place !== 'cortex') return false;
    const sel = useWorld.getState().selected, use = useFor(sel);
    if (!use || use.busy || !sel) return false;
    if (aimed) { const at = controller.aimPoint(), hit = at ? controller.hitAt(at[0], at[1]) : null; if (!hit || hit.kind !== sel.kind || hit.id !== sel.id) return false; }
    use.run();
    return true;
  };
  /** The list of destinations: guide to the marked row, or take the craft there (found places only). */
  const menuAct = useRef<(what: 'guide' | 'travel') => void>(() => undefined);
  menuAct.current = (what) => {
    const nav = useNav.getState(), d = DEST[MENU[nav.menuIndex]];
    if (what === 'travel') { if (d.place !== 'bay' && !nav.discovered[d.id] && d.id !== 'brain-motor') { useWorld.getState().say('Direct travel opens once you have found a place yourself. “Guide me there” draws the route.'); return; } nav.openMenu(false); void act.current.travel(d.id); return; }
    nav.setTarget(d.id, 'player'); nav.patch({ guide: true }); nav.openMenu(false); audio.sfx('nav');
    useWorld.getState().say(`Route to ${d.name}.`);
  };
  const adjust = useRef<(by: 1 | -1) => boolean>(() => false);
  adjust.current = (by) => {
    const j = useJourney.getState();
    if (useMission.getState().bench) { const n = BENCHES.length; useMission.setState({ benchIndex: (useMission.getState().benchIndex + by + n) % n }); audio.sfx('select'); return true; }
    if ((j.place !== 'bay' && j.place !== 'cortex') || controller.context === 'pilot') return false;
    const a = adjustFor(useWorld.getState().selected);
    if (!a) return false;
    if (by < 0 ? !a.atMin : !a.atMax) a.step(by);
    return true;
  };
  useEffect(() => {
    hooks.toBrain = () => void toBrain(); hooks.pilot = pilot;
    hooks.studio = (w) => useShell.getState().go((w as 'chip' | 'signal' | 'experiment' | 'decoder' | 'interface' | undefined) ?? 'chip');
  }, [toBrain, pilot]);
  const mActs: MissionActs = { begin: () => void begin(), resume: () => void resumeMission(), toBrain: () => void toBrain(), toBay: () => void toBay(), enter: () => void enter(), pilot, hint: () => useMission.setState({ hint: true }), destinations: () => useNav.getState().openMenu(true) };

  const acts: HudActions & { toBay: () => void; toBrain: () => void; resumeMission: () => void; uplink: () => Promise<void>; travel: (id: DestId) => Promise<void> } = { uplink, travel, enter: () => void enter(), leave: () => void leave(), resume: () => void enter(true), goStation, pilot, select, takeTool, placeAtArm, toBay: () => void toBay(), toBrain: () => void toBrain(), resumeMission: () => void resumeMission() };
  const act = useRef(acts);
  act.current = acts;

  // HUD buttons pressed with the pointer do not take the keyboard away from the world (fields, sliders and lists do,
  // as controls should; a button reached with Tab keeps the focus and Space presses it, as buttons should)
  const keepKeys = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    if (!t.closest('button') || t.closest('[data-takes-focus]')) return;
    e.preventDefault();
    if (useJourney.getState().place === 'cortex' || useJourney.getState().place === 'bay') view.current?.focus({ preventScroll: true });
  };
  const inCortex = place === 'cortex', inBay = place === 'bay', flying = inCortex || inBay, brainAs = place === 'cortex' ? 'map' : 'stage';
  const mode = ctl.context === 'pilot' ? 'pilot' : ctl.mode === 'orbit' ? 'inspect' : 'explore';
  return (
    <div className={`journey place-${place}${MISSION ? ' mission' : ''}${ctl.captured ? ' captured' : ''}${tool ? ' placing' : ''}`} data-mission={MISSION ? '1' : '0'} data-testid="journey" data-place={place} data-station={station} data-level={level} data-mode={ctl.mode} data-context={ctl.context} data-captured={ctl.captured ? '1' : '0'}
      data-input={mode} data-pad={ctl.pad ? '1' : '0'} data-view={ctl.viewKind} data-travelling={ctl.travelling ? '1' : '0'} data-tool={tool ?? ''} data-reveal={reveal} onMouseDown={keepKeys} onClick={() => studio && setStudio(false)}>
      <div className="jc-layer" aria-hidden={!flying}>
        <div ref={view} className="jc-view" data-world-view tabIndex={flying ? 0 : -1} role="application" aria-label="The tissue. W A S D and E Q fly your craft, drag to look, click to select, Space pauses the model. A game controller works too: left stick flies, right stick looks. The “Go to” list selects any cell, contact or electrode without the pointer." data-testid="world-view">
          {MISSION && <div className={`jc-stage${inBay ? '' : ' off'}`} data-testid="bay-stage"><BayStage active={inBay} /></div>}
          {preload && <div className={`jc-stage${inBay ? ' off' : ''}`}><CortexStage active={inCortex || place === 'entering'} on={!inBay} mission={MISSION} /></div>}
        </div>
        <div className="jc-vignette" aria-hidden="true" />
      </div>
      <div className={`jb-layer as-${brainAs}`} data-testid="brain-layer" data-as={brainAs}>
        <BrainStage mode={brainAs} active={place !== 'cortex' && place !== 'bay'} labels={MISSION} />
        {brainAs === 'stage' && <div className="jb-lens" aria-hidden="true" />}
        {brainAs === 'map' && <button type="button" className="jb-mapbtn" onClick={() => void leave()} data-testid="map" title="Back out to the whole brain. Your experiment and your contacts stay as they are."><span>You are here · back to the brain</span></button>}
      </div>
      <div className={`j-veil ${veil}`} aria-hidden={veil === 'none'} data-testid="veil" data-veil={veil}>
        <div className="j-veil-text">
          {veilSays === 'uplink'
            ? <><p className="j-scale"><span>the tissue</span><i>→</i><b>the bay</b></p><p>Eight streams of spike counts leave the tissue. In the bay a <b>decoder</b> turns them into a movement — that part is engineering, not biology.</p></>
            : veilSays === 'bay'
            ? <><p className="j-scale"><span>the bay</span><i>↔</i><b>the atlas brain</b></p><p>The bay is a staging room of this game. The brain is the atlas: <b>measured</b> anatomy, at its own scale.</p></>
            : <><p className="j-scale"><span>15 cm</span><i>→</i><span>1 mm</span><i>→</i><b>100 µm</b></p><p>The atlas ends at the surface. What follows is an <b>illustrative</b> block of cortex with models running in it — not cells from this brain.</p></>}
        </div>
      </div>
      <Hud act={act.current} studio={studio} setStudio={setStudio} mission={MISSION} />
      {MISSION && <MissionHud act={mActs} />}
      {MISSION && <NavHud place={place === 'bay' || place === 'cortex' || place === 'brain' ? place : null} act={{ travel: (id) => void travel(id) }} />}
      {/* in the mission the traces and their transport belong to the deeper levels of explanation */}
      {inCortex && (!MISSION || level !== 'observe') && <Dock onPilot={pilot} />}
    </div>
  );
}

// test and inspection hook (read-only use)
if (typeof window !== 'undefined') (window as unknown as { __journey?: unknown }).__journey = { store: useJourney, spec: SPEC, stage, exemplar: useExemplar };
