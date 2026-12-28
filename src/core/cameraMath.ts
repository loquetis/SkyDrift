import { dot, forwardFromQuat, localToWorld, normalize, sub, type Quat, type Vec3 } from "./quat";

export const CHASE_OFFSET: Vec3 = { x: 0, y: 1.35, z: 5.8 };
export const CHASE_LOOK: Vec3 = { x: 0, y: 0.1, z: -2.4 };
export const HORIZON_OFFSET: Vec3 = { x: 0, y: 0.18, z: -2.35 };
export const HORIZON_LOOK: Vec3 = { x: 0, y: 0.04, z: -8 };
export const SIDE_OFFSET: Vec3 = { x: 3.6, y: 0.7, z: 0.8 };

export interface CameraPose {
  position: Vec3;
  lookAt: Vec3;
}

export function chaseCameraPose(aircraftPos: Vec3, orientation: Quat, extraYaw = 0, extraPitch = 0): CameraPose {
  const offset = {
    x: extraYaw * 5,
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
