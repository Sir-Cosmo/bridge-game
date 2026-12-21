import { sound } from '../audio';
import type { Game } from '../engine/game';
import type { Scene } from '../engine/scene';
import { LEVELS } from '../levels/levels';
import type { LevelDef } from '../levels/types';
import { Camera } from '../render/camera';
import { WorldRenderer } from '../render/world-renderer';
import { designFromSegments, type Design, type Segment } from '../sim/design';
import { Simulation } from '../sim/simulation';
import { loadProgress, loadSettings, saveSettings } from '../storage';
import { uiHost } from '../ui/host';
import { MenuUI } from '../ui/menu-ui';
import { LevelScene } from './level-scene';

/** The first level with a wood truss over it, and a car and a van crossing again and again. */
const DEMO_LEVEL: LevelDef = {
  ...LEVELS[0]!,
  vehicles: [
    { type: 'car', x: -8, delay: 0.4 },
    { type: 'van', x: -15, delay: 1.6 },
  ],
  timeLimit: 60,
};

const DEMO_BRIDGE: Segment[] = [
  [0, 0, 2, 0, 'road'],
  [2, 0, 4, 0, 'road'],
  [4, 0, 6, 0, 'road'],
  [0, 0, 1, 1.5, 'wood'],
  [1, 1.5, 2, 0, 'wood'],
  [2, 0, 3, 1.5, 'wood'],
  [3, 1.5, 4, 0, 'wood'],
  [4, 0, 5, 1.5, 'wood'],
  [5, 1.5, 6, 0, 'wood'],
  [1, 1.5, 3, 1.5, 'wood'],
  [3, 1.5, 5, 1.5, 'wood'],
];

export class MenuScene implements Scene {
  readonly name = 'menu';
  private readonly camera = new Camera();
  private readonly renderer = new WorldRenderer();
  private readonly design: Design = designFromSegments(DEMO_LEVEL, DEMO_BRIDGE);
  private sim = new Simulation(DEMO_LEVEL, this.design);
  private ui!: MenuUI;

  enter(game: Game): void {
    const settings = loadSettings();
    sound.muted = settings.muted;
    this.ui = new MenuUI(uiHost(), LEVELS, loadProgress(), {
      play: i => game.setScene(new LevelScene(i)),
      mute: muted => {
        settings.muted = muted;
        sound.muted = muted;
        saveSettings(settings);
        this.ui.setMuted(muted);
      },
    });
    this.ui.setMuted(settings.muted);
    this.resize(game);
  }

  exit(): void {
    this.ui.destroy();
  }

  resize(game: Game): void {
    this.camera.setViewport(game.width, game.height);
    this.camera.fit({ minX: -10, maxX: 13, minY: -4, maxY: 4.5 }, this.ui.insets());
  }

  update(dt: number): void {
    this.sim.step(dt);
    this.renderer.addEffects(this.sim.takeEvents());
    this.renderer.update(dt);
    // once both are across, start over
    if (this.sim.status !== 'running' && this.sim.time - this.sim.decidedAt > 2.5) {
      this.sim = new Simulation(DEMO_LEVEL, this.design);
    }
  }

  draw(ctx: CanvasRenderingContext2D, game: Game): void {
    this.renderer.draw(ctx, game.dpr, {
      level: DEMO_LEVEL,
      camera: this.camera,
      time: game.time,
      design: null,
      sim: this.sim,
      stressView: false,
      editor: null,
      grid: 0,
    });
  }
}
