import { clamp } from "./physics";

export interface AxisPair {
  pitch: number;
  roll: number;
}

export interface FlightAxes {
  pitch: number;
  roll: number;
  yaw: number;
}

export const MOUSE_IDLE_MS = 240;

export function applyDeadzoneCubic(value: number, deadzone: number, sensitivity: number): number {
  const a = Math.abs(value);
  if (a <= deadzone) return 0;
  const span = Math.max(1e-6, 1 - deadzone);
  const s = clamp((a - deadzone) / span, 0, 1);
  const curved = s * s * s;
  return Math.sign(value) * clamp(curved * sensitivity, 0, 1) * 1;
}

export function mouseYoke(opts: {
  enabled: boolean;
  idle: boolean;
  nx: number;
  ny: number;
  deadzone: number;
  sensitivity: number;
}): AxisPair {
  if (!opts.enabled || opts.idle) return { pitch: 0, roll: 0 };
  return {
    pitch: applyDeadzoneCubic(opts.ny, opts.deadzone, opts.sensitivity),
    roll: applyDeadzoneCubic(opts.nx, opts.deadzone, opts.sensitivity),
  };
}

export function mergeFlightControls(keyboard: FlightAxes, gamepad: FlightAxes, mouse: AxisPair): FlightAxes {
  return {
    pitch: clamp(keyboard.pitch + gamepad.pitch + mouse.pitch, -1, 1),
    roll: clamp(keyboard.roll + gamepad.roll + mouse.roll, -1, 1),
    yaw: clamp(keyboard.yaw + gamepad.yaw, -1, 1),
  };
}

export function isMouseIdle(now: number, lastMoveAt: number, hasMoved: boolean, timeoutMs = MOUSE_IDLE_MS): boolean {
  if (!hasMoved) return true;
  return now - lastMoveAt > timeoutMs;
}
