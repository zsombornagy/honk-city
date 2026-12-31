import { timings } from '../core/timings';
import { showTimes } from './loadingTimes';

/** The loading screen from index.html: a little car that drives as far as the work has come. */
const screen = document.querySelector<HTMLElement>('#loading')!;
const track = screen.querySelector<HTMLElement>('.track')!;
const text = screen.querySelector('p')!;
/** The page itself shows it when not even this file arrives: see index.html. */
const again = screen.querySelector('button')!;

/** Where the time goes, in small print. */
const corner = screen.querySelector<HTMLElement>('.timings')!;

/** After so many milliseconds the browser gets a moment to draw. More often would only be waiting: there are dozens of steps. */
const PATIENCE = 50;
let shown = 0;

/** The car drives in pieces of so many milliseconds, each as long as the transition in index.html. */
const PIECE = 500;
let piece = -PIECE,
  /** How far the work is, and the clock that sends the car there when its piece ends. */
  far = 0,
  next: ReturnType<typeof setTimeout> | undefined;
/** Never sends it somewhere else in the middle of a piece: Safari then jumps to and fro, because the page and the screen do not agree on where the car is. */
function drive(part: number) {
  far = part;
  const wait = piece + PIECE - performance.now();
  if (wait > 0 && part < 1) {
    next ??= setTimeout(() => drive(far), wait);
    return;
  }
  clearTimeout(next);
  next = undefined;
  piece = performance.now();
  track.style.transform = `translateX(${far * 100}%)`;
}

/** Shows the progress, and gives the browser a moment to draw it when the last one was long ago. */
export async function progress(part: number, message?: string) {
  drive(part);
  screen.setAttribute('aria-valuenow', String(Math.round(part * 100)));
  if (message) text.textContent = message;
  // The page may have lost its patience a moment too early.
  again.hidden = true;
  if (part < 1 && performance.now() - shown < PATIENCE) return;
  showTimes(corner);
  // Pages in the background get no frames, so do not wait for one there.
  await new Promise<void>((done) => {
    if (document.hidden) setTimeout(done);
    else requestAnimationFrame(() => setTimeout(done));
  });
  timings.done('Drawing this screen');
  shown = performance.now();
}
export function loaded() {
  showTimes(corner);
  screen.classList.add('done');
  setTimeout(() => screen.remove(), 500);
}
/** A part of the game could not be fetched. Every browser has its own words for it. */
export const didNotArrive = (error: unknown) =>
  error instanceof Error && /dynamically imported module|importing a module script/i.test(error.message);
/** False without 3D, for example after the graphics driver has crashed. */
export const canDraw = () => !!document.createElement('canvas').getContext('webgl2');
export function failed(error: unknown) {
  console.error(error);
  const gl = canDraw();
  text.textContent = didNotArrive(error)
    ? 'A part of the game did not arrive. Is the internet there?'
    : gl
      ? 'Something broke down.'
      : 'This browser cannot draw 3D (WebGL is off). Try the newest Chrome or Edge.';
  again.hidden = !gl;
  if (gl) again.focus();
  screen.setAttribute('role', 'alert');
  screen.querySelectorAll<HTMLElement>('.car, .car i').forEach((e) => {
    e.style.animation = 'none';
  });
}
