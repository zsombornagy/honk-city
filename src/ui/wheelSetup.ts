import {
  type Action,
  type AnyBinding,
  type Bindings,
  ButtonDetector,
  emptyBindings,
  type PadFrame,
  PedalDetector,
  type PressBinding,
  readButton,
  readPedal,
  readSteer,
  readStick,
  STICK_GEARS,
  SteerDetector,
  same,
} from '../input/bindings';
import type { Heard, Learner } from './buttonSetup';
import { button, h } from './dom';

type StepResult = 'waiting' | 'done';
interface Step {
  /** What it is called in the list of all controls. */
  name: string;
  /** The numbers that this control has now. */
  now: (b: Bindings) => AnyBinding | undefined;
  /** Forgets them. */
  clear: (b: Bindings) => void;
  ask: string;
  hint: string;
  skip?: string;
  feed: (pads: PadFrame[], dt: number) => StepResult;
  progress?: () => number;
  /** Works in menus only, so it may share a button with something for driving. The long setup does not ask for it. */
  inMenus?: boolean;
}

const IN_MENUS = 'It may be one that does something else while you drive.';

/**
 * In the words of the picture below, where every button and slider has its number. Every device counts from 0, so with
 * more than one of them it also says whose number that is.
 */
export function where(b: AnyBinding | undefined, all: Bindings): string {
  if (!b) return 'nothing';
  const number =
    !('kind' in b) || b.kind === 'axis' ? `slider ${b.index}` : b.kind === 'hat' ? 'cross' : `button ${b.index}`;
  return `${number}${deviceOf(b, all)}`;
}
function deviceOf(b: AnyBinding, { steer, gas, brake, clutch, gears, actions }: Bindings) {
  const key = ({ id, n }: AnyBinding) => `${id} ${n}`,
    used = [steer, gas, brake, clutch, ...Object.values(gears), ...Object.values(actions)].filter((o) => !!o).map(key);
  if (new Set([...used, key(b)]).size < 2) return '';
  if (steer && key(steer) === key(b)) return ' of the wheel';
  if (Object.values(gears).some((o) => o && key(o) === key(b))) return ' of the gear stick';
  return [gas, brake, clutch].some((o) => o && key(o) === key(b)) ? ' of the pedals' : ' of another device';
}
function active(pads: PadFrame[], b: AnyBinding | undefined): boolean {
  if (!b) return false;
  if (!('kind' in b)) return Math.abs(readSteer(pads, b)) > 0.05;
  return b.kind === 'hat' ? readButton(pads, b) : readPedal(pads, b) > 0.3;
}

/**
 * Asks for one movement at a time and watches which number changes. Below the questions it shows
 * everything the browser receives, which is also the first test of an unknown wheel.
 */
export class WheelSetup implements Learner {
  readonly root: HTMLElement;
  /** A button of the wheel is an answer here. */
  readonly movedBy = 'keys';
  back() {
    this.finish(undefined);
  }
  private ask = h('div');
  private live = h('div');
  private bindings: Bindings = emptyBindings();
  private steps: Step[] = [];
  private at = -1;
  private pads: PadFrame[] = [];
  private view = '';
  /** The controls as they were, while only one of them is asked for. */
  private before?: Bindings;
  /** Buttons in the list of all controls. */
  private rows: { row: HTMLElement; step: Step }[] = [];

  constructor(
    private current: Bindings | undefined,
    private range: () => number,
    private finish: (b: Bindings | undefined) => void,
    /** Saves a change and stays here. */
    private keep: (b: Bindings) => void,
  ) {
    this.root = h(
      'div',
      { class: 'screen' },
      h(
        'div',
        { class: 'panel' },
        h(
          'div',
          { class: 'row', style: 'justify-content:space-between' },
          h('h2', {}, 'Steering wheel'),
          button('Close', () => this.finish(undefined)),
        ),
        this.ask,
        h('h3', {}, 'What the browser sees'),
        this.live,
      ),
    );
    this.intro();
  }

  private taken() {
    const b = this.bindings;
    return [b.steer, b.gas, b.brake, b.clutch].flatMap((x) => (x && !('kind' in x && x.kind === 'button') ? [x] : []));
  }

  private pedal(id: 'gas' | 'brake' | 'clutch', name: string, ask: string, skip?: string): Step {
    let d: PedalDetector | undefined;
    const hint = 'All the way down, then let go.';
    const step: Step = {
      name,
      now: (b) => b[id],
      clear: (b) => {
        delete b[id];
      },
      ask,
      hint,
      skip,
      progress: () => d?.progress ?? 0,
      feed: (pads, dt) => {
        d ??= new PedalDetector(this.taken());
        const hit = d.feed(pads, dt);
        const now = d.unsure ? '🦶 Take your foot off for a moment.' : hint;
        if (step.hint !== now) {
          step.hint = now;
          this.draw();
        }
        if (!hit) return 'waiting';
        this.bindings[id] = hit;
        return 'done';
      },
    };
    return step;
  }
  private press(
    name: string,
    ask: string,
    hint: string,
    all: (b: Bindings) => Partial<Record<string, PressBinding>>,
    id: string,
    skip = 'Skip',
  ): Step {
    const d = new ButtonDetector();
    return {
      name,
      now: (b) => all(b)[id],
      clear: (b) => {
        delete all(b)[id];
      },
      ask,
      hint,
      skip,
      feed: (pads) => {
        const hit = d.feed(pads);
        if (!hit) return 'waiting';
        all(this.bindings)[id] = hit;
        return 'done';
      },
    };
  }
  private action = (a: Action, name: string, ask: string, hint = 'Press any free button.') =>
    this.press(name, ask, hint, (b) => b.actions, a);
  private gear = (g: string) =>
    this.press(
      g === 'R' ? 'Reverse' : `Gear ${g}`,
      g === 'R' ? '🕹️ Put the stick in reverse' : `🕹️ Put the gear stick in gear ${g}`,
      g === '1'
        ? 'Skip this if the stick only moves forwards and backwards.'
        : g === 'R'
          ? 'On some sticks you push it down first.'
          : 'Go through neutral.',
      (b) => b.gears,
      g,
      g === '1' ? 'No gear stick' : 'Skip',
    );

  private steer(): Step {
    const d = new SteerDetector();
    const step: Step = {
      name: 'Steering',
      now: (b) => b.steer,
      clear: (b) => {
        delete b.steer;
      },
      ask: '⬅️ Turn the wheel left',
      hint: 'About half a turn is enough.',
      feed: (pads) => {
        const hit = d.feed(pads);
        if (d.phase === 'right' && !step.ask.startsWith('➡️')) {
          step.ask = '➡️ Now turn it right';
          this.draw();
        }
        if (!hit) return 'waiting';
        this.bindings.steer = hit;
        return 'done';
      },
    };
    return step;
  }

  private makeSteps(): Step[] {
    return [
      this.steer(),
      this.pedal('gas', 'Gas', '🟢 Press the gas pedal'),
      this.pedal('brake', 'Brake', '🔴 Press the brake pedal'),
      this.pedal('clutch', 'Clutch', '🟡 Press the clutch pedal (on the left)', 'I have no clutch'),
      ...STICK_GEARS.map(this.gear),
      this.action('shiftUp', 'Gear up', '⬆️ Gear up', 'Pull the right paddle behind the wheel.'),
      this.action('shiftDown', 'Gear down', '⬇️ Gear down', 'Pull the left paddle behind the wheel.'),
      this.action('horn', 'Horn', '📯 Choose a button for the horn', 'It also chooses things in menus.'),
      this.action('handbrake', 'Handbrake', '🅿️ Choose a button for the handbrake'),
      this.action('camera', 'Camera', '🎥 Choose a button for the camera'),
      this.action('reset', 'Back to the road', '🛟 Choose a button for "back to the road"'),
      this.action('fix', 'Fix the car', '🔧 Choose a button to fix the car', 'For after a crash.'),
      this.action('menu', 'Menu', '☰ Choose a button for the menu'),
      this.action('map', 'Map', '🗺️ Choose a button for the map', 'It opens the map while you drive.'),
      this.action('lookLeft', 'Look left', '👈 Choose a button to look left', 'The little cross is good for this.'),
      this.action('lookRight', 'Look right', '👉 Choose a button to look right', 'The little cross is good for this.'),
      this.action('lookBack', 'Look back', '👇 Choose a button to look back'),
      ...[
        this.action('menuUp', 'Menu: up', '🔼 Choose a button for up in menus', IN_MENUS),
        this.action('menuDown', 'Menu: down', '🔽 Choose a button for down in menus', IN_MENUS),
        this.action('menuOk', 'Menu: choose', '✅ Choose a button that says yes in menus', IN_MENUS),
      ].map((step) => ({ ...step, inMenus: true })),
    ];
  }

  private intro() {
    this.at = -1;
    this.before = undefined;
    this.ask.replaceChildren(
      h(
        'p',
        {},
        'Plug in the wheel and the gear stick, then press a button on each so the browser notices them. They appear below.',
      ),
      h(
        'div',
        { class: 'row' },
        !!this.current && button('Change one thing', () => this.list(), 'main'),
        button('Start setup', () => this.start(), this.current ? '' : 'main'),
        !!this.current && button('Test what I have', () => this.test(this.current!)),
        button('Copy details', () => void this.copy()),
      ),
    );
  }

  private start() {
    this.bindings = emptyBindings();
    this.before = undefined;
    this.steps = this.makeSteps().filter((s) => !s.inMenus);
    this.at = 0;
    this.draw();
  }

  private next(skipped = false) {
    if (this.before) {
      this.changed();
      return;
    }
    // Without a first gear there is no H-pattern stick: go straight to the paddles.
    if (skipped && this.steps[this.at].name === 'Gear 1') this.at += STICK_GEARS.length - 1;
    this.at++;
    if (this.at >= this.steps.length) this.test(this.bindings);
    else this.draw();
  }

  // ---- One thing only ---------------------------------------------------------------------------

  /** Every control and what it is now. Pressing something on the wheel shows which one it belongs to. */
  private list(
    note = 'Choose what you want to change. Whatever you press on the wheel lights up here.',
    from?: number,
  ) {
    this.at = -3;
    this.before = undefined;
    this.bindings = structuredClone(this.current ?? emptyBindings());
    this.steps = this.makeSteps();
    this.rows = this.steps.map((step, i) => ({
      step,
      row: button(`${step.name}: ${where(step.now(this.bindings), this.bindings)}`, () => this.only(i)),
    }));
    this.ask.replaceChildren(
      h('p', { id: 'note' }, note),
      h('div', { class: 'row controls' }, ...this.rows.map((r) => r.row)),
      h(
        'div',
        { class: 'row', style: 'margin-top:12px' },
        button('Done', () => this.finish(undefined), 'main'),
        button('Test what I have', () => this.test(this.bindings)),
      ),
    );
    if (from !== undefined) this.rows[from].row.focus();
  }
  private only(i: number) {
    this.before = structuredClone(this.bindings);
    // Its own slider or button is free again.
    this.steps[i].clear(this.bindings);
    this.at = i;
    this.draw();
    // Not on the button that deletes it: whoever presses Enter twice would lose the control.
    this.ask.querySelector('button')?.focus();
  }
  /** A new answer for one control. The same button cannot do two things, so another control may lose it. */
  private changed() {
    const step = this.steps[this.at],
      now = step.now(this.bindings);
    const lost = this.steps.filter(
      (s) => s !== step && s.inMenus === step.inMenus && now && same(now, s.now(this.bindings)),
    );
    for (const s of lost) s.clear(this.bindings);
    this.save();
    const without = lost.length ? ` ${lost.map((s) => s.name).join(' and ')} had it before and needs a new one.` : '';
    this.list(`✅ ${step.name}: ${where(now, this.bindings)}.${without}`, this.at);
  }
  private save() {
    this.current = this.bindings;
    this.keep(structuredClone(this.bindings));
  }

  private draw() {
    const s = this.steps[this.at];
    const fill = h('i', { style: 'width:0' });
    this.ask.replaceChildren(
      h(
        'div',
        { class: `steps${this.before ? ' hidden' : ''}` },
        ...this.steps.map((_, i) => h('i', { class: i < this.at ? 'ok' : i === this.at ? 'now' : '' })),
      ),
      h('div', { class: 'ask' }, s.ask),
      h('p', {}, s.hint),
      s.progress ? h('div', { class: 'bar', id: 'pedal-progress' }, fill) : '',
      h(
        'div',
        { class: 'row', style: 'margin-top:12px' },
        ...(this.before
          ? [
              button('Leave it as it was', () => this.list(undefined, this.at)),
              !!s.skip &&
                button('Use nothing for this', () => {
                  this.save();
                  this.list(undefined, this.at);
                }),
            ]
          : [!!s.skip && button(s.skip, () => this.next(true)), button('Start again', () => this.intro())]),
      ),
    );
  }

  private test(b: Bindings) {
    this.at = -2;
    this.bindings = b;
    this.ask.replaceChildren(
      h('div', { class: 'ask' }, '🎉 Try it!'),
      h('p', { id: 'try' }, ''),
      h(
        'div',
        { class: 'row' },
        button('It works, save it', () => this.finish(b), 'main'),
        button('Start again', () => this.start()),
        button('Copy details', () => void this.copy()),
      ),
    );
  }

  private async copy() {
    const text = JSON.stringify(
      { browser: navigator.userAgent, pads: this.pads, bindings: this.at === -2 ? this.bindings : this.current },
      null,
      1,
    );
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      prompt('Copy this text:', text);
    }
  }

  update({ pads }: Heard, dt: number) {
    this.pads = pads;
    if (this.at >= 0 && this.steps[this.at].feed(pads, dt) === 'done') this.next();
    if (this.at === -3)
      for (const { row, step } of this.rows) row.classList.toggle('lit', active(pads, step.now(this.bindings)));
    const bar = this.ask.querySelector<HTMLElement>('#pedal-progress i');
    if (bar && this.at >= 0) bar.style.width = `${(this.steps[this.at].progress?.() ?? 0) * 100}%`;
    const text = this.ask.querySelector('#try');
    if (text) {
      const b = this.bindings,
        pct = (v: number) => `${Math.round(v * 100)}%`,
        stick = readStick(pads, b.gears),
        steer = readSteer(pads, b.steer, this.range());
      const actions = (Object.keys(b.actions) as Action[]).filter((a) => readButton(pads, b.actions[a]));
      text.textContent = [
        `Steering ${steer < 0 ? 'left' : steer > 0 ? 'right' : 'middle'} ${pct(Math.abs(steer))}`,
        `gas ${pct(readPedal(pads, b.gas))}`,
        `brake ${pct(readPedal(pads, b.brake))}`,
        b.clutch && `clutch ${pct(readPedal(pads, b.clutch))}`,
        stick !== undefined && `gear ${stick < 0 ? 'R' : stick || 'N'}`,
        ...actions,
      ]
        .filter(Boolean)
        .join(' · ');
    }
    this.drawLive();
  }

  private drawLive() {
    // Rebuild only when a device comes or goes, otherwise just move the markers.
    const view = this.pads.map((p) => `${p.id}${p.axes.length}/${p.buttons.length}`).join('|') || 'none';
    if (view !== this.view) {
      this.view = view;
      this.live.replaceChildren(
        ...(this.pads.length
          ? this.pads.map((p) =>
              h(
                'div',
                { class: 'pad' },
                h('b', {}, p.id),
                h(
                  'div',
                  { class: 'axes' },
                  ...p.axes.map((_, i) => h('div', { class: 'axis' }, String(i), h('div', {}, h('i')))),
                ),
                h('div', { class: 'dots' }, ...p.buttons.map((_, i) => h('i', {}, String(i)))),
              ),
            )
          : [h('p', {}, 'Nothing yet. Press a button on the wheel. On a PC, use Chrome or Edge.')]),
      );
    }
    this.live.querySelectorAll('.pad').forEach((el, i) => {
      const p = this.pads[i];
      el.querySelectorAll<HTMLElement>('.axis i').forEach((m, j) => {
        m.style.left = `${Math.max(0, Math.min(100, (p.axes[j] + 1) * 50))}%`;
      });
      el.querySelectorAll('.dots i').forEach((m, j) => m.classList.toggle('on', p.buttons[j] > 0.5));
    });
  }
}
