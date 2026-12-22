import * as Blockly from 'blockly/core';
import { describe, expect, test } from 'vitest';
import { compile, flatten, toWorkspace } from '../../src/blocks/blocks';
import { missionSchema } from '../../src/engine/missionSchema';
import { PARTS } from '../../src/engine/parts';
import { defaultBuild, runProgram } from '../../src/engine/sim';
import type { Build, Mission, Program } from '../../src/engine/types';
import { MISSIONS, missionsInWorld, SANDBOXES, WORLDS } from '../../src/missions';
import { shortest } from './solver';

/** Program → real Blockly blocks → generated JavaScript → simulator: the same path a player's program takes. */
function play(m: Mission, program: Program, build: Build = defaultBuild(m)) {
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(toWorkspace(program), ws);
  const c = compile(ws);
  ws.dispose();
  expect(c.program).toEqual(program);
  expect(c.loose).toBe(0);
  return runProgram({ mission: m, code: c.code, build, blockCount: c.count });
}
const find = (id: string) => MISSIONS.find((m) => m.id === id)!;

test('every world has the six mission types in order, and a sandbox', () => {
  expect(WORLDS).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  for (const w of [1, 2, 3, 4]) {
    expect(missionsInWorld(w).map((m) => m.type)).toEqual(['learn', 'practice', 'mix', 'fix', 'build', 'challenge']);
    expect(SANDBOXES.filter((s) => s.mission.world === w)).toHaveLength(1);
  }
});

describe.each(MISSIONS.map((m) => [m.id, m] as const))('%s', (_, m) => {
  const allPrograms = [m.referenceSolution, m.bonusSolution, ...(m.starter ? [m.starter] : []), ...(m.build?.solutions.map((s) => s.program) ?? [])];

  test('reference solution passes every round', () => {
    const r = play(m, m.referenceSolution);
    expect(r).toMatchObject({ passed: true, reason: null });
    expect(r.rounds).toHaveLength(1 + (m.moreRounds?.length ?? 0));
  });
  test('the block star can be earned, but not by accident', () => {
    const tries = m.build ? m.build.solutions.map((s) => play(m, s.program, s.build)) : [play(m, m.referenceSolution)];
    expect(tries.some((r) => r.stars.blocks)).toBe(true);
  });
  test('the bonus star can be earned', () => {
    expect(play(m, m.bonusSolution, m.bonusBuild)).toMatchObject({ passed: true, stars: { bonus: true } });
  });
  test('an empty program fails', () => {
    expect(play(m, [])).toMatchObject({ passed: false, reason: 'empty', stars: { goal: false, blocks: false, bonus: false } });
  });
  test('uses only blocks the mission offers', () => {
    for (const c of allPrograms.flatMap(flatten)) expect(m.commands).toContain(c);
  });
  if (m.moreRounds) {
    test('counting squares for round 1 is not enough: a sensor is needed', () => {
      const counted = shortest({ ...m, moreRounds: undefined }, defaultBuild(m), m.success)!;
      expect(counted).not.toBeNull();
      expect(play({ ...m, moreRounds: undefined }, counted).passed).toBe(true);
      expect(play(m, counted).passed).toBe(false);
    });
  } else {
    test('a different, solver-found program is accepted too', () => {
      const found = shortest(m, defaultBuild(m), m.success)!;
      expect(play(m, found)).toMatchObject({ passed: true });
    });
  }
  if (m.starter) {
    test('the broken starter program fails', () => expect(play(m, m.starter!).passed).toBe(false));
    test('one change repairs it', () => {
      const parts = (p: Program) => JSON.stringify(p).split(/[[\]{},:]+/);
      const [a, b] = [parts(m.starter!), parts(m.referenceSolution)];
      expect(a).toHaveLength(b.length);
      expect(a.filter((x, i) => x !== b[i])).toHaveLength(1);
    });
  }
  if (m.build) {
    test('at least two builds pass, and each choice matters', () => {
      const { solutions, slots } = m.build!;
      expect(new Set(solutions.map((s) => JSON.stringify(s.build))).size).toBeGreaterThanOrEqual(2);
      for (const s of solutions) {
        expect(play(m, s.program, s.build).passed).toBe(true);
        // the same program must fail with some other build, or the parts would not matter
        expect(solutions.some((o) => o !== s && !play(m, s.program, o.build).passed)).toBe(true);
      }
      for (const slot of slots) for (const o of slot.options) expect(PARTS[o]?.slot).toBe(slot.id);
    });
  }
});

test('big challenges can be solved in several ways', () => {
  const T = { touching: true } as const;
  const ways: Record<string, Program[]> = {
    'w1-m6': [shortest(find('w1-m6'), {}, find('w1-m6').success)!],
    'w2-m6': [['forward', 'forward', 'pick_up', 'back', 'back', 'drop', { repeat: 2, do: ['turn_right', { repeat: 2, do: ['forward'] }, 'pick_up', { repeat: 2, do: ['back'] }, 'drop'] }]],
    'w3-m6': [
      [{ repeat: 5, do: [{ until: { distance: '<', than: 1 }, do: ['forward'] }, 'turn_right'] }],
      [{ repeat: 4, do: [{ until: T, do: ['forward'] }, 'turn_right'] }, { until: T, do: ['forward'] }],
    ],
    'w4-m6': [[{ repeat: 3, do: ['forward', { if: { color: 'blue' }, do: ['pick_up', 'turn_right', 'forward', 'drop', 'back', 'turn_left'], else: ['pick_up', 'turn_left', 'forward', 'drop', 'back', 'turn_right'] }] }, 'forward']],
  };
  for (const [id, programs] of Object.entries(ways)) {
    for (const p of programs) {
      expect(p).not.toEqual(find(id).referenceSolution);
      expect(play(find(id), p), id).toMatchObject({ passed: true });
    }
  }
});

test('the schema rejects damaged missions', () => {
  const good = missionSchema.parse(MISSIONS[0]);
  const bad = [
    { ...good, start: { ...good.start, x: 9 } },
    { ...good, commands: ['fly'] },
    { ...good, extra: 1 },
    { ...good, type: 'fix' },
    { ...good, type: 'build' },
    { ...good, objects: [...good.objects, good.objects[0]] },
    { ...good, moreRounds: [[{ type: 'wall', x: 99, y: 0 }]] },
    { ...good, referenceSolution: [{ repeat: 99, do: [] }] },
  ];
  for (const b of bad) expect(missionSchema.safeParse(b).success).toBe(false);
});
