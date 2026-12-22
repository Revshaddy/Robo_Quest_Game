import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ClassError } from '../class/api';
import { linkProblem } from '../class/link';
import { BANDS, worldsFor, type Band } from '../class/names';
import * as api from '../class/teacher';
import type { ClassInfo, ClassView, Student } from '../class/teacher';
import { language, missionText, t } from '../i18n';
import { ALL, missionById, missionsInWorld, WORLDS } from '../missions';
import { starCount, type MissionProgress } from '../store/progress';
import { AlertIcon, CloseIcon, CogIcon, HomeIcon, Star } from './Icons';
import { Modal } from './Modal';
import { go } from './route';

const WorkView = lazy(() => import('./WorkView'));

/** How often the dashboard asks for news. Students' devices send theirs about 3 seconds after a change. */
const EVERY = 7000;
const HELP_AFTER = 5;
const problemText = (e: unknown) => t(e instanceof ClassError && e.kind === 'offline' ? 'teacher.offline' : 'teacher.refused');

const relative = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
function ago(iso: string) {
  const s = Math.min(0, (Date.parse(iso) - Date.now()) / 1000);
  if (s > -3600) return relative.format(Math.round(s / 60), 'minute');
  return s > -86400 ? relative.format(Math.round(s / 3600), 'hour') : relative.format(Math.round(s / 86400), 'day');
}
const needsHelp = (s: Student) => Object.entries(s.missions).filter(([id, m]) => missionById(id) && m.failStreak >= HELP_AFTER).map(([id]) => id);
const place = (id: string) => id.replace(/^w(\d)-m(\d)$/, '$1.$2');

function Page({ title, back, actions, children }: { title: string; back?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <main className="paper teacher">
      <header className="bar">
        {back ?? <button className="btn round" aria-label={t('nav.home')} onClick={() => go('start')}><HomeIcon /></button>}
        <img src="./brand/mark-192.png" alt="" className="mark" />
        <h1>{title}</h1>
        <div className="row push">{actions}</div>
      </header>
      {children}
    </main>
  );
}
const Problem = ({ children }: { children: ReactNode }) => (children ? <p className="problem" role="alert"><AlertIcon /> {children}</p> : null);

/** Asks once more before something that cannot be undone. */
function Sure({ ask, question, yes, onYes }: { ask: string; question: string; yes: string; onYes: () => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!open) return <button className="btn" onClick={() => setOpen(true)}>{ask}</button>;
  return (
    <div className="confirm" role="alert">
      <p>{question}</p>
      <div className="row">
        <button className="btn" autoFocus onClick={() => setOpen(false)}>{t('settings.cancel')}</button>
        <button className="btn primary" disabled={busy} onClick={() => { setBusy(true); void onYes().finally(() => setBusy(false)); }}>{yes}</button>
      </div>
    </div>
  );
}

function SignIn() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'' | 'busy' | 'sent'>('');
  const [problem, setProblem] = useState(linkProblem ? t('teacher.linkOld') : '');
  async function submit(e: FormEvent) {
    e.preventDefault();
    setState('busy');
    setProblem('');
    try {
      await api.emailLink(email.trim());
      setState('sent');
    } catch (x) {
      setState('');
      const code = x instanceof ClassError ? x.code : '';
      setProblem(code === 'over_email_send_rate_limit' || (x instanceof ClassError && x.status === 429) ? t('teacher.rate') : code === 'email_address_not_authorized' ? t('teacher.notSent') : problemText(x));
    }
  }
  return (
    <Page title={t('teacher.title')}>
      <section className="card signin">
        <img className="logo" src="./brand/logo.webp" width={796} height={770} alt={t('start.logoAlt')} />
        <h2>{t('teacher.signin')}</h2>
        <Problem>{problem}</Problem>
        {state === 'sent' ? <p role="status">{t('teacher.sent')}</p> : (
          <form onSubmit={submit}>
            <p>{t('teacher.signinText')}</p>
            <label className="field">{t('teacher.email')}<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <button className="btn primary" disabled={state === 'busy'}>{t('teacher.send')}</button>
          </form>
        )}
        <p className="row"><a href="#skills">{t('teacher.skills')}</a> <a href="#privacy">{t('start.privacy')}</a></p>
      </section>
    </Page>
  );
}

function Classes({ classes, reload }: { classes: ClassInfo[]; reload: () => void }) {
  const [name, setName] = useState('');
  const [band, setBand] = useState<Band>('8-10');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      go(`class-${await api.createClass(name.trim(), band)}`);
      reload();
    } catch (x) {
      setProblem(problemText(x));
    }
    setBusy(false);
  }
  return (
    <div className="columns">
      <section className="card">
        <h2>{t('teacher.classes')}</h2>
        {!classes.length && <p>{t('teacher.none')}</p>}
        <ul className="class-list">
          {classes.map((c) => (
            <li key={c.id}>
              <button className="btn" aria-label={t('teacher.open', { name: c.name })} onClick={() => go(`class-${c.id}`)}>
                <b>{c.name}</b> <span className="code">{c.code}</span>
                <small>{t('teacher.band')} {c.band.replace('-', '–')} · {t('teacher.count', { n: c.students })} · {c.closed ? t('teacher.closedTag') : t('teacher.lastActive', { when: ago(c.lastActivity) })}</small>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="card">
        <h2>{t('teacher.create')}</h2>
        <Problem>{problem}</Problem>
        <form onSubmit={submit}>
          <label className="field">{t('teacher.className')}<input required maxLength={40} aria-describedby="name-help" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <p id="name-help" className="note">{t('teacher.classNameHelp')}</p>
          <label className="field">{t('teacher.band')}
            <select aria-describedby="band-help" value={band} onChange={(e) => setBand(e.target.value as Band)}>{BANDS.map((b) => <option key={b} value={b}>{b.replace('-', '–')}</option>)}</select>
          </label>
          <p id="band-help" className="note">{t('teacher.bandHelp')}</p>
          <p className="note">{t('teacher.retention')}</p>
          <p className="note">{t('teacher.list')}</p>
          <button className="btn primary" disabled={busy || !name.trim()}>{t('teacher.createYes')}</button>
        </form>
      </section>
    </div>
  );
}

function Manage({ student, band, onClose, reload }: { student: Student; band: Band; onClose: () => void; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(student.unlocked);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');
  const always = worldsFor(band);
  const act = async (work: () => Promise<boolean>, done?: string) => {
    setNote('');
    setProblem('');
    try {
      if (!(await work())) throw new ClassError('refused');
      await reload();
      if (done) setNote(done);
      else onClose();
    } catch (e) {
      setProblem(problemText(e));
    }
  };
  const toggle = (w: number, on: boolean) => {
    const next = on ? [...open, w].sort() : open.filter((x) => x !== w);
    setOpen(next);
    void act(() => api.unlock(student.id, next), t('teacher.savedNow'));
  };
  return (
    <Modal label={t('teacher.manage', { name: student.nickname })} onClose={onClose}>
      <div className="modal-head"><h2>{student.nickname}</h2><button className="btn round" aria-label={t('mission.close')} onClick={onClose}><CloseIcon /></button></div>
      <Problem>{problem}</Problem>
      <p role="status">{note}</p>
      <h3>{t('teacher.unlock')}</h3>
      <p className="note">{t('teacher.unlockHelp')}</p>
      <div className="checks">
        {WORLDS.map((w) => (
          <label key={w}><input type="checkbox" checked={always.includes(w) || open.includes(w)} disabled={always.includes(w)} onChange={(e) => toggle(w, e.target.checked)} /> {w}. {t(`world.${w}.name`)}</label>
        ))}
      </div>
      <h3>{t('teacher.reset')}</h3>
      <p className="note">{t('teacher.resetHelp')}</p>
      <button className="btn" onClick={() => act(() => api.resetSecret(student.id), t('teacher.resetDone'))}>{t('teacher.reset')}</button>
      <h3>{t('teacher.remove')}</h3>
      <Sure ask={t('teacher.remove')} question={t('teacher.removeSure', { name: student.nickname })} yes={t('teacher.removeYes')} onYes={() => act(() => api.removeStudent(student.id))} />
    </Modal>
  );
}

function Work({ student, mission, onClose }: { student: Student; mission: string; onClose: () => void }) {
  const [work, setWork] = useState<Partial<MissionProgress> | null | undefined>();
  const [problem, setProblem] = useState('');
  useEffect(() => void api.studentWork(student.id, mission).then(setWork, (e) => setProblem(problemText(e))), []);
  const m = missionById(mission)!;
  return (
    <Modal className="wide" label={t('teacher.work', { name: student.nickname, m: place(mission) })} onClose={onClose}>
      <div className="modal-head"><h2>{t('teacher.work', { name: student.nickname, m: place(mission) })}</h2><button className="btn round" aria-label={t('mission.close')} onClick={onClose}><CloseIcon /></button></div>
      <p><b>{missionText(m, 'title')}</b><br />{missionText(m, 'goal')}</p>
      <p className="note">{t('teacher.codeView')}</p>
      <Problem>{problem}</Problem>
      {work === undefined ? !problem && <p role="status">{t('teacher.loading')}</p> : <Suspense fallback={<p>{t('teacher.loading')}</p>}><WorkView mission={m} work={work} /></Suspense>}
    </Modal>
  );
}

function csv(c: ClassView) {
  const head = ['nickname', 'world', 'mission', 'title', 'goal', 'blocks', 'bonus', 'attempts', 'fails', 'last'].map((k) => t(`csv.${k}`));
  const rows = c.students.flatMap((s) => ALL.filter((m) => s.missions[m.id]).map((m) => {
    const p = s.missions[m.id]!;
    return [s.nickname, m.world, m.id.slice(-1), missionText(m, 'title'), Number(p.stars.goal), Number(p.stars.blocks), Number(p.stars.bonus), p.attempts, p.failStreak, s.lastActivity];
  }));
  const text = [head, ...rows].map((r) => r.map((x) => `"${String(x).replaceAll('"', '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv' }));
  a.download = `robot-quest-${c.code}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function OneClass({ view, stale, reload }: { view: ClassView; stale: boolean; reload: () => Promise<void> }) {
  const [world, setWorld] = useState(worldsFor(view.band).at(-1)!);
  const [showCode, setShowCode] = useState(false);
  const [managing, setManaging] = useState('');
  const [looking, setLooking] = useState<{ student: Student; mission: string } | null>(null);
  const [problem, setProblem] = useState('');
  const missions = missionsInWorld(world);
  const helped = view.students.filter((s) => needsHelp(s).length);
  const act = (work: () => Promise<unknown>) => work().then(reload).catch((e) => setProblem(problemText(e)));
  const managed = view.students.find((s) => s.id === managing);
  return (
    <>
      <section className="card class-head">
        <p>{t('teacher.code')}: <span className="code">{view.code}</span> {view.closed && <b>{t('teacher.closedTag')}</b>}</p>
        <button className="btn primary" onClick={() => setShowCode(true)}>{t('teacher.showCode')}</button>
        <button className="btn" onClick={() => csv(view)}>{t('teacher.csv')}</button>
        <label className="field push">{t('teacher.world')}
          <select value={world} onChange={(e) => setWorld(Number(e.target.value))}>{WORLDS.map((w) => <option key={w} value={w}>{w}. {t(`world.${w}.name`)}</option>)}</select>
        </label>
      </section>
      <Problem>{problem}</Problem>
      {helped.length > 0 && <p className="problem"><AlertIcon /> {t('teacher.helpList', { names: helped.map((s) => `${s.nickname} (${needsHelp(s).map(place).join(', ')})`).join('; ') })}</p>}
      <section className="card">
        {view.students.length === 0 ? <p>{t('teacher.empty')}</p> : (
          <div className="scroll" tabIndex={0} role="region" aria-label={t('teacher.classes')}>
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('teacher.student')}</th>
                  {missions.map((m, i) => <th key={m.id} scope="col" title={missionText(m, 'title')}>{world}.{i + 1} <small>{t(`type.${m.type}`)}</small></th>)}
                  <th scope="col">{t('teacher.total')}</th>
                  <th scope="col">{t('teacher.active')}</th>
                </tr>
              </thead>
              <tbody>
                {view.students.map((s) => (
                  <tr key={s.id}>
                    <th scope="row"><span>{s.nickname}</span> <button className="btn round small" aria-label={t('teacher.manage', { name: s.nickname })} onClick={() => setManaging(s.id)}><CogIcon /></button></th>
                    {missions.map((m, i) => {
                      const p = s.missions[m.id];
                      if (!p) return <td key={m.id}><span className="none" aria-label={t('teacher.notStarted')}>–</span></td>;
                      const help = p.failStreak >= HELP_AFTER;
                      return (
                        <td key={m.id}>
                          <button className={`cell ${help ? 'help' : ''}`} aria-label={`${t('teacher.cell', { name: s.nickname, m: `${world}.${i + 1}`, stars: starCount(p.stars), n: p.attempts })}${help ? `. ${t('teacher.help')}: ${t('teacher.helpText', { n: p.failStreak })}` : ''}`} onClick={() => setLooking({ student: s, mission: m.id })}>
                            <span className="stars"><Star on={p.stars.goal} /><Star on={p.stars.blocks} /><Star on={p.stars.bonus} /></span>
                            <small>{help ? <><AlertIcon /> {t('teacher.help')}</> : t('teacher.tries', { n: p.attempts })}</small>
                          </button>
                        </td>
                      );
                    })}
                    <td>{ALL.reduce((n, m) => n + (s.missions[m.id] ? starCount(s.missions[m.id]!.stars) : 0), 0)}</td>
                    <td>{ago(s.lastActivity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="note" role="status">{t(stale ? 'teacher.stale' : 'teacher.updated')}</p>
        <p className="note">{t('teacher.list')} {t('teacher.retention')}</p>
      </section>
      <section className="card">
        <h2>{t('teacher.close')}</h2>
        <p className="note">{t('teacher.closeHelp')}</p>
        <button className="btn" onClick={() => act(() => api.setClosed(view.id, !view.closed))}>{t(view.closed ? 'teacher.reopen' : 'teacher.close')}</button>
        <h2>{t('teacher.delete')}</h2>
        <Sure ask={t('teacher.delete')} question={t('teacher.deleteSure', { name: view.name, n: view.students.length })} yes={t('teacher.deleteYes')}
          onYes={() => api.deleteClass(view.id).then((ok) => { if (!ok) throw new ClassError('refused'); go('teacher'); }).catch((e) => setProblem(problemText(e)))} />
      </section>
      {showCode && (
        <Modal className="full-code" label={t('teacher.code')} onClose={() => setShowCode(false)}>
          <button className="btn round corner" aria-label={t('mission.close')} onClick={() => setShowCode(false)}><CloseIcon /></button>
          <img src="./brand/logo.webp" width={796} height={770} alt={t('start.logoAlt')} />
          <p>{t('teacher.codeHow')}</p>
          <p className="code">{view.code}</p>
        </Modal>
      )}
      {managed && <Manage key={managed.id} student={managed} band={view.band} onClose={() => setManaging('')} reload={reload} />}
      {looking && <Work {...looking} onClose={() => setLooking(null)} />}
    </>
  );
}

export default function TeacherScreen({ classId }: { classId?: string }) {
  const [signedIn, setSignedIn] = useState(api.hasTeacher);
  const [home, setHome] = useState<Awaited<ReturnType<typeof api.home>>>();
  const [view, setView] = useState<ClassView | null>();
  const [problem, setProblem] = useState('');
  const current = useRef(classId);
  current.current = classId;

  const reload = useCallback(async () => {
    if (!api.hasTeacher()) return setSignedIn(false);
    try {
      if (classId) {
        const next = await api.viewClass(classId);
        if (current.current === classId) setView(next);
      } else setHome(await api.home());
      setProblem('');
    } catch (e) {
      if (!api.hasTeacher()) setSignedIn(false);
      setProblem(problemText(e));
    }
  }, [classId]);
  useEffect(() => {
    if (!signedIn) return;
    setView(undefined);
    setHome(undefined); // never show a list from before a change
    void reload();
    const timer = setInterval(() => document.visibilityState === 'visible' && void reload(), classId ? EVERY : 30_000);
    const seen = () => document.visibilityState === 'visible' && void reload();
    document.addEventListener('visibilitychange', seen);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', seen);
    };
  }, [signedIn, reload, classId]);

  if (!signedIn) return <SignIn />;
  const actions = (
    <>
      <button className="btn" onClick={() => go('skills')}>{t('teacher.skills')}</button>
      <button className="btn" onClick={() => void api.signOut().then(() => { setHome(undefined); setSignedIn(false); })}>{t('teacher.signout')}</button>
    </>
  );
  const waiting = problem ? <Problem>{problem}</Problem> : <p className="card" role="status">{t('teacher.loading')}</p>;
  if (!classId) {
    return (
      <Page title={t('teacher.title')} actions={actions}>
        {!home ? waiting : home.approved ? <>{problem && <Problem>{problem}</Problem>}<Classes classes={home.classes!} reload={() => void reload()} /></> : <Problem>{t('teacher.notApproved')}</Problem>}
      </Page>
    );
  }
  return (
    <Page title={view?.name ?? t('teacher.title')} actions={actions} back={<button className="btn" onClick={() => go('teacher')}>{t('teacher.back')}</button>}>
      {view ? <OneClass key={view.id} view={view} stale={!!problem} reload={reload} /> : view === null ? <Problem>{t('teacher.refused')}</Problem> : waiting}
    </Page>
  );
}
