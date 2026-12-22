import type { CourseRequest, CourseResult } from '../engine/course';
import type { RunRequest, RunResult } from '../engine/types';
import { createRunner, type Trouble } from './runner';

const create = () => new Worker(new URL('./run.worker.ts', import.meta.url), { type: 'module' });
const blocks = createRunner<RunRequest | CourseRequest, RunResult | CourseResult>({ create, limit: 2000, startLimit: 20_000 });
export const { warmUp } = blocks;

export const troubled = (reason: Trouble) => ({ rounds: [], passed: false, reason, source: null, printed: [], stars: { goal: false, blocks: false, bonus: false } });

export async function run(request: RunRequest): Promise<RunResult> {
  const r = await blocks.run(request);
  return typeof r === 'string' ? { rounds: [], passed: false, reason: r, stars: { goal: false, blocks: false, bonus: false } } : (r as RunResult);
}
export async function runBlocks(request: CourseRequest): Promise<CourseResult> {
  const r = await blocks.run(request);
  return typeof r === 'string' ? troubled(r) : (r as CourseResult);
}
