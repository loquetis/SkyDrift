# SkyDrift v1.1.2

Relaxing standalone Windows PC 3D flight game. Fly as a person over procedurally generated infinite scenery, with gamepad and keyboard/mouse controls and an adaptive ambient soundtrack.

The flyer uses the CC0 Superhero Male body and Simple Parted hair from Quaternius Universal Base Characters, posed in a flight suit with no cape. Credit: Quaternius (https://quaternius.com), CC0 1.0. The license text is in `public/models/QUATERNIUS-LICENSE.txt`.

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

The installer upgrades an existing SkyDrift install in place (`com.skydrift.game`) and clears stale caches.

## Controls

**Gamepad:** left stick pitch/roll, right stick look, RT/LT flying speed up to 10× the old maximum, LB/RB barrel roll, D-pad left/right yaw, Y full forward flip, A level-out, Back camera, B time of day, X HUD, Start pause.

**Keyboard + Mouse:** W/S pitch (S / pull back climbs), A/D roll (hold to keep rolling past 90°), Q/E barrel roll, Z/X yaw, R or Shift+W full forward flip, Shift/Ctrl or F flying speed up to 10×, Space auto-level, C camera, T time of day, H HUD, M mute, F11 fullscreen, Esc/P settings. Mouse yoke steering is opt-in from Settings so an idle cursor never fights keyboard or gamepad flight.

Default and cruise speeds are unchanged. Full throttle eases up to 740, ten times the previous maximum of 74.

## Audio

The only sounds are calm music and soft, airy wind gusts. There is no engine, propeller, or recorded airplane loop.

## Screenshots

Chase Cam sits just behind the smaller flyer, with the head visible and the horizon in the upper third. Side Cam frames the whole body. A barrel roll turns the flyer through a full rotation and returns to level flight.

## Changelog

### 1.1.2
- Removed the leftover airplane-like drone path and made the Windows installer replace older SkyDrift installs in place.
- Scaled the flyer down so Chase Cam shows the head without the boots filling the frame.
- Raised only the maximum throttle and boost speed to 10×, with a smooth ramp. Cruise speed stays the same.
- Added barrel rolls, a full forward flip, and free manual rolling past 90°.

### 1.1.1
- Replaced the airplane-like tones with wind and quiet music.
- Centered Chase Cam behind the flyer and lowered the camera so the back of the head stays visible.
- Replaced the blocky caped figure with a suited human flyer, belly-down, with flat hands.
- Replaced the dark sky rectangles with gliding bird silhouettes.

### 1.1.0
- Flight is as a person rather than an airplane.
- Trees stay fixed in the world.
- Scenery, color, clouds, and the flyer silhouette were rebuilt after the washed-out v1.1.0 review.

## Scripts

- `npm run typecheck` — strict TypeScript check
- `npm test` — unit tests for physics, tricks, camera, input, terrain, scenery, and audio
- `npm run build` — typecheck plus production web and Electron build

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to report bugs, suggest features, and open pull requests. Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

MIT, see [LICENSE](LICENSE).

Bundled third-party components keep their own licenses: Quaternius Universal Base Characters models (`public/models/flyer.glb`, `public/models/flyer-hair.glb`) are CC0 1.0; the license text is in `public/models/QUATERNIUS-LICENSE.txt`.
