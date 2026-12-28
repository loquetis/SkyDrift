import type { TimeOfDayId } from "./settings";
import { TIME_OF_DAY_ORDER } from "./settings";

export interface TimeOfDayLook {
  id: TimeOfDayId;
  sunElevation: number;
  sunAzimuth: number;
  zenith: [number, number, number];
  horizon: [number, number, number];
  sunColor: [number, number, number];
  fog: [number, number, number];
  ambient: number;
  sunIntensity: number;
  night: number;
  fogNear: number;
  fogFar: number;
  starIntensity: number;
}

export const TIME_LOOKS: Record<TimeOfDayId, TimeOfDayLook> = {
  goldenHour: {
    id: "goldenHour",
    sunElevation: 0.22,
    sunAzimuth: 0.85,
    zenith: [0.28, 0.48, 0.78],
    horizon: [0.98, 0.72, 0.46],
    sunColor: [1, 0.82, 0.55],
    fog: [0.93, 0.74, 0.55],
    ambient: 0.62,
    sunIntensity: 1.35,
    night: 0.04,
    fogNear: 180,
    fogFar: 1450,
    starIntensity: 0,
  },
  morningMist: {
    id: "morningMist",
    sunElevation: 0.28,
    sunAzimuth: -0.7,
    zenith: [0.52, 0.66, 0.78],
    horizon: [0.86, 0.88, 0.9],
    sunColor: [0.95, 0.93, 0.86],
    fog: [0.82, 0.86, 0.88],
    ambient: 0.7,
    sunIntensity: 1.05,
    night: 0.02,
    fogNear: 90,
    fogFar: 980,
    starIntensity: 0,
  },
  highNoon: {
    id: "highNoon",
    sunElevation: 0.92,
    sunAzimuth: 0.2,
    zenith: [0.22, 0.5, 0.92],
    horizon: [0.7, 0.84, 0.96],
    sunColor: [1, 0.98, 0.92],
    fog: [0.72, 0.84, 0.94],
    ambient: 0.78,
    sunIntensity: 1.55,
    night: 0,
    fogNear: 220,
    fogFar: 1680,
    starIntensity: 0,
  },
  sunset: {
    id: "sunset",
    sunElevation: 0.08,
    sunAzimuth: 1.15,
    zenith: [0.18, 0.22, 0.48],
    horizon: [0.98, 0.42, 0.28],
    sunColor: [1, 0.48, 0.28],
    fog: [0.86, 0.42, 0.34],
    ambient: 0.48,
    sunIntensity: 1.2,
    night: 0.18,
    fogNear: 160,
    fogFar: 1320,
    starIntensity: 0.15,
  },
  starlitNight: {
    id: "starlitNight",
    sunElevation: -0.18,
    sunAzimuth: 2.4,
    zenith: [0.03, 0.05, 0.12],
    horizon: [0.08, 0.1, 0.2],
    sunColor: [0.55, 0.62, 0.85],
    fog: [0.07, 0.09, 0.16],
    ambient: 0.22,
    sunIntensity: 0.35,
    night: 1,
    fogNear: 140,
    fogFar: 1180,
    starIntensity: 1,
  },
};

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerp3(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function mixLooks(a: TimeOfDayLook, b: TimeOfDayLook, t: number): TimeOfDayLook {
  const u = Math.min(1, Math.max(0, t));
  return {
    id: u < 0.5 ? a.id : b.id,
    sunElevation: lerp(a.sunElevation, b.sunElevation, u),
    sunAzimuth: lerp(a.sunAzimuth, b.sunAzimuth, u),
    zenith: lerp3(a.zenith, b.zenith, u),
    horizon: lerp3(a.horizon, b.horizon, u),
    sunColor: lerp3(a.sunColor, b.sunColor, u),
    fog: lerp3(a.fog, b.fog, u),
    ambient: lerp(a.ambient, b.ambient, u),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, u),
    night: lerp(a.night, b.night, u),
    fogNear: lerp(a.fogNear, b.fogNear, u),
    fogFar: lerp(a.fogFar, b.fogFar, u),
    starIntensity: lerp(a.starIntensity, b.starIntensity, u),
  };
}

export function cycleLook(elapsed: number, period = 180): TimeOfDayLook {
  const n = TIME_OF_DAY_ORDER.length;
  const t = ((elapsed / period) % n + n) % n;
  const i = Math.floor(t);
  const f = t - i;
  const a = TIME_LOOKS[TIME_OF_DAY_ORDER[i]!];
  const b = TIME_LOOKS[TIME_OF_DAY_ORDER[(i + 1) % n]!];
  return mixLooks(a, b, f);
}

export function sunDirection(look: TimeOfDayLook): [number, number, number] {
  const elev = look.sunElevation * Math.PI * 0.5;
  const az = look.sunAzimuth;
  const y = Math.sin(elev);
  const xz = Math.cos(elev);
  return [Math.cos(az) * xz, y, Math.sin(az) * xz];
}
