import { orientationFromEuler, type Quat } from "./quat";

export type TrickKind = "none" | "rollLeft" | "rollRight" | "flip";

export interface TrickState {
  trickKind: TrickKind;
  trickTime: number;
  trickHeading: number;
}

export const ROLL_TRICK_SECONDS = 0.9;
export const FLIP_TRICK_SECONDS = 1.0;

export function idleTrick(): TrickState {
  return { trickKind: "none", trickTime: 0, trickHeading: 0 };
}

export function trickDuration(kind: TrickKind): number {
  if (kind === "flip") return FLIP_TRICK_SECONDS;
  if (kind === "none") return 0;
  return ROLL_TRICK_SECONDS;
}

export function smoothTrick(u: number): number {
  const t = Math.min(1, Math.max(0, u));
  return t * t * (3 - 2 * t);
}

export function beginTrick(state: TrickState, kind: Exclude<TrickKind, "none">, heading: number): TrickState {
  if (state.trickKind !== "none") return state;
  return { trickKind: kind, trickTime: 0, trickHeading: heading };
}

export function trickOrientation(kind: TrickKind, heading: number, time: number): Quat {
  const duration = trickDuration(kind);
  const eased = smoothTrick(duration <= 0 ? 1 : time / duration);
  const turn = eased * Math.PI * 2;
  if (kind === "flip") return orientationFromEuler(turn, heading, 0);
  if (kind === "rollLeft") return orientationFromEuler(0.015, heading, -turn);
  if (kind === "rollRight") return orientationFromEuler(0.015, heading, turn);
  return orientationFromEuler(0.015, heading, 0);
}

export function advanceTrick(state: TrickState, dt: number): { state: TrickState; orientation: Quat | null; finished: boolean } {
  if (state.trickKind === "none") return { state, orientation: null, finished: false };
  const trickTime = state.trickTime + dt;
  const duration = trickDuration(state.trickKind);
  if (trickTime >= duration) {
    return {
      state: idleTrick(),
      orientation: orientationFromEuler(0.015, state.trickHeading, 0),
      finished: true,
    };
  }
  return {
    state: { ...state, trickTime },
    orientation: trickOrientation(state.trickKind, state.trickHeading, trickTime),
    finished: false,
  };
}
