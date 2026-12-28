export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export const IDENTITY_QUAT: Quat = { x: 0, y: 0, z: 0, w: 1 };

export function cloneQuat(q: Quat): Quat {
  return { x: q.x, y: q.y, z: q.z, w: q.w };
}

export function quatLength(q: Quat): number {
  return Math.hypot(q.x, q.y, q.z, q.w);
}

export function normalizeQuat(q: Quat): Quat {
  const len = quatLength(q);
  if (len < 1e-12) return { ...IDENTITY_QUAT };
  return { x: q.x / len, y: q.y / len, z: q.z / len, w: q.w / len };
}

export function multiplyQuat(a: Quat, b: Quat): Quat {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

export function quatFromAxisAngle(axis: Vec3, angle: number): Quat {
  const half = angle * 0.5;
  const s = Math.sin(half);
  const len = Math.hypot(axis.x, axis.y, axis.z) || 1;
  return normalizeQuat({
    x: (axis.x / len) * s,
    y: (axis.y / len) * s,
    z: (axis.z / len) * s,
    w: Math.cos(half),
  });
}

/** Rotate a vector by a unit quaternion. */
export function rotateVec(q: Quat, v: Vec3): Vec3 {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

export function localToWorld(position: Vec3, orientation: Quat, local: Vec3): Vec3 {
  const rotated = rotateVec(orientation, local);
  return {
    x: position.x + rotated.x,
    y: position.y + rotated.y,
    z: position.z + rotated.z,
  };
}

export function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function length(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

export function normalize(v: Vec3): Vec3 {
  const len = length(v) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

/** Aircraft nose points along local -Z, matching Three.js forward. */
export const LOCAL_FORWARD: Vec3 = { x: 0, y: 0, z: -1 };
export const LOCAL_UP: Vec3 = { x: 0, y: 1, z: 0 };
export const LOCAL_RIGHT: Vec3 = { x: 1, y: 0, z: 0 };

export function forwardFromQuat(q: Quat): Vec3 {
  return rotateVec(q, LOCAL_FORWARD);
}

export function upFromQuat(q: Quat): Vec3 {
  return rotateVec(q, LOCAL_UP);
}

export function rightFromQuat(q: Quat): Vec3 {
  return rotateVec(q, LOCAL_RIGHT);
}

/**
 * Local-axis aircraft rotations.
 * Positive pitch noses up, positive yaw turns right, positive roll banks the right wing down.
 * Three.js +Y rotation turns the nose left, and +Z rotation raises the right wing, so yaw/roll
 * use the opposite axis-angle sign.
 */
export function quatPitchUp(angle: number): Quat {
  return quatFromAxisAngle({ x: 1, y: 0, z: 0 }, angle);
}

export function quatYawRight(angle: number): Quat {
  return quatFromAxisAngle({ x: 0, y: 1, z: 0 }, -angle);
}

export function quatRollRight(angle: number): Quat {
  return quatFromAxisAngle({ x: 0, y: 0, z: 1 }, -angle);
}

export function orientationFromEuler(pitch: number, yaw: number, roll: number): Quat {
  let q = cloneQuat(IDENTITY_QUAT);
  q = multiplyQuat(q, quatYawRight(yaw));
  q = multiplyQuat(q, quatPitchUp(pitch));
  q = multiplyQuat(q, quatRollRight(roll));
  return normalizeQuat(q);
}

export function extractEuler(q: Quat): { pitch: number; yaw: number; roll: number } {
  const forward = forwardFromQuat(q);
  const up = upFromQuat(q);
  const right = rightFromQuat(q);
  const yaw = Math.atan2(forward.x, -forward.z);
  const pitch = Math.asin(Math.min(1, Math.max(-1, forward.y)));
  const roll = Math.atan2(-right.y, up.y);
  return { pitch, yaw, roll };
}

export function integrateLocalRates(
  orientation: Quat,
  pitchRate: number,
  yawRate: number,
  rollRate: number,
  dt: number,
): Quat {
  let q = orientation;
  q = multiplyQuat(q, quatPitchUp(pitchRate * dt));
  q = multiplyQuat(q, quatYawRight(yawRate * dt));
  q = multiplyQuat(q, quatRollRight(rollRate * dt));
  return normalizeQuat(q);
}
