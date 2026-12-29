import * as THREE from "three";
import type { CameraMode } from "../core/settings";
import { CHASE_LOOK, CHASE_OFFSET, HORIZON_LOOK, HORIZON_OFFSET, SIDE_OFFSET, chaseFollowOrientation } from "../core/cameraMath";
import { extractEuler, orientationFromEuler } from "../core/quat";

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  lookYaw = 0;
  lookPitch = 0;
  private readonly chasePos = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly followQuat = new THREE.Quaternion();
  private readonly lastAircraft = new THREE.Vector3();
  private ready = false;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.4, 4200);
    this.chasePos.set(0, 90, 18);
    this.ready = false;
  }

  snapTo(aircraft: THREE.Object3D): void {
    this.applyFollowQuat(aircraft);
    this.offset.set(CHASE_OFFSET.x, CHASE_OFFSET.y, CHASE_OFFSET.z);
    this.offset.applyQuaternion(this.followQuat);
    this.chasePos.copy(aircraft.position).add(this.offset);
    this.lastAircraft.copy(aircraft.position);
    this.camera.position.copy(this.chasePos);
    this.look.copy(aircraft.position);
    this.tmp.set(CHASE_LOOK.x, CHASE_LOOK.y, CHASE_LOOK.z);
    this.tmp.applyQuaternion(this.followQuat);
    this.camera.lookAt(this.look.add(this.tmp));
    this.camera.up.set(0, 1, 0);
    this.ready = true;
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  update(
    mode: CameraMode,
    aircraft: THREE.Object3D,
    dt: number,
    lookYaw: number,
    lookPitch: number,
    attract: boolean,
    airspeed = 42,
    trickActive = false,
  ): void {
    const speedT = Math.min(1, Math.max(0, (airspeed - 74) / 666));
    const blend = 1 - Math.exp(-6 * dt);
    this.lookYaw += (lookYaw - this.lookYaw) * blend;
    this.lookPitch += (lookPitch - this.lookPitch) * blend;

    const extraYaw = attract ? Math.sin(performance.now() * 0.00012) * 0.12 : this.lookYaw;
    const extraPitch = attract ? 0.02 : this.lookPitch;

    if (mode === "horizon") {
      this.offset.set(HORIZON_OFFSET.x, HORIZON_OFFSET.y, HORIZON_OFFSET.z);
      this.offset.applyQuaternion(aircraft.quaternion);
      this.camera.position.copy(aircraft.position).add(this.offset);
      this.tmp.set(extraYaw * 8, HORIZON_LOOK.y + extraPitch * 5, HORIZON_LOOK.z);
      this.tmp.applyQuaternion(aircraft.quaternion);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.tmp.add(aircraft.position));
      this.camera.fov = 68;
      this.camera.updateProjectionMatrix();
      this.lastAircraft.copy(aircraft.position);
      return;
    }

    if (mode === "wing") {
      this.offset.set(SIDE_OFFSET.x, SIDE_OFFSET.y, SIDE_OFFSET.z);
      this.offset.applyQuaternion(aircraft.quaternion);
      this.desired.copy(aircraft.position).add(this.offset);
      this.chasePos.add(this.tmp.copy(aircraft.position).sub(this.lastAircraft));
      this.lastAircraft.copy(aircraft.position);
      if (!this.ready || this.chasePos.distanceTo(this.desired) > 48 + airspeed * 0.2) this.chasePos.copy(this.desired);
      this.chasePos.lerp(this.desired, 1 - Math.exp(-(7.5 + speedT * 6) * dt));
      this.camera.position.copy(this.chasePos);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(aircraft.position);
      this.camera.fov = 50;
      this.camera.updateProjectionMatrix();
      this.ready = true;
      return;
    }

    this.applyFollowQuat(aircraft, trickActive);
    const pull = attract ? 1.35 : 1;
    this.offset.set((CHASE_OFFSET.x + extraYaw * 4) * pull, (CHASE_OFFSET.y + extraPitch * 1.6) * pull, CHASE_OFFSET.z * pull);
    this.offset.applyQuaternion(this.followQuat);
    this.desired.copy(aircraft.position).add(this.offset);
    this.chasePos.add(this.tmp.copy(aircraft.position).sub(this.lastAircraft));
    this.lastAircraft.copy(aircraft.position);
    if (!this.ready || this.chasePos.distanceTo(this.desired) > 48 + airspeed * 0.25) {
      this.chasePos.copy(this.desired);
      this.ready = true;
    }
    // Carry the flyer translation first so speed does not leave the camera behind.
    const follow = 1 - Math.exp(-(8 + speedT * 7) * dt);
    this.chasePos.lerp(this.desired, follow);
    this.camera.position.copy(this.chasePos);
    this.look.copy(aircraft.position);
    this.tmp.set(CHASE_LOOK.x + extraYaw * 6, CHASE_LOOK.y + extraPitch * 2.2, CHASE_LOOK.z);
    this.tmp.applyQuaternion(this.followQuat);
    this.look.add(this.tmp);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.look);
    this.camera.fov = 56 + speedT * 7;
    this.camera.far = 4200 + speedT * 4800;
    this.camera.updateProjectionMatrix();
  }

  private applyFollowQuat(aircraft: THREE.Object3D, trickActive = false): void {
    const q = aircraft.quaternion;
    const source = { x: q.x, y: q.y, z: q.z, w: q.w };
    if (trickActive) {
      const yaw = extractEuler(source).yaw;
      const level = orientationFromEuler(0, yaw, 0);
      this.followQuat.set(level.x, level.y, level.z, level.w);
      return;
    }
    const follow = chaseFollowOrientation(source);
    this.followQuat.set(follow.x, follow.y, follow.z, follow.w);
  }
}
