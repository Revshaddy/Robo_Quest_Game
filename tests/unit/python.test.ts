import { expect, test } from 'vitest';
import type { Course } from '../../src/engine/course';
import { runCourse } from '../../src/engine/course';
import { courseSchema, COURSE_COMMANDS } from '../../src/engine/courseSchema';
import { python } from './python';

const course = (change: object = {}): Course =>
  courseSchema.parse({
    id: 'w7-m1', world: 7, type: 'learn', title: 't', goal: 'g', goalPictures: ['robot'], mode: 'python', skill: 's', learned: 'l',
    arena: { width: 200, height: 140 }, start: { x: 20, y: 70, heading: 90 },
    objects: [{ type: 'charger', x: 100, y: 70 }, { type: 'wall', x: 180, y: 0, w: 20, h: 140 }],
    commands: [...COURSE_COMMANDS], success: [{ check: 'atCharger' }], stars: { maxBlocks: 3, bonus: { check: 'always' }, bonusText: '' },
    hints: ['', '', ''], referenceSolution: [], bonusSolution: [], ...change,
  });
const run = (code: string, change?: object) => runCourse({ course: course(change), code, build: {}, size: 1 }, python);
const error = (code: string) => run(code).error!;

test('Python drives the robot', () => {
  expect(run('robot.drive_cm(80)')).toMatchObject({ passed: true, stars: { goal: true } });
  expect(run('for _ in range(4):\n    robot.drive_cm(20)').passed).toBe(true);
  expect(run('robot.drive_cm(160)').reason).toBe('wall');
  expect(run('robot.drive_cm(100)').reason).toBe('wentPast');
  expect(run('x = 1').reason).toBe('empty');
});
test('sensors return ordinary Python values, and frames know their line', () => {
  const r = run('d = robot.distance()\nprint(d, robot.touching(), robot.heading(), robot.color())\ns = robot.scan()\nprint(s[0] == d, len(s))\nrobot.drive_cm(d - 71)');
  expect(r.printed).toEqual(['151 False 90 none', 'True 24']);
  expect(r.passed).toBe(true);
  expect(r.rounds[0]!.frames.at(-1)!.source).toBe(5);
});
test('motors drift when one is stronger, and encoders show it', () => {
  const noisy = { noise: { seed: 3, left: 1.1 } };
  const r = run('robot.set_motors(50, 50)\nrobot.wait(3)\nprint(robot.encoder_left() > robot.encoder_right())\nprint(robot.heading() > 95)', noisy);
  expect(r.printed).toEqual(['True', 'True']);
});
test('the same seed always gives the same run', () => {
  const noisy = { noise: { seed: 5, sensor: 2, drive: 0.02, turn: 2 } };
  const code = 'robot.turn_deg(3)\nrobot.drive_cm(50)\nprint(robot.distance())';
  expect(run(code, noisy).printed).toEqual(run(code, noisy).printed);
});
test('mistakes are described with the line and a suggestion', () => {
  expect(error('x = 1\nrobt.drive_cm(5)')).toMatchObject({ type: 'NameError', line: 2, name: 'robt', suggestion: 'robot' });
  expect(error('robot.drive_cn(5)')).toMatchObject({ type: 'AttributeError', line: 1, suggestion: 'drive_cm' });
  expect(error('while True\n    pass')).toMatchObject({ type: 'SyntaxError', line: 1, message: "expected ':'" });
  expect(error('def f():\nrobot.wait(1)')).toMatchObject({ type: 'IndentationError', line: 2 });
  expect(error('robot.drive_cm("5")')).toMatchObject({ type: 'TypeError', line: 1 });
  expect(error('robot.drive_cm()')).toMatchObject({ type: 'TypeError' });
  expect(error('a = [1]\n\nprint(a[3])')).toMatchObject({ type: 'IndexError', line: 3 });
  expect(error('def f():\n    return f()\nf()').type).toBe('RecursionError');
  expect(error('def f():\n    return 1 / 0\nf()')).toMatchObject({ type: 'ZeroDivisionError', line: 2 });
});
test('what was printed before a mistake is kept', () => {
  expect(run('print("hi")\n1 / 0')).toMatchObject({ printed: ['hi'], reason: 'error' });
});
test('endless programs are stopped, even when they catch everything', () => {
  expect(run('while True: pass').reason).toBe('hang');
  expect(run('while True:\n    robot.wait(1)').reason).toBe('time');
  expect(run('while True:\n    try:\n        robot.wait(1)\n    except:\n        pass').reason).toMatch(/time|hang/);
  expect(run('robot.drive_cm(80)').passed).toBe(true); // still usable
});
test('ordinary Python still works: classes, libraries, comprehensions', () => {
  const code = 'import math\nfrom random import Random\nfrom collections import deque\nfrom dataclasses import dataclass\n@dataclass\nclass P:\n    x: int\n    def __init__(self, x):\n        self.x = x\nq = deque([P(1), P(2)])\nprint(math.pi > 3, sum(p.x for p in q), isinstance(Random(1).random(), float))\nif __name__ == "__main__":\n    robot.drive_cm(80)';
  expect(run(code)).toMatchObject({ passed: true, printed: ['True 3 True'] });
});
test('player code cannot reach files, JavaScript or the harness', () => {
  for (const code of ['import js', 'import os', 'import pyodide', 'from pyodide.code import run_js', 'open("/x", "w")', 'eval("1")', 'import time', 'input("?")', 'print(().__class__)', 'import random\nrandom._os',
    'import dataclasses\ndataclasses.sys', 'getattr(print, "x")', 'robot.wait.__globals__', '__builtins__["open"]', 'match print:\n    case object(__globals__=g): pass', 'g = (x for x in [1])\ng.gi_frame']) {
    expect(run(code).reason, code).toBe('error');
  }
});
