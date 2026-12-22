import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fromPython } from '../../src/blocks/fromPython';
import { button, prepare } from './helpers';

interface CourseFile { id: string; type: string; mode: 'blocks' | 'python'; starter?: string[]; referenceSolution: string[]; build?: { solutions: { build: Record<string, string>; program: string[] }[] } }
const course = (id: string): CourseFile => JSON.parse(readFileSync(`src/missions/world${id[1]}/${id}.json`, 'utf8'));
const COURSES = [5, 6, 7, 8].flatMap((w) => [1, 2, 3, 4, 5, 6].map((m) => `w${w}-m${m}`));
const settings = { unlockAll: true, lessMotion: true, music: false };
const editor = (page: Page) => page.locator('.python:not(.fixed) .cm-content');
const size = (page: Page) => page.locator('.code-foot .chip b');
const ready = (page: Page) => expect(page.getByText('Starting Python')).toHaveCount(0, { timeout: 40_000 });

async function openCourse(page: Page, id: string, missions: object = {}) {
  const problems = await prepare(page, settings, missions);
  await page.goto(/^w/.test(id) ? `#mission-${id}` : `#${id}`);
  await expect(page.locator('.course')).toBeVisible();
  return problems;
}
/** Runs at the highest playback speed. */
async function run(page: Page) {
  await button(page, 'Run').click();
  await expect(button(page, 'Stop')).toBeEnabled();
  const speed = page.getByRole('button', { name: /^Playback speed/ });
  await page.waitForFunction(() => Number(document.querySelector('.hud')?.textContent?.match(/([\d.]+) s/)?.[1]) > 0 || document.querySelector('.bubble.fail, dialog.win'), null, { timeout: 30_000 });
  for (let i = 0; i < 3 && !(await speed.textContent())!.startsWith('8'); i++) await speed.click({ timeout: 2000 }).catch(() => {});
}
const win = (page: Page) => expect(page.locator('dialog.win')).toBeVisible({ timeout: 40_000 });
const save = (id: string, program: string) => ({ [id]: { stars: { goal: false, blocks: false, bonus: false }, attempts: 0, failStreak: 0, program: fromPython(program) } });

for (const id of COURSES) {
  const c = course(id);
  const answer = c.referenceSolution.join('\n');
  test(`${id} ${c.starter ? 'fails as given and ' : ''}can be won in the browser`, async ({ page }) => {
    if (c.mode === 'blocks') {
      if (c.starter) {
        const problems = await openCourse(page, id);
        await run(page);
        await expect(page.locator('.bubble.fail')).toBeVisible({ timeout: 30_000 });
        expect(problems).toEqual([]);
        await page.evaluate((m) => {
          const s = JSON.parse(localStorage['robot-quest']);
          localStorage['robot-quest'] = JSON.stringify({ ...s, missions: m });
        }, save(id, answer));
        await page.reload();
      }
      const problems = await openCourse(page, id, save(id, answer));
      await run(page);
      await win(page);
      expect(problems).toEqual([]);
      return;
    }
    const problems = await openCourse(page, id);
    await ready(page);
    if (c.starter) {
      await run(page);
      await expect(page.locator('.bubble.fail')).toBeVisible({ timeout: 30_000 });
    }
    await editor(page).fill(answer);
    await run(page);
    await win(page);
    expect(problems).toEqual([]);
  });
}

test('blocks: tapping builds a program, the number can be typed, and Python follows', async ({ page }) => {
  const problems = await openCourse(page, 'w5-m1');
  await page.locator('.blocklyFlyout .bot_drive_cm').click({ position: { x: 45, y: 20 } });
  await expect(size(page)).toHaveText('1 / 1 blocks');
  await expect(page.locator('.python.fixed')).toContainText('robot.drive_cm(50)');
  await page.locator('.rq_start .math_number').first().click();
  await page.locator('.blocklyHtmlInput').fill('80');
  await page.keyboard.press('Enter');
  await expect(page.locator('.python.fixed')).toContainText('robot.drive_cm(80)');
  await run(page);
  await win(page);
  await expect(page.locator('.win .star-list li.on')).toHaveCount(3);
  expect(problems).toEqual([]);
});

test('blocks: a loop with a question is built by tapping only', async ({ page }) => {
  const problems = await openCourse(page, 'w6-m1');
  const group = (name: string) => page.locator('.blocklyToolboxCategory', { hasText: name }).click();
  const take = async (type: string) => {
    const b = (await page.locator(`.blocklyFlyout .${type}`).first().boundingBox())!;
    await page.mouse.click(b.x + 14, b.y + 14);
  };
  await group('Loops');
  await take('controls_whileUntil');
  await group('Logic');
  await take('logic_compare');
  await group('Sensors');
  await take('bot_distance');
  await expect(page.locator('.python.fixed')).toContainText('while robot.distance() < 20:');
  await page.locator('.rq_start .logic_compare .blocklyDropdownField').first().click();
  await page.locator('.blocklyMenuItem').filter({ hasText: '>' }).first().click();
  await page.locator('.rq_start .controls_whileUntil').first().click({ position: { x: 14, y: 14 } });
  await group('Robot');
  await take('bot_drive_cm');
  await page.locator('.rq_start .bot_drive_cm .math_number').first().click();
  await page.locator('.blocklyHtmlInput').fill('5');
  await page.keyboard.press('Enter');
  await expect(page.locator('.python.fixed')).toContainText('while robot.distance() > 20:');
  await expect(page.locator('.python.fixed')).toContainText('    robot.drive_cm(5)');
  await run(page);
  await win(page);
  expect(problems).toEqual([]);
});

test('blocks: a new variable gets a name in our own dialog', async ({ page }) => {
  const problems = await openCourse(page, 'w5-m3');
  await page.locator('.blocklyToolboxCategory', { hasText: 'Variables' }).click();
  await page.locator('.blocklyFlyoutButton').click();
  await page.locator('.ask input').fill('my side');
  await button(page, 'OK').click();
  await page.locator('.blocklyToolboxCategory', { hasText: 'Variables' }).click();
  await expect(page.locator('.blocklyFlyout .variables_get')).toContainText('my_side');
  expect(problems).toEqual([]);
});

test('Python can be typed with the keyboard, and mistakes are explained with the line', async ({ page }) => {
  const problems = await openCourse(page, 'free-8');
  await ready(page);
  await editor(page).fill('');
  await editor(page).pressSequentially('for i in range(2):\nrobot.drive_cm(5)\n');
  await expect(page.locator('.python .cm-line').nth(1)).toHaveText('    robot.drive_cm(5)');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await editor(page).pressSequentially('\nrobt.wait(1)');
  await run(page);
  await expect(page.locator('.bubble.fail')).toContainText(/Line \d: Python does not know "robt".*"robot"/, { timeout: 20_000 });
  await expect(page.locator('.cm-problem')).toContainText('robt.wait(1)');
  await page.getByText("Show Python's own message").click();
  await expect(page.locator('.words pre')).toContainText('NameError');
  await page.reload();
  await expect(editor(page)).toContainText('robt.wait(1)');
  expect(problems).toEqual([]);
});

test('an endless Python program is stopped, keeps the page alive, and Python still works after', async ({ page }) => {
  await openCourse(page, 'w7-m1');
  await ready(page);
  for (const endless of ['while True:\n    pass', 'import itertools\nsum(1 for _ in [0]) + sum(itertools.count())']) {
    await editor(page).fill(endless);
    await button(page, 'Run').click();
    await expect(page.locator('.bubble.fail')).toContainText('never ends', { timeout: 25_000 });
    await expect(editor(page)).toContainText(endless.split('\n')[0]!);
  }
  await editor(page).fill('robot.set_motors(60, 60)\nrobot.wait(5.1)\nrobot.set_motors(0, 0)');
  await run(page);
  await win(page);
});

test('Python is downloaded only when a Python mission opens, and never from another site', async ({ page }) => {
  const python: string[] = [];
  page.on('request', (r) => r.url().includes('pyodide') && python.push(r.url()));
  const problems = await openCourse(page, 'w5-m1');
  await page.goto('#world-7');
  await expect(page.locator('.path-area')).toBeVisible();
  await page.waitForTimeout(500);
  expect(python).toEqual([]);
  await page.goto('#mission-w7-m1');
  await ready(page);
  expect(python.length).toBeGreaterThan(3);
  expect(problems).toEqual([]);
});

test('Step plays one command at a time; the graph and its table show values; commands can be inserted', async ({ page }) => {
  await openCourse(page, 'w7-m4');
  await ready(page);
  await editor(page).fill('a = robot.distance()\nrobot.drive_cm(10)\nrobot.log("double", a * 2)\nrobot.drive_cm(10)');
  await button(page, 'Step').click();
  await expect(button(page, 'Step')).toBeEnabled({ timeout: 10_000 });
  await expect(page.locator('.world .floor canvas')).toHaveAttribute('aria-label', /Nova is at 40 across/);
  await expect(page.locator('.cm-running')).toContainText('robot.drive_cm(10)');
  await run(page);
  await expect(page.locator('.bubble.fail')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.graph canvas')).toHaveAttribute('aria-label', /double/);
  await button(page, 'Show as table').click();
  await expect(page.locator('.graph-table')).toContainText('double');
  await page.getByText('Robot commands').click();
  await page.locator('.commands button').first().click();
  await expect(editor(page)).toContainText('robot.drive_cm(20)');
});

test('Build Bay parts change the result in World 5', async ({ page }) => {
  await openCourse(page, 'w5-m5', save('w5-m5', 'robot.drive_cm(140)'));
  await run(page);
  await expect(page.locator('.bubble.fail')).toContainText('Smooth tires', { timeout: 20_000 });
  await page.getByRole('radio', { name: /Chunky tires/ }).check();
  await run(page);
  await win(page);
});

test('Free Play in World 7: change the floor, then drive into it', async ({ page }) => {
  const problems = await openCourse(page, 'free-7');
  await ready(page);
  await button(page, 'Change the floor').click();
  const ahead = page.getByRole('button', { name: 'Column 5, row 4: empty' });
  await ahead.click();
  await expect(page.getByRole('button', { name: 'Column 5, row 4: Wall' })).toBeVisible();
  await button(page, 'Done').click();
  await editor(page).fill('robot.drive_cm(80)');
  await run(page);
  await expect(page.locator('.bubble.fail')).toContainText('hit a wall', { timeout: 15_000 });
  expect(problems).toEqual([]);
});

test('when Python cannot be downloaded the page says so, and Run tries again', async ({ page }) => {
  await page.route('**/pyodide/**', (r) => r.abort());
  await openCourse(page, 'w7-m1');
  await expect(page.getByText('Python could not start')).toBeVisible({ timeout: 20_000 });
  await editor(page).fill('robot.set_motors(60, 60)\nrobot.wait(5.1)\nrobot.set_motors(0, 0)');
  await button(page, 'Run').click();
  await expect(page.getByText('Python could not start')).toBeVisible({ timeout: 20_000 });
  await expect(button(page, 'Run')).toBeEnabled();
  await page.unroute('**/pyodide/**');
  await run(page);
  await win(page);
});

test('Python code cannot reach the network, the page or saved data, even through Python internals', async ({ page }) => {
  await page.goto(process.env.DEV_URL ?? 'http://localhost:5199/');
  const out = await page.evaluate(async () => {
    const load = (p: string) => import(/* @vite-ignore */ p);
    const { runPython } = await load('/src/worker/python.ts');
    const { missionById } = await load('/src/missions/index.ts');
    const go = async (code: string) => {
      const r = await runPython({ course: { ...missionById('w7-m1'), type: 'free' }, code, build: {}, size: 1 });
      return { reason: r.reason, printed: r.printed.join('|') };
    };
    const blocked = [];
    for (const code of ['import js', 'import pyodide_js', 'from pyodide.http import pyfetch', 'import socket', 'open("x")', 'print.__globals__', 'import os']) blocked.push((await go(code)).reason);
    return { blocked, fine: await go('print(1 + 1)') };
  });
  expect(out).toEqual({ blocked: Array(7).fill('error'), fine: { reason: null, printed: '2' } });
});
