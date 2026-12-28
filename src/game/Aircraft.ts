import * as THREE from "three";

export class Aircraft {
  readonly group = new THREE.Group();
  readonly leftAileron: THREE.Mesh;
  readonly rightAileron: THREE.Mesh;
  readonly elevator: THREE.Mesh;
  readonly rudder: THREE.Mesh;
  private readonly trailGeo: THREE.BufferGeometry;
  private readonly trail: THREE.Line;
  private readonly trailPositions: Float32Array;
  private trailCount = 0;
  private readonly maxTrail = 48;

  constructor() {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xf4f1ea,
      metalness: 0.18,
      roughness: 0.38,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xd9783a,
      metalness: 0.22,
      roughness: 0.34,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x8ec8e8,
      metalness: 0.4,
      roughness: 0.12,
      transparent: true,
      opacity: 0.72,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x2a3340,
      metalness: 0.3,
      roughness: 0.4,
    });

    const fuselage = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 3.4, 6, 12), bodyMat);
    fuselage.rotation.x = Math.PI / 2;
    fuselage.castShadow = true;
    this.group.add(fuselage);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 12), accentMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -2.35;
    this.group.add(nose);

    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), glassMat);
    canopy.scale.set(0.85, 0.7, 1.35);
    canopy.position.set(0, 0.32, -0.35);
    this.group.add(canopy);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.08, 1.15), bodyMat);
    wing.position.set(0, 0.02, 0.1);
    wing.castShadow = true;
    this.group.add(wing);

    const wingTipL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.7), accentMat);
    wingTipL.position.set(-4.45, 0.04, 0.18);
    const wingTipR = wingTipL.clone();
    wingTipR.position.x = 4.45;
    this.group.add(wingTipL, wingTipR);

    this.leftAileron = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.32), accentMat);
    this.leftAileron.position.set(-2.6, 0.02, 0.72);
    this.rightAileron = this.leftAileron.clone();
    this.rightAileron.position.x = 2.6;
    this.group.add(this.leftAileron, this.rightAileron);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.55), bodyMat);
    tail.position.set(0, 0.18, 1.85);
    this.group.add(tail);

    this.elevator = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.045, 0.28), accentMat);
    this.elevator.position.set(0, 0.18, 2.18);
    this.group.add(this.elevator);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.95, 0.7), bodyMat);
    fin.position.set(0, 0.62, 1.85);
    this.group.add(fin);

    this.rudder = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.8, 0.28), accentMat);
    this.rudder.position.set(0, 0.62, 2.22);
    this.group.add(this.rudder);

    const spinner = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), darkMat);
    spinner.position.z = -2.9;
    this.group.add(spinner);
    this.group.scale.setScalar(2.15);

    this.trailPositions = new Float32Array(this.maxTrail * 2 * 3);
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute("position", new THREE.BufferAttribute(this.trailPositions, 3));
    const trailMat = new THREE.LineBasicMaterial({
      color: 0xf7fbff,
      transparent: true,
      opacity: 0.45,
    });
    this.trail = new THREE.LineSegments(this.trailGeo, trailMat);
    this.trail.frustumCulled = false;
  }

  getTrail(): THREE.Line {
    return this.trail;
  }

  updateControls(pitch: number, roll: number, yaw: number): void {
    this.leftAileron.rotation.x = roll * 0.45;
    this.rightAileron.rotation.x = -roll * 0.45;
    this.elevator.rotation.x = -pitch * 0.5;
    this.rudder.rotation.y = yaw * 0.5;
  }

  updateTrail(active: boolean, leftTip: THREE.Vector3, rightTip: THREE.Vector3): void {
    if (!active) {
      this.trailCount = Math.max(0, this.trailCount - 1);
    } else if (this.trailCount < this.maxTrail) {
      this.trailCount += 1;
    }
    for (let i = this.trailCount - 1; i > 0; i -= 1) {
      const dst = i * 6;
      const src = (i - 1) * 6;
      for (let k = 0; k < 6; k += 1) this.trailPositions[dst + k] = this.trailPositions[src + k]!;
    }
    this.trailPositions[0] = leftTip.x;
    this.trailPositions[1] = leftTip.y;
    this.trailPositions[2] = leftTip.z;
    this.trailPositions[3] = rightTip.x;
    this.trailPositions[4] = rightTip.y;
    this.trailPositions[5] = rightTip.z;
    this.trailGeo.attributes.position!.needsUpdate = true;
    this.trailGeo.setDrawRange(0, Math.max(0, (this.trailCount - 1) * 2));
  }

  wingTips(outL: THREE.Vector3, outR: THREE.Vector3): void {
    outL.set(-4.6, 0.05, 0.2);
    outR.set(4.6, 0.05, 0.2);
    this.group.localToWorld(outL);
    this.group.localToWorld(outR);
  }
}
