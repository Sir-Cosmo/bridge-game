# Game design

## The game

You are the engineer. Each level is a gap in an alpine gorge with fixed anchors on either side, a budget, and traffic that has to get across. You build a bridge from beams, press Test, and watch: the beams show their load, overloaded ones snap, and the vehicles either reach the flag or end up in the river. Then you improve it, ideally for less money.

## The loop

1. Read the level: gap, anchors, traffic, budget, materials.
2. Build: drag beams between joints. The cost updates as you go.
3. Test: watch where it turns red and what breaks first.
4. Fix and retest. Finish the level by getting everyone across under budget.
5. Come back later for a cheaper bridge (the menu shows your best).

## What there is now

- 5 materials: road, reinforced road, wood, steel, rope (tension only).
- 3 vehicles: car (800 kg), van (1.3 t), truck (2.6 t).
- 8 levels, each with a reference solution checked by the unit tests.
- Stress view, slow motion and fast forward, undo/redo, saved bridges and progress, touch controls, sound effects.

## Ideas for later

- More materials: hydraulics (moving parts), springs, steel cable.
- Boats that need clearance under the bridge; drawbridges with hydraulics.
- Joints that break, not only beams.
- Replays you can share as a link; a sandbox mode with your own level.
- A leaderboard of cheapest bridges per level.
- Music, and per-material sounds when something creaks.

## Open questions

- **Name.** "Bridge game" is a working title. It is set in one place (`.env`).
- **Setting.** The scenery is a Swiss alpine gorge (larch, limestone, a glacier river, a yellow postbus). Keep it, or make each group of levels a different place?
- **Over budget.** Right now a bridge that holds but costs too much does not finish the level. Too strict for the first levels?
- **Difficulty.** Budgets sit about 15–25% above the reference bridges. Players' feedback will tell whether that is right.
