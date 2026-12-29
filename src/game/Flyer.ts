import * as THREE from "three";

export class Flyer {
  readonly group = new THREE.Group();
  private readonly torso: THREE.Group;
  private readonly head: THREE.Mesh;
  private readonly armL: THREE.Group;
  private readonly armR: THREE.Group;
  private readonly cape: THREE.Mesh;
  private readonly scarf: THREE.Mesh;
  private readonly capeBase: Float32Array;
  private readonly scarfBase: Float32Array;
  private readonly streaks: THREE.Points;
  private readonly streakPos: Float32Array;
  private streakCount = 0;
  private readonly maxStreaks = 36;

  constructor() {
    const skin = new THREE.MeshStandardMaterial({ color: 0xe0a878, roughness: 0.58, metalness: 0.02 });
    const suit = new THREE.MeshStandardMaterial({ color: 0x3d8fd4, roughness: 0.36, metalness: 0.06, emissive: 0x163a5c, emissiveIntensity: 0.18 });
    const accent = new THREE.MeshStandardMaterial({ color: 0xe08a3c, roughness: 0.4, metalness: 0.08 });
    const cloth = new THREE.MeshStandardMaterial({
      color: 0xc4332a,
      roughness: 0.68,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const hair = new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 0.82 });
    const boot = new THREE.MeshStandardMaterial({ color: 0x1c2430, roughness: 0.5 });

    this.torso = new THREE.Group();
    this.group.add(this.torso);

    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.72, 6, 12), suit);
    chest.rotation.x = Math.PI / 2;
    chest.castShadow = true;
    this.torso.add(chest);

    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), suit);
    shoulders.scale.set(1.55, 0.72, 0.85);
    shoulders.position.z = -0.28;
    this.torso.add(shoulders);

    const hips = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), suit);
    hips.scale.set(1.05, 0.78, 1.05);
    hips.position.z = 0.38;
    this.torso.add(hips);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 8), skin);
    neck.rotation.x = Math.PI / 2;
    neck.position.set(0, 0.02, -0.62);
    this.torso.add(neck);

    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), skin);
    this.head.scale.set(0.92, 1.05, 1.08);
    this.head.position.set(0, 0.05, -0.78);
    this.head.castShadow = true;
    this.torso.add(this.head);
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), hair);
    hairCap.scale.set(1.02, 0.7, 1.08);
    hairCap.position.set(0, 0.12, -0.76);
    this.torso.add(hairCap);

    this.armL = this.makeArm(-1, suit, skin);
    this.armR = this.makeArm(1, suit, skin);
    this.torso.add(this.armL, this.armR);

    this.torso.add(this.makeLeg(-1, suit, boot), this.makeLeg(1, suit, boot));

    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.022, 8, 16), accent);
    belt.rotation.x = Math.PI / 2;
    belt.position.z = 0.16;
    this.torso.add(belt);

    const capeGeo = new THREE.PlaneGeometry(0.62, 1.35, 8, 14);
    capeGeo.rotateX(Math.PI / 2);
    this.cape = new THREE.Mesh(capeGeo, cloth);
    this.cape.position.set(0, 0.02, 0.78);
    this.cape.castShadow = true;
    this.torso.add(this.cape);
    this.capeBase = Float32Array.from(capeGeo.attributes.position!.array as Float32Array);

    const scarfGeo = new THREE.PlaneGeometry(0.1, 0.62, 2, 8);
    scarfGeo.rotateX(Math.PI / 2);
    this.scarf = new THREE.Mesh(scarfGeo, accent);
    this.scarf.position.set(0.07, 0.12, -0.28);
    this.torso.add(this.scarf);
    this.scarfBase = Float32Array.from(scarfGeo.attributes.position!.array as Float32Array);

    this.group.scale.setScalar(4.15);

    this.streakPos = new Float32Array(this.maxStreaks * 3);
    const streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute("position", new THREE.BufferAttribute(this.streakPos, 3));
    this.streaks = new THREE.Points(
      streakGeo,
      new THREE.PointsMaterial({
        map: makeSoftSprite(),
        color: 0xf4fbff,
        size: 0.35,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    this.streaks.frustumCulled = false;
    this.streaks.visible = false;
  }

  getTrail(): THREE.Points {
    return this.streaks;
  }

  updatePose(pitch: number, roll: number, yaw: number, time: number, speed: number): void {
    const breathe = Math.sin(time * 1.6) * 0.01;
    const sway = Math.sin(time * 0.9) * 0.025;
    this.torso.rotation.x = pitch * 0.16 + breathe;
    this.torso.rotation.z = -roll * 0.2;
    this.torso.rotation.y = yaw * 0.04 + sway * 0.12;
    this.head.rotation.x = -pitch * 0.3;
    this.head.rotation.z = roll * 0.1;
    this.armL.rotation.z = 0.42 + roll * 0.1 + Math.sin(time * 1.4) * 0.025;
    this.armR.rotation.z = -0.42 + roll * 0.1 + Math.sin(time * 1.4 + 0.4) * 0.025;
    this.armL.rotation.x = -0.08 - pitch * 0.08;
    this.armR.rotation.x = -0.08 - pitch * 0.08;
    this.rippleCloth(this.cape, this.capeBase, time, speed, 0.13);
    this.rippleCloth(this.scarf, this.scarfBase, time * 1.3, speed, 0.06);
  }

  updateTrail(active: boolean, origin: THREE.Vector3, back: THREE.Vector3): void {
    if (!active) {
      this.streakCount = Math.max(0, this.streakCount - 2);
    } else if (this.streakCount < this.maxStreaks) {
      this.streakCount += 1;
    }
    for (let i = this.streakCount - 1; i > 0; i -= 1) {
      this.streakPos[i * 3] = this.streakPos[(i - 1) * 3]!;
      this.streakPos[i * 3 + 1] = this.streakPos[(i - 1) * 3 + 1]!;
      this.streakPos[i * 3 + 2] = this.streakPos[(i - 1) * 3 + 2]!;
    }
    this.streakPos[0] = origin.x + back.x * 0.8;
    this.streakPos[1] = origin.y + back.y * 0.8;
    this.streakPos[2] = origin.z + back.z * 0.8;
    this.streaks.geometry.attributes.position!.needsUpdate = true;
    this.streaks.geometry.setDrawRange(0, this.streakCount);
    this.streaks.visible = active && this.streakCount > 2;
  }

  private makeArm(side: number, suit: THREE.Material, skin: THREE.Material): THREE.Group {
    const arm = new THREE.Group();
    arm.position.set(side * 0.2, 0.01, -0.3);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.34, 4, 8), suit);
    upper.rotation.z = side * 1.15;
    upper.rotation.x = Math.PI / 2.4;
    upper.position.set(side * 0.22, -0.01, -0.16);
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.3, 4, 8), suit);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(side * 0.4, -0.02, -0.42);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skin);
    hand.position.set(side * 0.42, -0.02, -0.64);
    arm.add(upper, forearm, hand);
    arm.castShadow = true;
    return arm;
  }

  private makeLeg(side: number, suit: THREE.Material, boot: THREE.Material): THREE.Group {
    const leg = new THREE.Group();
    leg.position.set(side * 0.08, -0.02, 0.46);
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.46, 4, 8), suit);
    limb.rotation.x = Math.PI / 2;
    limb.position.z = 0.26;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.16), boot);
    foot.position.set(0, -0.015, 0.56);
    leg.add(limb, foot);
    return leg;
  }

  private rippleCloth(mesh: THREE.Mesh, base: Float32Array, time: number, speed: number, amp: number): void {
    const pos = mesh.geometry.attributes.position!;
    const wind = 0.55 + Math.min(1, speed / 70) * 0.8;
    for (let i = 0; i < pos.count; i += 1) {
      const x = base[i * 3]!;
      const y = base[i * 3 + 1]!;
      const z = base[i * 3 + 2]!;
      const along = Math.max(0, z);
      const wave = Math.sin(z * 5.4 + time * 7.2 + x * 2.4) * amp * wind * (0.35 + along);
      const sway = Math.sin(time * 3.1 + z * 2.2) * 0.04 * wind * along;
      pos.setXYZ(i, x + sway, y + wave * 0.45 - along * 0.08, z + wave * 0.2);
    }
    pos.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }
}

function makeSoftSprite(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  gradient.addColorStop(0, "rgba(255,255,255,0.9)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}
