import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { play } from '../audio/sound';
import { hush, speak } from '../audio/speech';
import { flatten, type Compiled } from '../blocks/blocks';
import { defaultBuild, objectId, rounds, startSnapshot } from '../engine/sim';
import type { Build, Command, Mission, Program, RunResult, Snapshot, Step } from '../engine/types';
import { missionHint, missionText, t } from '../i18n';
import { spriteFor } from '../render/things';
import { WorldView, type Layout } from '../render/world';
import { getSaved, progressOf, recordRun, saveMission, useSaved } from '../store/progress';
import { gained } from '../store/rewards';
import { run, warmUp } from '../worker/client';
import { BlockEditor, type EditorHandle } from './BlockEditor';
import { AlertIcon, BulbIcon, CloseIcon, CogIcon, ExitIcon, MapIcon, PlayIcon, ResetIcon, Robot, SpeakerIcon, Sprite, Star, StepIcon, StopIcon, TrashIcon, UndoIcon } from './Icons';
import { go } from './route';
import { WinDialog } from './WinDialog';

type Status = 'ready' | 'playing' | 'paused' | 'ended';
type Message = { kind: 'fail' | 'hint'; text: string } | null;
type Win = { result: RunResult; gains: ReturnType<typeof gained> };

const byId = (m: Mission, id?: string) => m.objects.find((o) => objectId(o) === id);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Older players get a quicker robot, and long programs speed up as they go. */
function stepTime(m: Mission, step: Step, played: number) {
  const sensing = step.value !== undefined;
  const normal = sensing ? 300 : m.world <= 2 ? 600 : 460;
  return played > 45 ? normal * 0.35 : played > 20 ? normal * 0.65 : normal;
}
const soundFor = (s: Step) =>
  s.value !== undefined ? 'sense' : s.command === 'pick_up' ? 'grab' : s.command === 'drop' ? 'drop' : s.command.startsWith('turn') ? 'turn' : 'drive';

/** Squares driven by a program of forwards and loops, for the numbered squares in guided missions. */
const squares = (p: Program): number =>
  p.reduce((n, s) => n + (s === 'forward' ? 1 : typeof s === 'object' && 'repeat' in s ? s.repeat * squares(s.do) : 0), 0);

function describe(m: Mission, s: Snapshot) {
  const square = (o: { x: number; y: number }) => t('aria.square', { x: o.x + 1, y: o.y + 1 });
  const things = m.objects
    .filter((o) => !s.collected.includes(objectId(o)) && !s.held.includes(objectId(o)))
    .map((o) => `${t(`aria.${o.type}`)}${o.color ? ` (${t(`color.${o.color}`)})` : ''}: ${square(s.placed[objectId(o)] ?? o)}.`);
  return t('aria.board', {
    w: m.grid.width, h: m.grid.height, robot: t(`robot.${m.world}`), at: square(s), dir: t(`aria.dir.${s.dir}`), things: things.join(' '),
  });
}

interface Props {
  mission: Mission;
  onSettings: () => void;
  /** Free Play: tools for changing the floor, drawn over the robot's world */
  floorTools?: (layout: Layout) => ReactNode;
}

export default function MissionScreen({ mission, onSettings, floorTools }: Props) {
  const saved = useSaved();
  const free = mission.type === 'free';
  const first = useRef(progressOf(getSaved(), mission.id)).current;
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<WorldView | null>(null);
  const editor = useRef<EditorHandle>(null);
  const runButton = useRef<HTMLButtonElement>(null);
  const token = useRef(0); // changes whenever the current playback should stop
  const session = useRef<{ result: RunResult; round: number; index: number; played: number } | null>(null);
  const lastCode = useRef<string | null>(null);

  const scenes = useMemo(() => rounds(mission), [mission]);
  const [round, setRound] = useState(0);
  const [status, setStatus] = useState<Status>('ready');
  const [message, setMessage] = useState<Message>(null);
  const [hint, setHint] = useState(0);
  const [compiled, setCompiled] = useState<Compiled>({ code: '', program: [], count: 0, loose: 0 });
  const [cursor, setCursor] = useState({ selected: false, inLoop: false });
  const [build, setBuild] = useState<Build>(() => ({ ...defaultBuild(mission), ...first.build }));
  const [snap, setSnap] = useState(() => startSnapshot(mission));
  const [layout, setLayout] = useState<Layout | null>(null);
  const [win, setWin] = useState<Win | null>(null);

  const scene = scenes[round]!;
  const robot = t(`robot.${mission.world}`);
  const goal = missionText(mission, 'goal');
  const { count, program } = compiled;
  const calm = saved.settings.lessMotion;

  const show = useCallback(
    (n: number) => {
      view.current?.setScene(scenes[n]!);
      setRound(n);
      setSnap(startSnapshot(scenes[n]!));
    },
    [scenes],
  );
  const showing = useRef(round);
  showing.current = round;

  useEffect(() => {
    const v = new WorldView(canvas.current!, mission, getSaved().settings.lessMotion);
    view.current = v;
    v.onLayout = setLayout;
    setLayout(v.layout);
    warmUp();
    speak(goal);
    return () => {
      token.current++;
      v.destroy();
      hush();
    };
    // One view for the life of the screen; changed floors arrive through setScene below.
  }, []);

  const reset = useCallback(() => {
    token.current++;
    session.current = null;
    editor.current?.mark(null);
    show(showing.current);
    setStatus('ready');
    setMessage(null);
  }, [show]);

  useEffect(() => reset(), [reset]);
  useEffect(() => view.current?.setCalm(calm), [calm]);
  useEffect(() => {
    if (view.current) view.current.look = { ...saved.look, ...build };
  }, [build, saved.look]);
  useEffect(() => view.current?.setFootprints(mission.guided ? squares(program) : null), [mission, program]);

  const onChange = useCallback(
    (c: Compiled, workspace: Record<string, unknown>) => {
      const signature = JSON.stringify([c.program, c.loose]);
      setCompiled(c);
      if (lastCode.current !== null) saveMission(mission.id, { program: workspace });
      if (lastCode.current !== null && lastCode.current !== signature) reset();
      lastCode.current = signature;
    },
    [mission.id, reset],
  );

  function say(m: Message) {
    setMessage(m);
    if (m) speak(m.text);
  }

  function finish(result: RunResult, at: Mission) {
    setStatus('ended');
    session.current = null;
    editor.current?.mark(null);
    if (free && result.passed) {
      play('collect');
      say({ kind: 'hint', text: t('free.finished', { robot }) });
      return;
    }
    if (!free) {
      const before = getSaved();
      recordRun(mission.id, result);
      if (result.passed) {
        const gains = gained(before, getSaved());
        view.current?.celebrate();
        play('win');
        const mine = token.current;
        setTimeout(() => mine === token.current && setWin({ result, gains }), 1100);
        return;
      }
    }
    if (result.source) editor.current?.mark(result.source, 'problem');
    play('fail');
    const thing = byId(at, result.object)?.look ?? 'charger';
    const text = t(`fail.${result.reason}`, { robot, thing: ['leftBehind', 'wrongBin', 'stillHolding', 'wrongItem'].includes(result.reason!) ? t(`thing.${thing}`) : '' });
    say({ kind: 'fail', text });
  }

  async function advance(auto: boolean) {
    if (status === 'playing') return;
    hush();
    setMessage(null);
    let s = status === 'paused' ? session.current : null;
    if (!s) {
      reset();
      show(0);
      const c = editor.current!.compile();
      setStatus('playing');
      const mine = ++token.current;
      const result = await run({ mission, code: c.code, build, blockCount: c.count });
      if (mine !== token.current) return;
      s = session.current = { result, round: 0, index: 0, played: 0 };
    }
    setStatus('playing');
    const mine = token.current;
    const all = s.result.rounds;
    for (;;) {
      const timeline = all[s.round] ?? [];
      if (s.index >= timeline.length) {
        if (s.round + 1 >= all.length) return finish(s.result, scenes[s.round]!);
        await wait(550);
        if (mine !== token.current) return;
        s.round++;
        s.index = 0;
        show(s.round);
        await wait(450);
        if (mine !== token.current) return;
        continue;
      }
      const step = timeline[s.index]!;
      editor.current?.mark(step.source);
      play(soundFor(step));
      await view.current!.play(step, stepTime(mission, step, s.played));
      if (mine !== token.current) return;
      if (step.event === 'collect') play('collect');
      else if (step.event !== 'ok') play('bump');
      setSnap(step.after);
      s.index++;
      s.played++;
      const more = s.index < timeline.length || s.round + 1 < all.length;
      if (!auto && more) return setStatus('paused');
    }
  }

  function stop() {
    token.current++;
    session.current = null;
    view.current?.halt();
    editor.current?.mark(null);
    setStatus('ended');
  }

  function showHint() {
    say({ kind: 'hint', text: missionHint(mission, Math.min(hint, 2)) });
    setHint(Math.min(hint + 1, 2));
  }

  function preview(n: number) {
    showing.current = n;
    reset();
  }

  function choosePart(slot: string, part: string) {
    const next = { ...build, [slot]: part };
    setBuild(next);
    saveMission(mission.id, { build: next });
    reset();
    speak(`${t(`part.${part}`)}. ${t(`part.${part}.info`)}`);
  }

  const toys = scene.objects.filter((o) => o.type === 'toy');
  const usesGripper = mission.commands.includes('pick_up');
  const playing = status === 'playing';

  // The pointing hand walks through the guided mission's solution, block by block.
  const wanted = useMemo(() => flatten(mission.referenceSolution), [mission]);
  const showHand = mission.guided && !first.stars.goal && !win && (status === 'ready' || status === 'ended');
  function handSpot(): DOMRect | null {
    const next: Command | undefined = wanted[count];
    if (next) return editor.current?.spot(next) ?? null;
    const [loop, wish] = [program[0], mission.referenceSolution[0]];
    const wrongNumber = typeof loop === 'object' && 'repeat' in loop && typeof wish === 'object' && 'repeat' in wish && loop.repeat !== wish.repeat;
    return (wrongNumber ? editor.current?.spot('number') : runButton.current?.getBoundingClientRect()) ?? null;
  }

  return (
    <main className={`mission world-${mission.world}`}>
      <header className="goal-bar">
        <button className="btn round" aria-label={t('nav.map')} onClick={() => go(free ? 'worlds' : `world-${mission.world}`)}><MapIcon /></button>
        <div className="goal">
          <h1 className="sr-only">{missionText(mission, 'title')}</h1>
          <span className="goal-pictures" aria-hidden="true">{mission.goalPictures.map((p, i) => <Sprite key={i} name={p} world={mission.world} />)}</span>
          <p>{goal}</p>
          <button className="btn round" aria-label={t('mission.readAloud')} onClick={() => speak(goal, true)}><SpeakerIcon /></button>
        </div>
        <div className="controls" role="group" aria-label={t('mission.controls')}>
          <button ref={runButton} className="btn primary run" disabled={playing} onClick={() => advance(true)}><PlayIcon /> {t('mission.run')}</button>
          <button className="btn tool" disabled={playing} onClick={() => advance(false)}><StepIcon /><span>{t('mission.step')}</span></button>
          <button className="btn tool" disabled={!playing && status !== 'paused'} onClick={stop}><StopIcon /><span>{t('mission.stop')}</span></button>
          <button className="btn tool" disabled={status === 'ready'} onClick={reset}><ResetIcon /><span>{t('mission.reset')}</span></button>
        </div>
      </header>

      <section className="world" aria-label={t('mission.world')}>
        <div className="hud">
          {scenes.length > 1 && (
            <span className="chip rounds" role="group" aria-label={t('mission.rounds')}>
              {scenes.map((_, i) => (
                <button key={i} className={i === round ? 'on' : ''} aria-label={t('mission.round', { n: i + 1 })} aria-pressed={i === round} disabled={playing || status === 'paused'} onClick={() => preview(i)}>{i + 1}</button>
              ))}
              <span>{t('mission.roundOf', { n: round + 1, max: scenes.length })}</span>
            </span>
          )}
          {snap.battery !== null && (
            <span className="chip" role="img" aria-label={t('mission.battery', { n: snap.battery, max: mission.build!.battery })}>
              <span className="battery">{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < Math.ceil((snap.battery! / mission.build!.battery) * 10) ? 'full' : ''} />)}</span>
              <b>{snap.battery}</b>
            </span>
          )}
          {toys.length > 0 && (
            <span className="chip" role="img" aria-label={t('mission.toys', { n: toys.filter((o) => snap.collected.includes(objectId(o))).length, max: toys.length })}>
              {toys.map((o) => <Sprite key={objectId(o)} name={o.look!} className={snap.collected.includes(objectId(o)) ? 'got' : 'missing'} />)}
            </span>
          )}
          {usesGripper && (
            <span className="chip" role="img" aria-label={t('mission.carrying', { things: snap.held.map((id) => t(`thing.${byId(scene, id)?.look}`)).join(', ') || t('mission.nothing') })}>
              <Sprite name="gripper" />
              {snap.held.map((id) => <Sprite key={id} name={spriteFor(byId(scene, id)!)} />)}
            </span>
          )}
        </div>
        <div className="floor">
          <canvas ref={canvas} role="img" aria-label={describe(scene, snap)} />
          {layout && !playing && floorTools?.(layout)}
        </div>
        <div className="message-area">
          <div role="status">
            {message && (
              <div className={`bubble ${message.kind}`}>
                {message.kind === 'fail' ? <AlertIcon /> : <BulbIcon />}
                <p>{message.text}</p>
                <button className="btn round small" aria-label={t('mission.readAloud')} onClick={() => speak(message.text, true)}><SpeakerIcon /></button>
                <button className="btn round small" aria-label={t('mission.close')} onClick={() => { hush(); setMessage(null); }}><CloseIcon /></button>
              </div>
            )}
          </div>
          {!free && <button className="btn hint" onClick={showHint}><BulbIcon /> {hint > 0 ? t('mission.moreHints') : t('mission.hint')}</button>}
        </div>
      </section>

      <section className="code" aria-label={t('mission.workspace')}>
        {mission.build && (
          <div className="bays">
            {mission.build.slots.map((slot) => (
              <fieldset key={slot.id} className="bay">
                <legend className="sr-only">{t('build.title')}</legend>
                {slot.options.map((part) => (
                  <label key={part} className={build[slot.id] === part ? 'picked' : ''}>
                    <input type="radio" name={slot.id} checked={build[slot.id] === part} onChange={() => choosePart(slot.id, part)} />
                    {slot.id === 'wheels' ? <Robot world={mission.world} look={{ ...saved.look, ...build, [slot.id]: part }} /> : <Sprite name={part} />}
                    <span><b>{t(`part.${part}`)}</b><small>{t(`part.${part}.info`)}</small></span>
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
        )}
        <BlockEditor
          ref={editor} mission={mission} saved={first.program} onChange={onChange} onCursor={setCursor}
          onNoGap={() => say({ kind: 'hint', text: t('mission.needGap') })}
        />
        <div className="code-foot">
          {!free && (
            <span className="chip" role="img" aria-label={t('mission.blocksUsed', { n: count, max: mission.stars.maxBlocks })}>
              <Star on={count > 0 && count <= mission.stars.maxBlocks} />
              <span className="block-shape" />
              <b>{t('mission.blocksShort', { n: count, max: mission.stars.maxBlocks })}</b>
            </span>
          )}
          {cursor.inLoop && <button className="btn leave" onClick={() => editor.current?.leaveLoop()}><ExitIcon /> {t('mission.leaveLoop')}</button>}
          {compiled.loose > 0 && <span className="loose">{t('mission.loose')}</span>}
          <button className="btn round push" aria-label={t('mission.remove')} disabled={!cursor.selected} onClick={() => editor.current?.remove()}><TrashIcon /></button>
          <button className="btn round" aria-label={t('mission.undo')} onClick={() => editor.current?.undo()}><UndoIcon /></button>
          <button className="btn round" aria-label={t('nav.settings')} onClick={onSettings}><CogIcon /></button>
        </div>
      </section>

      {showHand && <Hand spot={handSpot} />}
      {win && (
        <WinDialog
          mission={mission}
          {...win}
          onAgain={() => {
            setWin(null);
            reset();
          }}
        />
      )}
    </main>
  );
}

/** A pointing hand for players who cannot read yet. */
function Hand({ spot }: { spot: () => DOMRect | null }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const latest = useRef(spot);
  latest.current = spot;
  useEffect(() => {
    const place = () => {
      const r = latest.current();
      setAt((old) => {
        if (!r) return null;
        const next = { x: Math.round(r.left + r.width * 0.6), y: Math.round(r.top + r.height * 0.6) };
        return old && old.x === next.x && old.y === next.y ? old : next;
      });
    };
    place();
    const timer = setInterval(place, 200);
    return () => clearInterval(timer);
  }, []);
  if (!at) return null;
  return (
    <svg className="hand" style={{ left: at.x, top: at.y }} viewBox="0 0 64 72" aria-hidden="true">
      <path d="M20 6c4-3 9 0 10 5l4 19 3-1c3-1 6 0 7 3 3-2 7-1 8 2 4-1 7 1 8 5l2 11c1 10-5 18-16 20-9 1-15-2-20-8L11 46c-3-4 1-10 6-8l6 4-7-29c0-3 1-6 4-7z" />
    </svg>
  );
}
