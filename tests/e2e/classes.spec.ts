import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Browser, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PICTURES } from '../../src/class/names';
import { CLASS_URL } from '../../src/class/config';
import { startBackend, type Backend } from '../backend';
import { button, open, prepare, tapProgram } from './helpers';

// The real built site talks to a real Postgres database running supabase/setup.sql.
// Only the network in between is replaced: requests to Supabase are answered here.
const test = base.extend<object, { db: Backend }>({
  db: [async ({}, use) => use(await startBackend()), { scope: 'worker' }],
});
const EMAIL = 'teacher@school.test';
const TABS = ['robot', 'carrot', 'shell', 'gear', 'apple', 'pumpkin', 'crystal', 'trophy', 'planet', 'flag', 'coral', 'compass'];
const name = (i: number) => PICTURES[i]![0]!.toUpperCase() + PICTURES[i]!.slice(1);

async function connect(page: Page, db: Backend, state = { online: true }) {
  const problems = await prepare(page, { lessMotion: true, music: false });
  await page.route(`${CLASS_URL}/**`, async (route) => {
    if (!state.online) return route.abort();
    const r = route.request();
    const url = new URL(r.url());
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    const body = r.postDataJSON() ?? {};
    const user = /^Bearer user-(.+)$/.exec((await r.allHeaders()).authorization ?? '')?.[1];
    const answer = (json: unknown, status = 200) => route.fulfill({ status, headers, body: JSON.stringify(json) });
    if (url.pathname === '/auth/v1/otp') {
      if (body.email.includes('blocked')) return answer({ error_code: 'email_address_not_authorized' }, 400);
      return answer({});
    }
    if (url.pathname === '/auth/v1/token') return answer({ access_token: body.refresh_token.replace('refresh', 'user'), refresh_token: body.refresh_token, expires_in: 3600 });
    if (url.pathname === '/auth/v1/logout') return answer({});
    try {
      return await answer(await db.rpc(url.pathname.split('/').pop()!, body, { user }));
    } catch (e) {
      return answer({ code: '42501', message: String(e) }, 403);
    }
  });
  return { problems: () => problems.filter((p) => !p.includes(CLASS_URL) && !p.includes('Failed to load resource')), state };
}
/** Follows the emailed link: the browser arrives with the sign-in in the address. */
async function asTeacher(page: Page, db: Backend, email = EMAIL, approved = true) {
  const id = await db.teacher(email, approved);
  await page.goto(`./#access_token=user-${id}&expires_in=3600&refresh_token=refresh-${id}&token_type=bearer&type=magiclink`);
  await expect(page).toHaveURL(/#teacher$/);
  return id;
}
async function makeClass(page: Page, title: string, ages = '5–7') {
  await page.getByLabel('Class name').fill(title);
  await page.getByLabel('Ages').selectOption({ label: ages });
  await button(page, 'Create class').click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  return (await page.locator('.class-head .code').textContent())!;
}
const tapSecret = async (page: Page, secret: number[]) => {
  for (const [n, i] of secret.entries()) {
    await button(page, name(i)).click();
    if (n < 3) await expect(page.locator('.slots .full')).toHaveCount(n + 1);
  }
};
async function join(page: Page, code: string, secret = [1, 2, 3, 3]) {
  await page.goto('./#start');
  await button(page, 'Join my class').click();
  await page.locator('.code-box').fill(code.toLowerCase());
  await button(page, 'Next').click();
  await button(page, 'Yes, I am new').click();
  const nickname = (await page.locator('.names button').first().textContent())!;
  await page.locator('.names button').first().click();
  await tapSecret(page, secret);
  await expect(page.getByRole('heading', { name: 'Tap the same 4 pictures again' })).toBeVisible();
  await tapSecret(page, secret);
  await expect(page.getByRole('heading', { name: 'You are in!' })).toBeVisible();
  await expect(page.locator('.slots .full img, .slots .full .sprite').first()).toBeVisible();
  await button(page, 'Play').click();
  return nickname;
}
async function comeBack(page: Page, code: string, nickname: string, secret: number[]) {
  await page.goto('./#join');
  await page.locator('.code-box').fill(code);
  await button(page, 'Next').click();
  const old = button(page, 'No, I have a nickname');
  await expect(old.or(page.getByLabel('First word'))).toBeVisible();
  if (await old.isVisible()) await old.click();
  const [word, animal, number] = nickname.split(' ');
  await page.getByLabel('First word').selectOption(word!);
  await page.getByLabel('Animal').selectOption(animal!);
  await page.getByLabel('Number').selectOption(number!);
  await button(page, 'Next').click();
  await tapSecret(page, secret);
}
const newPage = async (browser: Browser, page: Page) => (await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: page.viewportSize() })).newPage();
async function winFirst(page: Page) {
  await open(page, 'w1-m1');
  await tapProgram(page, ['forward', 'forward', 'forward']);
  await button(page, 'Run').click();
  await expect(page.locator('dialog.win')).toBeVisible({ timeout: 15_000 });
}

const shot = (page: Page, file: string) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${file}-${page.viewportSize()!.width}.png` }) : undefined);

test('the pictures for secrets keep their order', () => expect(PICTURES).toEqual(TABS));

test('student journey: join, play, leave, and return on another device', async ({ page, browser, db }) => {
  const teacher = await newPage(browser, page);
  await connect(teacher, db);
  await asTeacher(teacher, db);
  const code = await makeClass(teacher, 'Journey');

  const { problems } = await connect(page, db);
  const nickname = await join(page, code);
  await expect(page.locator('.saved-state')).toContainText(nickname);
  await expect(page.getByRole('button', { name: /^Ocean Explorer.*[Ll]ocked/ })).toBeVisible(); // ages 5–7 start in World 1
  await winFirst(page);
  await page.goto('./#worlds');
  await expect(page.locator('.saved-state')).toContainText('Saved in your class', { timeout: 15_000 });
  await page.goto('./#start');
  await button(page, 'Change player').click();
  await button(page, 'Sign out').click();
  await expect(button(page, 'Join my class')).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k !== 'robot-quest').concat(Object.keys(JSON.parse(localStorage['robot-quest']!).missions)))).toEqual([]);

  const other = await newPage(browser, page);
  await connect(other, db);
  await comeBack(other, code, nickname, [1, 2, 3, 4]);
  await expect(other.locator('.problem')).toContainText('do not go together');
  await button(other, 'Next').click();
  await tapSecret(other, [1, 2, 3, 3]);
  await expect(other.getByRole('button', { name: /^Toy Workshop.*3 of 18/ })).toBeVisible();
  await other.goto('./#mission-w1-m1');
  await expect(other.locator('.code-foot .chip b')).toHaveText(/^3 /); // the program came along
  expect(problems()).toEqual([]);
});

test('teacher journey: create a class, see progress and code, manage a student, delete the class', async ({ page, browser, db }) => {
  const { problems } = await connect(page, db);
  await page.goto('./#teacher');
  await page.getByLabel('Email address').fill(EMAIL);
  await button(page, 'Send me a link').click();
  await expect(page.getByText('Check your email')).toBeVisible();
  await asTeacher(page, db);
  const code = await makeClass(page, 'Tuesday group');
  await button(page, 'Show code').click();
  await expect(page.locator('.full-code .code')).toHaveText(code);
  await shot(page, 'c-code');
  await button(page, 'Close').click();

  const student = await newPage(browser, page);
  await connect(student, db);
  const nickname = await join(student, code);
  await winFirst(student);
  await student.goto('./#mission-w1-m2');
  await tapProgram(student, ['forward']);
  for (let i = 0; i < 5; i++) {
    await button(student, 'Run').click();
    await expect(student.locator('.bubble.fail')).toBeVisible({ timeout: 15_000 });
    await button(student, 'Reset').click();
  }
  const cell = page.getByRole('button', { name: new RegExp(`^${nickname}, mission 1.1: 3 of 3 stars`) });
  await expect(cell).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.problem')).toContainText(`${nickname} (1.2)`, { timeout: 15_000 });

  await shot(page, 'c-class');
  await cell.click();
  await expect(page.locator('.work-blocks .rq_forward')).toHaveCount(3);
  await shot(page, 'c-work');
  await page.keyboard.press('Escape');
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Export as CSV').click()]);
  const text = readFileSync((await file.path())!, 'utf8');
  expect(text).toContain(`"${nickname}","1","1","Wake Up, Jojo!","1","1","1","1","0"`);
  expect(text.split('\r\n')).toHaveLength(3);

  await button(page, `Manage ${nickname}`).click();
  await page.getByRole('checkbox', { name: '5. Smart Factory' }).check();
  await expect(page.getByText('Saved.', { exact: true })).toBeVisible();
  await button(page, 'Reset picture secret').click();
  await expect(page.getByText('Reset. The student can now')).toBeVisible();
  await page.keyboard.press('Escape');

  // The student is asked to sign in again, chooses new pictures, and finds the opened world.
  await student.goto('./#worlds');
  await student.reload();
  await button(student, 'Sign in again').click();
  await button(student, 'Next').click();
  await button(student, 'Next').click();
  await tapSecret(student, [9, 9, 9, 9]);
  await expect(student.getByRole('heading', { name: /Tap 4 new pictures/ })).toBeVisible();
  await tapSecret(student, [5, 6, 7, 8]);
  await expect(student.getByRole('heading', { name: 'Tap the same 4 pictures again' })).toBeVisible();
  await tapSecret(student, [5, 6, 7, 8]);
  await expect(student.getByRole('button', { name: /^Smart Factory/ })).toHaveAttribute('aria-disabled', 'false');

  await button(page, 'Delete class').click();
  await expect(page.locator('.confirm')).toContainText('Students in it: 1');
  await button(page, 'Yes, delete everything').click();
  await expect(page.getByRole('heading', { name: 'My classes' })).toBeVisible();
  await expect(page.locator('.class-list', { hasText: 'Tuesday group' })).toHaveCount(0);
  expect((await db.db.query('select 1 from quest.classes where code = $1', [code])).rows).toEqual([]);
  await button(page, 'Sign out').click();
  await expect(page.getByLabel('Email address')).toBeVisible();
  expect(problems()).toEqual([]);
});

test('a lost connection never stops a mission, and progress arrives later', async ({ page, browser, db }) => {
  const teacher = await newPage(browser, page);
  await connect(teacher, db);
  await asTeacher(teacher, db);
  const code = await makeClass(teacher, 'Offline');
  const { state } = await connect(page, db);
  await join(page, code);
  await expect(page.locator('.saved-state')).toContainText('Saved in your class');
  state.online = false;
  await winFirst(page);
  await page.goto('./#start');
  await button(page, 'Change player').click();
  await button(page, 'Sign out').click();
  await expect(page.locator('dialog')).toContainText('has not reached the class yet');
  await button(page, 'Keep playing').click();
  await page.reload();
  state.online = true;
  await page.goto('./#worlds');
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await expect(page.locator('.saved-state')).toContainText('Saved in your class', { timeout: 15_000 });
  await expect(teacher.getByRole('button', { name: /mission 1.1: 3 of 3 stars/ })).toBeVisible({ timeout: 15_000 });
});

test('clear messages: wrong code, closed class, no connection, blocked email, old link, not approved', async ({ page, db }) => {
  const { state } = await connect(page, db);
  await page.goto('./#join');
  await page.locator('.code-box').fill('CCCCCC');
  await button(page, 'Next').click();
  await expect(page.locator('.problem')).toContainText('No class has that code');
  state.online = false;
  await button(page, 'Next').click();
  await expect(page.locator('.problem')).toContainText('No connection');
  state.online = true;
  await page.goto('./#teacher');
  await page.getByLabel('Email address').fill('blocked@school.test');
  await button(page, 'Send me a link').click();
  await expect(page.locator('.problem')).toContainText('cannot send to this address');
  await page.goto('about:blank');
  await page.goto('./#error=access_denied&error_code=otp_expired&error_description=x');
  await expect(page.locator('.problem')).toContainText('expired or was already used');
  await page.goto('about:blank');
  await asTeacher(page, db, 'stranger@else.test', false);
  await expect(page.locator('.problem')).toContainText('not approved');
});

test('Try It progress on a shared device stays apart from a student', async ({ page, browser, db }) => {
  const teacher = await newPage(browser, page);
  await connect(teacher, db);
  await asTeacher(teacher, db);
  const code = await makeClass(teacher, 'Shared');
  await connect(page, db);
  await winFirst(page);
  await join(page, code);
  await expect(page.getByRole('button', { name: /^Toy Workshop.* 0 of 18/ })).toBeVisible();
  await page.goto('./#start');
  await button(page, 'Change player').click();
  await button(page, 'Sign out').click();
  await button(page, 'Try It').click();
  await expect(page.getByRole('button', { name: /^Toy Workshop.* 3 of 18/ })).toBeVisible();
});

test('no automatic accessibility problems on class pages, and teacher pages work on a phone', async ({ page, browser, db }) => {
  await connect(page, db);
  const check = async (p: Page, where: string) => {
    const analyze = () => new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    const { violations } = await analyze().catch(analyze);
    expect.soft(violations.map((v) => `${where}: ${v.id} ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
  };
  for (const [hash, ready] of [['start', '.start'], ['join', '.code-box'], ['privacy', 'article'], ['skills', '.skills'], ['teacher', '.signin']] as const) {
    await page.goto(`./#${hash}`);
    await expect(page.locator(ready)).toBeVisible();
    await shot(page, `c-${hash}`);
    await check(page, hash);
  }
  await page.goto('./#skills');
  await page.getByLabel('World').selectOption('7');
  await page.locator('summary').first().click();
  await expect(page.locator('.work-python')).toContainText('robot.');
  await page.goto('about:blank');
  await asTeacher(page, db);
  const code = await makeClass(page, 'Access', '14–17');
  const student = await newPage(browser, page);
  await connect(student, db);
  await student.goto('./#join');
  await student.locator('.code-box').fill(code);
  await button(student, 'Next').click();
  await button(student, 'Yes, I am new').click();
  await shot(student, 'c-names');
  await check(student, 'names');
  await student.locator('.names button').first().click();
  await shot(student, 'c-secret');
  await check(student, 'secret');
  await tapSecret(student, [1, 1, 1, 1]);
  await tapSecret(student, [1, 1, 1, 1]);
  await button(student, 'Play').click();
  await expect(page.locator('tbody tr')).toHaveCount(1, { timeout: 15_000 });
  await check(page, 'class');
  await page.getByRole('button', { name: /^Manage/ }).click();
  await shot(page, 'c-manage');
  await check(page, 'manage');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.locator('tbody tr')).toBeVisible();
  await shot(page, 'c-phone');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
