import type { CarInput } from '../core/controls';
import { clamp, damp } from '../core/math';
import {
  ACTIONS,
  type Action,
  type Bindings,
  CrossFinder,
  type Direction,
  findPad,
  type PadFrame,
  readButton,
  readPedal,
  readSteer,
  readStick,
  same,
} from './bindings';
import { chosen } from './choices';
import { BUTTONS, type ButtonChoices, controllerButton, inUse, standardBindings, stickSteer } from './controller';
import { isFree, KEYS, type KeyChoices, type KeyUse, keyName, keyOf, type Layout } from './keys';

/**
 * `up` and `down` go to another row. `prev` and `next` go through all buttons one after the other, for paddles and wheels with only two
 * buttons to spare. `left` and `right` do the same, and move sliders.
 */
export type MenuKey = 'prev' | 'next' | Direction | 'ok' | 'back';
/** What the buttons of a wheel or controller do in a menu, so nobody has to let go of the wheel. */
const MENU_ACTIONS: Partial<Record<Action, MenuKey>> = {
  menuUp: 'prev',
  menuDown: 'next',
  menuOk: 'ok',
  shiftDown: 'prev',
  shiftUp: 'next',
  lookLeft: 'left',
  lookRight: 'right',
  horn: 'ok',
  menu: 'back',
};
/**
 * A controller has the same buttons for menus always, whatever they were changed to do while driving: somebody who has mixed them all up
 * still has to find the way to put them right.
 */
const CONTROLLER_MENU: Record<number, MenuKey> = {
  0: 'ok',
  1: 'back',
  2: 'ok',
  4: 'prev',
  5: 'next',
  9: 'back',
  12: 'up',
  13: 'down',
  14: 'left',
  15: 'right',
};
/** The same for the keyboard, whatever the keys do on the road. */
const MENU_TYPED: Record<string, MenuKey> = {
  ShiftTab: 'prev',
  Tab: 'next',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Enter: 'ok',
  NumpadEnter: 'ok',
  Space: 'ok',
  Escape: 'back',
};
/** These also work on a wheel that calls itself a controller. */
const CROSS_AND_BACK = [1, 12, 13, 14, 15];
const MENU_BUTTONS: Action[] = ['menuUp', 'menuDown', 'menuOk'];
const isAction = (use: string): use is Action => (ACTIONS as readonly string[]).includes(use);
const CROSS_MOVES: Direction[] = ['up', 'right', 'down', 'left'];
/** A button that is held moves on by itself: after so many seconds, and then every so many. */
const REPEAT_AFTER = 0.45,
  REPEAT = 0.12;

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
      buttons: g.buttons.map((b, i) => {
        // The triggers of a controller are pedals: pulled a little is a little gas.
        const trigger = g.mapping === 'standard' && (i === 6 || i === 7) && b.value > 0;
        return b.pressed && !trigger ? Math.max(b.value, 0.51) : b.value;
      }),
    });
  }
  return out;
}

/** Of two hands on the same thing the one that pushes more. */
const stronger = (a = 0, b = 0) => (Math.abs(b) > Math.abs(a) ? b : a);

/** Keyboard, touch, game controllers and the wheel, mixed into one set of controls. */
export class Input {
  bindings?: Bindings;
  /** Part of the wheel's travel that gives full steering. A T248 turns 900° in all, 0.35 is ±160°. */
  steerRange = 0.35;
  pads: PadFrame[] = [];
  /** Buttons on the screen of a phone. */
  readonly touch = { left: false, right: false, gas: false, brake: false, horn: false };
  /** Set on a phone or tablet: there is no key to talk about. */
  byTouch = false;
  /** Only the buttons on the screen are in use, and there is none for gears. A key or a wheel changes that. */
  fingers = false;
  /**
   * Looking around: `turn` is -1 for left and 1 for right, `lift` 1 for down, and `x` and `y` are how far the picture
   * was dragged since the last frame, in pixels.
   */
  readonly look = { turn: 0, lift: 0, back: false, held: false, x: 0, y: 0 };
  /** The game controller, as long as nobody takes something else into the hands. For the names of the buttons. */
  controller?: string;
  /** Shakes the controller, if the player likes that. */
  shakes = true;
  private drag = { held: false, x: 0, y: 0 };
  /** The mouse or finger that drags, and where it was. Other fingers may be on the gas meanwhile. */
  private dragger = { id: -1, x: 0, y: 0 };
  readonly pressed = new Set<Action>();
  menuKeys: MenuKey[] = [];
  /** The keys that went down in this frame, for the screen where they are chosen. */
  typedKeys: string[] = [];
  /** Only those from the keyboard, for the screen where the buttons of the wheel are being learnt. */
  typedMenuKeys: MenuKey[] = [];
  onFirstKey: () => void = () => {};
  /** The next key is an answer: which one shall it be? Then the browser must not do anything with it. */
  learning = false;
  /** What the player has changed about the keys, and about the buttons of every controller. */
  private keyMap = chosen(KEYS, {});
  set keyChoices(changed: KeyChoices) {
    this.keyMap = chosen(KEYS, changed);
  }
  buttonChoices: ButtonChoices = {};
  private layout?: Layout;
  private keys = new Set<string>();
  private typed: string[] = [];
  private tapped: Action[] = [];
  private held = new Set<string>();
  /** Seconds that each direction of the menu has been held. */
  private readonly menuHeld = new Map<MenuKey, number>();
  private readonly cross = new CrossFinder();
  /**
   * Wheel and pedals as a hand on the map, right and down. 1 is as far as for full steering, but the wheel can go on
   * from there: only how far it is from where it stood counts.
   */
  readonly aim = { x: 0, y: 0 };
  /** The right stick of a controller: on the map it moves the pin. */
  readonly pinStick = { x: 0, y: 0 };
  /** The player sits in a plane: then sticks, triggers and a few keys mean something else. */
  pilot = false;
  private keySteer = 0;
  /** Where the wheel, pedals and stick were when they last moved. */
  private ownWas?: number[];

  constructor() {
    // Only some browsers know what is printed on the keys. Without it the names are those of an American keyboard.
    const { keyboard } = navigator as Navigator & { keyboard?: { getLayoutMap?(): Promise<Layout> } };
    void keyboard?.getLayoutMap?.().then(
      (layout) => {
        this.layout = layout;
      },
      () => {},
    );
    addEventListener('keydown', (e) => {
      // A Mac does not tell when a key is let go while Cmd is down.
      if (e.key === 'Meta') this.keys.clear();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Enter as well: the browser would click the button that was used last.
      // And some browsers search in the page after a key like "/".
      if (
        /^(Arrow|Space|Tab|Enter|NumpadEnter)/.test(e.code) ||
        this.usesOf(e.code).length ||
        (this.learning && isFree(e.code))
      )
        e.preventDefault();
      this.onFirstKey();
      if (!e.repeat) this.typed.push(e.code === 'Tab' && e.shiftKey ? 'ShiftTab' : e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => {
      if (e.key === 'Meta') this.keys.clear();
      this.keys.delete(e.code);
    });
    addEventListener('blur', () => {
      this.keys.clear();
      this.typed = [];
      this.drag.held = false;
    });
    // Mouse or finger on the world itself, not on a button
    addEventListener('pointerdown', (e) => {
      const { target } = e;
      if (!(target instanceof HTMLCanvasElement) || target.closest?.('#ui') || e.button !== 0 || this.drag.held) return;
      this.drag.held = true;
      this.dragger = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    addEventListener('pointermove', (e) => {
      const { drag, dragger } = this;
      if (!drag.held || e.pointerId !== dragger.id) return;
      drag.x += e.clientX - dragger.x;
      drag.y += e.clientY - dragger.y;
      dragger.x = e.clientX;
      dragger.y = e.clientY;
    });
    for (const end of ['pointerup', 'pointercancel'] as const)
      addEventListener(end, (e) => {
        if (e.pointerId === this.dragger.id) this.drag.held = false;
      });
  }

  /** What is printed on the button of the controller, if one is in use. */
  controllerButton(action: Action) {
    return this.controller === undefined ? undefined : controllerButton(this.controller, action, this.buttonChoices);
  }
  /** What is printed on the key for something. */
  keyName(use: KeyUse) {
    return keyName(this.keyMap[use], this.layout);
  }
  /** Where somebody finds the way out of the plane or the train, in the words of what they hold. */
  get wayOut(): string {
    return this.controllerButton('reset') ?? (this.fingers ? '☰' : `the ${this.keyName('reset')} key`);
  }
  nameOf(code: string) {
    return keyName(code, this.layout);
  }
  isHeld(code: string) {
    return [...this.keys].some((k) => keyOf(k) === code);
  }
  /** A key for this is held. */
  isDown(use: KeyUse) {
    const code = this.keyMap[use];
    return !!code && this.isHeld(code);
  }
  private usesOf(code: string) {
    return (Object.keys(this.keyMap) as KeyUse[]).filter((use) => this.keyMap[use] === keyOf(code));
  }
  /** `strong` is a deep shake and `weak` a fine one, 0 to 1. Not every browser and controller can do it. */
  rumble(strong: number, weak: number, seconds: number) {
    if (!this.shakes || this.controller === undefined) return;
    for (const g of navigator.getGamepads?.() ?? []) {
      if (!g?.connected || g.id !== this.controller || g.mapping !== 'standard') continue;
      const how = {
        duration: seconds * 1000,
        strongMagnitude: clamp(strong, 0, 1),
        weakMagnitude: clamp(weak, 0, 1),
      };
      // It says no when the page is not in front. That is no reason to stop the game.
      void g.vibrationActuator?.playEffect?.('dual-rumble', how)?.catch(() => {});
      return;
    }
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

  /** Only movement counts: a wheel that nobody holds may stand turned to one side for hours. */
  private ownMoved(pads: PadFrame[]) {
    const b = this.bindings;
    if (!b) return false;
    const now = [
      readSteer(pads, b.steer, this.steerRange),
      ...[b.gas, b.brake, b.clutch].map((p) => readPedal(pads, p)),
      readStick(pads, b.gears) ?? -9,
      ...ACTIONS.map((a) => Number(readButton(pads, b.actions[a]))),
    ];
    const was = this.ownWas,
      moved = !was || now.some((v, i) => Math.abs(v - was[i]) > 0.15);
    if (moved) this.ownWas = now;
    return moved && !!was;
  }

  /**
   * While driving, a held paddle or stick is no wish to move in a menu. When one opens, whatever is down has to be let
   * go first.
   */
  forgetMenuKeys() {
    for (const key of this.menuHeld.keys()) this.menuHeld.set(key, -Infinity);
  }
  /** Several buttons can mean the same direction, and together they are still one press. */
  private holdMenuKeys(down: Set<MenuKey>, dt: number) {
    for (const key of this.menuHeld.keys()) if (!down.has(key)) this.menuHeld.delete(key);
    for (const key of down) {
      const before = this.menuHeld.get(key);
      let time = (before ?? 0) + dt;
      if (before === undefined) {
        this.menuKeys.push(key);
        time = 0;
      } else if (time > REPEAT_AFTER && key !== 'ok' && key !== 'back') {
        this.menuKeys.push(key);
        time -= REPEAT;
      }
      this.menuHeld.set(key, time);
    }
  }

  /** Some wheels and pedals call themselves a controller. What was set up is not one. */
  private controllersIn(pads: PadFrame[]) {
    const { steer, gas, brake, clutch, gears = {} } = this.bindings ?? {},
      used = new Set([steer, gas, brake, clutch, ...Object.values(gears)].map((b) => b?.id));
    return pads.filter((p) => p.standard && !used.has(p.id));
  }
  /** A game controller that is there, in use or not. Asks the browser, because a menu may be open and nobody polls. */
  get connectedController(): string | undefined {
    const all = this.controllersIn(readPads()).map((p) => p.id);
    return this.controller !== undefined && all.includes(this.controller) ? this.controller : all[0];
  }

  /**
   * The arrows move the nose like the pedals of a wheel, W and S are the power. The largest key shoots paint, because that is needed most, and the horn
   * rolls instead.
   */
  private pilotKeys(out: CarInput) {
    const { touch } = this,
      arrow = (code: string) => Number(this.keys.has(code));
    out.lift = Math.max(arrow('ArrowUp'), Number(touch.gas)) - Math.max(arrow('ArrowDown'), Number(touch.brake));
    out.boost = Number(this.isDown('gas')) - Number(this.isDown('brake'));
    out.fire = this.isDown('handbrake') || touch.horn;
    out.handbrake = this.isDown('horn');
  }

  // ---- Once in every frame ----------------------------------------------------------------------

  /** All devices at the same time. The strongest signal wins, so nobody has to choose one. */
  poll(dt: number): CarInput {
    const pads = readPads(),
      controllers = this.controllersIn(pads),
      menu = new Set<MenuKey>(this.cross.pressed(pads)),
      held = new Set<string>();
    this.pads = pads;
    this.noticeHands(pads, controllers);
    const out = this.readKeys(dt);
    this.lookAround();
    this.takeTyped();
    Object.assign(this.aim, { x: 0, y: 0 });
    Object.assign(this.pinStick, { x: 0, y: 0 });
    if (this.bindings) this.readBindings(pads, this.bindings, undefined, out, menu, held);
    for (const pad of controllers)
      this.readBindings(pads, standardBindings(pad, this.buttonChoices), pad, out, menu, held);
    this.held = held;
    // The cross is a cross on a wheel as well, but its axes are not sticks.
    for (const pad of pads) if (pad.standard) this.readStandard(pad, controllers.includes(pad), menu);
    this.holdMenuKeys(menu, dt);
    this.look.turn = clamp(this.look.turn, -1, 1);
    out.shiftUp = this.pressed.has('shiftUp');
    out.shiftDown = this.pressed.has('shiftDown');
    out.steer = clamp(out.steer, -1, 1);
    return out;
  }

  /** What is the player holding now? For the names of the buttons, and because fingers have nothing to change gears with. */
  private noticeHands(pads: PadFrame[], controllers: PadFrame[]) {
    for (const p of controllers) if (inUse(p)) this.controller = p.id;
    const touched = Object.values(this.touch).some(Boolean),
      own = this.ownMoved(pads);
    if (touched) this.fingers = true;
    else if (own || this.typed.length || controllers.some(inUse)) this.fingers = false;
    const other = own || this.typed.length || this.tapped.length || touched;
    if (other || !controllers.some((p) => p.id === this.controller)) this.controller = undefined;
  }

  /** Keys, and the buttons on the screen of a phone. They only know all or nothing, so steering with them is smoothed. */
  private readKeys(dt: number): CarInput {
    const k = (code: string) => this.keys.has(code),
      t = this.touch;
    const dir =
      Number(this.isDown('right') || k('ArrowRight') || t.right) -
      Number(this.isDown('left') || k('ArrowLeft') || t.left);
    this.keySteer = damp(this.keySteer, dir, dir === 0 ? 12 : 5, dt);
    const out: CarInput = {
      steer: Math.abs(this.keySteer) < 0.01 ? 0 : this.keySteer,
      gas: Number(this.isDown('gas') || k('ArrowUp') || t.gas),
      brake: Number(this.isDown('brake') || k('ArrowDown') || t.brake),
      clutch: Number(this.isDown('clutch')),
      handbrake: this.isDown('handbrake'),
      shiftUp: false,
      shiftDown: false,
    };
    if (this.pilot) this.pilotKeys(out);
    return out;
  }
  /** Keys that are held, and how far the world was dragged since the last frame. */
  private lookAround() {
    const { look } = this;
    Object.assign(look, this.drag);
    this.drag.x = this.drag.y = 0;
    look.turn = Number(this.isDown('lookRight')) - Number(this.isDown('lookLeft'));
    look.lift = 0;
    look.back = this.isDown('lookBack');
  }
  /** Everything that was typed or tapped since the last frame. */
  private takeTyped() {
    this.pressed.clear();
    this.menuKeys = [];
    for (const a of this.tapped) this.pressed.add(a);
    this.tapped = [];
    for (const code of this.typed) {
      for (const use of this.usesOf(code)) if (isAction(use)) this.pressed.add(use);
      const key = MENU_TYPED[code];
      if (key) this.menuKeys.push(key);
      if (code === 'Escape') this.pressed.add('menu');
    }
    this.typedKeys = this.typed;
    this.typed = [];
    this.typedMenuKeys = [...this.menuKeys];
  }

  /**
   * A wheel that was set up, or a `controller` with its usual buttons. `held` collects what is down, so that the next frame knows what is new; `menu` what it would mean
   * in a menu.
   */
  private readBindings(
    pads: PadFrame[],
    b: Bindings,
    controller: PadFrame | undefined,
    out: CarInput,
    menu: Set<MenuKey>,
    held: Set<string>,
  ) {
    const { look } = this,
      gas = readPedal(pads, b.gas),
      brake = readPedal(pads, b.brake),
      steer = controller ? stickSteer(readSteer(pads, b.steer)) : readSteer(pads, b.steer, this.steerRange);
    out.steer = stronger(out.steer, steer);
    out.gas = Math.max(out.gas, gas);
    out.brake = Math.max(out.brake, brake);
    out.clutch = Math.max(out.clutch, readPedal(pads, b.clutch));
    out.stick ??= readStick(pads, b.gears);
    out.handbrake ||= readButton(pads, b.actions.handbrake);
    if (this.pilot) {
      out.fire ||= readButton(pads, b.actions.horn);
      // The pedals of a wheel move the nose. A controller has a stick for that, and its triggers are the power.
      if (controller) {
        out.lift = stronger(out.lift, stickSteer(controller.axes[1] ?? 0));
        out.boost = stronger(out.boost, gas - brake);
      } else out.lift = stronger(out.lift, gas - brake);
    }
    look.turn += Number(readButton(pads, b.actions.lookRight)) - Number(readButton(pads, b.actions.lookLeft));
    look.back ||= readButton(pads, b.actions.lookBack);
    if (!controller) Object.assign(this.aim, { x: readSteer(pads, b.steer) / this.steerRange, y: brake - gas });
    // A button that was chosen for menus means only that there, whatever else it does while driving.
    const chosen = MENU_BUTTONS.map((a) => b.actions[a]).filter((c) => c !== undefined);
    if (chosen.some((c) => c.kind === 'hat' && readButton(pads, c))) for (const d of CROSS_MOVES) menu.delete(d);
    const taken = (a: Action) => !MENU_BUTTONS.includes(a) && chosen.some((c) => same(c, b.actions[a])),
      device = controller ? `${controller.id}#${controller.n}` : 'wheel';
    for (const a of ACTIONS) {
      if (!readButton(pads, b.actions[a])) continue;
      const id = `${device} ${a}`,
        does = MENU_ACTIONS[a];
      held.add(id);
      if (!this.held.has(id)) this.pressed.add(a);
      if (!controller && does && !taken(a)) menu.add(does);
    }
  }

  /** What every device that calls itself a controller has in the same place. `whole` is false for a wheel that says so: only its cross counts, and back. */
  private readStandard(p: PadFrame, whole: boolean, menu: Set<MenuKey>) {
    const { look } = this,
      [x = 0, y = 0, across = 0, up = 0] = whole ? p.axes : [];
    if (Math.hypot(across, up) > 0.2) Object.assign(this.pinStick, { x: across, y: up });
    if (Math.abs(across) > 0.2) look.turn += across;
    if (Math.abs(up) > 0.2) look.lift = up;
    if (y < -0.6) menu.add('up');
    if (y > 0.6) menu.add('down');
    if (x < -0.6) menu.add('left');
    if (x > 0.6) menu.add('right');
    const { menu: open } = chosen(BUTTONS, this.buttonChoices),
      // Means what it was chosen for, and not the usual thing as well: that would be two steps for one press.
      own = MENU_BUTTONS.map((a) => this.bindings?.actions[a]);
    p.buttons.forEach((v, i) => {
      if (v <= 0.5 || !(whole || CROSS_AND_BACK.includes(i))) return;
      if (own.some((c) => c?.kind === 'button' && c.index === i && c.id === p.id && c.n === p.n)) return;
      // What opens the menu closes it as well.
      const does = CONTROLLER_MENU[i] ?? (i === open && 'back');
      if (does) menu.add(does);
    });
  }
}
