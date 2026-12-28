import type { GraphicsQuality } from "../core/settings";

export interface QualityProfile {
  chunkRadius: number;
  segments: number;
  treesPerChunk: number;
  grassPerChunk: number;
  cloudCount: number;
  birdCount: number;
  moteCount: number;
  shadows: boolean;
  shadowMapSize: number;
  bloom: boolean;
  pixelRatio: number;
}

export function qualityProfile(quality: GraphicsQuality, width: number): QualityProfile {
  const pr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  switch (quality) {
    case "low":
      return {
        chunkRadius: 3,
        segments: 32,
        treesPerChunk: 10,
        grassPerChunk: 8,
        cloudCount: 10,
        birdCount: 6,
        moteCount: 60,
        shadows: false,
        shadowMapSize: 512,
        bloom: false,
        pixelRatio: Math.min(1, pr),
      };
    case "medium":
      return {
        chunkRadius: 4,
        segments: 48,
        treesPerChunk: 18,
        grassPerChunk: 16,
        cloudCount: 16,
        birdCount: 10,
        moteCount: 120,
        shadows: width >= 1100,
        shadowMapSize: 1024,
        bloom: false,
        pixelRatio: Math.min(1.25, pr),
      };
    case "high":
      return {
        chunkRadius: 5,
        segments: 64,
        treesPerChunk: 28,
        grassPerChunk: 28,
        cloudCount: 26,
        birdCount: 14,
        moteCount: 180,
        shadows: width >= 1280,
        shadowMapSize: 2048,
        bloom: true,
        pixelRatio: Math.min(1.75, pr),
      };
    case "ultra":
      return {
        chunkRadius: 6,
        segments: 80,
        treesPerChunk: 38,
        grassPerChunk: 40,
        cloudCount: 34,
        birdCount: 16,
        moteCount: 240,
        shadows: true,
        shadowMapSize: 2048,
        bloom: true,
        pixelRatio: Math.min(2, pr),
      };
  }
}
