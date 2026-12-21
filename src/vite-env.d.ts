/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The game's display name, set in `.env`. */
  readonly VITE_GAME_TITLE: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
