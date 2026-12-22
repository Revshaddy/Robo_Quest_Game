import { z } from 'zod';
import type { Program, Stmt } from './types';

const cell = { x: z.number().int().min(0), y: z.number().int().min(0) };

export const ACTIONS = ['forward', 'back', 'turn_left', 'turn_right', 'pick_up', 'drop'] as const;
export const SENSORS = ['touching', 'distance', 'color'] as const;
export const CONTAINERS = ['repeat', 'until', 'if', 'if_else'] as const;
export const COLORS = ['red', 'blue', 'green'] as const;
export const REPEAT_MAX = 10;

const color = z.enum(COLORS);
const condition = z.union([
  z.strictObject({ touching: z.literal(true) }),
  z.strictObject({ distance: z.enum(['<', '>']), than: z.number().int().min(0).max(9) }),
  z.strictObject({ color }),
]);
const program: z.ZodType<Program> = z.lazy(() => z.array(stmt));
const stmt: z.ZodType<Stmt> = z.union([
  z.enum(ACTIONS),
  z.strictObject({ repeat: z.number().int().min(2).max(REPEAT_MAX), do: program }),
  z.strictObject({ until: condition.nullable(), do: program }),
  z.strictObject({ if: condition.nullable(), do: program, else: program.optional() }),
]);

const check = z.discriminatedUnion('check', [
  /** the robot finishes on this square */
  z.strictObject({ check: z.literal('robotAt'), ...cell }),
  /** the robot finishes on a charger, wherever it is in this round */
  z.strictObject({ check: z.literal('atCharger') }),
  /** the robot finishes on a floor pad of this color */
  z.strictObject({ check: z.literal('onColor'), color }),
  /** every object of this type was driven over */
  z.strictObject({ check: z.literal('collectedAll'), type: z.enum(['toy', 'gear']) }),
  /** every item is in a bin that takes it */
  z.strictObject({ check: z.literal('delivered') }),
  /** the robot carries every item of this color and nothing else */
  z.strictObject({ check: z.literal('holding'), color }),
  z.strictObject({ check: z.literal('batteryLeft'), min: z.number().int() }),
  z.strictObject({ check: z.literal('noCollisions') }),
]);

const object = z.strictObject({
  type: z.enum(['charger', 'wall', 'bumps', 'toy', 'gear', 'item', 'bin', 'pad']),
  /** picture to use; see src/render/things.ts */
  look: z.string().optional(),
  /** items, bins and pads. A bin without a color takes anything */
  color: color.optional(),
  ...cell,
});
const objects = z.array(object);

const parts = z.record(z.string(), z.string());
const build = z.strictObject({
  battery: z.number().int().positive(),
  slots: z.array(z.strictObject({ id: z.string(), options: z.array(z.string()).min(2) })).min(1),
  /** At least two different builds must be able to pass. */
  solutions: z.array(z.strictObject({ build: parts, program })).min(2),
});

const shared = {
  world: z.number().int().min(1).max(8),
  title: z.string().min(1),
  goal: z.string().min(1).max(90),
  /** small pictures shown beside the goal, in order */
  goalPictures: z.array(z.string()).min(1),
  grid: z.strictObject({ width: z.number().int().min(2).max(10), height: z.number().int().min(2).max(10) }),
  start: z.strictObject({ ...cell, facing: z.enum(['north', 'east', 'south', 'west']) }),
  objects,
  commands: z.array(z.enum([...ACTIONS, ...CONTAINERS, ...SENSORS])).min(1),
  /** things the robot can carry when there is no Build Bay choice */
  carries: z.number().int().min(1).default(1),
  /** simulated steps allowed in each round before the run is stopped */
  timeLimit: z.number().int().positive().default(200),
};

type Spot = { type: string; x: number; y: number };
function placement(m: { grid: { width: number; height: number }; start: { x: number; y: number }; objects: Spot[] }, bad: (s: string) => void) {
  const inside = (p: { x: number; y: number }) => p.x < m.grid.width && p.y < m.grid.height;
  if (!inside(m.start)) bad('start is outside the grid');
  const seen = new Set<string>();
  for (const o of m.objects) {
    const key = `${o.x},${o.y}`;
    if (!inside(o)) bad(`${o.type} at ${key} is outside the grid`);
    if (seen.has(key)) bad(`two objects share square ${key}`);
    seen.add(key);
    if (o.type === 'wall' && o.x === m.start.x && o.y === m.start.y) bad('robot starts inside a wall');
  }
}

export const missionSchema = z
  .strictObject({
    ...shared,
    id: z.string().regex(/^w[1-8]-(m[1-6]|free)$/),
    type: z.enum(['learn', 'practice', 'mix', 'fix', 'build', 'challenge', 'free']),
    skill: z.string().min(1),
    /** one sentence shown and read aloud on success */
    learned: z.string().min(1),
    /** other layouts the same program must also pass */
    moreRounds: z.array(objects).optional(),
    success: z.array(check).min(1),
    stars: z.strictObject({ maxBlocks: z.number().int().positive(), bonus: check, bonusText: z.string() }),
    hints: z.array(z.string()).length(3),
    /** program the player begins with; used by Fix the Bug */
    starter: program.optional(),
    /** show the pointing hand and, on a straight road, numbered squares */
    guided: z.boolean().optional(),
    build: build.optional(),
    referenceSolution: program,
    /** proves that the bonus star can be earned */
    bonusSolution: program,
    bonusBuild: parts.optional(),
  })
  .superRefine((m, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: 'custom', message });
    for (const o of [m.objects, ...(m.moreRounds ?? [])]) placement({ ...m, objects: o }, bad);
    if (!m.id.startsWith(`w${m.world}-`)) bad('id does not match world');
    if (m.type === 'fix' && !m.starter) bad('Fix the Bug needs a starter program');
    if (m.type === 'build' && !m.build) bad('Build Bay needs a build section');
  });

/** Free Play sandboxes: a floor and a set of blocks, with no goal. */
export const freeSchema = z
  .strictObject({ ...shared, id: z.string().regex(/^w[1-8]-free$/), things: objects.element.omit({ x: true, y: true }).array().min(1) })
  .superRefine((m, ctx) => placement(m, (message) => ctx.addIssue({ code: 'custom', message })));
