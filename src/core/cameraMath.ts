import { dot, forwardFromQuat, localToWorld, normalize, sub, type Quat, type Vec3 } from "./quat";

/** Chase camera sits behind, above, and to the side so the flyer reads in profile. */
export const CHASE_OFFSET: Vec3 = { x: 5.4, y: 2.35, z: 7.4 };
export const CHASE_LOOK: Vec3 = { x: 0.05, y: 0.1, z: -1.6 };
export const HORIZON_OFFSET: Vec3 = { x: 0, y: 0.28, z: -4.5 };
export const HORIZON_LOOK: Vec3 = { x: 0, y: 0.04, z: -8 };
export const SIDE_OFFSET: Vec3 = { x: 4.4, y: 0.85, z: 0.4 };

export interface CameraPose {
  position: Vec3;
  lookAt: Vec3;
}

export function chaseCameraPose(aircraftPos: Vec3, orientation: Quat, extraYaw = 0, extraPitch = 0): CameraPose {
  const offset = {
    x: CHASE_OFFSET.x + extraYaw * 5,
    y: CHASE_OFFSET.y + extraPitch * 2.4,
    z: CHASE_OFFSET.z,
  };
  return {
    position: localToWorld(aircraftPos, orientation, offset),
    lookAt: localToWorld(aircraftPos, orientation, CHASE_LOOK),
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
