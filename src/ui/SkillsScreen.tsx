import { lazy, Suspense, useState } from 'react';
import { toWorkspace } from '../blocks/blocks';
import { fromPython } from '../blocks/fromPython';
import { missionText, t } from '../i18n';
import { isCourse, missionsInWorld, WORLDS, type AnyMission } from '../missions';
import type { MissionProgress } from '../store/progress';
import { HomeIcon } from './Icons';
import { go } from './route';

const WorkView = lazy(() => import('./WorkView'));

function solution(m: AnyMission): Partial<MissionProgress> {
  const build = m.build?.solutions[0]?.build;
  if (!isCourse(m)) return { build, program: toWorkspace(m.build?.solutions[0]?.program ?? m.referenceSolution) };
  const code = m.build?.solutions[0]?.program ?? m.referenceSolution;
  return m.mode === 'python' ? { build, code } : { build, program: fromPython(code) };
}
function Sample({ mission }: { mission: AnyMission }) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t('skills.show')}</summary>
      {open && <Suspense fallback={<p>{t('teacher.loading')}</p>}><WorkView mission={mission} work={solution(mission)} /></Suspense>}
    </details>
  );
}

export default function SkillsScreen() {
  const [world, setWorld] = useState(1);
  return (
    <main className="paper">
      <header className="bar">
        <button className="btn round" aria-label={t('nav.home')} onClick={() => go('teacher')}><HomeIcon /></button>
        <img src="./brand/mark-192.png" alt="" className="mark" />
        <h1>{t('skills.title')}</h1>
      </header>
      <article className="card">
        <p>{t('skills.text')}</p>
        <label className="field">{t('teacher.world')}
          <select value={world} onChange={(e) => setWorld(Number(e.target.value))}>
            {WORLDS.map((w) => <option key={w} value={w}>{w}. {t(`world.${w}.name`)} ({t(`world.${w}.ages`)})</option>)}
          </select>
        </label>
        <ol className="skills">
          {missionsInWorld(world).map((m) => (
            <li key={m.id}>
              <h2>{missionText(m, 'title')}</h2>
              <p><b>{t(`type.${m.type}`)}.</b> {missionText(m, 'skill')}</p>
              <p>{missionText(m, 'goal')}</p>
              <Sample mission={m} />
            </li>
          ))}
        </ol>
      </article>
    </main>
  );
}
