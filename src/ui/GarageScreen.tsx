import { useState } from 'react';
import { play } from '../audio/sound';
import { t } from '../i18n';
import { WORLDS } from '../missions';
import { setLook, useSaved, type Look } from '../store/progress';
import { BADGES, COLORS, EXTRAS, totalStars, type Reward } from '../store/rewards';
import { LockIcon, MapIcon, Robot, Sprite, Star } from './Icons';
import { go } from './route';

export function GarageScreen() {
  const saved = useSaved();
  const [world, setWorld] = useState(1);
  const stars = saved.settings.unlockAll ? Infinity : totalStars(saved);

  const choices = (kind: keyof Look, list: Reward[], title: string) => (
    <fieldset className="choices">
      <legend>{title}</legend>
      {list.map((r) => {
        const open = stars >= r.stars;
        const name = t(`look.${r.id}`);
        return (
          <label key={r.id} className={`${saved.look[kind] === r.id ? 'picked' : ''} ${open ? '' : 'locked'}`}>
            <input
              type="radio" name={kind} className="sr-only" disabled={!open} checked={saved.look[kind] === r.id}
              aria-label={open ? name : t('garage.locked', { thing: name, n: r.stars })}
              onChange={() => {
                setLook({ [kind]: r.id });
                play('collect');
              }}
            />
            <Robot world={world} look={{ ...saved.look, [kind]: r.id }} />
            <span>{open ? name : <><LockIcon /> {r.stars} <Star on /></>}</span>
          </label>
        );
      })}
    </fieldset>
  );

  return (
    <main className="garage">
      <header className="bar">
        <button className="btn round" aria-label={t('worlds.title')} onClick={() => go('worlds')}><MapIcon /></button>
        <h1>{t('garage.title')}</h1>
        <span className="chip push"><Star on /> {t('garage.stars', { n: totalStars(saved) })}</span>
      </header>
      <div className="garage-body">
        <section className="stand" aria-label={t('garage.title')}>
          <Robot world={world} look={{ ...saved.look, happy: true, glow: 0.8 }} className="big" />
          <div className="row" role="group">
            {WORLDS.map((w) => (
              <button key={w} className={`btn round ${w === world ? 'picked' : ''}`} aria-pressed={w === world} aria-label={t(`robot.${w}`)} onClick={() => setWorld(w)}>
                <Robot world={w} look={saved.look} className="tiny" />
              </button>
            ))}
          </div>
          <b>{t(`robot.${world}`)}</b>
        </section>
        <section>
          {choices('color', COLORS, t('garage.colors'))}
          {choices('extra', EXTRAS, t('garage.extras'))}
        </section>
        <section className="badges">
          <h2>{t('garage.badges')}</h2>
          <ul>
            {BADGES.map((b) => {
              const got = b.earned(saved);
              const badge = t(`badge.${b.id}`);
              return (
                <li key={b.id} className={got ? 'got' : ''}>
                  <span className="medal"><Sprite name={b.sprite} /></span>
                  <span><b>{badge}</b><small>{got ? t('garage.earned') : b.how}</small></span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </main>
  );
}
