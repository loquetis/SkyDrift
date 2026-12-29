import {
  dot,
  forwardFromQuat,
  localToWorld,
  normalize,
  orientationFromEuler,
  extractEuler,
  sub,
  type Quat,
  type Vec3,
} from "./quat";

/** Chase camera sits just above and behind the flyer, looking about 9° down. */
export const CHASE_OFFSET: Vec3 = { x: 0, y: 1.22, z: 3.7 };
export const CHASE_LOOK: Vec3 = { x: 0, y: -0.38, z: -6.2 };
export const HORIZON_OFFSET: Vec3 = { x: 0, y: 0.22, z: -3.15 };
export const HORIZON_LOOK: Vec3 = { x: 0, y: 0.08, z: -10 };
export const SIDE_OFFSET: Vec3 = { x: 4.15, y: 0.32, z: 0.15 };

export interface CameraPose {
  position: Vec3;
  lookAt: Vec3;
}

/** Follow yaw fully, pitch gently, and only a little bank so the horizon stays calm. */
export function chaseFollowOrientation(orientation: Quat): Quat {
  const euler = extractEuler(orientation);
  return orientationFromEuler(euler.pitch * 0.45, euler.yaw, euler.roll * 0.08);
}

export function chaseCameraPose(aircraftPos: Vec3, orientation: Quat, extraYaw = 0, extraPitch = 0): CameraPose {
  const follow = chaseFollowOrientation(orientation);
  const offset = {
    x: CHASE_OFFSET.x + extraYaw * 4,
    y: CHASE_OFFSET.y + extraPitch * 1.6,
    z: CHASE_OFFSET.z,
  };
  return {
    position: localToWorld(aircraftPos, follow, offset),
    lookAt: localToWorld(aircraftPos, follow, {
      x: CHASE_LOOK.x + extraYaw * 6,
      y: CHASE_LOOK.y + extraPitch * 2.2,
      z: CHASE_LOOK.z,
    }),
  };
}

export function horizonCameraPose(aircraftPos: Vec3, orientation: Quat, extraYaw = 0, extraPitch = 0): CameraPose {
  return {
    position: localToWorld(aircraftPos, orientation, HORIZON_OFFSET),
    lookAt: localToWorld(aircraftPos, orientation, {
      x: extraYaw * 8,
      y: HORIZON_LOOK.y + extraPitch * 6,
      z: HORIZON_LOOK.z,
    }),
  };
}

export function cameraIsBehindAircraft(cameraPos: Vec3, aircraftPos: Vec3, orientation: Quat): boolean {
  const forward = forwardFromQuat(orientation);
  return dot(sub(cameraPos, aircraftPos), forward) < 0;
}

export function cameraLooksForward(pose: CameraPose, orientation: Quat): boolean {
  const forward = forwardFromQuat(orientation);
  const view = normalize(sub(pose.lookAt, pose.position));
  return dot(view, forward) > 0.55;
}
