import { useMemo, useState } from 'react';
import { play } from '../audio/sound';
import type { Thing } from '../engine/types';
import { t } from '../i18n';
import type { Sandbox } from '../missions';
import { spriteFor } from '../render/things';
import type { Layout } from '../render/world';
import { getSaved, progressOf, saveMission } from '../store/progress';
import { BrushIcon, CloseIcon, Sprite } from './Icons';
import MissionScreen from './MissionScreen';

const nameOf = (o: Omit<Thing, 'x' | 'y'>) => `${t(`aria.${o.type}`)}${o.color ? ` (${t(`color.${o.color}`)})` : ''}`;

/** Free Play: the mission screen with no goal, plus tools for changing the floor. */
export default function FreeScreen({ sandbox, onSettings }: { sandbox: Sandbox; onSettings: () => void }) {
  const { mission: base, things } = sandbox;
  const [objects, setObjects] = useState<Thing[]>(() => progressOf(getSaved(), base.id).objects ?? base.objects);
  const [editing, setEditing] = useState(false);
  /** index in `things`, or -1 for the eraser */
  const [tool, setTool] = useState(0);
  const mission = useMemo(() => ({ ...base, objects }), [base, objects]);
  const { width, height } = base.grid;
  const at = (x: number, y: number) => objects.find((o) => o.x === x && o.y === y);
  const isStart = (x: number, y: number) => x === base.start.x && y === base.start.y;

  function place(x: number, y: number) {
    if (isStart(x, y)) return;
    const rest = objects.filter((o) => o.x !== x || o.y !== y);
    const next = tool < 0 ? rest : [...rest, { ...things[tool]!, x, y }];
    play(tool < 0 ? 'drop' : 'tap');
    setObjects(next);
    saveMission(base.id, { objects: next });
  }

  const tools = (l: Layout) => (
    <>
      <button className="btn edit" aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? <CloseIcon /> : <BrushIcon />} {t(editing ? 'free.done' : 'free.edit')}</button>
      {editing && (
        <>
          <div className="cells" role="group" aria-label={t('free.pick')} style={{ left: l.x, top: l.y, width: l.cell * width, height: l.cell * height, gridTemplateColumns: `repeat(${width}, 1fr)` }}>
            {Array.from({ length: width * height }, (_, i) => {
              const [x, y] = [i % width, Math.floor(i / width)];
              const o = at(x, y);
              const thing = isStart(x, y) ? t('free.robot') : o ? nameOf(o) : t('free.empty');
              return <button key={i} disabled={isStart(x, y)} aria-label={t('free.square', { x: x + 1, y: y + 1, thing })} onClick={() => place(x, y)} />;
            })}
          </div>
          <div className="things" role="group" aria-label={t('free.pick')}>
            {things.map((o, i) => (
              <button key={i} aria-pressed={tool === i} aria-label={nameOf(o)} onClick={() => setTool(i)}><Sprite name={spriteFor(o)} /></button>
            ))}
            <button aria-pressed={tool === -1} aria-label={t('free.erase')} onClick={() => setTool(-1)}><CloseIcon /></button>
          </div>
        </>
      )}
    </>
  );
  return <MissionScreen mission={mission} onSettings={onSettings} floorTools={tools} />;
}
