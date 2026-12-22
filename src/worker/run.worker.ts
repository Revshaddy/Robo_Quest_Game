/// <reference lib="webworker" />
import { executeBlocks, runCourse, type CourseRequest } from '../engine/course';
import { runProgram } from '../engine/sim';
import type { RunRequest } from '../engine/types';
import { lockdown } from './lockdown';

// Runs JavaScript made from blocks, for every world that has blocks.
const post = lockdown();
self.onmessage = (e: MessageEvent<{ id: number; request: RunRequest | CourseRequest }>) => {
  const { id, request } = e.data;
  post({ id, result: 'course' in request ? runCourse(request, executeBlocks) : runProgram(request) });
};
post({ ready: true });
