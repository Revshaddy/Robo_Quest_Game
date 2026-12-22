import * as Blockly from 'blockly/core';
import { describe, expect, test } from 'vitest';
import { fromPython } from '../../src/blocks/fromPython';
import { compilePro, useProBlocks } from '../../src/blocks/pro';
import { countLines, courseRounds, executeBlocks, runCourse, type Course } from '../../src/engine/course';
import { COURSE_PARTS } from '../../src/engine/parts';
import type { Build } from '../../src/engine/types';
import { explain } from '../../src/python/explain';
import { COURSES, COURSE_SANDBOXES } from '../../src/missions/courses';
import { python } from './python';

useProBlocks();
const defaults = (c: Course): Build => Object.fromEntries((c.build?.slots ?? []).map((s) => [s.id, s.options[0]!]));

/** The same path a player's program takes. Block missions also prove that blocks and their Python act the same. */
function play(c: Course, program: string, build: Build = defaults(c)) {
  if (c.mode === 'python') return runCourse({ course: c, code: program, build, size: countLines(program) }, python);
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(fromPython(program), ws);
  const made = compilePro(ws);
  ws.dispose();
  expect(made.loose).toBe(0);
  const request = { course: c, build, size: made.size };
  const viaBlocks = runCourse({ ...request, code: made.code }, executeBlocks);
  const viaPython = runCourse({ ...request, code: made.python }, python);
  const path = (r: typeof viaBlocks) => r.rounds.map((x) => x.frames.map((f) => [f.t, f.x, f.y, f.h, f.battery]));
  expect(viaPython.error).toBeUndefined();
  expect(path(viaPython)).toEqual(path(viaBlocks));
  expect(viaPython.reason).toBe(viaBlocks.reason);
  return viaBlocks;
}
const brief = (r: ReturnType<typeof play>) => ({ passed: r.passed, reason: r.reason, error: r.error?.original, round: r.rounds.length, end: r.rounds.at(-1)?.frames.at(-1), printed: r.printed });
const ok = (r: ReturnType<typeof play>) => expect(brief(r)).toMatchObject({ passed: true });

test('Worlds 5–8 each have six missions in order, and a sandbox', () => {
  for (const w of [5, 6, 7, 8]) {
    expect(COURSES.filter((c) => c.world === w).map((c) => c.type)).toEqual(['learn', 'practice', 'mix', 'fix', 'build', 'challenge']);
    expect(COURSE_SANDBOXES.filter((c) => c.world === w)).toHaveLength(1);
  }
});

describe.each(COURSES.map((c) => [c.id, c] as const))('%s', (_, c) => {
  test('reference solution passes every round', () => {
    const r = play(c, c.referenceSolution);
    ok(r);
    expect(r.rounds).toHaveLength(courseRounds(c).length);
  });
  test('the size star can be earned', () => {
    const tries = c.build ? c.build.solutions.map((s) => play(c, s.program, s.build)) : [play(c, c.referenceSolution)];
    expect(tries.some((r) => r.stars.blocks)).toBe(true);
  });
  test('the bonus star can be earned', () => {
    const r = play(c, c.bonusSolution, c.bonusBuild);
    ok(r);
    expect(r.stars.bonus, JSON.stringify([r.rounds.map((x) => x.frames.at(-1)!.t), r.rounds.map((x) => x.frames.at(-1)!.battery)])).toBe(true);
  });
  test('an empty program fails', () => {
    expect(play(c, '')).toMatchObject({ passed: false, reason: 'empty' });
  });
  if (c.starter) test('the starter program fails', () => expect(play(c, c.starter!).passed).toBe(false));
  if (c.type === 'fix') {
    test('one change repairs it', () => {
      const [a, b] = [c.starter!, c.referenceSolution].map((p) => p.split('\n'));
      expect(a).toHaveLength(b!.length);
      expect(a!.filter((line, i) => line !== b![i])).toHaveLength(1);
    });
  }
  if (c.build) {
    test('at least two builds pass, and each choice matters', () => {
      const { solutions, slots } = c.build!;
      expect(new Set(solutions.map((s) => JSON.stringify(s.build))).size).toBeGreaterThanOrEqual(2);
      for (const s of solutions) {
        ok(play(c, s.program, s.build));
        expect(solutions.some((o) => o !== s && !play(c, s.program, o.build).passed), JSON.stringify(s.build)).toBe(true);
      }
      for (const slot of slots) for (const o of slot.options) expect(COURSE_PARTS[o]?.slot).toBe(slot.id);
    });
  }
});

test('every common mistake gets a plain sentence with its line, never a raw message', () => {
  const c = { ...COURSES.find((c) => c.id === 'w7-m6')!, moreRounds: undefined };
  const say = (code: string) => explain(runCourse({ course: c, code, build: {}, size: 1 }, python).error!, c.commands);
  const cases: [string, RegExp][] = [
    ['while True\n    pass', /Line 1 needs a colon/],
    ['x = (1\ny = 2', /Line 1 opens a bracket/],
    ['x = 1)', /closing bracket/],
    ['x = "a', /quote/],
    ['if x = 1:\n    pass', /use ==/],
    ['for i in range(2):\nrobot.wait(1)', /Line 2 needs spaces/],
    ['x = 1\n  y = 2', /spaces at the start of line 2/],
    ['wait(1)', /write robot\.wait/],
    ['speed = 1\nprint(sped)', /Line 2.*Did you mean "speed"/],
    ['print(zebra)', /Line 1: Python does not know "zebra" yet/],
    ['robot.wiat(1)', /Did you mean "wait"/],
    ['robot.fly()', /"fly" is not available/],
    ['robot.wait("1")', /needs a number/],
    ['robot.set_motors(1)', /wrong number of values/],
    ['def f():\n    pass\nx = f() + 1', /Line 3.*None/],
    ['x = 5\nx()', /not a function/],
    ['x = "a" + 1', /text and a number/],
    ['a = []\na[0]', /Line 2.*place/],
    ['{}["x"]', /key/],
    ['1 / 0', /zero/],
    ['import os', /"os" is not available/],
    ['def f():\n    f()\nf()', /calling itself/],
    ['n = 1\ndef f():\n    n = n + 1\nf()', /Line 3.*"n"/],
    ['raise Exception("x")', /went wrong on line 1/],
  ];
  for (const [code, wanted] of cases) expect(say(code), code).toMatch(wanted);
});
test('blocks that are not in Python order, or have gaps, are explained', () => {
  const c = COURSES.find((c) => c.id === 'w5-m1')!;
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: [{ type: 'rq_start', next: { block: { type: 'bot_drive_cm' } } }, { type: 'bot_wait' }] } }, ws);
  const made = compilePro(ws);
  expect(made).toMatchObject({ size: 1, loose: 1, python: 'robot.drive_cm(___)\n' });
  for (const code of [made.code, 'var side; robot.drive_cm(side);', 'robot.drive_cm(1 / 0);']) expect(runCourse({ course: c, code, build: {}, size: 1 }, executeBlocks)).toMatchObject({ reason: 'gap' });
});
test('each block knows its line of Python', () => {
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(fromPython('def go():\n    robot.drive_cm(5)\nfor i in range(2):\n    go()\n    robot.turn_deg(90)'), ws);
  const { python: text, lines } = compilePro(ws);
  const line = (type: string) => text.split('\n')[lines.get(ws.getBlocksByType(type)[0]!.id)! - 1]!.trim();
  expect([line('bot_drive_cm'), line('controls_repeat_ext'), line('procedures_callnoreturn'), line('bot_turn_deg')]).toEqual(['robot.drive_cm(5)', 'for i in range(2):', 'go()', 'robot.turn_deg(90)']);
  expect(text).not.toContain('#@');
});
