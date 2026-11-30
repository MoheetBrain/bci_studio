// What is on screen during Mission 01, and nothing more than that:
//   where you are · what to do next · what is selected and what it lets you do · the tool in hand · one result · the
//   controls that matter right now.
// Everything else — the traces, the equations, the parameters, the sources, the full instrument panels — is one level
// of explanation away (Observe → Understand → Inspect) or in the free exploration at #/world/free.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { explainDigitised, pulseThreshold, PULSE, type Digitised, type PulseRun } from '../model/lessons';
import { ACTS, BASELINE, DRILLS, MISSION, PASS_HITS, PILOT_HITS, STAGES, STEPS, currentStep, explainFor, hintFor, missionDone, readStage, unitsAt, type StageId, type StepId, type TestSummary } from '../model/mission';
import { REACH_TEST, detectorNoiseUv } from '../model/pilot';
import { DEST, DESTS, DISTRICT_NAME } from '../model/places';
import { useWorld, type Selection } from '../worldStore';
import { useLab } from '../journey/circuitLab';
import { useTask } from '../journey/decoderTask';
import { EXEMPLAR_ID } from '../journey/exemplar';
import { labelOf } from '../journey/Hud';
import { useJourney } from '../journey/journeyStore';
import { padNames } from '../journey/pad';
import { useNav } from '../nav/nav';
import { REGION_CARDS, cardKey } from '../../atlas/content/regions';
import { ENTERABLE } from '../journey/BrainStage';
import { audio, type AudioPrefs } from '../audio/engine';
import { DECODER_NAME, DEVICES, adcNow, adjustFor, canSkip, channelOf, endDrill, feed, hooks, noteSelection, readFacts, replaying, restartMission, skipStep, stageOf, startDrill, stopReplay, useFor, useMission } from './mission';
export { nextDrill } from './mission';
import './mission.css';

export interface MissionActs { begin: () => void; resume: () => void; toBrain: () => void; toBay: () => void; enter: () => void; pilot: () => void; hint: () => void; destinations: () => void }

const Cap = ({ children }: { children: ReactNode }) => <kbd className="m-cap">{children}</kbd>;

/** Where the craft is, in words: the place, and the district of it. */
function useWhere(): { place: string; what: string } {
  const place = useJourney((s) => s.place), district = useNav((s) => s.district);
  if (place === 'bay') return { place: 'Research headquarters', what: 'the bay · a staging room, not to scale with the tissue' };
  if (place === 'brain' || place === 'leaving') return { place: 'The whole brain', what: 'the world map · measured anatomy (atlas)' };
  if (place === 'entering') return { place: 'Going in', what: '15 cm → 100 µm' };
  return { place: `Motor cortex · ${district ? DISTRICT_NAME[district] : 'tissue'}`, what: district === 'population' || district === 'recording' || district === 'exit' ? 'illustrative tissue · population model' : district === 'neuron' ? 'illustrative tissue · one reconstructed neuron' : district === 'circuit' ? 'illustrative tissue · five-cell circuit model' : 'illustrative tissue' };
}

function Objective({ act }: { act: MissionActs }) {
  const m = useMission(), where = useWhere(), place = useJourney((s) => s.place);
  const step = currentStep(m.done, !!m.fault), info = useTask((s) => s.info);
  const all = STEPS.filter((s) => !s.drill || m.fault);
  const drillName = DRILLS.find((x) => x.id === m.fault)?.name ?? 'Fault drill';
  const gp = useWorld((s) => s.ctl.pad) ? padNames() : null;
  // the hint offers itself after a while without progress on the step
  useEffect(() => { if (!step || !m.started) return; useMission.setState({ hint: false }); const t = setTimeout(() => useMission.setState({ hint: true }), 50000); return () => clearTimeout(t); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [step?.id, m.started]);
  const [asking, setAsking] = useState(false);
  const elsewhere = step && m.started && ((step.where === 'bay' && place === 'cortex') || (step.where === 'tissue' && place === 'bay'));
  const skip = step && canSkip();
  return (
    <section className="m-obj" aria-label="Mission" data-testid="m-objective" data-step={step?.id ?? 'done'} data-started={m.started ? '1' : '0'}>
      <p className="m-where" data-testid="m-where"><b>{where.place}</b><span>{where.what}</span></p>
      {m.started && (
        <>
          <p className="m-act" data-testid="m-act">{MISSION.title.toUpperCase()}{step ? <> · {step.drill ? `DRILL — ${drillName}` : <>CHAPTER {step.act} OF 8 — {ACTS[step.act]}</>}</> : <> · complete{Object.keys(m.drills).length ? ` · ${Object.keys(m.drills).length} of ${DRILLS.length} drills passed` : ''}</>}</p>
          <h2 className="m-goal" data-testid="m-goal">{step ? step.goal : m.fault ? 'The link holds with the fault in force.' : 'The link holds. Revisit a place, open the workbench — or try a fault drill.'}</h2>
          {!step && <p className="m-more">Every place is in the destinations list. The reach-test board in the bay chooses a fault drill.</p>}
          {step && !elsewhere && <p className="m-why" data-testid="m-why">{step.why}</p>}
          {step && <p className="m-more" data-testid="m-more">{elsewhere ? (step.where === 'bay' ? 'That is in the bay: the uplink gate past the end of the rail leads there.' : 'That is in the tissue: go to the brain map and in at the motor cortex.') : step.more}</p>}
          {step && m.hint && info && <p className="m-hint" data-testid="m-hint"><i>Next</i> {hintFor(step.id, readFacts(), info.rig)}</p>}
          <div className="m-pips" role="img" aria-label={`${all.filter((s) => m.done[s.id]).length} of ${all.length} steps done`}>
            {all.map((s) => <i key={s.id} className={`${m.done[s.id] ? 'done' : ''}${s.id === step?.id ? ' now' : ''}${s.drill ? ' drill' : ''}${m.skipped.includes(s.id) ? ' skipped' : ''}`} title={`${s.act}. ${s.goal}`} />)}
          </div>
          <div className="m-links">
            {step && <button type="button" className="m-link strong" onClick={() => useMission.setState({ explain: !m.explain })} data-testid="m-explain-btn" aria-expanded={m.explain}>Explain this <Cap>{gp ? gp.up : 'X'}</Cap></button>}
            {step && !m.hint && <button type="button" className="m-link" onClick={act.hint} data-testid="m-hint-btn">what do I do?</button>}
            {skip && <button type="button" className="m-link" onClick={skipStep} data-testid="m-skip-step" title="You have done this before in this browser. Passing it over marks it done; you can still do it.">skip — I know this</button>}
            <button type="button" className="m-link" onClick={() => useMission.setState({ log: true })} data-testid="m-log-btn">log</button>
            {!asking && <button type="button" className="m-link" onClick={() => setAsking(true)} data-testid="m-restart-ask">start over</button>}
          </div>
          {asking && <p className="m-more" data-testid="m-restart-confirm">Start the mission again from nothing? Every step, every result, your rig and the circuit experiment go back to how they were found. Places you have found stay found. <button type="button" className="m-link" onClick={() => { setAsking(false); void restartMission(); }} data-testid="m-restart-yes">Yes, start over</button> · <button type="button" className="m-link" onClick={() => setAsking(false)} data-testid="m-restart-no">No</button></p>}
        </>
      )}
      <Assistant />
    </section>
  );
}

/** The idea behind the present step, for a player who is missing it: the concept, not the button. */
function Explain() {
  const m = useMission(), step = currentStep(m.done, !!m.fault), gp = useWorld((s) => s.ctl.pad) ? padNames() : null;
  if (!m.explain || !step) return null;
  const e = explainFor(step.id);
  return (
    <aside className="m-explain" role="dialog" aria-label={e.title} data-testid="m-explain" data-takes-focus>
      <p className="m-eyebrow">THE IDEA · CHAPTER {step.act}</p>
      <h2>{e.title}</h2>
      {e.text.map((t, i) => <p key={i}>{t}</p>)}
      <div className="m-row"><button type="button" className="m-btn primary" onClick={() => useMission.setState({ explain: false })} data-testid="m-explain-close">Got it <Cap>{gp ? gp.east : 'Esc'}</Cap></button></div>
      <p className="m-fine">Authored explanation, with numbers from this game’s own models. Not a language model.</p>
    </aside>
  );
}

/** A small line chart of one trace against time, with optional horizontal marks. */
function Spark({ ys, lo, hi, marks = [], ticks = [], second, testid, label }: { ys: ArrayLike<number>; lo: number; hi: number; marks?: Array<{ y: number; cls: string; text?: string }>; ticks?: Array<{ x: number; text: string; cls?: string }>; second?: ArrayLike<number>; testid: string; label: string }) {
  const W = 232, H = 92, n = ys.length, X = (i: number) => (i / Math.max(1, n - 1)) * W, Y = (v: number) => H - 14 - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (H - 22);
  const path = (a: ArrayLike<number>) => { let d = ''; for (let i = 0; i < a.length; i++) d += `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(a[i]).toFixed(1)}`; return d; };
  return (
    <svg className="m-spark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} data-testid={testid}>
      {marks.map((k, i) => <g key={i}><line x1="0" x2={W} y1={Y(k.y)} y2={Y(k.y)} className={k.cls} />{k.text && <text x={W - 2} y={Y(k.y) - 3} textAnchor="end" className={k.cls}>{k.text}</text>}</g>)}
      {ticks.map((k, i) => <g key={i} className={k.cls ?? 'tick'}><line x1={k.x * W} x2={k.x * W} y1={H - 14} y2={H - 9} /><text x={Math.min(W - 6, Math.max(6, k.x * W))} y={H - 1} textAnchor="middle">{k.text}</text></g>)}
      {second && <path d={path(second)} className="second" />}
      <path d={path(ys)} className="trace" />
    </svg>
  );
}

/** At the neuron: what the membrane model did with the last pulse. A separate model, shown beside a reconstructed shape. */
function NeuronCard() {
  const amp = useMission((s) => s.pulseAmp), pulse = useMission((s) => s.pulse), level = useJourney((s) => s.level);
  const run: PulseRun | null = pulse?.run ?? null, thr = useMemo(() => pulseThreshold(), []);
  return (
    <>
      <p className="m-kicker">Membrane model <em>Hodgkin–Huxley · one point · not this cell</em></p>
      {run
        ? <><Spark ys={run.v} lo={-85} hi={50} testid="m-pulse-trace" label={`Membrane potential after a ${run.ampUaCm2} microamp pulse: ${run.fired ? 'an action potential' : 'no action potential'}`} marks={[{ y: run.restMv, cls: 'rest', text: 'rest −65 mV' }, { y: 0, cls: 'zero', text: '0 mV' }]} ticks={[{ x: PULSE.onMs / PULSE.durationMs, text: 'pulse' }, { x: 1, text: `${PULSE.durationMs} ms`, cls: 'end' }]} />
            <p className="m-big" data-testid="m-pulse" data-fired={run.fired ? '1' : '0'} data-amp={run.ampUaCm2}>{run.fired ? <>fired <span>peak {run.peakMv >= 0 ? '+' : ''}{run.peakMv.toFixed(0)} mV · {run.latencyMs!.toFixed(1)} ms after the pulse</span></> : <>no spike <span>peak {run.peakMv.toFixed(0)} mV, then back to rest</span></>}</p></>
        : <p className="m-fine">Select the large neuron and send it a pulse. The trace of its membrane voltage appears here.</p>}
      <p className="m-fine">Pulse set to <b>{amp} µA/cm²</b> for 1 ms.{run && run.fired && amp > thr ? <> The smallest pulse that fires it on these steps is {thr}.</> : null}</p>
      {level !== 'observe' && <p className="m-fine" data-testid="m-neuron-note">The shape beside you is a reconstructed human neuron (H01 dataset): structure only. The voltage is the Hodgkin–Huxley model of one patch of squid-axon membrane (1952). The cell lights all at once because a point has no branches: this says nothing about how a spike travels through them.</p>}
    </>
  );
}

/** At the circuit: the target's membrane potential over the run, against its threshold — one focused waveform. */
function CircuitCard() {
  const lab = useLab((s) => s.lab), rec = useLab((s) => s.rec);
  const r = lab.result, run = r.run, ti = run.circuit.cells.findIndex((c) => c.id === 'T'), rest = run.circuit.cells[ti].el;
  const ys = useMemo(() => { const v = run.v[ti], out = new Float32Array(121); for (let i = 0; i <= 120; i++) out[i] = v[Math.min(v.length - 1, Math.round((i / 120) * (v.length - 1)))]; return out; }, [run, ti]);
  const T = run.nSteps * run.dt, a1 = rec.P1?.ampsUv.T, a2 = rec.P2?.ampsUv.T, a = lab.setup.aMs, b = lab.setup.bMs;
  const ticks = [...(a != null ? [{ x: a / T, text: 'A' }] : []), ...(b != null ? [{ x: b / T, text: 'B' }] : []), ...(r.firedMs != null ? [{ x: r.firedMs / T, text: 'spike', cls: 'fire' }] : [])];
  return (
    <>
      <p className="m-kicker">Target cell T <em>five-cell circuit · LIF model</em></p>
      <Spark ys={ys} lo={rest - 3} hi={r.thresholdMv + 4} testid="m-t-trace" label={`T's membrane potential over ${T} ms against its threshold`} marks={[{ y: r.thresholdMv, cls: 'theta', text: `threshold ${r.thresholdMv.toFixed(0)} mV` }, { y: rest, cls: 'rest' }]} ticks={ticks} />
      <p className="m-big" data-testid="m-t" data-fired={r.firedMs != null ? '1' : '0'}>{r.firedMs != null ? <>fired <span>at {r.firedMs.toFixed(1)} ms</span></> : <>silent <span>{(r.thresholdMv - r.peakMv).toFixed(1)} mV short of threshold</span></>}</p>
      <p className="m-fine" data-testid="m-inputs">Inputs: A {a != null ? <>at <b>{a.toFixed(1)} ms</b></> : <b>off</b>} · B {b != null ? <>at <b>{b.toFixed(1)} ms</b></> : <b>off</b>}{a != null && b != null ? <> · {Math.abs(b - a).toFixed(1)} ms apart</> : null}.</p>
      {(a1 != null || a2 != null) && <p className="m-fine" data-testid="m-contacts">Heard from outside: T’s spike at {a1 != null ? <>P1 <b>{a1.toFixed(0)} µV</b></> : null}{a1 != null && a2 != null ? ' · ' : ''}{a2 != null ? <>P2 <b>{a2.toFixed(0)} µV</b></> : null} — size by distance (synthetic observation model).</p>}
    </>
  );
}

/** At the converter: one spike through an ideal gain and the ideal quantiser — why a small signal can vanish, and how it saturates. */
function AdcCard() {
  useMission((s) => s.adcGain);
  const d: Digitised = adcNow();
  const lo = -d.ampUv * 1.25, hi = d.ampUv * 0.75;
  return (
    <div className="m-adc" data-testid="m-adc" data-verdict={d.verdict} data-gain={d.gain} data-levels={d.levels}>
      <p className="m-kicker">The invisible spike <em>engineering experiment · not the live task</em></p>
      <Spark ys={d.digitalUv} second={d.analogueUv} lo={lo} hi={hi} testid="m-adc-trace" label={`A ${d.ampUv} microvolt spike at gain ${d.gain}: ${d.verdict}`} marks={[{ y: 0, cls: 'rest' }]} />
      <p className="m-legend"><i className="thin" /> at the electrode <i className="bold" /> what the numbers say</p>
      <p className="m-big" data-testid="m-adc-verdict"><em>{d.verdict}</em> <span>{d.levels} level{d.levels === 1 ? '' : 's'} · 1 step = {d.lsbUv >= 1 ? d.lsbUv.toFixed(1) : d.lsbUv.toFixed(3)} µV</span></p>
      <p className="m-fine">{explainDigitised(d)}</p>
      <p className="m-fine">A {d.ampUv} µV spike, gain × {d.gain.toLocaleString('en-GB')}, a {d.bits}-bit converter over ±{d.vrefV} V. Ideal parts only: no filter, no amplifier noise.</p>
    </div>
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
      {stage === 'adc' && <AdcCard />}
    </div>
  );
}

const fmtTest = (t: TestSummary) => `${t.hits} / ${t.targets}${t.meanTimeS != null ? ` · ${t.meanTimeS.toFixed(1)} s` : ''}`;
/** The one result that matters where you are. */
function Result() {
  const place = useJourney((s) => s.place), station = useJourney((s) => s.station), sel = useWorld((s) => s.selected), ctx = useWorld((s) => s.ctl.context);
  const m = useMission(), snap = useTask((s) => s.snap), info = useTask((s) => s.info), district = useNav((s) => s.district), found = useNav((s) => s.discovered);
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
  } else if (place === 'cortex' && (district === 'neuron' || (sel?.kind === 'context' && sel.id === EXEMPLAR_ID))) {
    kind = 'neuron';
    body = <NeuronCard />;
  } else if (place === 'cortex' && district === 'arrival') {
    kind = 'overview';
    body = <><p className="m-kicker">The block <em>illustrative tissue · about 2 mm long</em></p><ol className="m-places">{DESTS.filter((d) => d.place === 'cortex').map((d) => <li key={d.id} className={found[d.id] ? 'found' : ''}><b>{d.n}</b>{d.short}</li>)}</ol><p className="m-fine">Six places, in the order a signal is followed. The cyan arrowheads lead to the next one; they are guidance, not anatomy.</p></>;
  } else if (place === 'cortex' && station === 'circuit') {
    kind = 'circuit';
    body = <CircuitCard />;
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
      ? <><span><Cap>L</Cap> fly</span><span><Cap>R</Cap> look</span><span><Cap>{gp.rt}</Cap><Cap>{gp.lt}</Cap> up · down</span><span><Cap>{gp.west}</Cap> brake</span>{place === 'cortex' && station === 'circuit' && <span><Cap>D-pad ← →</Cap> contacts P1 · P2</span>}<span><Cap>{gp.view}</Cap> destinations</span></>
      : <><span><Cap>W A S D</Cap> fly</span><span><Cap>E</Cap><Cap>Q</Cap> up · down</span><span>drag to look</span>{place === 'cortex' && station === 'circuit' && <span><Cap>C</Cap> contact in hand</span>}<span><Cap>G</Cap> destinations</span><span><Cap>H</Cap> all controls</span></>;
  }
  return (
    <div className="m-ctx" data-testid="m-context" data-adjust={adj ? '1' : '0'} data-use={use ? '1' : '0'}>
      <p className="m-lead">{lead}</p>
      <div className="m-keys">{keys}</div>
      {place === 'bay' && m.started && !sel && <button type="button" className="m-link" onClick={act.toBrain} data-testid="m-to-brain">Go to the brain map →</button>}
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
      <h1>{MISSION.title}</h1>
      <p className="m-question" data-testid="m-question">{MISSION.question}</p>
      <p className="m-brief">You fly a virtual neuroprobe — the pearl craft. On the table, a virtual arm is driven by a decoder that reads a simulated motor cortex. <b>It misses most of its targets.</b> Follow the signal from one neuron to the arm, find where it is lost, and fix the link.</p>
      <div className="m-row">
        {again
          ? <><button type="button" className="m-btn hero" onClick={visited ? act.resume : act.begin} data-testid="m-continue">Continue{step ? ` — chapter ${step.act}` : ''} <Cap>{gp ? gp.south : 'Enter'}</Cap></button><button type="button" className="m-btn" onClick={() => { void restartMission().then(act.begin); }} data-testid="m-restart">Start over</button></>
          : <button type="button" className="m-btn hero" onClick={act.begin} data-testid="m-begin">Begin <Cap>{gp ? gp.south : 'Enter'}</Cap></button>}
        <button type="button" className="m-btn" onClick={act.destinations} data-testid="m-start-places">Destinations <Cap>{gp ? gp.view : 'G'}</Cap></button>
        <button type="button" className="m-btn" onClick={() => useMission.setState({ bench: true })} data-testid="m-start-bench">Workbench</button>
      </div>
      <p className="m-fine">A simulation for learning: every signal is synthetic, and nothing here records from a person or predicts a clinical result. You can fly already — {gp ? 'the sticks' : 'W A S D and a drag'} work now.</p>
    </div>
  );
}

/** What each chapter showed, in one line, with the player's own numbers where the models gave some. */
function found(m: ReturnType<typeof useMission.getState>, lab: ReturnType<typeof useLab.getState>): Array<{ n: number; id: StepId; text: string }> {
  const out: Array<{ n: number; id: StepId; text: string }> = [], r = lab.lab.result, a1 = lab.rec.P1?.ampsUv.T, a2 = lab.rec.P2?.ampsUv.T, skipped = (id: StepId) => m.skipped.includes(id);
  if (m.done.neuron) out.push({ n: 3, id: 'neuron', text: skipped('neuron') ? 'The neuron — passed over (done before).' : `A neuron fires all-or-nothing: below a threshold nothing, above it a full spike (membrane model; ${pulseThreshold()} µA/cm² was enough here).` });
  if (m.done.timing) out.push({ n: 4, id: 'timing', text: skipped('timing') ? 'Biological computation — passed over (done before).' : `A cell adds up inputs that arrive close together and fires only past its threshold${r.firedMs != null && lab.lab.setup.aMs != null && lab.lab.setup.bMs != null ? ` (T fired with the inputs ${Math.abs(lab.lab.setup.bMs - lab.lab.setup.aMs).toFixed(1)} ms apart)` : ''}.` });
  if (m.done.record) out.push({ n: 5, id: 'record', text: skipped('record') ? 'Recording — passed over (done before).' : `A contact outside the cell gets a small echo that shrinks with distance${a1 != null && a2 != null ? ` (${Math.max(a1, a2).toFixed(0)} µV near, ${Math.min(a1, a2).toFixed(0)} µV further away)` : ''}.` });
  if (m.done.chain) out.push({ n: 6, id: 'chain', text: `Between contact and computer is a chain of stages — each can lose the signal${m.adcTried ? '; without gain a microvolt spike falls inside one step of the converter' : ''}.` });
  if (m.done.link && m.baseline && (m.best ?? m.last)) { const t = (m.best ?? m.last)!; out.push({ n: 7, id: 'link', text: `The link failed because spikes arrived smaller than the threshold. With the array at ${t.rig.nearUm} µm and a fresh calibration: ${t.hits} of ${t.targets} on the same targets (it was ${m.baseline.hits}).` }); }
  if (m.done.pilot) out.push({ n: 8, id: 'pilot', text: `Your own intention moved the arm through the decoder — ${m.pilotHits} targets — and through nothing else.` });
  return out;
}

function Outcome() {
  const m = useMission(), lab = useLab(), gp = useWorld((s) => s.ctl.pad) ? padNames() : null;
  if (!m.outcome || !m.baseline) return null;
  const mine = m.best ?? m.last, d = m.fault ? m.drills[m.fault] ?? null : null, name = DRILLS.find((x) => x.id === m.fault)?.name.toLowerCase() ?? '';
  const next = DRILLS.find((x) => !m.drills[x.id]) ?? null, line = (t: TestSummary) => `${t.rig.nearUm} µm · ${t.rig.threshK} × noise · ${DECODER_NAME[t.decoderId] ?? t.decoderId}${t.meanTimeS != null ? ` · ${t.meanTimeS.toFixed(1)} s per reach` : ''}`;
  return (
    <div className="m-outcome" role="dialog" aria-label="Mission result" data-testid="m-outcome" data-drill={d ? (d.untouched ? 'held' : 'recovered') : ''} data-takes-focus>
      <p className="m-eyebrow">MISSION 01 · {d ? (d.untouched ? 'THE LINK HELD' : 'CONTROL RECOVERED') : 'FIRST CONTACT MADE'}</p>
      <h1>{d ? (d.untouched ? `It held through “${name}” without a change.` : `Control came back with “${name}” still in force.`) : 'Information left a neuron and moved an arm.'}</h1>
      <div className="m-versus">
        <div><small>As found</small><b>{m.baseline.hits} / {m.baseline.targets}</b><span>{line(m.baseline)}</span></div>
        <i aria-hidden="true">→</i>
        {mine && <div className="mine"><small>Your link</small><b>{mine.hits} / {mine.targets}</b><span>{line(mine)}</span></div>}
        {d && <><i aria-hidden="true">→</i><div className="mine"><small>With the fault</small><b>{d.result.hits} / {d.result.targets}</b><span>{line(d.result)} · {d.untouched ? 'nothing changed' : `after ${d.tests} test${d.tests === 1 ? '' : 's'}`}</span></div></>}
      </div>
      {!d && <ul className="m-found" aria-label="What you found" data-testid="m-found">{found(m, lab).map((f) => <li key={f.id}><b>{f.n}</b>{f.text}</li>)}</ul>}
      <p className="m-fine">The same eight targets and the same noise in every test; a scripted operator in every test. These are results of declared models — a membrane model, a five-cell circuit and a 24-unit population that are NOT joined to one another — not evidence about any person or device.</p>
      <ul className="m-drills" aria-label="Fault drills" data-testid="m-drills">
        {DRILLS.map((x) => { const r = m.drills[x.id]; return (
          <li key={x.id}><button type="button" className={`m-btn${m.fault === x.id ? ' primary' : ''}`} disabled={!!m.busy} onClick={() => void startDrill(x.id)} data-testid={`m-drill-${x.id}`} title={x.what}>{r ? '✓ ' : ''}{x.name}</button><span>{r ? `${r.result.hits} / ${r.result.targets}${r.result.meanTimeS != null ? ` · ${r.result.meanTimeS.toFixed(1)} s` : ''} · ${r.untouched ? 'held without a change' : `recovered in ${r.tests} test${r.tests === 1 ? '' : 's'}`}` : m.fault === x.id ? 'in force now' : x.what}</span></li>
        ); })}
      </ul>
      <div className="m-row">
        {next && <button type="button" className="m-btn hero" disabled={!!m.busy} onClick={() => void startDrill(next.id)} data-testid="m-drill">{m.drill ? 'Next drill' : 'Fault drill'}: {next.name.toLowerCase()} <Cap>{gp ? gp.south : 'Enter'}</Cap></button>}
        {m.fault && <button type="button" className="m-btn" disabled={!!m.busy} onClick={() => { void endDrill(); useMission.setState({ outcome: false }); }} data-testid="m-restore">Clear the fault</button>}
        <button type="button" className="m-btn" onClick={() => useMission.setState({ outcome: false, bench: true })} data-testid="m-outcome-bench">Workbench</button>
        <button type="button" className="m-btn" onClick={() => { useMission.setState({ outcome: false }); useNav.getState().openMenu(true); }} data-testid="m-outcome-places">Revisit a place</button>
        <button type="button" className="m-btn" onClick={() => useMission.setState({ outcome: false })} data-testid="m-keep">Keep flying <Cap>{gp ? gp.east : 'Esc'}</Cap></button>
      </div>
    </div>
  );
}

/** The engineering workbench: the precise tools of the studio, each one a scene of its own. Says what each computes. */
export const BENCHES: Array<{ id: 'signal' | 'experiment' | 'decoder' | 'chip' | 'interface'; name: string; what: string; kind: string }> = [
  { id: 'signal', name: 'Signal chain', what: 'One electrode channel, stage by stage: spike, noise, amplifier, filter, converter, digital samples — every parameter, every waveform.', kind: 'full waveform model · one channel' },
  { id: 'experiment', name: 'BCI experiment', what: 'The complete simulated experiment this mission’s decoder task summarises: waveforms, front end, converter, detector, features, five decoders.', kind: 'full chain · 8 contacts · simulated' },
  { id: 'decoder', name: 'Decoder on the chip', what: 'How eight band energies become a prediction in the chip’s own logic, stepped clock by clock on a recorded trace.', kind: 'RTL trace · recorded samples' },
  { id: 'chip', name: 'Chip', what: 'What the Hamiltonian digital design implements, traced to its source lines. A design, not fabricated hardware.', kind: 'RTL evidence' },
  { id: 'interface', name: 'Neuron membrane', what: 'The Hodgkin–Huxley model behind the pulse at the neuron: gates, currents and the full action potential.', kind: 'membrane model' },
];
function Workbench() {
  const open = useMission((s) => s.bench), i = useMission((s) => s.benchIndex), gp = useWorld((s) => s.ctl.pad) ? padNames() : null;
  if (!open) return null;
  return (
    <div className="m-bench" role="dialog" aria-label="Engineering workbench" data-testid="m-bench" data-takes-focus>
      <p className="m-eyebrow">ENGINEERING WORKBENCH</p>
      <h2>Precise tools</h2>
      <p className="m-fine">Flying is for intuition; these are for exact work. Each opens a studio scene with its own model — the mission’s live decoder task is a faster summary of the BCI experiment, and says where it differs. Your mission and its results stay as they are; “World” in the studio’s bar brings you back.</p>
      <ul className="m-benches">
        {BENCHES.map((b, k) => (
          <li key={b.id}><button type="button" className={`m-benchrow${k === i ? ' on' : ''}`} onMouseEnter={() => useMission.setState({ benchIndex: k })} onClick={() => hooks.studio(b.id)} data-testid={`m-bench-${b.id}`}><b>{b.name}</b><em>{b.kind}</em><span>{b.what}</span></button></li>
        ))}
      </ul>
      <div className="m-row"><span className="m-fine"><Cap>{gp ? 'D-pad ← →' : '[ ]'}</Cap> choose · <Cap>{gp ? gp.south : 'Enter'}</Cap> open</span><button type="button" className="m-btn" onClick={() => useMission.setState({ bench: false })} data-testid="m-bench-close">Close <Cap>{gp ? gp.east : 'Esc'}</Cap></button></div>
    </div>
  );
}

/** The log: what has been done, what was measured, and the set-up that is saved in this browser. */
function Log() {
  const m = useMission(), lab = useLab(), nav = useNav((s) => s.discovered), info = useTask((s) => s.info), gp = useWorld((s) => s.ctl.pad) ? padNames() : null;
  if (!m.log) return null;
  const s = lab.lab.setup, c = lab.lab.contacts, places = DESTS.filter((d) => d.place === 'cortex');
  return (
    <div className="m-log" role="dialog" aria-label="Mission log" data-testid="m-log" data-takes-focus>
      <p className="m-eyebrow">MISSION LOG · saved in this browser</p>
      <h2>{MISSION.title}</h2>
      <ol className="m-chapters">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => { const steps = STEPS.filter((x) => x.act === n && !x.drill), done = steps.every((x) => m.done[x.id]); return <li key={n} className={done ? 'done' : ''}><b>{n}</b><span>{ACTS[n]}</span><i>{done ? (steps.some((x) => m.skipped.includes(x.id)) ? 'passed over' : 'done') : steps.some((x) => m.done[x.id]) ? 'in progress' : ''}</i></li>; })}
      </ol>
      <table className="m-table">
        <tbody>
          <tr><th>Reach test</th><td>{m.baseline ? <>as found <b>{m.baseline.hits} / {m.baseline.targets}</b></> : 'baseline being measured'}{m.best ? <> · best <b>{fmtTest(m.best)}</b></> : null}{m.last ? <> · last <b>{fmtTest(m.last)}</b></> : null} · {m.tests} test{m.tests === 1 ? '' : 's'} run</td></tr>
          <tr><th>Recording rig</th><td>array <b>{info?.rig.nearUm ?? m.rig.nearUm} µm</b> from its nearest units (as found {BASELINE.rig.nearUm}) · threshold <b>{info?.rig.threshK ?? m.rig.threshK} × noise</b> · decoder <b>{DECODER_NAME[info?.decoderId ?? m.decoderId]}</b>{info && !info.current ? ' · not calibrated for this set-up' : ''}</td></tr>
          <tr><th>Circuit experiment</th><td>A {s.aMs != null ? `at ${s.aMs.toFixed(1)} ms` : 'off'} · B {s.bMs != null ? `at ${s.bMs.toFixed(1)} ms` : 'off'} · T {lab.lab.result.firedMs != null ? `fires at ${lab.lab.result.firedMs.toFixed(1)} ms` : 'silent'} · contacts {c.P1 ? 'P1' : ''}{c.P1 && c.P2 ? ' and ' : ''}{c.P2 ? 'P2' : ''}{!c.P1 && !c.P2 ? 'not placed' : ' placed'}</td></tr>
          <tr><th>Small experiments</th><td>neuron pulse {m.apFired ? <>fired (set to {m.pulseAmp} µA/cm²)</> : 'not fired yet'} · invisible spike {m.adcTried ? <>tried (gain × {m.adcGain.toLocaleString('en-GB')})</> : 'not tried'}</td></tr>
          <tr><th>Fault drills</th><td>{DRILLS.map((x) => `${x.name}: ${m.drills[x.id] ? `${m.drills[x.id]!.result.hits} / ${m.drills[x.id]!.result.targets}` : '—'}`).join(' · ')}</td></tr>
          <tr><th>Places found</th><td>{places.filter((d) => nav[d.id]).length} of {places.length} in the tissue: {places.map((d) => `${nav[d.id] ? '✓' : '·'} ${d.short}`).join('  ')}</td></tr>
        </tbody>
      </table>
      <div className="m-row">
        <button type="button" className="m-btn primary" onClick={() => { useMission.setState({ log: false }); useNav.getState().openMenu(true); }} data-testid="m-log-places">Destinations</button>
        <button type="button" className="m-btn" onClick={() => useMission.setState({ log: false, bench: true })}>Workbench</button>
        <button type="button" className="m-btn" onClick={() => useMission.setState({ log: false })} data-testid="m-log-close">Close <Cap>{gp ? gp.east : 'Esc'}</Cap></button>
      </div>
    </div>
  );
}

/** Music and effects: two volumes and a mute. Atmosphere and interface feedback only — never the sound of data. */
export function AudioBar() {
  const [p, setP] = useState<AudioPrefs>(() => audio.prefs()), [open, setOpen] = useState(false);
  useEffect(() => audio.subscribe(setP), []);
  const quiet = p.muted || (p.music === 0 && p.sfx === 0);
  return (
    <div className="m-audio" data-testid="m-audio" data-muted={p.muted ? '1' : '0'}>
      <button type="button" className="j-btn ghost" onClick={() => { audio.unlock(); setOpen(!open); }} aria-expanded={open} data-testid="btn-sound" title="Music and interface sounds. Atmosphere only — not the sound of neural activity.">{quiet ? 'Sound off' : 'Sound'} ▾</button>
      {open && (
        <div className="m-audio-pop" role="group" aria-label="Sound" data-takes-focus>
          <label>Music <input type="range" min="0" max="1" step="0.05" value={p.music} onChange={(e) => audio.setPrefs({ music: +e.target.value })} data-testid="vol-music" /><i>{Math.round(p.music * 100)}</i></label>
          <label>Effects <input type="range" min="0" max="1" step="0.05" value={p.sfx} onChange={(e) => { audio.setPrefs({ sfx: +e.target.value }); audio.sfx('select'); }} data-testid="vol-sfx" /><i>{Math.round(p.sfx * 100)}</i></label>
          <label className="row"><input type="checkbox" checked={p.muted} onChange={(e) => audio.setPrefs({ muted: e.target.checked })} data-testid="mute" /> Mute everything</label>
          <p>Procedural ambient music, made in the browser. It is atmosphere: no sound here represents neural data.{audio.unlocked() ? '' : ' It starts with your first click or key press.'}</p>
        </div>
      )}
    </div>
  );
}

/** On the whole brain: what is pointed at (name, what the literature says of it, whether it can be entered), the entrance, the way back. */
function BrainPrompt({ act }: { act: MissionActs }) {
  const pad = useWorld((s) => s.ctl.pad), gp = pad ? padNames() : null, visited = useJourney((s) => s.visited), resume = useJourney((s) => s.resume);
  const hover = useJourney((s) => s.hoverRegion), d = DEST['brain-motor'];
  const card = hover ? REGION_CARDS.find((c) => c.key === cardKey(hover.name)) ?? null : null, enter = !!hover && ENTERABLE.has(hover.id);
  return (
    <>
      {pad && <div className="m-brain-aim" aria-hidden="true"><i /></div>}
      <div className="m-brain" data-testid="m-brain">
        {hover && !enter
          ? (
            <div className="m-region" data-testid="m-region" data-region={hover.id}>
              <p className="m-kicker">{hover.name} <em>atlas label · anatomy</em></p>
              {card ? <p>{card.summary} <span className="m-src">From the literature ({card.summarySources.length} source{card.summarySources.length === 1 ? '' : 's'}, listed in the atlas) — not a functional map of this brain.</span></p> : <p className="m-fine">The atlas names this structure. This studio has no source-backed statement about it yet, so none is made.</p>}
              <p className="m-fine"><b>Anatomy only in this build:</b> it can be inspected, not entered. The one entrance is marked 1.</p>
            </div>
          )
          : (
            <div className="m-region" data-testid="m-region" data-region={ENTERABLE.values().next().value}>
              <p className="m-kicker">Entrance 1 <em>playable · {d.kind}</em></p>
              <p><b>Motor cortex — the left precentral gyrus.</b> {d.purpose} The atlas does not draw the border of primary motor cortex inside it.</p>
              <p className="m-fine"><b>To investigate there:</b> a neuron, a five-cell circuit, a 24-unit population and the recording chain — in a block of illustrative tissue. {gp ? 'Turn the brain with the sticks: the region under the centre mark is named.' : 'Point at any region to name it.'}</p>
            </div>
          )}
        <div className="m-row">
          <button type="button" className="m-btn hero" onClick={visited && resume ? act.resume : act.enter} data-testid="m-enter">{visited && resume ? 'Return to where you were' : 'Go in at the entrance'} <Cap>{gp ? gp.south : 'Enter'}</Cap></button>
          {visited && resume && <button type="button" className="m-btn" onClick={act.enter} data-testid="m-enter-fresh">Enter at the overview</button>}
          <button type="button" className="m-btn" onClick={act.toBay} data-testid="m-to-bay">Back to the bay <Cap>{gp ? gp.east : 'Esc'}</Cap></button>
        </div>
      </div>
    </>
  );
}

export function MissionHud({ act }: { act: MissionActs }) {
  const place = useJourney((s) => s.place), outcome = useMission((s) => s.outcome), started = useMission((s) => s.started);
  const card = useMission((s) => s.bench || s.log || s.explain);
  const replay = useMission(() => replaying());
  const [, tick] = useState(0);
  // the replay is not React state: look twice a second whether one is running (for the "skip" control)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, []);
  return (
    <div className="m-hud" data-testid="m-hud" data-done={missionDone(useMission.getState().done) ? '1' : '0'}>
      <Objective act={act} />
      {started && !card && (place === 'cortex' || place === 'bay') && <Result />}
      {place === 'brain' && started && <BrainPrompt act={act} />}
      {!outcome && !card && <Context act={act} />}
      {(replay || replaying()) && <button type="button" className="m-btn m-skip" onClick={stopReplay} data-testid="m-skip">Skip the replay</button>}
      {place === 'bay' && !card && <StartCard act={act} />}
      <Explain />
      <Workbench />
      <Log />
      <Outcome />
    </div>
  );
}
export { BASELINE as MISSION_BASELINE };
export type { Selection };
