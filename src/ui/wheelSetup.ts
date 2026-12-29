import {
  type Action,
  type Bindings,
  type ButtonBinding,
  ButtonDetector,
  emptyBindings,
  type PadFrame,
  PedalDetector,
  readButton,
  readPedal,
  readSteer,
  readStick,
  SteerDetector,
} from '../input/bindings';
import { button, h } from './dom';

type StepResult = 'waiting' | 'done';
interface Step {
  ask: string;
  hint: string;
  skip?: string;
  feed: (pads: PadFrame[], dt: number) => StepResult;
  progress?: () => number;
}

/**
 * Asks for one movement at a time and watches which number changes. Below the questions it shows
 * everything the browser receives, which is also the first test of an unknown wheel.
 */
export class WheelSetup {
  readonly root: HTMLElement;
  private ask = h('div');
  private live = h('div');
  private bindings: Bindings = emptyBindings();
  private steps: Step[] = [];
  private at = -1;
  private pads: PadFrame[] = [];
  private view = '';

  constructor(
    private current: Bindings | undefined,
    private range: () => number,
    private finish: (b: Bindings | undefined) => void,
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

  private pedal(name: 'gas' | 'brake' | 'clutch', ask: string, skip?: string): Step {
    let d: PedalDetector | undefined;
    const hint = 'All the way down, then let go.';
    const step: Step = {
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
        this.bindings[name] = hit;
        return 'done';
      },
    };
    return step;
  }
  private press(ask: string, hint: string, set: (b: ButtonBinding) => void, skip = 'Skip'): Step {
    const d = new ButtonDetector();
    return {
      ask,
      hint,
      skip,
      feed: (pads) => {
        const hit = d.feed(pads);
        if (!hit) return 'waiting';
        set(hit);
        return 'done';
      },
    };
  }
  private action = (a: Action, ask: string, hint = 'Press any free button.') =>
    this.press(ask, hint, (b) => {
      this.bindings.actions[a] = b;
    });

  private intro() {
    this.at = -1;
    this.ask.replaceChildren(
      h(
        'p',
        {},
        'Plug in the wheel and the gear stick, then press a button on each so the browser notices them. They appear below.',
      ),
      h(
        'div',
        { class: 'row' },
        button('Start setup', () => this.start(), 'main'),
        !!this.current && button('Test what I have', () => this.test(this.current!)),
        button('Copy details', () => void this.copy()),
      ),
    );
  }

  private start() {
    this.bindings = emptyBindings();
    const steer = new SteerDetector();
    this.steps = [
      {
        ask: '',
        hint: '',
        feed: (pads) => {
          const hit = steer.feed(pads);
          const text = steer.phase === 'left' ? '⬅️ Turn the wheel left' : '➡️ Now turn it right';
          if (this.steps[0].ask !== text) {
            this.steps[0].ask = text;
            this.steps[0].hint = 'About half a turn is enough.';
            this.draw();
          }
          if (!hit) return 'waiting';
          this.bindings.steer = hit;
          return 'done';
        },
      },
      this.pedal('gas', '🟢 Press the gas pedal'),
      this.pedal('brake', '🔴 Press the brake pedal'),
      this.pedal('clutch', '🟡 Press the clutch pedal (on the left)', 'I have no clutch'),
      ...[1, 2, 3, 4, 5, 6, 'R'].map((g) =>
        this.press(
          g === 'R' ? '🕹️ Put the stick in reverse' : `🕹️ Put the gear stick in gear ${g}`,
          g === 1
            ? 'Skip this if the stick only moves forwards and backwards.'
            : g === 'R'
              ? 'On some sticks you push it down first.'
              : 'Go through neutral.',
          (b) => {
            this.bindings.gears[String(g)] = b;
          },
          g === 1 ? 'No gear stick' : 'Skip',
        ),
      ),
      this.action('shiftUp', '⬆️ Gear up', 'Pull the right paddle behind the wheel.'),
      this.action('shiftDown', '⬇️ Gear down', 'Pull the left paddle behind the wheel.'),
      this.action('horn', '📯 Choose a button for the horn', 'It also chooses things in menus.'),
      this.action('handbrake', '🅿️ Choose a button for the handbrake'),
      this.action('camera', '🎥 Choose a button for the camera'),
      this.action('reset', '🛟 Choose a button for "back to the road"'),
      this.action('fix', '🔧 Choose a button to fix the car', 'For after a crash.'),
      this.action('menu', '☰ Choose a button for the menu'),
    ];
    this.at = 0;
    this.draw();
  }

  private next(skipped = false) {
    // Without a first gear there is no H-pattern stick: go straight to the paddles.
    if (skipped && this.at === 4) this.at = 10;
    this.at++;
    if (this.at >= this.steps.length) this.test(this.bindings);
    else this.draw();
  }

  private draw() {
    const s = this.steps[this.at];
    const fill = h('i', { style: 'width:0' });
    this.ask.replaceChildren(
      h(
        'div',
        { class: 'steps' },
        ...this.steps.map((_, i) => h('i', { class: i < this.at ? 'ok' : i === this.at ? 'now' : '' })),
      ),
      h('div', { class: 'ask' }, s.ask),
      h('p', {}, s.hint),
      s.progress ? h('div', { class: 'bar', id: 'pedal-progress' }, fill) : '',
      h(
        'div',
        { class: 'row', style: 'margin-top:12px' },
        !!s.skip && button(s.skip, () => this.next(true)),
        button('Start again', () => this.intro()),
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

  update(pads: PadFrame[], dt: number) {
    this.pads = pads;
    if (this.at >= 0 && this.steps[this.at].feed(pads, dt) === 'done') this.next();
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
