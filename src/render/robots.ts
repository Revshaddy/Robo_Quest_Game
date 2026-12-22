import { C } from '../ui/tokens';
import { box, dot, down, drawGear, poly, shape, ZAP, type Ctx } from './sprites';

// Every robot is seen from above, facing up. The face is always at the front, so it shows where forward is.
export interface RobotLook {
  color?: string;
  extra?: string;
  wheels?: string;
  /** build parts and gripper to draw */
  arm?: string;
  sensor?: string;
  tires?: string;
  finder?: string;
  motors?: string;
  guide?: string;
  blink?: boolean;
  happy?: boolean;
  /** 0–1 glow around the body */
  glow?: number;
}

const BODY: Record<string, [string, string]> = {
  teal: [C.cyan, C.teal],
  orange: ['#ff9c6b', C.orange],
  blue: ['#5fa2ee', C.blue],
  amber: ['#ffcf87', C.amber],
  green: ['#7ed79a', '#35ad66'],
  pink: ['#ffb3cf', '#ee79a4'],
  steel: ['#f4f8fd', '#b9c8dd'],
  navy: ['#3f5f9e', '#1d3a75'],
};
const OWN: Record<number, string> = { 1: 'teal', 2: 'green', 3: 'amber', 4: 'orange', 5: 'blue', 6: 'orange', 7: 'steel', 8: 'navy' };

function face(c: Ctx, y: number, look: RobotLook, spread = 11) {
  for (const x of [-spread, spread]) {
    if (look.happy || look.blink) {
      c.beginPath();
      c.lineWidth = 5;
      c.lineCap = 'round';
      c.strokeStyle = C.mist;
      if (look.happy) c.arc(x, y + 3, 7, Math.PI * 1.1, Math.PI * 1.9);
      else {
        c.moveTo(x - 6, y);
        c.lineTo(x + 6, y);
      }
      c.stroke();
    } else {
      dot(c, x, y, 9, C.mist);
      dot(c, x, y - 3, 4.8, C.navy);
      dot(c, x + 2, y - 5, 1.7, '#fff');
    }
  }
}

/** The older robots have a glass visor with lights instead of round eyes. */
function visor(c: Ctx, y: number, w: number, look: RobotLook, light: string = C.cyan) {
  box(c, -w / 2, y - 9, w, 18, 8, C.navy, 4);
  c.strokeStyle = light;
  c.lineWidth = 4.5;
  c.lineCap = 'round';
  for (const s of [-1, 1]) {
    c.beginPath();
    if (look.happy) c.arc(s * w * 0.22, y + 3, 5.5, Math.PI * 1.1, Math.PI * 1.9);
    else {
      c.moveTo(s * w * 0.22 - (look.blink ? 4 : 5.5), y);
      c.lineTo(s * w * 0.22 + (look.blink ? 4 : 5.5), y);
      if (!look.blink) c.moveTo(s * w * 0.22, y - 2), c.lineTo(s * w * 0.22, y + 2);
    }
    c.stroke();
  }
}
function tracks(c: Ctx, x: number, w: number) {
  for (const s of [-1, 1]) {
    box(c, s * x - w / 2, -40, w, 82, 8, C.navy, 4);
    c.strokeStyle = '#8391ad';
    c.lineWidth = 3;
    for (let y = -31; y < 38; y += 11) {
      c.beginPath();
      c.moveTo(s * x - w / 2 + 4, y);
      c.lineTo(s * x + w / 2 - 4, y);
      c.stroke();
    }
  }
}
/** Sensor on the front of a World 5–8 robot, so the chosen part can be seen. */
function frontPart(c: Ctx, look: RobotLook) {
  if (look.finder === 'bumper') box(c, -30, -49, 60, 9, 4, C.orange, 4);
  else if (look.finder === 'sonar') for (const s of [-1, 1]) dot(c, s * 11, -41, 8, C.cyan, 4);
  if (look.guide === 'laserScanner') {
    dot(c, 0, 14, 13, C.navy, 4);
    dot(c, 0, 14, 6, C.orange);
  } else if (look.guide === 'lineSensor') box(c, -14, -48, 28, 10, 4, C.amber, 4);
}

function wheels(c: Ctx, big: boolean, spots: number[]) {
  for (const side of [-1, 1]) {
    for (const y of spots) {
      const w = big ? 18 : 11;
      const h = big ? 36 : 20;
      const x = side * (big ? 37 : 33) - w / 2;
      box(c, x, y - h / 2, w, h, 5, big ? C.deep : C.navy, 4);
      if (!big) continue;
      c.strokeStyle = C.cyan;
      c.lineWidth = 3;
      for (const dy of [-10, 0, 10]) {
        c.beginPath();
        c.moveTo(x + 4, y + dy);
        c.lineTo(x + w - 4, y + dy);
        c.stroke();
      }
    }
  }
}
const nose = (c: Ctx) => poly(c, [0, -49, 11, -36, -11, -36], C.amber, 4);
function badge(c: Ctx, y: number) {
  dot(c, 0, y, 13, C.deep, 4);
  c.save();
  c.translate(0, y);
  c.scale(0.48, 0.48);
  poly(c, ZAP, C.amber, 0);
  c.restore();
}
function claws(c: Ctx) {
  c.strokeStyle = C.navy;
  c.lineWidth = 6;
  c.lineCap = c.lineJoin = 'round';
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 14, -34);
    c.lineTo(s * 19, -43);
    c.lineTo(s * 9, -50);
    c.stroke();
  }
}

type Draw = (c: Ctx, body: [string, string], look: RobotLook) => void;
const ROBOTS: Record<number, Draw> = {
  /** Jojo, the toy workshop robot */
  1(c, body, look) {
    wheels(c, look.wheels === 'bigWheels', look.wheels === 'bigWheels' ? [-20, 22] : [-16, 24]);
    nose(c);
    box(c, -31, -37, 62, 76, 20, down(c, ...body), 5);
    box(c, -25, -31, 50, 34, 14, C.navy, 0);
    face(c, -15, look);
    badge(c, 20);
  },
  /** Clover, the tractor robot */
  2(c, body, look) {
    for (const s of [-1, 1]) {
      box(c, s * 34 - 10, 0, 20, 42, 7, C.navy, 4);
      c.strokeStyle = '#8391ad';
      c.lineWidth = 3;
      for (const y of [9, 19, 29]) {
        c.beginPath();
        c.moveTo(s * 34 - 6, y + 4);
        c.lineTo(s * 34 + 6, y);
        c.stroke();
      }
      box(c, s * 28 - 6, -34, 12, 22, 5, C.navy, 3);
    }
    claws(c);
    box(c, -22, -38, 44, 48, 14, down(c, ...body), 5);
    box(c, -27, -4, 54, 44, 12, down(c, body[1], body[1]), 5);
    box(c, -19, -33, 38, 28, 12, C.navy, 0);
    face(c, -19, look, 9);
    if (look.arm === 'basket') {
      box(c, -19, 8, 38, 26, 6, '#d99a55', 4);
      c.strokeStyle = C.navy;
      c.lineWidth = 2.5;
      for (const x of [-7, 6]) {
        c.beginPath();
        c.moveTo(x, 10);
        c.lineTo(x, 32);
        c.stroke();
      }
    } else for (const [x, y] of [[-5, 15], [5, 15], [0, 23]] as const) dot(c, x, y, 6.5, '#e8fbe9', 3);
  },
  /** Bubbles, the submarine robot */
  3(c, body, look) {
    for (const s of [-1, 1]) {
      poly(c, [s * 24, 2, s * 45, 16, s * 42, 27, s * 22, 20], C.blue, 5);
      poly(c, [0, 32, s * 17, 46, s * 5, 48, 0, 41], C.orange, 4);
    }
    nose(c);
    c.beginPath();
    c.ellipse(0, 0, 30, 41, 0, 0, 7);
    shape(c, down(c, ...body), 5);
    c.beginPath();
    c.ellipse(0, -13, 23, 19, 0, 0, 7);
    shape(c, C.navy, 0);
    face(c, -14, look, 10);
    dot(c, 0, 19, 9, C.mist, 4);
    if (look.sensor === 'touchSensor') {
      c.strokeStyle = C.navy;
      c.lineWidth = 4;
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(s * 18, -30);
        c.lineTo(s * 23, -45);
        c.stroke();
        dot(c, s * 23, -46, 5, C.orange, 3);
      }
    } else if (look.sensor === 'distanceSensor') for (const s of [-1, 1]) dot(c, s * 22, -33, 7, C.cyan, 4);
  },
  /** Rusty, the recycling truck robot */
  4(c, body, look) {
    const big = look.wheels === 'bigWheels';
    wheels(c, big, big ? [-20, 22] : [-22, 8, 30]);
    claws(c);
    box(c, -30, -8, 60, 50, 8, C.deep, 5);
    box(c, -28, -38, 56, 36, 12, down(c, ...body, -38, 0), 5);
    box(c, -22, -33, 44, 26, 10, C.navy, 0);
    face(c, -20, look, 10);
    if (look.arm === 'basket') box(c, -21, 4, 42, 30, 6, '#8fb8e8', 4);
    c.strokeStyle = C.teal;
    c.lineWidth = 5;
    for (let i = 0; i < 3; i++) {
      c.save();
      c.translate(0, 19);
      c.rotate((i * Math.PI * 2) / 3);
      c.beginPath();
      c.arc(0, 0, 9, -1.4, 0.1);
      c.stroke();
      poly(c, [5, 1, 14, 0, 9, 7], C.teal, 0);
      c.restore();
    }
  },
  /** Cog, the smart factory robot */
  5(c, body, look) {
    const chunky = look.tires === 'chunkyTires';
    for (const s of [-1, 1]) {
      box(c, s * 35 - (chunky ? 9 : 6), -20, chunky ? 18 : 12, 40, 5, C.navy, 4);
      if (chunky) for (const y of [-12, 0, 12]) box(c, s * 35 - 7, y - 2, 14, 4, 1, '#8391ad', 0);
    }
    poly(c, [-22, -40, 22, -40, 32, -24, 32, 28, 22, 40, -22, 40, -32, 28, -32, -24], down(c, ...body), 5);
    visor(c, -22, 44, look);
    c.save();
    c.translate(0, 14);
    drawGear(c, C.amber, 17, 4, '#fff');
    c.restore();
    for (const [x, y] of [[-23, 32], [23, 32]] as const) dot(c, x, y, 3.5, C.navy);
  },
  /** Ember, the rescue robot on tracks */
  6(c, body, look) {
    tracks(c, 33, 17);
    box(c, -26, -38, 52, 76, 9, down(c, ...body), 5);
    for (let i = 0; i < 3; i++) poly(c, [-26 + i * 20, 38, -16 + i * 20, 38, -6 + i * 20, 27, -16 + i * 20, 27], C.navy, 0);
    visor(c, -21, 42, look, C.amber);
    box(c, -15, -4, 30, 26, 6, '#1f8a4c', 4);
    poly(c, [-4, 0, 4, 0, 4, 5, 9, 5, 9, 13, 4, 13, 4, 18, -4, 18, -4, 13, -9, 13, -9, 5, -4, 5], '#fff', 0);
    frontPart(c, look);
  },
  /** Nova, the space station robot */
  7(c, body, look) {
    const racing = look.motors === 'racingMotors';
    for (const s of [-1, 1]) {
      box(c, s * 37 - 6, -16, 12, 34, 4, C.navy, 4);
      box(c, s * 25 - 7, -12, 14, 26, 3, racing ? C.orange : C.blue, 4);
    }
    dot(c, 0, 2, 33, down(c, ...body), 5);
    poly(c, [0, -46, 10, -31, -10, -31], C.cyan, 4);
    visor(c, -12, 42, look);
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(0, 17);
      c.rotate(i * (Math.PI / 2) + Math.PI / 4);
      box(c, 3, -4, 11, 8, 1, C.deep, 2.5);
      c.restore();
    }
  },
  /** Vector, the championship robot */
  8(c, body, look) {
    for (const s of [-1, 1]) {
      box(c, s * 34 - 8, 2, 16, 34, 5, C.navy, 4);
      box(c, s * 28 - 5, -30, 10, 18, 4, C.navy, 3);
    }
    poly(c, [0, -46, 17, -30, 27, 6, 25, 38, -25, 38, -27, 6, -17, -30], down(c, ...body), 5);
    poly(c, [-5, -40, 5, -40, 7, 36, -7, 36], C.cyan, 0);
    visor(c, -13, 38, look, C.orange);
    box(c, -30, 32, 60, 10, 3, C.orange, 4);
    frontPart(c, look);
  },
};

/** Extras sit on the corner of the head so the face stays clear. */
const EXTRAS: Record<string, (c: Ctx) => void> = {
  bow(c) {
    poly(c, [0, 0, -15, -10, -15, 10], C.orange, 4);
    poly(c, [0, 0, 15, -10, 15, 10], C.orange, 4);
    dot(c, 0, 0, 5, C.amber, 4);
  },
  flower(c) {
    for (let i = 0; i < 5; i++) dot(c, Math.cos((i / 5) * 6.283) * 8, Math.sin((i / 5) * 6.283) * 8, 6.5, '#fff', 3);
    dot(c, 0, 0, 6, C.amber, 3);
  },
  cap(c) {
    c.beginPath();
    c.arc(0, 3, 14, Math.PI, 0);
    c.closePath();
    shape(c, C.blue, 4);
    box(c, -3, 1, 24, 6, 3, C.navy, 0);
  },
  party(c) {
    poly(c, [0, -20, 12, 8, -12, 8], C.teal, 4);
    dot(c, -2, 0, 3, C.amber);
    dot(c, 4, 4, 2.5, '#fff');
    dot(c, 0, -20, 5, C.orange, 3);
  },
  antenna(c) {
    c.beginPath();
    c.moveTo(0, 8);
    c.lineTo(0, -12);
    c.strokeStyle = C.navy;
    c.lineWidth = 5;
    c.stroke();
    dot(c, 0, -14, 7, C.cyan, 4);
  },
  crest(c) {
    poly(c, [-13, -13, 13, -13, 13, 2, 0, 15, -13, 2], C.blue, 4);
    poly(c, ZAP.map((n) => n * 0.5), C.amber, 0);
  },
  crown: (c) => poly(c, [-15, 8, -15, -9, -7, -1, 0, -13, 7, -1, 15, -9, 15, 8], C.amber, 4),
};

export function drawRobot(c: Ctx, world: number, look: RobotLook = {}) {
  if (look.glow) {
    const g = c.createRadialGradient(0, 0, 20, 0, 0, 51);
    g.addColorStop(0, `rgba(72,201,230,${0.9 * look.glow})`);
    g.addColorStop(1, 'rgba(72,201,230,0)');
    dot(c, 0, 0, 51, g);
  }
  const color = look.color && look.color !== 'own' ? look.color : OWN[world]!;
  c.save();
  c.lineCap = 'butt';
  ROBOTS[world]!(c, BODY[color]!, look);
  const extra = EXTRAS[look.extra ?? 'none'];
  if (extra) {
    c.translate(-23, -34);
    c.rotate(-0.4);
    extra(c);
  }
  c.restore();
}
