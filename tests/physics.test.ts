import { describe, expect, it } from "vitest";
import { applyZenSafety, createFlightState, emptyInput, headingDegrees, stepFlight, DEFAULT_PHYSICS } from "../src/core/physics";

describe("flight physics", () => {
  it("increases airspeed when throttle is raised", () => {
    let state = createFlightState({ throttle: 0.2, airspeed: 30 });
    const input = { ...emptyInput(), throttleDelta: 1 };
    for (let i = 0; i < 40; i += 1) {
      state = stepFlight(state, input, 0.05, DEFAULT_PHYSICS, 10);
    }
    expect(state.throttle).toBeGreaterThan(0.5);
    expect(state.airspeed).toBeGreaterThan(34);
  });

  it("banks and induces a coordinated yaw change", () => {
    let state = createFlightState({ roll: 0, yaw: 0 });
    const input = { ...emptyInput(), roll: 1 };
    for (let i = 0; i < 20; i += 1) {
      state = stepFlight(state, input, 0.05, { ...DEFAULT_PHYSICS, autoLevel: false }, 10);
    }
    expect(state.roll).toBeGreaterThan(0.3);
    expect(Math.abs(state.yaw)).toBeGreaterThan(0.02);
  });

  it("auto-levels roll when controls are neutral", () => {
    let state = createFlightState({ roll: 0.7 });
    for (let i = 0; i < 40; i += 1) {
      state = stepFlight(state, emptyInput(), 0.05, { ...DEFAULT_PHYSICS, autoLevel: true }, 10);
    }
    expect(Math.abs(state.roll)).toBeLessThan(0.2);
  });

  it("never lets the aircraft sink through the zen safety floor", () => {
    const state = createFlightState({ position: { x: 0, y: 12, z: 0 }, pitch: -0.4 });
    applyZenSafety(state, 10, 22, 0.05);
    expect(state.position.y).toBeGreaterThanOrEqual(18);
    expect(state.pitch).toBeGreaterThan(0);
  });

  it("reports compass heading from yaw", () => {
    expect(headingDegrees(0)).toBeCloseTo(0, 5);
    expect(headingDegrees(-Math.PI / 2)).toBeCloseTo(90, 5);
  });
});
