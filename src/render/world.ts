import { itemSpot, MOVE, objectId, startSnapshot } from '../engine/sim';
import type { Mission, Snapshot, Step } from '../engine/types';
import { C } from '../ui/tokens';
import { drawRobot, type RobotLook } from './robots';
import { THEMES } from './themes';
import { drawSprite, SORT_COLORS, spriteFor } from './things';

type Ctx = CanvasRenderingContext2D;
interface Pose { x: number; y: number; angle: number }
const EDGE = 0.55; // floor border, in squares
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const quarter = Math.PI / 2;

/** Where the robot is left when something stops it, as a fraction of a square. */
const REST: Partial<Record<Step['event'], number>> = { wall: 0.13, edge: 0.13, stuck: 0.42 };

/** Drawn once with the floor, because they never move. */
const FIXED = ['wall', 'bumps', 'charger', 'pad', 'bin'];

export interface Layout {
  x: number;
  y: number;
  cell: number;
}

/** Draws the mission and plays back simulator steps. It never decides what happens. */
export class WorldView {
  private readonly c: Ctx;
  private readonly floor = document.createElement('canvas');
  private readonly observer: ResizeObserver;
  private frame = 0;
  private cell = 60;
  private ox = 0;
  private oy = 0;
  private dpr = 1;
  private snap: Snapshot;
  private pose: Pose;
  private tween: { from: Pose; to: Pose; step: Step; start: number; ms: number; done: () => void } | null = null;
  private problem = false;
  private wonAt = 0;
  private pops: { x: number; y: number; sprite: string; at: number }[] = [];
  private confetti: { x: number; y: number; vx: number; vy: number; color: string; spin: number }[] = [];
  private footprints: number | null = null;
  /** colors, extras and parts the player chose */
  look: RobotLook = {};
  onLayout: ((l: Layout) => void) | null = null;

  constructor(private readonly canvas: HTMLCanvasElement, private mission: Mission, private calm: boolean) {
    this.c = canvas.getContext('2d')!;
    this.snap = startSnapshot(mission);
    this.pose = this.poseOf(this.snap);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
    const loop = (now: number) => {
      this.draw(now);
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  private get theme() {
    return THEMES[this.mission.world]!;
  }

  get layout(): Layout {
    return { x: this.ox, y: this.oy, cell: this.cell };
  }

  /** Shows another round, or a floor the player has changed. */
  setScene(mission: Mission) {
    this.mission = mission;
    this.reset();
    this.resize();
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.finishTween();
  }

  setCalm(calm: boolean) {
    this.calm = calm;
  }

  /** Numbered squares for guided missions; `lit` of them are filled in. */
  setFootprints(lit: number | null) {
    this.footprints = lit;
  }

  reset() {
    this.finishTween();
    this.snap = startSnapshot(this.mission);
    this.pose = this.poseOf(this.snap);
    this.problem = false;
    this.wonAt = 0;
    this.confetti = [];
    this.pops = [];
  }

  play(step: Step, ms: number): Promise<void> {
    this.finishTween();
    const from = { ...this.pose };
    const to = this.poseOf(step.after);
    if (step.command === 'turn_left') to.angle = from.angle - quarter;
    else if (step.command === 'turn_right') to.angle = from.angle + quarter;
    else to.angle = from.angle;
    const rest = REST[step.event];
    if (rest) {
      const [dx, dy] = MOVE[step.before.dir]!;
      const sign = step.command === 'back' ? -1 : 1;
      to.x += dx * rest * sign;
      to.y += dy * rest * sign;
    }
    return new Promise((done) => {
      this.tween = { from, to, step, start: performance.now(), ms, done };
    });
  }

  /** Ends the current movement; the robot stays where it is. */
  halt() {
    this.finishTween();
  }

  celebrate() {
    this.wonAt = performance.now();
    if (this.calm) return;
    const colors = [C.orange, C.amber, C.teal, C.cyan, C.blue];
    this.confetti = Array.from({ length: 70 }, (_, i) => ({
      x: this.canvas.width / this.dpr / 2,
      y: this.canvas.height / this.dpr / 2,
      vx: (Math.random() - 0.5) * 520,
      vy: -180 - Math.random() * 380,
      color: colors[i % colors.length]!,
      spin: Math.random() * 9,
    }));
  }

  private poseOf(s: Snapshot): Pose {
    return { x: s.x, y: s.y, angle: s.dir * quarter };
  }

  private finishTween() {
    const t = this.tween;
    if (!t) return;
    this.tween = null;
    this.pose = t.to;
    this.snap = t.step.after;
    if (t.step.event === 'collect') {
      const o = this.mission.objects.find((o) => objectId(o) === t.step.object)!;
      this.pops.push({ x: o.x, y: o.y, sprite: spriteFor(o), at: performance.now() });
    } else if (t.step.event !== 'ok') this.problem = true;
    t.done();
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    const { width, height } = this.mission.grid;
    this.cell = Math.min(w / (width + EDGE * 2 + 0.2), h / (height + EDGE * 2 + 0.2));
    this.ox = (w - width * this.cell) / 2;
    this.oy = (h - height * this.cell) / 2;
    this.onLayout?.(this.layout);
    this.drawFloor(w, h);
    this.draw(performance.now());
  }

  /** The parts that never change are drawn once. */
  private drawFloor(w: number, h: number) {
    const { floor, cell, ox, oy } = this;
    floor.width = this.canvas.width;
    floor.height = this.canvas.height;
    const c = floor.getContext('2d')!;
    c.scale(this.dpr, this.dpr);
    const { width, height } = this.mission.grid;

    const theme = this.theme;
    theme.paint(c, w, h);

    // play mat
    const e = EDGE * cell * 0.62;
    c.beginPath();
    c.roundRect(ox - e, oy - e, width * cell + e * 2, height * cell + e * 2, cell * 0.32);
    c.fillStyle = theme.mat;
    c.fill();
    c.strokeStyle = C.navy;
    c.lineWidth = 6;
    c.stroke();
    c.setLineDash([cell * 0.14, cell * 0.12]);
    c.strokeStyle = theme.matLine;
    c.lineWidth = 3;
    c.beginPath();
    c.roundRect(ox - e / 2, oy - e / 2, width * cell + e, height * cell + e, cell * 0.2);
    c.stroke();
    c.setLineDash([]);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        c.beginPath();
        c.roundRect(ox + x * cell + 2, oy + y * cell + 2, cell - 4, cell - 4, cell * 0.13);
        c.fillStyle = theme.tiles[(x + y) % 2]!;
        c.fill();
      }
    }
    for (const o of this.mission.objects) if (FIXED.includes(o.type)) this.sprite(c, spriteFor(o), o.x, o.y);
  }

  private sprite(c: Ctx, name: string, x: number, y: number, scale = 1, alpha = 1) {
    c.save();
    c.translate(this.ox + (x + 0.5) * this.cell, this.oy + (y + 0.5) * this.cell);
    c.scale((this.cell / 100) * scale, (this.cell / 100) * scale);
    c.globalAlpha = alpha;
    drawSprite(c, name);
    c.restore();
  }

  private draw(now: number) {
    const { c, cell } = this;
    let pose = this.pose;
    let moving = false;
    if (this.tween) {
      const { from, to, start, ms, step } = this.tween;
      const t = Math.min(1, (now - start) / ms);
      if (t >= 1) this.finishTween();
      else {
        moving = true;
        const k = this.calm ? (t > 0.3 ? 1 : 0) : ease(t);
        pose = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, angle: from.angle + (to.angle - from.angle) * k };
        if (!this.calm && step.event !== 'ok' && step.event !== 'collect') pose.angle += Math.sin(t * 40) * 0.06 * t;
      }
      if (!moving) pose = this.pose;
    }

    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.floor, 0, 0);
    c.scale(this.dpr, this.dpr);

    if (this.footprints !== null) this.drawFootprints(this.footprints);

    const wave = this.calm ? 0 : Math.sin(now / 450);
    for (const o of this.mission.objects) {
      if ((o.type === 'toy' || o.type === 'gear') && !this.snap.collected.includes(objectId(o))) {
        this.sprite(c, spriteFor(o), o.x, o.y, 1 + wave * 0.04);
      }
      if (o.type !== 'item') continue;
      const spot = itemSpot(o, this.snap);
      if (!spot) continue;
      const inBin = this.mission.objects.some((b) => b.type === 'bin' && b.x === spot.x && b.y === spot.y);
      if (inBin) this.sprite(c, spriteFor(o), spot.x, spot.y - 0.24, 0.62);
      else this.sprite(c, spriteFor(o), spot.x, spot.y, 0.92 + wave * 0.03);
    }
    this.pops = this.pops.filter((p) => now - p.at < 450);
    if (!this.calm) for (const p of this.pops) {
      const k = (now - p.at) / 450;
      this.sprite(c, p.sprite, p.x, p.y - k * 0.5, 1 + k * 0.6, 1 - k);
    }

    if (this.tween && moving) this.drawSensing(this.tween.step, pose);

    const flat = this.snap.battery === 0 && this.problem;
    c.save();
    c.translate(this.ox + (pose.x + 0.5) * cell, this.oy + (pose.y + 0.5) * cell);
    c.fillStyle = 'rgba(12,36,84,.2)';
    c.beginPath();
    c.ellipse(0, cell * 0.07, cell * 0.41, cell * 0.41, 0, 0, 7);
    c.fill();
    c.rotate(pose.angle);
    const bob = moving || this.calm ? 1 : 1 + Math.sin(now / 600) * 0.012;
    c.scale((cell / 100) * bob, (cell / 100) * bob);
    drawRobot(c, this.mission.world, {
      ...this.look,
      happy: this.wonAt > 0,
      blink: flat || (!this.calm && now % 3600 < 140),
      glow: this.wonAt ? 0.75 + wave * 0.2 : 0,
    });
    // things being carried ride on the robot's back
    this.snap.held.slice(-3).forEach((id, i, all) => {
      const o = this.mission.objects.find((o) => objectId(o) === id)!;
      c.save();
      c.translate(all.length > 1 ? (i - (all.length - 1) / 2) * 20 : 0, 18);
      c.scale(0.5, 0.5);
      drawSprite(c, spriteFor(o));
      c.restore();
    });
    c.restore();
    if (this.problem) this.drawAlert(pose);
    if (this.confetti.length) this.drawConfetti(now);
  }

  /** Shows what a sensor sees while it is looking. */
  private drawSensing(step: Step, pose: Pose) {
    const { c, cell } = this;
    if (step.value === undefined) return;
    const cx = this.ox + (pose.x + 0.5) * cell;
    const cy = this.oy + (pose.y + 0.5) * cell;
    const [dx, dy] = MOVE[step.before.dir]!;
    let label = step.value === true ? '✓' : step.value === false ? '✗' : String(step.value);
    if (step.command === 'color') {
      const seen = SORT_COLORS[step.value as keyof typeof SORT_COLORS];
      c.beginPath();
      c.arc(cx, cy, cell * 0.52, 0, 7);
      c.lineWidth = cell * 0.09;
      c.strokeStyle = seen ?? '#ffffff';
      c.stroke();
      label = seen ? { red: '●', blue: '■', green: '▲' }[step.value as 'red' | 'blue' | 'green'] : '–';
    } else {
      const far = (step.command === 'distance' ? Number(step.value) : 0) + 0.55;
      c.beginPath();
      c.moveTo(cx + dx * cell * 0.4, cy + dy * cell * 0.4);
      c.lineTo(cx + dx * cell * far, cy + dy * cell * far);
      c.lineCap = 'round';
      c.lineWidth = cell * 0.17;
      c.strokeStyle = C.navy;
      c.stroke();
      c.lineWidth = cell * 0.1;
      c.strokeStyle = this.theme.sensor;
      c.stroke();
    }
    // the answer, in a bubble beside the robot
    const bx = cx + (dx ? 0 : cell * 0.62);
    const by = cy - (dx ? cell * 0.62 : 0);
    c.beginPath();
    c.arc(bx, by, cell * 0.23, 0, 7);
    c.fillStyle = '#fff';
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = C.navy;
    c.stroke();
    c.fillStyle = C.navy;
    c.font = `800 ${cell * 0.3}px "Baloo 2", sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(label, bx, by + cell * 0.02);
  }

  private drawFootprints(lit: number) {
    const { c, cell } = this;
    const { x: sx, y } = this.mission.start;
    const goal = this.mission.objects.find((o) => o.type === 'charger' && o.y === y);
    if (!goal || this.mission.moreRounds) return;
    for (let x = sx + 1; x <= goal.x; x++) {
      const n = x - sx;
      // The last number sits on the corner of the charger so both can be seen.
      const last = x === goal.x;
      const size = cell * (last ? 0.16 : 0.23);
      const cx = this.ox + (x + (last ? 0.84 : 0.5)) * cell;
      const cy = this.oy + (y + (last ? 0.16 : 0.5)) * cell;
      c.beginPath();
      c.arc(cx, cy, size, 0, 7);
      c.fillStyle = n <= lit ? C.amber : '#fff';
      c.fill();
      c.lineWidth = 4;
      c.strokeStyle = C.navy;
      if (n > lit) c.setLineDash([7, 6]);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = C.navy;
      c.font = `700 ${size * 1.3}px "Baloo 2", sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(n), cx, cy + cell * 0.02);
    }
  }

  private drawAlert(pose: Pose) {
    const { c, cell } = this;
    c.save();
    c.translate(this.ox + (pose.x + 0.86) * cell, this.oy + (pose.y + 0.1) * cell);
    c.beginPath();
    c.arc(0, 0, cell * 0.19, 0, 7);
    c.fillStyle = C.orange;
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = C.navy;
    c.stroke();
    c.fillStyle = C.navy;
    c.font = `800 ${cell * 0.3}px "Baloo 2", sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('!', 0, cell * 0.02);
    c.restore();
  }

  private drawConfetti(now: number) {
    const t = (now - this.wonAt) / 1000;
    if (t > 3) {
      this.confetti = [];
      return;
    }
    const { c } = this;
    for (const p of this.confetti) {
      c.save();
      c.translate(p.x + p.vx * t, p.y + p.vy * t + 330 * t * t);
      c.rotate(p.spin * t);
      c.fillStyle = p.color;
      c.fillRect(-6, -4, 12, 8);
      c.restore();
    }
  }
}
