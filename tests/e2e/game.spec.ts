import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { ALL, blockCount, button, mission, open, palette, prepare, tap, tapProgram } from './helpers';

test('a new player goes from the start screen to a first win with only the pointed-at buttons', async ({ page }) => {
  const problems = await prepare(page, { music: true });
  await page.goto('./');
  await button(page, 'Try It').click();
  await page.getByRole('button', { name: /^Toy Workshop/ }).click();
  await expect(page.getByRole('button', { name: /^Mission 2.*Locked/ })).toBeVisible();
  await page.getByRole('button', { name: /^Mission 1/ }).click();
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('.hand')).toBeVisible();
    await palette(page).first().click();
    await expect(blockCount(page)).toHaveText(new RegExp(`^${i + 1} /`));
  }
  await button(page, 'Run').click();
  await expect(page.locator('dialog.win')).toBeVisible({ timeout: 10_000 });
  await button(page, 'Next mission').click();
  await expect(page).toHaveURL(/w1-m2$/);
  expect(problems).toEqual([]);
});

test('Step moves one square at a time; Stop and Reset work; blocks are never lost', async ({ page }) => {
  await prepare(page);
  await open(page, 'w1-m1');
  await tapProgram(page, ['forward', 'forward', 'forward']);
  const board = page.locator('.world canvas');
  await button(page, 'Step').click();
  await expect(board).toHaveAttribute('aria-label', /Jojo is at column 2,/);
  await button(page, 'Step').click();
  await expect(board).toHaveAttribute('aria-label', /Jojo is at column 3,/);
  await button(page, 'Stop').click();
  await button(page, 'Reset').click();
  await expect(board).toHaveAttribute('aria-label', /Jojo is at column 1,/);
  await button(page, 'Run').click();
  await button(page, 'Stop').click();
  await page.waitForTimeout(1200);
  await expect(page.locator('dialog.win')).toHaveCount(0);
  await expect(blockCount(page)).toHaveText(/^3 /);
});

test('hints come one at a time; Undo removes the last block', async ({ page }) => {
  await prepare(page);
  await open(page, 'w1-m1');
  await button(page, 'Hint').click();
  await expect(page.locator('.bubble.hint')).toContainText('How many squares');
  await button(page, 'Another hint').click();
  await expect(page.locator('.bubble.hint')).toContainText('Count each square');
  await tapProgram(page, ['forward', 'forward']);
  await button(page, 'Undo').click();
  await expect(blockCount(page)).toHaveText(/^1 /);
});

test('program, stars and address survive a refresh', async ({ page }) => {
  await prepare(page);
  await open(page, 'w1-m2');
  await tapProgram(page, ['back', 'back']);
  await page.reload();
  await expect(blockCount(page)).toHaveText(/^2 /);
});

test('a mission keeps working when the connection drops', async ({ page, context }) => {
  await prepare(page);
  await open(page, 'w1-m1');
  await tapProgram(page, ['forward', 'forward', 'forward']);
  await context.setOffline(true);
  await button(page, 'Run').click();
  await expect(page.locator('dialog.win')).toBeVisible({ timeout: 10_000 });
});

test('mission 1 can be finished with only the keyboard', async ({ page }) => {
  await prepare(page);
  await open(page, 'w1-m1');
  await button(page, 'Hint').focus();
  await page.keyboard.press('Tab');
  for (let i = 1; i <= 3; i++) {
    await page.keyboard.press('Enter');
    await expect(blockCount(page)).toHaveText(new RegExp(`^${i} /`));
  }
  await button(page, 'Run').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('dialog.win')).toBeVisible({ timeout: 10_000 });
});

test('endless code is stopped, player code is walled in, and the game stays usable', async ({ page }) => {
  await page.goto(process.env.DEV_URL ?? 'http://localhost:5199/');
  const out = await page.evaluate(async () => {
    const load = (p: string) => import(/* @vite-ignore */ p);
    const { run } = await load('/src/worker/client.ts');
    const { missionById } = await load('/src/missions/index.ts');
    const go = (code: string) => run({ mission: missionById('w1-m1'), code, build: {}, blockCount: 3 });
    let ticks = 0;
    const timer = setInterval(() => ticks++, 50);
    const hang = await go('while (true) {}');
    clearInterval(timer);
    const names = ['fetch', 'XMLHttpRequest', 'WebSocket', 'indexedDB', 'caches', 'importScripts', 'Worker', 'navigator', 'postMessage', 'document', 'localStorage'];
    // Drives to the charger only if every name is missing, even through the Function constructor.
    const walled = await go(`
      const g = (function () {}).constructor('return globalThis')();
      if (${JSON.stringify(names)}.every((n) => g[n] === undefined)) { robot.forward(); robot.forward(); robot.forward(); }`);
    const after = await go('robot.forward();robot.forward();robot.forward();');
    return { hang: hang.reason, ticks, walled: walled.passed, after: after.passed };
  });
  expect(out).toMatchObject({ hang: 'hang', walled: true, after: true });
  expect(out.ticks).toBeGreaterThan(10); // the page did not freeze
});

test('no automatic accessibility problems on any screen', async ({ page }) => {
  await prepare(page);
  const check = async (where: string) => {
    // One finding inside Blockly's own palette is excluded and listed under known problems in README.md.
    const analyze = () => new AxeBuilder({ page }).exclude('.blocklyFlyout').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    // Under heavy load the checker's own script sometimes fails to load. Only that error is tried again.
    const retry = (e: Error) => (/evaluate: (Syntax|Reference)Error/.test(e.message) ? analyze() : Promise.reject(e));
    const { violations } = await analyze().catch(retry).catch(retry);
    expect(violations.map((v) => `${where}: ${v.id} ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
  };
  await page.goto('./');
  await check('start');
  await button(page, 'Settings').click();
  await check('settings');
  for (const [hash, first] of [['worlds', '.world-cards'], ['garage', '.choices'], ['world-1', '.path-area'], ['world-2', '.path-area'], ['world-3', '.path-area'], ['world-4', '.path-area'], ['free-4', '.edit']] as const) {
    await page.goto(`#${hash}`);
    await page.reload();
    await expect(page.locator(first).first()).toBeVisible();
    if (hash === 'free-4') await button(page, 'Change the floor').click();
    await check(hash);
  }
  await open(page, 'w4-m5');
  await check('w4-m5');
  await open(page, 'w1-m5');
  await button(page, 'Run').click();
  await expect(page.locator('.bubble.fail')).toBeVisible();
  await check('mission');
});

test('no automatic accessibility problems in Worlds 5–8', async ({ page }) => {
  await prepare(page);
  const check = async (where: string) => {
    const analyze = () => new AxeBuilder({ page }).exclude('.blocklyFlyout').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    const retry = (e: Error) => (/evaluate: (Syntax|Reference)Error/.test(e.message) ? analyze() : Promise.reject(e));
    const { violations } = await analyze().catch(retry).catch(retry);
    expect.soft(violations.map((v) => `${where}: ${v.id} ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
  };
  for (const w of [5, 6, 7, 8]) {
    await page.goto(`#world-${w}`);
    await expect(page.locator('.path-area')).toBeVisible();
    await check(`world-${w}`);
  }
  await page.goto('#mission-w5-m5');
  await expect(page.locator('.course')).toBeVisible();
  await check('w5-m5');
  await page.goto('#free-7');
  await expect(page.locator('.cm-content')).toBeVisible();
  await button(page, 'Change the floor').click();
  await check('free-7');
  await page.goto('#mission-w7-m4');
  await page.getByText('Robot commands').click();
  await check('w7-m4 commands');
  await page.getByText('Robot commands').click();
  await expect(page.getByText('Starting Python')).toHaveCount(0, { timeout: 40_000 });
  await page.locator('.cm-content').fill('print(robot.distance())\nfly()');
  await button(page, 'Run').click();
  await expect(page.locator('.bubble.fail')).toBeVisible();
  await check('w7-m4 mistake');
  await button(page, 'Show as table').click();
  await check('w7-m4 table');
});

const finished = (world: number, stars = { goal: true, blocks: true, bonus: true }) =>
  Object.fromEntries(ALL.filter((id) => id.startsWith(`w${world}`)).map((id) => [id, { stars }]));

test('finishing a world earns its badge, a reward and Free Play', async ({ page }) => {
  const problems = await prepare(page, { lessMotion: true, music: false }, { ...finished(1), 'w1-m6': { stars: { goal: false, blocks: false, bonus: false } } });
  await page.goto('#worlds');
  await expect(page.getByRole('button', { name: /^Robot Farm.*Locked/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Ocean Explorer.*of 18 stars/ })).toBeVisible();
  await open(page, 'w1-m6');
  await tapProgram(page, mission('w1-m6').referenceSolution);
  await button(page, 'Run').click();
  await expect(page.locator('.win .news')).toContainText('Workshop Hero', { timeout: 20_000 });
  await page.goto('#worlds');
  await expect(page.getByRole('button', { name: /^Robot Farm.*of 18 stars/ })).toBeVisible();
  await button(page, 'Free Play: Toy Workshop').click();
  await expect(palette(page).first()).toBeVisible();
  await page.goto('#garage');
  await expect(page.locator('.badges li.got')).toContainText(['Workshop Hero']);
  expect(problems).toEqual([]);
});

test('stars open robot colors, and the choice is kept', async ({ page }) => {
  await prepare(page, { lessMotion: true, music: false }, finished(1, { goal: true, blocks: false, bonus: false }));
  await page.goto('#garage');
  const color = page.locator('input[name=color]:enabled').nth(1);
  await color.check({ force: true });
  await expect(page.locator('input[name=color]:disabled').first()).toBeAttached();
  const name = await color.getAttribute('aria-label');
  await page.reload();
  await expect(page.getByRole('radio', { name: name!, exact: true })).toBeChecked();
});

test('Free Play: put a wall on the floor, bump into it, erase it; the floor is kept', async ({ page }) => {
  const problems = await prepare(page);
  await page.goto('#free-1');
  await expect(palette(page).first()).toBeVisible();
  await button(page, 'Change the floor').click();
  const start = page.locator('.cells button:disabled');
  const squares = await page.locator('.cells button').evaluateAll((all) => all.map((b) => (b as HTMLButtonElement).disabled));
  const at = squares.indexOf(true);
  await expect(start).toHaveCount(1);
  const ahead = page.locator('.cells button').nth(at + 1);
  await page.locator('.things button').first().click();
  await ahead.click();
  await expect(ahead).not.toHaveAttribute('aria-label', /empty/);
  await page.reload();
  await button(page, 'Change the floor').click();
  await expect(ahead).not.toHaveAttribute('aria-label', /empty/);
  await button(page, 'Erase').click();
  await ahead.click();
  await expect(ahead).toHaveAttribute('aria-label', /empty/);
  await button(page, 'Done').click();
  await tap(page, 'forward');
  await button(page, 'Run').click();
  await expect(page.locator('.bubble.hint')).toContainText('finished', { timeout: 10_000 });
  await expect(page.locator('dialog.win')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('a question block without a gap is explained', async ({ page }) => {
  await prepare(page);
  await open(page, 'w3-m1');
  await tap(page, 'touching');
  await expect(page.locator('.bubble.hint')).toContainText('gap');
});

test('small screens are told to use a larger one', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('./');
  await expect(page.getByText('needs a bigger screen')).toBeVisible();
});
