import { useSyncExternalStore } from 'react';
import { changedMissions, getSaved, mergeFromClass, onSaved, playAs, setOpenWorlds, type MissionProgress } from '../store/progress';
import { rpc } from './api';
import { worldsFor, type Band } from './names';

/**
 * Progress is always saved on the device first. This sends it to the class afterwards, and tries again
 * until it arrives. Nothing here can stop a mission in progress.
 */
export interface Session {
  token: string;
  code: string;
  nickname: string;
  band: Band;
  /** ids of missions whose latest state has not reached the class yet */
  unsent: string[];
  /** ended: the teacher reset the secret or removed the student */
  state: 'saved' | 'waiting' | 'closed' | 'ended';
}
const KEY = 'robot-quest-class';

function load(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return s && typeof s.token === 'string' && Array.isArray(s.unsent) ? s : null;
  } catch {
    return null;
  }
}
let session = load();
const listeners = new Set<() => void>();
function set(next: Session | null) {
  session = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked: the student stays signed in until the page closes.
  }
  listeners.forEach((l) => l());
}
export const getSession = () => session;
export const useSession = () =>
  useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, getSession);

const toServer = ({ stars, attempts, failStreak, at = 0, ...work }: MissionProgress) => ({ stars, attempts, failStreak, at, work });
const fromServer = ({ work, ...m }: MissionProgress & { work: Partial<MissionProgress> }): MissionProgress => ({ ...work, ...m });

let timer = 0;
let busy: Promise<void> | null = null;
let full = true;
let failures = 0;
const later = (ms: number) => {
  clearTimeout(timer);
  timer = window.setTimeout(() => void sync(), ms);
};

async function run(keepalive: boolean) {
  const mine = session!;
  const saved = getSaved().missions;
  const ids = mine.unsent.filter((id) => saved[id]);
  const all = full && !keepalive;
  try {
    const answer = await rpc('sync', { p_token: mine.token, p_changes: Object.fromEntries(ids.map((id) => [id, toServer(saved[id]!)])), p_all: all }, { keepalive });
    if (session?.token !== mine.token) return; // someone else signed in meanwhile
    failures = 0;
    if (answer.status !== 'ok') {
      set({ ...session, state: answer.status === 'closed' ? 'closed' : 'ended' });
      return;
    }
    if (all) {
      full = false;
      mergeFromClass(Object.fromEntries(Object.entries(answer.missions as Record<string, any>).map(([id, m]) => [id, fromServer(m)])));
    }
    setOpenWorlds([...worldsFor(answer.band), ...answer.unlocked]);
    // Anything changed while this was on its way stays on the list.
    const now = getSaved().missions;
    const unsent = session.unsent.filter((id) => now[id] && !(ids.includes(id) && now[id]!.at === saved[id]!.at));
    set({ ...session, band: answer.band, unsent, state: unsent.length ? 'waiting' : 'saved' });
  } catch {
    failures++;
    if (session?.token === mine.token && session.unsent.length) set({ ...session, state: 'waiting' });
  }
  later(session?.unsent.length || full ? Math.min(60_000, 4000 * 2 ** failures) : 60_000);
}

/** Sends what is waiting. Also learns about worlds the teacher has opened. */
export async function sync(keepalive = false): Promise<void> {
  if (!session || session.state === 'ended') return;
  if (busy) return keepalive ? undefined : busy;
  busy = run(keepalive).finally(() => (busy = null));
  return busy;
}

/** Called once when the page opens. */
export function startSync() {
  if (session) playAs(session.nickname);
  onSaved(() => {
    if (!session) return;
    const ids = changedMissions();
    if (!ids.length) return;
    set({ ...session, unsent: [...new Set([...session.unsent, ...ids])], state: session.state === 'saved' ? 'waiting' : session.state });
    if (session.state === 'waiting') later(3000);
  });
  addEventListener('online', () => later(500));
  document.addEventListener('visibilitychange', () => {
    if (!session) return;
    if (document.visibilityState === 'visible') later(300);
    else if (session.unsent.length) void sync(true);
  });
  void sync();
}

/** After joining or returning. Progress still waiting for this same student is kept and sent. */
export async function signedIn(next: { token: string; code: string; nickname: string; band: Band }) {
  const same = session?.nickname === next.nickname && session.code === next.code;
  const unsent = same ? session!.unsent : [];
  if (!same) playAs(next.nickname, true);
  set({ ...next, unsent, state: 'waiting' });
  setOpenWorlds(worldsFor(next.band));
  full = true;
  failures = 0;
  await sync();
}

/** Tries to send everything first. Answers false if something is still waiting, so the player can decide. */
export async function leave(anyway = false): Promise<boolean> {
  if (!session) return true;
  if (!anyway) {
    await busy;
    if (session.unsent.length) await sync();
    if (session.unsent.length) return false;
  }
  clearTimeout(timer);
  const { token } = session;
  set(null);
  playAs(null);
  rpc('leave', { p_token: token }).catch(() => {}); // the token also ends by itself
  return true;
}
