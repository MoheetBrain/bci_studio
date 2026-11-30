// A game controller as an input of the world — the pure part: no browser, no three.js (tests/world-gamepad.test.ts).
//
// A controller may do exactly what the keys and the mouse may do: move an OBSERVER, point, and press the world's own
// actions. It never reaches a model. In Decoder Pilot its left stick is the intended velocity, as the movement keys
// are, and nothing else about that task changes.
//
// Layout: the browser's "standard" mapping (W3C Gamepad). Axes 0/1 are the left stick and 2/3 the right one, with y
// growing DOWNWARDS; buttons 0–3 are the face buttons by position (bottom, right, left, top), 4/5 the shoulders, 6/7
// the triggers (analog), 8/9 the two centre buttons, 10/11 the stick presses, 12–15 the d-pad (up, down, left, right).
// Buttons are named by position here, because the letter printed on them differs between makers.

export const B = { south: 0, east: 1, west: 2, north: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, ls: 10, rs: 11, up: 12, down: 13, left: 14, right: 15 } as const;
export type PadButton = keyof typeof B;
export const PAD_BUTTONS = 16;

/** What the browser reports for one controller (the part that is used). */
export interface RawPad {
  id: string;
  index?: number;
  mapping?: string;
  connected?: boolean;
  axes: ArrayLike<number>;
  buttons: ArrayLike<{ pressed?: boolean; value?: number } | number>;
}

/** One reading of a controller, as the player means it. */
export interface PadFrame {
  /** Left stick after the dead zone: x to the right, y FORWARD (up on the stick). Never longer than 1. */
  move: [number, number];
  /** Right stick after the dead zone and the response curve: x to the right, y UP. */
  look: [number, number];
  /** Right trigger minus left trigger: +1 up … −1 down. */
  lift: number;
  /** Which buttons are down, by index. */
  down: boolean[];
  /** Anything is off rest. */
  active: boolean;
}
export const REST: PadFrame = { move: [0, 0], look: [0, 0], lift: 0, down: new Array<boolean>(PAD_BUTTONS).fill(false), active: false };

/** Inside this the stick is at rest (worn sticks do not centre exactly). */
export const STICK_DEAD = 0.16;
export const TRIGGER_DEAD = 0.06;
/** Turning: small deflections turn slowly, so that a branch can be aimed at; the full throw is still the full rate. */
export const LOOK_CURVE = 1.7;
/** Turn rates at full deflection, rad/s. */
export const PAD_YAW_RAD_S = 2.3;
export const PAD_PITCH_RAD_S = 1.6;
/** In Decoder Pilot, a stick pushed less than this far asks for the slow ("precise") intent. */
export const PILOT_SLOW_BELOW = 0.5;

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** A stick: nothing inside the dead zone, the rest rescaled to 0…1 so there is no step at its edge, never longer than 1. */
export function stick(x: number, y: number, dead = STICK_DEAD): [number, number] {
  const fx = num(x), fy = num(y), n = Math.hypot(fx, fy);
  if (n <= dead) return [0, 0];
  const k = Math.min(1, (n - dead) / (1 - dead)) / n;
  return [fx * k, fy * k];
}
/** Keep the direction, reshape the length: length^power. */
export function curved(v: readonly [number, number], power = LOOK_CURVE): [number, number] {
  const n = Math.hypot(v[0], v[1]);
  if (n < 1e-9) return [0, 0];
  const k = Math.pow(Math.min(1, n), power) / n;
  return [v[0] * k, v[1] * k];
}
export function trigger(v: number, dead = TRIGGER_DEAD): number {
  const f = num(v);
  return f <= dead ? 0 : Math.min(1, (f - dead) / (1 - dead));
}
// How far a button is pressed, 0…1. A trigger pulled a little is already "pressed" to the browser: its value is what counts,
// and "pressed" stands in only where no value is given.
function valueOf(b: RawPad['buttons'][number] | undefined): number {
  if (typeof b === 'number') return num(b);
  if (!b) return 0;
  const v = num(b.value);
  return v > 0 ? Math.min(1, v) : b.pressed ? 1 : 0;
}

/** Read a controller. `invertY`: pushing the right stick up looks DOWN (as some players prefer). */
export function readPad(raw: RawPad | null | undefined, opts: { invertY?: boolean } = {}): PadFrame {
  if (!raw || raw.connected === false) return REST;
  const ax = (i: number) => num(raw.axes[i]);
  const m = stick(ax(0), ax(1)), l = curved(stick(ax(2), ax(3)));
  const down: boolean[] = [];
  for (let i = 0; i < PAD_BUTTONS; i++) down.push(valueOf(raw.buttons[i]) > 0.5);
  const lift = trigger(valueOf(raw.buttons[B.rt])) - trigger(valueOf(raw.buttons[B.lt]));
  const move: [number, number] = [m[0], -m[1] || 0], look: [number, number] = [l[0], (opts.invertY ? l[1] : -l[1]) || 0];
  return { move, look, lift, down, active: move[0] !== 0 || move[1] !== 0 || look[0] !== 0 || look[1] !== 0 || lift !== 0 || down.some(Boolean) };
}

/** Buttons that went down between two readings. */
export function pressed(prev: PadFrame | null, cur: PadFrame): number[] {
  const out: number[] = [];
  for (let i = 0; i < PAD_BUTTONS; i++) if (cur.down[i] && !(prev?.down[i])) out.push(i);
  return out;
}
/** Buttons that were let go between two readings. */
export function released(prev: PadFrame | null, cur: PadFrame): number[] {
  const out: number[] = [];
  for (let i = 0; i < PAD_BUTTONS; i++) if (!cur.down[i] && prev?.down[i]) out.push(i);
  return out;
}

/** A button with two meanings: a tap, or a hold of `longS` seconds (which acts once, while still held). */
export interface Hold { t: number; fired: boolean }
export const newHold = (): Hold => ({ t: 0, fired: false });
export function holdStep(h: Hold, down: boolean, dt: number, longS = 0.7): 'tap' | 'hold' | null {
  if (down) {
    h.t += Math.max(0, dt) || 1e-6;
    if (!h.fired && h.t >= longS) { h.fired = true; return 'hold'; }
    return null;
  }
  const tap = h.t > 0 && !h.fired;
  h.t = 0; h.fired = false;
  return tap ? 'tap' : null;
}

const usable = (p: RawPad | null | undefined): p is RawPad => !!p && p.connected !== false && p.axes.length >= 4 && p.buttons.length >= 12;
/**
 * Which of the connected controllers to listen to: the one in use stays in use; another takes over when one of its
 * buttons is pressed while the present one is at rest. Returns its place in the list, or −1.
 */
export function pickPad(pads: ArrayLike<RawPad | null | undefined>, current: number): number {
  const cur = usable(pads[current]) ? current : -1;
  if (cur >= 0 && readPad(pads[cur]).active) return cur;
  for (let i = 0; i < pads.length; i++) if (i !== cur && usable(pads[i]) && readPad(pads[i]).down.some(Boolean)) return i;
  if (cur >= 0) return cur;
  for (let i = 0; i < pads.length; i++) if (usable(pads[i])) return i;
  return -1;
}

/** What the left stick asks of the decoder task: a direction (x right, y up) and whether it is the slow intent. */
export function pilotIntent(move: readonly [number, number], brake: boolean): { x: number; y: number; slow: boolean } {
  const n = Math.hypot(move[0], move[1]);
  if (n === 0) return { x: 0, y: 0, slow: false };
  return { x: move[0], y: move[1], slow: brake || n < PILOT_SLOW_BELOW };
}

// ── what the buttons are called, and what they do ───────────────────────────────────────────────────────────────
export type PadFamily = 'xbox' | 'playstation' | 'nintendo' | 'generic';
export function familyOf(id: string): PadFamily {
  const s = id.toLowerCase();
  if (/dualsense|dualshock|playstation|sony|054c/.test(s)) return 'playstation';
  if (/nintendo|switch|joy-?con|pro controller|057e/.test(s)) return 'nintendo';
  if (/xbox|xinput|microsoft|045e/.test(s)) return 'xbox';
  return 'generic';
}
/** The maker's name for the controller, without the vendor and product numbers the browser appends. */
export function shortName(id: string): string {
  const s = id.replace(/\((?:[^()]*(?:vendor|product|standard gamepad)[^()]*)\)/gi, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').replace(/\s+/g, ' ').trim();
  return s || 'Controller';
}
const XBOX: Record<PadButton, string> = { south: 'A', east: 'B', west: 'X', north: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', view: 'View', menu: 'Menu', ls: 'L-stick press', rs: 'R-stick press', up: 'D-pad ↑', down: 'D-pad ↓', left: 'D-pad ←', right: 'D-pad →' };
export const BUTTON_NAME: Record<PadFamily, Record<PadButton, string>> = {
  xbox: XBOX,
  generic: XBOX,
  playstation: { ...XBOX, south: '✕', east: '○', west: '□', north: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', view: 'Create', menu: 'Options', ls: 'L3', rs: 'R3' },
  // by position: on these the bottom button is printed B and the right one A
  nintendo: { ...XBOX, south: 'B', east: 'A', west: 'Y', north: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', view: '−', menu: '+' },
};
export type PadControl = PadButton | 'lstick' | 'rstick';
export function controlName(family: PadFamily, c: PadControl): string { return c === 'lstick' ? 'Left stick' : c === 'rstick' ? 'Right stick' : BUTTON_NAME[family][c]; }

/** Everything a controller does in the world, for the Controls panel. The code that acts on it is journey/pad.ts. */
export const PAD_HELP: Array<{ group: string; rows: Array<[PadControl[], string]> }> = [
  { group: 'Fly', rows: [
    [['lstick'], 'Fly forward and back, slide left and right'],
    [['rstick'], 'Turn, and look up and down'],
    [['rt', 'lt'], 'Up / down'],
    [['west'], 'Hold: brake — slow and precise (turning too)'],
    [['rb', 'lb'], 'Faster / slower'],
    [['north'], 'Third / first person'],
  ] },
  { group: 'Point and act', rows: [
    [['south'], 'Select what the centre mark is on · again on the selected thing: use it · put down the contact in hand · hold on a contact’s arrow to drag it'],
    [['east'], 'Back: put away, leave Inspect or Decoder Pilot, deselect'],
    [['left', 'right'], 'Change the value of what is selected (a spike’s time, the array’s distance, the threshold, the decoder) · with nothing to change: contact P1 / P2 in hand'],
    [['up'], 'Inspect the selection / back to your craft · with nothing selected: explain the idea behind the present step'],
    [['ls'], 'Overview of the block'],
    [['rs'], 'Show / hide these controls'],
  ] },
  { group: 'Places and models', rows: [
    [['view'], 'Destinations: the list of every place (↑ ↓ choose · select = guide me there · brake button = take me there). In free exploration: the other place · hold: back out to the whole brain'],
    [['menu'], 'Decoder Pilot on / off — the left stick is then your intent (part-way = slow)'],
    [['down'], 'Pause / run the model'],
  ] },
  { group: 'On the whole brain', rows: [
    [['lstick', 'rstick'], 'Turn the brain'],
    [['rt', 'lt'], 'Closer / further'],
    [['south'], 'Go in'],
  ] },
];
