import { GAME_TITLE } from '../config';
import type { LevelDef } from '../levels/types';
import type { LevelProgress } from '../storage';
import { h, icon, ICONS, money } from './dom';

export interface MenuActions {
  play(index: number): void;
  mute(muted: boolean): void;
}

/** The title and the level list, over the live demo bridge. */
export class MenuUI {
  readonly root: HTMLElement;
  private readonly muteButton: HTMLButtonElement;
  private readonly actions: MenuActions;

  constructor(host: HTMLElement, levels: LevelDef[], progress: Record<string, LevelProgress>, actions: MenuActions) {
    this.actions = actions;
    const list = h('ol', { class: 'level-list' });
    levels.forEach((level, i) => {
      const done = progress[level.id];
      const unlocked = i === 0 || progress[levels[i - 1]!.id]?.passed === true;
      const status = !unlocked
        ? h('span', { class: 'plate-status' }, icon(ICONS.lock), `Finish level ${i} first`)
        : done?.passed
          ? h(
              'span',
              { class: 'plate-status done' },
              icon(ICONS.check),
              `Best ${money(done.bestCost ?? 0)} of ${money(level.budget)}`,
            )
          : h('span', { class: 'plate-status' }, `Budget ${money(level.budget)}`);
      list.append(
        h(
          'li',
          {},
          h(
            'button',
            {
              class: `plate${done?.passed ? ' plate-done' : ''}`,
              type: 'button',
              disabled: !unlocked,
              'data-level': level.id,
              onclick: () => actions.play(i),
            },
            h('span', { class: 'plate-number' }, String(i + 1)),
            h('span', { class: 'plate-name' }, level.name),
            status,
          ),
        ),
      );
    });

    this.muteButton = h('button', {
      class: 'icon-button menu-mute',
      type: 'button',
      onclick: () => this.actions.mute(this.muteButton.dataset.muted !== 'true'),
    });

    this.root = h(
      'div',
      { class: 'menu-ui' },
      h(
        'section',
        { class: 'menu-panel', 'aria-labelledby': 'game-title' },
        h(
          'div',
          { class: 'title-block' },
          h('h1', { id: 'game-title', class: 'game-title' }, GAME_TITLE),
          h('div', { class: 'dimension', 'aria-hidden': 'true' }, h('span', {}, 'working title')),
        ),
        h(
          'p',
          { class: 'tagline' },
          'Build a bridge out of road, wood, steel and rope. Then send the traffic over and see if it holds.',
        ),
        list,
      ),
      this.muteButton,
    );
    host.append(this.root);
  }

  setMuted(muted: boolean): void {
    this.muteButton.replaceChildren(icon(muted ? ICONS.soundOff : ICONS.soundOn));
    this.muteButton.setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
    this.muteButton.dataset.muted = String(muted);
  }

  /** The screen area the panel covers, so the demo bridge can sit beside it. */
  insets(): { top: number; right: number; bottom: number; left: number } {
    const box = this.root.querySelector('.menu-panel')!.getBoundingClientRect();
    const wide = window.innerWidth >= 860;
    return wide
      ? { top: 24, right: 24, bottom: 24, left: box.right + 24 }
      : { top: 16, right: 16, bottom: window.innerHeight - box.top + 12, left: 16 };
  }

  destroy(): void {
    this.root.remove();
  }
}
