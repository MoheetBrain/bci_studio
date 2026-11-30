// Wayfinding on the screen: where you are heading (name, distance, which way), a local map of the place you are in,
// the list every destination is chosen from, and a short banner when a place is reached.
//
// The local map is a PLAN of designed places, seen from above. It is not anatomy: the whole brain (the thumbnail beside
// it, and the brain stage itself) is the anatomical map; this one answers "where in this block am I, and what is here".
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { controller } from '../controller';
import { workshopCircuit } from '../model/circuits';
import { ARRAY_TIPS, EXEMPLAR, UNIT_POS, VESSEL } from '../model/layout';
import { ARRIVAL_GATE, BAY, BOUNDARY_Z, DEST, DESTS, DISTRICT_NAME, EXIT_GATE, MAP_BOX, RAIL, dist, mapXY, railX, sayDistance, type Dest, type DestId, type PlaceId } from '../model/places';
import { useWorld } from '../worldStore';
import { padNames } from '../journey/pad';
import { MENU, navRt, useNav } from './nav';
import './nav.css';

const Cap = ({ children }: { children: ReactNode }) => <kbd className="m-cap">{children}</kbd>;
const PLACE_NAME: Record<PlaceId, string> = { bay: 'Research headquarters', brain: 'The whole brain', cortex: 'Motor cortex · tissue' };

/** Where the target is relative to the view: straight ahead, or which way to turn. */
function bearing(target: readonly number[]): { ahead: boolean; deg: number; behind: boolean } {
  const c = controller.camPose(), d = [target[0] - c.pos[0], target[1] - c.pos[1], target[2] - c.pos[2]];
  // into the camera's frame: undo the yaw (about y), then the pitch (about x). The camera looks down −z.
  const cy = Math.cos(-c.yaw), sy = Math.sin(-c.yaw);
  const x1 = d[0] * cy + d[2] * sy, z1 = -d[0] * sy + d[2] * cy;
  const cp = Math.cos(-c.pitch), sp = Math.sin(-c.pitch);
  const y2 = d[1] * cp - z1 * sp, z2 = d[1] * sp + z1 * cp;
  const fwd = -z2, tanY = Math.tan(controller.fovY / 2), tanX = tanY * controller.aspect;
  const ahead = fwd > 0 && Math.abs(x1 / fwd) < tanX * 0.8 && Math.abs(y2 / fwd) < tanY * 0.8;
  return { ahead, deg: (Math.atan2(x1, y2) * 180) / Math.PI, behind: fwd <= 0 };
}

/** The destination being headed for: its number and name, how far, and an arrow that turns towards it. */
function TargetChip({ place, onMenu }: { place: PlaceId; onMenu: () => void }) {
  const target = useNav((s) => s.target), guide = useNav((s) => s.guide), auto = useNav((s) => s.auto), here = useNav((s) => s.here);
  const arrow = useRef<HTMLSpanElement | null>(null), far = useRef<HTMLSpanElement | null>(null), via = useRef<HTMLSpanElement | null>(null);
  const gp = useWorld((s) => s.ctl.pad) ? padNames() : null;
  useEffect(() => {
    if (!target) return;
    let raf = 0, n = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (++n % 4) return;
      const leg = navRt.leg, d = DEST[target];
      const to = leg && leg.place === place ? leg.at : null;
      if (arrow.current) {
        if (!to) arrow.current.style.opacity = '0';
        else { const b = bearing(to); arrow.current.style.opacity = '1'; arrow.current.style.transform = `rotate(${b.ahead ? 0 : b.behind ? (b.deg >= 0 ? 150 : -150) : b.deg}deg)`; arrow.current.dataset.ahead = b.ahead ? '1' : '0'; }
      }
      if (far.current) far.current.textContent = to ? sayDistance(place, navRt.route ? navRt.route.length : dist(controller.s.pos, to)) : '';
      if (via.current) via.current.textContent = d.place !== place && navRt.onward ? navRt.onward : '';
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, place]);
  if (!target) {
    return <button type="button" className="nav-chip idle" onClick={onMenu} data-testid="nav-chip" data-target="">Choose a destination <Cap>{gp ? gp.view : 'G'}</Cap></button>;
  }
  const d = DEST[target], at = here === target;
  return (
    <div className={`nav-chip${at ? ' at' : ''}`} data-testid="nav-chip" data-target={target} data-auto={auto ? '1' : '0'} role="status" aria-label={`Heading for ${d.name}`}>
      <span ref={arrow} className="nav-arrow" aria-hidden="true">▲</span>
      <b className="nav-n">{d.place === place ? d.n : '↗'}</b>
      <span className="nav-name">{d.name}</span>
      <span ref={far} className="nav-far" data-testid="nav-far" />
      <span ref={via} className="nav-via" />
      {at && <span className="nav-far">you are here</span>}
      {!guide && <span className="nav-via">route hidden</span>}
      <button type="button" className="nav-x" onClick={onMenu} data-testid="nav-open" title="All destinations">☰ <Cap>{gp ? gp.view : 'G'}</Cap></button>
      {!auto && <button type="button" className="nav-x" onClick={() => useNav.getState().setTarget(null, 'player')} data-testid="nav-clear" title="Stop guiding me there (the mission’s next place takes over)">×</button>}
    </div>
  );
}

// ── the local map ───────────────────────────────────────────────────────────────────────────────────────────────
const MAP_W = 150;
function mapSize(place: 'bay' | 'cortex'): [number, number] { const b = MAP_BOX[place]; return [MAP_W, Math.round((MAP_W * (b.z[1] - b.z[0])) / (b.x[1] - b.x[0]))]; }

function LocalMap({ place, onPick }: { place: 'bay' | 'cortex'; onPick: (id: DestId) => void }) {
  const target = useNav((s) => s.target), found = useNav((s) => s.discovered), here = useNav((s) => s.here), district = useNav((s) => s.district);
  const [W, H] = mapSize(place);
  const at = (p: readonly number[]): [number, number] => { const [x, y] = mapXY(place, p); return [x * W, y * H]; };
  const craft = useRef<SVGGElement | null>(null), route = useRef<SVGPolylineElement | null>(null);
  useEffect(() => {
    let raf = 0, n = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (++n % 3) return;
      const [x, y] = at(navRt.pos);
      // the craft's heading: yaw 0 looks down −z, which is up on this map
      craft.current?.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((-navRt.yaw * 180) / Math.PI).toFixed(0)})`);
      const r = navRt.place === place ? navRt.route : null;
      route.current?.setAttribute('points', r ? [navRt.pos, ...r.points.slice(1)].map((p) => at(p).map((v) => v.toFixed(1)).join(',')).join(' ') : '');
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place]);
  const scenery = useMemo(() => {
    if (place === 'bay') {
      return (
        <>
          <rect x="1" y="1" width={W - 2} height={H - 2} rx="5" className="nm-room" />
          <rect x={at([BAY.table[0] - 104, 0, BAY.table[2] - 104])[0]} y={at([0, 0, BAY.table[2] - 104])[1]} width={(208 / (MAP_BOX.bay.x[1] - MAP_BOX.bay.x[0])) * W} height={(208 / (MAP_BOX.bay.z[1] - MAP_BOX.bay.z[0])) * H} rx="2" className="nm-thing" />
          <circle cx={at(BAY.specimen)[0]} cy={at(BAY.specimen)[1]} r="9" className="nm-brain" />
          <circle cx={at(BAY.chip)[0]} cy={at(BAY.chip)[1]} r="4" className="nm-thing" />
          <rect x={at(BAY.console)[0] - 4} y={at(BAY.console)[1] - 3} width="8" height="6" className="nm-thing" />
        </>
      );
    }
    const cells = workshopCircuit(0).cells, by = at([0, 0, BOUNDARY_Z])[1];
    return (
      <>
        {/* the two models' sides of the block */}
        <rect x="1" y={by} width={W - 2} height={H - by - 1} className="nm-zone a" />
        <rect x="1" y="1" width={W - 2} height={by - 1} className="nm-zone b" />
        <line x1="3" x2={W - 3} y1={by} y2={by} className="nm-edge" />
        <text x={W - 4} y={by - 3} textAnchor="end" className="nm-fine">population model</text>
        <text x={W - 4} y={by + 8} textAnchor="end" className="nm-fine">circuit model</text>
        <polyline points={VESSEL.trunk.map((p) => at(p).map((v) => v.toFixed(1)).join(',')).join(' ')} className="nm-vessel" />
        {/* landmarks: the reconstructed neuron, the five cells, the 24 units and 8 tips, the rail, the two gates */}
        <circle cx={at(EXEMPLAR.origin)[0]} cy={at(EXEMPLAR.origin)[1]} r="3.2" className="nm-neuron" />
        {cells.map((c) => <circle key={c.id} cx={at(c.pos)[0]} cy={at(c.pos)[1]} r="1.9" className="nm-cell" />)}
        {UNIT_POS.map((p, i) => <circle key={i} cx={at(p)[0]} cy={at(p)[1]} r="1" className="nm-unit" />)}
        {ARRAY_TIPS.map((p, i) => <rect key={i} x={at(p)[0] - 1.2} y={at(p)[1] - 1.2} width="2.4" height="2.4" className="nm-tip" />)}
        <line x1={at([railX(0), 0, RAIL.z])[0]} x2={at([railX(RAIL.stages - 1), 0, RAIL.z])[0]} y1={at([0, 0, RAIL.z])[1] - 4} y2={at([0, 0, RAIL.z])[1] - 4} className="nm-rail" />
        <circle cx={at(EXIT_GATE)[0]} cy={at(EXIT_GATE)[1]} r="4" className="nm-gate" />
        <circle cx={at(ARRIVAL_GATE)[0]} cy={at(ARRIVAL_GATE)[1]} r="4" className="nm-gate" />
      </>
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place, W, H]);
  return (
    <div className="nav-map" data-testid="nav-map" data-place={place}>
      <p className="nm-title"><b>{place === 'bay' ? 'Headquarters' : district ? DISTRICT_NAME[district] : 'Tissue'}</b><span>local map · designed places</span></p>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`Local map of ${PLACE_NAME[place]}: ${DESTS.filter((d) => d.place === place).map((d) => `${d.n} ${d.short}`).join(', ')}`}>
        {scenery}
        <polyline ref={route} className="nm-route" points="" />
        {DESTS.filter((d) => d.place === place).map((d) => {
          const [x, y] = at(d.at), on = target === d.id;
          return (
            <g key={d.id} className={`nm-dest${on ? ' on' : ''}${found[d.id] ? ' found' : ''}${here === d.id ? ' here' : ''}`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} onClick={() => onPick(d.id)} data-testid={`nm-${d.id}`}>
              <title>{`${d.n} · ${d.name}`}</title>
              <circle r={on ? 7 : 5.6} />
              <text y="2.6" textAnchor="middle">{d.n}</text>
            </g>
          );
        })}
        <g ref={craft} className="nm-craft"><path d="M0 -5.4 L3.6 4 L0 2 L-3.6 4 Z" /></g>
      </svg>
      <p className="nm-key"><i className="k-route" /> guidance route <span>— not anatomy</span></p>
    </div>
  );
}

// ── the list of destinations ────────────────────────────────────────────────────────────────────────────────────
export interface NavActs {
  /** Assisted travel: take the craft there now (through the places in between, if it is somewhere else). */
  travel: (id: DestId) => void;
}
function Menu({ place, act }: { place: PlaceId; act: NavActs }) {
  const idx = useNav((s) => s.menuIndex), found = useNav((s) => s.discovered), target = useNav((s) => s.target), here = useNav((s) => s.here), guide = useNav((s) => s.guide);
  const gp = useWorld((s) => s.ctl.pad) ? padNames() : null;
  const cur = DEST[MENU[idx]], canTravel = cur.place === 'bay' || !!found[cur.id] || cur.id === 'brain-motor';
  const list = useRef<HTMLDivElement | null>(null);
  useEffect(() => { list.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }, [idx]);
  const row = (d: Dest) => {
    const i = MENU.indexOf(d.id);
    return (
      <button key={d.id} type="button" role="option" aria-selected={i === idx} className={`nl-row${i === idx ? ' on' : ''}${target === d.id ? ' target' : ''}`} onMouseEnter={() => useNav.setState({ menuIndex: i })} onClick={() => { useNav.getState().setTarget(d.id, 'player'); useNav.getState().patch({ guide: true }); useNav.getState().openMenu(false); }} data-testid={`nl-${d.id}`}>
        <b>{d.n}</b><span>{d.name}</span>
        <i>{here === d.id ? 'you are here' : target === d.id ? 'heading there' : d.place === 'bay' || found[d.id] ? 'found' : 'not visited yet'}</i>
      </button>
    );
  };
  return (
    <div className="nav-menu" role="dialog" aria-label="Destinations" data-testid="nav-menu" data-takes-focus>
      <header><b>Destinations</b><span>You are in: {PLACE_NAME[place]}</span></header>
      <div className="nl-body">
        <div ref={list} className="nl-list" role="listbox" aria-label="Destinations">
          {(['bay', 'brain', 'cortex'] as const).map((p) => (
            <div key={p} className="nl-group"><p>{PLACE_NAME[p]}</p>{DESTS.filter((d) => d.place === p).map(row)}</div>
          ))}
        </div>
        <div className="nl-card" data-testid="nl-card">
          <p className="nl-kind">{cur.kind}</p>
          <h3>{cur.name}</h3>
          <p>{cur.purpose}</p>
          <p className="nl-do"><i>There</i> {cur.action}</p>
          <div className="nl-acts">
            <button type="button" className="m-btn primary" onClick={() => { useNav.getState().setTarget(cur.id, 'player'); useNav.getState().patch({ guide: true }); useNav.getState().openMenu(false); }} data-testid="nl-guide">Guide me there <Cap>{gp ? gp.south : 'Enter'}</Cap></button>
            <button type="button" className="m-btn" disabled={!canTravel} onClick={() => { useNav.getState().openMenu(false); act.travel(cur.id); }} data-testid="nl-travel" title={canTravel ? 'The craft is taken there now' : 'Fly there once first: direct travel is for places you have found'}>Take me there <Cap>{gp ? gp.west : 'T'}</Cap></button>
          </div>
          {!canTravel && <p className="nl-fine">Direct travel opens once you have found a place yourself.</p>}
        </div>
      </div>
      <footer>
        <label><input type="checkbox" checked={guide} onChange={(e) => useNav.getState().patch({ guide: e.target.checked })} data-testid="nl-guide-on" /> Draw the route in the world</label>
        <span><Cap>{gp ? 'D-pad ↑ ↓' : '↑ ↓'}</Cap> choose · <Cap>{gp ? gp.east : 'Esc'}</Cap> close</span>
      </footer>
    </div>
  );
}

/** A short banner when a destination is reached: its name, what it is for, what to do there. */
function Arrived() {
  const arrived = useNav((s) => s.arrived);
  const [show, setShow] = useState(false);
  useEffect(() => { if (!arrived) return; setShow(true); const t = setTimeout(() => setShow(false), arrived.first ? 6500 : 2600); return () => clearTimeout(t); }, [arrived]);
  if (!arrived || !show) return null;
  const d = DEST[arrived.id];
  return (
    <div className={`nav-arrived${arrived.first ? ' first' : ''}`} role="status" aria-live="polite" data-testid="nav-arrived" data-dest={d.id}>
      <p className="na-n"><b>{d.n}</b>{arrived.first ? 'Place found' : 'You are at'}</p>
      <h2>{d.name}</h2>
      {arrived.first && <p className="na-do">{d.action}</p>}
    </div>
  );
}

export function NavHud({ place, act, quiet = false }: { place: PlaceId | null; act: NavActs; /** A card of the mission is open: only the list (if open) is drawn. */ quiet?: boolean }) {
  const menu = useNav((s) => s.menu), map = useNav((s) => s.map);
  if (!place) return null;
  return (
    <div className="nav-hud" data-testid="nav-hud" data-place={place}>
      {!quiet && <TargetChip place={place} onMenu={() => useNav.getState().openMenu(true)} />}
      {!quiet && place !== 'brain' && map && <LocalMap place={place} onPick={(id) => { useNav.getState().setTarget(id, 'player'); useNav.getState().patch({ guide: true }); }} />}
      {!quiet && place !== 'brain' && <Arrived />}
      {menu && <Menu place={place} act={act} />}
    </div>
  );
}
