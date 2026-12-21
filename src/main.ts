import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow-condensed/700.css';
import './style.css';
import { Game } from './engine/game';
import type { Scene } from './engine/scene';
import { LEVELS } from './levels/levels';
import { LevelScene } from './scenes/level-scene';
import { MenuScene } from './scenes/menu-scene';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('The page has no <canvas id="game">.');

// `?level=3` opens a level straight away (handy while working on one)
const asked = Number(new URLSearchParams(location.search).get('level'));
const first: Scene = asked >= 1 && asked <= LEVELS.length ? new LevelScene(asked - 1) : new MenuScene();

const game = new Game(canvas);
// draw with the real font from the first frame, but never wait long for it
void Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]).then(() => game.start(first));
