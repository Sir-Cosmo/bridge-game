# Bridge game (working title)

A bridge-building physics game for the browser, inspired by games like Poly Bridge. Build a bridge out of road, wood, steel and rope across an alpine gorge, then send the traffic over and see if it holds. Every beam measures the force in it and snaps when it is overloaded.

Play it at https://sir-cosmo.github.io/bridge-game/ once GitHub Pages is switched on (see [First-time setup](#first-time-setup)).

## How to play

- **Build:** drag from a red anchor or an existing joint. New joints snap to a half-meter grid (hold Shift to place freely). Each material has a maximum length; drag further and the beam stops at its reach.
- **Erase:** right-click a beam or joint, or pick **Erase** (E) and click.
- **Test:** press **Test bridge** (Space). Beams turn from green to red as the load grows. **Edit bridge** (Space or Esc) takes you back.
- **Finish a level** by getting every vehicle to the flag **under budget**. That opens the next level.
- Pan by dragging empty space; zoom with the wheel or a pinch. Undo with Ctrl+Z, redo with Ctrl+Y. Materials: keys 1–5.

| Material        | Cost   | Longest | What it's for                                                         |
| --------------- | ------ | ------- | --------------------------------------------------------------------- |
| Road            | $200/m | 2 m     | Vehicles drive on it. Weak on its own.                                |
| Reinforced road | $400/m | 2 m     | Road for trucks.                                                      |
| Wood            | $150/m | 2 m     | Cheap trusses. Triangles!                                             |
| Steel           | $400/m | 4 m     | Strong and long.                                                      |
| Rope            | $100/m | 10 m    | Only pulls (goes slack when pushed). Hang the road from high anchors. |

Eight levels, from a 6 m stream to a 28 m span with a truck. Your bridges and progress are saved in the browser.

## Working on the game

```sh
npm install           # once
npm run dev           # play locally with hot reload: http://localhost:5173
npm run check         # everything CI runs: types, lint, formatting, unit tests, build, browser tests
```

Single steps: `npm run typecheck`, `npm run lint`, `npm run format` (fixes formatting), `npm test` (unit tests), `npm run build`, `npm run test:e2e` (plays the built game in Chrome; run `npm run build` first). For the browser tests on your machine run `npx playwright install chromium` once, or set `CHROME_PATH` to an installed Chrome.

Open `?level=3` to jump straight into level 3. Add `&test` to expose `window.__bridge`, which the browser tests use.

```
src/
  main.ts             start-up: fonts, styles, first screen
  config.ts           the game's name (read from .env)
  engine/             game loop (fixed 60 steps a second), scenes, keyboard and pointer input
  sim/                the physics, no drawing: simulation, materials, vehicles, the design model
  levels/             the eight levels
  editor/             building: dragging, snapping, erasing, undo, pan and zoom
  render/             drawing on the canvas: scenery, bridge, vehicles, effects, camera
  ui/                 the menus and toolbars (plain DOM over the canvas)
  scenes/             the title screen and the level screen
  audio.ts            synthesized sound effects
  storage.ts          saved bridges, progress and settings (localStorage)
tests/
  unit/               Vitest: the physics, the design model, and every level
  e2e/                Playwright: plays the built game in Chrome, on a desktop and a phone screen
docs/
  game-design.md      what the game is, and the open questions
```

### The physics

`src/sim/simulation.ts` uses extended position-based dynamics (XPBD): joints and wheels are point masses, beams are distance constraints with a stiffness. Each 1/60 s step runs 32 substeps. A beam's force comes straight out of the solver; it breaks when the force, smoothed over about 80 ms, goes over its strength. Ropes only act when stretched. Wheels push on the road with springy tyres, and the road pushes back.

### Levels are tested

`tests/unit/solutions.ts` holds, for every level, a bridge that must pass under budget and a cheap bridge that must fail. `npm test` runs both. If a change to the physics, a material or a level makes a level impossible or trivial, the tests say so. When you add a level, add both bridges.

### Renaming the game

Change `VITE_GAME_TITLE` in `.env`. That renames the page title, the title screen and the canvas label. The repository and `package.json` keep `bridge-game` until you rename them too.

## Branches and publishing

- **`main`** is what players get at https://sir-cosmo.github.io/bridge-game/.
- **`development`** is where new work lands first. Its preview is at https://sir-cosmo.github.io/bridge-game/dev/.
- When a change has been tried on the preview, merge `development` into `main`.

Every push and pull request runs the checks in `.github/workflows/checks.yml`. `.github/workflows/pages.yml` builds both branches and publishes them together.

### First-time setup

1. In the repository on GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Run **Actions → Publish to GitHub Pages → Run workflow** once (or push to `main`).
