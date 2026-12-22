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
}

const KEY = 'robot-quest';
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
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw?.version === 1) return { ...base, look: { ...base.look, ...raw.look }, missions: raw.missions ?? {}, settings: { ...base.settings, ...raw.settings } };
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
    localStorage.setItem(KEY, JSON.stringify(data));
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
  update({ missions: { ...data.missions, [id]: { ...progressOf(data, id), ...change } } });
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
  if (first && STARTING_WORLDS.includes(ALL[i]!.world)) return true;
  return progressOf(s, ALL[i - 1]!.id).stars.goal;
}

export const starCount = (s: Stars) => Number(s.goal) + Number(s.blocks) + Number(s.bonus);
