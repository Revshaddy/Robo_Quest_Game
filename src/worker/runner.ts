export type Trouble = 'hang' | 'error';
interface Options {
  create: () => Worker;
  /** longest real time for one run; an endless loop is ended after this */
  limit: number;
  startLimit: number;
}

/** Runs player code in a worker that can be thrown away at any moment. */
export function createRunner<Request, Result>({ create, limit, startLimit }: Options) {
  let worker: Worker | null = null;
  let ready: Promise<void> | null = null;
  let nextId = 1;

  function end() {
    worker?.terminate();
    worker = null;
    ready = null;
  }
  function start(): Promise<void> {
    if (worker && ready) return ready;
    const w = create();
    worker = w;
    ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('worker start timed out')), startLimit);
      w.addEventListener('message', function first(e) {
        clearTimeout(timer);
        w.removeEventListener('message', first);
        if (e.data.broken) reject(new Error(e.data.broken));
        else resolve();
      });
      w.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new Error('worker failed'));
      });
    });
    return ready;
  }
  /** Loads the worker early, so the first Run is quick. Resolves to false if it cannot start. */
  const warmUp = async () => {
    const mine = start();
    try {
      await mine;
      return true;
    } catch (e) {
      console.warn(e);
      if (ready === mine) end(); // someone else may already have started a new one
      return false;
    }
  };

  /** Always resolves, whatever the player's code does. */
  async function run(request: Request): Promise<Result | Trouble> {
    if (!(await warmUp())) return 'error';
    const w = worker!;
    const id = nextId++;
    return new Promise((resolve) => {
      const finish = (r: Result | Trouble) => {
        clearTimeout(timer);
        w.removeEventListener('message', onMessage);
        if (typeof r === 'string') {
          end();
          void warmUp();
        }
        resolve(r);
      };
      const onMessage = (e: MessageEvent) => {
        if (e.data.id === id) finish(e.data.result ?? 'error');
      };
      const timer = setTimeout(() => finish('hang'), limit);
      w.addEventListener('message', onMessage);
      w.postMessage({ id, request });
    });
  }
  return { warmUp, run };
}
