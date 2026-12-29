# Contributing to SkyDrift

Thanks for helping improve SkyDrift. By participating, you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Report bugs and suggest features

Use [GitHub Issues](https://github.com/loquetis/SkyDrift/issues):

- **Bugs:** open a bug report and include the SkyDrift version, OS/platform, steps to reproduce, expected vs actual behavior, and logs or screenshots when you can.
- **Features:** open a feature request describing the problem, the change you want, and any alternatives you considered.

Please do **not** open a public issue for security problems. Follow [SECURITY.md](SECURITY.md) instead.

## Development workflow

1. Fork [loquetis/SkyDrift](https://github.com/loquetis/SkyDrift) and clone your fork.
2. Create a branch from `main` for your change.
3. Install dependencies and run the game locally:

```bash
npm install
npm run dev
```

Then open the local Vite URL (port `5173`). After a production build you can also run the Electron shell:

```bash
npm run build
npm start
```

4. Make your change, then run the checks below.
5. Push the branch to your fork and open a pull request against `main`. Fill in the pull request template.

Windows x64 installer and portable builds (optional, for packaging checks):

```bash
npm run dist:win
```

## Checks

Run these before opening a pull request:

- `npm run typecheck` — strict TypeScript check for the web app and Electron sources
- `npm test` — Vitest unit tests (`tests/**/*.test.ts`)
- `npm run build` — typecheck plus production web and Electron build

## Coding style

- TypeScript is strict (`strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `noUncheckedIndexedAccess`).
- Match the existing style: ES modules, double quotes, and semicolons.
- Keep gameplay math and other pure logic in `src/core/` with unit tests in `tests/`.
- Do not commit build output (`dist/`, `dist-electron/`, `release/`) or `node_modules/`.
