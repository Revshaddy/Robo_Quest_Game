/** The emailed link comes back as #access_token=… or #error=…. This keeps it, and takes it out of the address bar. */
export const TEACHER_KEY = 'robot-quest-teacher';
export let linkProblem = false;

export function catchTeacherLink(): boolean {
  if (!/^#(access_token|error)=|^#.*&(access_token|error)=/.test(location.hash)) return false;
  const p = new URLSearchParams(location.hash.slice(1));
  const token = p.get('access_token');
  const refresh = p.get('refresh_token');
  if (token && refresh) {
    try {
      localStorage.setItem(TEACHER_KEY, JSON.stringify({ token, refresh, until: Date.now() + Number(p.get('expires_in') ?? 3600) * 1000 }));
    } catch {
      linkProblem = true;
    }
  } else linkProblem = true;
  history.replaceState(null, '', `${location.pathname}#teacher`);
  return true;
}
