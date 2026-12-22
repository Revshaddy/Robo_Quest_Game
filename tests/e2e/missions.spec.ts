import { expect, test } from '@playwright/test';
import { ALL, blockCount, button, mission, open, prepare, tap, tapProgram } from './helpers';

const won = '.win .star-list li.on';
const win = (page: import('@playwright/test').Page) => expect(page.locator('dialog.win')).toBeVisible({ timeout: 38_000 });

for (const id of ALL.filter((id) => mission(id).type !== 'fix')) {
  test(`${id} can be built by tapping and won`, async ({ page }) => {
    const problems = await prepare(page);
    await open(page, id);
    await tapProgram(page, mission(id).referenceSolution);
    await button(page, 'Run').click();
    await win(page);
    expect(await page.locator(won).count()).toBeGreaterThanOrEqual(1);
    expect(problems).toEqual([]);
  });
}

/** The one repair each broken program needs, made with the real controls. */
const FIXES: Record<string, (page: import('@playwright/test').Page) => Promise<void>> = {
  'w1-m4': (p) => swapLast(p, 'turn_right', 'turn_left'),
  'w2-m4': (p) => swapLast(p, 'turn_right', 'turn_left'),
  'w3-m4': (p) => pick(p, '.rq_repeat .rq_repeat', '3'),
  'w4-m4': (p) => pick(p, '.rq_color', mission('w4-m4').referenceSolution.flatMap((s) => JSON.stringify(s).match(/"color":"(\w+)"/)?.[1] ?? [])[0]!),
};
async function swapLast(page: import('@playwright/test').Page, wrong: string, right: string) {
  // Connected blocks nest inside each other and inner blocks come first, so the last picture is its own.
  await page.locator(`.rq_start .rq_${wrong}`).last().locator('image').last().click({ force: true });
  await button(page, 'Remove block').click();
  await tap(page, right);
}
async function pick(page: import('@playwright/test').Page, block: string, value: string) {
  await page.locator(`.rq_start ${block}`).last().locator('.blocklyDropdownField').first().click({ force: true });
  await page.locator('.blocklyMenuItem').filter({ hasText: value }).click();
}
for (const [id, fix] of Object.entries(FIXES)) {
  test(`${id} fails as given, and one repair wins it`, async ({ page }) => {
    const problems = await prepare(page);
    await open(page, id);
    const count = (await blockCount(page).textContent())!;
    await button(page, 'Run').click();
    await expect(page.locator('.bubble.fail')).toBeVisible({ timeout: 30_000 });
    await fix(page);
    await expect(blockCount(page)).toHaveText(count);
    await button(page, 'Run').click();
    await win(page);
    expect(problems).toEqual([]);
  });
}

test('w1-m5: big wheels win by the short road; small wheels get stuck on it', async ({ page }) => {
  await prepare(page);
  await open(page, 'w1-m5');
  await tapProgram(page, Array(5).fill('forward'));
  await button(page, 'Run').click();
  await expect(page.locator('.bubble.fail')).toContainText('bumps', { timeout: 10_000 });
  await page.getByRole('radio', { name: /Big wheels/ }).check();
  await expect(blockCount(page)).toHaveText(/^5 /); // the program is kept
  await button(page, 'Run').click();
  await win(page);
});

test('a program that only fits round 1 stops in round 2', async ({ page }) => {
  await prepare(page);
  await open(page, 'w3-m1');
  await tapProgram(page, ['forward', 'forward', 'forward']);
  await button(page, 'Run').click();
  await expect(page.locator('.bubble.fail')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.rounds')).toContainText(/Round [23] of 3/);
});
