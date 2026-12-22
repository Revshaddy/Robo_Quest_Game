import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import type { CourseRun, Reading } from '../engine/course';
import { t } from '../i18n';
import { C } from './tokens';

export interface GraphHandle {
  /** Shows everything measured up to this moment. */
  show(t: number): void;
}
const SENSORS = ['distance', 'light', 'heading', 'encoder_left', 'encoder_right'];
const MOST = 3;
const LEFT = 44;
const tidy = (n: number) => String(Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 10) / 10);

/**
 * One small strip for each value, each with its own scale, because centimeters and degrees do not belong on one axis.
 * Values the player logs come first.
 */
export function Graph({ ref, run, canLog }: { ref: Ref<GraphHandle>; run: CourseRun | null; canLog: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef(0);
  const pointer = useRef<number | null>(null);
  const [table, setTable] = useState(false);

  const series = useMemo(() => {
    const all = new Map<string, Reading[]>();
    for (const r of run?.readings ?? []) {
      const list = all.get(r.label);
      if (list) list.push(r);
      else all.set(r.label, [r]);
    }
    return [...all].sort(([a], [b]) => Number(SENSORS.includes(a)) - Number(SENSORS.includes(b))).slice(0, MOST);
  }, [run]);
  const end = run?.frames.at(-1)?.t || 1;

  function draw() {
    const el = canvas.current;
    if (!el) return;
    const [w, h] = [el.clientWidth, el.clientHeight];
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) [el.width, el.height] = [Math.round(w * dpr), Math.round(h * dpr)];
    const c = el.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    c.textBaseline = 'middle';
    const strip = (h - 14) / Math.max(1, series.length);
    const x = (time: number) => LEFT + (time / end) * (w - LEFT - 10);
    const at = pointer.current !== null ? Math.max(0, Math.min(now.current, ((pointer.current - LEFT) / (w - LEFT - 10)) * end)) : null;
    series.forEach(([label, list], i) => {
      const [top, bottom] = [i * strip + 19, (i + 1) * strip - 5];
      let [low, high] = [Infinity, -Infinity];
      for (const r of list) [low, high] = [Math.min(low, r.value), Math.max(high, r.value)];
      if (high - low < 1e-6) [low, high] = [low - 1, high + 1];
      const y = (v: number) => bottom - ((v - low) / (high - low)) * (bottom - top);
      c.strokeStyle = '#c8d3e4';
      c.lineWidth = 1;
      for (const v of [low, high]) {
        c.beginPath();
        c.moveTo(LEFT, y(v));
        c.lineTo(w - 10, y(v));
        c.stroke();
      }
      c.fillStyle = '#4a587a';
      c.font = '600 12px "Baloo 2", sans-serif';
      c.textAlign = 'right';
      c.fillText(tidy(high), LEFT - 5, y(high) + 1);
      if (bottom - top > 16) c.fillText(tidy(low), LEFT - 5, y(low));
      c.beginPath();
      let last: Reading | undefined;
      for (const r of list) {
        if (r.t > now.current) break;
        c.lineTo(x(r.t), y(r.value));
        last = r;
      }
      c.strokeStyle = C.blue;
      c.lineWidth = 2;
      c.lineJoin = 'round';
      c.stroke();
      const seen = at === null ? last : list.findLast((r) => r.t <= at);
      if (seen) {
        c.beginPath();
        c.arc(x(seen.t), y(seen.value), 4.5, 0, 7);
        c.fillStyle = C.navy;
        c.fill();
      }
      c.textAlign = 'left';
      c.fillStyle = C.navy;
      c.font = '700 14px "Baloo 2", sans-serif';
      c.fillText(seen ? `${label}: ${tidy(seen.value)}` : label, LEFT, i * strip + 9);
    });
    if (at !== null && series.length) {
      c.beginPath();
      c.moveTo(x(at), 16);
      c.lineTo(x(at), h - 14);
      c.strokeStyle = C.navy;
      c.lineWidth = 1;
      c.stroke();
    }
    c.fillStyle = '#4a587a';
    c.font = '600 12px "Baloo 2", sans-serif';
    c.textAlign = 'right';
    if (series.length) c.fillText(t('graph.seconds', { n: (at ?? now.current).toFixed(1) }), w - 10, h - 6);
  }
  useImperativeHandle(ref, () => ({
    show(time) {
      now.current = time;
      draw();
    },
  }));
  useEffect(() => {
    draw();
    const o = new ResizeObserver(draw);
    if (canvas.current) o.observe(canvas.current);
    return () => o.disconnect();
  });

  const point = (e: React.PointerEvent) => {
    pointer.current = e.clientX - e.currentTarget.getBoundingClientRect().left;
    draw();
  };
  // A table of at most 60 rows, spread over the whole run.
  const rows = series.flatMap(([label, list]) => list.filter((_, i) => i % Math.ceil(list.length / 20) === 0).map((r) => ({ ...r, label })));
  return (
    <section className="graph" aria-label={t('graph.title')}>
      {series.length === 0 ? <p>{t(run ? (canLog ? 'graph.noneLog' : 'graph.none') : 'graph.empty')}</p> : (
        <>
          {table ? (
            <div className="graph-table" tabIndex={0} role="group" aria-label={t('graph.title')}>
              <table>
                <thead><tr><th>{t('graph.name')}</th><th>{t('graph.time')}</th><th>{t('graph.value')}</th></tr></thead>
                <tbody>{rows.map((r, i) => <tr key={i}><td>{r.label}</td><td>{r.t.toFixed(1)}</td><td>{tidy(r.value)}</td></tr>)}</tbody>
              </table>
            </div>
          ) : (
            <canvas ref={canvas} role="img" aria-label={t('graph.about', { names: series.map(([l]) => l).join(', ') })} onPointerMove={point} onPointerDown={point} onPointerLeave={() => { pointer.current = null; draw(); }} />
          )}
          <button className="link" onClick={() => setTable(!table)}>{t(table ? 'graph.show' : 'graph.table')}</button>
        </>
      )}
    </section>
  );
}
