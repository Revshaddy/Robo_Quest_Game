import { ALL, missionsInWorld, WORLDS, type AnyMission } from '../missions';
import { t } from '../i18n';
import { progressOf, starCount, type Saved } from './progress';

export interface Reward {
  id: string;
  /** total stars needed */
  stars: number;
}
export const COLORS: Reward[] = [
  { id: 'own', stars: 0 }, { id: 'teal', stars: 3 }, { id: 'orange', stars: 9 }, { id: 'blue', stars: 18 },
  { id: 'amber', stars: 30 }, { id: 'green', stars: 42 }, { id: 'pink', stars: 54 },
];
export const EXTRAS: Reward[] = [
  { id: 'none', stars: 0 }, { id: 'bow', stars: 6 }, { id: 'flower', stars: 14 }, { id: 'cap', stars: 24 },
  { id: 'party', stars: 36 }, { id: 'crown', stars: 60 },
  { id: 'antenna', stars: 78 }, { id: 'crest', stars: 100 },
];

export const totalStars = (s: Saved) => ALL.reduce((n, m) => n + starCount(progressOf(s, m.id).stars), 0);
export const worldStars = (s: Saved, world: number) => missionsInWorld(world).reduce((n, m) => n + starCount(progressOf(s, m.id).stars), 0);
const done = (s: Saved, m: AnyMission) => progressOf(s, m.id).stars.goal;
export const worldDone = (s: Saved, world: number) => missionsInWorld(world).every((m) => done(s, m));

export interface Badge {
  id: string;
  /** picture in the middle of the medal */
  sprite: string;
  how: string;
  earned: (s: Saved) => boolean;
}
const count = (s: Saved, type: AnyMission['type']) => ALL.filter((m) => m.type === type && done(s, m)).length;
const firstThree = (world: number) => (s: Saved) => missionsInWorld(world).slice(0, 3).every((m) => done(s, m));

/** Badges are worked out from progress, so they can never disagree with it. */
export const BADGES: Badge[] = [
  ...WORLDS.map((w) => ({ id: `finish${w}`, sprite: `robot${w}`, how: t('how.finish', { world: t(`world.${w}.name`) }), earned: (s: Saved) => worldDone(s, w) })),
  { id: 'loops', sprite: 'loop', how: t('how.loops'), earned: firstThree(2) },
  { id: 'sensors', sprite: 'distanceSensor', how: t('how.sensors'), earned: firstThree(3) },
  { id: 'python', sprite: 'python', how: t('how.python'), earned: (s) => ALL.some((m) => 'mode' in m && m.mode === 'python' && done(s, m)) },
  { id: 'control', sprite: 'motor', how: t('how.control'), earned: firstThree(7) },
  { id: 'bugs', sprite: 'wrench', how: t('how.bugs'), earned: (s) => count(s, 'fix') >= 3 },
  { id: 'inventor', sprite: 'wheels', how: t('how.inventor'), earned: (s) => count(s, 'build') >= 3 },
  ...WORLDS.map((w) => ({ id: `gold${w}`, sprite: 'gear', how: t('how.gold', { world: t(`world.${w}.name`) }), earned: (s: Saved) => worldStars(s, w) === missionsInWorld(w).length * 3 })),
];

/** What a player has gained between two saved states. */
export function gained(before: Saved, after: Saved) {
  const [a, b] = [totalStars(before), totalStars(after)];
  const fresh = (list: Reward[]) => list.filter((r) => r.stars > a && r.stars <= b).map((r) => r.id);
  return { badges: BADGES.filter((x) => !x.earned(before) && x.earned(after)), looks: [...fresh(COLORS), ...fresh(EXTRAS)] };
}
