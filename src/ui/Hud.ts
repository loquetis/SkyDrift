import { cameraLabel, timeOfDayLabel, type CameraMode, type GameSettings, type TimeOfDayId } from "../core/settings";
import { headingDegrees } from "../core/physics";

export class Hud {
  private readonly hud = el("hud");
  private readonly title = el("title-overlay");
  private readonly pause = el("pause-overlay");
  private readonly reticle = el("reticle");
  private readonly alt = el("hud-alt");
  private readonly spd = el("hud-spd");
  private readonly thr = el("hud-thr");
  private readonly tod = el("hud-tod");
  private readonly badge = el("input-badge");
  private readonly ribbon = el("compass-ribbon");
  private readonly hints = el("control-hints");
  private hintsUntil = 0;

  constructor() {
    this.ribbon.textContent = "  N        NE        E        SE        S        SW        W        NW        N        NE        E  ";
  }

  setTitleVisible(visible: boolean): void {
    this.title.classList.toggle("hidden", !visible);
  }

  setPaused(paused: boolean): void {
    this.pause.classList.toggle("hidden", !paused);
  }

  setHudVisible(visible: boolean, flying: boolean): void {
    this.hud.classList.toggle("hidden", !visible || !flying);
    this.reticle.classList.toggle("hidden", !flying);
  }

  bumpHints(): void {
    this.hintsUntil = performance.now() + 7000;
    this.hints.style.opacity = "1";
  }

  update(opts: {
    altitude: number;
    airspeed: number;
    throttle: number;
    yaw: number;
    timeOfDay: TimeOfDayId;
    camera: CameraMode;
    usingGamepad: boolean;
    gamepadName: string | null;
    hudVisible: boolean;
    flying: boolean;
  }): void {
    this.alt.textContent = `${Math.round(opts.altitude)} m`;
    this.spd.textContent = `${Math.round(opts.airspeed * 1.94)} kt`;
    this.thr.textContent = `${Math.round(opts.throttle * 100)}%`;
    this.tod.textContent = `${timeOfDayLabel(opts.timeOfDay)} · ${cameraLabel(opts.camera)}`;
    this.badge.textContent = opts.usingGamepad
      ? `Controller · ${shortPad(opts.gamepadName)}`
      : "Keyboard + Mouse";
    const heading = headingDegrees(opts.yaw);
    this.ribbon.style.transform = `translateX(${-heading * 2.4}px)`;
    this.setHudVisible(opts.hudVisible, opts.flying);
    if (performance.now() > this.hintsUntil) this.hints.style.opacity = "0";
  }

  bindSettings(settings: GameSettings, onChange: (next: GameSettings) => void, onNewWorld: () => void, onResume: () => void, onQuit: () => void): void {
    const invert = input("set-invert");
    const autolevel = input("set-autolevel");
    const pointer = input("set-pointerlock");
    const mouseSteer = input("set-mousesteer");
    const mouseSens = input("set-mouse-sens");
    const mouseDead = input("set-mouse-dead");
    const padSens = input("set-pad-sens");
    const padDead = input("set-pad-dead");
    const quality = select("set-quality");
    const tod = select("set-tod");
    const cycle = input("set-cycle");
    const seed = input("set-seed");
    const music = input("set-music");
    const wind = input("set-wind");
    const style = select("set-style");
    const mute = input("set-mute");
    const fullscreen = input("set-fullscreen");

    const write = (): void => {
      invert.checked = settings.invertPitch;
      autolevel.checked = settings.autoLevel;
      pointer.checked = settings.pointerLock;
      mouseSteer.checked = settings.mouseSteer;
      mouseSens.value = String(settings.mouseSensitivity);
      mouseDead.value = String(settings.mouseDeadzone);
      padSens.value = String(settings.padSensitivity);
      padDead.value = String(settings.padDeadzone);
      quality.value = settings.quality;
      tod.value = settings.timeOfDay;
      cycle.checked = settings.autoCycle;
      seed.value = settings.worldSeed;
      music.value = String(settings.musicVolume);
      wind.value = String(settings.windVolume);
      style.value = settings.soundscape;
      mute.checked = settings.muted;
    };
    write();

    const emit = (): void => {
      settings.invertPitch = invert.checked;
      settings.autoLevel = autolevel.checked;
      settings.pointerLock = pointer.checked;
      settings.mouseSteer = mouseSteer.checked;
      settings.mouseSensitivity = Number(mouseSens.value);
      settings.mouseDeadzone = Number(mouseDead.value);
      settings.padSensitivity = Number(padSens.value);
      settings.padDeadzone = Number(padDead.value);
      settings.quality = quality.value as GameSettings["quality"];
      settings.timeOfDay = tod.value as GameSettings["timeOfDay"];
      settings.autoCycle = cycle.checked;
      settings.worldSeed = seed.value;
      settings.musicVolume = Number(music.value);
      settings.windVolume = Number(wind.value);
      settings.soundscape = style.value as GameSettings["soundscape"];
      settings.muted = mute.checked;
      onChange(settings);
    };

    for (const node of [invert, autolevel, pointer, mouseSteer, mouseSens, mouseDead, padSens, padDead, quality, tod, cycle, seed, music, wind, style, mute]) {
      node.addEventListener("input", emit);
      node.addEventListener("change", emit);
    }

    fullscreen.addEventListener("change", () => {
      void window.skydrift?.setFullscreen(fullscreen.checked);
      if (!window.skydrift) {
        if (fullscreen.checked) void document.documentElement.requestFullscreen();
        else void document.exitFullscreen();
      }
    });

    el("btn-new-world").addEventListener("click", () => {
      onNewWorld();
      seed.value = settings.worldSeed;
    });
    el("btn-resume").addEventListener("click", onResume);
    el("btn-quit").addEventListener("click", onQuit);
    el("btn-fly").addEventListener("click", onResume);

    (this as Hud & { refreshSettings?: () => void }).refreshSettings = write;
  }

  refreshSettings(): void {
    (this as Hud & { refreshSettings?: () => void }).refreshSettings?.();
  }
}

function el(id: string): HTMLElement {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node;
}

function input(id: string): HTMLInputElement {
  return el(id) as HTMLInputElement;
}

function select(id: string): HTMLSelectElement {
  return el(id) as HTMLSelectElement;
}

function shortPad(name: string | null): string {
  if (!name) return "Gamepad";
  if (/xbox/i.test(name)) return "Xbox";
  if (/playstation|dualshock|dualsense/i.test(name)) return "PlayStation";
  return "Gamepad";
}
