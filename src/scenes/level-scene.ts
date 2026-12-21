import { sound } from '../audio';
import { Editor, type Tool } from '../editor/editor';
import type { Game } from '../engine/game';
import type { Scene } from '../engine/scene';
import { LEVELS } from '../levels/levels';
import type { LevelDef } from '../levels/types';
import { Camera } from '../render/camera';
import { WorldRenderer } from '../render/world-renderer';
import { designCost, restoreDesign, type Design } from '../sim/design';
import type { MaterialId } from '../sim/materials';
import { Simulation } from '../sim/simulation';
import {
  hintSeen,
  loadDesign,
  loadSettings,
  markHintSeen,
  recordPass,
  saveDesign,
  saveSettings,
  type Settings,
} from '../storage';
import { LevelUI } from '../ui/level-ui';
import { uiHost } from '../ui/host';
import { MenuScene } from './menu-scene';

const STEP = 1 / 60;
/** At most this many physics steps per frame, so a slow device slows down instead of freezing. */
const MAX_STEPS_PER_FRAME = 4;

/** One level: build the bridge, then test it. */
export class LevelScene implements Scene {
  readonly name = 'level';
  private readonly index: number;
  private readonly level: LevelDef;
  private readonly camera = new Camera();
  private readonly renderer = new WorldRenderer();
  private game!: Game;
  private editor!: Editor;
  private ui!: LevelUI;
  private settings!: Settings;
  private sim: Simulation | null = null;
  private mode: 'build' | 'test' = 'build';
  private speed = 1;
  private simClock = 0;
  private grid = 1;
  private resultShown = false;
  private lastCrack = 0;
  private lastSplash = 0;

  constructor(index: number) {
    this.index = index;
    this.level = LEVELS[index]!;
  }

  enter(game: Game): void {
    this.game = game;
    this.settings = loadSettings();
    sound.muted = this.settings.muted;
    const design = restoreDesign(this.level, loadDesign(this.level.id));

    this.ui = new LevelUI(uiHost(), this.level, this.index + 1, {
      back: () => game.setScene(new MenuScene()),
      material: id => this.selectMaterial(id),
      tool: tool => this.selectTool(tool),
      undo: () => this.editor.undo(),
      redo: () => this.editor.redo(),
      clear: () => this.editor.clear(),
      test: () => this.startTest(),
      edit: () => this.stopTest(),
      restart: () => this.startTest(),
      speed: s => this.setSpeed(s),
      stress: on => this.setStress(on),
      mute: m => this.setMuted(m),
      next: () => game.setScene(this.index + 1 < LEVELS.length ? new LevelScene(this.index + 1) : new MenuScene()),
    });

    this.camera.setViewport(game.width, game.height);
    this.editor = new Editor(this.level, design, this.camera, game.canvas, {
      change: d => this.onDesignChange(d),
      built: () => sound.build(),
      erased: () => sound.erase(),
      refused: reason => {
        sound.refuse();
        this.ui.toast(reason);
      },
    });

    this.selectMaterial(this.editor.material);
    this.selectTool('build');
    this.setSpeed(1);
    this.setStress(this.settings.stressView);
    this.setMuted(this.settings.muted);
    this.onDesignChange(design, false);
    this.ui.setMode('build');
    this.fitCamera();
    game.canvas.dataset.mode = 'build';

    if (!hintSeen(this.level.id)) {
      this.ui.showHint();
      markHintSeen(this.level.id);
    }
    window.addEventListener('keydown', this.onKey);
    if (new URLSearchParams(location.search).has('test')) this.exposeTestHooks();
  }

  exit(game: Game): void {
    window.removeEventListener('keydown', this.onKey);
    this.editor.destroy();
    this.ui.destroy();
    delete game.canvas.dataset.mode;
    delete game.canvas.dataset.result;
    delete (window as { __bridge?: unknown }).__bridge;
  }

  resize(game: Game): void {
    this.camera.setViewport(game.width, game.height);
    this.fitCamera();
  }

  /** Shows the whole level; on a narrow screen, just the building area, so joints are big enough to hit. */
  private fitCamera(): void {
    const insets = this.ui.insets();
    const free = this.camera.width - insets.left - insets.right;
    const { build, view, water } = this.level;
    const rect =
      free < 700
        ? { minX: build.minX - 1, maxX: build.maxX + 1, minY: Math.max(build.minY, water - 1), maxY: build.maxY + 0.5 }
        : view;
    this.camera.fit(rect, insets);
  }

  update(dt: number): void {
    this.renderer.update(dt);
    this.grid += ((this.mode === 'build' ? 1 : 0) - this.grid) * Math.min(1, dt * 6);

    const sim = this.sim;
    if (!sim) return;
    this.simClock += dt * this.speed;
    let steps = 0;
    while (this.simClock >= STEP && steps < MAX_STEPS_PER_FRAME) {
      sim.step(STEP);
      this.simClock -= STEP;
      steps++;
    }
    if (steps === MAX_STEPS_PER_FRAME) this.simClock = 0;

    const events = sim.takeEvents();
    this.renderer.addEffects(events);
    const now = performance.now();
    for (const e of events) {
      if (e.type === 'break' && now - this.lastCrack > 60) {
        sound.crack();
        this.lastCrack = now;
      } else if (e.type === 'splash' && e.size > 0.3 && now - this.lastSplash > 120) {
        sound.splash(Math.min(e.size / 3, 1));
        this.lastSplash = now;
      }
    }

    // give the player a moment to watch the end before the result appears
    if (
      !this.resultShown &&
      sim.status !== 'running' &&
      sim.time - sim.decidedAt > (sim.status === 'passed' ? 1 : 1.8)
    ) {
      this.resultShown = true;
      this.showResult(sim);
    }
  }

  draw(ctx: CanvasRenderingContext2D, game: Game): void {
    this.renderer.draw(ctx, game.dpr, {
      level: this.level,
      camera: this.camera,
      time: game.time,
      design: this.mode === 'build' ? this.editor.design : null,
      sim: this.sim,
      stressView: this.settings.stressView,
      editor: this.mode === 'build' ? this.editor.overlay : null,
      grid: this.grid,
    });
  }

  // ── actions ──────────────────────────────────────────────────────────────

  private startTest(): void {
    this.sim = new Simulation(this.level, this.editor.design);
    this.simClock = 0;
    this.resultShown = false;
    this.mode = 'test';
    this.renderer.clearEffects();
    this.editor.setMode('view');
    this.ui.hideHint();
    this.ui.hideResult();
    this.ui.setMode('test');
    this.game.canvas.dataset.mode = 'test';
    delete this.game.canvas.dataset.result;
  }

  private stopTest(): void {
    this.sim = null;
    this.mode = 'build';
    this.renderer.clearEffects();
    this.editor.setMode('build');
    this.ui.setMode('build');
    this.game.canvas.dataset.mode = 'build';
    delete this.game.canvas.dataset.result;
  }

  private showResult(sim: Simulation): void {
    const cost = designCost(this.editor.design);
    const passed = sim.status === 'passed';
    const underBudget = cost <= this.level.budget;
    const newBest = passed && underBudget ? recordPass(this.level.id, cost) : false;
    if (passed && underBudget) sound.pass();
    else sound.fail();
    this.game.canvas.dataset.result = passed ? (underBudget ? 'passed' : 'over-budget') : 'failed';
    this.ui.showResult({
      passed,
      underBudget,
      cost,
      budget: this.level.budget,
      peakStress: sim.brokenCount > 0 ? 1.01 : sim.peakStress,
      reason: sim.failReason,
      newBest,
      hasNext: this.index + 1 < LEVELS.length,
    });
  }

  private onDesignChange(design: Design, save = true): void {
    if (save) saveDesign(this.level.id, design);
    this.ui.setCost(designCost(design), this.level.budget);
    this.ui.setHistory(this.editor.canUndo, this.editor.canRedo, design.members.length > 0);
  }

  private selectMaterial(id: MaterialId): void {
    this.editor.material = id;
    this.ui.setMaterial(id);
    this.selectTool('build');
  }

  private selectTool(tool: Tool): void {
    this.editor.tool = tool;
    this.ui.setTool(tool);
  }

  private setSpeed(speed: number): void {
    this.speed = speed;
    this.ui.setSpeed(speed);
  }

  private setStress(on: boolean): void {
    this.settings.stressView = on;
    saveSettings(this.settings);
    this.ui.setStress(on);
  }

  private setMuted(muted: boolean): void {
    this.settings.muted = muted;
    sound.muted = muted;
    saveSettings(this.settings);
    this.ui.setMuted(muted);
  }

  /**
   * Keyboard shortcuts. Handled on the key event itself (not in the game loop), so a quick Ctrl+Z
   * still sees Ctrl held down.
   */
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    const onButton = document.activeElement instanceof HTMLButtonElement;
    const key = e.code;
    if (this.ui.resultOpen) {
      if (key === 'Escape') this.stopTest();
      return;
    }
    if (key === 'Space' && !onButton) {
      e.preventDefault();
      if (this.mode === 'build') this.startTest();
      else this.stopTest();
      return;
    }
    if (key === 'Escape') {
      if (this.mode === 'test') this.stopTest();
      else if (this.editor.tool === 'erase') this.selectTool('build');
      else this.ui.hideHint();
      return;
    }

    if (this.mode === 'test') {
      if (key === 'KeyR') this.startTest();
      if (key === 'KeyS') this.setStress(!this.settings.stressView);
      return;
    }

    if (e.ctrlKey || e.metaKey) {
      if (key === 'KeyZ') {
        e.preventDefault();
        if (e.shiftKey) this.editor.redo();
        else this.editor.undo();
      } else if (key === 'KeyY') {
        e.preventDefault();
        this.editor.redo();
      }
      return;
    }
    if (e.altKey) return;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(key);
    const material = digit ? this.level.materials[Number(digit[1]) - 1] : undefined;
    if (material) this.selectMaterial(material);
    if (key === 'KeyE' || key === 'KeyX') this.selectTool(this.editor.tool === 'erase' ? 'build' : 'erase');
    if (key === 'Delete' || key === 'Backspace') this.editor.eraseHovered();
  };

  /** For the browser tests (`?test` in the address): where things are on screen, and how the run went. */
  private exposeTestHooks(): void {
    (window as { __bridge?: unknown }).__bridge = {
      toScreen: (x: number, y: number) => this.camera.toScreen(x, y),
      material: (id: MaterialId) => this.selectMaterial(id),
      cost: () => designCost(this.editor.design),
      members: () => this.editor.design.members.length,
      simTime: () => this.sim?.time ?? 0,
    };
  }
}
