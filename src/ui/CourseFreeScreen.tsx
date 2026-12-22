import { useMemo, useState } from 'react';
import { play } from '../audio/sound';
import type { Course, CourseThing } from '../engine/course';
import { t } from '../i18n';
import { courseSprite } from '../render/course';
import type { Layout } from '../render/world';
import { getSaved, progressOf, saveMission } from '../store/progress';
import CourseScreen from './CourseScreen';
import { BrushIcon, CloseIcon, Sprite } from './Icons';

const CELL = 20;
/** What can be placed: big things fill a square, small things sit in its middle. */
const square = { x: 0, y: 0, w: CELL, h: CELL };
const spot = { x: 0, y: 0 };
const THINGS: CourseThing[] = [
  { type: 'wall', ...square }, { type: 'pad', color: 'green', ...square }, { type: 'pad', color: 'blue', ...square }, { type: 'dropzone', ...square },
  { type: 'charger', ...spot }, { type: 'gear', ...spot }, { type: 'item', ...spot, look: 'box' },
];
const nameOf = (o: CourseThing) => `${t(`object.${o.type}`)}${'color' in o && o.color ? ` (${t(`color.${o.color}`)})` : ''}`;
const covers = (o: CourseThing, x: number, y: number) => ('w' in o ? x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h : Math.abs(o.x - x) < CELL / 2 && Math.abs(o.y - y) < CELL / 2);

/** Free Play in Worlds 5–8: no goal, and a floor the player can change. */
export default function CourseFreeScreen({ sandbox, onSettings }: { sandbox: Course; onSettings: () => void }) {
  const [objects, setObjects] = useState<CourseThing[]>(() => progressOf(getSaved(), sandbox.id).course ?? sandbox.objects);
  const [editing, setEditing] = useState(false);
  const [tool, setTool] = useState(0);
  const course = useMemo(() => ({ ...sandbox, objects }), [sandbox, objects]);
  const [across, down] = [sandbox.arena.width / CELL, sandbox.arena.height / CELL];
  const { start } = sandbox;
  const isStart = (x: number, y: number) => Math.abs(start.x - x) < CELL / 2 && Math.abs(start.y - y) < CELL / 2;

  function place(x: number, y: number) {
    const rest = objects.filter((o) => !covers(o, x, y));
    const thing = THINGS[tool];
    const next = thing ? [...rest, 'w' in thing ? { ...thing, x: x - CELL / 2, y: y - CELL / 2 } : { ...thing, x, y }] : rest;
    play(thing ? 'tap' : 'drop');
    setObjects(next);
    saveMission(sandbox.id, { course: next });
  }
  const tools = (l: Layout) => (
    <>
      <button className="btn edit" aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? <CloseIcon /> : <BrushIcon />} {t(editing ? 'free.done' : 'free.edit')}</button>
      {editing && (
        <>
          <div className="cells" role="group" aria-label={t('free.pick')} style={{ left: l.x, top: l.y, width: l.cell * across, height: l.cell * down, gridTemplateColumns: `repeat(${across}, 1fr)` }}>
            {Array.from({ length: across * down }, (_, i) => {
              const [col, row] = [i % across, Math.floor(i / across)];
              const [x, y] = [(col + 0.5) * CELL, (row + 0.5) * CELL];
              const o = objects.find((o) => covers(o, x, y));
              const thing = isStart(x, y) ? t('free.robot') : o ? nameOf(o) : t('free.empty');
              return <button key={i} disabled={isStart(x, y)} aria-label={t('free.square', { x: col + 1, y: row + 1, thing })} onClick={() => place(x, y)} />;
            })}
          </div>
          <div className="things" role="group" aria-label={t('free.pick')}>
            {THINGS.map((o, i) => <button key={i} aria-pressed={tool === i} aria-label={nameOf(o)} onClick={() => setTool(i)}><Sprite name={o.type === 'dropzone' ? 'crate' : courseSprite(o)} /></button>)}
            <button aria-pressed={tool === -1} aria-label={t('free.erase')} onClick={() => setTool(-1)}><CloseIcon /></button>
          </div>
        </>
      )}
    </>
  );
  return <CourseScreen course={course} onSettings={onSettings} floorTools={tools} />;
}
