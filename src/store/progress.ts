import { useSyncExternalStore } from 'react';
import type { CourseThing } from '../engine/course';
import type { Build, Stars, Thing } from '../engine/types';
import { ALL } from '../missions';

/** Worlds a player may begin with: the first world of each age band. */
const STARTING_WORLDS = [1, 3, 5, 7];

export interface MissionProgress {
  stars: Stars;
  attempts: number;
  failStreak: number;
  program?: Record<string, unknown>;
  /** Python text, in missions that are written rather than built */
  code?: string;
  build?: Build;
  /** Free Play only: what the player placed on the floor */
  objects?: Thing[];
  course?: CourseThing[];
  /** when this last changed, to find the newest copy when two devices are used */
  at?: number;
}
export interface Settings {
  voice: boolean;
  effects: boolean;
  music: boolean;
  lessMotion: boolean;
  unlockAll: boolean;
}
export interface Look {
  color: string;
  extra: string;
}
export interface Saved {
  version: 1;
  look: Look;
  settings: Settings;
  missions: Record<string, MissionProgress>;
  /** worlds that are open from the start; set for students in a class */
  open?: number[];
}

const KEY = 'robot-quest';
/** A student in a class has a separate record, so "Try It" progress on a shared device stays apart. */
const CLASS_KEY = 'robot-quest-student';
let key = KEY;
const NO_STARS: Stars = { goal: false, blocks: false, bonus: false };
const fresh = (): Saved => ({
  version: 1,
  look: { color: 'own', extra: 'none' },
  settings: {
    voice: true,
    effects: true,
    music: true,
    lessMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
    unlockAll: false,
  },
  missions: {},
});

function load(): Saved {
  const base = fresh();
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (raw?.version === 1) return { ...base, look: { ...base.look, ...raw.look }, missions: raw.missions ?? {}, settings: { ...base.settings, ...raw.settings }, open: raw.open };
  } catch {
    // Storage is blocked or damaged: play on without it.
  }
  return base;
}

let data = load();
const listeners = new Set<() => void>();

function update(change: Partial<Saved>) {
  data = { ...data, ...change };
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Storage is full or blocked: progress lasts until the page closes.
  }
  listeners.forEach((l) => l());
}

export const getSaved = () => data;
export const useSaved = () =>
  useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, getSaved);

export const progressOf = (s: Saved, id: string): MissionProgress => s.missions[id] ?? { stars: NO_STARS, attempts: 0, failStreak: 0 };

export function saveMission(id: string, change: Partial<MissionProgress>) {
  changed.add(id);
  update({ missions: { ...data.missions, [id]: { ...progressOf(data, id), ...change, at: Date.now() } } });
}

const changed = new Set<string>();
/** Missions saved since the last call. */
export function changedMissions() {
  const ids = [...changed];
  changed.clear();
  return ids;
}
export const onSaved = (l: () => void) => void listeners.add(l);

/** Switches between a student in a class and "Try It". `clear` starts the student's record anew. */
export function playAs(student: string | null, clear = false) {
  changed.clear();
  const { settings } = data;
  key = student ? CLASS_KEY : KEY;
  if (!student || clear) {
    try {
      localStorage.removeItem(CLASS_KEY);
    } catch {
      // Storage is blocked.
    }
  }
  data = load();
  // Sound and motion choices belong to the device. A teacher opens worlds for students.
  update({ settings: { ...(student && !clear ? data.settings : settings), unlockAll: student ? false : data.settings.unlockAll } });
}
export const setOpenWorlds = (open: number[]) => {
  if (String(open) !== String(data.open)) update({ open });
};

/** Joins what the class has with what is on this device: stars add up, and the newest work wins. */
export function mergeFromClass(theirs: Record<string, MissionProgress>) {
  const missions = { ...data.missions };
  for (const [id, their] of Object.entries(theirs)) {
    const mine = missions[id];
    const [newer, older] = mine && (mine.at ?? 0) > (their.at ?? 0) ? [mine, their] : [their, mine ?? their];
    missions[id] = {
      ...newer,
      attempts: Math.max(newer.attempts, older.attempts),
      stars: { goal: newer.stars.goal || older.stars.goal, blocks: newer.stars.blocks || older.stars.blocks, bonus: newer.stars.bonus || older.stars.bonus },
    };
  }
  update({ missions });
}

/** Stars add up across attempts; they are never taken away. */
export function recordRun(id: string, r: { passed: boolean; stars: Stars }) {
  const p = progressOf(data, id);
  saveMission(id, {
    attempts: p.attempts + 1,
    failStreak: r.passed ? 0 : p.failStreak + 1,
    stars: {
      goal: p.stars.goal || r.stars.goal,
      blocks: p.stars.blocks || r.stars.blocks,
      bonus: p.stars.bonus || r.stars.bonus,
    },
  });
}

export const setSettings = (change: Partial<Settings>) => update({ settings: { ...data.settings, ...change } });
export const setLook = (change: Partial<Look>) => update({ look: { ...data.look, ...change } });
export const eraseProgress = () => update({ missions: {}, look: fresh().look });

export function isOpen(s: Saved, id: string): boolean {
  if (s.settings.unlockAll) return true;
  const i = ALL.findIndex((m) => m.id === id);
  if (i < 0) return false;
  if (progressOf(s, id).stars.goal) return true;
  const first = ALL[i - 1]?.world !== ALL[i]!.world;
  if (first && (s.open ?? STARTING_WORLDS).includes(ALL[i]!.world)) return true;
  return progressOf(s, ALL[i - 1]!.id).stars.goal;
}

export const starCount = (s: Stars) => Number(s.goal) + Number(s.blocks) + Number(s.bonus);
