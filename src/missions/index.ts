import { freeSchema, missionSchema } from '../engine/missionSchema';
import type { Mission, Thing } from '../engine/types';
import type { Course } from '../engine/course';
import { COURSES, COURSE_SANDBOXES } from './courses';
import { load } from './load';

// Every JSON file in a world folder is picked up automatically.
const files = import.meta.glob<unknown>('./world[1-4]/*.json', { eager: true, import: 'default' });

export const MISSIONS: Mission[] = load(files, false, (d) => missionSchema.safeParse(d));
/** Worlds 1–4 use missions on squares; Worlds 5–8 use courses measured in centimeters. */
export type AnyMission = Mission | Course;
export const ALL: AnyMission[] = [...MISSIONS, ...COURSES];
export const WORLDS = [...new Set(ALL.map((m) => m.world))];
export const isCourse = (m: AnyMission): m is Course => 'arena' in m;

export interface Sandbox {
  mission: Mission;
  /** what the player can place on the floor */
  things: Omit<Thing, 'x' | 'y'>[];
}
/** Free Play uses the mission engine with no goal to check. */
export const SANDBOXES: Sandbox[] = load(files, true, (d) => freeSchema.safeParse(d)).map(({ things, ...free }) => ({
  things,
  mission: {
    ...free,
    type: 'free',
    skill: '',
    learned: '',
    success: [],
    stars: { maxBlocks: 12, bonus: { check: 'noCollisions' }, bonusText: '' },
    hints: ['', '', ''],
    referenceSolution: [],
    bonusSolution: [],
  },
}));

export const missionById = (id: string) => ALL.find((m) => m.id === id);
export const missionsInWorld = (world: number) => ALL.filter((m) => m.world === world);
/** The next mission in the same world. */
export const nextMission = (m: AnyMission) => ALL.find((n) => n.world === m.world && n.id > m.id);
export const sandboxFor = (world: number) => SANDBOXES.find((s) => s.mission.world === world);
export const courseSandboxFor = (world: number) => COURSE_SANDBOXES.find((s) => s.world === world);
export const hasSandbox = (world: number) => !!(sandboxFor(world) ?? courseSandboxFor(world));
