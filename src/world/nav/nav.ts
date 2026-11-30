// Wayfinding as it runs: which destination the player is heading for, the route to it from where the craft is now,
// which places have been found, and the list they are chosen from.
//
// The model is ../model/places.ts (pure). This file keeps the player's side of it:
//   target       the destination asked for — by the player (the list, the map) or, while `auto` is on, by the mission's
//                present step. The route is drawn to it, and is recomputed from the craft a few times a second, so
//                flying off it never breaks it: it simply starts again from wherever the craft is;
//   discovered   destinations the craft has actually been at. Assisted travel is offered to those only (and to the
//                bay's stations, which are all in view from the door);
//   here         the destination the craft is at now, for "where am I".
// Guidance is navigation only. No model reads any of it, and a route is not an anatomical pathway.
import { create } from 'zustand';
import { DEST, DESTS, districtAt, isDestId, legTowards, reachedAt, routeTo, type Dest, type DestId, type District, type PlaceId, type Route, type V3 } from '../model/places';

const KEY = 'hbci.world.nav.v1';
interface SavedNav { v: 1; discovered: Partial<Record<DestId, true>>; guide: boolean; auto: boolean; target: DestId | null; map: boolean }
const FRESH: SavedNav = { v: 1, discovered: {}, guide: true, auto: true, target: null, map: true };
function load(): SavedNav {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SavedNav> | null;
    if (!x || x.v !== 1) return { ...FRESH };
    const discovered: Partial<Record<DestId, true>> = {};
    for (const k of Object.keys(x.discovered ?? {})) if (isDestId(k)) discovered[k] = true;
    return { v: 1, discovered, guide: x.guide !== false, auto: x.auto !== false, target: isDestId(x.target) ? x.target : null, map: x.map !== false };
  } catch { return { ...FRESH }; }
}

interface NavState extends SavedNav {
  /** The destination the craft is at, and (in the tissue) the district it is in. */
  here: DestId | null;
  district: District | null;
  /** The list of destinations is open, and which row is marked. */
  menu: boolean; menuIndex: number;
  /** A destination that was just reached for the first time (for the arrival banner), with a counter so it can repeat. */
  arrived: { id: DestId; first: boolean; n: number } | null;
  setTarget: (id: DestId | null, by: 'player' | 'mission') => void;
  patch: (p: Partial<SavedNav>) => void;
  openMenu: (open: boolean) => void;
  moveMenu: (by: number) => void;
}
let timer: ReturnType<typeof setTimeout> | null = null;
function persist(): void {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    const s = useNav.getState(), out: SavedNav = { v: 1, discovered: s.discovered, guide: s.guide, auto: s.auto, target: s.auto ? null : s.target, map: s.map };
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* not remembered */ }
  }, 300);
}
/** The rows of the list, in the order they are shown: headquarters, the brain, the tissue. */
export const MENU: DestId[] = DESTS.map((d) => d.id);
export const useNav = create<NavState>((set, get) => ({
  ...load(), here: null, district: null, menu: false, menuIndex: 0, arrived: null,
  setTarget: (id, by) => {
    // a destination chosen by the player stays until it is reached or cleared; the mission only fills an empty or automatic slot
    if (by === 'mission') { if (!get().auto || get().target === id) return; set({ target: id }); return; }
    set({ target: id, auto: id === null }); persist();
  },
  patch: (p) => { set(p); persist(); },
  openMenu: (open) => { const t = get().target, i = t ? MENU.indexOf(t) : -1; set({ menu: open, ...(open ? { menuIndex: i >= 0 ? i : Math.max(0, MENU.indexOf(get().here ?? MENU[0])) } : {}) }); },
  moveMenu: (by) => set({ menuIndex: (get().menuIndex + by + MENU.length) % MENU.length }),
}));

/** What the scene draws and the HUD reads every frame (not React state). */
export const navRt = {
  place: 'bay' as PlaceId,
  /** The route in the present place (to the target, or to the way towards it), or null. */
  route: null as Route | null,
  /** The destination of the present place the route leads to (the target itself, or the way out towards it). */
  leg: null as Dest | null,
  /** Words for a trip that continues in another place ("through the uplink gate"). */
  onward: '',
  /** Changes whenever `route` is replaced by one with different corners. */
  version: 0,
  /** Where the craft is (a copy, for the map). */
  pos: [0, 0, 0] as V3, yaw: 0,
};
let since = 0, lastKey = '';
export const hooks = {
  /** Called when a destination is reached (first = never before in this browser). */
  onArrive: null as null | ((d: Dest, first: boolean) => void),
};

/**
 * Once per drawn frame while a flyable place is on screen. Cheap: the route is recomputed five times a second, and the
 * scene is told only when its corners change (the first corner — the craft — moves all the time and is read live).
 */
export function navFrame(dt: number, place: PlaceId, pos: readonly number[], yaw: number): void {
  navRt.place = place; navRt.pos = [pos[0], pos[1], pos[2]]; navRt.yaw = yaw;
  since += dt;
  if (since < 0.2) return;
  since = 0;
  const s = useNav.getState();
  if (place === 'brain') { if (navRt.route) { navRt.route = null; navRt.leg = null; navRt.version++; lastKey = ''; } return; }
  // where the craft is
  const at = reachedAt(place, pos), district = place === 'cortex' ? districtAt(pos) : null;
  if ((at?.id ?? null) !== s.here || district !== s.district) {
    const patch: Partial<NavState> = { here: at?.id ?? null, district };
    if (at && at.id !== s.here) {
      const first = !s.discovered[at.id];
      if (first) { patch.discovered = { ...s.discovered, [at.id]: true }; }
      patch.arrived = { id: at.id, first, n: (s.arrived?.n ?? 0) + 1 };
      // the destination that was asked for has been reached: the route has done its work
      if (s.target === at.id && !s.auto) { patch.target = null; patch.auto = true; }
      useNav.setState(patch); if (first) persist();
      hooks.onArrive?.(at, first);
    } else useNav.setState(patch);
  }
  // the route
  const t = useNav.getState().target;
  let route: Route | null = null, leg: Dest | null = null, onward = '';
  if (t && useNav.getState().guide) {
    const l = legTowards(place, t);
    if (l.via) { leg = DEST[l.via]; onward = l.say; if (leg.id !== useNav.getState().here || leg.id !== t) route = routeTo(place, pos, l.via); }
    else onward = l.say;
    // at the destination itself there is nothing left to draw
    if (route && leg && leg.id === useNav.getState().here && route.length < 60) route = null;
  }
  const key = route ? `${route.to}|${route.points.slice(1).map((p) => p.join(',')).join(';')}` : '';
  navRt.route = route; navRt.leg = leg; navRt.onward = onward;
  if (key !== lastKey) { lastKey = key; navRt.version++; }
}
/** Forget everything that was found (starting the mission over keeps the map: places stay found). */
export function resetNav(): void { useNav.setState({ target: null, auto: true, menu: false, arrived: null }); persist(); }
if (typeof window !== 'undefined') (window as unknown as { __nav?: unknown }).__nav = { store: useNav, rt: navRt, dests: DESTS };
