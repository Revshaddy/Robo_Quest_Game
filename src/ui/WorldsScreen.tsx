import type { CSSProperties } from 'react';
import { hush, speak } from '../audio/speech';
import { t } from '../i18n';
import { hasSandbox, missionsInWorld, WORLDS } from '../missions';
import { THEMES } from '../render/themes';
import { isOpen, useSaved } from '../store/progress';
import { totalStars, worldDone, worldStars } from '../store/rewards';
import { SavedState } from './SavedState';
import { CogIcon, HomeIcon, LockIcon, Robot, Star } from './Icons';
import { go } from './route';

export function WorldsScreen({ onSettings }: { onSettings: () => void }) {
  const saved = useSaved();
  return (
    <main className="worlds">
      <header className="bar">
        <button className="btn round" aria-label={t('nav.home')} onClick={() => go('start')}><HomeIcon /></button>
        <img src="./brand/mark-192.png" alt="" className="mark" />
        <h1>{t('worlds.title')}</h1>
        <button className="btn push" onClick={() => go('garage')}>
          <Robot world={1} look={saved.look} className="tiny" /> {t('garage.title')} <Star on /> {totalStars(saved)}
        </button>
        <button className="btn round" aria-label={t('nav.settings')} onClick={onSettings}><CogIcon /></button>
      </header>
      <SavedState />
      <ul className="world-cards">
        {WORLDS.map((w) => {
          const first = missionsInWorld(w)[0]!;
          const open = isOpen(saved, first.id);
          const name = t(`world.${w}.name`);
          const ages = t(`world.${w}.ages`);
          const max = missionsInWorld(w).length * 3;
          const free = hasSandbox(w) && (worldDone(saved, w) || saved.settings.unlockAll);
          const [a, b] = THEMES[w]!.pair;
          return (
            <li key={w} style={{ '--a': a, '--b': b } as CSSProperties} className={open ? '' : 'locked'}>
              <button
                className="world-open"
                aria-disabled={!open}
                aria-label={open ? t('worlds.open', { name, ages, n: worldStars(saved, w), max }) : t('worlds.locked', { name, ages })}
                onClick={() => (open ? go(`world-${w}`) : speak(t('worlds.locked', { name, ages })))}
                onFocus={hush}
              >
                <span className="scene"><Robot world={w} look={saved.look} />{!open && <span className="lock"><LockIcon /></span>}</span>
                <b>{name}</b>
                <span className="ages">{ages}</span>
                <span className="count"><Star on={worldStars(saved, w) > 0} /> {worldStars(saved, w)} / {max}</span>
              </button>
              <button className="btn" aria-disabled={!free} aria-label={free ? `${t('worlds.free')}: ${name}` : t('worlds.freeLocked')} onClick={() => free && go(`free-${w}`)}>
                {!free && <LockIcon />} {t('worlds.free')}
              </button>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
