import en from './en.json';
import type { AnyMission } from '../missions';

// To add a language: copy en.json, translate it, and choose it here.
// Mission text can be overridden with keys such as "w1-m1.title".
const messages: Record<string, string> = en;
export const language = 'en';

export function t(key: string, values: Record<string, string | number> = {}): string {
  const text = messages[key];
  if (text === undefined) {
    if (import.meta.env.DEV) console.error(`Missing text: ${key}`);
    return key;
  }
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''));
}

type TextField = 'title' | 'goal' | 'learned' | 'skill';
export const missionText = (m: AnyMission, field: TextField) => messages[`${m.id}.${field}`] ?? m[field];
export const missionHint = (m: AnyMission, i: number) => messages[`${m.id}.hint${i + 1}`] ?? m.hints[i]!;
export const bonusText = (m: AnyMission) => messages[`${m.id}.bonus`] ?? m.stars.bonusText;
