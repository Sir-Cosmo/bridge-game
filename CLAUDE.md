# Bridge game (working title)

A bridge-building physics game in the browser (like Poly Bridge): Vite + TypeScript, a canvas for the world, plain DOM for menus. Published with GitHub Pages.

## Rules

- New work goes to the `development` branch. Merge into `main` only when the person asks: `main` is what players get.
- Before pushing: `npm run check` (types, lint, formatting, unit tests, build, browser tests). For the browser tests here, Chrome is at `/usr/bin/google-chrome`: run with `CHROME_PATH=/usr/bin/google-chrome`.
- `src/sim/` is pure logic with no DOM access, so the unit tests can run it in Node. Keep it that way.
- Every level must stay solvable and not trivial: `tests/unit/solutions.ts` holds a bridge that must pass under budget and one that must fail, per level. After changing physics constants, materials, vehicles or levels, run `npm test`; adjust the level or its reference bridge, never delete the check. A new level needs both bridges.
- Physics changes: forces are in newtons, lengths in meters, y points up. A member's `strength` is the smoothed force at which it breaks. Check a change with a quick headless run (`runHeadless` in `src/sim/simulation.ts`) before touching the visuals.
- Saved data uses `localStorage` keys starting `bridge-game:v1:` (`src/storage.ts`). Changing the shape of a saved design needs a migration in `restoreDesign`, or players lose their bridges.
- The game's name lives only in `.env` (`VITE_GAME_TITLE`); the name is not final.
- Look: drafting-table UI (ink `#17324d` on paper `#f3f6f8`, yellow `#ffcc00` only for the main action), alpine scenery from `src/render/palette.ts`, one font family (Barlow, bundled with `@fontsource`). Copy is plain and in sentence case.
