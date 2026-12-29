import type { GameSettings } from "../core/settings";
import { clamp } from "../core/physics";
import { applyDeadzoneCubic, isMouseIdle, mergeFlightControls, mouseYoke } from "../core/inputMath";

export interface FrameInput {
  pitch: number;
  roll: number;
  yaw: number;
  throttleDelta: number;
  lookYaw: number;
  lookPitch: number;
  levelOut: boolean;
  trickRoll: number;
  trickFlip: boolean;
  camera: boolean;
  timeOfDay: boolean;
  hud: boolean;
  mute: boolean;
  pause: boolean;
  fullscreen: boolean;
  confirm: boolean;
  usingGamepad: boolean;
  gamepadName: string | null;
}

interface ButtonEdge {
  camera: boolean;
  timeOfDay: boolean;
  hud: boolean;
  pause: boolean;
  confirm: boolean;
  level: boolean;
  trickLeft: boolean;
  trickRight: boolean;
  trickFlip: boolean;
}

export class InputManager {
  private readonly keys = new Set<string>();
  private mouseX = 0;
  private mouseY = 0;
  private pointerLocked = false;
  private mouseHasMoved = false;
  private lastMouseMoveAt = 0;
  private throttleWheel = 0;
  private edges: ButtonEdge = {
    camera: false,
    timeOfDay: false,
    hud: false,
    pause: false,
    confirm: false,
    level: false,
    trickLeft: false,
    trickRight: false,
    trickFlip: false,
  };
  private prevPad: ButtonEdge = { ...this.edges };
  private gamepadName: string | null = null;
  private usingGamepad = false;
  private unlockAudio: (() => void) | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("mousemove", this.onMouseMove);
    window.addEventListener("wheel", this.onWheel, { passive: false });
    window.addEventListener("mousedown", this.onPointer);
    window.addEventListener("gamepadconnected", this.onPad);
    document.addEventListener("pointerlockchange", this.onLock);
    this.centerMouse();
  }

  setAudioUnlock(fn: () => void): void {
    this.unlockAudio = fn;
  }

  setPointerLock(enabled: boolean): void {
    if (enabled && document.pointerLockElement !== this.canvas) {
      void this.canvas.requestPointerLock();
    } else if (!enabled && document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
  }

  sample(settings: GameSettings, paused: boolean): FrameInput {
    const pad = this.readPad(settings);
    const kb = this.readKeyboard();
    const mouse = this.readMouse(settings);
    const merged = mergeFlightControls(
      { pitch: kb.pitch, roll: kb.roll, yaw: kb.yaw },
      { pitch: pad.pitch, roll: pad.roll, yaw: pad.yaw },
      mouse,
    );
    const throttleDelta = pad.throttleDelta + kb.throttleDelta + this.throttleWheel;
    this.throttleWheel = 0;

    const lookYaw = pad.lookYaw;
    const lookPitch = pad.lookPitch;

    const frame: FrameInput = {
      pitch: paused ? 0 : merged.pitch,
      roll: paused ? 0 : merged.roll,
      yaw: paused ? 0 : merged.yaw,
      throttleDelta: paused ? 0 : throttleDelta,
      lookYaw: paused ? 0 : lookYaw,
      lookPitch: paused ? 0 : lookPitch,
      levelOut: !paused && (kb.levelOut || pad.levelOut),
      trickRoll: paused ? 0 : (this.consume("trickLeft") || pad.trickLeft ? -1 : 0) + (this.consume("trickRight") || pad.trickRight ? 1 : 0),
      trickFlip: !paused && (this.consume("trickFlip") || pad.trickFlip),
      camera: this.consume("camera") || pad.cameraPressed,
      timeOfDay: this.consume("timeOfDay") || pad.timePressed,
      hud: this.consume("hud") || pad.hudPressed,
      mute: this.consumeMute(),
      pause: this.consume("pause") || pad.pausePressed,
      fullscreen: this.consumeFullscreen(),
      confirm: this.consume("confirm") || pad.confirmPressed,
      usingGamepad: this.usingGamepad,
      gamepadName: this.gamepadName,
    };
    return frame;
  }

  private consume(kind: keyof ButtonEdge): boolean {
    const v = this.edges[kind];
    this.edges[kind] = false;
    return v;
  }

  private muteEdge = false;
  private fullscreenEdge = false;

  private consumeMute(): boolean {
    const v = this.muteEdge;
    this.muteEdge = false;
    return v;
  }

  private consumeFullscreen(): boolean {
    const v = this.fullscreenEdge;
    this.fullscreenEdge = false;
    return v;
  }

  private centerMouse(): void {
    this.mouseX = (typeof window !== "undefined" ? window.innerWidth : 1920) / 2;
    this.mouseY = (typeof window !== "undefined" ? window.innerHeight : 1080) / 2;
  }

  private readKeyboard(): { pitch: number; roll: number; yaw: number; throttleDelta: number; levelOut: boolean } {
    const pitch =
      (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0) -
      (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0);
    const roll =
      (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) -
      (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
    const yaw = (this.keys.has("KeyX") ? 1 : 0) - (this.keys.has("KeyZ") ? 1 : 0);
    const throttleDelta =
      (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") ? 0.55 : 0) -
      (this.keys.has("ControlLeft") || this.keys.has("ControlRight") || this.keys.has("KeyF") ? 0.55 : 0);
    return {
      pitch,
      roll,
      yaw,
      throttleDelta,
      levelOut: this.keys.has("Space"),
    };
  }

  private readMouse(settings: GameSettings): { pitch: number; roll: number } {
    const enabled = settings.mouseSteer || settings.pointerLock || this.pointerLocked;
    const idle = isMouseIdle(performance.now(), this.lastMouseMoveAt, this.mouseHasMoved);
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    let nx = this.pointerLocked ? this.mouseX : (this.mouseX / w) * 2 - 1;
    let ny = this.pointerLocked ? this.mouseY : (this.mouseY / h) * 2 - 1;
    if (this.pointerLocked) {
      nx = clamp(this.mouseX * 0.012, -1, 1);
      ny = clamp(this.mouseY * 0.012, -1, 1);
    }
    return mouseYoke({
      enabled,
      idle,
      nx,
      ny,
      deadzone: settings.mouseDeadzone,
      sensitivity: settings.mouseSensitivity,
    });
  }

  private readPad(settings: GameSettings): {
    pitch: number;
    roll: number;
    yaw: number;
    throttleDelta: number;
    lookYaw: number;
    lookPitch: number;
    levelOut: boolean;
    cameraPressed: boolean;
    trickLeft: boolean;
    trickRight: boolean;
    trickFlip: boolean;
    timePressed: boolean;
    hudPressed: boolean;
    pausePressed: boolean;
    confirmPressed: boolean;
  } {
    const pads = navigator.getGamepads?.() ?? [];
    let pad: Gamepad | null = null;
    for (const p of pads) {
      if (p) {
        pad = p;
        break;
      }
    }
    if (!pad) {
      this.gamepadName = null;
      return {
        pitch: 0,
        roll: 0,
        yaw: 0,
        throttleDelta: 0,
        lookYaw: 0,
        lookPitch: 0,
        levelOut: false,
        cameraPressed: false,
        trickLeft: false,
        trickRight: false,
        trickFlip: false,
        timePressed: false,
        hudPressed: false,
        pausePressed: false,
        confirmPressed: false,
      };
    }

    this.gamepadName = pad.id;
    const dz = settings.padDeadzone;
    const axis = (i: number): number => applyDeadzoneCubic(pad!.axes[i] ?? 0, dz, settings.padSensitivity);
    const lx = clamp(axis(0), -1, 1);
    const ly = clamp(axis(1), -1, 1);
    const rx = clamp(axis(2), -1, 1);
    const ry = clamp(axis(3), -1, 1);
    const lt = pad.buttons[6]?.value ?? 0;
    const rt = pad.buttons[7]?.value ?? 0;
    const lb = pad.buttons[4]?.pressed ?? false;
    const rb = pad.buttons[5]?.pressed ?? false;
    const a = pad.buttons[0]?.pressed ?? false;
    const b = pad.buttons[1]?.pressed ?? false;
    const x = pad.buttons[2]?.pressed ?? false;
    const y = pad.buttons[3]?.pressed ?? false;
    const start = pad.buttons[9]?.pressed ?? false;
    const back = pad.buttons[8]?.pressed ?? false;
    const dpadLeft = pad.buttons[14]?.pressed ?? false;
    const dpadRight = pad.buttons[15]?.pressed ?? false;

    const moved = Math.abs(lx) + Math.abs(ly) + Math.abs(rx) + Math.abs(ry) + lt + rt > 0.05 || a || b || x || y || start;
    if (moved) this.usingGamepad = true;

    const pressed: ButtonEdge = {
      camera: back,
      timeOfDay: b,
      hud: x,
      pause: start,
      confirm: a,
      level: a,
      trickLeft: lb,
      trickRight: rb,
      trickFlip: y,
    };
    const edge = (k: keyof ButtonEdge): boolean => pressed[k] && !this.prevPad[k];
    this.prevPad = pressed;

    return {
      pitch: ly,
      roll: lx,
      yaw: (dpadRight ? 1 : 0) - (dpadLeft ? 1 : 0),
      throttleDelta: (rt - lt) * 0.7,
      trickLeft: edge("trickLeft"),
      trickRight: edge("trickRight"),
      trickFlip: edge("trickFlip"),
      lookYaw: rx * 0.9,
      lookPitch: -ry * 0.6,
      levelOut: a,
      cameraPressed: edge("camera"),
      timePressed: edge("timeOfDay"),
      hudPressed: edge("hud"),
      pausePressed: edge("pause"),
      confirmPressed: edge("confirm"),
    };
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.unlockAudio?.();
    this.usingGamepad = false;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    if (!this.keys.has(e.code)) {
      if (e.code === "KeyC") this.edges.camera = true;
      if (e.code === "KeyQ") this.edges.trickLeft = true;
      if (e.code === "KeyE") this.edges.trickRight = true;
      if (e.code === "KeyR" || ((e.code === "KeyW" || e.code === "ArrowUp") && (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight")))) {
        this.edges.trickFlip = true;
      }
      if ((e.code === "ShiftLeft" || e.code === "ShiftRight") && (this.keys.has("KeyW") || this.keys.has("ArrowUp"))) {
        this.edges.trickFlip = true;
      }
      if (e.code === "KeyT") this.edges.timeOfDay = true;
      if (e.code === "KeyH") this.edges.hud = true;
      if (e.code === "KeyM") this.muteEdge = true;
      if (e.code === "Escape" || e.code === "KeyP") this.edges.pause = true;
      if (e.code === "F11") {
        e.preventDefault();
        this.fullscreenEdge = true;
      }
      if (e.code === "Enter") this.edges.confirm = true;
    }
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent): void => {
    this.unlockAudio?.();
    this.mouseHasMoved = true;
    this.lastMouseMoveAt = performance.now();
    if (this.pointerLocked) {
      this.mouseX += e.movementX;
      this.mouseY += e.movementY;
      this.mouseX *= 0.92;
      this.mouseY *= 0.92;
    } else {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.throttleWheel += e.deltaY > 0 ? -0.08 : 0.08;
  };

  private onPointer = (): void => {
    this.unlockAudio?.();
  };

  private onPad = (): void => {
    this.usingGamepad = true;
    this.unlockAudio?.();
  };

  private onLock = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseHasMoved = false;
    if (!this.pointerLocked) this.centerMouse();
  };
}
