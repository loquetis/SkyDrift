// @ts-expect-error Node test helper, outside the browser tsconfig.
import { readdirSync, readFileSync, statSync } from "node:fs";
// @ts-expect-error Node test helper, outside the browser tsconfig.
import path from "node:path";
import { describe, expect, it } from "vitest";

// @ts-expect-error Node test helper, outside the browser tsconfig.
const root = path.resolve(import.meta.dirname, "..");
const audioExt = new Set([".ogg", ".mp3", ".wav", ".webm", ".m4a", ".aac", ".flac"]);

function walk(dir: string, found: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === "release" || name === "dist" || name === "dist-electron") continue;
    const full = path.join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) walk(full, found);
    else found.push(full);
  }
  return found;
}

describe("flight audio bundle", () => {
  it("ships no engine, propeller, or recorded audio assets", () => {
    const files = walk(root);
    const assets = files.filter((file) => audioExt.has(path.extname(file).toLowerCase()));
    expect(assets).toEqual([]);
    const named = files.filter((file) => audioExt.has(path.extname(file).toLowerCase()) && /(engine|propeller|motor|airplane|drone|hum)/i.test(path.basename(file)));
    expect(named).toEqual([]);
  });

  it("creates only the calm music and wind graph", () => {
    const source = readFileSync(path.join(root, "src/audio/AudioEngine.ts"), "utf8");
    expect(source).not.toMatch(/startBass|HTMLAudio|Howler|PositionalAudio|AudioLoader/);
    expect(source).not.toMatch(/triangle|sawtooth|square/);
    expect(source).not.toMatch(/\b98\b|\b196\b/);
    expect(source).toContain("createOscillator");
    expect(source).toContain("createBufferSource");
    expect(source).toContain('osc.type = "sine"');
    const main = readFileSync(path.join(root, "src/main.ts"), "utf8");
    expect(main.match(/new AudioEngine/g)?.length).toBe(1);
  });
});
