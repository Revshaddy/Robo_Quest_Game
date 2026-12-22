import { readFileSync, readdirSync } from 'node:fs';
import * as Blockly from 'blockly/core';
import { expect, test } from 'vitest';
import { compile, setWords, toWorkspace } from '../../src/blocks/blocks';
import { runProgram } from '../../src/engine/sim';
import en from '../../src/i18n/en.json';
import { COURSES, COURSE_SANDBOXES } from '../../src/missions/courses';
import { courseSprite } from '../../src/render/course';
import { COURSE_COMMANDS } from '../../src/engine/courseSchema';
import { COURSE_PARTS } from '../../src/engine/parts';
import { MISSIONS } from '../../src/missions';
import { SPRITE_NAMES } from '../../src/render/things';
import { C } from '../../src/ui/tokens';

const run = (id: string, code: string, build = {}) => runProgram({ mission: MISSIONS.find((m) => m.id === id)!, code, build, blockCount: 1 });
const f = 'robot.forward();';

test('turning and driving follow the compass', () => {
  const r = run('w1-m3', `robot.turn_right(); ${f} robot.turn_left(); robot.turn_left(); robot.back();`);
  expect(r.rounds[0]!.map((s) => [s.after.x, s.after.y, s.after.dir])).toEqual([[0, 1, 2], [0, 2, 2], [0, 2, 1], [0, 2, 0], [0, 3, 0]]);
});
test('a wall stops the robot where it is, and later code does not run', () => {
  const r = run('w1-m3', f.repeat(8));
  expect(r).toMatchObject({ passed: false, reason: 'wall' });
  expect(r.rounds[0]).toHaveLength(3);
  expect(r.rounds[0]!.at(-1)!.after).toMatchObject({ x: 2, y: 1 });
});
test('driving past the charger is reported differently from stopping short', () => {
  expect(run('w1-m1', f.repeat(4)).reason).toBe('wentPast');
  expect(run('w1-m1', f.repeat(2)).reason).toBe('notThere');
  expect(run('w1-m1', f.repeat(6)).reason).toBe('edge');
});
test('a toy left behind is named', () => {
  expect(run('w1-m2', f.repeat(2))).toMatchObject({ reason: 'leftBehind', object: 'toy@0,2' });
});
test('wheels change battery use and climbing', () => {
  expect(run('w1-m5', f.repeat(5), { wheels: 'smallWheels' }).reason).toBe('stuck');
  expect(run('w1-m5', f.repeat(5), { wheels: 'bigWheels' }).rounds[0]!.at(-1)!.after.battery).toBe(0);
  expect(run('w1-m5', f.repeat(5) + 'robot.back();', { wheels: 'bigWheels' }).reason).toBe('battery');
});
test('an endless program that uses the robot is stopped by simulated time', () => {
  const r = run('w1-m3', 'while (true) robot.turn_left();');
  expect(r.reason).toBe('time');
  expect(r.rounds[0]).toHaveLength(200);
});
test('broken code is reported, not thrown', () => {
  expect(run('w1-m1', 'robot.fly();').reason).toBe('error');
  expect(run('w1-m1', '((').reason).toBe('error');
});
test('a loop that only looks is stopped too', () => {
  expect(run('w3-m1', 'while (!robot.touching()) {}').reason).toBe('time');
});
test('the gripper explains what went wrong', () => {
  expect(run('w2-m2', 'robot.pick_up();').reason).toBe('nothing');
  expect(run('w2-m2', 'robot.drop();').reason).toBe('emptyHands');
  expect(run('w2-m3', f + 'robot.pick_up();' + f + f + 'robot.pick_up();').reason).toBe('full');
  expect(run('w2-m2', f.repeat(3) + 'robot.pick_up();').reason).toBe('stillHolding');
});
test('an item can be put down, seen and picked up again', () => {
  const r = run('w4-m2', `${f}${f} robot.pick_up(); robot.back(); robot.drop(); if (robot.color() === 'red') robot.pick_up();`);
  expect(r.rounds[0]!.at(-1)!.after.held).toHaveLength(1);
});
test('the wrong bin and the wrong item are named', () => {
  const turn = `${f}${f} robot.pick_up(); robot.turn_right(); ${f} robot.drop();`;
  expect(run('w4-m2', turn)).toMatchObject({ reason: 'wrongBin', object: 'item@2,2' });
  expect(run('w4-m3', `${f}${f}${f} robot.pick_up();`)).toMatchObject({ reason: 'wrongItem' });
});
test('sensors read the world', () => {
  const values = (id: string, code: string) => run(id, code).rounds[0]!.map((s) => s.value);
  expect(values('w3-m2', 'robot.distance(); robot.touching();')).toEqual([4, false]);
  expect(values('w4-m1', `robot.color(); ${f} robot.color();`)).toEqual(['none', undefined, 'red']);
});
test('a missing sensor and an empty gap are explained', () => {
  expect(run('w3-m5', 'robot.distance();', { sensor: 'touchSensor' }).reason).toBe('noSensor');
  expect(run('w3-m1', 'if (__gap()) {}').reason).toBe('gap');
});
test('looking with the distance sensor uses battery', () => {
  const r = run('w3-m5', 'robot.distance(); robot.distance();', { sensor: 'distanceSensor' });
  expect(r.rounds[0]!.at(-1)!.after.battery).toBe(10);
});
test('blocks that are not joined to the flag do not run', () => {
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(toWorkspace(['forward']), ws);
  ws.newBlock('rq_back');
  const c = compile(ws);
  expect(c).toMatchObject({ program: ['forward'], count: 1, loose: 1 });
  expect(c.code).not.toContain('back');
  expect(c.code).toMatch(/__at\('.+'\);\s*robot\.forward\(\);/);
});

test('every text key used in the code exists, and none is unused', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((p) => /\.tsx?$/.test(p));
  const source = files.map((p) => readFileSync(`src/${p}`, 'utf8')).join('\n');
  const text = en as Record<string, string>;
  for (const [, key] of source.matchAll(/\bt\('([^']+)'/g)) expect(text, key).toHaveProperty([key!]);
  const prefixes = [...source.matchAll(/\bt\(`([^`$]+)\$/g)].map((m) => m[1]!);
  for (const key of Object.keys(text)) expect(source.includes(`'${key}'`) || prefixes.some((p) => key.startsWith(p)), key).toBe(true);
  for (const reason of ['wall', 'edge', 'stuck', 'battery', 'time', 'hang', 'error', 'empty', 'wentPast', 'notThere', 'leftBehind', 'notColor', 'nothing', 'full', 'emptyHands', 'noSensor', 'gap', 'wrongBin', 'stillHolding', 'wrongItem']) expect(text).toHaveProperty([`fail.${reason}`]);
  for (const reason of ['empty', 'wall', 'edge', 'stuck', 'battery', 'wentPast', 'notThere', 'leftBehind', 'stillHolding', 'time', 'hang', 'error', 'nothing', 'full', 'emptyHands', 'noSensor', 'gap']) expect(text).toHaveProperty([`course.fail.${reason}`]);
  for (const c of COURSE_COMMANDS) expect(text).toHaveProperty([`command.${c}`]);
  for (const p of Object.keys(COURSE_PARTS)) for (const k of ['', '.info']) expect(text).toHaveProperty([`part.${p}${k}`]);
});
test('every picture named in a mission exists', () => {
  for (const m of MISSIONS) {
    const looks = m.objects.flatMap((o) => (o.look ? [o.look] : []));
    for (const name of [...m.goalPictures, ...looks]) expect(SPRITE_NAMES).toContain(name.split(':')[0]);
    for (const o of m.objects) if (o.type === 'toy' || o.type === 'item') expect(en).toHaveProperty([`thing.${o.look}`]);
  }
});
test('every picture and name in Worlds 5–8 exists', () => {
  for (const c of [...COURSES, ...COURSE_SANDBOXES]) {
    const parts = c.build?.slots.flatMap((s) => s.options) ?? [];
    const objects = [...c.objects, ...(c.moreRounds ?? []).flatMap((r) => r.objects ?? [])];
    for (const name of [...c.goalPictures, ...parts, ...objects.map(courseSprite)]) expect(SPRITE_NAMES).toContain(name.split(':')[0]);
    for (const o of objects) if (['gear', 'sample', 'item'].includes(o.type)) expect(en).toHaveProperty([`item.${courseSprite(o)}`]);
  }
});
test('every picture named on a screen exists', () => {
  const screens = readdirSync('src/ui').filter((f) => f.endsWith('.tsx')).map((f) => readFileSync(`src/ui/${f}`, 'utf8')).join();
  for (const [, name] of screens.matchAll(/<Sprite name="([^"]+)"/g)) expect(SPRITE_NAMES).toContain(name);
});
test('CSS and canvas use the same brand colors', () => {
  const css = readFileSync('src/ui/styles.css', 'utf8');
  for (const [name, value] of Object.entries(C)) expect(css).toContain(`--${name}: ${value.toLowerCase()};`);
});
test('every block can be drawn with words as well as pictures', () => {
  setWords(true);
  const ws = new Blockly.Workspace();
  for (const m of MISSIONS) for (const c of m.commands) expect(ws.newBlock(`rq_${c}`).toString()).not.toContain('{');
  ws.dispose();
  setWords(false);
});
