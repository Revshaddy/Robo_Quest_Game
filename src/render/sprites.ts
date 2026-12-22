import { C } from '../ui/tokens';

// Original art, drawn in code. Every sprite is centred on 0,0 in a 100 × 100 space.
export type Ctx = CanvasRenderingContext2D;

export function shape(c: Ctx, fill: string | CanvasGradient, width = 5) {
  c.fillStyle = fill;
  c.fill();
  if (width) {
    c.strokeStyle = C.navy;
    c.lineWidth = width;
    c.lineJoin = 'round';
    c.stroke();
  }
}
export function box(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, width = 5) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  shape(c, fill, width);
}
export function dot(c: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient, width = 0) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  shape(c, fill, width);
}
export function poly(c: Ctx, points: number[], fill: string | CanvasGradient, width = 5) {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
  c.closePath();
  shape(c, fill, width);
}
export function down(c: Ctx, from: string, to: string, y0 = -40, y1 = 40) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, from);
  g.addColorStop(1, to);
  return g;
}
/** Lightning mark used on chargers and robots. */
export const ZAP = [5, -20, -14, 4, -2, 4, -6, 20, 14, -5, 2, -5];

function charger(c: Ctx) {
  box(c, -40, -40, 80, 80, 20, down(c, C.blue, C.deep), 5);
  c.setLineDash([9, 8]);
  c.strokeStyle = C.cyan;
  c.lineWidth = 4;
  c.beginPath();
  c.roundRect(-31, -31, 62, 62, 14);
  c.stroke();
  c.setLineDash([]);
  poly(c, ZAP, C.amber, 4);
}

function ball(c: Ctx) {
  dot(c, 0, 0, 28, C.orange, 5);
  c.beginPath();
  c.ellipse(0, 0, 28, 10, -0.5, 0, Math.PI * 2);
  shape(c, C.mist, 4);
  poly(c, [0, -8, 3, -2, 9, -2, 4, 2, 6, 8, 0, 4, -6, 8, -4, 2, -9, -2, -3, -2], C.amber, 2.5);
  dot(c, -11, -17, 4, 'rgba(255,255,255,.8)');
}

function car(c: Ctx) {
  c.beginPath();
  c.moveTo(-34, 14);
  c.lineTo(-34, -1);
  c.quadraticCurveTo(-32, -7, -20, -8);
  c.quadraticCurveTo(-12, -24, 0, -24);
  c.quadraticCurveTo(14, -24, 21, -8);
  c.quadraticCurveTo(34, -6, 34, 4);
  c.lineTo(34, 14);
  c.closePath();
  shape(c, down(c, '#3b8ae6', C.blue, -24, 14), 5);
  poly(c, [-11, -8, -5, -17, 0, -17, 0, -8], C.mist, 3);
  poly(c, [6, -8, 6, -17, 10, -15, 14, -8], C.mist, 3);
  for (const x of [-18, 18]) {
    dot(c, x, 15, 10, C.navy);
    dot(c, x, 15, 4, C.amber);
  }
}

function duck(c: Ctx) {
  c.beginPath();
  c.moveTo(-32, 2);
  c.quadraticCurveTo(-26, 28, 4, 26);
  c.quadraticCurveTo(30, 24, 26, 2);
  c.quadraticCurveTo(8, 8, 0, -2);
  c.quadraticCurveTo(-14, 6, -32, 2);
  c.closePath();
  shape(c, C.amber, 5);
  poly(c, [27, -16, 41, -11, 27, -6], C.orange, 4);
  dot(c, 14, -13, 17, C.amber, 5);
  dot(c, 19, -17, 3.6, C.navy);
  c.beginPath();
  c.arc(-6, 12, 9, 0, Math.PI);
  c.strokeStyle = C.navy;
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.stroke();
}

export function drawGear(c: Ctx, fill: string | CanvasGradient, r = 30, line = 5, hole: string = C.mist) {
  const teeth = 8;
  c.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const p = (angle: number, radius: number) => c.lineTo(Math.cos(a + angle) * radius, Math.sin(a + angle) * radius);
    p(-0.3, r * 0.76);
    p(-0.19, r);
    p(0.19, r);
    p(0.3, r * 0.76);
  }
  c.closePath();
  shape(c, fill, line);
  dot(c, 0, 0, r * 0.33, hole, line * 0.8);
}

function crate(c: Ctx) {
  box(c, -40, -40, 80, 80, 9, '#c98544', 5);
  box(c, -27, -27, 54, 54, 4, '#e0a463', 4);
  c.save();
  c.beginPath();
  c.rect(-27, -27, 54, 54);
  c.clip();
  c.rotate(Math.PI / 4);
  box(c, -50, -7, 100, 14, 0, '#c98544', 4);
  c.restore();
}

function blocks(c: Ctx) {
  box(c, -40, 0, 39, 39, 8, C.teal, 5);
  box(c, 1, 0, 39, 39, 8, C.orange, 5);
  box(c, -20, -40, 39, 39, 8, C.blue, 5);
  dot(c, -20.5, 19.5, 8, C.mist, 3.5);
  poly(c, [20.5, 10, 30, 28, 11, 28], C.mist, 3.5);
  box(c, -8, -28, 15, 15, 2, C.mist, 3.5);
}

function crayons(c: Ctx) {
  const colors = [C.orange, C.teal, C.blue, C.amber];
  colors.forEach((color, i) => {
    c.save();
    c.translate(-31.5 + i * 21, i % 2 ? 4 : -4);
    poly(c, [-8, -26, 0, -39, 8, -26], color, 4);
    box(c, -8.5, -27, 17, 62, 3, color, 4);
    box(c, -8.5, -16, 17, 38, 0, 'rgba(255,255,255,.55)', 3);
    c.restore();
  });
}

function arrow(c: Ctx) {
  poly(c, [-34, -10, 4, -10, 4, -28, 36, 0, 4, 28, 4, 10, -34, 10], C.teal, 5);
}
function turn(c: Ctx) {
  c.beginPath();
  c.moveTo(-34, -30);
  c.lineTo(-4, -30);
  c.quadraticCurveTo(20, -30, 20, -4);
  c.lineTo(20, 4);
  c.lineTo(36, 4);
  c.lineTo(10, 36);
  c.lineTo(-16, 4);
  c.lineTo(0, 4);
  c.lineTo(0, -4);
  c.quadraticCurveTo(0, -10, -6, -10);
  c.lineTo(-34, -10);
  c.closePath();
  shape(c, C.amber, 5);
}
function wrench(c: Ctx) {
  c.save();
  c.rotate(Math.PI / 4);
  c.beginPath();
  c.moveTo(-8, 38);
  c.lineTo(-8, -8);
  c.bezierCurveTo(-26, -16, -24, -38, -9, -42);
  c.lineTo(-9, -24);
  c.lineTo(9, -24);
  c.lineTo(9, -42);
  c.bezierCurveTo(24, -38, 26, -16, 8, -8);
  c.lineTo(8, 38);
  c.quadraticCurveTo(0, 46, -8, 38);
  c.closePath();
  shape(c, C.cyan, 5);
  c.restore();
}
function wheel(big: boolean) {
  return (c: Ctx) => {
    const r = big ? 40 : 24;
    if (big) {
      for (let i = 0; i < 10; i++) {
        c.save();
        c.rotate((i / 10) * Math.PI * 2);
        box(c, -7, -r - 4, 14, 12, 3, C.navy, 0);
        c.restore();
      }
    }
    dot(c, 0, 0, r, big ? C.deep : C.navy, 5);
    dot(c, 0, 0, r * 0.55, C.cyan, 4);
    dot(c, 0, 0, r * 0.2, C.navy);
  };
}

export const WORKSHOP: Record<string, (c: Ctx) => void> = {
  charger, ball, car, duck, crate, blocks, crayons, arrow, turn, wrench,
  gear: (c) => drawGear(c, down(c, '#ffd08a', C.amber)),
  smallWheels: wheel(false),
  bigWheels: wheel(true),
  wheels: wheel(true),
};
