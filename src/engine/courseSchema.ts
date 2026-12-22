import { z } from 'zod';
import { COLORS } from './missionSchema';

// Worlds 5–8. Everything is measured in centimeters, seconds and degrees.
// Headings work like a compass: 0 is up, 90 is right. Turning right is positive.

export const COURSE_COMMANDS = [
  'drive_cm', 'turn_deg', 'pick_up', 'drop', 'distance', 'touching', 'color', 'light', 'heading', 'wait',
  'set_motors', 'encoder_left', 'encoder_right', 'log', 'scan',
] as const;
export const TOOLS = ['repeat', 'while', 'if', 'variables', 'functions', 'math', 'logic'] as const;

const cm = z.number().min(0).max(400);
const spot = { x: cm, y: cm };
const color = z.enum(COLORS);
const look = z.string().optional();

export const courseObject = z.discriminatedUnion('type', [
  /** x and y are the top left corner of walls, rough ground, pads and drop zones */
  z.strictObject({ type: z.literal('wall'), ...spot, w: cm, h: cm }),
  z.strictObject({ type: z.literal('rough'), ...spot, w: cm, h: cm }),
  z.strictObject({ type: z.literal('pad'), ...spot, w: cm, h: cm, color }),
  z.strictObject({ type: z.literal('dropzone'), ...spot, w: cm, h: cm }),
  /** x and y are the middle of everything else */
  z.strictObject({ type: z.literal('charger'), ...spot }),
  z.strictObject({ type: z.literal('sample'), ...spot, look }),
  z.strictObject({ type: z.literal('gear'), ...spot }),
  z.strictObject({ type: z.literal('item'), ...spot, look, color: color.optional() }),
]);

const check = z.discriminatedUnion('check', [
  z.strictObject({ check: z.literal('atCharger') }),
  z.strictObject({ check: z.literal('onColor'), color }),
  z.strictObject({ check: z.literal('collectedAll'), type: z.enum(['sample', 'gear']) }),
  /** every item lies in a drop zone */
  z.strictObject({ check: z.literal('delivered') }),
  z.strictObject({ check: z.literal('holdingAll') }),
  z.strictObject({ check: z.literal('batteryLeft'), min: z.number() }),
  z.strictObject({ check: z.literal('timeUnder'), seconds: z.number() }),
  z.strictObject({ check: z.literal('drivenUnder'), cm: z.number() }),
  /** at least this many values were sent to the graph with robot.log */
  z.strictObject({ check: z.literal('logged'), min: z.number() }),
  z.strictObject({ check: z.literal('always') }),
]);

/** Python source, one string per line. */
const python = z.array(z.string()).transform((lines) => lines.join('\n'));
const parts = z.record(z.string(), z.string());

const lines = z.array(z.array(z.tuple([z.number(), z.number()])).min(2));
const noise = z.strictObject({
  seed: z.number().int(),
  /** real strength of each motor; 1 is exactly as asked */
  left: z.number().default(1),
  right: z.number().default(1),
  /** typical error of distance, light and heading readings */
  sensor: z.number().default(0),
  /** typical error of drive_cm (fraction) and turn_deg (degrees) */
  drive: z.number().default(0),
  turn: z.number().default(0),
});

const scene = {
  start: z.strictObject({ ...spot, heading: z.number() }),
  objects: z.array(courseObject),
  /** dark tape on the floor, as lists of points */
  lines: lines.default([]),
  noise: noise.prefault({ seed: 1 }),
};
/** No defaults here: anything left out stays as it is in round 1. */
const round = z.strictObject({
  start: scene.start.optional(),
  objects: scene.objects.optional(),
  lines: lines.optional(),
  noise: noise.optional(),
});
const shared = {
  world: z.number().int().min(5).max(8),
  title: z.string().min(1),
  goal: z.string().min(1).max(110),
  goalPictures: z.array(z.string()).min(1),
  /** how the player writes the program */
  mode: z.enum(['blocks', 'python']),
  arena: z.strictObject({ width: z.number().max(400), height: z.number().max(400) }),
  ...scene,
  commands: z.array(z.enum(COURSE_COMMANDS)).min(1),
  tools: z.array(z.enum(TOOLS)).default([]),
  carries: z.number().int().min(1).default(1),
  /** simulated seconds allowed in each round */
  timeLimit: z.number().positive().default(60),
  starter: python.optional(),
};

const inside = (m: { arena: { width: number; height: number }; start: { x: number; y: number }; objects: z.infer<typeof courseObject>[] }, bad: (s: string) => void) => {
  const { width, height } = m.arena;
  if (m.start.x > width || m.start.y > height) bad('start is outside the arena');
  for (const o of m.objects) {
    const [w, h] = 'w' in o ? [o.w, o.h] : [0, 0];
    if (o.x + w > width || o.y + h > height) bad(`${o.type} at ${o.x},${o.y} is outside the arena`);
  }
};

export const courseSchema = z
  .strictObject({
    ...shared,
    id: z.string().regex(/^w[5-8]-(m[1-6]|free)$/),
    type: z.enum(['learn', 'practice', 'mix', 'fix', 'build', 'challenge', 'free']),
    skill: z.string().min(1),
    learned: z.string().min(1),
    /** changes for the other rounds; the same program must pass them all */
    moreRounds: z.array(round).optional(),
    success: z.array(check).min(1),
    /** maxBlocks counts blocks in block missions and lines in Python missions */
    stars: z.strictObject({ maxBlocks: z.number().int().positive(), bonus: check, bonusText: z.string() }),
    hints: z.array(z.string()).length(3),
    build: z
      .strictObject({
        battery: z.number().positive(),
        slots: z.array(z.strictObject({ id: z.string(), options: z.array(z.string()).min(2) })).min(1),
        solutions: z.array(z.strictObject({ build: parts, program: python })).min(2),
      })
      .optional(),
    referenceSolution: python,
    bonusSolution: python,
    bonusBuild: parts.optional(),
  })
  .superRefine((m, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: 'custom', message });
    inside(m, bad);
    for (const r of m.moreRounds ?? []) {
      // a missing part of a round means "same as round 1"
      inside({ arena: m.arena, start: r.start ?? m.start, objects: r.objects ?? m.objects }, bad);
    }
    if (!m.id.startsWith(`w${m.world}-`)) bad('id does not match world');
    if (m.type === 'fix' && !m.starter) bad('Fix the Bug needs a starter program');
    if (m.type === 'build' && !m.build) bad('Build Bay needs a build section');
  });

export const courseFreeSchema = z
  .strictObject({ ...shared, id: z.string().regex(/^w[5-8]-free$/) })
  .superRefine((m, ctx) => inside(m, (message) => ctx.addIssue({ code: 'custom', message })));
