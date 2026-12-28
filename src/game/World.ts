import * as THREE from "three";
import { biomeColor, CHUNK_SIZE, chunkKey, chunkOrigin, TerrainField, WATER_LEVEL, worldToChunk } from "../core/terrain";
import { hashSeed } from "../core/noise";
import type { TimeOfDayLook } from "../core/timeOfDay";
import { sunDirection } from "../core/timeOfDay";
import type { QualityProfile } from "./quality";
import { SKY_FRAG, SKY_VERT, TERRAIN_FRAG, TERRAIN_VERT, WATER_FRAG, WATER_VERT } from "./shaders";

interface Chunk {
  mesh: THREE.Mesh;
  cx: number;
  cz: number;
}

export class World {
  readonly group = new THREE.Group();
  field: TerrainField;
  private readonly chunks = new Map<string, Chunk>();
  private readonly terrainMat: THREE.ShaderMaterial;
  private readonly waterMat: THREE.ShaderMaterial;
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly water: THREE.Mesh;
  private readonly sky: THREE.Mesh;
  private trees: THREE.InstancedMesh | null = null;
  private clouds = new THREE.Group();
  private birds = new THREE.Group();
  private motes: THREE.Points | null = null;
  private readonly sun: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly dummy = new THREE.Object3D();
  private quality: QualityProfile;
  private treeSeed = 1;

  constructor(seed: string, quality: QualityProfile, scene: THREE.Scene) {
    this.field = new TerrainField(seed);
    this.quality = quality;
    this.treeSeed = hashSeed(seed);

    this.terrainMat = new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VERT,
      fragmentShader: TERRAIN_FRAG,
      vertexColors: true,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.3) },
        uSunColor: { value: new THREE.Color(1, 0.85, 0.6) },
        uAmbient: { value: new THREE.Color(0.45, 0.5, 0.55) },
        uFogColor: { value: new THREE.Color(0.93, 0.74, 0.55) },
        uFogNear: { value: 180 },
        uFogFar: { value: 1450 },
        uCameraPos: { value: new THREE.Vector3() },
      },
    });

    this.waterMat = new THREE.ShaderMaterial({
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      transparent: true,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.3) },
        uSunColor: { value: new THREE.Color(1, 0.85, 0.6) },
        uDeep: { value: new THREE.Color(0.08, 0.28, 0.4) },
        uShallow: { value: new THREE.Color(0.22, 0.55, 0.58) },
        uFogColor: { value: new THREE.Color(0.93, 0.74, 0.55) },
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

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 20), this.skyMat);
    this.sky.frustumCulled = false;
    this.group.add(this.sky);

    const waterGeo = new THREE.PlaneGeometry(5200, 5200, 48, 48);
    waterGeo.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(waterGeo, this.waterMat);
    this.water.position.y = WATER_LEVEL;
    this.group.add(this.water);

    this.sun = new THREE.DirectionalLight(0xffe2b0, 1.3);
    this.sun.castShadow = quality.shadows;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x6a7a4a, 0.7);
    scene.add(this.sun, this.hemi, this.sun.target);

    this.group.add(this.clouds);
    this.group.add(this.birds);
    this.rebuildDecor();
  }

  setSeed(seed: string): void {
    this.field = new TerrainField(seed);
    this.treeSeed = hashSeed(seed);
    for (const chunk of this.chunks.values()) {
      this.group.remove(chunk.mesh);
      chunk.mesh.geometry.dispose();
    }
    this.chunks.clear();
    this.rebuildDecor();
  }

  setQuality(quality: QualityProfile): void {
    this.quality = quality;
    for (const chunk of this.chunks.values()) {
      this.group.remove(chunk.mesh);
      chunk.mesh.geometry.dispose();
    }
    this.chunks.clear();
    this.rebuildDecor();
  }

  update(camera: THREE.Camera, aircraftPos: THREE.Vector3, look: TimeOfDayLook, time: number): void {
    this.syncChunks(aircraftPos.x, aircraftPos.z);
    this.sky.position.copy(camera.position);
    this.water.position.x = aircraftPos.x;
    this.water.position.z = aircraftPos.z;

    const dir = sunDirection(look);
    const sunDir = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
    this.sun.position.copy(aircraftPos).addScaledVector(sunDir, 240);
    this.sun.target.position.copy(aircraftPos);
    this.sun.intensity = look.sunIntensity;
    this.sun.color.setRGB(look.sunColor[0], look.sunColor[1], look.sunColor[2]);
    this.hemi.intensity = look.ambient;

    const fog = new THREE.Color(look.fog[0], look.fog[1], look.fog[2]);
    const sunCol = new THREE.Color(look.sunColor[0], look.sunColor[1], look.sunColor[2]);
    const amb = new THREE.Color(look.horizon[0], look.horizon[1], look.horizon[2]).multiplyScalar(look.ambient);

    this.terrainMat.uniforms.uSunDir!.value.copy(sunDir);
    this.terrainMat.uniforms.uSunColor!.value.copy(sunCol);
    this.terrainMat.uniforms.uAmbient!.value.copy(amb);
    this.terrainMat.uniforms.uFogColor!.value.copy(fog);
    this.terrainMat.uniforms.uFogNear!.value = look.fogNear;
    this.terrainMat.uniforms.uFogFar!.value = look.fogFar;
    this.terrainMat.uniforms.uCameraPos!.value.copy(camera.position);

    this.waterMat.uniforms.uSunDir!.value.copy(sunDir);
    this.waterMat.uniforms.uSunColor!.value.copy(sunCol);
    this.waterMat.uniforms.uFogColor!.value.copy(fog);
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

    this.updateClouds(aircraftPos, time, look);
    this.updateBirds(aircraftPos, time);
    this.updateMotes(aircraftPos, time);
    this.placeTrees(aircraftPos);
  }

  surfaceY(x: number, z: number): number {
    return Math.max(this.field.heightAt(x, z), WATER_LEVEL);
  }

  private syncChunks(x: number, z: number): void {
    const { cx, cz } = worldToChunk(x, z);
    const r = this.quality.chunkRadius;
    const needed = new Set<string>();
    for (let dz = -r; dz <= r; dz += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        const key = chunkKey(cx + dx, cz + dz);
        needed.add(key);
        if (!this.chunks.has(key)) this.chunks.set(key, this.buildChunk(cx + dx, cz + dz));
      }
    }
    for (const [key, chunk] of this.chunks) {
      if (!needed.has(key)) {
        this.group.remove(chunk.mesh);
        chunk.mesh.geometry.dispose();
        this.chunks.delete(key);
      }
    }
  }

  private buildChunk(cx: number, cz: number): Chunk {
    const segs = this.quality.segments;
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
      const shade = 1 - sample.slopeHint * 0.18;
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
    return { mesh, cx, cz };
  }

  private rebuildDecor(): void {
    this.group.remove(this.clouds);
    this.group.remove(this.birds);
    if (this.trees) {
      this.group.remove(this.trees);
      this.trees.geometry.dispose();
    }
    if (this.motes) {
      this.group.remove(this.motes);
      this.motes.geometry.dispose();
    }

    this.clouds = new THREE.Group();
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xfff8ee,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    for (let i = 0; i < this.quality.cloudCount; i += 1) {
      const cluster = new THREE.Group();
      const puffs = 4 + (i % 4);
      for (let p = 0; p < puffs; p += 1) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(14 + (p % 3) * 6, 10, 8), cloudMat);
        puff.scale.set(1.7, 0.88, 1.3);
        puff.position.set((p - puffs / 2) * 16, (p % 2) * 4, ((p * 7) % 11) - 5);
        cluster.add(puff);
      }
      const altitude = 96 + (i % 5) * 42;
      cluster.userData = {
        ox: ((i * 97) % 900) - 450,
        oz: ((i * 53) % 900) - 450,
        alt: altitude,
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

    const treeGeo = makePineGeometry();
    const treeMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true });
    this.trees = new THREE.InstancedMesh(treeGeo, treeMat, this.quality.treeCount);
    this.trees.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.trees.castShadow = this.quality.shadows;
    this.group.add(this.trees);

    const moteGeo = new THREE.BufferGeometry();
    const motePos = new Float32Array(this.quality.moteCount * 3);
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
    this.motes = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({
        map: makeMoteTexture(),
        color: 0xffe6b8,
        size: 2.1,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    this.group.add(this.motes);
  }

  private placeTrees(aircraftPos: THREE.Vector3): void {
    if (!this.trees) return;
    let placed = 0;
    const span = this.quality.chunkRadius * CHUNK_SIZE * 0.85;
    for (let i = 0; i < this.quality.treeCount; i += 1) {
      const hx = hash2(this.treeSeed, i, 1);
      const hz = hash2(this.treeSeed, i, 2);
      const x = aircraftPos.x + (hx - 0.5) * span * 2;
      const z = aircraftPos.z + (hz - 0.5) * span * 2;
      const sample = this.field.sample(x, z);
      const ok =
        sample.height > WATER_LEVEL + 6 &&
        sample.height < 112 &&
        sample.slopeHint < 0.55 &&
        (sample.biome === "pine" || sample.biome === "meadow" || sample.biome === "highland");
      this.dummy.position.set(x, ok ? sample.height : -999, z);
      const s = ok ? 2.1 + hash2(this.treeSeed, i, 3) * 1.8 : 0.001;
      this.dummy.scale.setScalar(s);
      this.dummy.rotation.y = hash2(this.treeSeed, i, 4) * Math.PI * 2;
      this.dummy.updateMatrix();
      this.trees.setMatrixAt(placed, this.dummy.matrix);
      placed += 1;
    }
    this.trees.instanceMatrix.needsUpdate = true;
  }

  private updateClouds(pos: THREE.Vector3, time: number, look: TimeOfDayLook): void {
    const tint = new THREE.Color(1, 0.96, 0.9).lerp(new THREE.Color(look.horizon[0], look.horizon[1], look.horizon[2]), 0.25);
    this.clouds.children.forEach((cluster, i) => {
      const d = cluster.userData as { ox: number; oz: number; alt: number; speed: number };
      cluster.position.set(pos.x + d.ox + Math.sin(time * 0.02 + i) * 30, d.alt, pos.z + d.oz + time * d.speed * 0.15);
      cluster.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshBasicMaterial) {
          obj.material.color.copy(tint);
          obj.material.opacity = 0.62 + (1 - look.night) * 0.24;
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
      const a = hash2(this.treeSeed, i, 9);
      const b = hash2(this.treeSeed, i, 11);
      attr.setXYZ(
        i,
        pos.x + (a - 0.5) * 180 + Math.sin(time * 0.3 + i) * 4,
        pos.y + (b - 0.3) * 40,
        pos.z + (hash2(this.treeSeed, i, 13) - 0.5) * 180,
      );
    }
    attr.needsUpdate = true;
  }
}

function hash2(seed: number, i: number, salt: number): number {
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
  const trunk = new THREE.CylinderGeometry(0.18, 0.28, 1.6, 5);
  trunk.translate(0, 0.8, 0);
  const crown = new THREE.ConeGeometry(1.35, 3.4, 6);
  crown.translate(0, 3.1, 0);
  const merged = mergeGeometries([trunk, crown], [new THREE.Color(0.32, 0.22, 0.14), new THREE.Color(0.18, 0.42, 0.22)]);
  return merged;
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
