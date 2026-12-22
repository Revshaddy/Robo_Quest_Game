import type { z } from 'zod';
import type { courseObject, courseSchema, COURSE_COMMANDS } from './courseSchema';
import { courseSpec } from './parts';
import { StopRun } from './sim';
import type { Build, FailReason, Stars, StopReason } from './types';

export type Course = z.infer<typeof courseSchema>;
export type CourseThing = z.infer<typeof courseObject>;
export type CourseCommand = (typeof COURSE_COMMANDS)[number];
type CourseCheck = Course['success'][number];
/** Block id, or line number in Python. */
export type Source = string | number | null;

/** The robot at one moment. Playback draws these in order. */
export interface Frame {
  t: number;
  x: number;
  y: number;
  /** degrees, compass style; not wrapped, so turns animate smoothly */
  h: number;
  source: Source;
  /** number of the robot command that was running */
  call: number;
  battery: number | null;
  collected: readonly string[];
  held: readonly string[];
  placed: Readonly<Record<string, { x: number; y: number }>>;
}
/** One value on the graph: from a sensor, or sent by the player with robot.log. */
export interface Reading {
  t: number;
  label: string;
  value: number;
}
export interface Scan {
  t: number;
  /** clear distance for each angle from straight ahead */
  view: Record<string, number>;
}
export interface CourseRun {
  frames: Frame[];
  readings: Reading[];
  scans: Scan[];
}
export interface CodeError {
  /** Python's name for the problem, such as NameError */
  type: string;
  message: string;
  line: number | null;
  /** closest known name, when something was misspelled */
  suggestion: string | null;
  /** name the error is about, if Python knows it */
  name: string | null;
  /** what Python printed */
  original: string;
}
export interface CourseResult {
  rounds: CourseRun[];
  passed: boolean;
  reason: FailReason | null;
  object?: string;
  source: Source;
  error?: CodeError;
  printed: string[];
  stars: Stars;
}
export interface CourseRequest {
  course: Course;
  code: string;
  build: Build;
  /** blocks or lines used */
  size: number;
}

/** Runs one program against a robot. There is one for generated JavaScript and one for Python. */
export type Execute = (code: string, sim: { source: Source; call: (command: string, args: unknown[]) => unknown; commands: readonly string[] }) => string[];
export class PlayerError extends Error {
  readonly info: CodeError;
  readonly printed: string[];
  constructor(info: CodeError, printed: string[]) {
    super(info.message);
    this.info = info;
    this.printed = printed;
  }
}

export const RADIUS = 9;
export const LIGHT_AHEAD = 9;
export const LINE_WIDTH = 4;
export const REACH = 17;
const DT = 0.02;
const WHEEL_GAP = 14;
const LAG = 0.1;
const FAR = 200;
/** cm per second at 100% power */
const TOP_SPEED = 40;
const rad = (deg: number) => (deg * Math.PI) / 180;
const round1 = (n: number) => Math.round(n * 10) / 10;
export const thingId = (o: { type: string; x: number; y: number }) => `${o.type}@${o.x},${o.y}`;

export const courseRounds = (c: Course): Course[] => [c, ...(c.moreRounds ?? []).map((r) => ({ ...c, ...(Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)) as Partial<Course>) }))];

/** Small repeatable random numbers: the same seed always gives the same run. */
function random(seed: number) {
  let a = seed * 7919 + 17;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  /** normal distribution, typical size 1, never beyond 2.5 */
  return () => Math.max(-2.5, Math.min(2.5, Math.sqrt(-2 * Math.log(next() || 1e-9)) * Math.cos(2 * Math.PI * next())));
}

type Box = { x: number; y: number; w: number; h: number };
const within = (b: Box, x: number, y: number, extra = 0) => x >= b.x - extra && x <= b.x + b.w + extra && y >= b.y - extra && y <= b.y + b.h + extra;
const touchesBox = (b: Box, x: number, y: number, r: number) => {
  const dx = x - Math.max(b.x, Math.min(b.x + b.w, x));
  const dy = y - Math.max(b.y, Math.min(b.y + b.h, y));
  return dx * dx + dy * dy < r * r;
};
/** Distance along a ray to a box, or Infinity. */
function rayToBox(b: Box, x: number, y: number, dx: number, dy: number) {
  let near = 0;
  let far = Infinity;
  for (const [p, d, lo, hi] of [[x, dx, b.x, b.x + b.w], [y, dy, b.y, b.y + b.h]] as const) {
    if (Math.abs(d) < 1e-9) {
      if (p < lo || p > hi) return Infinity;
      continue;
    }
    const [a, c] = [(lo - p) / d, (hi - p) / d];
    near = Math.max(near, Math.min(a, c));
    far = Math.min(far, Math.max(a, c));
  }
  return near <= far ? near : Infinity;
}
function toSegment(x: number, y: number, [ax, ay]: readonly [number, number], [bx, by]: readonly [number, number]) {
  const [dx, dy] = [bx - ax, by - ay];
  const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - k * dx, y - ay - k * dy);
}

export function startFrame(c: Course): Frame {
  return { t: 0, x: c.start.x, y: c.start.y, h: c.start.heading, source: null, call: 0, battery: c.build ? c.build.battery : null, collected: [], held: [], placed: {} };
}

/** Two-wheel robot that can stand anywhere at any angle. Knows nothing about screens or Python. */
export class CourseSim {
  readonly frames: Frame[] = [];
  readonly readings: Reading[] = [];
  readonly scans: Scan[] = [];
  source: Source = null;
  stopped: StopReason | null = null;
  object: string | undefined;
  calls = 0;
  driven = 0;
  logs = 0;
  now: Frame;
  private ticks = 0;
  private target = [0, 0] as [number, number];
  private speed = [0, 0] as [number, number];
  private wheel = [0, 0] as [number, number];
  /** sensors already read at this moment */
  private readonly seen = new Set<string>();
  private readonly walls: Box[];
  private readonly rough: Box[];
  private readonly spec: ReturnType<typeof courseSpec>;
  private readonly gauss: () => number;

  constructor(readonly course: Course, build: Build) {
    this.now = startFrame(course);
    this.frames.push(this.now);
    this.spec = courseSpec(build, course.build?.slots.flatMap((s) => s.options) ?? [], course.carries);
    this.walls = course.objects.filter((o) => o.type === 'wall') as Box[];
    this.rough = course.objects.filter((o) => o.type === 'rough') as Box[];
    this.gauss = random(course.noise.seed);
  }

  get commands(): readonly string[] {
    return this.course.commands;
  }

  /** Every command from the player's program comes through here. */
  call(command: string, args: unknown[]): unknown {
    const answer = this.act(command, args);
    if (this.frames.at(-1) !== this.now) this.frames.push(this.now); // the exact end of the command
    return answer;
  }
  private act(command: string, args: unknown[]): unknown {
    if (this.stopped) throw new StopRun(this.stopped);
    this.calls++;
    const n = (i: number) => Number(args[i]);
    if (this.spec.missing.includes(command)) this.stop('noSensor');
    // Blocks can use a variable that has no value yet.
    const numbers = { drive_cm: [0], turn_deg: [0], wait: [0], set_motors: [0, 1], log: [1] }[command] ?? [];
    if (!numbers.every((i) => Number.isFinite(n(i)))) this.stop('gap');
    switch (command as CourseCommand) {
      case 'drive_cm': return this.drive(n(0));
      case 'turn_deg': return this.turn(n(0));
      case 'wait': return this.pass(Math.max(0, n(0)));
      case 'set_motors': {
        const limit = (p: number) => Math.max(-100, Math.min(100, p));
        this.target = [limit(n(0)), limit(n(1))];
        return this.pass(DT);
      }
      case 'log': {
        this.logs++;
        this.readings.push({ t: this.now.t, label: String(args[0]).slice(0, 24), value: n(1) });
        return this.pass(DT);
      }
      case 'pick_up': return this.pickUp();
      case 'drop': return this.drop();
      default: return this.sense(command as CourseCommand);
    }
  }

  private stop(reason: StopReason, object?: string): never {
    this.stopped = reason;
    this.object = object;
    this.frames.push({ ...this.now, source: this.source });
    throw new StopRun(reason);
  }

  /** Moves both wheels a little and checks everything that can happen. */
  private tick(left: number, right: number) {
    const s = this.now;
    const forward = (left + right) / 2;
    const h = s.h + ((left - right) / WHEEL_GAP) * (180 / Math.PI);
    const mid = rad((s.h + h) / 2);
    const x = s.x + Math.sin(mid) * forward;
    const y = s.y - Math.cos(mid) * forward;
    const t = s.t + DT;
    const { width, height } = this.course.arena;

    this.seen.clear();
    if (t > this.course.timeLimit) this.stop('time');
    if (x < RADIUS || y < RADIUS || x > width - RADIUS || y > height - RADIUS) this.stop('edge');
    if (this.walls.some((b) => touchesBox(b, x, y, RADIUS))) this.stop('wall');

    let { battery } = s;
    if (battery !== null) {
      battery -= Math.abs(forward) * this.spec.perCm + DT * this.spec.perSecond;
      if (battery <= 0) {
        this.now = { ...s, battery: 0 };
        this.stop('battery');
      }
    }
    this.wheel[0] += left;
    this.wheel[1] += right;
    this.driven += Math.abs(forward);
    let { collected } = s;
    for (const o of this.course.objects) {
      if ((o.type === 'gear' || o.type === 'sample') && !collected.includes(thingId(o)) && Math.hypot(o.x - x, o.y - y) < 12) collected = [...collected, thingId(o)];
    }
    this.now = { ...s, t, x, y, h, battery, collected, source: this.source, call: this.calls };
    if (++this.ticks % 2 === 0 || collected !== s.collected) this.frames.push(this.now);
    if (!this.spec.climbs && this.rough.some((b) => within(b, x, y))) this.stop('stuck');
  }

  /** Time passes; the motors keep doing what they were last told. */
  private pass(seconds: number) {
    const { left, right } = this.course.noise;
    for (let i = Math.round(seconds / DT); i > 0; i--) {
      [left * this.spec.left, right].forEach((strength, side) => {
        const wanted = (this.target[side]! / 100) * TOP_SPEED * strength * this.spec.speed;
        this.speed[side]! += ((wanted - this.speed[side]!) * DT) / LAG;
      });
      this.tick(this.speed[0] * DT, this.speed[1] * DT);
    }
  }

  private halt() {
    this.target = [0, 0];
    this.speed = [0, 0];
  }

  private drive(cm: number) {
    this.halt();
    const real = cm * (1 + this.gauss() * this.course.noise.drive);
    const steps = Math.max(1, Math.ceil(Math.abs(real) / (30 * this.spec.speed * DT)));
    for (let i = 0; i < steps; i++) this.tick(real / steps, real / steps);
  }

  private turn(deg: number) {
    this.halt();
    const real = deg + (deg ? this.gauss() * this.course.noise.turn : 0);
    const steps = Math.max(1, Math.ceil(Math.abs(real) / (150 * DT)));
    const arc = (rad(real) * WHEEL_GAP) / 2 / steps;
    for (let i = 0; i < steps; i++) this.tick(arc, -arc);
  }

  /** Clear space from the robot's edge in one direction. */
  private clear(angle: number) {
    const { x, y, h } = this.now;
    const [dx, dy] = [Math.sin(rad(h + angle)), -Math.cos(rad(h + angle))];
    const { width, height } = this.course.arena;
    const edge = Math.min(dx > 0 ? (width - x) / dx : dx < 0 ? -x / dx : Infinity, dy > 0 ? (height - y) / dy : dy < 0 ? -y / dy : Infinity);
    return Math.max(0, Math.min(FAR, edge, ...this.walls.map((b) => rayToBox(b, x, y, dx, dy))) - RADIUS);
  }

  private light() {
    const { x, y, h } = this.now;
    const [sx, sy] = [x + Math.sin(rad(h)) * LIGHT_AHEAD, y - Math.cos(rad(h)) * LIGHT_AHEAD];
    let near = Infinity;
    for (const line of this.course.lines) for (let i = 1; i < line.length; i++) near = Math.min(near, toSegment(sx, sy, line[i - 1]!, line[i]!));
    return 10 + 80 * Math.max(0, Math.min(1, (near - 0.5) / 3));
  }

  private sense(command: CourseCommand): number | boolean | string | Record<string, number> {
    // All sensors are sampled together. Asking the same one again waits for the next sample.
    if (command === 'scan') this.pass(0.2);
    else if (this.seen.has(command)) this.pass(DT);
    this.seen.add(command);
    if (this.now.battery !== null && this.spec.perLook) {
      this.now = { ...this.now, battery: Math.max(0, this.now.battery - this.spec.perLook) };
      if (this.now.battery === 0) this.stop('battery');
    }
    const wobble = () => this.gauss() * this.course.noise.sensor;
    const keep = (value: number) => {
      this.readings.push({ t: this.now.t, label: command, value });
      return value;
    };
    switch (command) {
      case 'distance': return keep(round1(Math.max(0, this.clear(0) + wobble())));
      case 'light': return keep(Math.round(Math.max(0, Math.min(100, this.light() + wobble()))));
      case 'heading': return keep(round1((((this.now.h + wobble() * 0.3) % 360) + 360) % 360) % 360);
      case 'touching': return [-30, 0, 30].some((a) => this.clear(a) < 3);
      case 'encoder_left': return keep(Math.round((this.wheel[0] / this.spec.wheelTurn) * 360));
      case 'encoder_right': return keep(Math.round((this.wheel[1] / this.spec.wheelTurn) * 360));
      case 'color': {
        const pad = this.course.objects.find((o) => o.type === 'pad' && within(o, this.now.x, this.now.y));
        return pad?.type === 'pad' ? pad.color : 'none';
      }
      case 'scan': {
        const view = Object.fromEntries(Array.from({ length: 24 }, (_, i) => -165 + i * 15).map((a) => [a, round1(Math.max(0, this.clear(a) + wobble()))]));
        this.scans.push({ t: this.now.t, view });
        return view;
      }
      default: throw new Error(`unknown command ${command}`);
    }
  }

  private spotOf(o: CourseThing) {
    return this.now.held.includes(thingId(o)) ? null : (this.now.placed[thingId(o)] ?? o);
  }

  private pickUp() {
    this.halt();
    this.pass(0.3);
    const { x, y, held } = this.now;
    const near = this.course.objects
      .filter((o) => o.type === 'item')
      .map((o) => ({ o, at: this.spotOf(o) }))
      .filter(({ at }) => at && Math.hypot(at.x - x, at.y - y) < REACH)
      .sort((a, b) => Math.hypot(a.at!.x - x, a.at!.y - y) - Math.hypot(b.at!.x - x, b.at!.y - y))[0];
    if (!near) this.stop('nothing');
    if (held.length >= this.spec.carries) this.stop('full');
    this.now = { ...this.now, held: [...held, thingId(near.o)] };
    this.pass(0.2);
  }

  private drop() {
    this.halt();
    const { held, placed, x, y, h } = this.now;
    const id = held.at(-1);
    if (!id) this.stop('emptyHands');
    this.pass(0.3);
    this.now = { ...this.now, held: held.slice(0, -1), placed: { ...placed, [id]: { x: x + Math.sin(rad(h)) * 12, y: y - Math.cos(rad(h)) * 12 } } };
    this.pass(0.2);
  }

  /** What is still missing for this check, or null when it is met. */
  problem(c: CourseCheck): { reason: FailReason; object?: string } | null {
    const { now, course } = this;
    const reached = (at: (f: Frame) => boolean): { reason: FailReason } | null => (at(now) ? null : { reason: this.frames.some(at) ? 'wentPast' : 'notThere' });
    const items = course.objects.filter((o) => o.type === 'item');
    switch (c.check) {
      case 'atCharger':
        return reached((f) => course.objects.some((o) => o.type === 'charger' && Math.hypot(o.x - f.x, o.y - f.y) < 10));
      case 'onColor':
        return reached((f) => course.objects.some((o) => o.type === 'pad' && o.color === c.color && within(o, f.x, f.y)));
      case 'collectedAll': {
        const o = course.objects.find((o) => o.type === c.type && !now.collected.includes(thingId(o)));
        return o ? { reason: 'leftBehind', object: thingId(o) } : null;
      }
      case 'delivered':
        for (const o of items) {
          const at = this.spotOf(o);
          if (!at) return { reason: 'stillHolding', object: thingId(o) };
          if (!course.objects.some((z) => z.type === 'dropzone' && within(z, at.x, at.y))) return { reason: 'leftBehind', object: thingId(o) };
        }
        return null;
      case 'holdingAll': {
        const o = items.find((o) => !now.held.includes(thingId(o)));
        return o ? { reason: 'leftBehind', object: thingId(o) } : null;
      }
      case 'batteryLeft': return (now.battery ?? 0) >= c.min ? null : { reason: 'battery' };
      case 'timeUnder': return now.t <= c.seconds ? null : { reason: 'time' };
      case 'drivenUnder': return this.driven <= c.cm ? null : { reason: 'time' };
      case 'logged': return this.logs >= c.min ? null : { reason: 'time' };
      case 'always': return null;
    }
  }
}

const NO_STARS: Stars = { goal: false, blocks: false, bonus: false };

export function runCourse({ course, code, build, size }: CourseRequest, execute: Execute): CourseResult {
  const rounds: CourseRun[] = [];
  const printed: string[] = [];
  let bonus = true;
  for (const c of courseRounds(course)) {
    const sim = new CourseSim(c, build);
    let failure: { reason: FailReason; object?: string } | null = null;
    let error: CodeError | undefined;
    try {
      printed.push(...execute(code, sim));
    } catch (e) {
      if (e instanceof PlayerError) {
        error = e.info;
        printed.push(...e.printed);
      }
      failure = { reason: e instanceof StopRun ? e.reason : 'error' };
    }
    // Player code may catch errors, so the simulator has the last word.
    if (sim.stopped) {
      failure = { reason: sim.stopped, object: sim.object };
      error = undefined;
    }
    if (sim.frames.at(-1) !== sim.now) sim.frames.push(sim.now);
    rounds.push({ frames: sim.frames, readings: sim.readings, scans: sim.scans });
    if (!failure && course.type !== 'free') {
      if (!sim.calls) failure = { reason: 'empty' };
      for (const check of c.success) failure ??= sim.problem(check);
      bonus &&= !sim.problem(c.stars.bonus);
    }
    if (failure) return { rounds, printed, passed: false, ...failure, error, source: error ? error.line : sim.source, stars: NO_STARS };
  }
  return { rounds, printed, passed: true, reason: null, source: null, stars: { goal: true, blocks: size <= course.stars.maxBlocks, bonus } };
}

/** Runs JavaScript made from blocks. */
export const executeBlocks: Execute = (code, sim) => {
  const robot = Object.freeze(Object.fromEntries(sim.commands.map((c) => [c, (...args: unknown[]) => sim.call(c, args)])));
  new Function('robot', '__at', '__gap', `"use strict";\n${code}`)(
    robot,
    (id: string) => {
      sim.source = id;
    },
    () => {
      throw new StopRun('gap');
    },
  );
  return [];
};

/** Lines that do something: blank lines and comments are free. */
export const countLines = (code: string) => code.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')).length;
