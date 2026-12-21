/** The game's display name. Change it in `.env`, not here. */
export const GAME_TITLE = import.meta.env.VITE_GAME_TITLE || 'Bridge game';

/** What the canvas shows before a scene draws over it. The scenery colours are in `render/palette.ts`. */
export const COLORS = {
  background: '#8fc1e3',
} as const;
