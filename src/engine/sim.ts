import { robotSpec } from './parts';
import type {
  Action, Build, Check, Dir, FailReason, Mission, RunRequest, RunResult, Sensor, Snapshot, Step, StepEvent, StopReason, Thing,
} from './types';

export const DIRS = ['north', 'east', 'south', 'west'] as const;
export const MOVE: ReadonlyArray<readonly [number, number]> = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** Thrown to end the player's program when the robot cannot go on. */
export class StopRun extends Error {
  readonly reason: StopReason;
  constructor(reason: StopReason) {
    super(reason);
    this.reason = reason;
  }
}

export const objectId = (o: { type: string; x: number; y: number }) => `${o.type}@${o.x},${o.y}`;

export function startSnapshot(m: Mission): Snapshot {
  return {
    x: m.start.x,
    y: m.start.y,
    dir: DIRS.indexOf(m.start.facing) as Dir,
    battery: m.build ? m.build.battery : null,
    collected: [],
    held: [],
    placed: {},
  };
}

export function defaultBuild(m: Mission): Build {
  return Object.fromEntries((m.build?.slots ?? []).map((s) => [s.id, s.options[0]!]));
}

/** The mission as it looks in each round. */
export const rounds = (m: Mission): Mission[] => [m, ...(m.moreRounds ?? []).map((objects) => ({ ...m, objects }))];

/** Where an item is now, or null while it is being carried. */
export function itemSpot(o: Thing, s: Snapshot): { x: number; y: number } | null {
  const id = objectId(o);
  return s.held.includes(id) ? null : (s.placed[id] ?? o);
}

const GOOD: StepEvent[] = ['ok', 'collect'];

/** Grid robot used by Worlds 1–4. Has no knowledge of screens or Blockly. */
export class GridSim {
  readonly timeline: Step[] = [];
  state: Snapshot;
  /** set by the generated code just before each block runs */
  source: string | null = null;
  private readonly at = new Map<string, Thing>();
  private readonly items: Thing[];
  private readonly spec: ReturnType<typeof robotSpec>;

  constructor(private readonly mission: Mission, build: Build) {
    this.state = startSnapshot(mission);
    this.spec = robotSpec(build, mission.carries);
    this.items = mission.objects.filter((o) => o.type === 'item');
    for (const o of mission.objects) if (o.type !== 'item') this.at.set(`${o.x},${o.y}`, o);
  }

  run(command: Action) {
    this.tick();
    if (command === 'forward') this.drive(command, 1);
    else if (command === 'back') this.drive(command, -1);
    else if (command === 'pick_up') this.pickUp();
    else if (command === 'drop') this.drop();
    else this.record(command, { ...this.state, dir: ((this.state.dir + (command === 'turn_left' ? 3 : 1)) % 4) as Dir }, 'ok');
  }

  sense(sensor: Sensor): number | boolean | string {
    this.tick();
    const s = this.state;
    if (this.spec.onlySensor && this.spec.onlySensor !== sensor) this.record(sensor, s, 'noSensor');
    const battery = s.battery === null ? null : s.battery - this.spec.energyPerLook;
    if (battery !== null && battery < 0) this.record(sensor, s, 'battery');
    const value = sensor === 'color' ? this.colorBelow() : sensor === 'touching' ? this.clearAhead() === 0 : this.clearAhead();
    this.record(sensor, { ...s, battery }, 'ok', undefined, value);
    return value;
  }

  private tick() {
    if (this.timeline.length >= this.mission.timeLimit) throw new StopRun('time');
  }

  private record(command: Action | Sensor, after: Snapshot, event: StepEvent, object?: string, value?: Step['value']) {
    this.timeline.push({ source: this.source, command, before: this.state, after, event, object, value });
    this.state = after;
    if (!GOOD.includes(event)) throw new StopRun(event as StopReason);
  }

  private blocked(x: number, y: number): 'edge' | 'wall' | null {
    const { width, height } = this.mission.grid;
    if (x < 0 || y < 0 || x >= width || y >= height) return 'edge';
    return this.at.get(`${x},${y}`)?.type === 'wall' ? 'wall' : null;
  }

  /** Clear squares between the robot and the next thing in its way. */
  private clearAhead(): number {
    const [dx, dy] = MOVE[this.state.dir]!;
    let n = 0;
    while (!this.blocked(this.state.x + dx * (n + 1), this.state.y + dy * (n + 1))) n++;
    return n;
  }

  private itemHere() {
    const { x, y } = this.state;
    return this.items.find((o) => {
      const spot = itemSpot(o, this.state);
      return spot?.x === x && spot.y === y && !this.inBin(o);
    });
  }

  private inBin(o: Thing) {
    const p = this.state.placed[objectId(o)];
    return !!p && this.at.get(`${p.x},${p.y}`)?.type === 'bin';
  }

  private colorBelow(): string {
    const floor = this.at.get(`${this.state.x},${this.state.y}`);
    return this.itemHere()?.color ?? (floor?.type === 'pad' ? floor.color! : 'none');
  }

  private pickUp() {
    const s = this.state;
    const item = this.itemHere();
    if (!item) return this.record('pick_up', s, 'nothing');
    const id = objectId(item);
    if (s.held.length >= this.spec.carries) return this.record('pick_up', s, 'full', id);
    this.record('pick_up', { ...s, held: [...s.held, id] }, 'ok', id);
  }

  private drop() {
    const s = this.state;
    const id = s.held.at(-1);
    if (!id) return this.record('drop', s, 'emptyHands');
    this.record('drop', { ...s, held: s.held.slice(0, -1), placed: { ...s.placed, [id]: { x: s.x, y: s.y } } }, 'ok', id);
  }

  private drive(command: Action, sign: 1 | -1) {
    const s = this.state;
    const [dx, dy] = MOVE[s.dir]!;
    const x = s.x + dx * sign;
    const y = s.y + dy * sign;
    if (s.battery !== null && s.battery < this.spec.energyPerSquare) return this.record(command, s, 'battery');
    const o = this.at.get(`${x},${y}`);
    const block = this.blocked(x, y);
    if (block) return this.record(command, s, block, o && objectId(o));
    if (o?.type === 'bumps' && !this.spec.climbs) return this.record(command, s, 'stuck', objectId(o));

    const moved = { ...s, x, y, battery: s.battery === null ? null : s.battery - this.spec.energyPerSquare };
    if (o && (o.type === 'toy' || o.type === 'gear') && !s.collected.includes(objectId(o))) {
      return this.record(command, { ...moved, collected: [...s.collected, objectId(o)] }, 'collect', objectId(o));
    }
    this.record(command, moved, 'ok');
  }
}

type Failure = { reason: FailReason; object?: string };

/** null when the check is met; otherwise what to tell the player. */
export function problemWith(check: Check, m: Mission, end: Snapshot, timeline: Step[]): Failure | null {
  const on = (o: { x: number; y: number }) => o.x === end.x && o.y === end.y;
  const reached = (spots: { x: number; y: number }[]): Failure | null => {
    if (spots.some(on)) return null;
    const visited = timeline.some((s) => spots.some((p) => p.x === s.after.x && p.y === s.after.y));
    return { reason: visited ? 'wentPast' : 'notThere' };
  };
  const items = m.objects.filter((o) => o.type === 'item');
  switch (check.check) {
    case 'robotAt':
      return reached([check]);
    case 'atCharger':
      return reached(m.objects.filter((o) => o.type === 'charger'));
    case 'onColor':
      return m.objects.some((o) => o.type === 'pad' && o.color === check.color && on(o)) ? null : { reason: 'notColor' };
    case 'collectedAll': {
      const o = m.objects.find((o) => o.type === check.type && !end.collected.includes(objectId(o)));
      return o ? { reason: 'leftBehind', object: objectId(o) } : null;
    }
    case 'delivered':
      for (const o of items) {
        const spot = itemSpot(o, end);
        if (!spot) return { reason: 'stillHolding', object: objectId(o) };
        const bin = m.objects.find((b) => b.type === 'bin' && b.x === spot.x && b.y === spot.y);
        if (!bin) return { reason: 'leftBehind', object: objectId(o) };
        if (bin.color && bin.color !== o.color) return { reason: 'wrongBin', object: objectId(o) };
      }
      return null;
    case 'holding':
      for (const o of items) if (end.held.includes(objectId(o)) && o.color !== check.color) return { reason: 'wrongItem', object: objectId(o) };
      for (const o of items) if (!end.held.includes(objectId(o)) && o.color === check.color) return { reason: 'leftBehind', object: objectId(o) };
      return null;
    case 'batteryLeft':
      return (end.battery ?? 0) >= check.min ? null : { reason: 'battery' };
    case 'noCollisions':
      return timeline.every((s) => GOOD.includes(s.event)) ? null : { reason: 'wall' };
  }
}

/** Runs one program through every round, stopping at the first that fails. Never throws. */
export function runProgram({ mission, code, build, blockCount }: RunRequest): RunResult {
  const played: Step[][] = [];
  let bonus = true;
  for (const m of rounds(mission)) {
    const sim = new GridSim(m, build);
    let failure: Failure | null = null;
    try {
      execute(code, sim);
    } catch (e) {
      failure = { reason: e instanceof StopRun ? e.reason : 'error', object: sim.timeline.at(-1)?.object };
    }
    played.push(sim.timeline);
    if (!failure && mission.type !== 'free') {
      if (sim.timeline.length === 0) failure = { reason: 'empty' };
      for (const c of m.success) failure ??= problemWith(c, m, sim.state, sim.timeline);
      bonus &&= !problemWith(m.stars.bonus, m, sim.state, sim.timeline);
    }
    if (failure) {
      return { rounds: played, passed: false, ...failure, source: sim.source, stars: { goal: false, blocks: false, bonus: false } };
    }
  }
  return { rounds: played, passed: true, reason: null, stars: { goal: true, blocks: blockCount <= mission.stars.maxBlocks, bonus } };
}

function execute(code: string, sim: GridSim) {
  const act = (c: Action) => () => sim.run(c);
  const robot = Object.freeze({
    forward: act('forward'),
    back: act('back'),
    turn_left: act('turn_left'),
    turn_right: act('turn_right'),
    pick_up: act('pick_up'),
    drop: act('drop'),
    touching: () => sim.sense('touching'),
    distance: () => sim.sense('distance'),
    color: () => sim.sense('color'),
  });
  new Function('robot', '__at', '__gap', `"use strict";\n${code}`)(
    robot,
    (id: string) => {
      sim.source = id;
    },
    () => {
      throw new StopRun('gap');
    },
  );
}
