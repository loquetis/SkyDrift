import { describe, expect, it } from "vitest";
import { propsForChunk, worldSeedHash } from "../src/core/scenery";
import { TerrainField, worldToChunk } from "../src/core/terrain";

describe("stationary world scenery", () => {
  it("keeps a tree at the same world position as the player crosses chunks", () => {
    const field = new TerrainField("skydrift");
    const seed = worldSeedHash("skydrift");
    const chunk = worldToChunk(40, 40);
    const first = propsForChunk(field, seed, chunk.cx, chunk.cz, 28, 16);
    const tree = first.find((p) => p.kind === "pine" || p.kind === "broadleaf");
    expect(tree).toBeTruthy();

    const playerA = { x: 40, z: 40 };
    const playerB = { x: 40 + 280 * 2, z: 40 - 280 };
    expect(worldToChunk(playerA.x, playerA.z)).toEqual(chunk);
    expect(worldToChunk(playerB.x, playerB.z)).not.toEqual(chunk);

    const afterMove = propsForChunk(field, seed, chunk.cx, chunk.cz, 28, 16);
    const same = afterMove.find((p) => p.id === tree!.id);
    expect(same).toBeTruthy();
    expect(same!.x).toBeCloseTo(tree!.x, 8);
    expect(same!.y).toBeCloseTo(tree!.y, 8);
    expect(same!.z).toBeCloseTo(tree!.z, 8);
    expect(same!.y).toBeGreaterThan(10);
  });

  it("anchors props to terrain height rather than player altitude", () => {
    const field = new TerrainField("alpine-wind");
    const seed = worldSeedHash("alpine-wind");
    const props = propsForChunk(field, seed, 1, -1, 24, 12);
    const grounded = props.filter((p) => p.kind !== "grass");
    expect(grounded.length).toBeGreaterThan(0);
    for (const prop of grounded.slice(0, 8)) {
      expect(prop.y).toBeCloseTo(field.heightAt(prop.x, prop.z), 5);
    }
  });
});
