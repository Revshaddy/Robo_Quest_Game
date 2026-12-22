import { t } from '../i18n';
import { go } from './route';
import { useSaved } from '../store/progress';
import { CogIcon, PlayIcon, Robot } from './Icons';

export function StartScreen({ onSettings }: { onSettings: () => void }) {
  const { look } = useSaved();
  return (
    <main className="start">
      <button className="btn round corner" aria-label={t('nav.settings')} onClick={onSettings}><CogIcon /></button>
      <img className="logo" src="./brand/logo-dark.webp" width={796} height={770} alt={t('start.logoAlt')} />
      <div className="start-side">
        <h1>{t('app.name')}</h1>
        <p className="tagline">{t('start.tagline')}</p>
        <Robot world={1} look={{ ...look, happy: true, glow: 0.8 }} className="start-robot" />
        <button className="btn primary huge" onClick={() => go('worlds')}><PlayIcon /> {t('start.play')}</button>
        <p className="program">{t('app.program')}</p>
      </div>
    </main>
  );
}
