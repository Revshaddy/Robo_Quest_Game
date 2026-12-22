import { useEffect, useRef, useState } from 'react';
import { hush, speak } from '../audio/speech';
import { ClassError, rpc } from '../class/api';
import { ANIMALS, PICTURES, someNicknames, WORDS, type Band } from '../class/names';
import { getSession, signedIn } from '../class/student';
import { t } from '../i18n';
import { AlertIcon, HomeIcon, PlayIcon, SpeakerIcon, Sprite } from './Icons';
import { go } from './route';

type Step = 'code' | 'who' | 'name' | 'which' | 'secret' | 'secretAgain' | 'secretOld' | 'secretNew' | 'done';
const BACK: Partial<Record<Step, Step>> = { who: 'code', name: 'who', which: 'who', secret: 'name', secretAgain: 'secret', secretOld: 'which', secretNew: 'which' };
const NUMBERS = Array.from({ length: 90 }, (_, i) => String(i + 10));

export default function JoinScreen() {
  const [before] = useState(getSession); // someone who must sign in again does not have to type everything
  const [step, setStep] = useState<Step>('code');
  const [code, setCode] = useState(before?.code ?? '');
  const [band, setBand] = useState<Band>('5-7');
  const [names, setNames] = useState(() => someNicknames(6));
  const [parts, setParts] = useState(before?.nickname.split(' ') ?? ['', '', '']);
  const [secret, setSecret] = useState<number[]>([]);
  const [first, setFirst] = useState<number[]>([]);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  // A signed-in student goes through "Change player" first, which sends their progress before signing out.
  useEffect(() => {
    if (before && before.state !== 'ended') go('start');
  }, [before]);
  const heading = useRef<HTMLHeadingElement>(null);
  const nickname = parts.join(' ');

  const say = t(step === 'secretNew' && first.length ? 'join.secretAgain' : `join.${step}`);
  useEffect(() => {
    heading.current?.focus();
    speak(problem || say);
    return hush;
  }, [say, problem]);
  const move = (next: Step, why = '') => {
    setSecret([]);
    if (next !== 'secretAgain' && next !== 'done') setFirst([]);
    setProblem(why);
    setStep(next);
  };

  async function ask(name: 'join' | 'return', args: Record<string, unknown>) {
    setBusy(true);
    setProblem('');
    try {
      return (await rpc(name, { p_code: code, ...args })) as { status: string; band?: Band; token?: string; seconds?: number };
    } catch (e) {
      return { status: e instanceof ClassError ? e.kind : 'refused' };
    } finally {
      setBusy(false);
    }
  }
  const text = (a: { status: string; seconds?: number }) => t(`join.${a.status}`, { n: Math.ceil((a.seconds ?? 0) / 60) });

  async function checkCode() {
    const a = await ask('join', { p_nickname: null, p_secret: null });
    if (a.status !== 'ok') return setProblem(text(a));
    setBand(a.band!);
    move(before ? 'which' : 'who');
  }
  async function enter(a: Awaited<ReturnType<typeof ask>>, retry: Step) {
    if (a.status === 'ok') {
      await signedIn({ token: a.token!, code: code.trim().toUpperCase(), nickname, band });
      return retry === 'which' ? go('worlds') : move('done');
    }
    if (a.status === 'new_secret') return move('secretNew');
    if (a.status === 'taken') setNames(someNicknames(6));
    move(a.status === 'taken' ? 'name' : ['no_class', 'closed', 'slow_down'].includes(a.status) ? 'code' : retry, text(a));
  }
  async function tapPicture(i: number) {
    const next = [...secret, i];
    setSecret(next);
    setProblem('');
    if (next.length < 4) return speak(t(`picture.${i}`));
    if (step === 'secret') {
      setFirst(next);
      return move('secretAgain');
    }
    if (step === 'secretNew' && !first.length) {
      setFirst(next);
      return setSecret([]);
    }
    if (step === 'secretOld') return enter(await ask('return', { p_nickname: nickname, p_secret: next }), 'which');
    const start: Step = step === 'secretNew' ? 'secretNew' : 'secret';
    if (String(next) !== String(first)) return move(start, t('join.differ'));
    if (start === 'secretNew') return enter(await ask('return', { p_nickname: nickname, p_secret: next, p_new: true }), 'which');
    return enter(await ask('join', { p_nickname: nickname, p_secret: next }), 'secret');
  }

  const back = BACK[step];
  return (
    <main className="join">
      <header className="bar">
        <button className="btn round" aria-label={t('nav.home')} onClick={() => go('start')}><HomeIcon /></button>
        <img src="./brand/mark-192.png" alt="" className="mark" />
        <h1>{t('join.title')}</h1>
      </header>
      <section className="card">
        <div className="ask-line">
          <h2 ref={heading} tabIndex={-1}>{say}</h2>
          <button className="btn round" aria-label={t('mission.readAloud')} onClick={() => speak(say, true)}><SpeakerIcon /></button>
        </div>
        {problem && <p className="problem" role="alert"><AlertIcon /> {problem}</p>}
        <p className="sr-only" role="status">{busy ? t('join.busy') : ''}</p>

        {step === 'code' && (
          <form onSubmit={(e) => { e.preventDefault(); void checkCode(); }}>
            <input className="code-box" aria-label={t('join.code')} aria-describedby="code-help" value={code} maxLength={6} autoComplete="off" autoCapitalize="characters" spellCheck={false}
              onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); setProblem(''); }} />
            <p id="code-help">{t('join.codeHelp')}</p>
            <button className="btn primary big" disabled={busy || code.length !== 6}>{t('join.next')}</button>
          </form>
        )}
        {step === 'who' && (
          <div className="row">
            <button className="btn primary big" onClick={() => move('name')}>{t('join.new')}</button>
            <button className="btn big" onClick={() => move('which')}>{t('join.old')}</button>
          </div>
        )}
        {step === 'name' && (
          <>
            <div className="names">
              {names.map((n) => <button key={n} className="btn big" onClick={() => { setParts(n.split(' ')); move('secret'); }}>{n}</button>)}
            </div>
            <button className="btn" onClick={() => setNames(someNicknames(6))}>{t('join.more')}</button>
          </>
        )}
        {step === 'which' && (
          <form onSubmit={(e) => { e.preventDefault(); move('secretOld'); }}>
            <div className="row">
              {[WORDS, ANIMALS, NUMBERS].map((list, i) => (
                <label key={i}>{t(['join.word', 'join.animal', 'join.number'][i]!)}
                  <select value={parts[i]} onChange={(e) => setParts(parts.map((p, j) => (i === j ? e.target.value : p)))}>
                    <option value="" disabled>{t('join.pick')}</option>
                    {list.map((x) => <option key={x}>{x}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <button className="btn primary big" disabled={!parts.every(Boolean)}>{t('join.next')}</button>
          </form>
        )}
        {step.startsWith('secret') && (
          <>
            <p className="player">{nickname}</p>
            <div className="slots" role="img" aria-label={t('join.picked', { n: secret.length })}>
              {[0, 1, 2, 3].map((i) => <span key={i} className={secret[i] === undefined ? '' : 'full'}>{secret[i] !== undefined && <Sprite name={PICTURES[secret[i]!]!} />}</span>)}
            </div>
            <div className="pictures">
              {PICTURES.map((p, i) => <button key={p} className="btn" aria-label={t(`picture.${i}`)} disabled={busy || secret.length > 3} onClick={() => tapPicture(i)}><Sprite name={p} /></button>)}
            </div>
            <button className="btn" disabled={busy || !secret.length} onClick={() => setSecret([])}>{t('join.clear')}</button>
          </>
        )}
        {step === 'done' && (
          <>
            <p className="player">{nickname}</p>
            <div className="slots" aria-hidden="true">{first.map((s, i) => <span key={i} className="full"><Sprite name={PICTURES[s]!} /></span>)}</div>
            <p>{t('join.remember')}</p>
            <button className="btn primary huge" onClick={() => go('worlds')}><PlayIcon /> {t('join.play')}</button>
          </>
        )}
        {back && <button className="btn" disabled={busy} onClick={() => move(back)}>{t('join.back')}</button>}
      </section>
    </main>
  );
}
