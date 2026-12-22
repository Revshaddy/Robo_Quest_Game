import { C } from '../ui/tokens';
import { drawGear, poly, type Ctx } from './sprites';

/** Setting, colors, music and map decoration for each world. Controls stay the same everywhere. */
export interface Theme {
  /** leading pair of brand colors, used on the map and the world chooser */
  pair: [string, string];
  /** CSS background behind the mission map */
  map: string;
  mat: string;
  matLine: string;
  tiles: [string, string];
  sensor: string;
  /** floor around the mat */
  paint: (c: Ctx, w: number, h: number) => void;
  /** toys on the map: picture, left %, top %, turn */
  toys: [string, number, number, number][];
  tune: { notes: number[]; bass: number[]; beat: number; wave: OscillatorType; tick: 'clock' | 'cricket' | 'bubble' | 'step' | 'press' | 'siren' | 'radar' | 'crowd' };
}

const fill = (c: Ctx, w: number, h: number, from: string, to: string) => {
  const g = c.createLinearGradient(0, 0, w * 0.4, h);
  g.addColorStop(0, from);
  g.addColorStop(1, to);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
};
const curve = (c: Ctx, w: number, y: number, lift: number) => {
  c.beginPath();
  c.moveTo(0, y);
  c.bezierCurveTo(w * 0.3, y - lift, w * 0.6, y + lift, w, y - 2);
  c.stroke();
};
const gears = (c: Ctx, list: (readonly [number, number, number, string])[], hole: string) => {
  for (const [x, y, r, color] of list) {
    c.save();
    c.translate(x, y);
    c.rotate(0.2);
    drawGear(c, color, r, 5, hole);
    c.restore();
  }
};
function circuit(c: Ctx, points: number[], color: string) {
  c.lineJoin = c.lineCap = 'round';
  for (const [style, width] of [[C.navy, 10], [color, 5]] as const) {
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
    c.strokeStyle = style;
    c.lineWidth = width;
    c.stroke();
  }
  const [x, y] = points.slice(-2) as [number, number];
  for (const [r, color2] of [[11, C.navy], [8, color], [3.5, '#fff']] as const) {
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fillStyle = color2;
    c.fill();
  }
}
const corners = (c: Ctx, w: number, h: number, a: string, b: string) => {
  circuit(c, [0, 34, 40, 34, 62, 14, 130, 14], a);
  circuit(c, [w, h - 60, w - 24, h - 36, w - 24, h - 16, w - 110, h - 16], b);
};
/** Repeatable scatter, so the floor looks the same every time. */
const scatter = (n: number, w: number, h: number, draw: (x: number, y: number, i: number) => void) => {
  for (let i = 0; i < n; i++) draw(((i * 0.6180339) % 1) * w, ((i * 0.7548776 + 0.1) % 1) * h, i);
};

export const THEMES: Record<number, Theme> = {
  1: {
    pair: [C.orange, C.amber],
    map: 'linear-gradient(#ffe3bd, #f8a144)',
    mat: C.deep, matLine: C.cyan, tiles: ['#ffffff', C.mist], sensor: C.cyan,
    paint(c, w, h) {
      fill(c, w, h, '#ffd9a6', '#f7b56b');
      c.strokeStyle = 'rgba(150,84,28,.22)';
      c.lineWidth = 3;
      for (let y = 46; y < h; y += 62) curve(c, w, y, 7);
      gears(c, [[w - 18, 22, 64, C.orange], [14, h - 12, 78, C.teal], [w - 92, 8, 34, C.amber], [100, h - 2, 34, C.cyan]], '#ffe6c4');
      corners(c, w, h, C.cyan, C.orange);
    },
    toys: [['blocks', 8, 24, -6], ['car', 29, 88, 8], ['duck', 47, 26, -4], ['crayons', 62, 90, 14], ['ball', 78, 24, 0], ['crate', 96, 88, 7]],
    tune: {
      notes: [523, 0, 659, 784, 0, 659, 587, 0, 440, 0, 523, 659, 0, 587, 523, 0, 392, 0, 523, 587, 0, 659, 784, 0, 880, 784, 0, 659, 587, 0, 523, 0],
      bass: [131, 110, 98, 131], beat: 0.36, wave: 'sine', tick: 'clock',
    },
  },
  2: {
    pair: [C.teal, C.amber],
    map: 'linear-gradient(#cdeffb 0 24%, #bfe6a4 24%, #86c96f)',
    mat: '#9a6335', matLine: '#f3c65e', tiles: ['#fff8e8', '#f6e4c1'], sensor: C.cyan,
    paint(c, w, h) {
      fill(c, w, h, '#b9e59d', '#86c96f');
      c.strokeStyle = 'rgba(38,110,52,.35)';
      c.lineWidth = 3;
      c.lineCap = 'round';
      scatter(46, w, h, (x, y) => {
        for (const d of [-5, 0, 5]) {
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + d, y - 11);
          c.stroke();
        }
      });
      scatter(12, w, h, (x, y, i) => {
        c.fillStyle = i % 2 ? '#fff' : C.amber;
        for (let k = 0; k < 5; k++) {
          c.beginPath();
          c.arc(x + 20 + Math.cos(k * 1.257) * 5, y + Math.sin(k * 1.257) * 5, 3.6, 0, 7);
          c.fill();
        }
      });
      gears(c, [[w - 14, 18, 56, C.amber], [12, h - 10, 66, C.teal]], '#d6f0c6');
      corners(c, w, h, C.teal, C.amber);
    },
    toys: [['hay', 8, 30, -4], ['pumpkin', 29, 88, 6], ['apple', 47, 34, 0], ['carrot', 63, 90, 18], ['fence', 78, 32, 0], ['barrow', 95, 88, -4]],
    tune: {
      notes: [392, 494, 587, 494, 440, 0, 523, 0, 494, 587, 784, 587, 659, 0, 587, 0, 523, 659, 784, 659, 494, 0, 587, 0, 440, 523, 587, 440, 392, 0, 0, 0],
      bass: [98, 131, 147, 98], beat: 0.33, wave: 'triangle', tick: 'cricket',
    },
  },
  3: {
    pair: [C.blue, C.cyan],
    map: 'linear-gradient(#9fe3f3, #2776d2 78%, #e8cf98 78%)',
    mat: C.navy, matLine: C.cyan, tiles: ['#c9effa', '#b3e4f5'], sensor: C.orange,
    paint(c, w, h) {
      fill(c, w, h, '#59b8e2', '#1f5fb0');
      c.strokeStyle = 'rgba(255,255,255,.28)';
      c.lineWidth = 4;
      for (let y = 40; y < h; y += 58) curve(c, w, y, 20);
      scatter(26, w, h, (x, y, i) => {
        c.beginPath();
        c.arc(x, y, 4 + (i % 4) * 3, 0, 7);
        c.strokeStyle = 'rgba(255,255,255,.6)';
        c.lineWidth = 2.5;
        c.stroke();
      });
      gears(c, [[w - 14, 18, 56, C.cyan], [12, h - 10, 66, C.blue]], '#8fd3ee');
      corners(c, w, h, C.cyan, C.amber);
    },
    toys: [['shell', 8, 26, -10], ['rock', 29, 92, 0], ['shell', 47, 28, 12], ['coral', 62, 92, 0], ['rock', 78, 24, 8], ['coral', 95, 90, 4]],
    tune: {
      notes: [330, 0, 0, 494, 0, 0, 440, 0, 370, 0, 0, 440, 0, 0, 330, 0, 294, 0, 0, 440, 0, 0, 494, 0, 587, 0, 0, 494, 0, 0, 0, 0],
      bass: [82, 110, 73, 98], beat: 0.4, wave: 'sine', tick: 'bubble',
    },
  },
  4: {
    pair: [C.blue, C.orange],
    map: 'linear-gradient(#d5e7fa, #8fb4dc)',
    mat: '#4a5670', matLine: '#ffd057', tiles: ['#f3f6fa', '#e2e8f1'], sensor: C.cyan,
    paint(c, w, h) {
      fill(c, w, h, '#a9c9ea', '#7f9fc6');
      c.strokeStyle = 'rgba(12,36,84,.16)';
      c.lineWidth = 3;
      for (let y = 30; y < h; y += 46) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
        for (let x = ((y / 46) % 2) * 36; x < w; x += 84) {
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x, y + 46);
          c.stroke();
        }
      }
      gears(c, [[w - 14, 18, 56, C.orange], [12, h - 10, 66, C.blue]], '#d5e7fa');
      corners(c, w, h, C.orange, C.teal);
    },
    toys: [['building', 8, 26, 0], ['can:red', 29, 90, 10], ['cone', 47, 30, 0], ['bottle:blue', 62, 92, -14], ['building', 78, 26, 0], ['bin:blue', 95, 90, 0]],
    tune: {
      notes: [440, 0, 440, 523, 0, 440, 659, 0, 587, 0, 523, 587, 0, 440, 0, 0, 349, 0, 440, 523, 0, 587, 523, 0, 494, 0, 392, 494, 0, 587, 0, 0],
      bass: [110, 87, 131, 98], beat: 0.28, wave: 'triangle', tick: 'step',
    },
  },
  5: {
    pair: [C.teal, C.deep],
    map: 'linear-gradient(#cfeef0, #6fb9c4)',
    mat: '#39506f', matLine: C.amber, tiles: ['#f5f8fc', '#e9eff7'], sensor: C.teal,
    paint(c, w, h) {
      fill(c, w, h, '#8fc7cf', '#5c9fae');
      c.strokeStyle = 'rgba(12,36,84,.18)';
      c.lineWidth = 12;
      for (let x = -h; x < w; x += 90) {
        c.beginPath();
        c.moveTo(x, h);
        c.lineTo(x + h, 0);
        c.stroke();
      }
      gears(c, [[w - 14, 18, 60, C.amber], [12, h - 10, 70, C.teal]], '#cfeef0');
      corners(c, w, h, C.amber, C.teal);
    },
    toys: [['ruler', 8, 26, 0], ['box', 29, 90, 6], ['motor', 47, 30, -8], ['box', 62, 92, -4], ['smoothTires', 78, 24, 0], ['ruler', 95, 90, 20]],
    tune: {
      notes: [262, 0, 330, 262, 0, 392, 0, 330, 294, 0, 349, 294, 0, 440, 0, 349, 262, 0, 330, 392, 0, 523, 0, 440, 392, 0, 349, 0, 294, 0, 0, 0],
      bass: [65, 73, 65, 98], beat: 0.24, wave: 'triangle', tick: 'press',
    },
  },
  6: {
    pair: [C.orange, C.deep],
    map: 'linear-gradient(#ffe0cf, #c98d74)',
    mat: '#4b3f4c', matLine: C.orange, tiles: ['#f6f1ec', '#ece4dc'], sensor: C.orange,
    paint(c, w, h) {
      fill(c, w, h, '#b98a78', '#7d5f5e');
      scatter(40, w, h, (x, y, i) => poly(c, [x, y, x + 14 + (i % 3) * 5, y - 7, x + 22, y + 8, x + 6, y + 13], i % 2 ? '#a07a6c' : '#cfa793', 0));
      corners(c, w, h, C.orange, C.amber);
    },
    toys: [['rubble', 8, 26, 0], ['kit', 29, 90, 6], ['compass', 47, 28, 0], ['rubble', 62, 93, 0], ['cone', 78, 26, 0], ['rubble', 95, 90, 0]],
    tune: {
      notes: [220, 0, 262, 0, 330, 0, 294, 262, 220, 0, 262, 0, 349, 0, 330, 0, 196, 0, 247, 0, 294, 0, 330, 294, 220, 0, 0, 0, 247, 0, 0, 0],
      bass: [55, 87, 98, 55], beat: 0.3, wave: 'sine', tick: 'siren',
    },
  },
  7: {
    pair: [C.navy, C.cyan],
    map: 'radial-gradient(circle at 20% 30%, #fff 1px, transparent 2px) 0 0 / 90px 90px, radial-gradient(circle at 70% 80%, #9fd8f0 1px, transparent 2px) 0 0 / 130px 130px, linear-gradient(#0c2454, #27498a)',
    mat: '#1b3568', matLine: C.cyan, tiles: ['#e8eef7', '#dbe5f2'], sensor: C.cyan,
    paint(c, w, h) {
      fill(c, w, h, '#0c2454', '#1c3a78');
      scatter(110, w, h, (x, y, i) => {
        c.fillStyle = i % 5 ? 'rgba(255,255,255,.75)' : C.cyan;
        c.fillRect(x, y, 1 + (i % 3), 1 + (i % 3));
      });
      corners(c, w, h, C.cyan, C.blue);
    },
    toys: [['planet', 8, 26, 0], ['crystal', 29, 90, 8], ['encoder', 47, 28, 0], ['crystal', 62, 92, -10], ['planet', 78, 25, 30], ['motor', 95, 90, 0]],
    tune: {
      notes: [294, 0, 0, 440, 0, 0, 392, 0, 0, 0, 349, 0, 0, 0, 0, 0, 262, 0, 0, 392, 0, 0, 440, 0, 0, 0, 523, 0, 0, 0, 0, 0],
      bass: [73, 58, 65, 87], beat: 0.34, wave: 'sine', tick: 'radar',
    },
  },
  8: {
    pair: [C.blue, C.amber],
    map: 'linear-gradient(#dfeafa, #8ea9d6)',
    mat: C.navy, matLine: C.amber, tiles: ['#ffffff', '#f1f5fb'], sensor: C.amber,
    paint(c, w, h) {
      fill(c, w, h, '#33549a', '#1a3468');
      for (let i = 0; i < w / 26; i++) for (const y of [0, h - 26]) for (const k of [0, 1]) {
        c.fillStyle = (i + k) % 2 ? '#fff' : C.navy;
        c.fillRect(i * 26, y + k * 13, 26, 13);
      }
    },
    toys: [['flag', 8, 26, 0], ['trophy', 29, 90, 0], ['scan', 47, 28, 0], ['trophy', 62, 92, 0], ['flag', 78, 25, 0], ['trophy', 95, 90, 0]],
    tune: {
      notes: [330, 330, 0, 392, 494, 0, 440, 392, 330, 0, 392, 0, 440, 494, 587, 0, 294, 294, 0, 370, 440, 0, 392, 370, 330, 0, 494, 0, 440, 392, 370, 0],
      bass: [82, 98, 73, 82], beat: 0.21, wave: 'triangle', tick: 'crowd',
    },
  },
};
