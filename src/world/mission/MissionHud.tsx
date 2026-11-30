// What is on screen during Mission 01, and nothing more than that:
//   where you are · what to do next · what is selected and what it lets you do · the tool in hand · one result · the
//   controls that matter right now.
// Everything else — the traces, the equations, the parameters, the sources, the full instrument panels — is one level
// of explanation away (Observe → Understand → Inspect) or in the free exploration at #/world/free.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { controller } from '../controller';
import { ARRAY_CENTRE, CIRCUIT_CENTRE, EXEMPLAR, HOME } from '../model/layout';
import { ACTS, BASELINE, DRILLS, MISSION, PASS_HITS, PILOT_HITS, STAGES, STEPS, currentStep, hintFor, missionDone, readStage, unitsAt, type StageId, type TestSummary } from '../model/mission';
import { REACH_TEST, detectorNoiseUv } from '../model/pilot';
import { useWorld, type Selection } from '../worldStore';
import { useLab } from '../journey/circuitLab';
import { useTask } from '../journey/decoderTask';
import { labelOf } from '../journey/Hud';
import { useJourney } from '../journey/journeyStore';
import { padNames } from '../journey/pad';
import { DECODER_NAME, DEVICES, adjustFor, channelOf, endDrill, feed, noteSelection, readFacts, replaying, restartMission, stageOf, startDrill, stopReplay, useFor, useMission } from './mission';
export { nextDrill } from './mission';
import './mission.css';

export interface MissionActs { begin: () => void; resume: () => void; toBrain: () => void; toBay: () => void; enter: () => void; pilot: () => void; hint: () => void }

const Cap = ({ children }: { children: ReactNode }) => <kbd className="m-cap">{children}</kbd>;

/** Where the craft is, in words: the place, and the nearest thing to find your way by. */
function useWhere(): { place: string; what: string } {
  const place = useJourney((s) => s.place), station = useJourney((s) => s.station);
  const [near, setNear] = useState('');
  useEffect(() => {
    if (place !== 'cortex') { setNear(''); return; }
    const marks: Array<[string, readonly number[], number]> = [['beside the reconstructed neuron', EXEMPLAR.origin, 260], ['at the five-cell circuit', CIRCUIT_CENTRE, 230], ['at the arrival ring', HOME.pos, 170], ['at the electronics', [ARRAY_CENTRE[0], ARRAY_CENTRE[1] + 196, ARRAY_CENTRE[2]], 260], ['at the electrode array', ARRAY_CENTRE, 420]];
    const t = setInterval(() => {
      const p = controller.s.pos;
      let best = '', bd = Infinity;
      for (const [name, c, r] of marks) { const d = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]); if (d < r && d / r < bd) { bd = d / r; best = name; } }
      setNear(best);
    }, 500);
    return () => clearInterval(t);
  }, [place]);
  if (place === 'bay') return { place: 'Research Bay', what: 'staging room · not to scale with the tissue' };
  if (place === 'brain' || place === 'leaving') return { place: 'Whole brain', what: 'atlas anatomy · measured' };
  if (place === 'entering') return { place: 'Going in', what: '15 cm → 100 µm' };
  return { place: station === 'array' ? 'Cortex · population model' : 'Cortex · five-cell circuit', what: near || 'illustrative tissue' };
}

function Objective({ act }: { act: MissionActs }) {
  const m = useMission(), where = useWhere(), place = useJourney((s) => s.place);
  const step = currentStep(m.done, !!m.fault), info = useTask((s) => s.info);
  const all = STEPS.filter((s) => !s.drill || m.fault);
  const drillName = DRILLS.find((x) => x.id === m.fault)?.name ?? 'Fault drill';
  // the hint offers itself after a while without progress on the step
  useEffect(() => { if (!step || !m.started) return; useMission.setState({ hint: false }); const t = setTimeout(() => useMission.setState({ hint: true }), 50000); return () => clearTimeout(t); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [step?.id, m.started]);
  const [asking, setAsking] = useState(false);
  const elsewhere = step && m.started && ((step.where === 'bay' && place === 'cortex') || (step.where === 'tissue' && place === 'bay'));
  return (
    <section className="m-obj" aria-label="Mission" data-testid="m-objective" data-step={step?.id ?? 'done'} data-started={m.started ? '1' : '0'}>
      <p className="m-where" data-testid="m-where"><b>{where.place}</b><span>{where.what}</span></p>
      {m.started && (
        <>
          <p className="m-act">MISSION {String(MISSION.n).padStart(2, '0')}{step ? <> · ACT {['I', 'II', 'III', 'IV', 'V', 'VI'][step.act - 1]} — {step.drill ? `Drill: ${drillName.toLowerCase()}` : ACTS[step.act]}</> : <> · complete{Object.keys(m.drills).length ? ` · ${Object.keys(m.drills).length} of ${DRILLS.length} drills passed` : ''}</>}</p>
          <h2 className="m-goal" data-testid="m-goal">{step ? step.goal : m.fault ? 'The link holds with the fault in force.' : 'The link holds. Try a fault drill — or beat your own time.'}</h2>
          {!step && <p className="m-more">Select the reach-test board in the bay to choose a fault drill; change anything and test again.</p>}
          {step && <p className="m-more">{elsewhere ? (step.where === 'bay' ? 'That is in the research bay: back out to the brain, then to the bay.' : 'That is in the tissue: fly to the brain and go in.') : step.more}</p>}
          {step && m.hint && info && <p className="m-hint" data-testid="m-hint"><i>Hint</i> {hintFor(step.id, readFacts(), info.rig)}</p>}
          <div className="m-pips" role="img" aria-label={`${all.filter((s) => m.done[s.id]).length} of ${all.length} steps done`}>
            {all.map((s) => <i key={s.id} className={`${m.done[s.id] ? 'done' : ''}${s.id === step?.id ? ' now' : ''}${s.drill ? ' drill' : ''}`} title={s.goal} />)}
            {step && !m.hint && <button type="button" className="m-link" onClick={act.hint} data-testid="m-hint-btn">hint</button>}
            {!asking && <button type="button" className="m-link" onClick={() => setAsking(true)} data-testid="m-restart-ask">start over</button>}
          </div>
          {asking && <p className="m-more" data-testid="m-restart-confirm">Start the mission again from nothing? Every step, every result, your rig and the circuit experiment go back to how they were found. <button type="button" className="m-link" onClick={() => { setAsking(false); void restartMission(); }} data-testid="m-restart-yes">Yes, start over</button> · <button type="button" className="m-link" onClick={() => setAsking(false)} data-testid="m-restart-no">No</button></p>}
        </>
      )}
      <Assistant />
    </section>
  );
}

/** Spike sizes at the detector against the threshold, for one contact: the picture behind both things the rig lets you change. */
function ThresholdPicture({ ch }: { ch: number }) {
  const info = useTask((s) => s.info);
  if (!info) return null;
  const calNoise = info.calibration?.cond.noiseUv ?? info.cond.noiseUv, us = unitsAt(ch, info.rig, calNoise);
  const sigma = detectorNoiseUv(info.cond.noiseUv), theta = info.rig.threshK * detectorNoiseUv(calNoise);
  const W = 232, H = 104, base = H - 20, top = Math.max(theta * 1.25, us[0].atDetectorUv * 1.1, 26), y = (v: number) => base - (v / top) * (base - 8);
  return (
    <svg className="m-thr" viewBox={`0 0 ${W} ${H}`} role="img" data-testid="m-threshold" data-theta={theta.toFixed(2)} data-near={us[0].atDetectorUv.toFixed(2)} data-p={us[0].pCounted.toFixed(3)}
      aria-label={`Contact ${ch + 1}: spike peaks of ${us.map((u) => u.atDetectorUv.toFixed(0)).join(', ')} microvolts at the detector, threshold ${theta.toFixed(0)} microvolts, noise ${sigma.toFixed(1)} microvolts`}>
      <rect x="0" y={y(sigma)} width={W} height={base - y(sigma)} className="noise" />
      {us.map((u, i) => (
        <g key={u.unit}>
          <rect x={22 + i * 52} y={y(u.atDetectorUv)} width="30" height={Math.max(1, base - y(u.atDetectorUv))} className="bar" style={{ opacity: 0.35 + 0.65 * u.pCounted }} />
          <text x={37 + i * 52} y={H - 6} textAnchor="middle">{Math.round(u.pCounted * 100)} %</text>
          <text x={37 + i * 52} y={Math.max(9, y(u.atDetectorUv) - 3)} textAnchor="middle" className="v">{u.atDetectorUv.toFixed(0)}</text>
        </g>
      ))}
      <line x1="0" x2={W} y1={y(theta)} y2={y(theta)} className="theta" />
      <text x={W - 2} y={Math.max(9, y(theta) - 3)} textAnchor="end" className="t">threshold {theta.toFixed(0)} µV</text>
      <text x={W - 2} y={base - 3} textAnchor="end" className="n">noise</text>
    </svg>
  );
}

function StageCard({ stage, ch }: { stage: StageId; ch: number }) {
  const info = useTask((s) => s.info), level = useJourney((s) => s.level);
  if (!info) return null;
  const s = STAGES.find((x) => x.id === stage)!, r = readStage(stage, ch, info.rig, info.cond, info.calibration?.cond.noiseUv ?? info.cond.noiseUv, DECODER_NAME[info.decoderId]);
  const picture = stage === 'contact' || stage === 'filter' || stage === 'detector';
  return (
    <div className="m-stage" data-testid="m-stage" data-stage={stage} data-status={s.status}>
      <p className="m-kicker">{s.name} <em className={`st-${s.status}`}>{s.status === 'live' ? 'computed live' : s.status === 'stand-in' ? 'statistical stand-in' : 'bypassed in the running task'}</em></p>
      {picture && <><ThresholdPicture ch={ch} /><p className="m-fine">Contact {ch + 1}’s three units at the detector, µV, and the chance each spike is counted.</p></>}
      <dl>
        <dt>In</dt><dd data-testid="m-stage-in">{r.enters}</dd>
        <dt>Does</dt><dd>{r.does}</dd>
        <dt>Out</dt><dd data-testid="m-stage-out">{r.leaves}</dd>
      </dl>
      {level !== 'observe' && <p className="m-fine" data-testid="m-stage-note">{r.note}</p>}
    </div>
  );
}

const fmtTest = (t: TestSummary) => `${t.hits} / ${t.targets}${t.meanTimeS != null ? ` · ${t.meanTimeS.toFixed(1)} s` : ''}`;
/** The one result that matters where you are. */
function Result() {
  const place = useJourney((s) => s.place), station = useJourney((s) => s.station), sel = useWorld((s) => s.selected), ctx = useWorld((s) => s.ctl.context);
  const m = useMission(), lab = useLab((s) => s.lab), rec = useLab((s) => s.rec), snap = useTask((s) => s.snap), info = useTask((s) => s.info);
  const stage = stageOf(sel), level = useJourney((s) => s.level);
  let body: ReactNode = null, kind = '';
  // at the deepest level of explanation a cell or a contact has its full card: that is the result then
  if (level === 'inspect' && place === 'cortex' && sel && sel.kind !== 'device' && ctx !== 'pilot') return null;
  if (ctx === 'pilot') {
    kind = 'pilot';
    body = <><p className="m-kicker">You have the arm <em>intent → 24 units → 8 contacts → {DECODER_NAME[info?.decoderId ?? ''] ?? 'decoder'} → arm</em></p><FeedView /><p className="m-big" data-testid="m-pilot-hits">{m.done.link ? <>{Math.min(m.pilotHits, 99)} <span>of {PILOT_HITS} reached by you</span></> : <>{snap?.hits ?? 0} <span>reached</span></>}</p><p className="m-fine">Ring: your intention alone. Dot: where the decoder put the arm.</p></>;
  } else if (stage && (place === 'cortex' || stage === 'decoder' || stage === 'arm')) {
    kind = 'stage';
    body = <><StageCard stage={stage} ch={channelOf(sel)} />{(stage === 'arm' || stage === 'decoder') && m.last && <p className="m-fine" data-testid="m-last-test">Last reach test: <b>{fmtTest(m.last)}</b>{m.baseline && m.last.digest !== m.baseline.digest ? ` · baseline ${fmtTest(m.baseline)}` : ''}.</p>}</>;
  } else if (place === 'cortex' && station === 'circuit') {
    kind = 'circuit';
    const r = lab.result, a1 = rec.P1?.ampsUv.T, a2 = rec.P2?.ampsUv.T;
    body = (
      <>
        <p className="m-kicker">Cell T <em>five-cell circuit · LIF model</em></p>
        <p className="m-big" data-testid="m-t" data-fired={r.firedMs != null ? '1' : '0'}>{r.firedMs != null ? <>fired <span>at {r.firedMs.toFixed(1)} ms</span></> : <>silent <span>{(r.thresholdMv - r.peakMv).toFixed(1)} mV short of threshold</span></>}</p>
        <p className="m-fine">Inputs: A at {(lab.setup.aMs ?? 0).toFixed(1)} ms, B at {(lab.setup.bMs ?? 0).toFixed(1)} ms.</p>
        {(a1 != null || a2 != null) && <p className="m-fine" data-testid="m-contacts">T’s spike at {a1 != null ? <>P1 <b>{a1.toFixed(0)} µV</b></> : null}{a1 != null && a2 != null ? ' · ' : ''}{a2 != null ? <>P2 <b>{a2.toFixed(0)} µV</b></> : null} — size by distance (synthetic observation model).</p>}
      </>
    );
  } else if (place === 'cortex' && station === 'array' && info) {
    kind = 'array';
    body = <><p className="m-kicker">Contact 1 <em>population model</em></p><ThresholdPicture ch={0} /><p className="m-fine">Its three units’ spike peaks at the detector, µV, and the chance each is counted. The array stands {info.rig.nearUm} µm from its nearest units.{m.last ? <> Last reach test: <b>{fmtTest(m.last)}</b>.</> : null}</p></>;
  } else if (m.last) {
    kind = 'test';
    const t = m.last;
    body = (
      <>
        <p className="m-kicker">Reach test <em>{t.digest === m.baseline?.digest ? 'baseline' : `${DECODER_NAME[t.decoderId] ?? t.decoderId} · ${t.rig.nearUm} µm · ${t.rig.threshK} × noise`}</em></p>
        <p className="m-big" data-testid="m-test" data-hits={t.hits} data-current={t.current ? '1' : '0'}>{t.hits} <span>of {t.targets}{t.meanTimeS != null ? ` · ${t.meanTimeS.toFixed(1)} s per reach` : ''}</span></p>
        <p className="m-fine">{m.baseline && t.digest !== m.baseline.digest ? <>Baseline {fmtTest(m.baseline)} on the same targets. </> : null}{PASS_HITS} of {REACH_TEST.targets} is a reliable link.{!t.current ? ' Fitted for a different set-up.' : ''}</p>
      </>
    );
  }
  if (!body) return null;
  return <aside className="m-result" aria-label="Result" data-testid="m-result" data-kind={kind}>{body}</aside>;
}

/** The table seen from above: target, intention alone, and the arm's endpoint. Drawn from the same feed as the arm in the bay. */
function FeedView() {
  const dot = useRef<SVGCircleElement | null>(null), ghost = useRef<SVGCircleElement | null>(null), tgt = useRef<SVGCircleElement | null>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const at = (v: number) => 60 + v * 46;
      dot.current?.setAttribute('cx', String(at(feed.pos[0]))); dot.current?.setAttribute('cy', String(at(-feed.pos[1])));
      ghost.current?.setAttribute('cx', String(at(feed.ghost[0]))); ghost.current?.setAttribute('cy', String(at(-feed.ghost[1])));
      if (tgt.current) { tgt.current.style.display = feed.target ? '' : 'none'; if (feed.target) { tgt.current.setAttribute('cx', String(at(feed.target[0]))); tgt.current.setAttribute('cy', String(at(-feed.target[1]))); } }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <svg className="m-feed" viewBox="0 0 120 120" role="img" aria-label="The reach table from above" data-testid="m-feed">
      <rect x="6" y="6" width="108" height="108" rx="6" className="table" />
      <circle ref={tgt} r="7.4" className="target" />
      <circle ref={ghost} r="3.6" className="ghost" />
      <circle ref={dot} r="3.2" className="dot" />
    </svg>
  );
}

/** What is selected and what it lets you do — or, with nothing selected, the handful of controls that matter here. */
function Context({ act }: { act: MissionActs }) {
  const sel = useWorld((s) => s.selected), ctl = useWorld((s) => s.ctl), tool = useLab((s) => s.tool), place = useJourney((s) => s.place), station = useJourney((s) => s.station);
  // the values a selection shows change with the models: follow them
  useTask((s) => s.info); useLab((s) => s.lab.setup); useMission((s) => s.busy);
  const gp = ctl.pad ? padNames() : null, m = useMission.getState();
  useEffect(() => { noteSelection(sel); }, [sel]);
  if (place !== 'cortex' && place !== 'bay') return null;
  const adj = adjustFor(sel), use = useFor(sel);
  let lead: ReactNode, keys: ReactNode = null;
  if (ctl.context === 'pilot') {
    lead = <><b>Decoder Pilot</b> · your {gp ? 'left stick' : 'movement keys'} are the intended movement</>;
    keys = <><span><Cap>{gp ? gp.east : 'Esc'}</Cap> give the controls back</span></>;
  } else if (ctl.mode === 'orbit') {
    lead = <>Looking at <b>{ctl.orbitLabel || 'the selection'}</b> · your craft waits</>;
    keys = <span><Cap>{gp ? gp.east : 'Esc'}</Cap> back to your craft</span>;
  } else if (tool) {
    lead = <><b>{tool}</b> in hand · it snaps to just outside what you aim at</>;
    keys = <><span><Cap>{gp ? gp.south : 'click'}</Cap> put it down</span><span><Cap>{gp ? gp.east : 'Esc'}</Cap> put it away</span></>;
  } else if (sel) {
    const d = sel.kind === 'device' ? DEVICES[sel.id] : null, name = d?.label ?? labelOf(sel.kind, sel.id), part = sel.part && !['cell body', 'contact'].includes(sel.part) && sel.kind !== 'device' ? sel.part : '';
    lead = <><i className="m-dot" aria-hidden="true" /><b data-testid="m-selected" data-kind={sel.kind} data-id={sel.id}>{name.replace(/^./, (c) => c.toUpperCase())}</b>{part ? ` · ${part}` : ''}{d ? <span className="m-role"> · {d.role}</span> : null}</>;
    keys = (
      <>
        {adj && (
          <span className="m-adjust" data-testid="m-adjust">
            <button type="button" className="m-btn" disabled={adj.atMin} onClick={() => adj.step(-1)} data-testid="m-less" aria-label={`${adj.what}: ${adj.less}`}>◂ {adj.less}</button>
            <span className="m-val"><small>{adj.what}</small><b data-testid="m-value">{adj.value}</b></span>
            <button type="button" className="m-btn" disabled={adj.atMax} onClick={() => adj.step(1)} data-testid="m-more" aria-label={`${adj.what}: ${adj.more}`}>{adj.more} ▸</button>
            <Cap>{gp ? 'D-pad ← →' : '[ ]'}</Cap>
          </span>
        )}
        {use && <button type="button" className="m-btn primary" disabled={use.busy} onClick={use.run} data-testid="m-use">{use.label} <Cap>{gp ? gp.south : 'Enter'}</Cap></button>}
        {!adj && !use && sel.kind !== 'link' && sel.kind !== 'landmark' && <span><Cap>{gp ? 'D-pad ↑' : 'F'}</Cap> look at it</span>}
        {sel.kind === 'site' && /^P[12]$/.test(sel.id) && <span><Cap>{gp ? gp.south : 'drag'}</Cap> hold on an arrow to move it</span>}
      </>
    );
  } else {
    lead = gp ? <>Put the centre mark on something · <Cap>{gp.south}</Cap> selects</> : <>Point at something · click selects</>;
    keys = gp
      ? <><span><Cap>L</Cap> fly</span><span><Cap>R</Cap> look</span><span><Cap>{gp.rt}</Cap><Cap>{gp.lt}</Cap> up · down</span><span><Cap>{gp.west}</Cap> brake</span>{place === 'cortex' && station === 'circuit' && <span><Cap>D-pad ← →</Cap> contacts P1 · P2</span>}{place === 'cortex' && <span><Cap>{gp.view}</Cap> hold: back out</span>}</>
      : <><span><Cap>W A S D</Cap> fly</span><span><Cap>E</Cap><Cap>Q</Cap> up · down</span><span>drag to look</span>{place === 'cortex' && station === 'circuit' && <span><Cap>C</Cap> contact in hand</span>}<span><Cap>H</Cap> all controls</span></>;
  }
  return (
    <div className="m-ctx" data-testid="m-context" data-adjust={adj ? '1' : '0'} data-use={use ? '1' : '0'}>
      <p className="m-lead">{lead}</p>
      <div className="m-keys">{keys}</div>
      {place === 'bay' && m.started && !sel && <button type="button" className="m-link" onClick={act.toBrain} data-testid="m-to-brain">Go to the brain →</button>}
    </div>
  );
}

/** What the assistant says about a result: a sentence chosen by authored rules from the model's own numbers. */
function Assistant() {
  const told = useMission((s) => s.told);
  const [show, setShow] = useState(false);
  useEffect(() => { if (!told) return; setShow(true); const t = setTimeout(() => setShow(false), 11000); return () => clearTimeout(t); }, [told]);
  if (!told || !show) return null;
  return <div className="m-says" role="status" aria-live="polite" data-testid="m-says"><i>Assistant</i><p>{told.text}</p><button type="button" className="m-x" onClick={() => setShow(false)} aria-label="Dismiss">×</button></div>;
}

function StartCard({ act }: { act: MissionActs }) {
  const m = useMission(), gp = useWorld((s) => s.ctl.pad) ? padNames() : null, visited = useJourney((s) => s.visited);
  const step = currentStep(m.done, !!m.fault);
  if (m.started) return null;
  const again = Object.keys(m.done).length > 0;
  return (
    <div className="m-start" role="dialog" aria-label="Mission 01" data-testid="m-start">
      <p className="m-eyebrow">HAMILTONIAN NEUROVERSE · MISSION 01</p>
      <h1>Restore movement</h1>
      <p className="m-brief">You operate a virtual neuroprobe — the pearl craft in front of you. On the table to the left, a virtual arm is driven by a decoder that reads a simulated motor cortex. <b>It does not work.</b> Find out why, and build a link that does.</p>
      <div className="m-row">
        {again
          ? <><button type="button" className="m-btn hero" onClick={visited ? act.resume : act.begin} data-testid="m-continue">Continue{step ? ` — ${step.goal}` : ''} <Cap>{gp ? gp.south : 'Enter'}</Cap></button><button type="button" className="m-btn" onClick={() => { void restartMission().then(act.begin); }} data-testid="m-restart">Start over</button></>
          : <button type="button" className="m-btn hero" onClick={act.begin} data-testid="m-begin">Begin <Cap>{gp ? gp.south : 'Enter'}</Cap></button>}
      </div>
      <p className="m-fine">A simulation for learning. The volunteer, the arm and every signal are fictional and synthetic: nothing here records from a person, treats anyone or predicts a clinical result. You can fly already — {gp ? 'the sticks' : 'W A S D and a drag'} work now.</p>
    </div>
  );
}

function Outcome() {
  const m = useMission(), gp = useWorld((s) => s.ctl.pad) ? padNames() : null;
  if (!m.outcome || !m.baseline) return null;
  const mine = m.best ?? m.last, d = m.fault ? m.drills[m.fault] ?? null : null, name = DRILLS.find((x) => x.id === m.fault)?.name.toLowerCase() ?? '';
  const next = DRILLS.find((x) => !m.drills[x.id]) ?? null, line = (t: TestSummary) => `${t.rig.nearUm} µm · ${t.rig.threshK} × noise · ${DECODER_NAME[t.decoderId] ?? t.decoderId}${t.meanTimeS != null ? ` · ${t.meanTimeS.toFixed(1)} s per reach` : ''}`;
  return (
    <div className="m-outcome" role="dialog" aria-label="Mission result" data-testid="m-outcome" data-drill={d ? (d.untouched ? 'held' : 'recovered') : ''}>
      <p className="m-eyebrow">MISSION 01 · {d ? (d.untouched ? 'THE LINK HELD' : 'CONTROL RECOVERED') : 'LINK ESTABLISHED'}</p>
      <h1>{d ? (d.untouched ? `It held through “${name}” without a change.` : `Control came back with “${name}” still in force.`) : 'The arm follows the intention.'}</h1>
      <div className="m-versus">
        <div><small>As found</small><b>{m.baseline.hits} / {m.baseline.targets}</b><span>{line(m.baseline)}</span></div>
        <i aria-hidden="true">→</i>
        {mine && <div className="mine"><small>Your link</small><b>{mine.hits} / {mine.targets}</b><span>{line(mine)}</span></div>}
        {d && <><i aria-hidden="true">→</i><div className="mine"><small>With the fault</small><b>{d.result.hits} / {d.result.targets}</b><span>{line(d.result)} · {d.untouched ? 'nothing changed' : `after ${d.tests} test${d.tests === 1 ? '' : 's'}`}</span></div></>}
      </div>
      <p className="m-fine">The same eight targets and the same noise in every test; a scripted operator in every test. You also reached {m.pilotHits} targets with your own intent, through the decoder. These are results of declared models — not evidence about any person or device.</p>
      <ul className="m-drills" aria-label="Fault drills" data-testid="m-drills">
        {DRILLS.map((x) => { const r = m.drills[x.id]; return (
          <li key={x.id}><button type="button" className={`m-btn${m.fault === x.id ? ' primary' : ''}`} disabled={!!m.busy} onClick={() => void startDrill(x.id)} data-testid={`m-drill-${x.id}`} title={x.what}>{r ? '✓ ' : ''}{x.name}</button><span>{r ? `${r.result.hits} / ${r.result.targets}${r.result.meanTimeS != null ? ` · ${r.result.meanTimeS.toFixed(1)} s` : ''} · ${r.untouched ? 'held without a change' : `recovered in ${r.tests} test${r.tests === 1 ? '' : 's'}`}` : m.fault === x.id ? 'in force now' : x.what}</span></li>
        ); })}
      </ul>
      <div className="m-row">
        {next && <button type="button" className="m-btn hero" disabled={!!m.busy} onClick={() => void startDrill(next.id)} data-testid="m-drill">{m.drill ? 'Next drill' : 'Fault drill'}: {next.name.toLowerCase()} <Cap>{gp ? gp.south : 'Enter'}</Cap></button>}
        {m.fault && <button type="button" className="m-btn" disabled={!!m.busy} onClick={() => { void endDrill(); useMission.setState({ outcome: false }); }} data-testid="m-restore">Clear the fault</button>}
        <button type="button" className="m-btn" onClick={() => useMission.setState({ outcome: false })} data-testid="m-keep">Keep flying <Cap>{gp ? gp.east : 'Esc'}</Cap></button>
      </div>
    </div>
  );
}

/** On the whole brain: where to go in, and the way back to the bay. */
function BrainPrompt({ act }: { act: MissionActs }) {
  const gp = useWorld((s) => s.ctl.pad) ? padNames() : null, visited = useJourney((s) => s.visited), resume = useJourney((s) => s.resume);
  return (
    <div className="m-brain" data-testid="m-brain">
      <p>The glow marks the <b>left precentral gyrus</b>. The atlas does not draw the border of primary motor cortex inside it.</p>
      <div className="m-row">
        <button type="button" className="m-btn hero" onClick={visited && resume ? act.resume : act.enter} data-testid="m-enter">{visited && resume ? 'Return to where you were' : 'Go in'} <Cap>{gp ? gp.south : 'Enter'}</Cap></button>
        {visited && resume && <button type="button" className="m-btn" onClick={act.enter} data-testid="m-enter-fresh">Enter from the surface</button>}
        <button type="button" className="m-btn" onClick={act.toBay} data-testid="m-to-bay">Back to the bay <Cap>{gp ? gp.east : 'Esc'}</Cap></button>
      </div>
    </div>
  );
}

export function MissionHud({ act }: { act: MissionActs }) {
  const place = useJourney((s) => s.place), outcome = useMission((s) => s.outcome), started = useMission((s) => s.started);
  const replay = useMission(() => replaying());
  const [, tick] = useState(0);
  // the replay is not React state: look twice a second whether one is running (for the "skip" control)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, []);
  return (
    <div className="m-hud" data-testid="m-hud" data-done={missionDone(useMission.getState().done) ? '1' : '0'}>
      <Objective act={act} />
      {started && (place === 'cortex' || place === 'bay') && <Result />}
      {place === 'brain' && started && <BrainPrompt act={act} />}
      {!outcome && <Context act={act} />}
      {(replay || replaying()) && <button type="button" className="m-btn m-skip" onClick={stopReplay} data-testid="m-skip">Skip the replay</button>}
      {place === 'bay' && <StartCard act={act} />}
      <Outcome />
    </div>
  );
}
export { BASELINE as MISSION_BASELINE };
export type { Selection };
