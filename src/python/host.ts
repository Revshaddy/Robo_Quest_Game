import type { PyodideAPI } from 'pyodide';
import { PlayerError, type Execute } from '../engine/course';
import { StopRun } from '../engine/sim';
import harness from './harness.py?raw';

/** Prepares Python once and returns a function that runs player programs in it. Works in a worker and in tests. */
export function createPython(pyodide: PyodideAPI): Execute {
  const env = pyodide.toPy({});
  pyodide.runPython(harness, { globals: env, filename: 'harness.py' });
  const runPlayer = env.get('run_player');
  return (code, sim) => {
    let crash: unknown;
    const call = (name: string, line: number | null, args: string) => {
      sim.source = line;
      try {
        return JSON.stringify(sim.call(name, JSON.parse(args)) ?? null);
      } catch (e) {
        if (!(e instanceof StopRun)) crash = e;
        return '\0stop';
      }
    };
    const r = JSON.parse(runPlayer(code, call, JSON.stringify(sim.commands)));
    if (crash) throw crash;
    if (r.hang) throw new StopRun('hang');
    if (r.error) throw new PlayerError(r.error, r.printed);
    if (r.stop) throw new StopRun('error'); // the simulator already knows the real reason
    return r.printed;
  };
}
