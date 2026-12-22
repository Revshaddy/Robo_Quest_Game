import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { play } from '../audio/sound';
import { hush, speak } from '../audio/speech';
import type { ProCompiled } from '../blocks/pro';
import { countLines, courseRounds, startFrame, thingId, type Course, type CourseResult, type CourseRun, type Frame, type Source } from '../engine/course';
import type { Build } from '../engine/types';
import { missionHint, missionText, t } from '../i18n';
import { explain } from '../python/explain';
import { courseSprite, CourseView, frameAt } from '../render/course';
import type { Layout } from '../render/world';
import { getSaved, progressOf, recordRun, saveMission, useSaved } from '../store/progress';
import { gained } from '../store/rewards';
import { runBlocks, warmUp } from '../worker/client';
import { signature } from './commands';
import { Graph, type GraphHandle } from './Graph';
import { AlertIcon, BulbIcon, CloseIcon, CogIcon, MapIcon, PlayIcon, ResetIcon, SpeakerIcon, Sprite, Star, StepIcon, StopIcon, TrashIcon, UndoIcon } from './Icons';
import { ProEditor, type ProHandle } from './ProEditor';
import { PythonEditor, type PythonHandle } from './PythonEditor';
import { go } from './route';
import { WinDialog } from './WinDialog';

type Status = 'ready' | 'thinking' | 'playing' | 'paused' | 'ended';
type Message = { kind: 'fail' | 'hint'; text: string; original?: string } | null;
interface Session { result: CourseResult; round: number; t: number; source: Source; call: number; frame: Frame | null }

const loadPython = () => import('../worker/python');
const startPython = () => loadPython().then((p) => p.warmUpPython()).catch(() => false);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The program ran to its end, so no single line is to blame. */
const AT_THE_END = ['empty', 'notThere', 'wentPast', 'leftBehind', 'stillHolding'];
/** Long runs start faster, so nobody waits a minute to see the end. */
const pace = (r: CourseResult) => {
  const total = r.rounds.reduce((n, x) => n + (x.frames.at(-1)?.t ?? 0), 0);
  return total > 50 ? 4 : total > 16 ? 2 : 1;
};
const SPEEDS = [1, 2, 4, 8];

function describe(c: Course, f: Frame) {
  const things = c.objects
    .filter((o) => !f.collected.includes(thingId(o)) && !f.held.includes(thingId(o)))
    .map((o) => {
      const at = f.placed[thingId(o)] ?? ('w' in o ? { x: o.x + o.w / 2, y: o.y + o.h / 2 } : o);
      const size = o.type === 'wall' || o.type === 'rough' ? `, ${t('course.size', { w: o.w, h: o.h })}` : '';
      return `${t(`object.${o.type}`)}${'color' in o && o.color ? ` (${t(`color.${o.color}`)})` : ''}: ${t('course.at', { x: Math.round(at.x), y: Math.round(at.y) })}${size}.`;
    });
  if (c.lines.length) things.push(t('course.line', { points: c.lines[0]!.map(([x, y]) => `${x}, ${y}`).join('; ') }));
  return t('course.board', {
    w: c.arena.width, h: c.arena.height, robot: t(`robot.${c.world}`), at: t('course.at', { x: Math.round(f.x), y: Math.round(f.y) }),
    heading: ((Math.round(f.h) % 360) + 360) % 360, things: things.join(' '),
  });
}

interface Props {
  course: Course;
  onSettings: () => void;
  floorTools?: (layout: Layout) => ReactNode;
}

/** Missions of Worlds 5–8: a robot that moves freely, with blocks beside Python or Python alone. */
export default function CourseScreen({ course, onSettings, floorTools }: Props) {
  const saved = useSaved();
  const free = course.type === 'free';
  const blocks = course.mode === 'blocks';
  const first = useRef(progressOf(getSaved(), course.id)).current;
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<CourseView | null>(null);
  const pro = useRef<ProHandle>(null);
  const editor = useRef<PythonHandle>(null);
  const graph = useRef<GraphHandle>(null);
  const token = useRef(0);
  const session = useRef<Session | null>(null);

  const scenes = useMemo(() => courseRounds(course), [course]);
  const [round, setRound] = useState(0);
  const [status, setStatus] = useState<Status>('ready');
  const [message, setMessage] = useState<Message>(null);
  const [hint, setHint] = useState(0);
  const [compiled, setCompiled] = useState<ProCompiled | null>(null);
  const [code, setCode] = useState(() => first.code ?? course.starter ?? `${t('course.firstLine')}\n`);
  const [canRemove, setCanRemove] = useState(false);
  const [build, setBuild] = useState<Build>(() => ({ ...Object.fromEntries((course.build?.slots ?? []).map((s) => [s.id, s.options[0]!])), ...first.build }));
  const [snap, setSnap] = useState<Frame>(() => startFrame(course));
  const [shown, setShown] = useState<CourseRun | null>(null);
  const [printed, setPrinted] = useState<string[]>([]);
  const [speed, setSpeed] = useState(1);
  const rate = useRef(1);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [python, setPython] = useState<'loading' | 'ready' | 'broken'>(blocks ? 'ready' : 'loading');
  const [win, setWin] = useState<{ result: CourseResult; gains: ReturnType<typeof gained> } | null>(null);

  const scene = scenes[round]!;
  const robot = t(`robot.${course.world}`);
  const goal = missionText(course, 'goal');
  const size = blocks ? (compiled?.size ?? 0) : countLines(code);
  const calm = saved.settings.lessMotion;
  const hasGraph = course.commands.some((c) => c === 'distance' || c === 'light' || c === 'heading' || c === 'log');
  const busy = status === 'playing' || status === 'thinking';
  const lines = useRef<Map<string, number>>(new Map());

  const showing = useRef(round);
  showing.current = round;
  const show = useCallback(
    (n: number) => {
      view.current?.setScene(scenes[n]!);
      setRound(n);
      setSnap(startFrame(scenes[n]!));
    },
    [scenes],
  );

  useEffect(() => {
    const v = new CourseView(canvas.current!, course, getSaved().settings.lessMotion);
    view.current = v;
    v.onLayout = setLayout;
    setLayout(v.layout);
    if (blocks) void warmUp();
    else void startPython().then((ok) => setPython(ok ? 'ready' : 'broken'));
    return () => {
      token.current++;
      v.destroy();
      hush();
    };
  }, []);

  const mark = useCallback((source: Source, kind?: 'running' | 'problem') => {
    if (typeof source === 'string') {
      pro.current?.mark(source, kind);
      editor.current?.mark(lines.current.get(source) ?? null, kind);
    } else {
      pro.current?.mark(null);
      editor.current?.mark(source, kind);
    }
  }, []);

  const reset = useCallback(() => {
    token.current++;
    session.current = null;
    mark(null);
    show(showing.current);
    setShown(null);
    setPrinted([]);
    setStatus('ready');
    setMessage(null);
  }, [show, mark]);

  useEffect(() => reset(), [reset]);
  useEffect(() => view.current?.setCalm(calm), [calm]);
  useEffect(() => {
    if (view.current) view.current.look = { ...saved.look, ...build };
  }, [build, saved.look]);

  const lastBlocks = useRef<string | null>(null);
  const onBlocks = useCallback(
    (c: ProCompiled, program: Record<string, unknown>) => {
      setCompiled(c);
      lines.current = c.lines;
      const changed = lastBlocks.current !== null && lastBlocks.current !== c.python + c.loose;
      if (lastBlocks.current !== null) saveMission(course.id, { program });
      lastBlocks.current = c.python + c.loose;
      if (changed) reset();
    },
    [course.id, reset],
  );
  function onCode(text: string) {
    setCode(text);
    saveMission(course.id, { code: text });
    if (status !== 'ready') reset();
  }

  function finish(result: CourseResult) {
    setStatus('ended');
    mark(null);
    setPrinted(result.printed);
    session.current = null;
    if (free && result.passed) {
      play('collect');
      setMessage({ kind: 'hint', text: t('free.finished', { robot }) });
      return;
    }
    if (!free) {
      const before = getSaved();
      recordRun(course.id, result);
      if (result.passed) {
        const gains = gained(before, getSaved());
        view.current?.celebrate();
        play('win');
        const mine = token.current;
        setTimeout(() => mine === token.current && setWin({ result, gains }), 1000);
        return;
      }
    }
    play('fail');
    if (result.source !== null && !AT_THE_END.includes(result.reason!)) mark(result.source, 'problem');
    const thing = scene.objects.find((o) => thingId(o) === result.object) ?? scenes.flatMap((s) => s.objects).find((o) => thingId(o) === result.object);
    setMessage({
      kind: 'fail',
      text: result.error ? explain(result.error, course.commands) : t(`course.fail.${result.reason}`, { robot, thing: thing ? t(`item.${courseSprite(thing)}`) : '' }),
      original: result.error?.original,
    });
  }

  /** Moves the picture, the highlighted line and the graph to one moment. */
  function moveTo(s: Session, run: CourseRun, now: number) {
    s.t = now;
    const f = frameAt(run, now);
    const old = s.frame;
    s.frame = f;
    view.current?.show(run, now);
    graph.current?.show(now);
    if (f.source !== s.source) mark((s.source = f.source));
    if (f.collected.length > (old?.collected.length ?? 0)) play('collect');
    else if (f.held.length > (old?.held.length ?? 0)) play('grab');
    else if (f.held.length < (old?.held.length ?? 0)) play('drop');
    if (!old || f.collected !== old.collected || f.held !== old.held || Math.floor(f.t * 4) !== Math.floor(old.t * 4)) setSnap(f);
  }

  async function advance(auto: boolean) {
    if (busy) return;
    hush();
    setMessage(null);
    let s = status === 'paused' ? session.current : null;
    if (!s) {
      reset();
      show(0);
      setStatus('thinking');
      const mine = ++token.current;
      if (python === 'broken') setPython('loading');
      const request = { course, build, size };
      const result = blocks
        ? await runBlocks({ ...request, code: pro.current!.compile().code })
        : await loadPython().then((p) => p.runPython({ ...request, code })).catch(() => null);
      if (mine !== token.current) return;
      if (!blocks) setPython(result ? 'ready' : 'broken');
      if (!result) return setStatus('ready');
      s = session.current = { result, round: 0, t: 0, source: null, call: 0, frame: null };
      rate.current = pace(result);
      setSpeed(rate.current);
      setShown(result.rounds[0] ?? null);
    }
    setStatus('playing');
    const mine = token.current;
    const all = s.result.rounds;
    for (; s.round < all.length; ) {
      const run = all[s.round]!;
      const end = run.frames.at(-1)!.t;
      // Step: play to the end of the next robot command.
      let until = end;
      if (!auto) {
        const next = run.frames.find((f) => f.t > s.t + 1e-6 && f.call > s.call);
        if (next) {
          s.call = next.call;
          until = run.frames.findLast((f) => f.call === next.call)!.t;
        }
      }
      let last = performance.now();
      while (s.t < until - 1e-6) {
        const now: number = await new Promise(requestAnimationFrame);
        if (mine !== token.current) return;
        moveTo(s, run, Math.min(until, s.t + (Math.min(100, Math.max(0, now - last)) / 1000) * rate.current));
        last = now;
      }
      moveTo(s, run, until);
      setSnap(s.frame!);
      if (until < end - 1e-6) {
        s.call = s.frame!.call;
        return setStatus('paused');
      }
      if (s.round + 1 >= all.length) {
        view.current?.show(run, end, !s.result.passed && !AT_THE_END.includes(s.result.reason!));
        break;
      }
      await wait(600);
      if (mine !== token.current) return;
      Object.assign(s, { round: s.round + 1, t: 0, call: 0, frame: null });
      show(s.round);
      setShown(all[s.round]!);
      await wait(350);
      if (mine !== token.current) return;
    }
    finish(s.result);
  }

  function stop() {
    token.current++;
    session.current = null;
    mark(null);
    setStatus('ended');
  }
  function choosePart(slot: string, part: string) {
    const next = { ...build, [slot]: part };
    setBuild(next);
    saveMission(course.id, { build: next });
    reset();
  }

  const collectable = scene.objects.filter((o) => o.type === 'gear' || o.type === 'sample');
  const max = course.stars.maxBlocks;
  return (
    <main className={`mission course world-${course.world} ${blocks ? 'with-blocks' : 'with-python'}`}>
      <header className="goal-bar">
        <button className="btn round" aria-label={t('nav.map')} onClick={() => go(free ? 'worlds' : `world-${course.world}`)}><MapIcon /></button>
        <div className="goal">
          <h1 className="sr-only">{missionText(course, 'title')}</h1>
          <p>{goal}</p>
          <button className="btn round" aria-label={t('mission.readAloud')} onClick={() => speak(goal, true)}><SpeakerIcon /></button>
        </div>
        <div className="controls" role="group" aria-label={t('mission.controls')}>
          <button className="btn primary run" disabled={busy} onClick={() => advance(true)}><PlayIcon /> {t('mission.run')}</button>
          <button className="btn tool" disabled={busy} onClick={() => advance(false)}><StepIcon /><span>{t('mission.step')}</span></button>
          <button className="btn tool" disabled={!busy && status !== 'paused'} onClick={stop}><StopIcon /><span>{t('mission.stop')}</span></button>
          <button className="btn tool" disabled={status === 'ready'} onClick={reset}><ResetIcon /><span>{t('mission.reset')}</span></button>
          <button
            className="btn tool" aria-label={t('course.speed', { n: speed })}
            onClick={() => {
              rate.current = SPEEDS[(SPEEDS.indexOf(rate.current) + 1) % SPEEDS.length]!;
              setSpeed(rate.current);
            }}
          ><b>{speed}×</b><span>{t('course.speedShort')}</span></button>
        </div>
      </header>

      <section className="world" aria-label={t('mission.world')}>
        <div className="hud">
          {scenes.length > 1 && (
            <span className="chip rounds" role="group" aria-label={t('mission.rounds')}>
              {scenes.map((_, i) => (
                <button key={i} className={i === round ? 'on' : ''} aria-label={t('mission.round', { n: i + 1 })} aria-pressed={i === round} disabled={busy || status === 'paused'} onClick={() => { showing.current = i; reset(); }}>{i + 1}</button>
              ))}
              <span>{t('mission.roundOf', { n: round + 1, max: scenes.length })}</span>
            </span>
          )}
          <span className="chip" role="img" aria-label={t('course.time', { n: snap.t.toFixed(1) })}><b>{snap.t.toFixed(1)} s</b></span>
          {snap.battery !== null && (
            <span className="chip" role="img" aria-label={t('mission.battery', { n: Math.round(snap.battery), max: course.build!.battery })}>
              <span className="battery">{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < Math.ceil((snap.battery! / course.build!.battery) * 10) ? 'full' : ''} />)}</span>
              <b>{Math.round(snap.battery)}</b>
            </span>
          )}
          {collectable.length > 0 && (
            <span className="chip" role="img" aria-label={t('course.collected', { n: snap.collected.length, max: collectable.length })}>
              {collectable.map((o) => <Sprite key={thingId(o)} name={courseSprite(o)} className={snap.collected.includes(thingId(o)) ? 'got' : 'missing'} />)}
            </span>
          )}
          {snap.held.length > 0 && (
            <span className="chip">
              <Sprite name="gripper" />
              {scene.objects.filter((o) => snap.held.includes(thingId(o))).map((o) => <Sprite key={thingId(o)} name={courseSprite(o)} />)}
            </span>
          )}
        </div>
        <div className="floor">
          <canvas ref={canvas} role="img" aria-label={describe(scene, snap)} />
          {layout && !busy && floorTools?.(layout)}
        </div>
        {hasGraph && <Graph ref={graph} run={shown} canLog={course.commands.includes('log')} />}
        <div className="message-area">
          <div role="status">
            {message ? (
              <div className={`bubble ${message.kind}`}>
                {message.kind === 'fail' ? <AlertIcon /> : <BulbIcon />}
                <div className="words">
                  <p>{message.text}</p>
                  {message.original && <details><summary>{t('course.original')}</summary><pre>{message.original}</pre></details>}
                </div>
                <button className="btn round small" aria-label={t('mission.readAloud')} onClick={() => speak(message.text, true)}><SpeakerIcon /></button>
                <button className="btn round small" aria-label={t('mission.close')} onClick={() => { hush(); setMessage(null); }}><CloseIcon /></button>
              </div>
            ) : python !== 'ready' ? (
              <p className="note">{t(python === 'loading' ? 'course.loading' : 'course.broken')}</p>
            ) : status === 'thinking' ? <p className="note">{t('course.thinking')}</p> : null}
          </div>
          {!free && (
            <button className="btn hint" onClick={() => { setMessage({ kind: 'hint', text: missionHint(course, Math.min(hint, 2)) }); setHint(Math.min(hint + 1, 2)); }}>
              <BulbIcon /> {hint > 0 ? t('mission.moreHints') : t('mission.hint')}
            </button>
          )}
        </div>
      </section>

      <section className="code" aria-label={t('mission.workspace')}>
        {course.build && (
          <div className="bays">
            {course.build.slots.map((slot) => (
              <fieldset key={slot.id} className="bay">
                <legend className="sr-only">{t('build.title')}</legend>
                {slot.options.map((part) => (
                  <label key={part} className={build[slot.id] === part ? 'picked' : ''}>
                    <input type="radio" name={slot.id} checked={build[slot.id] === part} onChange={() => choosePart(slot.id, part)} />
                    <Sprite name={part} />
                    <span><b>{t(`part.${part}`)}</b><small>{t(`part.${part}.info`)}</small></span>
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
        )}
        {blocks ? (
          <div className="side-by-side">
            <ProEditor ref={pro} course={course} saved={first.program} onChange={onBlocks} onSelect={setCanRemove} />
            <div className="python-side">
              <h2><Sprite name="python" /> {t('course.asPython')}</h2>
              <PythonEditor ref={editor} text={(compiled?.python ?? '').trimEnd()} label={t('course.pythonView')} />
            </div>
          </div>
        ) : (
          <>
            <details className="commands">
              <summary>{t('course.commands')}</summary>
              <ul>
                {course.commands.map((c) => (
                  <li key={c}><button onClick={() => editor.current?.insert(`robot.${signature(c)}`)}><code>robot.{signature(c)}</code><span>{t(`command.${c}`)}</span></button></li>
                ))}
              </ul>
            </details>
            <PythonEditor ref={editor} text={code} label={t('course.yourPython')} onChange={onCode} commands={course.commands} />
            {printed.length > 0 && <div className="printed" role="group" aria-label={t('course.printed')} tabIndex={0}><b>{t('course.printed')}</b><pre>{printed.join('\n')}</pre></div>}
          </>
        )}
        <div className="code-foot">
          {!free && (
            <span className="chip" role="img" aria-label={t(blocks ? 'mission.blocksUsed' : 'course.linesUsed', { n: size, max })}>
              <Star on={size > 0 && size <= max} />
              <b>{t(blocks ? 'course.blocksShort' : 'course.linesShort', { n: size, max })}</b>
            </span>
          )}
          {(compiled?.loose ?? 0) > 0 && <span className="loose">{t('mission.loose')}</span>}
          <span className="push" />
          {blocks && <button className="btn round" aria-label={t('mission.remove')} disabled={!canRemove} onClick={() => pro.current?.remove()}><TrashIcon /></button>}
          <button className="btn round" aria-label={t('mission.undo')} onClick={() => (blocks ? pro.current?.undo() : editor.current?.undo())}><UndoIcon /></button>
          <button className="btn round" aria-label={t('nav.settings')} onClick={onSettings}><CogIcon /></button>
        </div>
      </section>
      {win && <WinDialog mission={course} {...win} onAgain={() => { setWin(null); reset(); }} />}
    </main>
  );
}
