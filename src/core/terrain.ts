import { SimplexNoise, fbm2D, hashSeed, ridged2D } from "./noise";

export const CHUNK_SIZE = 280;
export const WATER_LEVEL = 14;

export type BiomeId = "water" | "coast" | "meadow" | "pine" | "canyon" | "highland" | "alpine" | "snow";

export interface ChunkCoord {
  cx: number;
  cz: number;
}

export interface TerrainSample {
  height: number;
  moisture: number;
  biome: BiomeId;
  slopeHint: number;
}

export function worldToChunk(x: number, z: number, chunkSize = CHUNK_SIZE): ChunkCoord {
  return {
    cx: Math.floor(x / chunkSize),
    cz: Math.floor(z / chunkSize),
  };
}

export function chunkOrigin(cx: number, cz: number, chunkSize = CHUNK_SIZE): { x: number; z: number } {
  return { x: cx * chunkSize, z: cz * chunkSize };
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export class TerrainField {
  readonly seed: string;
  readonly seedHash: number;
  private readonly elevation: SimplexNoise;
  private readonly detail: SimplexNoise;
  private readonly moisture: SimplexNoise;
  private readonly warp: SimplexNoise;

  constructor(seed: string) {
    this.seed = seed;
    this.seedHash = hashSeed(seed);
    this.elevation = new SimplexNoise(this.seedHash);
    this.detail = new SimplexNoise(this.seedHash ^ 0x9e3779b9);
    this.moisture = new SimplexNoise(this.seedHash ^ 0x85ebca6b);
    this.warp = new SimplexNoise(this.seedHash ^ 0xc2b2ae35);
  }

  sample(x: number, z: number): TerrainSample {
    const wx = x + fbm2D(this.warp, x * 0.00055, z * 0.00055, 3) * 48;
    const wz = z + fbm2D(this.warp, x * 0.00055 + 19.2, z * 0.00055 - 7.4, 3) * 48;

    const continents = fbm2D(this.elevation, wx * 0.00038, wz * 0.00038, 5);
    const hills = fbm2D(this.detail, wx * 0.0018, wz * 0.0018, 4);
    const ridges = ridged2D(this.detail, wx * 0.00095, wz * 0.00095, 4);
    const alpine = Math.max(0, continents + 0.02);
    const height =
      WATER_LEVEL +
      8 +
      continents * 34 +
      hills * 26 +
      alpine * ridges * 340 +
      Math.max(0, hills) * alpine * 48;

    const moisture = fbm2D(this.moisture, wx * 0.00072, wz * 0.00072, 4);
    const hx = this.heightOnly(x + 6, z) - this.heightOnly(x - 6, z);
    const hz = this.heightOnly(x, z + 6) - this.heightOnly(x, z - 6);
    const slopeHint = Math.min(1, Math.hypot(hx, hz) / 28);
    const biome = classifyBiome(height, moisture, slopeHint);
    return { height, moisture, biome, slopeHint };
  }

  heightAt(x: number, z: number): number {
    return this.sample(x, z).height;
  }

  private heightOnly(x: number, z: number): number {
    const wx = x + fbm2D(this.warp, x * 0.00055, z * 0.00055, 3) * 48;
    const wz = z + fbm2D(this.warp, x * 0.00055 + 19.2, z * 0.00055 - 7.4, 3) * 48;
    const continents = fbm2D(this.elevation, wx * 0.00038, wz * 0.00038, 5);
    const hills = fbm2D(this.detail, wx * 0.0018, wz * 0.0018, 4);
    const ridges = ridged2D(this.detail, wx * 0.00095, wz * 0.00095, 4);
    const alpine = Math.max(0, continents + 0.02);
    return (
      WATER_LEVEL +
      8 +
      continents * 34 +
      hills * 26 +
      alpine * ridges * 340 +
      Math.max(0, hills) * alpine * 48
    );
  }
}

export function classifyBiome(height: number, moisture: number, slope: number): BiomeId {
  if (height < WATER_LEVEL + 0.6) return "water";
  if (height < WATER_LEVEL + 4.2) return "coast";
  if (height > 132) return "snow";
  if (height > 104) return "alpine";
  if (height > 78) return moisture > -0.05 ? "highland" : "canyon";
  if (moisture < -0.18 && slope > 0.28) return "canyon";
  if (moisture > 0.12) return "pine";
  return "meadow";
}

export function biomeColor(biome: BiomeId, moisture: number, height: number): [number, number, number] {
  const wet = Math.max(0, Math.min(1, moisture * 0.5 + 0.5));
  switch (biome) {
    case "water":
      return [0.12, 0.38, 0.48];
    case "coast":
      return [0.78, 0.7, 0.48];
    case "meadow":
      return [0.28 + wet * 0.1, 0.56 + wet * 0.14, 0.16];
    case "pine":
      return [0.12, 0.38 + wet * 0.1, 0.14];
    case "canyon":
      return [0.62, 0.36, 0.2];
    case "highland":
      return [0.34, 0.46, 0.2];
    case "alpine":
      return [0.5, 0.44, 0.38];
    case "snow": {
      const t = Math.min(1, (height - 132) / 40);
      return [0.78 + t * 0.16, 0.82 + t * 0.12, 0.86 + t * 0.1];
    }
  }
}

export function surfaceHeight(field: TerrainField, x: number, z: number): number {
  return Math.max(field.heightAt(x, z), WATER_LEVEL);
}

function viewScore(field: TerrainField, x: number, z: number, yaw: number, sunAzimuth: number): number {
  let water = 0;
  let peak = 0;
  let shore = 0;
  for (let dist = 90; dist <= 900; dist += 70) {
    for (const side of [-0.32, 0, 0.32]) {
      const ang = yaw + side;
      const h = field.heightAt(x + Math.sin(ang) * dist, z - Math.cos(ang) * dist);
      if (side === 0 && h < WATER_LEVEL + 2 && dist < 520) water += 1;
      if (h > WATER_LEVEL + 3 && h < WATER_LEVEL + 12 && dist < 360) shore += 1;
      peak = Math.max(peak, h);
    }
  }
  const sunAlign = Math.sin(yaw) * Math.cos(sunAzimuth) + -Math.cos(yaw) * Math.sin(sunAzimuth);
  const peakScore = Math.max(0, peak - 118) * 0.55;
  const both = water >= 3 && peak > 145 ? 36 : 0;
  return water * 2.4 + shore * 1.1 + peakScore + both + sunAlign * 14;
}

export function findScenicSpawn(field: TerrainField): { x: number; z: number; y: number } {
  let best = { x: 40, z: 40, y: surfaceHeight(field, 40, 40) + 52, score: -1 };
  for (let z = -1600; z <= 1600; z += 120) {
    for (let x = -1600; x <= 1600; x += 120) {
      const h = field.heightAt(x, z);
      if (h < WATER_LEVEL + 10 || h > 78) continue;
      let local = -1;
      for (let k = 0; k < 8; k += 1) {
        local = Math.max(local, viewScore(field, x, z, (k / 8) * Math.PI * 2, 0.72));
      }
      const score = local + (h > WATER_LEVEL + 16 ? 4 : 0);
      if (score > best.score) {
        best = { x, z, y: Math.max(h, WATER_LEVEL) + 78, score };
      }
    }
  }
  return { x: best.x, z: best.z, y: best.y };
}

export function headingTowardWater(field: TerrainField, x: number, z: number, sunAzimuth = 0.72): number {
  let bestYaw = 0.35;
  let bestScore = -Infinity;
  for (let k = 0; k < 24; k += 1) {
    const yaw = (k / 24) * Math.PI * 2;
    const score = viewScore(field, x, z, yaw, sunAzimuth);
    if (score > bestScore) {
      bestScore = score;
      bestYaw = yaw;
    }
  }
  return bestYaw;
}
