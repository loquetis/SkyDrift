import type { GraphicsQuality } from "../core/settings";

export interface QualityProfile {
  chunkRadius: number;
  segments: number;
  treeCount: number;
  cloudCount: number;
  birdCount: number;
  moteCount: number;
  shadows: boolean;
  pixelRatio: number;
}

export function qualityProfile(quality: GraphicsQuality, width: number): QualityProfile {
  const pr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  switch (quality) {
    case "low":
      return {
        chunkRadius: 3,
        segments: 28,
        treeCount: 180,
        cloudCount: 10,
        birdCount: 6,
        moteCount: 80,
        shadows: false,
        pixelRatio: Math.min(1, pr),
      };
    case "medium":
      return {
        chunkRadius: 4,
        segments: 40,
        treeCount: 360,
        cloudCount: 16,
        birdCount: 10,
        moteCount: 140,
        shadows: false,
        pixelRatio: Math.min(1.25, pr),
      };
    case "high":
      return {
        chunkRadius: 5,
        segments: 52,
        treeCount: 620,
        cloudCount: 24,
        birdCount: 14,
        moteCount: 220,
        shadows: width >= 1280,
        pixelRatio: Math.min(1.75, pr),
      };
  }
}
