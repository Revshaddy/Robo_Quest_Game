import type { z } from 'zod';
import type { missionSchema } from './missionSchema';

export type Mission = z.infer<typeof missionSchema>;
export type Thing = Mission['objects'][number];
export type Check = Mission['success'][number];
export type Color = 'red' | 'blue' | 'green';

/** One-step robot commands. */
export type Action = 'forward' | 'back' | 'turn_left' | 'turn_right' | 'pick_up' | 'drop';
export type Sensor = 'touching' | 'distance' | 'color';
export type Container = 'repeat' | 'until' | 'if' | 'if_else';
/** Everything a mission can put in the palette. */
export type Command = Action | Sensor | Container;

/** Programs as data: used for starters, solutions and tests. */
export type Condition = { touching: true } | { distance: '<' | '>'; than: number } | { color: Color };
export type Stmt =
  | Action
  | { repeat: number; do: Stmt[] }
  | { until: Condition | null; do: Stmt[] }
  | { if: Condition | null; do: Stmt[]; else?: Stmt[] };
export type Program = Stmt[];

export type Build = Record<string, string>;

/** 0 north, 1 east, 2 south, 3 west */
export type Dir = 0 | 1 | 2 | 3;

export interface Snapshot {
  x: number;
  y: number;
  dir: Dir;
  /** null when the mission does not use a battery */
  battery: number | null;
  /** ids of the objects picked up by driving over them */
  collected: string[];
  /** ids of the items in the gripper, oldest first */
  held: string[];
  /** where moved items were put down */
  placed: Record<string, { x: number; y: number }>;
}

export type StopReason =
  | 'wall' | 'edge' | 'stuck' | 'battery' | 'nothing' | 'full' | 'emptyHands' | 'noSensor' | 'gap' | 'time' | 'hang' | 'error';
export type StepEvent = 'ok' | 'collect' | Exclude<StopReason, 'time' | 'hang' | 'error' | 'gap'>;

export interface Step {
  /** the block (or, later, line) that caused this step */
  source: string | null;
  command: Action | Sensor;
  before: Snapshot;
  after: Snapshot;
  event: StepEvent;
  /** object involved in the event, if any */
  object?: string;
  /** what a sensor reported */
  value?: number | boolean | string;
}

export interface Stars {
  goal: boolean;
  blocks: boolean;
  bonus: boolean;
}

export type FailReason =
  | StopReason | 'empty' | 'wentPast' | 'notThere' | 'notColor' | 'leftBehind' | 'wrongBin' | 'stillHolding' | 'wrongItem';

export interface RunResult {
  /** one timeline for each round that was run; the last one is where a failed program stopped */
  rounds: Step[][];
  passed: boolean;
  reason: FailReason | null;
  /** object the message should name, e.g. a toy left behind */
  object?: string;
  /** block being run when the program was stopped */
  source?: string | null;
  stars: Stars;
}

export interface RunRequest {
  mission: Mission;
  code: string;
  build: Build;
  blockCount: number;
}
