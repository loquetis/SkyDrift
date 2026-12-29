import * as THREE from "three";
import type { CameraMode } from "../core/settings";
import { CHASE_LOOK, CHASE_OFFSET, HORIZON_LOOK, HORIZON_OFFSET, SIDE_OFFSET } from "../core/cameraMath";

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  lookYaw = 0;
  lookPitch = 0;
  private readonly chasePos = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private ready = false;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.4, 4200);
    this.chasePos.set(0, 90, 18);
    this.ready = false;
  }

  snapTo(aircraft: THREE.Object3D): void {
    this.offset.set(CHASE_OFFSET.x, CHASE_OFFSET.y, CHASE_OFFSET.z);
    aircraft.localToWorld(this.offset);
    this.chasePos.copy(this.offset);
    this.camera.position.copy(this.chasePos);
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
  ): void {
    this.lookYaw += (lookYaw - this.lookYaw) * (1 - Math.exp(-6 * dt));
    this.lookPitch += (lookPitch - this.lookPitch) * (1 - Math.exp(-6 * dt));

    const extraYaw = attract ? Math.sin(performance.now() * 0.00012) * 0.18 : this.lookYaw;
    const extraPitch = attract ? 0.04 : this.lookPitch;
    const pull = attract ? 1.55 : 1;

    if (mode === "horizon") {
      this.offset.set(HORIZON_OFFSET.x, HORIZON_OFFSET.y, HORIZON_OFFSET.z);
      this.offset.applyQuaternion(aircraft.quaternion);
      this.camera.position.copy(aircraft.position).add(this.offset);
      this.tmp.set(extraYaw * 8, HORIZON_LOOK.y + extraPitch * 6, HORIZON_LOOK.z);
      this.tmp.applyQuaternion(aircraft.quaternion);
      this.camera.lookAt(this.tmp.add(aircraft.position));
      this.camera.fov = 70;
      this.camera.updateProjectionMatrix();
      return;
    }

    if (mode === "wing") {
      this.offset.set(SIDE_OFFSET.x, SIDE_OFFSET.y, SIDE_OFFSET.z);
      this.offset.applyQuaternion(aircraft.quaternion);
      this.offset.add(aircraft.position);
      this.desired.copy(this.offset);
      this.chasePos.lerp(this.desired, 1 - Math.exp(-4.5 * dt));
      this.camera.position.copy(this.chasePos);
      this.look.copy(aircraft.position);
      this.look.y += 0.4;
      this.camera.lookAt(this.look);
      this.camera.rotateY(extraYaw * 0.35);
      this.camera.fov = 58;
      this.camera.updateProjectionMatrix();
      return;
    }

    this.offset.set((CHASE_OFFSET.x + extraYaw * 5) * pull, (CHASE_OFFSET.y + extraPitch * 2.4) * pull, CHASE_OFFSET.z * pull);
    this.offset.applyQuaternion(aircraft.quaternion);
    this.desired.copy(aircraft.position).add(this.offset);
    if (!this.ready || this.chasePos.distanceTo(this.desired) > 48) {
      this.chasePos.copy(this.desired);
      this.ready = true;
    }
    const follow = 1 - Math.exp(-3.4 * dt);
    this.chasePos.lerp(this.desired, follow);
    this.camera.position.copy(this.chasePos);
    this.look.copy(aircraft.position);
    this.tmp.set(CHASE_LOOK.x, CHASE_LOOK.y, CHASE_LOOK.z);
    this.tmp.applyQuaternion(aircraft.quaternion);
    this.look.add(this.tmp);
    this.camera.lookAt(this.look);
    this.camera.fov = 58;
    this.camera.updateProjectionMatrix();
  }
}
