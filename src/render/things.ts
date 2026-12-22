import type { Color, Thing } from '../engine/types';
import { C } from '../ui/tokens';
import { drawRobot, type RobotLook } from './robots';
import { box, dot, down, drawGear, poly, shape, WORKSHOP, type Ctx } from './sprites';

export const SORT_COLORS: Record<Color, string> = { red: '#e2503f', blue: '#3b86e0', green: '#35ad66' };

/** Each color always has the same shape, so color is never the only clue. */
function mark(c: Ctx, color: Color, x: number, y: number, r: number, line = 3) {
  c.save();
  c.translate(x, y);
  if (color === 'red') dot(c, 0, 0, r, '#fff', line);
  else if (color === 'blue') box(c, -r * 0.9, -r * 0.9, r * 1.8, r * 1.8, 1.5, '#fff', line);
  else poly(c, [0, -r * 1.1, r * 1.1, r * 0.85, -r * 1.1, r * 0.85], '#fff', line);
  c.restore();
}
const line = (c: Ctx, points: number[], color: string, width: number) => {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = 'round';
  c.stroke();
};

type Draw = (c: Ctx, color: Color) => void;
const MORE: Record<string, Draw> = {
  // ----- farm -----
  carrot(c) {
    for (const x of [-12, 0, 12]) line(c, [0, -14, x, -36], C.navy, 11), line(c, [0, -14, x, -36], '#3fae62', 5);
    c.beginPath();
    c.moveTo(-16, -14);
    c.quadraticCurveTo(0, -24, 16, -14);
    c.quadraticCurveTo(12, 16, 0, 36);
    c.quadraticCurveTo(-12, 16, -16, -14);
    shape(c, C.orange, 5);
    line(c, [-10, 0, -2, 0], C.navy, 3);
    line(c, [3, 11, 8, 11], C.navy, 3);
  },
  pumpkin(c) {
    line(c, [0, -20, 5, -33], C.navy, 13);
    line(c, [0, -20, 5, -33], '#3fae62', 6);
    for (const [x, w] of [[-17, 15], [17, 15], [0, 15]] as const) {
      c.beginPath();
      c.ellipse(x, 4, w, 25, 0, 0, 7);
      shape(c, down(c, C.amber, C.orange), 5);
    }
  },
  apple(c) {
    line(c, [0, -16, 3, -32], C.navy, 6);
    c.beginPath();
    c.ellipse(13, -28, 10, 5, -0.5, 0, 7);
    shape(c, '#3fae62', 4);
    c.beginPath();
    c.moveTo(0, -14);
    c.bezierCurveTo(-34, -30, -36, 28, -8, 30);
    c.quadraticCurveTo(0, 26, 8, 30);
    c.bezierCurveTo(36, 28, 34, -30, 0, -14);
    shape(c, '#e2503f', 5);
    dot(c, -14, -2, 4, 'rgba(255,255,255,.8)');
  },
  hay(c) {
    box(c, -40, -30, 80, 62, 14, '#f3c65e', 5);
    for (const y of [-14, 2, 18]) line(c, [-26, y, -6, y + 3], '#b98624', 3), line(c, [8, y + 4, 26, y], '#b98624', 3);
    for (const x of [-15, 15]) line(c, [x, -28, x, 30], C.navy, 5);
  },
  fence(c) {
    for (const y of [-12, 14]) box(c, -44, y - 6, 88, 12, 4, '#d99a55', 4);
    for (const x of [-28, 0, 28]) poly(c, [x - 9, 34, x - 9, -24, x, -36, x + 9, -24, x + 9, 34], '#eeb673', 4);
  },
  barrow(c) {
    line(c, [22, 6, 42, 26], C.navy, 7);
    poly(c, [-38, -20, 38, -20, 24, 16, -24, 16], down(c, C.cyan, C.teal), 5);
    box(c, -43, -26, 86, 11, 5, C.teal, 5);
    dot(c, -8, 25, 12, C.navy);
    dot(c, -8, 25, 5, C.amber);
    line(c, [20, 18, 20, 36], C.navy, 6);
  },
  // ----- ocean -----
  coral(c) {
    const arms = [[0, 36, 0, -30], [0, 14, -22, -4, -22, -24], [0, 4, 22, -12, 22, -30], [-22, -4, -34, -14], [22, -12, 34, -16]];
    for (const a of arms) line(c, a, C.navy, 21);
    for (const a of arms) line(c, a, C.orange, 12);
    for (const [x, y] of [[0, -28], [-22, -22], [22, -28], [0, 10]] as const) dot(c, x, y, 3, '#ffd9c7');
  },
  rock(c) {
    poly(c, [-40, 26, -34, -10, -14, -32, 12, -26, 34, -8, 40, 28, 14, 37, -20, 36], down(c, '#a9b7cf', '#74839f'), 5);
    line(c, [-14, -14, -4, -4, -10, 8], C.navy, 4);
    line(c, [12, 4, 22, 14], C.navy, 4);
  },
  shell(c) {
    c.beginPath();
    c.moveTo(-9, 26);
    c.lineTo(-30, 2);
    c.quadraticCurveTo(-28, -28, 0, -28);
    c.quadraticCurveTo(28, -28, 30, 2);
    c.lineTo(9, 26);
    c.closePath();
    shape(c, down(c, '#ffd9e6', '#f39cbc', -28, 26), 5);
    for (const x of [-16, 0, 16]) line(c, [x * 0.3, 22, x, -18], C.navy, 3);
    box(c, -12, 22, 24, 10, 4, '#f39cbc', 4);
  },
  // ----- city -----
  can(c, color) {
    box(c, -19, -28, 38, 58, 9, SORT_COLORS[color], 5);
    c.beginPath();
    c.ellipse(0, -26, 19, 7, 0, 0, 7);
    shape(c, '#dbe4f0', 4);
    mark(c, color, 0, 5, 10);
  },
  bottle(c, color) {
    box(c, -7, -39, 14, 16, 3, C.mist, 4);
    c.beginPath();
    c.moveTo(-8, -24);
    c.quadraticCurveTo(-20, -14, -20, 0);
    c.lineTo(-20, 26);
    c.quadraticCurveTo(-20, 33, -13, 33);
    c.lineTo(13, 33);
    c.quadraticCurveTo(20, 33, 20, 26);
    c.lineTo(20, 0);
    c.quadraticCurveTo(20, -14, 8, -24);
    c.closePath();
    shape(c, SORT_COLORS[color], 5);
    mark(c, color, 0, 9, 10);
  },
  bin(c, color) {
    const fill = color ? SORT_COLORS[color] : '#8b9bb8';
    poly(c, [-34, -20, 34, -20, 28, 40, -28, 40], fill, 5);
    box(c, -41, -36, 82, 17, 7, fill, 5);
    if (color) mark(c, color, 0, 10, 15, 4);
    else for (const x of [-12, 0, 12]) line(c, [x, -8, x * 0.85, 28], C.navy, 4);
  },
  pad(c, color) {
    box(c, -43, -43, 86, 86, 13, SORT_COLORS[color], 4);
    mark(c, color, 0, 0, 24, 4);
  },
  cone(c) {
    box(c, -36, 24, 72, 13, 5, C.orange, 5);
    poly(c, [-8, -36, 8, -36, 24, 24, -24, 24], C.orange, 5);
    poly(c, [-13, -14, 13, -14, 18, 5, -18, 5], '#fff', 4);
  },
  building(c) {
    box(c, -36, -40, 72, 80, 6, down(c, '#7fa9dc', '#5a84bb'), 5);
    for (const x of [-20, 0, 20]) for (const y of [-24, -4]) box(c, x - 6, y - 6, 12, 13, 2, '#ffe39c', 3);
    box(c, -9, 16, 18, 24, 3, C.deep, 4);
  },
  speedBump(c) {
    box(c, -17, -42, 34, 84, 15, '#ffd057', 5);
    for (const y of [-26, -4, 18]) poly(c, [-14, y + 12, 14, y, 14, y + 9, -14, y + 21], C.navy, 0);
  },
  stop(c) {
    poly(c, [-15, -36, 15, -36, 36, -15, 36, 15, 15, 36, -15, 36, -36, 15, -36, -15], '#e2503f', 5);
    box(c, -14, -14, 28, 28, 4, '#fff', 4);
  },
  // ----- ideas and parts -----
  loop(c) {
    c.beginPath();
    c.arc(0, 2, 25, -0.5, 4.9);
    c.lineCap = 'round';
    c.strokeStyle = C.navy;
    c.lineWidth = 21;
    c.stroke();
    c.strokeStyle = C.teal;
    c.lineWidth = 11;
    c.stroke();
    poly(c, [4, -40, 4, -8, 26, -25], C.teal, 5);
  },
  gripper(c) {
    box(c, -9, 6, 18, 34, 5, C.deep, 4);
    for (const s of [-1, 1]) line(c, [0, 6, s * 24, -8, s * 9, -34], C.navy, 16), line(c, [0, 6, s * 24, -8, s * 9, -34], C.cyan, 7);
  },
  basket(c) {
    c.beginPath();
    c.arc(0, -8, 26, Math.PI, 0);
    c.strokeStyle = C.navy;
    c.lineWidth = 7;
    c.stroke();
    poly(c, [-38, -8, 38, -8, 28, 34, -28, 34], '#d99a55', 5);
    for (const x of [-14, 0, 14]) line(c, [x * 1.3, -4, x, 30], C.navy, 3);
    line(c, [-32, 12, 32, 12], C.navy, 3);
  },
  touchSensor(c) {
    line(c, [0, 30, 0, -8], C.navy, 9);
    dot(c, 0, -16, 15, C.orange, 5);
    box(c, -24, 20, 48, 18, 6, C.deep, 5);
  },
  distanceSensor(c) {
    box(c, -36, 2, 72, 32, 9, C.deep, 5);
    for (const x of [-17, 17]) dot(c, x, 18, 11, C.cyan, 4);
    for (const r of [15, 27]) {
      c.beginPath();
      c.arc(0, 2, r, Math.PI * 1.2, Math.PI * 1.8);
      c.strokeStyle = C.navy;
      c.lineWidth = 6;
      c.stroke();
    }
  },
  // ----- worlds 5–8 -----
  ruler(c) {
    c.rotate(-0.5);
    box(c, -42, -14, 84, 28, 4, '#ffd08a', 5);
    for (let i = 0; i < 7; i++) line(c, [-33 + i * 11, -11, -33 + i * 11, i % 2 ? -3 : 3], C.navy, 3);
  },
  box(c) {
    box(c, -32, -28, 64, 58, 5, down(c, '#e7b374', '#c98f4c'), 5);
    box(c, -8, -28, 16, 58, 0, C.cyan, 3);
    line(c, [-32, -8, 32, -8], C.navy, 3);
  },
  kit(c) {
    line(c, [-12, -24, -12, -34, 12, -34, 12, -24], C.navy, 6);
    box(c, -36, -24, 72, 54, 8, '#fff', 5);
    poly(c, [-7, -14, 7, -14, 7, -4, 17, -4, 17, 10, 7, 10, 7, 20, -7, 20, -7, 10, -17, 10, -17, -4, -7, -4], '#1f8a4c', 0);
  },
  crystal(c) {
    poly(c, [0, -40, 20, -14, 14, 32, -14, 32, -20, -14], down(c, '#d8f7ff', C.cyan), 5);
    poly(c, [20, 0, 36, 10, 30, 34, 14, 32], C.blue, 4);
    line(c, [0, -36, 0, 28], C.navy, 3);
    line(c, [-18, -13, 0, -4, 18, -13], C.navy, 3);
  },
  trophy(c) {
    for (const s of [-1, 1]) line(c, [s * 20, -26, s * 37, -26, s * 34, -6, s * 16, 2], C.navy, 6);
    c.beginPath();
    c.moveTo(-24, -36);
    c.lineTo(24, -36);
    c.quadraticCurveTo(24, 8, 0, 12);
    c.quadraticCurveTo(-24, 8, -24, -36);
    shape(c, down(c, '#ffd58f', C.amber, -36, 12), 5);
    box(c, -5, 12, 10, 12, 1, C.amber, 4);
    box(c, -22, 24, 44, 14, 4, C.deep, 5);
  },
  line(c) {
    c.beginPath();
    c.moveTo(-40, 30);
    c.bezierCurveTo(10, 30, -14, -28, 40, -28);
    c.lineCap = 'round';
    c.strokeStyle = C.navy;
    c.lineWidth = 15;
    c.stroke();
  },
  wall: (c) => {
    for (const [x, y, w] of [[-40, -24, 38], [2, -24, 38], [-40, 2, 18], [-18, 2, 38], [24, 2, 16]] as const) box(c, x, y, w, 24, 3, '#a9b7cf', 4);
  },
  rubble(c) {
    poly(c, [-42, 30, -30, -2, -10, 4, -4, 32], '#a9b7cf', 5);
    poly(c, [-8, 32, -2, -24, 22, -30, 30, 0, 24, 32], '#c7a789', 5);
    poly(c, [16, 32, 24, 8, 42, 14, 42, 32], '#8b9bb8', 5);
  },
  rough(c) {
    box(c, -40, -40, 80, 80, 8, '#d9b98f', 4);
    for (const [x, y] of [[-20, -18], [12, -22], [24, 6], [-6, 4], [-24, 20], [10, 25]] as const) poly(c, [x - 8, y + 5, x - 3, y - 6, x + 8, y - 3, x + 6, y + 6], '#8b6a45', 3);
  },
  compass(c) {
    dot(c, 0, 0, 37, '#fff', 5);
    poly(c, [0, -29, 9, 0, -9, 0], C.orange, 3);
    poly(c, [0, 29, 9, 0, -9, 0], C.cyan, 3);
    for (const [x, y] of [[-30, 0], [30, 0]] as const) dot(c, x, y, 2.5, C.navy);
  },
  motor(c) {
    line(c, [20, 0, 42, 0], C.navy, 11);
    box(c, -36, -24, 58, 48, 11, down(c, C.cyan, C.blue), 5);
    for (const x of [-20, -7, 6]) line(c, [x, -14, x, 14], C.navy, 4);
  },
  encoder(c) {
    dot(c, 0, 0, 38, '#fff', 5);
    for (let i = 0; i < 12; i += 2) {
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, 34, (i * Math.PI) / 6, ((i + 1) * Math.PI) / 6);
      c.fillStyle = C.navy;
      c.fill();
    }
    dot(c, 0, 0, 12, C.amber, 4);
  },
  lightSensor(c) {
    box(c, -26, -38, 52, 36, 8, C.deep, 5);
    dot(c, 0, -14, 9, C.amber, 4);
    for (const x of [-20, 0, 20]) line(c, [x * 0.5, 4, x, 22], C.orange, 5);
    line(c, [-36, 34, 36, 34], C.navy, 9);
  },
  scan(c) {
    for (let i = 0; i < 8; i++) {
      const [x, y] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
      line(c, [x * 16, y * 16, x * 38, y * 38], C.blue, 5);
      dot(c, x * 38, y * 38, 5, C.orange, 3);
    }
    dot(c, 0, 0, 13, C.navy);
  },
  python(c) {
    box(c, -40, -32, 80, 64, 10, C.navy, 5);
    line(c, [-26, -12, -12, 0, -26, 12], C.cyan, 7);
    line(c, [-2, 14, 24, 14], C.amber, 7);
  },
  smoothTires(c) {
    dot(c, 0, 0, 37, C.navy);
    dot(c, 0, 0, 24, '#dbe4f0', 4);
    dot(c, 0, 0, 8, C.blue, 4);
  },
  chunkyTires(c) {
    drawGear(c, C.navy, 40, 0, C.amber);
    dot(c, 0, 0, 22, C.amber, 4);
    dot(c, 0, 0, 8, C.navy);
  },
  bumper(c) {
    box(c, -38, -26, 76, 18, 8, C.orange, 5);
    for (const s of [-1, 1]) line(c, [s * 20, -8, s * 20, 14], C.navy, 7);
    box(c, -30, 10, 60, 24, 7, C.deep, 5);
  },
  sonar: (c) => MORE.distanceSensor!(c, 'red'),
  steadyMotors: (c) => MORE.motor!(c, 'red'),
  racingMotors(c) {
    MORE.motor!(c, 'red');
    poly(c, [-6, -40, -26, 4, -10, 2, -20, 40, 12, -10, -4, -8, 8, -40], C.orange, 5);
  },
  lineSensor: (c) => MORE.lightSensor!(c, 'red'),
  laserScanner: (c) => MORE.scan!(c, 'red'),
  planet(c) {
    dot(c, 0, 0, 27, down(c, C.amber, C.orange), 5);
    c.beginPath();
    c.ellipse(0, 2, 44, 12, -0.3, 0, 7);
    c.strokeStyle = C.navy;
    c.lineWidth = 11;
    c.stroke();
    c.strokeStyle = C.cyan;
    c.lineWidth = 5;
    c.stroke();
  },
  flag(c) {
    line(c, [-26, 40, -26, -38], C.navy, 7);
    box(c, -26, -38, 62, 42, 2, '#fff', 5);
    for (const [x, y] of [[-24, -36], [16, -36], [-4, -17]] as const) box(c, x, y, 20, 19, 0, C.navy, 0);
  },
};

export const SPRITE_NAMES = [...Object.keys(WORKSHOP), ...Object.keys(MORE), 'robot'];

/** Names may carry a color, such as "can:red". "robot3" is the robot from World 3. */
export function drawSprite(c: Ctx, name: string) {
  const [base, color] = name.split(':') as [string, Color];
  const robot = /^robot(\d)(-happy)?$/.exec(base);
  if (robot) drawRobot(c, Number(robot[1]), robot[2] ? { happy: true, glow: 0.8 } : {});
  else if (WORKSHOP[base]) WORKSHOP[base](c);
  else MORE[base]?.(c, color);
}

const DEFAULT_LOOK: Partial<Record<Thing['type'], string>> = { bumps: 'crayons', wall: 'crate' };
export const spriteFor = (o: Pick<Thing, 'type' | 'look' | 'color'>) =>
  `${o.look ?? DEFAULT_LOOK[o.type] ?? o.type}${o.color ? `:${o.color}` : ''}`;

const urls = new Map<string, string>();
function render(key: string, draw: (c: Ctx) => void) {
  let url = urls.get(key);
  if (!url) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    const c = canvas.getContext('2d')!;
    c.translate(96, 96);
    c.scale(1.85, 1.85);
    draw(c);
    url = canvas.toDataURL();
    urls.set(key, url);
  }
  return url;
}
/** The same art as an image address, for use in ordinary page elements. */
export const spriteUrl = (name: string) => render(name, (c) => drawSprite(c, name));
export const robotUrl = (world: number, look: RobotLook) => render(`r${world}${JSON.stringify(look)}`, (c) => drawRobot(c, world, look));
