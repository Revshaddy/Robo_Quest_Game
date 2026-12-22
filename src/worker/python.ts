import type { CourseRequest, CourseResult } from '../engine/course';
import { troubled } from './client';
import { createRunner } from './runner';

// Imported only by missions that use Python, so other players never download it.
const python = createRunner<CourseRequest, CourseResult>({
  create() {
    const w = new Worker(new URL('./python.worker.ts', import.meta.url), { type: 'module' });
    w.postMessage({ files: new URL('./pyodide/', document.baseURI).href });
    return w;
  },
  limit: 6000,
  startLimit: 90_000, // the first visit downloads about 13 MB
});
/** Downloads can fail, so this tries twice. */
export const warmUpPython = async () => (await python.warmUp()) || python.warmUp();
/** Resolves to null when Python cannot start at all. */
export async function runPython(request: CourseRequest): Promise<CourseResult | null> {
  if (!(await warmUpPython())) return null;
  const r = await python.run(request);
  return typeof r === 'string' ? troubled(r) : r;
}
