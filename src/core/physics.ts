export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface FlightInput {
  pitch: number;
  roll: number;
  yaw: number;
  throttleDelta: number;
  levelOut: boolean;
}

export interface FlightState {
  position: Vec3;
  velocity: Vec3;
  pitch: number;
  yaw: number;
  roll: number;
  throttle: number;
  airspeed: number;
  boosting: boolean;
}

export interface PhysicsConfig {
  minSpeed: number;
  maxSpeed: number;
  pitchRate: number;
  rollRate: number;
  yawRate: number;
  autoLevel: boolean;
  invertPitch: boolean;
  zenClearance: number;
}

export const DEFAULT_PHYSICS: PhysicsConfig = {
  minSpeed: 26,
  maxSpeed: 74,
  pitchRate: 0.85,
  rollRate: 1.35,
  yawRate: 0.48,
  autoLevel: true,
  invertPitch: false,
  zenClearance: 22,
};

export function createFlightState(partial?: Partial<FlightState>): FlightState {
  const base: FlightState = {
    position: { x: 0, y: 86, z: 0 },
    velocity: { x: 0, y: 0, z: -42 },
    pitch: 0,
    yaw: 0,
    roll: 0,
    throttle: 0.52,
    airspeed: 42,
    boosting: false,
  };
  if (!partial) return base;
  return {
    ...base,
    ...partial,
    position: { ...(partial.position ?? base.position) },
    velocity: { ...(partial.velocity ?? base.velocity) },
  };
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
  const deg = ((-yaw * 180) / Math.PI + 360) % 360;
  return deg;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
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
  };

  const pitchCmd = config.invertPitch ? -input.pitch : input.pitch;
  const rollCmd = input.roll;
  const yawCmd = input.yaw;

  next.throttle = clamp(next.throttle + input.throttleDelta * dt, 0.12, 1);
  next.boosting = next.throttle > 0.86;
  const targetSpeed = config.minSpeed + next.throttle * (config.maxSpeed - config.minSpeed);
  next.airspeed = damp(next.airspeed, targetSpeed, 1.6, dt);

  next.roll += rollCmd * config.rollRate * dt;
  next.pitch += pitchCmd * config.pitchRate * dt;
  next.yaw += yawCmd * config.yawRate * dt;

  // Coordinated turn: bank induces yaw.
  next.yaw += Math.sin(next.roll) * 0.55 * dt;

  const assisting = config.autoLevel || input.levelOut;
  const rollNeutral = Math.abs(rollCmd) < 0.08;
  const pitchNeutral = Math.abs(pitchCmd) < 0.08;
  if (assisting && rollNeutral) {
    next.roll = damp(next.roll, 0, input.levelOut ? 3.4 : 1.35, dt);
  }
  if (assisting && pitchNeutral) {
    next.pitch = damp(next.pitch, 0.02, input.levelOut ? 2.8 : 0.9, dt);
  }

  next.roll = clamp(next.roll, -1.15, 1.15);
  next.pitch = clamp(next.pitch, -0.72, 0.72);
  next.yaw = wrapAngle(next.yaw);

  const lift = 2.4 + next.airspeed * 0.018;
  const climb = Math.sin(next.pitch) * next.airspeed + lift * 0.08 - Math.abs(next.roll) * 1.6;
  const cp = Math.cos(next.pitch);
  const cy = Math.cos(next.yaw);
  const sy = Math.sin(next.yaw);

  next.velocity.x = sy * cp * next.airspeed;
  next.velocity.z = -cy * cp * next.airspeed;
  next.velocity.y = damp(next.velocity.y, climb, 3.2, dt);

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
    state.pitch = damp(state.pitch, 0.18 + t * 0.22, 2.4 + t * 2.2, dt);
    state.velocity.y = Math.max(state.velocity.y, 4 + t * 16);
    state.position.y += (6 + t * 18) * dt;
    state.roll = damp(state.roll, 0, 1.8, dt);
  }
  if (state.position.y < floor) {
    state.position.y = floor;
    state.velocity.y = Math.max(state.velocity.y, 8);
    state.pitch = Math.max(state.pitch, 0.16);
  }
}

export function emptyInput(): FlightInput {
  return { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, levelOut: false };
}
