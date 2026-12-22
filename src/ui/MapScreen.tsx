import { useEffect, type CSSProperties } from 'react';
import { hush, speak } from '../audio/speech';
import { missionText, t } from '../i18n';
import { hasSandbox, missionsInWorld } from '../missions';
import { spriteUrl } from '../render/things';
import { THEMES } from '../render/themes';
import { isOpen, progressOf, starCount, useSaved } from '../store/progress';
import { worldDone } from '../store/rewards';
import { CogIcon, LockIcon, MapIcon, Robot, SpeakerIcon, Sprite, Star } from './Icons';
import { go } from './route';

const SPOTS = [[13, 68], [30, 30], [47, 68], [63, 30], [79, 68], [91, 27]] as const;

export function MapScreen({ world, onSettings }: { world: number; onSettings: () => void }) {
  const saved = useSaved();
  const theme = THEMES[world]!;
  const missions = missionsInWorld(world);
  const story = t(`world.${world}.story`);
  const current = missions.find((m) => isOpen(saved, m.id) && !progressOf(saved, m.id).stars.goal);
  const free = hasSandbox(world) && (worldDone(saved, world) || saved.settings.unlockAll);
  useEffect(() => {
    if (world <= 4) speak(story); // older players start it themselves
    return hush;
  }, [story, world]);

  return (
    <main className="map" style={{ background: theme.map }}>
      <header className="bar">
        <button className="btn round" aria-label={t('worlds.title')} onClick={() => go('worlds')}><MapIcon /></button>
        <img src="./brand/mark-192.png" alt="" className="mark" />
        <h1>{t(`world.${world}.name`)}</h1>
        {free && <button className="btn push" onClick={() => go(`free-${world}`)}><Sprite name="gear" className="tiny" /> {t('worlds.free')}</button>}
        <button className={`btn round ${free ? '' : 'push'}`} aria-label={t('nav.settings')} onClick={onSettings}><CogIcon /></button>
      </header>
      <div className="story">
        <Robot world={world} look={saved.look} />
        <p>{story}</p>
        <button className="btn round" aria-label={t('mission.readAloud')} onClick={() => speak(story, true)}><SpeakerIcon /></button>
      </div>
      <div className="path-area">
        <svg className="path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {['edge', 'wire'].map((c) => (
            <polyline key={c} className={c} points={SPOTS.map((p) => p.join(',')).join(' ')} vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <div className="toys" aria-hidden="true">
          {theme.toys.map(([name, x, y, turn], i) => (
            <span key={i} style={{ '--turn': `${turn}deg` } as CSSProperties}><img src={spriteUrl(name)} alt="" className="sprite" style={{ left: `${x}%`, top: `${y}%` }} /></span>
          ))}
        </div>
        <ol>
          {missions.map((m, i) => {
            const open = isOpen(saved, m.id);
            const stars = progressOf(saved, m.id).stars;
            const label = `${t('map.mission', { n: i + 1, title: missionText(m, 'title') })}. ${open ? t('map.stars', { n: starCount(stars) }) : t('map.locked')}`;
            // the first picture that is not the robot itself says most about the mission
            const picture = m.goalPictures.find((p) => p !== 'robot' && p !== 'arrow')!;
            return (
              <li key={m.id} style={{ left: `${SPOTS[i]![0]}%`, top: `${SPOTS[i]![1]}%` }}>
                <button className={`node ${open ? '' : 'locked'} ${m === current ? 'current' : ''}`} aria-label={label} aria-disabled={!open} onClick={() => open && go(`mission-${m.id}`)}>
                  <span className="node-face">{open ? <Sprite name={picture} world={world} /> : <LockIcon />}</span>
                  <span className="node-number">{i + 1}</span>
                </button>
                <span className="node-stars" aria-hidden="true">
                  <Star on={stars.goal} /><Star on={stars.blocks} /><Star on={stars.bonus} />
                </span>
                <span className="node-type" aria-hidden="true">{t(`type.${m.type}`)}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </main>
  );
}
