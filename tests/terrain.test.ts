import { describe, expect, it } from "vitest";
import { hashSeed, SimplexNoise, fbm2D } from "../src/core/noise";
import { CHUNK_SIZE, chunkKey, chunkOrigin, classifyBiome, findScenicSpawn, TerrainField, WATER_LEVEL, worldToChunk } from "../src/core/terrain";

describe("terrain noise and chunks", () => {
  it("hashes seeds deterministically", () => {
    expect(hashSeed("skydrift")).toBe(hashSeed("skydrift"));
    expect(hashSeed("skydrift")).not.toBe(hashSeed("other"));
  });

  it("returns repeatable simplex and fBM samples", () => {
    const a = new SimplexNoise(12345);
    const b = new SimplexNoise(12345);
    expect(a.noise2D(0.3, -1.2)).toBeCloseTo(b.noise2D(0.3, -1.2), 10);
    expect(fbm2D(a, 1.5, 2.5, 4)).toBeCloseTo(fbm2D(b, 1.5, 2.5, 4), 10);
  });

  it("maps world positions onto stable chunk coordinates", () => {
    expect(worldToChunk(0, 0)).toEqual({ cx: 0, cz: 0 });
    expect(worldToChunk(CHUNK_SIZE - 0.01, -0.01)).toEqual({ cx: 0, cz: -1 });
    expect(worldToChunk(-CHUNK_SIZE, CHUNK_SIZE * 2)).toEqual({ cx: -1, cz: 2 });
    expect(chunkOrigin(-2, 3)).toEqual({ x: -2 * CHUNK_SIZE, z: 3 * CHUNK_SIZE });
    expect(chunkKey(-2, 3)).toBe("-2,3");
  });

  it("samples the same height for the same seed and position", () => {
    const fieldA = new TerrainField("alpine-wind");
    const fieldB = new TerrainField("alpine-wind");
    const fieldC = new TerrainField("other-world");
    const h1 = fieldA.heightAt(120.5, -88.25);
    const h2 = fieldB.heightAt(120.5, -88.25);
    const h3 = fieldC.heightAt(120.5, -88.25);
    expect(h1).toBeCloseTo(h2, 10);
    expect(h1).not.toBeCloseTo(h3, 3);
  });

  it("classifies water, coast, and snow by elevation", () => {
    expect(classifyBiome(WATER_LEVEL - 1, 0, 0)).toBe("water");
    expect(classifyBiome(WATER_LEVEL + 2, 0, 0)).toBe("coast");
    expect(classifyBiome(160, 0.2, 0.1)).toBe("snow");
  });

  it("finds a scenic spawn above water with flyable clearance", () => {
    const field = new TerrainField("skydrift");
    const spawn = findScenicSpawn(field);
    expect(spawn.y).toBeGreaterThan(WATER_LEVEL + 20);
    expect(field.heightAt(spawn.x, spawn.z)).toBeGreaterThan(WATER_LEVEL);
  });
});
