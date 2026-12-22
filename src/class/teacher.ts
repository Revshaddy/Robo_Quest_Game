import type { MissionProgress } from '../store/progress';
import { ClassError, rpc, send } from './api';
import { TEACHER_KEY } from './link';
import type { Band } from './names';

interface Tokens { token: string; refresh: string; until: number }
export interface ClassInfo { id: string; name: string; code: string; band: Band; closed: boolean; lastActivity: string; students: number }
export interface Student { id: string; nickname: string; unlocked: number[]; lastActivity: string; missions: Record<string, Pick<MissionProgress, 'stars' | 'attempts' | 'failStreak'>> }
export type ClassView = Omit<ClassInfo, 'students'> & { students: Student[] };

function read(): Tokens | null {
  try {
    const t = JSON.parse(localStorage.getItem(TEACHER_KEY) ?? 'null');
    return typeof t?.token === 'string' && typeof t.refresh === 'string' ? t : null;
  } catch {
    return null;
  }
}
export const hasTeacher = () => !!read();
const forget = () => localStorage.removeItem(TEACHER_KEY);

/** Emails a sign-in link that leads back to this site. */
export const emailLink = (email: string) => send(`/auth/v1/otp?redirect_to=${encodeURIComponent(location.origin + location.pathname)}`, { email, create_user: true });

let refreshing: Promise<string> | null = null;
async function token(): Promise<string> {
  const t = read();
  if (!t) throw new ClassError('refused', 401);
  if (t.until - Date.now() > 60_000) return t.token;
  refreshing ??= send('/auth/v1/token?grant_type=refresh_token', { refresh_token: t.refresh })
    .then((a) => {
      localStorage.setItem(TEACHER_KEY, JSON.stringify({ token: a.access_token, refresh: a.refresh_token, until: Date.now() + a.expires_in * 1000 }));
      return a.access_token as string;
    })
    .catch((e: ClassError) => {
      if (e.kind === 'refused') forget();
      throw e.kind === 'refused' ? new ClassError('refused', 401) : e;
    })
    .finally(() => (refreshing = null));
  return refreshing;
}
async function ask<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  try {
    return await rpc(name, args, { token: await token() });
  } catch (e) {
    if (e instanceof ClassError && e.status === 401) forget();
    throw e;
  }
}
export async function signOut() {
  const t = read();
  forget();
  if (t) await send('/auth/v1/logout?scope=local', {}, { token: t.token }).catch(() => {});
}

export const home = () => ask<{ approved: boolean; classes?: ClassInfo[] }>('teacher_home');
export const createClass = (p_name: string, p_band: Band) => ask<string>('create_class', { p_name, p_band });
export const viewClass = (p_class: string) => ask<ClassView | null>('class', { p_class });
export const studentWork = (p_student: string, p_mission: string) => ask<Partial<MissionProgress> | null>('student_work', { p_student, p_mission });
export const unlock = (p_student: string, p_worlds: number[]) => ask<boolean>('unlock', { p_student, p_worlds });
export const resetSecret = (p_student: string) => ask<boolean>('reset_secret', { p_student });
export const removeStudent = (p_student: string) => ask<boolean>('remove_student', { p_student });
export const setClosed = (p_class: string, p_closed: boolean) => ask<boolean>('set_closed', { p_class, p_closed });
export const deleteClass = (p_class: string) => ask<boolean>('delete_class', { p_class });
