import * as THREE from "three";
import { propsForChunk, worldSeedHash, type PropInstance } from "../core/scenery";
import { biomeColor, CHUNK_SIZE, chunkKey, chunkOrigin, TerrainField, WATER_LEVEL, worldToChunk } from "../core/terrain";
import type { TimeOfDayLook } from "../core/timeOfDay";
import { sunDirection } from "../core/timeOfDay";
import type { QualityProfile } from "./quality";
import { SKY_FRAG, SKY_VERT, WATER_FRAG, WATER_VERT } from "./shaders";

interface Chunk {
  mesh: THREE.Mesh;
  props: THREE.Group;
  cx: number;
  cz: number;
}

export class World {
  readonly group = new THREE.Group();
  field: TerrainField;
  private readonly chunks = new Map<string, Chunk>();
  private readonly terrainMat: THREE.MeshStandardMaterial;
  private readonly waterMat: THREE.ShaderMaterial;
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly water: THREE.Mesh;
  private readonly sky: THREE.Mesh;
  private clouds = new THREE.Group();
  private birds = new THREE.Group();
  private motes: THREE.Points | null = null;
  private readonly sun: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly dummy = new THREE.Object3D();
  private quality: QualityProfile;
  private seedHash = 1;
  private readonly pineGeo: THREE.BufferGeometry;
  private readonly broadleafGeo: THREE.BufferGeometry;
  private readonly rockGeo: THREE.BufferGeometry;
  private readonly grassGeo: THREE.BufferGeometry;
  private readonly foliageMat: THREE.MeshStandardMaterial;
  private readonly rockMat: THREE.MeshStandardMaterial;
  private readonly grassMat: THREE.MeshStandardMaterial;

  constructor(seed: string, quality: QualityProfile, scene: THREE.Scene) {
    this.field = new TerrainField(seed);
    this.quality = quality;
    this.seedHash = worldSeedHash(seed);

    this.terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
    });

    this.waterMat = new THREE.ShaderMaterial({
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      transparent: true,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.3) },
        uSunColor: { value: new THREE.Color(1, 0.85, 0.6) },
        uDeep: { value: new THREE.Color(0.05, 0.22, 0.34) },
        uShallow: { value: new THREE.Color(0.18, 0.52, 0.56) },
        uFogColor: { value: new THREE.Color(0.93, 0.74, 0.55) },
        uHorizon: { value: new THREE.Color(0.98, 0.72, 0.46) },
        uZenith: { value: new THREE.Color(0.28, 0.48, 0.78) },
        uFogNear: { value: 180 },
        uFogFar: { value: 1450 },
        uTime: { value: 0 },
        uCameraPos: { value: new THREE.Vector3() },
      },
    });

    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color(0.28, 0.48, 0.78) },
        uHorizon: { value: new THREE.Color(0.98, 0.72, 0.46) },
        uSunColor: { value: new THREE.Color(1, 0.82, 0.55) },
        uSunDir: { value: new THREE.Vector3(0.4, 0.3, 0.5) },
        uNight: { value: 0 },
        uStars: { value: 0 },
        uTime: { value: 0 },
      },
    });

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 40, 24), this.skyMat);
    this.sky.frustumCulled = false;
    this.group.add(this.sky);

    const waterGeo = new THREE.PlaneGeometry(5200, 5200, 72, 72);
    waterGeo.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(waterGeo, this.waterMat);
    this.water.position.y = WATER_LEVEL;
    this.group.add(this.water);

    this.sun = new THREE.DirectionalLight(0xffe2b0, 1.45);
    this.sun.castShadow = quality.shadows;
    this.sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    this.sun.shadow.camera.near = 20;
    this.sun.shadow.camera.far = 420;
    this.sun.shadow.camera.left = -90;
    this.sun.shadow.camera.right = 90;
    this.sun.shadow.camera.top = 90;
    this.sun.shadow.camera.bottom = -90;
    this.sun.shadow.bias = -0.0007;
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x6a7a4a, 0.78);
    scene.add(this.sun, this.hemi, this.sun.target);

    this.pineGeo = makePineGeometry();
    this.broadleafGeo = makeBroadleafGeometry();
    this.rockGeo = new THREE.DodecahedronGeometry(0.7, 0);
    this.grassGeo = makeGrassGeometry();
    this.foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.86, metalness: 0.02 });
    this.rockMat = new THREE.MeshStandardMaterial({ color: 0x8a8178, roughness: 0.92, metalness: 0.04 });
    this.grassMat = new THREE.MeshStandardMaterial({ color: 0x6aaa45, roughness: 0.9, side: THREE.DoubleSide });

    this.group.add(this.clouds);
    this.group.add(this.birds);
    this.rebuildDecor();
  }

  setSeed(seed: string): void {
    this.field = new TerrainField(seed);
    this.seedHash = worldSeedHash(seed);
    this.clearChunks();
    this.rebuildDecor();
  }

  setQuality(quality: QualityProfile): void {
    this.quality = quality;
    this.sun.castShadow = quality.shadows;
    this.sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    this.clearChunks();
    this.rebuildDecor();
  }

  update(camera: THREE.Camera, flyerPos: THREE.Vector3, look: TimeOfDayLook, time: number): void {
    this.syncChunks(flyerPos.x, flyerPos.z);
    this.sky.position.copy(camera.position);
    this.water.position.x = flyerPos.x;
    this.water.position.z = flyerPos.z;

    const dir = sunDirection(look);
    const sunDir = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
    this.sun.position.copy(flyerPos).addScaledVector(sunDir, 240);
    this.sun.target.position.copy(flyerPos);
    this.sun.intensity = look.sunIntensity;
    this.sun.color.setRGB(look.sunColor[0], look.sunColor[1], look.sunColor[2]);
    this.hemi.intensity = look.ambient;

    const fog = new THREE.Color(look.fog[0], look.fog[1], look.fog[2]);
    const sunCol = new THREE.Color(look.sunColor[0], look.sunColor[1], look.sunColor[2]);

    this.waterMat.uniforms.uSunDir!.value.copy(sunDir);
    this.waterMat.uniforms.uSunColor!.value.copy(sunCol);
    this.waterMat.uniforms.uFogColor!.value.copy(fog);
    this.waterMat.uniforms.uHorizon!.value.setRGB(look.horizon[0], look.horizon[1], look.horizon[2]);
    this.waterMat.uniforms.uZenith!.value.setRGB(look.zenith[0], look.zenith[1], look.zenith[2]);
    this.waterMat.uniforms.uFogNear!.value = look.fogNear;
    this.waterMat.uniforms.uFogFar!.value = look.fogFar;
    this.waterMat.uniforms.uTime!.value = time;
    this.waterMat.uniforms.uCameraPos!.value.copy(camera.position);

    this.skyMat.uniforms.uZenith!.value.setRGB(look.zenith[0], look.zenith[1], look.zenith[2]);
    this.skyMat.uniforms.uHorizon!.value.setRGB(look.horizon[0], look.horizon[1], look.horizon[2]);
    this.skyMat.uniforms.uSunColor!.value.copy(sunCol);
    this.skyMat.uniforms.uSunDir!.value.copy(sunDir);
    this.skyMat.uniforms.uNight!.value = look.night;
    this.skyMat.uniforms.uStars!.value = look.starIntensity;
    this.skyMat.uniforms.uTime!.value = time;

    this.updateClouds(flyerPos, time, look);
    this.updateBirds(flyerPos, time);
    this.updateMotes(flyerPos, time);
  }

  surfaceY(x: number, z: number): number {
    return Math.max(this.field.heightAt(x, z), WATER_LEVEL);
  }

  private clearChunks(): void {
    for (const chunk of this.chunks.values()) {
      this.group.remove(chunk.mesh);
      this.group.remove(chunk.props);
      chunk.mesh.geometry.dispose();
    }
    this.chunks.clear();
  }

  private syncChunks(x: number, z: number): void {
    const { cx, cz } = worldToChunk(x, z);
    const r = this.quality.chunkRadius;
    const needed = new Set<string>();
    for (let dz = -r; dz <= r; dz += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        const key = chunkKey(cx + dx, cz + dz);
        needed.add(key);
        if (!this.chunks.has(key)) this.chunks.set(key, this.buildChunk(cx + dx, cz + dz, Math.max(Math.abs(dx), Math.abs(dz))));
      }
    }
    for (const [key, chunk] of this.chunks) {
      if (!needed.has(key)) {
        this.group.remove(chunk.mesh);
        this.group.remove(chunk.props);
        chunk.mesh.geometry.dispose();
        this.chunks.delete(key);
      }
    }
  }

  private buildChunk(cx: number, cz: number, lod: number): Chunk {
    const segs = lod <= 1 ? this.quality.segments : lod <= 3 ? Math.max(20, Math.round(this.quality.segments * 0.55)) : Math.max(14, Math.round(this.quality.segments * 0.32));
    const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position!;
    const colors = new Float32Array(pos.count * 3);
    const origin = chunkOrigin(cx, cz);
    for (let i = 0; i < pos.count; i += 1) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = origin.x + CHUNK_SIZE * 0.5 + lx;
      const wz = origin.z + CHUNK_SIZE * 0.5 + lz;
      const sample = this.field.sample(wx, wz);
      pos.setY(i, sample.height);
      const [r, g, b] = biomeColor(sample.biome, sample.moisture, sample.height);
      const shade = 1 - sample.slopeHint * 0.12;
      colors[i * 3] = r * shade;
      colors[i * 3 + 1] = g * shade;
      colors[i * 3 + 2] = b * shade;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.terrainMat);
    mesh.position.set(origin.x + CHUNK_SIZE * 0.5, 0, origin.z + CHUNK_SIZE * 0.5);
    mesh.receiveShadow = true;
    this.group.add(mesh);

    const props = this.buildProps(cx, cz);
    this.group.add(props);
    return { mesh, props, cx, cz };
  }

  private buildProps(cx: number, cz: number): THREE.Group {
    const group = new THREE.Group();
    const instances = propsForChunk(this.field, this.seedHash, cx, cz, this.quality.treesPerChunk, this.quality.grassPerChunk);
    this.addInstances(group, instances.filter((p) => p.kind === "pine"), this.pineGeo, this.foliageMat, true);
    this.addInstances(group, instances.filter((p) => p.kind === "broadleaf"), this.broadleafGeo, this.foliageMat, true);
    this.addInstances(group, instances.filter((p) => p.kind === "rock"), this.rockGeo, this.rockMat, true);
    this.addInstances(group, instances.filter((p) => p.kind === "grass"), this.grassGeo, this.grassMat, false);
    return group;
  }

  private addInstances(
    group: THREE.Group,
    items: PropInstance[],
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    shadows: boolean,
  ): void {
    if (items.length === 0) return;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    mesh.castShadow = shadows && this.quality.shadows;
    mesh.receiveShadow = true;
    items.forEach((item, i) => {
      this.dummy.position.set(item.x, item.y, item.z);
      this.dummy.rotation.set(item.tiltX, item.rotationY, item.tiltZ);
      this.dummy.scale.setScalar(item.scale);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
      if (mesh.instanceColor || material === this.foliageMat) {
        const color = new THREE.Color().setHSL(0.28 + item.hue * 0.08, 0.38, 0.28 + item.hue * 0.1);
        mesh.setColorAt(i, color);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
  }

  private rebuildDecor(): void {
    this.group.remove(this.clouds);
    this.group.remove(this.birds);
    if (this.motes) {
      this.group.remove(this.motes);
      this.motes.geometry.dispose();
    }

    this.clouds = new THREE.Group();
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xfff8ee,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    for (let i = 0; i < this.quality.cloudCount; i += 1) {
      const cluster = new THREE.Group();
      const puffs = 7 + (i % 5);
      for (let p = 0; p < puffs; p += 1) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(12 + (p % 4) * 5, 12, 10), cloudMat);
        puff.scale.set(1.85, 0.72 + (p % 3) * 0.08, 1.35);
        puff.position.set((p - puffs / 2) * 13, (p % 3) * 3.2, ((p * 5) % 13) - 6);
        cluster.add(puff);
      }
      cluster.userData = {
        ox: ((i * 97) % 900) - 450,
        oz: ((i * 53) % 900) - 450,
        alt: 110 + (i % 5) * 38,
        speed: 2 + (i % 5) * 0.4,
      };
      this.clouds.add(cluster);
    }
    this.group.add(this.clouds);

    this.birds = new THREE.Group();
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x2b241c });
    for (let i = 0; i < this.quality.birdCount; i += 1) {
      const bird = new THREE.Group();
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.04, 0.28), birdMat);
      wingL.position.x = -0.7;
      const wingR = wingL.clone();
      wingR.position.x = 0.7;
      bird.add(wingL, wingR);
      bird.userData = { phase: i * 0.7, radius: 40 + i * 8, height: 18 + (i % 5) * 6 };
      this.birds.add(bird);
    }
    this.group.add(this.birds);

    const moteGeo = new THREE.BufferGeometry();
    const motePos = new Float32Array(this.quality.moteCount * 3);
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
    this.motes = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({
        map: makeMoteTexture(),
        color: 0xffe6b8,
        size: 1.15,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    this.group.add(this.motes);
  }

  private updateClouds(pos: THREE.Vector3, time: number, look: TimeOfDayLook): void {
    const tint = new THREE.Color(1, 0.96, 0.9).lerp(new THREE.Color(look.horizon[0], look.horizon[1], look.horizon[2]), 0.28);
    this.clouds.children.forEach((cluster, i) => {
      const d = cluster.userData as { ox: number; oz: number; alt: number; speed: number };
      cluster.position.set(pos.x + d.ox + Math.sin(time * 0.02 + i) * 30, d.alt, pos.z + d.oz + time * d.speed * 0.15);
      cluster.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshBasicMaterial) {
          obj.material.color.copy(tint);
          obj.material.opacity = 0.58 + (1 - look.night) * 0.26;
        }
      });
    });
  }

  private updateBirds(pos: THREE.Vector3, time: number): void {
    this.birds.children.forEach((bird) => {
      const d = bird.userData as { phase: number; radius: number; height: number };
      const a = time * 0.18 + d.phase;
      bird.position.set(pos.x + Math.cos(a) * d.radius, pos.y + d.height * 0.15, pos.z + Math.sin(a) * d.radius);
      bird.rotation.y = -a;
      const flap = Math.sin(time * 8 + d.phase) * 0.5;
      const left = bird.children[0];
      const right = bird.children[1];
      if (left) left.rotation.z = flap;
      if (right) right.rotation.z = -flap;
    });
  }

  private updateMotes(pos: THREE.Vector3, time: number): void {
    if (!this.motes) return;
    const attr = this.motes.geometry.attributes.position!;
    for (let i = 0; i < attr.count; i += 1) {
      const a = sceneryRand(this.seedHash, i, 9);
      const b = sceneryRand(this.seedHash, i, 11);
      attr.setXYZ(
        i,
        pos.x + (a - 0.5) * 180 + Math.sin(time * 0.3 + i) * 4,
        pos.y + (b - 0.3) * 40,
        pos.z + (sceneryRand(this.seedHash, i, 13) - 0.5) * 180,
      );
    }
    attr.needsUpdate = true;
  }
}

function sceneryRand(seed: number, i: number, salt: number): number {
  let h = Math.imul(seed ^ Math.imul(i + 1, 374761393) ^ Math.imul(salt, 668265263), 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function makeMoteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.45, "rgba(255,236,196,0.55)");
  gradient.addColorStop(1, "rgba(255,236,196,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function makePineGeometry(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.16, 0.26, 1.7, 6);
  trunk.translate(0, 0.85, 0);
  const crownA = new THREE.ConeGeometry(1.45, 2.2, 7);
  crownA.translate(0, 2.3, 0);
  const crownB = new THREE.ConeGeometry(1.1, 1.8, 7);
  crownB.translate(0, 3.35, 0);
  const crownC = new THREE.ConeGeometry(0.7, 1.3, 7);
  crownC.translate(0, 4.2, 0);
  return mergeGeometries(
    [trunk, crownA, crownB, crownC],
    [new THREE.Color(0.34, 0.22, 0.13), new THREE.Color(0.16, 0.4, 0.2), new THREE.Color(0.18, 0.46, 0.22), new THREE.Color(0.2, 0.5, 0.24)],
  );
}

function makeBroadleafGeometry(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.14, 0.22, 1.8, 6);
  trunk.translate(0, 0.9, 0);
  const crown = new THREE.SphereGeometry(1.35, 8, 7);
  crown.scale(1.15, 0.9, 1.1);
  crown.translate(0, 2.55, 0);
  return mergeGeometries([trunk, crown], [new THREE.Color(0.36, 0.24, 0.14), new THREE.Color(0.28, 0.52, 0.22)]);
}

function makeGrassGeometry(): THREE.BufferGeometry {
  const a = new THREE.PlaneGeometry(0.7, 0.55);
  a.translate(0, 0.28, 0);
  const b = a.clone();
  b.rotateY(Math.PI / 2);
  return mergeGeometries([a, b], [new THREE.Color(0.42, 0.68, 0.28), new THREE.Color(0.5, 0.72, 0.3)]);
}

function mergeGeometries(geos: THREE.BufferGeometry[], colors: THREE.Color[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const cols: number[] = [];
  for (let g = 0; g < geos.length; g += 1) {
    const geo = geos[g]!;
    geo.computeVertexNormals();
    const pos = geo.attributes.position!;
    const nor = geo.attributes.normal!;
    const color = colors[g]!;
    const idx = geo.index;
    const count = idx ? idx.count : pos.count;
    for (let i = 0; i < count; i += 1) {
      const vi = idx ? idx.getX(i) : i;
      positions.push(pos.getX(vi), pos.getY(vi), pos.getZ(vi));
      normals.push(nor.getX(vi), nor.getY(vi), nor.getZ(vi));
      cols.push(color.r, color.g, color.b);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  out.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  return out;
}
