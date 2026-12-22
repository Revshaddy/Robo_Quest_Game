import { THEMES } from '../render/themes';
import { getSaved } from '../store/progress';

// All sound is generated here, so there are no audio files to license or download.
let ctx: AudioContext | null = null;
let effects: GainNode;
let music: GainNode;

function audio(): AudioContext | null {
  if (!ctx) {
    if (typeof AudioContext === 'undefined') return null;
    ctx = new AudioContext();
    effects = ctx.createGain();
    effects.gain.value = 0.35;
    effects.connect(ctx.destination);
    music = ctx.createGain();
    music.gain.value = 0;
    music.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function note(out: GainNode, freq: number, at: number, length: number, type: OscillatorType = 'triangle', volume = 1, slideTo?: number) {
  const osc = ctx!.createOscillator();
  const gain = ctx!.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

const SOUNDS = {
  tap: (n: number) => note(effects, 620, n, 0.08, 'triangle', 0.7, 880),
  drive: (n: number) => note(effects, 150, n, 0.32, 'sawtooth', 0.22, 210),
  turn: (n: number) => note(effects, 330, n, 0.22, 'triangle', 0.6, 495),
  collect: (n: number) => [784, 988, 1319].forEach((f, i) => note(effects, f, n + i * 0.07, 0.2)),
  sense: (n: number) => note(effects, 1180, n, 0.07, 'sine', 0.5),
  grab: (n: number) => note(effects, 420, n, 0.14, 'triangle', 0.8, 760),
  drop: (n: number) => note(effects, 640, n, 0.16, 'triangle', 0.8, 300),
  bump: (n: number) => note(effects, 170, n, 0.28, 'square', 0.45, 70),
  fail: (n: number) => [392, 330].forEach((f, i) => note(effects, f, n + 0.12 + i * 0.16, 0.26)),
  win: (n: number) => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => note(effects, f, n + i * 0.12, 0.34)),
};

export function play(name: keyof typeof SOUNDS) {
  if (!getSaved().settings.effects) return;
  const c = audio();
  if (c) SOUNDS[name](c.currentTime + 0.01);
}

type Tick = (typeof THEMES)[number]['tune']['tick'];
/** A quiet background sound that suits each world. */
const TICKS: Record<Tick, (beat: number, at: number) => void> = {
  clock: (b, at) => b % 2 === 0 && note(music, b % 4 ? 1500 : 1900, at, 0.03, 'triangle', 0.16),
  cricket: (b, at) => b % 8 === 5 && [0, 0.07, 0.14].forEach((d) => note(music, 3300, at + d, 0.04, 'sine', 0.12)),
  bubble: (b, at) => b % 8 === 3 && [0, 0.13].forEach((d, i) => note(music, 300 + i * 90, at + d, 0.12, 'sine', 0.35, 760)),
  press: (b, at) => b % 8 === 4 && [0, 0.09].forEach((d, i) => note(music, i ? 90 : 180, at + d, 0.09, 'square', 0.3, 60)),
  siren: (b, at) => b % 16 === 9 && note(music, 520, at, 0.9, 'sine', 0.1, 700),
  radar: (b, at) => b % 8 === 2 && note(music, 1320, at, 0.5, 'sine', 0.16),
  crowd: (b, at) => b % 4 === 2 && [0, 0.06].forEach((d) => note(music, 900 + ((b * 137) % 400), at + d, 0.025, 'triangle', 0.18)),
  step: (b, at) => b % 2 === 0 && note(music, b % 4 ? 220 : 120, at, 0.06, 'triangle', 0.5, 70),
};

let timer: ReturnType<typeof setInterval> | undefined;
let world = 1;
let beat = 0;
let nextAt = 0;

export function setMusicWorld(next: number) {
  if (next === world || !THEMES[next]) return;
  world = next;
  beat = 0;
}

export function updateMusic(wanted: boolean) {
  const on = wanted && getSaved().settings.music && !document.hidden;
  if (!on) {
    clearInterval(timer);
    timer = undefined;
    if (ctx) music.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    return;
  }
  const c = audio();
  if (!c) return;
  music.gain.setTargetAtTime(0.07, c.currentTime, 0.4);
  if (timer) return;
  nextAt = c.currentTime + 0.1;
  timer = setInterval(() => {
    if (c.state !== 'running') return;
    if (nextAt < c.currentTime) nextAt = c.currentTime + 0.05;
    while (nextAt < c.currentTime + 0.5) {
      const { notes, bass, wave, beat: length, tick } = THEMES[world]!.tune;
      const f = notes[beat % notes.length]!;
      if (f) note(music, f, nextAt, length * 2.5, wave, 0.8);
      if (beat % 8 === 0) note(music, bass[(beat / 8) % bass.length]!, nextAt, length * 6.5, 'sine', 0.9);
      TICKS[tick](beat, nextAt);
      nextAt += length;
      beat++;
    }
  }, 150);
}
