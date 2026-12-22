import type { Build, Sensor } from './types';

/** Robot parts. Every number here is used by the simulator, so choices matter. */
export interface Part {
  slot: 'wheels' | 'arm' | 'sensor';
  /** battery added to the cost of each square driven */
  energyPerSquare?: number;
  /** can drive over bumpy squares */
  climbs?: boolean;
  /** how many things it can carry */
  carries?: number;
  /** the only sensor on the robot */
  senses?: Sensor;
  /** battery used each time the sensor looks */
  energyPerLook?: number;
}

export const PARTS: Record<string, Part> = {
  smallWheels: { slot: 'wheels', energyPerSquare: 0 },
  bigWheels: { slot: 'wheels', energyPerSquare: 1, climbs: true },
  gripper: { slot: 'arm', carries: 1 },
  basket: { slot: 'arm', carries: 3, energyPerSquare: 1 },
  touchSensor: { slot: 'sensor', senses: 'touching' },
  distanceSensor: { slot: 'sensor', senses: 'distance', energyPerLook: 1 },
};

/** Adds up what the chosen parts can do. */
export function robotSpec(build: Build, carries = 1) {
  const parts = Object.values(build).map((name) => PARTS[name]!);
  const sensorPart = parts.find((p) => p.slot === 'sensor');
  return {
    energyPerSquare: 1 + parts.reduce((sum, p) => sum + (p.energyPerSquare ?? 0), 0),
    climbs: parts.some((p) => p.climbs),
    carries: parts.find((p) => p.carries)?.carries ?? carries,
    /** null means every sensor is fitted */
    onlySensor: sensorPart?.senses ?? null,
    energyPerLook: sensorPart?.energyPerLook ?? 0,
  };
}

/** Parts for Worlds 5–8. */
interface CoursePart {
  slot: 'tires' | 'finder' | 'motors' | 'guide';
  /** battery used for each cm and each second */
  perCm?: number;
  perSecond?: number;
  climbs?: boolean;
  /** times normal speed */
  speed?: number;
  /** how much stronger the left motor is than the right */
  left?: number;
  senses?: string;
  perLook?: number;
  /** cm driven in one full turn of the wheel */
  wheelTurn?: number;
}
export const COURSE_PARTS: Record<string, CoursePart> = {
  smoothTires: { slot: 'tires', perCm: 1 },
  chunkyTires: { slot: 'tires', perCm: 2, climbs: true },
  bumper: { slot: 'finder', senses: 'touching' },
  sonar: { slot: 'finder', senses: 'distance', perLook: 1 },
  steadyMotors: { slot: 'motors', speed: 0.6, left: 1.004, perSecond: 5 },
  racingMotors: { slot: 'motors', speed: 1.5, left: 1.08, perSecond: 10 },
  lineSensor: { slot: 'guide', senses: 'light' },
  laserScanner: { slot: 'guide', senses: 'scan', perLook: 12 },
};
export function courseSpec(build: Build, offered: string[], carries = 1) {
  const chosen = Object.values(build).map((name) => COURSE_PARTS[name]!);
  const product = (key: 'speed' | 'left') => chosen.reduce((n, p) => n * (p[key] ?? 1), 1);
  const sum = (key: 'perCm' | 'perSecond' | 'perLook') => chosen.reduce((n, p) => n + (p[key] ?? 0), 0);
  const has = chosen.map((p) => p.senses);
  return {
    perCm: chosen.some((p) => p.perCm || p.perSecond) ? sum('perCm') : 1,
    perSecond: sum('perSecond'),
    perLook: sum('perLook'),
    climbs: chosen.some((p) => p.climbs),
    speed: product('speed'),
    left: product('left'),
    wheelTurn: chosen.find((p) => p.wheelTurn)?.wheelTurn ?? 20,
    carries,
    /** sensors the player could have chosen but did not */
    missing: offered.map((name) => COURSE_PARTS[name]?.senses).filter((s): s is string => !!s && !has.includes(s)),
  };
}
