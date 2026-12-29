import { hashSeed } from "./noise";
import { CHUNK_SIZE, chunkOrigin, TerrainField, WATER_LEVEL } from "./terrain";

export type PropKind = "pine" | "broadleaf" | "rock" | "grass";

export interface PropInstance {
  id: string;
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotationY: number;
  tiltX: number;
  tiltZ: number;
  hue: number;
}

export function sceneryHash(seed: number, a: number, b: number, salt: number): number {
  let h = Math.imul(seed ^ Math.imul(a + 1, 374761393) ^ Math.imul(b + 3, 668265263) ^ Math.imul(salt, 1274126177), 1597334677);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function terrainNormal(field: TerrainField, x: number, z: number): { x: number; y: number; z: number } {
  const e = 2.4;
  const hx = field.heightAt(x + e, z) - field.heightAt(x - e, z);
  const hz = field.heightAt(x, z + e) - field.heightAt(x, z - e);
  const nx = -hx;
  const ny = 2 * e;
  const nz = -hz;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

function slopeTilt(normal: { x: number; y: number; z: number }): { tiltX: number; tiltZ: number } {
  return {
    tiltX: Math.atan2(normal.z, normal.y),
    tiltZ: Math.atan2(-normal.x, normal.y),
  };
}

export function propsForChunk(
  field: TerrainField,
  seedHash: number,
  cx: number,
  cz: number,
  treeBudget: number,
  grassBudget: number,
): PropInstance[] {
  const origin = chunkOrigin(cx, cz);
  const props: PropInstance[] = [];
  const treeTries = Math.max(16, treeBudget * 3);
  for (let i = 0; i < treeTries && props.filter((p) => p.kind === "pine" || p.kind === "broadleaf").length < treeBudget; i += 1) {
    const x = origin.x + sceneryHash(seedHash, cx * 97 + i, cz * 53, 1) * CHUNK_SIZE;
    const z = origin.z + sceneryHash(seedHash, cx * 41 + i, cz * 89, 2) * CHUNK_SIZE;
    const sample = field.sample(x, z);
    const forest = sample.biome === "pine" || sample.biome === "meadow" || sample.biome === "highland";
    if (!forest || sample.height < WATER_LEVEL + 5.5 || sample.height > 118 || sample.slopeHint > 0.52) continue;
    const grove = sceneryHash(seedHash, Math.floor(x / 34), Math.floor(z / 34), 40);
    const dense = sample.biome === "pine" ? grove > 0.18 : grove > 0.46;
    if (!dense && sceneryHash(seedHash, i, cx, 41) > 0.22) continue;
    const kind: PropKind = sample.biome === "pine" || sceneryHash(seedHash, i, cx + cz, 3) > 0.38 ? "pine" : "broadleaf";
    const normal = terrainNormal(field, x, z);
    const tilt = slopeTilt(normal);
    props.push({
      id: `${cx},${cz}:t${i}`,
      kind,
      x,
      y: sample.height,
      z,
      scale: 1.7 + sceneryHash(seedHash, i, cz, 4) * 2.15,
      rotationY: sceneryHash(seedHash, i, cx, 5) * Math.PI * 2,
      tiltX: tilt.tiltX * 0.35,
      tiltZ: tilt.tiltZ * 0.35,
      hue: sceneryHash(seedHash, i, cx * cz, 6),
    });
  }

  const rockTries = Math.max(4, Math.round(treeBudget * 0.35));
  for (let i = 0; i < rockTries; i += 1) {
    const x = origin.x + sceneryHash(seedHash, cx * 13 + i, cz * 17, 11) * CHUNK_SIZE;
    const z = origin.z + sceneryHash(seedHash, cx * 19 + i, cz * 23, 12) * CHUNK_SIZE;
    const sample = field.sample(x, z);
    if (sample.height < WATER_LEVEL + 2 || sample.slopeHint < 0.22) continue;
    const normal = terrainNormal(field, x, z);
    const tilt = slopeTilt(normal);
    props.push({
      id: `${cx},${cz}:r${i}`,
      kind: "rock",
      x,
      y: sample.height,
      z,
      scale: 0.7 + sceneryHash(seedHash, i, cx, 13) * 1.6,
      rotationY: sceneryHash(seedHash, i, cz, 14) * Math.PI * 2,
      tiltX: tilt.tiltX,
      tiltZ: tilt.tiltZ,
      hue: sceneryHash(seedHash, i, 7, 15),
    });
  }

  for (let i = 0; i < grassBudget; i += 1) {
    const x = origin.x + sceneryHash(seedHash, cx * 29 + i, cz * 31, 21) * CHUNK_SIZE;
    const z = origin.z + sceneryHash(seedHash, cx * 37 + i, cz * 43, 22) * CHUNK_SIZE;
    const sample = field.sample(x, z);
    if (sample.biome !== "meadow" && sample.biome !== "pine" && sample.biome !== "highland") continue;
    if (sample.height < WATER_LEVEL + 4 || sample.slopeHint > 0.42) continue;
    props.push({
      id: `${cx},${cz}:g${i}`,
      kind: "grass",
      x,
      y: sample.height,
      z,
      scale: 2.1 + sceneryHash(seedHash, i, 3, 23) * 1.4,
      rotationY: sceneryHash(seedHash, i, 5, 24) * Math.PI * 2,
      tiltX: 0,
      tiltZ: 0,
      hue: sceneryHash(seedHash, i, 9, 25),
    });
  }
  return props;
}

export function findProp(props: PropInstance[], id: string): PropInstance | undefined {
  return props.find((p) => p.id === id);
}

export function worldSeedHash(seed: string): number {
  return hashSeed(seed);
}
