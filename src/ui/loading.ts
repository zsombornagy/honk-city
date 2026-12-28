/** The loading screen from index.html: a little car that drives as far as the work has come. */
const screen = document.querySelector<HTMLElement>('#loading')!;
const track = screen.querySelector<HTMLElement>('.track')!;
const text = screen.querySelector('p')!;

/** Shows the progress and gives the browser a moment to draw it. */
export async function progress(part: number, message?: string) {
  track.style.transform = `translateX(${part * 100}%)`;
  screen.setAttribute('aria-valuenow', String(Math.round(part * 100)));
  if (message) text.textContent = message;
  // Pages in the background get no frames, so do not wait for one there.
  await new Promise<void>((done) => {
    if (document.hidden) setTimeout(done);
    else requestAnimationFrame(() => setTimeout(done));
  });
}
export function loaded() {
  screen.classList.add('done');
  setTimeout(() => screen.remove(), 500);
}
export function failed(error: unknown) {
  console.error(error);
  const gl = document.createElement('canvas').getContext('webgl2');
  text.textContent = gl
    ? 'Something broke down. Please reload the page.'
    : 'This browser cannot draw 3D (WebGL is off). Try the newest Chrome or Edge.';
  screen.setAttribute('role', 'alert');
  screen.querySelectorAll<HTMLElement>('.car, .car i').forEach((e) => {
    e.style.animation = 'none';
  });
}
