import {
  extractEuler,
  forwardFromQuat,
  IDENTITY_QUAT,
  integrateLocalRates,
  orientationFromEuler,
  rightFromQuat,
  upFromQuat,
  type Quat,
  type Vec3,
} from "./quat";
import { advanceTrick, beginTrick, type TrickKind } from "./tricks";

export type { Quat, Vec3 };

export interface FlightInput {
  pitch: number;
  roll: number;
  yaw: number;
  throttleDelta: number;
  levelOut: boolean;
  trickRoll: number;
  trickFlip: boolean;
}

export interface FlightState {
  position: Vec3;
  velocity: Vec3;
  orientation: Quat;
  pitch: number;
  yaw: number;
  roll: number;
  pitchRate: number;
  yawRate: number;
  rollRate: number;
  throttle: number;
  airspeed: number;
  boosting: boolean;
  trickKind: TrickKind;
  trickTime: number;
  trickHeading: number;
}

export interface PhysicsConfig {
  minSpeed: number;
  cruiseMaxSpeed: number;
  maxSpeed: number;
  pitchRate: number;
  rollRate: number;
  yawRate: number;
  autoLevel: boolean;
  invertPitch: boolean;
  zenClearance: number;
}

export const PITCH_LIMIT = (55 * Math.PI) / 180;
export const ROLL_LIMIT = (68 * Math.PI) / 180;
const CONTROL_NEUTRAL = 0.06;

export const CRUISE_THROTTLE_END = 0.78;
export const DEFAULT_PHYSICS: PhysicsConfig = {
  minSpeed: 26,
  cruiseMaxSpeed: 74,
  maxSpeed: 740,
  pitchRate: 0.52,
  rollRate: 0.78,
  yawRate: 0.28,
  autoLevel: true,
  invertPitch: false,
  zenClearance: 22,
};

/** Keep the old cruise curve, then ease from that ceiling up to 10x max speed. */
export function speedForThrottle(throttle: number, config: PhysicsConfig = DEFAULT_PHYSICS): number {
  const t = clamp(throttle, 0, 1);
  if (t <= CRUISE_THROTTLE_END) {
    return config.minSpeed + t * (config.cruiseMaxSpeed - config.minSpeed);
  }
  const u = (t - CRUISE_THROTTLE_END) / (1 - CRUISE_THROTTLE_END);
  const eased = u * u * (3 - 2 * u);
  const cruiseSpeed = config.minSpeed + CRUISE_THROTTLE_END * (config.cruiseMaxSpeed - config.minSpeed);
  return cruiseSpeed + eased * (config.maxSpeed - cruiseSpeed);
}

export function createFlightState(partial?: Partial<FlightState>): FlightState {
  const pitch = partial?.pitch ?? 0;
  const yaw = partial?.yaw ?? 0;
  const roll = partial?.roll ?? 0;
  const orientation = partial?.orientation
    ? { ...partial.orientation }
    : orientationFromEuler(pitch, yaw, roll);
  const euler = extractEuler(orientation);
  const base: FlightState = {
    position: { x: 0, y: 86, z: 0 },
    velocity: { x: 0, y: 0, z: -42 },
    orientation: { ...IDENTITY_QUAT },
    pitch: euler.pitch,
    yaw: euler.yaw,
    roll: euler.roll,
    pitchRate: 0,
    yawRate: 0,
    rollRate: 0,
    throttle: 0.52,
    airspeed: 42,
    boosting: false,
    trickKind: "none",
    trickTime: 0,
    trickHeading: 0,
  };
  if (!partial) {
    return {
      ...base,
      orientation,
      pitch: euler.pitch,
      yaw: euler.yaw,
      roll: euler.roll,
    };
  }
  const next: FlightState = {
    ...base,
    ...partial,
    position: { ...(partial.position ?? base.position) },
    velocity: { ...(partial.velocity ?? base.velocity) },
    orientation,
    pitch: euler.pitch,
    yaw: euler.yaw,
    roll: euler.roll,
    pitchRate: partial.pitchRate ?? 0,
    yawRate: partial.yawRate ?? 0,
    rollRate: partial.rollRate ?? 0,
  };
  if (!partial.velocity) {
    const nose = forwardFromQuat(orientation);
    next.velocity = {
      x: nose.x * next.airspeed,
      y: nose.y * next.airspeed,
      z: nose.z * next.airspeed,
    };
  }
  return next;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function wrapAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function headingDegrees(yaw: number): number {
  const deg = ((yaw * 180) / Math.PI + 360) % 360;
  return deg;
}

export function noseVector(state: FlightState): Vec3 {
  return forwardFromQuat(state.orientation);
}

export function wingVectors(state: FlightState): { left: Vec3; right: Vec3; up: Vec3 } {
  const right = rightFromQuat(state.orientation);
  const up = upFromQuat(state.orientation);
  return {
    left: { x: -right.x, y: -right.y, z: -right.z },
    right,
    up,
  };
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function syncEuler(state: FlightState): void {
  const euler = extractEuler(state.orientation);
  state.pitch = euler.pitch;
  state.yaw = wrapAngle(euler.yaw);
  state.roll = euler.roll;
}

function softenTowardLimit(angle: number, rate: number, limit: number): number {
  const abs = Math.abs(angle);
  const start = limit * 0.78;
  if (abs <= start) return rate;
  if (Math.sign(rate) !== Math.sign(angle) && angle !== 0) return rate;
  const remain = clamp((limit - abs) / Math.max(limit - start, 1e-4), 0, 1);
  return rate * remain * remain;
}

export function stepFlight(
  state: FlightState,
  input: FlightInput,
  dt: number,
  config: PhysicsConfig,
  surfaceY: number,
): FlightState {
  const next: FlightState = {
    ...state,
    position: { ...state.position },
    velocity: { ...state.velocity },
    orientation: { ...state.orientation },
  };

  const pitchCmd = config.invertPitch ? -input.pitch : input.pitch;
  const rollCmd = input.roll;
  const yawCmd = input.yaw;

  next.throttle = clamp(next.throttle + input.throttleDelta * dt, 0.12, 1);
  const targetSpeed = speedForThrottle(next.throttle, config);
  next.airspeed = damp(next.airspeed, targetSpeed, 1.35, dt);
  next.boosting = next.airspeed > config.cruiseMaxSpeed + 1;

  syncEuler(next);

  if (next.trickKind === "none" && (input.trickFlip || input.trickRoll !== 0)) {
    const started = beginTrick(next, input.trickFlip ? "flip" : input.trickRoll < 0 ? "rollLeft" : "rollRight", next.yaw);
    next.trickKind = started.trickKind;
    next.trickTime = started.trickTime;
    next.trickHeading = started.trickHeading;
  }

  if (next.trickKind !== "none") {
    const advanced = advanceTrick(next, dt);
    next.trickKind = advanced.state.trickKind;
    next.trickTime = advanced.state.trickTime;
    next.trickHeading = advanced.state.trickHeading;
    if (advanced.orientation) next.orientation = advanced.orientation;
    next.pitchRate = 0;
    next.rollRate = 0;
    next.yawRate = 0;
    syncEuler(next);
    const nose = forwardFromQuat(next.orientation);
    next.velocity.x = nose.x * next.airspeed;
    next.velocity.y = nose.y * next.airspeed;
    next.velocity.z = nose.z * next.airspeed;
    next.position.x += next.velocity.x * dt;
    next.position.y += next.velocity.y * dt;
    next.position.z += next.velocity.z * dt;
    applyZenSafety(next, surfaceY, config.zenClearance, dt);
    return next;
  }

  const pitchActive = Math.abs(pitchCmd) >= CONTROL_NEUTRAL;
  const rollActive = Math.abs(rollCmd) >= CONTROL_NEUTRAL;
  const yawActive = Math.abs(yawCmd) >= CONTROL_NEUTRAL;
  const assisting = config.autoLevel || input.levelOut;

  let targetPitchRate = pitchCmd * config.pitchRate;
  let targetRollRate = rollCmd * config.rollRate;
  let targetYawRate = yawCmd * config.yawRate;

  // Coordinated turn: bank gently yaws the nose in the same direction.
  targetYawRate += Math.sin(next.roll) * 0.36 * clamp(next.airspeed / 42, 0.65, 1.25);

  if (assisting && !rollActive) {
    targetRollRate += -next.roll * (input.levelOut ? 2.4 : 1.2);
  }
  if (assisting && !pitchActive) {
    targetPitchRate += -(next.pitch - 0.015) * (input.levelOut ? 1.9 : 0.72);
  }
  if (assisting && !yawActive) {
    targetYawRate += -next.yawRate * 0.35;
  }

  const freeRoll = rollActive;
  targetPitchRate = softenTowardLimit(next.pitch, targetPitchRate, PITCH_LIMIT);
  if (!freeRoll) targetRollRate = softenTowardLimit(next.roll, targetRollRate, ROLL_LIMIT);

  next.pitchRate = damp(next.pitchRate, targetPitchRate, 8.4, dt);
  next.rollRate = damp(next.rollRate, targetRollRate, 8.8, dt);
  next.yawRate = damp(next.yawRate, targetYawRate, 7.2, dt);

  next.orientation = integrateLocalRates(next.orientation, next.pitchRate, next.yawRate, next.rollRate, dt);
  syncEuler(next);

  if (Math.abs(next.pitch) > PITCH_LIMIT || (!freeRoll && Math.abs(next.roll) > ROLL_LIMIT)) {
    next.pitch = clamp(next.pitch, -PITCH_LIMIT, PITCH_LIMIT);
    if (!freeRoll) next.roll = clamp(next.roll, -ROLL_LIMIT, ROLL_LIMIT);
    next.orientation = orientationFromEuler(next.pitch, next.yaw, next.roll);
    if (Math.abs(next.pitch) >= PITCH_LIMIT - 1e-4) next.pitchRate *= 0.35;
    if (!freeRoll && Math.abs(next.roll) >= ROLL_LIMIT - 1e-4) next.rollRate *= 0.35;
  }

  const nose = forwardFromQuat(next.orientation);
  next.velocity.x = nose.x * next.airspeed;
  next.velocity.y = nose.y * next.airspeed;
  next.velocity.z = nose.z * next.airspeed;

  next.position.x += next.velocity.x * dt;
  next.position.y += next.velocity.y * dt;
  next.position.z += next.velocity.z * dt;

  applyZenSafety(next, surfaceY, config.zenClearance, dt);
  return next;
}

export function applyZenSafety(state: FlightState, surfaceY: number, clearance: number, dt: number): void {
  const floor = surfaceY + 8;
  const cushion = surfaceY + clearance;
  if (state.position.y < cushion) {
    const t = clamp((cushion - state.position.y) / Math.max(clearance, 1), 0, 1);
    syncEuler(state);
    state.pitch = damp(state.pitch, 0.16 + t * 0.18, 1.8 + t * 1.6, dt);
    state.roll = damp(state.roll, 0, 1.6, dt);
    state.orientation = orientationFromEuler(state.pitch, state.yaw, state.roll);
    const nose = forwardFromQuat(state.orientation);
    state.velocity.x = nose.x * state.airspeed;
    state.velocity.z = nose.z * state.airspeed;
    state.velocity.y = Math.max(nose.y * state.airspeed, 3.2 + t * 12);
    state.position.y += (4 + t * 12) * dt;
    syncEuler(state);
  }
  if (state.position.y < floor) {
    state.position.y = floor;
    state.velocity.y = Math.max(state.velocity.y, 7);
    syncEuler(state);
    state.pitch = Math.max(state.pitch, 0.14);
    state.orientation = orientationFromEuler(state.pitch, state.yaw, state.roll);
    syncEuler(state);
  }
}

export function emptyInput(): FlightInput {
  return { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, levelOut: false, trickRoll: 0, trickFlip: false };
}
