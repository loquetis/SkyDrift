export type GraphicsQuality = "low" | "medium" | "high" | "ultra";
export type TimeOfDayId = "goldenHour" | "morningMist" | "highNoon" | "sunset" | "starlitNight";
export type SoundscapeStyle = "serenePads" | "pianoDrift" | "pureWind";
export type CameraMode = "chase" | "horizon" | "wing";

export interface GameSettings {
  invertPitch: boolean;
  autoLevel: boolean;
  pointerLock: boolean;
  mouseSteer: boolean;
  mouseSensitivity: number;
  mouseDeadzone: number;
  padSensitivity: number;
  padDeadzone: number;
  quality: GraphicsQuality;
  timeOfDay: TimeOfDayId;
  autoCycle: boolean;
  worldSeed: string;
  musicVolume: number;
  windVolume: number;
  soundscape: SoundscapeStyle;
  muted: boolean;
  hudVisible: boolean;
  cameraMode: CameraMode;
}

export const TIME_OF_DAY_ORDER: TimeOfDayId[] = [
  "goldenHour",
  "morningMist",
  "highNoon",
  "sunset",
  "starlitNight",
];

export const CAMERA_ORDER: CameraMode[] = ["chase", "horizon", "wing"];

export const DEFAULT_SETTINGS: GameSettings = {
  invertPitch: false,
  autoLevel: true,
  pointerLock: false,
  mouseSteer: false,
  mouseSensitivity: 1,
  mouseDeadzone: 0.18,
  padSensitivity: 1,
  padDeadzone: 0.16,
  quality: "high",
  timeOfDay: "goldenHour",
  autoCycle: false,
  worldSeed: "skydrift",
  musicVolume: 0.72,
  windVolume: 0.55,
  soundscape: "serenePads",
  muted: false,
  hudVisible: true,
  cameraMode: "chase",
};

export function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function sanitizeSettings(raw: Partial<GameSettings> | null | undefined): GameSettings {
  const src = raw ?? {};
  const quality: GraphicsQuality =
    src.quality === "low" || src.quality === "medium" || src.quality === "high" || src.quality === "ultra"
      ? src.quality
      : DEFAULT_SETTINGS.quality;
  const timeOfDay = TIME_OF_DAY_ORDER.includes(src.timeOfDay as TimeOfDayId)
    ? (src.timeOfDay as TimeOfDayId)
    : DEFAULT_SETTINGS.timeOfDay;
  const soundscape: SoundscapeStyle =
    src.soundscape === "serenePads" || src.soundscape === "pianoDrift" || src.soundscape === "pureWind"
      ? src.soundscape
      : DEFAULT_SETTINGS.soundscape;
  const cameraMode = CAMERA_ORDER.includes(src.cameraMode as CameraMode)
    ? (src.cameraMode as CameraMode)
    : DEFAULT_SETTINGS.cameraMode;
  const seed = typeof src.worldSeed === "string" && src.worldSeed.trim().length > 0 ? src.worldSeed.trim().slice(0, 32) : DEFAULT_SETTINGS.worldSeed;

  return {
    invertPitch: Boolean(src.invertPitch ?? DEFAULT_SETTINGS.invertPitch),
    autoLevel: src.autoLevel === undefined ? DEFAULT_SETTINGS.autoLevel : Boolean(src.autoLevel),
    pointerLock: Boolean(src.pointerLock ?? DEFAULT_SETTINGS.pointerLock),
    mouseSteer: Boolean(src.mouseSteer ?? DEFAULT_SETTINGS.mouseSteer),
    mouseSensitivity: clampRange(src.mouseSensitivity, 0.3, 2, DEFAULT_SETTINGS.mouseSensitivity),
    mouseDeadzone: clampRange(src.mouseDeadzone, 0.08, 0.4, DEFAULT_SETTINGS.mouseDeadzone),
    padSensitivity: clampRange(src.padSensitivity, 0.3, 2, DEFAULT_SETTINGS.padSensitivity),
    padDeadzone: clampRange(src.padDeadzone, 0.04, 0.4, DEFAULT_SETTINGS.padDeadzone),
    quality,
    timeOfDay,
    autoCycle: Boolean(src.autoCycle ?? DEFAULT_SETTINGS.autoCycle),
    worldSeed: seed,
    musicVolume: clamp01(src.musicVolume ?? DEFAULT_SETTINGS.musicVolume),
    windVolume: clamp01(src.windVolume ?? DEFAULT_SETTINGS.windVolume),
    soundscape,
    muted: Boolean(src.muted ?? DEFAULT_SETTINGS.muted),
    hudVisible: src.hudVisible === undefined ? DEFAULT_SETTINGS.hudVisible : Boolean(src.hudVisible),
    cameraMode,
  };
}

function clampRange(value: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function nextTimeOfDay(current: TimeOfDayId): TimeOfDayId {
  const idx = TIME_OF_DAY_ORDER.indexOf(current);
  return TIME_OF_DAY_ORDER[(idx + 1) % TIME_OF_DAY_ORDER.length]!;
}

export function nextCamera(current: CameraMode): CameraMode {
  const idx = CAMERA_ORDER.indexOf(current);
  return CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length]!;
}

export function randomSeed(): string {
  const alphabet = "abcdefghijkmnopqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < 8; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)]!;
  }
  return out;
}

export const SETTINGS_KEY = "skydrift.settings.v2";

export function loadSettings(storage: Pick<Storage, "getItem"> | null): GameSettings {
  if (!storage) return { ...DEFAULT_SETTINGS };
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return sanitizeSettings(JSON.parse(raw) as Partial<GameSettings>);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(storage: Pick<Storage, "setItem"> | null, settings: GameSettings): void {
  if (!storage) return;
  storage.setItem(SETTINGS_KEY, JSON.stringify(sanitizeSettings(settings)));
}

export function timeOfDayLabel(id: TimeOfDayId): string {
  switch (id) {
    case "goldenHour":
      return "Golden Hour";
    case "morningMist":
      return "Morning Mist";
    case "highNoon":
      return "High Noon";
    case "sunset":
      return "Sunset";
    case "starlitNight":
      return "Starlit Night";
  }
}

export function cameraLabel(id: CameraMode): string {
  switch (id) {
    case "chase":
      return "Chase Cam";
    case "horizon":
      return "Horizon Cam";
    case "wing":
      return "Side Cam";
  }
}
