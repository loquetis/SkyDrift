import { clamp01, type SoundscapeStyle } from "./settings";

export interface AudioMix {
  musicVolume: number;
  windVolume: number;
  muted: boolean;
  style: SoundscapeStyle;
}

export interface AdaptiveAudioParams {
  altitude: number;
  airspeed: number;
  bank: number;
  night: number;
  paused: boolean;
}

export function defaultAudioMix(): AudioMix {
  return {
    musicVolume: 0.72,
    windVolume: 0.55,
    muted: false,
    style: "serenePads",
  };
}

export function applyMute(mix: AudioMix): { music: number; wind: number } {
  if (mix.muted) return { music: 0, wind: 0 };
  return { music: clamp01(mix.musicVolume), wind: clamp01(mix.windVolume) };
}

export function musicGainForStyle(style: SoundscapeStyle, music: number): number {
  if (style === "pureWind") return 0;
  if (style === "pianoDrift") return music * 0.92;
  return music;
}

export function windGainForStyle(style: SoundscapeStyle, wind: number): number {
  if (style === "pureWind") return Math.min(1, wind * 1.15);
  return wind;
}

export function windIntensity(params: AdaptiveAudioParams): number {
  const speed = clamp01((params.airspeed - 24) / 52);
  const bank = clamp01(Math.abs(params.bank) / 1.1);
  const pause = params.paused ? 0.28 : 1;
  return clamp01((0.16 + speed * 0.62 + bank * 0.1) * pause);
}

export function padBrightness(params: AdaptiveAudioParams): number {
  const alt = clamp01((params.altitude - 20) / 220);
  return clamp01(0.35 + alt * 0.4 + (1 - params.night) * 0.25);
}

export function padCutoffHz(params: AdaptiveAudioParams): number {
  return 420 + padBrightness(params) * 1800 + params.airspeed * 4;
}

export function motifIntervalMs(params: AdaptiveAudioParams, style: SoundscapeStyle): number {
  const base = style === "pianoDrift" ? 2400 : 3400;
  const speed = clamp01((params.airspeed - 26) / 50);
  return base - speed * 700 + params.night * 500;
}
