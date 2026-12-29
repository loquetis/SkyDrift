import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const SKIN_BONES = new Set([
  "neck_01",
  "Head",
  "hand_l",
  "hand_r",
  "index_01_l",
  "index_02_l",
  "index_03_l",
  "index_01_r",
  "index_02_r",
  "index_03_r",
  "middle_01_l",
  "middle_02_l",
  "middle_03_l",
  "middle_01_r",
  "middle_02_r",
  "middle_03_r",
  "pinky_01_l",
  "pinky_02_l",
  "pinky_03_l",
  "pinky_01_r",
  "pinky_02_r",
  "pinky_03_r",
  "ring_01_l",
  "ring_02_l",
  "ring_03_l",
  "ring_01_r",
  "ring_02_r",
  "ring_03_r",
  "thumb_01_l",
  "thumb_02_l",
  "thumb_03_l",
  "thumb_01_r",
  "thumb_02_r",
  "thumb_03_r",
]);

const BOOT_BONES = new Set(["foot_l", "foot_r", "ball_l", "ball_r", "ball_leaf_l", "ball_leaf_r"]);

export class Flyer {
  readonly group = new THREE.Group();
  private readonly modelRoot = new THREE.Group();
  private readonly bones = new Map<string, THREE.Bone>();
  private readonly rest = new Map<string, THREE.Quaternion>();
  private hair: THREE.Object3D | null = null;
  private ready = false;
  private readonly basePosition = new THREE.Vector3();

  constructor() {
    this.group.add(this.modelRoot);
    const fill = new THREE.PointLight(0xfff4e4, 1.8, 10, 1.4);
    fill.position.set(0.2, 1.4, 1.8);
    this.group.add(fill);
    void this.load().catch((err: unknown) => {
      console.error("Flyer load failed", err);
    });
  }

  updatePose(pitch: number, roll: number, yaw: number, time: number, speed: number, chaseView = false): void {
    if (!this.ready) return;
    const breathe = Math.sin(time * 1.45) * 0.025;
    const sway = Math.sin(time * 0.8) * 0.03;
    this.modelRoot.rotation.y = Math.PI;
    this.modelRoot.rotation.z = -roll * 0.08 + sway * 0.15;
    this.modelRoot.position.set(
      this.basePosition.x,
      this.basePosition.y + Math.sin(time * 1.2) * 0.015,
      this.basePosition.z,
    );

    this.poseBone("spine_02", breathe + pitch * 0.04, yaw * 0.03, -roll * 0.06);
    this.poseBone("spine_03", breathe * 0.6, yaw * 0.04, -roll * 0.05);
    // Chase Cam looks over the shoulders, so lift the crown until the hair clears them.
    const headPitch = chaseView ? -0.52 : 0.16;
    this.poseBone("Head", headPitch - pitch * 0.08, yaw * 0.06, roll * 0.04);

    // Arms trail beside the body, hands flat. Feet point back along the flight line.
    this.poseBone("upperarm_l", -0.08, 0.04, -1.15);
    this.poseBone("upperarm_r", -0.08, -0.04, 1.15);
    this.poseBone("lowerarm_l", 0.04, 0, 0);
    this.poseBone("lowerarm_r", 0.04, 0, 0);
    this.poseBone("hand_l", 0.05, 0, 0.08);
    this.poseBone("hand_r", 0.05, 0, -0.08);
    this.poseBone("thigh_l", 0.02, 0.02, 0.04);
    this.poseBone("thigh_r", 0.02, -0.02, -0.04);
    this.poseBone("calf_l", 0.04, 0, 0);
    this.poseBone("calf_r", 0.04, 0, 0);
    this.poseBone("foot_l", 1.15, 0, 0);
    this.poseBone("foot_r", 1.15, 0, 0);

    if (this.hair) {
      this.hair.rotation.x = Math.sin(time * 6.4) * 0.03 * (0.6 + Math.min(1, speed / 70));
      this.hair.rotation.z = Math.sin(time * 5.1) * 0.02;
    }
  }

  private async load(): Promise<void> {
    const loader = new GLTFLoader();
    const base = import.meta.env.BASE_URL;
    const [bodyGltf, hairGltf] = await Promise.all([
      loader.loadAsync(`${base}models/flyer.glb`),
      loader.loadAsync(`${base}models/flyer-hair.glb`),
    ]);

    const body = bodyGltf.scene;
    let bodyMesh: THREE.SkinnedMesh | null = null;
    body.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        const bone = obj as THREE.Bone;
        this.bones.set(bone.name, bone);
        this.rest.set(bone.name, bone.quaternion.clone());
      }
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        const mesh = obj as THREE.SkinnedMesh;
        mesh.castShadow = true;
        mesh.frustumCulled = false;
        if (mesh.name.includes("Sphere") || mesh.name.toLowerCase().includes("superhero") || !bodyMesh) {
          if (!mesh.name.startsWith("Face")) bodyMesh = mesh;
        }
      }
    });

    const suitMesh = bodyMesh as THREE.SkinnedMesh | null;
    if (suitMesh) this.dressAsFlightSuit(suitMesh);

    const hairScene = hairGltf.scene;
    hairScene.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        const bone = obj as THREE.Bone;
        const key = `hair:${bone.name}`;
        this.bones.set(key, bone);
        this.rest.set(key, bone.quaternion.clone());
      }
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        const hairMesh = obj as THREE.SkinnedMesh;
        hairMesh.frustumCulled = false;
        hairMesh.castShadow = true;
        const mat = hairMesh.material as THREE.MeshStandardMaterial;
        mat.color = new THREE.Color(0x3a271c);
        mat.roughness = 0.72;
        mat.metalness = 0.02;
        this.hair = hairMesh;
      }
    });

    // Head toward local -Z (flight forward), back toward +Y, belly down.
    body.rotation.x = -Math.PI / 2;
    body.rotation.y = Math.PI;
    body.rotation.z = Math.PI;
    hairScene.rotation.x = -Math.PI / 2;
    hairScene.rotation.y = Math.PI;
    hairScene.rotation.z = Math.PI;
    this.modelRoot.add(body, hairScene);
    this.modelRoot.scale.setScalar(2.05);
    this.ready = true;
    this.updatePose(0, 0, 0, 0, 40);
    this.centerModel();
  }

  private centerModel(): void {
    this.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.modelRoot);
    const centerWorld = box.getCenter(new THREE.Vector3());
    const centerLocal = this.group.worldToLocal(centerWorld.clone());
    this.modelRoot.position.sub(centerLocal);
    // Keep the torso near the flight origin after the flying pose.
    this.modelRoot.position.z += 0.05;
    this.basePosition.copy(this.modelRoot.position);
  }

  private poseBone(name: string, x: number, y: number, z: number): void {
    this.applyBone(name, x, y, z);
    this.applyBone(`hair:${name}`, x, y, z);
  }

  private applyBone(name: string, x: number, y: number, z: number): void {
    const bone = this.bones.get(name);
    const rest = this.rest.get(name);
    if (!bone || !rest) return;
    bone.quaternion.copy(rest);
    bone.rotateX(x);
    bone.rotateY(y);
    bone.rotateZ(z);
  }

  private dressAsFlightSuit(mesh: THREE.SkinnedMesh): void {
    const source = mesh.material as THREE.MeshStandardMaterial;
    const material = source.clone();
    material.roughness = 0.48;
    material.metalness = 0.04;

    const geometry = mesh.geometry;
    const skinIndex = geometry.getAttribute("skinIndex");
    const skinWeight = geometry.getAttribute("skinWeight");
    const position = geometry.getAttribute("position");
    const bones = mesh.skeleton.bones;
    const mask = new Float32Array(position.count);

    const kindOf = (boneIndex: number): number => {
      const name = bones[boneIndex]?.name ?? "";
      if (SKIN_BONES.has(name) || name.includes("leaf") || name === "Head" || name.startsWith("neck")) return 1;
      if (BOOT_BONES.has(name)) return 2;
      return 0;
    };

    for (let i = 0; i < position.count; i += 1) {
      let skin = 0;
      let boot = 0;
      for (let k = 0; k < 4; k += 1) {
        const weight = skinWeight.getComponent(i, k);
        const kind = kindOf(skinIndex.getComponent(i, k));
        if (kind === 1) skin += weight;
        if (kind === 2) boot += weight;
      }
      // 0 suit, 1 bare skin, 2 boots. Mixed weights keep a soft cuff at the wrists and ankles.
      if (skin > 0.45) mask[i] = 1;
      else if (boot > 0.4) mask[i] = 2;
      else mask[i] = 0;
    }
    geometry.setAttribute("suitMask", new THREE.BufferAttribute(mask, 1));

    material.onBeforeCompile = (shader) => {
      shader.vertexShader = `attribute float suitMask;\nvarying float vSuitMask;\nvarying vec3 vBindPos;\n${shader.vertexShader}`;
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvSuitMask = suitMask;\nvBindPos = position;",
      );
      shader.fragmentShader = `varying float vSuitMask;\nvarying vec3 vBindPos;\n${shader.fragmentShader}`;
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        if (vSuitMask > 1.5) {
          diffuseColor.rgb = vec3(0.07, 0.09, 0.13);
        } else if (vSuitMask < 0.5) {
          vec3 suit = vec3(0.10, 0.34, 0.58);
          diffuseColor.rgb = suit;
        }`,
      );
    };
    material.customProgramCacheKey = () => "skydrift-flight-suit";
    material.needsUpdate = true;
    mesh.material = material;
  }
}
