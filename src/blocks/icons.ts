import type { CourseCommand } from '../engine/course';
import type { Command } from '../engine/types';
import { C } from '../ui/tokens';

// Picture-block art. Arrows are shown from the robot's point of view.
const svg = (body: string) =>
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" fill="none" stroke="${C.navy}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
  );
const arrow = (d: string, fill: string = '#fff') => `<path d="${d}" fill="${fill}"/>`;
const bend = `<path d="M22 58V38c0-10 6-16 16-16h2V9l19 18-19 18V33h-2c-3 0-5 2-5 5v20z" fill="#fff"/>`;
const claw = (open: boolean) =>
  open
    ? `<path d="M32 4v12M22 16h20M22 16 8 26l5 12M42 16l14 10-5 12" stroke-width="6"/>`
    : `<path d="M32 4v12M22 16h20M22 16l-6 12 10 12M42 16l6 12-10 12" stroke-width="6"/>`;
const box = (y: number) => `<rect x="21" y="${y}" width="22" height="18" rx="4" fill="${C.orange}"/>`;
const loop = `<path d="M50 32a18 18 0 1 1-6-13.4" stroke-width="13"/><path d="M50 32a18 18 0 1 1-6-13.4" stroke="#fff" stroke-width="6"/><path d="M37 21l15 4 1-16z" fill="#fff"/>`;
const eye = `<path d="M6 32s10-17 26-17 26 17 26 17-10 17-26 17S6 32 6 32z" fill="#fff"/><circle cx="32" cy="32" r="8" fill="${C.navy}"/>`;
const ask = `<path d="M32 4 60 32 32 60 4 32z" fill="#fff"/><path d="M24 26c0-11 16-11 16-1 0 6-8 6-8 12M32 46v.5" stroke-width="5"/>`;

export const BLOCK_ICONS: Record<Command | 'start' | 'drive_cm' | 'turn_deg' | 'wait' | 'light' | 'heading', string> & Partial<Record<CourseCommand, string>> = {
  start: svg(`<path d="M16 58V8" stroke-width="6"/><path d="M18 10c12-7 20 7 34 0v24c-14 7-22-7-34 0z" fill="${C.teal}"/>`),
  forward: svg(arrow('M32 5 55 30H42v28H22V30H9z')),
  back: svg(arrow('M32 59 9 34h13V6h20v28h13z', C.mist)),
  turn_right: svg(bend),
  turn_left: svg(`<g transform="translate(64 0) scale(-1 1)">${bend}</g>`),
  pick_up: svg(`${box(28)}${claw(false)}<path d="M32 62V52M26 57l6-6 6 6"/>`),
  drop: svg(`${claw(true)}${box(40)}<path d="M32 24v10M27 30l5 5 5-5"/>`),
  repeat: svg(loop),
  until: svg(loop),
  if: svg(ask),
  if_else: svg(ask),
  touching: svg(`<path d="M8 32h30M30 22l10 10-10 10" stroke-width="6"/><path d="M50 10v44" stroke-width="9"/>`),
  distance: svg(`<path d="M12 32h40M20 22 10 32l10 10M44 22l10 10-10 10" stroke-width="5"/>`),
  color: svg(eye),
  drive_cm: svg(`${arrow('M32 4 48 22H38v18H26V22H16z')}<path d="M8 46h48v13H8z" fill="#fff"/><path d="M18 47v5M28 47v7M38 47v5M48 47v7"/>`),
  turn_deg: svg(`<path d="M12 52h40" stroke-width="6"/><path d="M12 52 44 18" stroke-width="6"/><path d="M38 52c0-9-3-14-8-19"/>`),
  wait: svg(`<circle cx="32" cy="34" r="22" fill="#fff"/><path d="M32 22v13l9 5M26 6h12" stroke-width="5"/>`),
  light: svg(`<circle cx="32" cy="32" r="12" fill="#fff"/><path d="M32 6v7M32 51v7M6 32h7M51 32h7M14 14l5 5M45 45l5 5M50 14l-5 5M19 45l-5 5" stroke-width="5"/>`),
  heading: svg(`<circle cx="32" cy="32" r="25" fill="#fff"/><path d="M32 12 40 34H24z" fill="${C.orange}"/><path d="M32 52 24 34h16z" fill="${C.mist}"/>`),
};
