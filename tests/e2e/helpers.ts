import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Mission, Program } from '../../src/engine/types';

export const mission = (id: string): Mission => JSON.parse(readFileSync(`src/missions/world${id[1]}/${id}.json`, 'utf8'));
export const ALL = [1, 2, 3, 4].flatMap((w) => [1, 2, 3, 4, 5, 6].map((m) => `w${w}-m${m}`));
export const palette = (page: Page) => page.locator('.blocklyFlyout .blocklyDraggable');
export const paletteBlock = (page: Page, command: string) => page.locator(`.blocklyFlyout .rq_${command}`);
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
export const blockCount = (page: Page) => page.locator('.code-foot .chip b');

/** Opens every mission, turns off movement, and records any error the page reports. */
export async function prepare(page: Page, settings: object = { unlockAll: true, lessMotion: true, music: false }, missions: object = {}) {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('request', (r) => {
    if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url())) problems.push(`outside request: ${r.url()}`);
  });
  await page.addInitScript(
    ([settings, missions]) => {
      if (!localStorage.getItem('robot-quest')) localStorage.setItem('robot-quest', JSON.stringify({ version: 1, settings, missions }));
    },
    [settings, missions],
  );
  return problems;
}

export async function open(page: Page, id: string) {
  await page.goto(`#mission-${id}`);
  await expect(palette(page).first()).toBeVisible();
}

/** Taps the middle of a palette block, scrolling the palette first when the block is out of sight. */
export async function tap(page: Page, command: string) {
  const area = (await page.locator('.blocks').boundingBox())!;
  for (let i = 0; ; i++) {
    const b = (await paletteBlock(page, command).boundingBox())!;
    const y = b.y + b.height / 2;
    const off = y < area.y + 12 ? y - area.y - 60 : y > area.y + area.height - 12 ? y - area.y - area.height + 60 : 0;
    if (!off) return page.mouse.click(b.x + b.width / 2, y);
    expect(i, `${command} can be scrolled into view`).toBeLessThan(6);
    await page.mouse.move(area.x + 30, area.y + 100);
    await page.mouse.wheel(0, off);
    await page.waitForTimeout(60);
  }
}

/** Builds a program by tapping, as a child would, including loops, questions, numbers and the "else" part. */
export async function tapProgram(page: Page, program: Program) {
  let n = Number((await blockCount(page).textContent())!.split('/')[0]);
  const add = async (c: string) => {
    await tap(page, c);
    await expect(blockCount(page)).toHaveText(new RegExp(`^${++n} /`));
  };
  const leave = async (levels: number) => {
    for (let i = 0; i < levels; i++) await button(page, 'Continue below').click();
  };
  /** The block just added carries the cursor outline, or sits inside the block that does. */
  const choose = async (type: string, field: number, value: string) => {
    const el = page.locator(`.rq_start .rq_${type}`).last().locator('.blocklyDropdownField').nth(field);
    if ((await el.textContent())!.includes(value)) return;
    await el.click({ force: true });
    await page.locator('.blocklyMenuItem').filter({ hasText: value }).last().click();
  };
  /** Returns how many loops are still open at the end. */
  const seq = async (p: Program): Promise<number> => {
    let open = 0;
    for (const s of p) {
      await leave(open);
      open = 0;
      if (typeof s === 'string') {
        await add(s);
        continue;
      }
      const c = 'repeat' in s ? null : 'until' in s ? s.until : s.if;
      const more = 'if' in s ? s.else : undefined;
      await add('repeat' in s ? 'repeat' : 'until' in s ? 'until' : more ? 'if_else' : 'if');
      if ('repeat' in s) await choose('repeat', 0, String(s.repeat));
      if (c) {
        const type = 'touching' in c ? 'touching' : 'color' in c ? 'color' : 'distance';
        await add(type);
        if ('color' in c) await choose('color', 0, c.color);
        if ('distance' in c) {
          await choose('distance', 0, c.distance);
          await choose('distance', 1, String(c.than));
        }
      }
      open = 1 + (await seq(s.do));
      if (more) {
        await leave(open);
        open = 1 + (await seq(more));
      }
    }
    return open;
  };
  await seq(program);
}
