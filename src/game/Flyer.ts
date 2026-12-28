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
    const skin = new THREE.MeshStandardMaterial({ color: 0xe2b089, roughness: 0.62, metalness: 0.04 });
    const suit = new THREE.MeshStandardMaterial({ color: 0x3d7eb5, roughness: 0.46, metalness: 0.08 });
    const accent = new THREE.MeshStandardMaterial({ color: 0xd9783a, roughness: 0.42, metalness: 0.1 });
    const cloth = new THREE.MeshStandardMaterial({
      color: 0xc44536,
      roughness: 0.7,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const hair = new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 0.8 });
    const boot = new THREE.MeshStandardMaterial({ color: 0x243040, roughness: 0.55 });

    this.torso = new THREE.Group();
    this.group.add(this.torso);

    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.58, 6, 12), suit);
    chest.rotation.x = Math.PI / 2;
    chest.castShadow = true;
    this.torso.add(chest);

    const hips = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), suit);
    hips.scale.set(1.05, 0.8, 1.15);
    hips.position.z = 0.34;
    this.torso.add(hips);

    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), skin);
    this.head.position.set(0, 0.06, -0.58);
    this.head.castShadow = true;
    this.torso.add(this.head);
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), hair);
    hairCap.scale.set(1.02, 0.72, 1.05);
    hairCap.position.set(0, 0.12, -0.56);
    this.torso.add(hairCap);

    this.armL = this.makeArm(-1, suit, skin);
    this.armR = this.makeArm(1, suit, skin);
    this.torso.add(this.armL, this.armR);

    const legL = this.makeLeg(-1, suit, boot);
    const legR = this.makeLeg(1, suit, boot);
    this.torso.add(legL, legR);

    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 16), accent);
    belt.rotation.x = Math.PI / 2;
    belt.position.z = 0.22;
    this.torso.add(belt);

    const capeGeo = new THREE.PlaneGeometry(0.52, 0.95, 8, 12);
    capeGeo.rotateX(Math.PI / 2);
    this.cape = new THREE.Mesh(capeGeo, cloth);
    this.cape.position.set(0, 0.16, 0.18);
    this.cape.castShadow = true;
    this.torso.add(this.cape);
    this.capeBase = Float32Array.from(capeGeo.attributes.position!.array as Float32Array);

    const scarfGeo = new THREE.PlaneGeometry(0.12, 0.7, 2, 8);
    scarfGeo.rotateX(Math.PI / 2);
    this.scarf = new THREE.Mesh(scarfGeo, accent);
    this.scarf.position.set(0.08, 0.1, -0.42);
    this.torso.add(this.scarf);
    this.scarfBase = Float32Array.from(scarfGeo.attributes.position!.array as Float32Array);

    this.group.scale.setScalar(3.1);

    this.streakPos = new Float32Array(this.maxStreaks * 3);
    const streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute("position", new THREE.BufferAttribute(this.streakPos, 3));
    this.streaks = new THREE.Points(
      streakGeo,
      new THREE.PointsMaterial({
        map: makeSoftSprite(),
        color: 0xf4fbff,
        size: 0.55,
        transparent: true,
        opacity: 0.22,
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
    const breathe = Math.sin(time * 1.6) * 0.012;
    const sway = Math.sin(time * 0.9) * 0.03;
    this.torso.rotation.x = pitch * 0.18 + breathe;
    this.torso.rotation.z = -roll * 0.22;
    this.torso.rotation.y = yaw * 0.04 + sway * 0.15;
    this.head.rotation.x = -pitch * 0.35;
    this.head.rotation.z = roll * 0.12;
    this.armL.rotation.z = 0.18 + roll * 0.12 + Math.sin(time * 1.4) * 0.03;
    this.armR.rotation.z = -0.18 + roll * 0.12 + Math.sin(time * 1.4 + 0.4) * 0.03;
    this.armL.rotation.x = -0.12 - pitch * 0.1;
    this.armR.rotation.x = -0.12 - pitch * 0.1;
    this.rippleCloth(this.cape, this.capeBase, time, speed, 0.11);
    this.rippleCloth(this.scarf, this.scarfBase, time * 1.3, speed, 0.07);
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
    arm.position.set(side * 0.26, 0.02, -0.16);
    arm.rotation.z = side * 0.55;
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.34, 4, 8), suit);
    upper.rotation.x = Math.PI / 2.4;
    upper.position.set(side * 0.08, 0, -0.2);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skin);
    hand.position.set(side * 0.16, -0.02, -0.42);
    arm.add(upper, hand);
    arm.castShadow = true;
    return arm;
  }

  private makeLeg(side: number, suit: THREE.Material, boot: THREE.Material): THREE.Group {
    const leg = new THREE.Group();
    leg.position.set(side * 0.09, -0.02, 0.42);
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.38, 4, 8), suit);
    limb.rotation.x = Math.PI / 2;
    limb.position.z = 0.22;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.16), boot);
    foot.position.set(0, -0.02, 0.48);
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
      const wave = Math.sin(z * 6.5 + time * 7.5 + x * 3.0) * amp * wind;
      pos.setXYZ(i, x, y + wave, z + wave * 0.35);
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
