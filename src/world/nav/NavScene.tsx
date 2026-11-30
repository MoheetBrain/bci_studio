// Wayfinding drawn in the world: the guidance route and the destinations' beacons. Used inside the tissue's canvas
// and the bay's canvas alike.
//
//   the route     small arrowheads that drift along a line from the craft to the destination. Cool white-cyan, flat,
//                 geometric and evenly spaced — on purpose unlike anything biological in the scene. It is GUIDANCE:
//                 not an axon, not a tract, not activity. No model reads it;
//   the beacons   a slim column of light and a numbered name where each destination is. Designed places of the game.
import { useEffect, useMemo, useRef } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, ConeGeometry, DoubleSide, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { controller } from '../controller';
import { destsOf, sayDistance, dist, type Dest, type PlaceId, type V3 } from '../model/places';
import { navRt, useNav } from './nav';

const MAX = 150;
const UP = new Vector3(0, 1, 0);
export const NAV_COLOUR = '#9CF6FF';

/** The route: arrowheads along the corners, drifting towards the destination. */
export function RouteLine({ place }: { place: PlaceId }) {
  // sizes in the place's own units: the tissue is in µm (the craft is 17 µm long), the bay in about centimetres
  const k = place === 'bay' ? 2.6 : 1;
  const SPACING = 30 * k, SPEED = 34 * k, SIZE = 2.7 * k;
  const built = useMemo(() => {
    const geo = new ConeGeometry(SIZE, SIZE * 3.1, 3, 1); geo.rotateX(Math.PI / 2); geo.scale(1, 0.34, 1);
    const mat = new MeshBasicMaterial({ color: NAV_COLOUR, transparent: true, opacity: 0.92, fog: false, toneMapped: false, depthWrite: false, side: DoubleSide });
    const mesh = new InstancedMesh(geo, mat, MAX); mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 8;
    return { geo, mat, mesh };
  }, [SIZE]);
  useEffect(() => () => { built.geo.dispose(); built.mat.dispose(); }, [built]);
  const tmp = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), p: new Vector3(), d: new Vector3(), s: new Vector3(), z: new Vector3(0, 0, 1) }), []);
  const phase = useRef(0);
  useFrame((_, dt) => {
    const r = navRt.place === place ? navRt.route : null, mesh = built.mesh;
    if (!r || r.points.length < 2) { if (mesh.count) { mesh.count = 0; mesh.instanceMatrix.needsUpdate = true; } return; }
    // the first corner is the craft itself, read live so the line never lags behind it
    const c = controller.s.pos, pts: V3[] = [[c[0], c[1] - (place === 'bay' ? 16 : 5), c[2]], ...r.points.slice(1)];
    const seg: number[] = []; let total = 0;
    for (let i = 1; i < pts.length; i++) { const l = dist(pts[i - 1], pts[i]); seg.push(l); total += l; }
    if (total < SPACING * 1.2) { if (mesh.count) { mesh.count = 0; mesh.instanceMatrix.needsUpdate = true; } return; }
    phase.current = (phase.current + (controller.reducedMotion ? 0 : dt * SPEED)) % SPACING;
    let n = 0;
    for (let s = phase.current + SPACING * 0.9; s < total - SPACING * 0.3 && n < MAX; s += SPACING) {
      let i = 0, left = s;
      while (i < seg.length - 1 && left > seg[i]) { left -= seg[i]; i++; }
      const a = pts[i], b = pts[i + 1], u = seg[i] > 0 ? Math.min(1, left / seg[i]) : 0;
      // round the corners a little: near a corner, lean towards the next leg
      tmp.d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      tmp.p.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
      tmp.q.setFromUnitVectors(tmp.z, tmp.d);
      // small where it leaves the craft and where it ends, so that it reads as a line with a direction
      const grow = Math.min(1, s / (SPACING * 3)) * Math.min(1, (total - s) / (SPACING * 1.5)), sc = 0.55 + 0.45 * grow;
      tmp.m.compose(tmp.p, tmp.q, tmp.s.set(sc, sc, sc));
      mesh.setMatrixAt(n++, tmp.m);
    }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={built.mesh} />;
}

function Beacon({ d, place }: { d: Dest; place: PlaceId }) {
  const k = place === 'bay' ? 2.2 : 1;
  const target = useNav((s) => s.target === d.id), found = useNav((s) => !!s.discovered[d.id]), here = useNav((s) => s.here === d.id);
  const tag = useRef<HTMLSpanElement | null>(null), far = useRef<HTMLElement | null>(null), col = useRef<MeshBasicMaterial>(null), n = useRef(0);
  useFrame(({ clock }) => {
    if (col.current) col.current.opacity = (target ? 0.5 + 0.2 * Math.sin(clock.elapsedTime * 2.4) : 0.2) * (here ? 0.35 : 1);
    if (++n.current % 12) return;
    const c = controller.s.pos, dd = dist(c, d.at);
    if (far.current) far.current.textContent = target || dd > d.reach ? sayDistance(place, dd) : '';
    // far beacons that are not the target step back, so the one that matters stands out
    if (tag.current) tag.current.style.opacity = here ? '0.25' : target ? '1' : dd > 900 * k ? '0.55' : '0.85';
  });
  // in the bay the column is short: the room has a ceiling, and the stations are large
  const H = place === 'bay' ? 96 : 150;
  return (
    <group position={d.at} name={`beacon-${d.id}`}>
      {/* a column of light: visible from across the block, through the haze */}
      <mesh position={[0, H / 2 - 20 * k, 0]}><cylinderGeometry args={[1.1 * k, 1.1 * k, H, 8, 1, true]} /><meshBasicMaterial ref={col} color={NAV_COLOUR} transparent opacity={0.2} fog={false} toneMapped={false} depthWrite={false} blending={AdditiveBlending} /></mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -20 * k, 0]}><torusGeometry args={[(target ? 17 : 12) * k, 0.8 * k, 6, 40]} /><meshBasicMaterial color={NAV_COLOUR} transparent opacity={target ? 0.95 : 0.5} fog={false} toneMapped={false} /></mesh>
      <Html position={[0, H - 14 * k, 0]} center zIndexRange={[4, 0]}>
        <span ref={tag} className={`nav-tag${target ? ' target' : ''}${found ? ' found' : ''}`} data-testid={`beacon-${d.id}`} data-target={target ? '1' : '0'}>
          <b>{d.n}</b><span>{d.short}</span><i ref={far as never} />
        </span>
      </Html>
    </group>
  );
}

/** The numbered beacons of a place. */
export function Beacons({ place }: { place: PlaceId }) {
  const list = useMemo(() => destsOf(place), [place]);
  return <>{list.map((d) => <Beacon key={d.id} d={d} place={place} />)}</>;
}

/** Route and beacons together. */
export function NavScene({ place }: { place: PlaceId }) {
  return <><Beacons place={place} /><RouteLine place={place} /></>;
}
export { UP as NAV_UP };
