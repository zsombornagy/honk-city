import { clamp } from '../core/math';
import type { MenuKey } from '../input/input';
import { otherRow } from './rows';

/** How far the pin goes over the map with each press of a key, and in a second with the wheel turned all the way. */
export const PIN_STEP = 0.02,
  PIN_SPEED = 0.5;

/** What a button is called, without what it is waiting for. */
const nameOf = (item?: HTMLElement) => item?.dataset.name ?? item?.textContent;

/** One screen at a time over the game, and the way through it with a mouse, the arrow keys, a controller or the buttons of a wheel. It knows nothing of what is on a screen. */
export class Menu {
  protected el?: HTMLElement;
  protected focus = 0;
  /** Where on the screen the last step to the side ended: up and down keep to that column. */
  private column?: number;
  /** The paddles move the selected slider. */
  private holding = false;
  /** Until then keys do nothing: somebody who honks while a question comes up has not answered it. */
  protected deafUntil = 0;
  /** The question of another player is on the screen. */
  asking = false;
  private onBack?: () => void;
  /** While a pin is moved over the map, everything else has to wait. */
  protected aiming?: { key(k: MenuKey): void; move(right: number, down: number): void; middle?: number };
  /** On the map: takes the pin into the hand, if it is not there yet. */
  protected takePin?: () => void;
  constructor(private readonly ui: HTMLElement) {}

  get open() {
    return !!this.el;
  }

  /** `focus` is what is selected at first: the number of a button, or the first one that is found inside of something. */
  show(el: HTMLElement, onBack?: () => void, focus: number | string = 0) {
    this.close();
    this.el = el;
    this.onBack = onBack;
    this.column = undefined;
    this.ui.append(el);
    this.focus =
      typeof focus === 'number' ? focus : this.items().findIndex((item) => item.matches(`${focus}, ${focus} *`));
    // Enter and the horn choose it, so it has to be in sight. The first one is, and the top of the screen should stay.
    this.mark(this.focus > 0);
    // A click chooses as well.
    el.addEventListener('focusin', (e) => {
      const at = this.items().indexOf(e.target as HTMLElement);
      if (at < 0 || at === this.focus) return;
      this.focus = at;
      this.column = undefined;
      this.holding = false;
      this.mark(false);
    });
  }
  /** A controller was plugged in or is gone, and the screen speaks of it. */
  devicesChanged?: () => void;
  /** Somebody has come or left, or there is something to say about it. */
  togetherChanged?: () => void;
  close() {
    this.asking = false;
    this.devicesChanged = this.togetherChanged = undefined;
    this.el?.remove();
    this.el = undefined;
    this.aiming = this.takePin = undefined;
    this.holding = false;
  }

  protected items() {
    const all = this.el?.querySelectorAll<HTMLElement>('button:not(:disabled), input[type=range], a[href]') ?? [];
    // What nobody can see, nobody can choose.
    return [...all].filter((e) => !e.closest('.hidden'));
  }
  protected mark(scroll = true) {
    const items = this.items();
    this.focus = Math.max(0, Math.min(items.length - 1, this.focus));
    items.forEach((e, i) => {
      e.classList.toggle('focus', i === this.focus);
      e.classList.toggle('holding', i === this.focus && this.holding);
    });
    // The browser and screen readers have to know as well.
    items[this.focus]?.focus({ preventScroll: true });
    if (scroll) items[this.focus]?.scrollIntoView({ block: 'nearest' });
  }
  /** The buttons on a screen have changed. */
  refresh() {
    this.mark(false);
  }
  /** The wheel and the pedals move the pin: see `Input.aim`. */
  point({ x, y }: { x: number; y: number }, dt: number) {
    const { aiming } = this;
    if (!aiming || !dt) return;
    // A wheel does not come back to the middle by itself, so it counts from where it stood when this began.
    aiming.middle ??= x;
    const [right, down] = [x - aiming.middle, y].map((v) => (Math.abs(v) < 0.08 ? 0 : clamp(v, -1, 1)));
    if (right || down) aiming.move(right * PIN_SPEED * dt, down * PIN_SPEED * dt);
  }
  /** The stick of a controller moves the pin at once, without pressing anything first. A small push moves it slowly, for a small place. */
  pointWithStick({ x, y }: { x: number; y: number }, dt: number) {
    const far = Math.hypot(x, y);
    if (far < 0.2 || !dt) return;
    this.takePin?.();
    const fast = PIN_SPEED * 0.8 * far * dt;
    this.aiming?.move(x * fast, y * fast);
  }
  key(k: MenuKey) {
    if (performance.now() < this.deafUntil) return;
    if (this.aiming) {
      this.aiming.key(k);
      return;
    }
    const items = this.items(),
      item = items[this.focus],
      back = k === 'prev' || k === 'left' || k === 'up';
    if (item instanceof HTMLInputElement && k !== 'back') {
      // Paddles cannot say left and right, so the horn takes hold of a slider and lets it go again.
      if (k === 'ok') this.holding = !this.holding;
      else if (this.holding || k === 'left' || k === 'right') this.slide(item, back ? -1 : 1);
      if (k === 'ok' || this.holding || k === 'left' || k === 'right') {
        this.mark();
        return;
      }
    }
    if (k === 'back') this.onBack?.();
    else if (k === 'ok') item?.click();
    else if (item && (k === 'up' || k === 'down')) {
      const boxes = this.placesOf(items),
        { left, right } = boxes[this.focus];
      this.column ??= (left + right) / 2;
      this.focus = otherRow(boxes, this.focus, back ? -1 : 1, this.column);
      this.moved();
    } else if (items.length) {
      this.focus = (this.focus + (back ? items.length - 1 : 1)) % items.length;
      this.column = undefined;
      this.moved();
    }
  }
  /** Keys have selected something else. */
  private moved() {
    this.mark();
    // The heading is always in sight, so going to its button would not move the rest. Without a mouse nothing else leads to the top.
    const head = this.items()[this.focus]?.closest('.row:first-child'),
      list = head?.parentElement;
    if (list?.matches('.panel, .places')) list.scrollTop = 0;
  }
  /** Where everything is when nothing is scrolled. The heading stays in sight while the rest moves below it, but it belongs above the first row and not in between. */
  private placesOf(items: readonly HTMLElement[]) {
    return items.map((e) => {
      const { left, right, top, bottom } = e.getBoundingClientRect(),
        list = e.closest('.row:first-child')?.parentElement,
        up = list?.matches('.panel, .places') ? list.scrollTop : 0;
      return { left, right, top: top - up, bottom: bottom - up };
    });
  }
  private slide(slider: HTMLInputElement, steps: number) {
    slider.value = String(Number(slider.value) + (steps * (Number(slider.max) - Number(slider.min))) / 10);
    slider.dispatchEvent(new Event('input'));
  }

  /**
   * What one can press changes while one looks at it. The same thing has to stay selected, or somebody closes the room who wanted to race.
   */
  protected keepUp(drawAgain: () => void) {
    this.togetherChanged = () => {
      const panel = () => this.el?.querySelector('.panel'),
        name = nameOf(this.items()[this.focus]),
        down = panel()?.scrollTop ?? 0;
      drawAgain();
      // The new screen begins at its top, and what is selected may be further down. Nobody should press what they do not see.
      panel()?.scrollTo(0, down);
      const same = this.items().findIndex((item) => nameOf(item) === name);
      if (same >= 0) this.focus = same;
      this.mark();
    };
  }
}
