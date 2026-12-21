import type { Tool } from '../editor/editor';
import type { LevelDef } from '../levels/types';
import { MATERIALS, type MaterialId } from '../sim/materials';
import { h, icon, ICONS, money } from './dom';

export interface LevelUIActions {
  back(): void;
  material(id: MaterialId): void;
  tool(tool: Tool): void;
  undo(): void;
  redo(): void;
  clear(): void;
  test(): void;
  edit(): void;
  restart(): void;
  speed(speed: number): void;
  stress(on: boolean): void;
  mute(muted: boolean): void;
  next(): void;
}

export interface ResultInfo {
  passed: boolean;
  underBudget: boolean;
  cost: number;
  budget: number;
  peakStress: number;
  reason: string;
  newBest: boolean;
  hasNext: boolean;
}

const SPEEDS: [number, string, string][] = [
  [0.5, '½×', 'Half speed'],
  [1, '1×', 'Normal speed'],
  [2, '2×', 'Double speed'],
];

/** Everything on screen around the canvas while a level is open. */
export class LevelUI {
  readonly root: HTMLElement;
  private readonly actions: LevelUIActions;
  private readonly costText: HTMLElement;
  private readonly costBar: HTMLElement;
  private readonly budgetBox: HTMLElement;
  private readonly buildBar: HTMLElement;
  private readonly testBar: HTMLElement;
  private readonly materialButtons = new Map<MaterialId, HTMLButtonElement>();
  private readonly eraseButton: HTMLButtonElement;
  private readonly undoButton: HTMLButtonElement;
  private readonly redoButton: HTMLButtonElement;
  private readonly clearButton: HTMLButtonElement;
  private readonly speedButtons: HTMLButtonElement[] = [];
  private readonly stressButton: HTMLButtonElement;
  private readonly muteButton: HTMLButtonElement;
  private readonly hint: HTMLElement;
  private readonly toastEl: HTMLElement;
  private result: HTMLElement | null = null;
  private toastTimer = 0;

  constructor(host: HTMLElement, level: LevelDef, number: number, actions: LevelUIActions) {
    this.actions = actions;

    this.costText = h('span', { class: 'budget-text' });
    this.costBar = h('span', { class: 'budget-fill' });
    this.budgetBox = h(
      'div',
      { class: 'budget', role: 'status', 'aria-live': 'polite' },
      this.costText,
      h('span', { class: 'budget-track' }, this.costBar),
    );
    this.muteButton = h('button', { class: 'icon-button', type: 'button', onclick: () => this.toggleMute() });
    const top = h(
      'header',
      { class: 'topbar' },
      h('button', { class: 'back-button', type: 'button', onclick: () => actions.back() }, icon(ICONS.back), 'Levels'),
      h('h1', { class: 'level-title' }, h('span', { class: 'level-number' }, String(number)), level.name),
      h('div', { class: 'spacer' }),
      this.budgetBox,
      h(
        'button',
        {
          class: 'icon-button',
          type: 'button',
          'aria-label': 'Show the hint',
          title: 'Hint',
          onclick: () => this.showHint(),
        },
        icon(ICONS.help),
      ),
      this.muteButton,
    );

    // building
    const materials = h('div', { class: 'materials', role: 'group', 'aria-label': 'Material' });
    level.materials.forEach((id, i) => {
      const m = MATERIALS[id];
      const button = h(
        'button',
        {
          class: 'material',
          type: 'button',
          title: `${m.blurb} (key ${i + 1})`,
          'aria-pressed': 'false',
          onclick: () => actions.material(id),
        },
        h('span', { class: `swatch swatch-${id}` }),
        h('span', { class: 'material-name' }, m.name),
        h('span', { class: 'material-meta' }, `$${m.costPerMeter}/m, up to ${m.maxLength} m`),
        h('kbd', {}, String(i + 1)),
      );
      this.materialButtons.set(id, button);
      materials.append(button);
    });
    this.eraseButton = h(
      'button',
      {
        class: 'tool',
        type: 'button',
        'aria-pressed': 'false',
        title: 'Erase (E). Right-click also erases.',
        onclick: () => actions.tool(this.eraseButton.getAttribute('aria-pressed') === 'true' ? 'build' : 'erase'),
      },
      icon(ICONS.erase),
      h('span', {}, 'Erase'),
    );
    this.undoButton = h(
      'button',
      { class: 'tool', type: 'button', title: 'Undo (Ctrl+Z)', onclick: () => actions.undo() },
      icon(ICONS.undo),
      h('span', {}, 'Undo'),
    );
    this.redoButton = h(
      'button',
      { class: 'tool', type: 'button', title: 'Redo (Ctrl+Y)', onclick: () => actions.redo() },
      icon(ICONS.redo),
      h('span', {}, 'Redo'),
    );
    this.clearButton = h(
      'button',
      { class: 'tool', type: 'button', title: 'Remove the whole bridge', onclick: () => actions.clear() },
      icon(ICONS.clear),
      h('span', {}, 'Clear'),
    );
    this.buildBar = h(
      'div',
      { class: 'toolbar' },
      materials,
      h('div', { class: 'tools' }, this.eraseButton, this.undoButton, this.redoButton, this.clearButton),
      h(
        'button',
        {
          class: 'primary test-button',
          type: 'button',
          title: 'Send the traffic over (Space)',
          onclick: () => actions.test(),
        },
        icon(ICONS.play),
        'Test bridge',
      ),
    );

    // testing
    const speeds = h('div', { class: 'segmented', role: 'group', 'aria-label': 'Speed' });
    for (const [value, label, name] of SPEEDS) {
      const b = h(
        'button',
        { type: 'button', 'aria-label': name, 'aria-pressed': 'false', onclick: () => actions.speed(value) },
        label,
      );
      b.dataset.speed = String(value);
      this.speedButtons.push(b);
      speeds.append(b);
    }
    this.stressButton = h(
      'button',
      {
        class: 'tool',
        type: 'button',
        'aria-pressed': 'false',
        title: 'Colour members by load (S)',
        onclick: () => actions.stress(this.stressButton.getAttribute('aria-pressed') !== 'true'),
      },
      icon(ICONS.stress),
      h('span', {}, 'Stress'),
    );
    this.testBar = h(
      'div',
      { class: 'toolbar test-toolbar', hidden: true },
      h(
        'button',
        { class: 'secondary', type: 'button', title: 'Back to building (Space)', onclick: () => actions.edit() },
        icon(ICONS.edit),
        'Edit bridge',
      ),
      speeds,
      h(
        'div',
        { class: 'tools' },
        this.stressButton,
        h(
          'button',
          { class: 'tool', type: 'button', title: 'Start the test again (R)', onclick: () => actions.restart() },
          icon(ICONS.restart),
          h('span', {}, 'Restart'),
        ),
      ),
      h(
        'div',
        { class: 'stress-legend', 'aria-hidden': 'true' },
        h('span', {}, 'relaxed'),
        h('span', { class: 'legend-ramp' }),
        h('span', {}, 'breaking'),
      ),
    );

    this.hint = h(
      'aside',
      { class: 'hint', hidden: true },
      h('p', {}, level.hint),
      h('button', { class: 'secondary small', type: 'button', onclick: () => this.hideHint() }, 'Got it'),
    );
    this.toastEl = h('div', { class: 'toast', role: 'alert', hidden: true });

    this.root = h('div', { class: 'level-ui' }, top, this.hint, this.toastEl, this.buildBar, this.testBar);
    host.append(this.root);
  }

  destroy(): void {
    clearTimeout(this.toastTimer);
    this.root.remove();
  }

  /** Room the UI takes at each edge, so the camera can keep the level clear of it. */
  insets(): { top: number; right: number; bottom: number; left: number } {
    const top = this.root.querySelector('.topbar')?.getBoundingClientRect();
    const bar = (this.buildBar.hidden ? this.testBar : this.buildBar).getBoundingClientRect();
    return { top: (top?.bottom ?? 60) + 8, right: 12, bottom: window.innerHeight - bar.top + 8, left: 12 };
  }

  setMode(mode: 'build' | 'test'): void {
    this.buildBar.hidden = mode !== 'build';
    this.testBar.hidden = mode !== 'test';
    if (mode === 'build') this.hideResult();
  }

  setCost(cost: number, budget: number): void {
    this.costText.textContent = `${money(cost)} of ${money(budget)}`;
    this.costBar.style.width = `${Math.min(cost / budget, 1) * 100}%`;
    this.budgetBox.classList.toggle('over', cost > budget);
  }

  setMaterial(id: MaterialId): void {
    for (const [mid, b] of this.materialButtons) b.setAttribute('aria-pressed', String(mid === id));
  }

  setTool(tool: Tool): void {
    this.eraseButton.setAttribute('aria-pressed', String(tool === 'erase'));
    this.root.classList.toggle('erasing', tool === 'erase');
  }

  setHistory(canUndo: boolean, canRedo: boolean, hasMembers: boolean): void {
    this.undoButton.disabled = !canUndo;
    this.redoButton.disabled = !canRedo;
    this.clearButton.disabled = !hasMembers;
  }

  setSpeed(speed: number): void {
    for (const b of this.speedButtons) b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === speed));
  }

  setStress(on: boolean): void {
    this.stressButton.setAttribute('aria-pressed', String(on));
    this.testBar.classList.toggle('show-legend', on);
  }

  setMuted(muted: boolean): void {
    this.muteButton.replaceChildren(icon(muted ? ICONS.soundOff : ICONS.soundOn));
    this.muteButton.setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
    this.muteButton.title = muted ? 'Sound off' : 'Sound on';
    this.muteButton.dataset.muted = String(muted);
  }

  showHint(): void {
    this.hint.hidden = false;
  }

  hideHint(): void {
    this.hint.hidden = true;
  }

  toast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (this.toastEl.hidden = true), 2200);
  }

  showResult(r: ResultInfo): void {
    this.hideResult();
    const complete = r.passed && r.underBudget;
    const title = !r.passed ? 'The bridge gave way' : complete ? 'The bridge held' : 'It held, but over budget';
    const lead = !r.passed
      ? r.reason
      : complete
        ? r.newBest
          ? 'Everyone got across. That is your cheapest bridge here yet.'
          : 'Everyone got across.'
        : `Everyone got across, but it cost ${money(r.cost - r.budget)} too much. Make it cheaper to finish the level.`;

    const stats = h(
      'dl',
      { class: 'stats' },
      h('div', {}, h('dt', {}, 'Cost'), h('dd', {}, money(r.cost))),
      h('div', {}, h('dt', {}, 'Budget'), h('dd', { class: r.underBudget ? 'good' : 'bad' }, money(r.budget))),
      h(
        'div',
        {},
        h('dt', {}, 'Highest load'),
        h(
          'dd',
          { class: r.peakStress > 1 ? 'bad' : undefined },
          r.peakStress > 1 ? 'Broke' : `${Math.round(r.peakStress * 100)}%`,
        ),
      ),
    );

    const buttons = h('div', { class: 'result-actions' });
    if (complete) {
      buttons.append(
        h(
          'button',
          { class: 'primary', type: 'button', onclick: () => this.actions.next() },
          r.hasNext ? 'Next level' : 'Back to levels',
        ),
        h('button', { class: 'secondary', type: 'button', onclick: () => this.actions.edit() }, 'Improve this bridge'),
      );
    } else {
      buttons.append(
        h('button', { class: 'primary', type: 'button', onclick: () => this.actions.edit() }, 'Edit bridge'),
        h('button', { class: 'secondary', type: 'button', onclick: () => this.actions.restart() }, 'Watch again'),
      );
    }

    this.result = h(
      'div',
      { class: 'result-scrim' },
      h(
        'section',
        {
          class: `result ${complete ? 'result-pass' : 'result-fail'}`,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'result-title',
        },
        h('h2', { id: 'result-title' }, title),
        h('p', { class: 'result-lead' }, lead),
        stats,
        buttons,
      ),
    );
    this.root.append(this.result);
    this.result.querySelector<HTMLButtonElement>('.primary')?.focus();
  }

  hideResult(): void {
    this.result?.remove();
    this.result = null;
  }

  get resultOpen(): boolean {
    return this.result !== null;
  }

  private toggleMute(): void {
    this.actions.mute(this.muteButton.dataset.muted !== 'true');
  }
}
