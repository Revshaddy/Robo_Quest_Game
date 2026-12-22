import { ACTIONS } from '../../src/engine/missionSchema';
import { GridSim, StopRun, problemWith, startSnapshot } from '../../src/engine/sim';
import type { Action, Build, Check, Mission, Snapshot } from '../../src/engine/types';

/** Finds a shortest loop-free program for one round, by trying every possibility in order of length. */
export function shortest(m: Mission, build: Build, checks: Check[], limit = 45): Action[] | null {
  const key = (s: Snapshot) => JSON.stringify([s.x, s.y, s.dir, s.battery, [...s.collected].sort(), s.held, Object.entries(s.placed).sort()]);
  const bins = new Set(m.objects.filter((o) => o.type === 'bin').map((o) => `${o.x},${o.y}`));
  const actions = ACTIONS.filter((a) => m.commands.includes(a));
  let layer = [{ state: startSnapshot(m), program: [] as Action[] }];
  const seen = new Set([key(layer[0]!.state)]);
  while (layer.length && layer[0]!.program.length < limit) {
    const next: typeof layer = [];
    for (const { state, program } of layer) {
      for (const command of actions) {
        // Putting things down anywhere but a bin never helps in these missions.
        if (command === 'drop' && !bins.has(`${state.x},${state.y}`)) continue;
        const sim = new GridSim(m, build);
        sim.state = state;
        try {
          sim.run(command);
        } catch (e) {
          if (e instanceof StopRun) continue;
          throw e;
        }
        const k = key(sim.state);
        if (seen.has(k)) continue;
        seen.add(k);
        const p = [...program, command];
        if (checks.every((c) => !problemWith(c, m, sim.state, []))) return p;
        next.push({ state: sim.state, program: p });
      }
    }
    layer = next;
  }
  return null;
}
