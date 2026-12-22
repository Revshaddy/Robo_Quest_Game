import { useState } from 'react';
import { leave, useSession } from '../class/student';
import { t } from '../i18n';
import { useSaved } from '../store/progress';
import { CogIcon, PlayIcon, Robot } from './Icons';
import { Modal } from './Modal';
import { go } from './route';

export function StartScreen({ onSettings }: { onSettings: () => void }) {
  const { look } = useSaved();
  const session = useSession();
  const [asking, setAsking] = useState<'' | 'sure' | 'unsent'>('');
  const [busy, setBusy] = useState(false);
  async function signOut() {
    setBusy(true);
    const left = await leave(asking === 'unsent');
    setBusy(false);
    setAsking(left ? '' : 'unsent');
  }
  return (
    <main className="start">
      <button className="btn round corner" aria-label={t('nav.settings')} onClick={onSettings}><CogIcon /></button>
      <img className="logo" src="./brand/logo-dark.webp" width={796} height={770} alt={t('start.logoAlt')} />
      <div className="start-side">
        <h1>{t('app.name')}</h1>
        <p className="tagline">{session ? t('start.hello', { name: session.nickname }) : t('start.tagline')}</p>
        <Robot world={1} look={{ ...look, happy: true, glow: 0.8 }} className="start-robot" />
        <button className="btn primary huge" onClick={() => go('worlds')}><PlayIcon /> {t(session ? 'start.play' : 'start.try')}</button>
        {session ? <button className="btn" onClick={() => setAsking('sure')}>{t('start.change')}</button> : <button className="btn big" onClick={() => go('join')}>{t('start.join')}</button>}
        <p className="program">{t('app.program')}</p>
        <nav className="row">
          <a href="#teacher">{t('start.teachers')}</a>
          <a href="#privacy">{t('start.privacy')}</a>
        </nav>
      </div>
      {asking && session && (
        <Modal label={t('leave.title')} onClose={() => setAsking('')}>
          <h2>{t('leave.title')}</h2>
          <p role="alert">{asking === 'unsent' ? t('leave.unsent') : t('leave.text', { name: session.nickname })}</p>
          <div className="row">
            <button className="btn" autoFocus onClick={() => setAsking('')}>{t('leave.stay')}</button>
            <button className="btn primary" disabled={busy} onClick={signOut}>{t(asking === 'unsent' ? 'leave.anyway' : 'leave.yes')}</button>
          </div>
        </Modal>
      )}
    </main>
  );
}
