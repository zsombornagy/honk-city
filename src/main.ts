import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import './ui/style.css';
import { Game } from './game/game';

// The signs in the city are painted with this font, so it has to be there first.
await Promise.all(['500', '600', '700'].map((w) => document.fonts.load(`${w} 20px Fredoka`))).catch(() => {});
const game = new Game(document.querySelector('canvas')!, document.querySelector('#ui')!);
if (import.meta.env.DEV) Object.assign(window, { game });
