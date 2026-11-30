// A game controller in the world: read once a frame and turned into exactly the things the keys and the pointer do.
// The pure part — dead zones, the response curve, which controller to listen to, what the buttons are called — is
// ../gamepad.ts; what each button does is listed there too (PAD_HELP), for the Controls panel.
//
// It is an input of the OBSERVER and of the world's own actions. Nothing here touches a model: the sticks reach the
// craft through `controller.setPad`, the select button is a click at the centre mark (`controller.aimDown`), and every
// other button calls an action that a key or an on-screen button already calls.
import { create } from 'zustand';
import { controller } from '../controller';
import { SPEEDS_UM_S } from '../flight';
import { B, BUTTON_NAME, familyOf, holdStep, newHold, pickPad, pressed, readPad, released, shortName, type PadButton, type PadFamily, type PadFrame, type RawPad } from '../gamepad';
import type { ContactId } from '../model/journey';
import { brain } from './BrainStage';

const STORE = 'hbci.world.pad.v1';
function loadInvert(): boolean { try { return (JSON.parse(localStorage.getItem(STORE) ?? '{}') as { invertY?: unknown }).invertY === true; } catch { return false; } }

interface PadState {
  /** A usable controller is connected (the browser shows one only after a button on it has been pressed). */
  connected: boolean;
  name: string;
  family: PadFamily;
  /** It reports the standard layout. If not, the same button numbers are used and some may be in other places. */
  standard: boolean;
  /** Pushing the right stick up looks down. */
  invertY: boolean;
  setInvertY: (v: boolean) => void;
}
export const usePad = create<PadState>((set) => ({
  connected: false, name: '', family: 'generic', standard: true, invertY: loadInvert(),
  setInvertY: (v) => { set({ invertY: v }); try { localStorage.setItem(STORE, JSON.stringify({ invertY: v })); } catch { /* not remembered */ } },
}));
/** The names printed on the connected controller's buttons — or null while the keys and the pointer are what is in use. */
export function padNames(): Record<PadButton, string> | null { return controller.padAim && usePad.getState().connected ? BUTTON_NAME[usePad.getState().family] : null; }

export interface PadActions {
  place: () => 'bay' | 'brain' | 'entering' | 'cortex' | 'leaving';
  /** On the whole brain: go in (back to where the player was, if there is such a place). */
  goIn: () => void;
  fromSurface: () => void;
  leave: () => void;
  /** One step back, exactly as Escape does it. */
  back: () => void;
  otherStation: () => void;
  pilot: () => void;
  takeTool: (id: ContactId) => void;
  /** The one-time statement at the array is on screen: accept it. True if it was. */
  accept: () => boolean;
  say: (text: string) => void;
  /** On the whole brain: the region under the middle of the view. */
  pointRegion?: (r: { id: string; name: string } | null) => void;
  /** A button was pressed (for things a browser allows only after a gesture). */
  wake?: () => void;
  /** The list of destinations (the mission): is it open, open or close it, move the mark, act on the marked row. */
  menu?: { open: () => boolean; toggle: () => void; move: (by: number) => void; act: (what: 'guide' | 'travel') => void };
}

/** Start listening. Returns the function that stops it. */
export function startPad(a: PadActions): () => void {
  let raf = 0, last = performance.now(), index = -1, prev: PadFrame | null = null, seen = '';
  const view = newHold();
  let flick = 0, scan = 0, padAt = -1e9, wasPilot = false, waitRest = false;
  const read = (): Array<RawPad | null> => { try { return Array.from((navigator.getGamepads?.() ?? []) as ArrayLike<RawPad | null>); } catch { return []; } };
  // nothing is being asked any more: let go of whatever the controller was holding
  const rest = () => { if (prev) { controller.aimUp(); controller.setPad(null); prev = null; view.t = 0; view.fired = false; } };
  const speed = (by: number) => { controller.changeSpeed(by); a.say(a.place() === 'bay' ? `Speed: ${controller.s.speedLevel + 1} of ${SPEEDS_UM_S.length}.` : `Speed: ${SPEEDS_UM_S[controller.s.speedLevel]} µm/s.`); };
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    const pads = read();
    index = pickPad(pads, index);
    const raw = index >= 0 ? pads[index] : null;
    if (!raw) {
      if (seen) { seen = ''; usePad.setState({ connected: false }); a.say('The controller is gone. The keys and the mouse work as before.'); }
      rest();
      return;
    }
    if (document.hidden) { rest(); return; }
    const f = readPad(raw, { invertY: usePad.getState().invertY });
    if (raw.id !== seen) {
      seen = raw.id;
      const family = familyOf(raw.id), n = BUTTON_NAME[family], standard = raw.mapping === 'standard';
      usePad.setState({ connected: true, name: shortName(raw.id), family, standard });
      a.say(`${a.place() === 'cortex' || a.place() === 'bay' ? `Controller connected: the left stick flies, the right stick looks, ${n.south} selects, ${n.east} goes back. Press the right stick for every button.` : `Controller connected: the sticks turn the brain, ${n.south} goes in.`}${standard ? '' : ' It did not report the standard layout, so some buttons may be in other places.'}`);
    }
    // the first reading only says what is already held: a button that woke the controller up does nothing else
    if (!prev) { prev = f; return; }
    const went = pressed(prev, f), let_ = released(prev, f), hit = (b: number) => went.includes(b);
    prev = f;
    // (a browser may or may not count a controller's button as the gesture that lets sound start: asking is harmless)
    if (went.length) a.wake?.();
    // whatever is done with the controller, it is what points from now on (until the pointer moves over the view)
    if (f.active) controller.aimWithPad();
    const place = a.place();
    // the list of destinations is open: the controller chooses from it, and the craft holds still
    if (a.menu?.open()) {
      controller.aimUp(); controller.setPad(null);
      const y = f.move[1];
      if (hit(B.up) || (y > 0.6 && flick <= 0)) { a.menu.move(-1); flick = 0.22; }
      else if (hit(B.down) || (y < -0.6 && flick <= 0)) { a.menu.move(1); flick = 0.22; }
      flick = Math.abs(y) < 0.3 ? 0 : flick - dt;
      if (hit(B.south)) a.menu.act('guide'); else if (hit(B.west)) a.menu.act('travel'); else if (hit(B.east) || hit(B.view)) a.menu.toggle();
      view.t = 0; view.fired = false;
      return;
    }
    if (place === 'brain') {
      if (a.menu && hit(B.view)) { a.menu.toggle(); return; }
      controller.setPad(null);
      const tx = f.move[0] + f.look[0], ty = f.move[1] + f.look[1];
      if (tx !== 0 || ty !== 0 || f.lift !== 0) brain.api?.nudge(tx * 1.7 * dt, ty * 1.2 * dt, Math.exp(-f.lift * 0.9 * dt));
      // what the middle of the view is on is what the controller points at: the region there is named
      // (only while the controller is what is being used: a pointer that moves over the brain names what it is on)
      if (f.active) padAt = now;
      if (++scan % 8 === 0 && now - padAt < 1500) a.pointRegion?.(brain.api?.pickCentre() ?? null);
      if (hit(B.south) || hit(B.menu)) a.goIn(); else if (hit(B.west)) a.fromSurface(); else if (hit(B.east)) a.back();
      return;
    }
    if (place !== 'cortex' && place !== 'bay') { controller.aimUp(); controller.setPad(null); return; }
    // an open panel is read, not flown past: the right stick scrolls it instead of turning the craft
    const sheet = document.querySelector<HTMLElement>('.j-panel');
    if (sheet && f.look[1] !== 0) sheet.scrollTop -= f.look[1] * 1100 * dt;
    // The arm was given back (by the player, or by the game when a result opened) while the stick was still pushed:
    // that push was an intention for the arm, not a wish to fly. The craft waits until the stick has come back to rest.
    if (wasPilot && controller.context !== 'pilot') waitRest = true;
    wasPilot = controller.context === 'pilot';
    if (waitRest && Math.hypot(f.move[0], f.move[1]) < 0.12) waitRest = false;
    const mv = waitRest ? [0, 0] : f.move;
    controller.setPad({ fwd: mv[1], right: mv[0], up: f.lift, lookX: sheet ? 0 : f.look[0], lookY: sheet ? 0 : f.look[1], brake: f.down[B.west] });
    if (hit(B.south) && !a.accept()) controller.aimDown();
    if (let_.includes(B.south)) controller.aimUp();
    if (hit(B.east)) a.back();
    if (hit(B.north)) controller.act('view');
    if (hit(B.rb)) speed(1);
    if (hit(B.lb)) speed(-1);
    if (hit(B.up)) { if (controller.mode === 'orbit') controller.returnToFlight(); else controller.act('focus'); }
    if (hit(B.down)) controller.act('pause');
    if (hit(B.left)) a.takeTool('P1');
    if (hit(B.right)) a.takeTool('P2');
    if (hit(B.ls)) controller.act('overview');
    if (hit(B.rs)) controller.act('help');
    if (hit(B.menu)) a.pilot();
    const v = holdStep(view, f.down[B.view], dt);
    if (v === 'tap') { if (a.menu) a.menu.toggle(); else a.otherStation(); } else if (v === 'hold') a.leave();
  };
  raf = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(raf); if (prev) { controller.aimUp(); controller.setPad(null); } usePad.setState({ connected: false }); };
}
