import { useEffect } from 'react';
import { speak } from '../audio/speech';
import type { Stars } from '../engine/types';
import { bonusText, missionText, t } from '../i18n';
import { isCourse, nextMission, type AnyMission } from '../missions';
import { getSaved } from '../store/progress';
import type { gained } from '../store/rewards';
import { BrushIcon, MapIcon, NextIcon, ResetIcon, Robot, SpeakerIcon, Sprite, Star } from './Icons';
import { Modal } from './Modal';
import { go } from './route';

interface Props {
  mission: AnyMission;
  result: { stars: Stars };
  gains: ReturnType<typeof gained>;
  onAgain: () => void;
}

export function WinDialog({ mission, result, gains, onAgain }: Props) {
  const next = nextMission(mission);
  const names = { world: t(`world.${mission.world}.name`), robot: t(`robot.${mission.world}`) };
  const learned = next ? missionText(mission, 'learned') : `${missionText(mission, 'learned')} ${t('win.world', names)}`;
  const news = [
    ...gains.badges.map((b) => ({ key: b.id, sprite: b.sprite, text: t('win.badge', { badge: t(`badge.${b.id}`) }) })),
    ...gains.looks.map((id) => ({ key: id, sprite: '', text: t('win.reward', { thing: t(`look.${id}`) }) })),
  ];
  const spoken = [t('win.title'), learned, ...news.map((n) => `${n.text}.`)].join(' ');
  const young = mission.world <= 4;
  useEffect(() => {
    if (young) speak(spoken); // older players can press the button
  }, [spoken, young]);

  const rows = [
    { on: result.stars.goal, text: t('win.goal') },
    { on: result.stars.blocks, text: t(isCourse(mission) && mission.mode === 'python' ? 'win.lines' : 'win.blocks', { n: mission.stars.maxBlocks }) },
    { on: result.stars.bonus, text: bonusText(mission) },
  ];
  return (
    <Modal label={t('win.title')} onClose={onAgain} className="win">
      <Robot world={mission.world} look={{ ...getSaved().look, happy: true, glow: 0.8 }} className="win-robot" />
      <h2>{t('win.title')}</h2>
      <div className="learned">
        <p>{learned}</p>
        <button className="btn round" aria-label={t('mission.readAloud')} onClick={() => speak(spoken, true)}><SpeakerIcon /></button>
      </div>
      <ul className="star-list">
        {rows.map((r, i) => (
          <li key={i} className={r.on ? 'on' : ''}>
            <Star on={r.on} />
            <span>{r.text}</span>
            <span className="sr-only">{r.on ? t('win.got') : t('win.notYet')}</span>
          </li>
        ))}
      </ul>
      {news.length > 0 && (
        <ul className="news">
          {news.map((n) => (
            <li key={n.key}>{n.sprite ? <span className="medal"><Sprite name={n.sprite} /></span> : <Star on />} {n.text}</li>
          ))}
        </ul>
      )}
      <div className="row">
        <button className="btn" onClick={onAgain}><ResetIcon /> {t('win.again')}</button>
        {next ? (
          <button className="btn primary" autoFocus onClick={() => go(`mission-${next.id}`)}>{t('win.next')} <NextIcon /></button>
        ) : (
          <>
            <button className="btn" onClick={() => go(`free-${mission.world}`)}><BrushIcon /> {t('worlds.free')}</button>
            <button className="btn primary" autoFocus onClick={() => go('worlds')}><MapIcon /> {t('worlds.title')}</button>
          </>
        )}
      </div>
    </Modal>
  );
}
