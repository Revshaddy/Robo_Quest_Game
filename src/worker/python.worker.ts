/// <reference lib="webworker" />
import { runCourse, type CourseRequest, type Execute } from '../engine/course';
import { createPython } from '../python/host';
import { lockdown } from './lockdown';

// Runs real Python. The first message says where Python's files are on this site.
let post = self.postMessage.bind(self);
let python: Execute | undefined;

self.onmessage = async (e: MessageEvent<{ files: string } | { id: number; request: CourseRequest }>) => {
  if ('files' in e.data) {
    const { files } = e.data;
    try {
      const { loadPyodide } = await import(/* @vite-ignore */ `${files}pyodide.mjs`);
      // "jsglobals" is what Python code would find in its "js" module: nothing.
      python = createPython(await loadPyodide({ indexURL: files, jsglobals: {}, stdout: () => {}, stderr: () => {} }));
      post = lockdown();
      post({ ready: true });
    } catch (error) {
      post({ broken: String(error) });
    }
    return;
  }
  try {
    post({ id: e.data.id, result: runCourse(e.data.request, python!) });
  } catch {
    post({ id: e.data.id, result: null }); // Python itself broke, for example by running out of memory
  }
};
