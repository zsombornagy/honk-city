import type { CarInput } from '../core/controls';
import { clamp, damp } from '../core/math';
import {
  ACTIONS,
  type Action,
  type Bindings,
  findPad,
  type PadFrame,
  readButton,
  readPedal,
  readSteer,
  readStick,
  standardBindings,
} from './bindings';

/** `left` and `right` move sliders; on everything else they are the same as `prev` and `next`. */
export type MenuKey = 'prev' | 'next' | 'left' | 'right' | 'ok' | 'back';
const KEY_ACTIONS: Record<string, Action> = {
  KeyE: 'shiftUp',
  KeyQ: 'shiftDown',
  KeyH: 'horn',
  KeyC: 'camera',
  KeyR: 'reset',
  KeyF: 'fix',
  Escape: 'menu',
  KeyM: 'menu',
};

/** Reads every connected device, giving two devices with the same name different numbers. */
export function readPads(): PadFrame[] {
  const count = new Map<string, number>(),
    out: PadFrame[] = [];
  for (const g of navigator.getGamepads?.() ?? []) {
    if (!g?.connected) continue;
    const n = count.get(g.id) ?? 0;
    count.set(g.id, n + 1);
    out.push({
      id: g.id,
      n,
      standard: g.mapping === 'standard',
      axes: [...g.axes],
      buttons: g.buttons.map((b) => (b.pressed ? Math.max(b.value, 0.51) : b.value)),
    });
  }
  return out;
}

/** Keyboard, touch, game controllers and the wheel, mixed into one set of controls. */
export class Input {
  bindings?: Bindings;
  /** Part of the wheel's travel that gives full steering. A T248 turns 900° in all, 0.35 is ±160°. */
  steerRange = 0.35;
  pads: PadFrame[] = [];
  /** Buttons on the screen of a phone. */
  readonly touch = { left: false, right: false, gas: false, brake: false };
  /** Set on a phone or tablet: there is no key to talk about. */
  byTouch = false;
  readonly pressed = new Set<Action>();
  menuKeys: MenuKey[] = [];
  /** Only those from the keyboard, for the screen where the buttons of the wheel are being learnt. */
  typedMenuKeys: MenuKey[] = [];
  onFirstKey: () => void = () => {};
  private keys = new Set<string>();
  private typed: string[] = [];
  private tapped: Action[] = [];
  private held = new Set<string>();
  private keySteer = 0;

  constructor() {
    addEventListener('keydown', (e) => {
      // A Mac does not tell when a key is let go while Cmd is down.
      if (e.key === 'Meta') this.keys.clear();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Enter as well: the browser would click the button that was used last.
      if (/^(Arrow|Space|Tab|Enter|NumpadEnter)/.test(e.code)) e.preventDefault();
      this.onFirstKey();
      if (!e.repeat) this.typed.push(e.code === 'Tab' && e.shiftKey ? 'ShiftTab' : e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => {
      if (e.key === 'Meta') this.keys.clear();
      this.keys.delete(e.code);
    });
    addEventListener('blur', () => this.keys.clear());
  }

  /** One press of a button on the screen. */
  tap(action: Action) {
    this.tapped.push(action);
  }
  get wheelConnected() {
    return !!this.bindings?.steer && !!findPad(this.pads, this.bindings.steer);
  }
  /** True while a gear stick decides the gear. */
  get hasStick() {
    return !!this.bindings && readStick(this.pads, this.bindings.gears) !== undefined;
  }

  poll(dt: number): CarInput {
    const pads = readPads();
    this.pads = pads;
    const sets: Bindings[] = [];
    if (this.bindings) sets.push(this.bindings);
    const used = new Set(
      this.bindings ? [this.bindings.steer, ...Object.values(this.bindings.gears)].map((b) => b?.id) : [],
    );
    for (const p of pads) if (p.standard && !used.has(p.id)) sets.push(standardBindings(p));

    const k = (...codes: string[]) => codes.some((c) => this.keys.has(c));
    const t = this.touch;
    const dir = Number(k('KeyD', 'ArrowRight') || t.right) - Number(k('KeyA', 'ArrowLeft') || t.left);
    this.keySteer = damp(this.keySteer, dir, dir === 0 ? 12 : 5, dt);
    const out: CarInput = {
      steer: Math.abs(this.keySteer) < 0.01 ? 0 : this.keySteer,
      gas: Number(k('KeyW', 'ArrowUp') || t.gas),
      brake: Number(k('KeyS', 'ArrowDown') || t.brake),
      clutch: Number(k('ShiftLeft', 'ShiftRight')),
      handbrake: k('Space'),
      shiftUp: false,
      shiftDown: false,
    };

    this.pressed.clear();
    this.menuKeys = [];
    for (const a of this.tapped) this.pressed.add(a);
    this.tapped = [];
    for (const code of this.typed) {
      const a = KEY_ACTIONS[code];
      if (a) this.pressed.add(a);
      if (/^(ArrowUp|KeyW|ShiftTab)$/.test(code)) this.menuKeys.push('prev');
      if (/^(ArrowDown|Tab|KeyS)$/.test(code)) this.menuKeys.push('next');
      if (/^(ArrowLeft|KeyA)$/.test(code)) this.menuKeys.push('left');
      if (/^(ArrowRight|KeyD)$/.test(code)) this.menuKeys.push('right');
      if (/^(Enter|NumpadEnter|Space)$/.test(code)) this.menuKeys.push('ok');
      if (code === 'Escape') this.menuKeys.push('back');
    }
    this.typed = [];
    this.typedMenuKeys = [...this.menuKeys];

    const now = new Set<string>();
    const edge = (id: string, down: boolean) => {
      if (down) now.add(id);
      return down && !this.held.has(id);
    };
    sets.forEach((b, i) => {
      const steer = readSteer(pads, b.steer, i === 0 && b === this.bindings ? this.steerRange : 1);
      if (Math.abs(steer) > Math.abs(out.steer)) out.steer = steer;
      out.gas = Math.max(out.gas, readPedal(pads, b.gas));
      out.brake = Math.max(out.brake, readPedal(pads, b.brake));
      out.clutch = Math.max(out.clutch, readPedal(pads, b.clutch));
      out.stick ??= readStick(pads, b.gears);
      out.handbrake ||= readButton(pads, b.actions.handbrake);
      for (const a of ACTIONS)
        if (edge(`${i}${a}`, readButton(pads, b.actions[a]))) {
          this.pressed.add(a);
          // In menus the paddles move and the horn chooses, so nobody has to let go of the wheel.
          if (a === 'shiftUp') this.menuKeys.push('next');
          if (a === 'shiftDown') this.menuKeys.push('prev');
          if (a === 'horn' || (a === 'handbrake' && b !== this.bindings)) this.menuKeys.push('ok');
          if (a === 'menu') this.menuKeys.push('back');
        }
    });
    for (const p of pads)
      if (p.standard) {
        const map: [number, MenuKey][] = [
          [12, 'prev'],
          [14, 'left'],
          [13, 'next'],
          [15, 'right'],
          [1, 'back'],
        ];
        for (const [b, key] of map) if (edge(`${p.id}${p.n}d${b}`, (p.buttons[b] ?? 0) > 0.5)) this.menuKeys.push(key);
      }
    this.held = now;
    out.shiftUp = this.pressed.has('shiftUp');
    out.shiftDown = this.pressed.has('shiftDown');
    out.steer = clamp(out.steer, -1, 1);
    return out;
  }
}
