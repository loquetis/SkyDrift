import { describe, expect, it } from "vitest";
import {
  applyZenSafety,
  createFlightState,
  emptyInput,
  headingDegrees,
  noseVector,
  stepFlight,
  wingVectors,
  DEFAULT_PHYSICS,
} from "../src/core/physics";
import { cameraIsBehindAircraft, cameraLooksForward, chaseCameraPose, horizonCameraPose } from "../src/core/cameraMath";
import { applyDeadzoneCubic, isMouseIdle, mergeFlightControls, mouseYoke } from "../src/core/inputMath";
import { dot, length, normalize } from "../src/core/quat";

const noAssist = { ...DEFAULT_PHYSICS, autoLevel: false };

function fly(steps: number, input: ReturnType<typeof emptyInput>, start = createFlightState({ yaw: 0, pitch: 0, roll: 0 })) {
  let state = start;
  for (let i = 0; i < steps; i += 1) {
    state = stepFlight(state, input, 0.05, noAssist, 10);
  }
  return state;
}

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

  it("aligns forward velocity with the nose and moves along heading", () => {
    const start = createFlightState({
      position: { x: 0, y: 90, z: 0 },
      yaw: 0.4,
      pitch: 0,
      roll: 0,
    });
    const state = fly(24, emptyInput(), start);
    const nose = normalize(noseVector(state));
    const vel = normalize(state.velocity);
    expect(dot(nose, vel)).toBeGreaterThan(0.99);
    const moved = {
      x: state.position.x - start.position.x,
      y: state.position.y - start.position.y,
      z: state.position.z - start.position.z,
    };
    expect(dot(normalize(moved), nose)).toBeGreaterThan(0.99);
    expect(length(moved)).toBeGreaterThan(10);
  });

  it("places the chase camera behind the tail looking forward over the nose", () => {
    const state = fly(12, emptyInput(), createFlightState({ yaw: 0.55, pitch: 0.08 }));
    const pose = chaseCameraPose(state.position, state.orientation);
    expect(cameraIsBehindAircraft(pose.position, state.position, state.orientation)).toBe(true);
    expect(cameraLooksForward(pose, state.orientation)).toBe(true);
    const wings = wingVectors(state);
    const side = dot(
      {
        x: pose.position.x - state.position.x,
        y: pose.position.y - state.position.y,
        z: pose.position.z - state.position.z,
      },
      wings.right,
    );
    expect(Math.abs(side)).toBeGreaterThan(2.5);
    expect(pose.position.y).toBeGreaterThan(state.position.y + 1.2);
    expect(dot(normalize(state.velocity), normalize(noseVector(state)))).toBeGreaterThan(0.99);
    const toCamera = {
      x: pose.position.x - state.position.x,
      y: pose.position.y - state.position.y,
      z: pose.position.z - state.position.z,
    };
    expect(dot(toCamera, normalize(state.velocity))).toBeLessThan(0);
  });

  it("places the first-person horizon camera looking forward out of the nose", () => {
    const state = createFlightState({ yaw: -0.3, pitch: 0.05 });
    const pose = horizonCameraPose(state.position, state.orientation);
    expect(cameraLooksForward(pose, state.orientation)).toBe(true);
    const nose = noseVector(state);
    const fromNose = {
      x: pose.position.x - state.position.x,
      y: pose.position.y - state.position.y,
      z: pose.position.z - state.position.z,
    };
    expect(dot(fromNose, nose)).toBeGreaterThan(0);
  });

  it("rolls right, banks the right wing down, and turns heading right", () => {
    const start = createFlightState({ yaw: 0, roll: 0, pitch: 0 });
    const state = fly(28, { ...emptyInput(), roll: 1 }, start);
    const wings = wingVectors(state);
    expect(state.roll).toBeGreaterThan(0.18);
    expect(wings.right.y).toBeLessThan(wings.left.y);
    expect(state.yaw).toBeGreaterThan(0.04);
    expect(headingDegrees(state.yaw)).toBeGreaterThan(headingDegrees(start.yaw));
  });

  it("rolls left, banks the left wing down, and turns heading left", () => {
    const start = createFlightState({ yaw: 0, roll: 0, pitch: 0 });
    const state = fly(28, { ...emptyInput(), roll: -1 }, start);
    const wings = wingVectors(state);
    expect(state.roll).toBeLessThan(-0.18);
    expect(wings.left.y).toBeLessThan(wings.right.y);
    expect(state.yaw).toBeLessThan(-0.04);
  });

  it("pitches up to climb and pitches down to descend", () => {
    const climb = fly(30, { ...emptyInput(), pitch: 1 }, createFlightState({ pitch: 0, position: { x: 0, y: 90, z: 0 } }));
    const dive = fly(30, { ...emptyInput(), pitch: -1 }, createFlightState({ pitch: 0, position: { x: 0, y: 90, z: 0 } }));
    expect(climb.velocity.y).toBeGreaterThan(1);
    expect(climb.position.y).toBeGreaterThan(90);
    expect(dive.velocity.y).toBeLessThan(-1);
    expect(dive.position.y).toBeLessThan(90);
  });

  it("honors invert pitch so pulling back still climbs when inverted controls are requested", () => {
    let state = createFlightState({ pitch: 0, position: { x: 0, y: 90, z: 0 } });
    const input = { ...emptyInput(), pitch: -1 };
    for (let i = 0; i < 30; i += 1) {
      state = stepFlight(state, input, 0.05, { ...noAssist, invertPitch: true }, 10);
    }
    expect(state.velocity.y).toBeGreaterThan(1);
  });

  it("banks and induces a coordinated yaw change", () => {
    let state = createFlightState({ roll: 0, yaw: 0 });
    const input = { ...emptyInput(), roll: 1 };
    for (let i = 0; i < 20; i += 1) {
      state = stepFlight(state, input, 0.05, noAssist, 10);
    }
    expect(state.roll).toBeGreaterThan(0.18);
    expect(state.yaw).toBeGreaterThan(0.02);
  });

  it("auto-levels roll when controls are neutral", () => {
    let state = createFlightState({ roll: 0.7 });
    for (let i = 0; i < 50; i += 1) {
      state = stepFlight(state, emptyInput(), 0.05, { ...DEFAULT_PHYSICS, autoLevel: true }, 10);
    }
    expect(Math.abs(state.roll)).toBeLessThan(0.2);
  });

  it("does not auto-level against active roll input", () => {
    let state = createFlightState({ roll: 0 });
    const input = { ...emptyInput(), roll: 1 };
    for (let i = 0; i < 24; i += 1) {
      state = stepFlight(state, input, 0.05, { ...DEFAULT_PHYSICS, autoLevel: true }, 10);
    }
    expect(state.roll).toBeGreaterThan(0.2);
  });

  it("never lets the aircraft sink through the zen safety floor", () => {
    const state = createFlightState({ position: { x: 0, y: 12, z: 0 }, pitch: -0.4 });
    applyZenSafety(state, 10, 22, 0.05);
    expect(state.position.y).toBeGreaterThanOrEqual(18);
    expect(state.pitch).toBeGreaterThan(0);
  });

  it("reports compass heading from yaw", () => {
    expect(headingDegrees(0)).toBeCloseTo(0, 5);
    expect(headingDegrees(Math.PI / 2)).toBeCloseTo(90, 5);
  });
});

describe("mouse and merged controls", () => {
  it("keeps an idle mouse from overriding keyboard or gamepad input", () => {
    const idleMouse = mouseYoke({
      enabled: true,
      idle: true,
      nx: 0.92,
      ny: -0.88,
      deadzone: 0.18,
      sensitivity: 1,
    });
    expect(idleMouse).toEqual({ pitch: 0, roll: 0 });

    const keyboard = mergeFlightControls(
      { pitch: 0, roll: 1, yaw: 0 },
      { pitch: 0, roll: 0, yaw: 0 },
      idleMouse,
    );
    expect(keyboard.roll).toBe(1);
    expect(keyboard.pitch).toBe(0);

    const gamepad = mergeFlightControls(
      { pitch: 0, roll: 0, yaw: 0 },
      { pitch: 0.6, roll: -0.4, yaw: 0.2 },
      idleMouse,
    );
    expect(gamepad.pitch).toBeCloseTo(0.6);
    expect(gamepad.roll).toBeCloseTo(-0.4);
    expect(gamepad.yaw).toBeCloseTo(0.2);
  });

  it("treats mouse steering as opt-in and applies a cubic deadzone curve", () => {
    const disabled = mouseYoke({
      enabled: false,
      idle: false,
      nx: 0.9,
      ny: 0.9,
      deadzone: 0.18,
      sensitivity: 1,
    });
    expect(disabled).toEqual({ pitch: 0, roll: 0 });
    expect(applyDeadzoneCubic(0.1, 0.18, 1)).toBe(0);
    const mid = applyDeadzoneCubic(0.59, 0.18, 1);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(0.3);
    expect(isMouseIdle(1000, 900, true)).toBe(false);
    expect(isMouseIdle(1300, 900, true)).toBe(true);
    expect(isMouseIdle(1000, 0, false)).toBe(true);
  });
});
