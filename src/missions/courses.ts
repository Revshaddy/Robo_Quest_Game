import type { Course } from '../engine/course';
import { courseFreeSchema, courseSchema } from '../engine/courseSchema';
import { load } from './load';

const files = import.meta.glob<unknown>('./world[5-8]/*.json', { eager: true, import: 'default' });

export const COURSES: Course[] = load(files, false, (d) => courseSchema.safeParse(d));
/** Free Play in Worlds 5–8: the same simulator with no goal to check. */
export const COURSE_SANDBOXES: Course[] = load(files, true, (d) => courseFreeSchema.safeParse(d)).map((free) => ({
  ...free,
  type: 'free',
  skill: '',
  learned: '',
  success: [],
  stars: { maxBlocks: 99, bonus: { check: 'always' }, bonusText: '' },
  hints: ['', '', ''],
  referenceSolution: '',
  bonusSolution: '',
}));
