import { describe, expect, it } from "vitest";
import {
  applyMute,
  defaultAudioMix,
  musicGainForStyle,
  padCutoffHz,
  windIntensity,
} from "../src/core/audioState";
import {
  DEFAULT_SETTINGS,
  loadSettings,
  nextCamera,
  nextTimeOfDay,
  sanitizeSettings,
  saveSettings,
  SETTINGS_KEY,
} from "../src/core/settings";

class MemoryStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

describe("audio and settings state", () => {
  it("clamps and sanitizes persisted settings", () => {
    const clean = sanitizeSettings({
      musicVolume: 4,
      windVolume: -2,
      mouseSensitivity: 9,
      padDeadzone: 0.01,
      worldSeed: "  misty-vale  ",
      quality: "cinematic" as never,
    });
    expect(clean.musicVolume).toBe(1);
    expect(clean.windVolume).toBe(0);
    expect(clean.mouseSensitivity).toBe(2);
    expect(clean.padDeadzone).toBe(0.04);
    expect(clean.worldSeed).toBe("misty-vale");
    expect(clean.quality).toBe(DEFAULT_SETTINGS.quality);
  });

  it("round-trips settings through storage", () => {
    const storage = new MemoryStorage();
    saveSettings(storage, { ...DEFAULT_SETTINGS, muted: true, worldSeed: "canyon" });
    const loaded = loadSettings(storage);
    expect(loaded.muted).toBe(true);
    expect(loaded.worldSeed).toBe("canyon");
    expect(storage.getItem(SETTINGS_KEY)).toContain("canyon");
  });

  it("cycles cameras and times of day", () => {
    expect(nextCamera("chase")).toBe("horizon");
    expect(nextCamera("wing")).toBe("chase");
    expect(nextTimeOfDay("goldenHour")).toBe("morningMist");
    expect(nextTimeOfDay("starlitNight")).toBe("goldenHour");
  });

  it("mutes music and wind and adapts wind to speed", () => {
    const mix = { ...defaultAudioMix(), muted: true };
    expect(applyMute(mix)).toEqual({ music: 0, wind: 0 });
    expect(musicGainForStyle("pureWind", 0.8)).toBe(0);
    const slow = windIntensity({ altitude: 40, airspeed: 28, bank: 0, night: 0, paused: false });
    const fast = windIntensity({ altitude: 40, airspeed: 70, bank: 0.6, night: 0, paused: false });
    expect(fast).toBeGreaterThan(slow);
    const bright = padCutoffHz({ altitude: 180, airspeed: 60, bank: 0, night: 0, paused: false });
    const dark = padCutoffHz({ altitude: 30, airspeed: 30, bank: 0, night: 1, paused: false });
    expect(bright).toBeGreaterThan(dark);
  });
});
