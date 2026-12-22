import { CLASS_KEY, CLASS_URL } from './config';

/** `offline`: no answer came. `refused`: the server answered with an error. */
export class ClassError extends Error {
  constructor(public kind: 'offline' | 'refused', public status = 0, public code = '') {
    super(`${kind} ${status} ${code}`);
  }
}

export async function send(path: string, body: unknown, { token, keepalive }: { token?: string; keepalive?: boolean } = {}): Promise<any> {
  let r: Response;
  let text: string;
  try {
    r = await fetch(CLASS_URL + path, {
      method: 'POST',
      headers: { apikey: CLASS_KEY, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive,
    });
    text = await r.text();
  } catch {
    throw new ClassError('offline');
  }
  let answer: any = null;
  try {
    answer = text ? JSON.parse(text) : null;
  } catch {
    throw new ClassError('offline', r.status); // a page from a school filter, not an answer from the server
  }
  if (!r.ok) throw new ClassError(r.status >= 500 ? 'offline' : 'refused', r.status, answer?.error_code ?? answer?.code ?? '');
  return answer;
}
export const rpc = (name: string, args: Record<string, unknown> = {}, options?: { token?: string; keepalive?: boolean }) => send(`/rest/v1/rpc/quest_${name}`, args, options);
