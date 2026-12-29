import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { AudioEngine } from "./audio/AudioEngine";
import { createFlightState, DEFAULT_PHYSICS, stepFlight, type FlightState } from "./core/physics";
import { trickOrientation } from "./core/tricks";
import { extractEuler } from "./core/quat";
import { findScenicSpawn, headingTowardWater } from "./core/terrain";
import {
  loadSettings,
  nextCamera,
  nextTimeOfDay,
  randomSeed,
  saveSettings,
  type GameSettings,
} from "./core/settings";
import { cycleLook, TIME_LOOKS, type TimeOfDayLook } from "./core/timeOfDay";
import { CameraRig } from "./game/CameraRig";
import { Flyer } from "./game/Flyer";
import { InputManager } from "./game/Input";
import { qualityProfile } from "./game/quality";
import { World } from "./game/World";
import { Hud } from "./ui/Hud";

const canvas = document.getElementById("view") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setClearColor(0x8fb7d8, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
let settings: GameSettings = loadSettings(window.localStorage);
let quality = qualityProfile(settings.quality, window.innerWidth);
renderer.setPixelRatio(quality.pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = quality.shadows;

const world = new World(settings.worldSeed, quality, scene);
scene.add(world.group);

const flyer = new Flyer();
scene.add(flyer.group);

const rig = new CameraRig(window.innerWidth / window.innerHeight);
const input = new InputManager(canvas);
const hud = new Hud();
const audio = new AudioEngine({
  musicVolume: settings.musicVolume,
  windVolume: settings.windVolume,
  muted: settings.muted,
  style: settings.soundscape,
});
input.setAudioUnlock(() => audio.unlock());

let composer = makeComposer();
let flight: FlightState = spawnFlight();
let flying = false;
let paused = false;
let attractTime = 0;
let rigReady = false;
let cycleElapsed = 0;
let last = performance.now();
const demo = new URLSearchParams(window.location.search).get("demo");
if (demo) applyDemo(demo);

hud.bindSettings(
  settings,
  (next) => {
    const qualityChanged = next.quality !== settings.quality;
    const seedChanged = next.worldSeed !== settings.worldSeed;
    settings = { ...next };
    persist();
    applySettings(qualityChanged, seedChanged);
  },
  () => {
    settings.worldSeed = randomSeed();
    persist();
    applySettings(false, true);
    hud.refreshSettings();
  },
  () => startFlying(),
  () => {
    if (window.skydrift) void window.skydrift.quit();
    else window.close();
  },
);

function persist(): void {
  saveSettings(window.localStorage, settings);
}

function makeComposer(): EffectComposer {
  const next = new EffectComposer(renderer);
  next.addPass(new RenderPass(scene, rig.camera));
  if (quality.bloom) {
    next.addPass(new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.12, 0.32, 1.55));
  }
  next.addPass(new OutputPass());
  next.setSize(window.innerWidth, window.innerHeight);
  return next;
}

function applySettings(qualityChanged: boolean, seedChanged: boolean): void {
  audio.setMix({
    musicVolume: settings.musicVolume,
    windVolume: settings.windVolume,
    muted: settings.muted,
    style: settings.soundscape,
  });
  input.setPointerLock(settings.pointerLock && flying && !paused);
  if (qualityChanged) {
    quality = qualityProfile(settings.quality, window.innerWidth);
    renderer.setPixelRatio(quality.pixelRatio);
    renderer.shadowMap.enabled = quality.shadows;
    world.setQuality(quality);
    composer = makeComposer();
  }
  if (seedChanged) {
    world.setSeed(settings.worldSeed);
    flight = spawnFlight();
  }
}

function spawnFlight(): FlightState {
  const spawn = findScenicSpawn(world.field);
  return createFlightState({
    position: { x: spawn.x, y: spawn.y, z: spawn.z },
    yaw: headingTowardWater(world.field, spawn.x, spawn.z, 0.72),
    throttle: 0.55,
    airspeed: 42,
  });
}

function startFlying(): void {
  audio.unlock();
  flying = true;
  paused = false;
  hud.setTitleVisible(false);
  hud.setPaused(false);
  hud.bumpHints();
  input.setPointerLock(settings.pointerLock);
}

function setPaused(next: boolean): void {
  if (!flying) return;
  paused = next;
  hud.setPaused(paused);
  input.setPointerLock(settings.pointerLock && flying && !paused);
}

function currentLook(dt: number): TimeOfDayLook {
  if (settings.autoCycle) {
    cycleElapsed += dt;
    return cycleLook(cycleElapsed);
  }
  return TIME_LOOKS[settings.timeOfDay];
}

function applyDemo(mode: string): void {
  flying = true;
  hud.setTitleVisible(false);
  if (mode === "sunset") settings.timeOfDay = "sunset";
  if (mode === "night") settings.timeOfDay = "starlitNight";
  if (mode === "horizon") settings.cameraMode = "horizon";
  if (mode === "side") settings.cameraMode = "wing";
  if (mode === "controls") {
    paused = true;
    hud.setPaused(true);
  }
  if (mode === "roll") {
    settings.cameraMode = "chase";
    flight.trickKind = "rollRight";
    flight.trickTime = 0.42;
    flight.trickHeading = flight.yaw;
  }
  if (mode === "golden" || mode === "sunset" || mode === "night" || mode === "horizon" || mode === "side") {
    settings.cameraMode = mode === "horizon" ? "horizon" : mode === "side" ? "wing" : "chase";
    flight.throttle = 0.62;
    flight.airspeed = 56;
    flight.boosting = false;
  }
}

function syncFlyerMesh(): void {
  flyer.group.position.set(flight.position.x, flight.position.y, flight.position.z);
  flyer.group.quaternion.set(flight.orientation.x, flight.orientation.y, flight.orientation.z, flight.orientation.w);
}

function frame(now: number): void {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  attractTime += dt;

  const sample = input.sample(settings, paused || !flying);
  if (sample.confirm && !flying) startFlying();
  if (sample.pause) {
    if (!flying) startFlying();
    else setPaused(!paused);
  }
  if (flying && !paused) {
    if (sample.camera) settings.cameraMode = nextCamera(settings.cameraMode);
    if (sample.timeOfDay) {
      settings.timeOfDay = nextTimeOfDay(settings.timeOfDay);
      settings.autoCycle = false;
    }
    if (sample.hud) settings.hudVisible = !settings.hudVisible;
    if (sample.mute) settings.muted = !settings.muted;
    if (sample.camera || sample.timeOfDay || sample.hud || sample.mute) persist();
  }
  if (sample.fullscreen) {
    if (window.skydrift) void window.skydrift.toggleFullscreen();
    else if (!document.fullscreenElement) void document.documentElement.requestFullscreen();
    else void document.exitFullscreen();
  }
  if (sample.mute && (!flying || paused)) {
    settings.muted = !settings.muted;
    persist();
    audio.setMix({
      musicVolume: settings.musicVolume,
      windVolume: settings.windVolume,
      muted: settings.muted,
      style: settings.soundscape,
    });
  }

  const look = currentLook(paused ? 0 : dt);

  if (demo === "roll") {
    flight.trickKind = "rollRight";
    flight.trickTime = 0.42;
    flight.orientation = trickOrientation("rollRight", flight.yaw, 0.42);
    const rolled = extractEuler(flight.orientation);
    flight.pitch = rolled.pitch;
    flight.roll = rolled.roll;
    flyer.updatePose(flight.pitch, flight.roll, 0, attractTime, flight.airspeed, true);
  } else if (!flying) {
    flight = stepFlight(
      flight,
      { pitch: 0, roll: Math.sin(attractTime * 0.35) * 0.12, yaw: 0.08, throttleDelta: 0, levelOut: false, trickRoll: 0, trickFlip: false },
      dt,
      { ...DEFAULT_PHYSICS, autoLevel: false, invertPitch: false },
      world.surfaceY(flight.position.x, flight.position.z),
    );
    flight.position.y = world.surfaceY(flight.position.x, flight.position.z) + 52 + Math.sin(attractTime * 0.3) * 4;
    flyer.updatePose(0.02, Math.sin(attractTime * 0.4) * 0.18, 0, attractTime, flight.airspeed, settings.cameraMode === "chase");
  } else if (!paused) {
    const surface = world.surfaceY(flight.position.x, flight.position.z);
    flight = stepFlight(
      flight,
      {
        pitch: sample.pitch,
        roll: sample.roll,
        yaw: sample.yaw,
        throttleDelta: sample.throttleDelta,
        levelOut: sample.levelOut,
        trickRoll: sample.trickRoll,
        trickFlip: sample.trickFlip,
      },
      dt,
      {
        ...DEFAULT_PHYSICS,
        autoLevel: settings.autoLevel,
        invertPitch: settings.invertPitch,
      },
      surface,
    );
    flyer.updatePose(flight.pitch, flight.roll, sample.yaw, attractTime, flight.airspeed, settings.cameraMode === "chase");
  }

  flyer.group.visible = flying && !paused;
  syncFlyerMesh();
  if (!rigReady) {
    rig.snapTo(flyer.group);
    rigReady = true;
  }
  const attract = !flying;
  rig.update(settings.cameraMode, flyer.group, dt, sample.lookYaw, sample.lookPitch, attract, flight.airspeed, flight.trickKind !== "none");
  const cameraFloor = world.surfaceY(rig.camera.position.x, rig.camera.position.z) + 7;
  if (rig.camera.position.y < cameraFloor) rig.camera.position.y = cameraFloor;
  world.update(rig.camera, flyer.group.position, look, attractTime, flight.airspeed);

  const speedFog = 1 + Math.min(1, Math.max(0, (flight.airspeed - 74) / 666)) * 1.35;
  const fog = new THREE.Color().setRGB(look.fog[0], look.fog[1], look.fog[2], THREE.SRGBColorSpace);
  scene.fog = new THREE.Fog(fog, look.fogNear * speedFog, look.fogFar * speedFog);
  renderer.setClearColor(fog, 1);

  audio.setMix({
    musicVolume: settings.musicVolume,
    windVolume: settings.windVolume,
    muted: settings.muted,
    style: settings.soundscape,
  });
  audio.update(dt, {
    altitude: flight.position.y,
    airspeed: flight.airspeed,
    bank: flight.roll,
    night: look.night,
    paused: paused || !flying,
  });

  hud.update({
    altitude: flight.position.y,
    airspeed: flight.airspeed,
    throttle: flight.throttle,
    yaw: flight.yaw,
    timeOfDay: look.id,
    camera: settings.cameraMode,
    usingGamepad: sample.usingGamepad,
    gamepadName: sample.gamepadName,
    hudVisible: settings.hudVisible,
    flying,
  });

  composer.render();
  requestAnimationFrame(frame);
}

window.addEventListener("resize", () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  rig.resize(window.innerWidth / window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

applySettings(false, false);
hud.setTitleVisible(!flying);
hud.setPaused(paused);
requestAnimationFrame(frame);
