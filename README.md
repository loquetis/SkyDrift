# SkyDrift v1.1.0

Relaxing standalone Windows PC 3D flight game. Fly as a person over procedurally generated infinite scenery, with gamepad and keyboard/mouse controls and an adaptive ambient soundtrack.

## Play

```bash
npm install
npm run dev
```

Then open the local Vite URL, or run the Electron shell after a production build:

```bash
npm run build
npm start
```

Windows x64 installer and portable executable:

```bash
npm run dist:win
```

## Controls

**Gamepad:** left stick pitch/roll, right stick look, RT/LT flying speed, RB/LB yaw, A level-out, Y camera, B time of day, X HUD, Start pause.

**Keyboard + Mouse:** W/S pitch (S / pull back climbs), A/D roll, Q/E yaw, Shift/Ctrl or R/F flying speed, Space auto-level, C camera, T time of day, H HUD, M mute, F11 fullscreen, Esc/P settings. Mouse yoke steering is opt-in from Settings so an idle cursor never fights keyboard or gamepad flight.

## Scripts

- `npm run typecheck` — strict TypeScript check
- `npm test` — unit tests for physics, camera, input, terrain, scenery, and audio/settings
- `npm run build` — typecheck plus production web and Electron build
