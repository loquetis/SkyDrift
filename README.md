# SkyDrift v1.0.0

Relaxing standalone Windows PC 3D flight game with procedurally generated infinite scenery, gamepad and keyboard/mouse controls, and an adaptive ambient soundtrack.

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

**Gamepad:** left stick pitch/roll, right stick look, RT/LT throttle, RB/LB yaw, A level-out, Y camera, B time of day, X HUD, Start pause.

**Keyboard + Mouse:** mouse yoke and scroll throttle; W/S pitch, A/D roll, Q/E yaw, Shift/Ctrl or R/F throttle, Space auto-level, C camera, T time of day, H HUD, M mute, F11 fullscreen, Esc/P settings.

## Scripts

- `npm run typecheck` — strict TypeScript check
- `npm test` — unit tests for physics, terrain, and audio/settings
- `npm run build` — typecheck plus production web and Electron build
