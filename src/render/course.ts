import { LINE_WIDTH, LIGHT_AHEAD, RADIUS, startFrame, thingId, type Course, type CourseRun, type CourseThing, type Frame } from '../engine/course';
import { C } from '../ui/tokens';
import { drawRobot, type RobotLook } from './robots';
import { THEMES } from './themes';
import { drawSprite, SORT_COLORS } from './things';
import type { Layout } from './world';

type Ctx = CanvasRenderingContext2D;
const MARGIN = 7; // cm around the arena
const ROBOT = 0.232; // cm for one drawing unit
export const courseSprite = (o: CourseThing) => {
  const base = 'look' in o && o.look ? o.look : { wall: 'wall', rough: 'rough', pad: 'pad', dropzone: 'box', charger: 'charger', gear: 'gear', sample: 'crystal', item: 'box' }[o.type];
  return 'color' in o && o.color ? `${base}:${o.color}` : base;
};

/** The moment `t` of a run, between two recorded frames. */
export function frameAt(run: CourseRun, t: number): Frame {
  const { frames } = run;
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (frames[mid]!.t <= t) lo = mid;
    else hi = mid - 1;
  }
  const [a, b] = [frames[lo]!, frames[lo + 1]];
  if (!b || b.t <= a.t) return a;
  const k = Math.max(0, (t - a.t) / (b.t - a.t));
  return { ...a, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, h: a.h + (b.h - a.h) * k };
}

/** Draws Worlds 5–8 at any moment of a recorded run. It never decides what happens. */
export class CourseView {
  private readonly c: Ctx;
  private readonly floor = document.createElement('canvas');
  private readonly observer: ResizeObserver;
  private frame = 0;
  private scale = 1;
  private ox = 0;
  private oy = 0;
  private dpr = 1;
  private run: CourseRun | null = null;
  private t = 0;
  private problem = false;
  private wonAt = 0;
  look: RobotLook = {};
  onLayout: ((l: Layout) => void) | null = null;

  constructor(private readonly canvas: HTMLCanvasElement, private course: Course, private calm: boolean) {
    this.c = canvas.getContext('2d')!;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
    const loop = (now: number) => {
      this.draw(now);
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }
  destroy() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
  }
  setCalm(calm: boolean) {
    this.calm = calm;
  }
  setScene(course: Course) {
    this.course = course;
    this.show(null, 0);
    this.resize();
  }
  show(run: CourseRun | null, t: number, problem = false) {
    this.run = run;
    this.t = t;
    this.problem = problem;
    this.wonAt = 0;
  }
  celebrate() {
    this.wonAt = performance.now();
  }
  /** Size of one 20 cm square, for the Free Play tools. */
  get layout(): Layout {
    return { x: this.ox, y: this.oy, cell: this.scale * 20 };
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    const { width, height } = this.course.arena;
    this.scale = Math.min(w / (width + MARGIN * 2), h / (height + MARGIN * 2));
    this.ox = (w - width * this.scale) / 2;
    this.oy = (h - height * this.scale) / 2;
    this.onLayout?.(this.layout);
    this.drawFloor(w, h);
    this.draw(performance.now());
  }

  /** From here on, one unit is one centimeter. */
  private toArena(c: Ctx) {
    c.translate(this.ox, this.oy);
    c.scale(this.scale, this.scale);
  }
  private sprite(c: Ctx, name: string, x: number, y: number, size: number) {
    c.save();
    c.translate(x, y);
    c.scale(size / 100, size / 100);
    drawSprite(c, name);
    c.restore();
  }

  private drawFloor(w: number, h: number) {
    const { floor, course } = this;
    floor.width = this.canvas.width;
    floor.height = this.canvas.height;
    const c = floor.getContext('2d')!;
    c.scale(this.dpr, this.dpr);
    const theme = THEMES[course.world]!;
    theme.paint(c, w, h);
    const { width, height } = course.arena;
    this.toArena(c);
    c.beginPath();
    c.roundRect(-4, -4, width + 8, height + 8, 4);
    c.fillStyle = theme.mat;
    c.fill();
    c.strokeStyle = C.navy;
    c.lineWidth = 1.4;
    c.stroke();
    for (let y = 0; y < height; y += 20) for (let x = 0; x < width; x += 20) {
      c.fillStyle = theme.tiles[(x / 20 + y / 20) % 2]!;
      c.fillRect(x, y, 20, 20);
    }
    // a scale bar, so distances can be read from the floor
    c.fillStyle = '#fff';
    c.font = '700 5px "Baloo 2", sans-serif';
    c.textBaseline = 'middle';
    c.fillRect(1, height + 1.4, 20, 0.9);
    for (const x of [1, 20.2]) c.fillRect(x, height + 0.4, 0.8, 2.9);
    c.fillText('20 cm', 23, height + 2.2);

    for (const o of course.objects) {
      if (o.type === 'pad') {
        c.fillStyle = SORT_COLORS[o.color];
        c.strokeStyle = C.navy;
        c.lineWidth = 1;
        c.beginPath();
        c.roundRect(o.x, o.y, o.w, o.h, 2.5);
        c.globalAlpha = 0.82;
        c.fill();
        c.globalAlpha = 1;
        c.stroke();
        this.sprite(c, `pad:${o.color}`, o.x + o.w / 2, o.y + o.h / 2, Math.min(o.w, o.h) * 0.8);
      } else if (o.type === 'dropzone') {
        c.strokeStyle = C.deep;
        c.lineWidth = 1.4;
        c.setLineDash([4, 3]);
        c.fillStyle = 'rgba(248,161,68,.28)';
        c.beginPath();
        c.roundRect(o.x + 1, o.y + 1, o.w - 2, o.h - 2, 3);
        c.fill();
        c.stroke();
        c.setLineDash([]);
      } else if (o.type === 'rough') {
        c.fillStyle = '#dcbf97';
        c.strokeStyle = '#8b6a45';
        c.lineWidth = 1;
        c.beginPath();
        c.roundRect(o.x, o.y, o.w, o.h, 3);
        c.fill();
        c.stroke();
        for (let i = 0; i < (o.w * o.h) / 45; i++) {
          c.beginPath();
          c.arc(o.x + 3 + ((i * 0.618) % 1) * (o.w - 6), o.y + 3 + ((i * 0.7549) % 1) * (o.h - 6), 1.2 + (i % 3) * 0.5, 0, 7);
          c.fillStyle = i % 2 ? '#a78358' : '#b8946a';
          c.fill();
        }
      }
    }
    c.strokeStyle = '#1b2236';
    c.lineWidth = LINE_WIDTH;
    c.lineCap = c.lineJoin = 'round';
    for (const line of course.lines) {
      c.beginPath();
      for (const [x, y] of line) c.lineTo(x, y);
      c.stroke();
    }
    for (const o of course.objects) {
      if (o.type === 'charger') this.sprite(c, 'charger', o.x, o.y, 24);
      if (o.type !== 'wall') continue;
      c.fillStyle = 'rgba(12,36,84,.22)';
      c.fillRect(o.x + 1, o.y + 1.5, o.w, o.h);
      c.fillStyle = course.world === 6 ? '#8a7f8c' : course.world === 7 ? '#7f95ba' : '#7d8dab';
      c.strokeStyle = C.navy;
      c.lineWidth = 1.2;
      c.beginPath();
      c.roundRect(o.x + 0.3, o.y + 0.3, o.w - 0.6, o.h - 0.6, 1.2);
      c.fill();
      c.stroke();
      if (Math.min(o.w, o.h) > 7) {
        c.save();
        c.clip();
        c.strokeStyle = 'rgba(255,255,255,.32)';
        c.lineWidth = 2.4;
        for (let d = -o.h; d < o.w; d += 9) {
          c.beginPath();
          c.moveTo(o.x + d, o.y + o.h);
          c.lineTo(o.x + d + o.h, o.y);
          c.stroke();
        }
        c.restore();
      }
    }
  }

  private draw(now: number) {
    const { c, course, run, t } = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.floor, 0, 0);
    c.scale(this.dpr, this.dpr);
    this.toArena(c);
    const f = run?.frames.length ? frameAt(run, t) : startFrame(course);

    // where the robot has been
    if (run) {
      c.beginPath();
      for (const p of run.frames) {
        if (p.t > t) break;
        c.lineTo(p.x, p.y);
      }
      c.lineTo(f.x, f.y);
      c.strokeStyle = C.blue;
      c.lineWidth = 1.1;
      c.setLineDash([2.4, 2]);
      c.stroke();
      c.setLineDash([]);
    }
    for (const o of course.objects) {
      const id = thingId(o);
      if ((o.type === 'gear' || o.type === 'sample') && !f.collected.includes(id)) this.sprite(c, courseSprite(o), o.x, o.y, 16);
      if (o.type === 'item' && !f.held.includes(id)) {
        const at = f.placed[id] ?? o;
        this.sprite(c, courseSprite(o), at.x, at.y, 15);
      }
    }
    if (run) this.drawSensors(run, f, t);

    c.save();
    c.translate(f.x, f.y);
    c.fillStyle = 'rgba(12,36,84,.22)';
    c.beginPath();
    c.arc(0, 1.2, RADIUS + 0.6, 0, 7);
    c.fill();
    c.rotate((f.h * Math.PI) / 180);
    c.save();
    c.scale(ROBOT, ROBOT);
    const flat = f.battery === 0;
    drawRobot(c, course.world, { ...this.look, happy: this.wonAt > 0, blink: flat || (!this.calm && now % 4200 < 130), glow: this.wonAt ? 0.8 : 0 });
    c.restore();
    f.held.slice(-3).forEach((id, i) => {
      const o = course.objects.find((o) => thingId(o) === id);
      if (o) this.sprite(c, courseSprite(o), 0, 4 - i * 4, 9);
    });
    c.restore();
    if (this.problem) {
      c.beginPath();
      c.arc(f.x + 10, f.y - 10, 5, 0, 7);
      c.fillStyle = C.orange;
      c.fill();
      c.strokeStyle = C.navy;
      c.lineWidth = 1.1;
      c.stroke();
      c.fillStyle = C.navy;
      c.font = '800 8px "Baloo 2", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('!', f.x + 10, f.y - 9.4);
    }
    if (this.wonAt && !this.calm) this.drawBurst(now - this.wonAt, f);
  }

  /** What each sensor saw a moment ago. */
  private drawSensors(run: CourseRun, f: Frame, t: number) {
    const { c } = this;
    const color = THEMES[this.course.world]!.sensor;
    const ray = (angle: number, length: number) => {
      const a = ((f.h + angle) * Math.PI) / 180;
      const [dx, dy] = [Math.sin(a), -Math.cos(a)];
      c.beginPath();
      c.moveTo(f.x + dx * RADIUS, f.y + dy * RADIUS);
      c.lineTo(f.x + dx * (RADIUS + length), f.y + dy * (RADIUS + length));
      for (const [style, width] of [[C.navy, 1.7], [color, 0.9]] as const) {
        c.strokeStyle = style;
        c.lineWidth = width;
        c.stroke();
      }
      c.beginPath();
      c.arc(f.x + dx * (RADIUS + length), f.y + dy * (RADIUS + length), 1.6, 0, 7);
      c.fillStyle = C.navy;
      c.fill();
    };
    const scan = run.scans.findLast((s) => s.t <= t);
    if (scan && t - scan.t < 0.35) for (const [a, d] of Object.entries(scan.view)) ray(Number(a), d);
    for (let i = run.readings.length - 1, seen = ''; i >= 0; i--) {
      const r = run.readings[i]!;
      if (r.t > t || seen.includes(r.label)) continue;
      if (t - r.t > 0.25) break;
      seen += r.label;
      if (r.label === 'distance') ray(0, r.value);
      if (r.label !== 'light') continue;
      const a = (f.h * Math.PI) / 180;
      c.beginPath();
      c.arc(f.x + Math.sin(a) * LIGHT_AHEAD, f.y - Math.cos(a) * LIGHT_AHEAD, 2.6, 0, 7);
      c.fillStyle = r.value > 50 ? '#fff' : C.navy;
      c.fill();
      c.strokeStyle = C.orange;
      c.lineWidth = 1.2;
      c.stroke();
    }
  }

  private drawBurst(ms: number, f: Frame) {
    if (ms > 900) return;
    const { c } = this;
    const k = ms / 900;
    c.globalAlpha = 1 - k;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      c.fillStyle = [C.amber, C.teal, C.orange, C.blue][i % 4]!;
      c.beginPath();
      c.arc(f.x + Math.cos(a) * (12 + k * 34), f.y + Math.sin(a) * (12 + k * 34), 2.4 * (1 - k * 0.5), 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
  }
}
