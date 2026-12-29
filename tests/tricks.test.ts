import { describe, expect, it } from "vitest";
import { createFlightState, DEFAULT_PHYSICS, emptyInput, speedForThrottle, stepFlight } from "../src/core/physics";
import { advanceTrick, beginTrick, idleTrick, trickOrientation } from "../src/core/tricks";
import { extractEuler, forwardFromQuat } from "../src/core/quat";

describe("speed ceiling", () => {
  it("keeps the default cruise speed and reaches 10x only at full throttle", () => {
    const cruise = speedForThrottle(0.52);
    expect(cruise).toBeGreaterThan(48);
    expect(cruise).toBeLessThan(54);
    expect(speedForThrottle(0.78)).toBeLessThanOrEqual(DEFAULT_PHYSICS.cruiseMaxSpeed);
    expect(speedForThrottle(1)).toBeCloseTo(DEFAULT_PHYSICS.maxSpeed, 5);
    expect(DEFAULT_PHYSICS.maxSpeed).toBe(DEFAULT_PHYSICS.cruiseMaxSpeed * 10);
  });

  it("ramps airspeed upward across the throttle range", () => {
    let state = createFlightState({ throttle: 0.2, airspeed: 30 });
    const input = { ...emptyInput(), throttleDelta: 1 };
    for (let i = 0; i < 80; i += 1) {
      state = stepFlight(state, input, 0.05, DEFAULT_PHYSICS, 10);
    }
    expect(state.throttle).toBeGreaterThan(0.9);
    expect(state.airspeed).toBeGreaterThan(DEFAULT_PHYSICS.cruiseMaxSpeed);
  });
});

describe("trick state machine", () => {
  it("starts a roll only when idle and finishes level on the same heading", () => {
    const started = beginTrick(idleTrick(), "rollRight", 0.4);
    expect(started.trickKind).toBe("rollRight");
    const ignored = beginTrick(started, "flip", 1.2);
    expect(ignored.trickKind).toBe("rollRight");

    let state = started;
    let orientation = trickOrientation("rollRight", 0.4, 0);
    for (let i = 0; i < 30; i += 1) {
      const advanced = advanceTrick(state, 0.05);
      state = advanced.state;
      if (advanced.orientation) orientation = advanced.orientation;
    }
    expect(state.trickKind).toBe("none");
    const euler = extractEuler(orientation);
    expect(Math.abs(euler.roll)).toBeLessThan(0.05);
    expect(euler.yaw).toBeCloseTo(0.4, 2);
  });

  it("completes a forward flip and returns to level flight", () => {
    let flight = createFlightState({ yaw: -0.3, pitch: 0, roll: 0 });
    flight = stepFlight(flight, { ...emptyInput(), trickFlip: true }, 0.05, { ...DEFAULT_PHYSICS, autoLevel: false }, 10);
    expect(flight.trickKind).toBe("flip");
    for (let i = 0; i < 30; i += 1) {
      flight = stepFlight(flight, emptyInput(), 0.05, { ...DEFAULT_PHYSICS, autoLevel: false }, 10);
    }
    expect(flight.trickKind).toBe("none");
    expect(Math.abs(flight.roll)).toBeLessThan(0.08);
    expect(Math.abs(flight.pitch)).toBeLessThan(0.08);
    expect(flight.yaw).toBeCloseTo(-0.3, 1);
    expect(forwardFromQuat(flight.orientation).y).toBeLessThan(0.2);
  });

  it("lets a held roll continue past 90 degrees", () => {
    let flight = createFlightState({ roll: 0, pitch: 0, yaw: 0 });
    const input = { ...emptyInput(), roll: 1 };
    for (let i = 0; i < 56; i += 1) {
      flight = stepFlight(flight, input, 0.05, { ...DEFAULT_PHYSICS, autoLevel: true }, 10);
    }
    expect(Math.abs(flight.roll)).toBeGreaterThan(Math.PI / 2);
  });
});
