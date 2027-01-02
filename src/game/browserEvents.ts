import { shortName } from '../core/text';
import { addTouchControls } from '../ui/touchControls';
import type { Game } from './game';

/** Everything that the browser tells on its own: windows, tabs, devices that come and go. Keys and pedals are in `Input`. */
export function listenToBrowser(game: Game, ui: HTMLElement) {
  const { hud, input, loop, menus, sound, save } = game;
  addEventListener('resize', () => {
    game.stage.resize();
    loop.drawStill();
  });
  addEventListener('keydown', () => {
    menus.somebodyIsThere();
    loop.listen();
  });
  addEventListener('pointermove', () => {
    if (hud.visible) return;
    menus.somebodyIsThere();
    loop.wake();
  });
  // Browsers only allow sound after a click or a key.
  input.onFirstKey = () => sound.start();
  addEventListener('pointerdown', () => sound.start());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      menus.pause();
      game.store();
    } else loop.listen();
    menus.hear();
  });
  // Another window came in front, for example the one that says that the time at the computer is over for today.
  addEventListener('blur', () => menus.pause());
  game.keeper.watchOtherTabs(() => menus.pause());
  addEventListener('gamepadconnected', (e) => {
    // A controller stays unknown until somebody presses a button. That press only says hello and chooses nothing.
    if (!menus.playing) {
      input.poll(0);
      input.forgetMenuKeys();
    }
    loop.listen();
    const { id, mapping } = e.gamepad,
      ready = mapping === 'standard' && save.bindings?.steer?.id !== id;
    menus.screens.devicesChanged?.();
    hud.toast(
      '🎮 Connected',
      ready ? 'Ready to drive. Controls in the menu shows what its buttons do.' : shortName(id),
    );
  });
  addEventListener('gamepaddisconnected', (e) => {
    const { id } = e.gamepad,
      wheel = save.bindings?.steer?.id === id;
    menus.screens.devicesChanged?.();
    // The one in the hands of the player: its battery is empty, or somebody fell over the cable.
    if (!wheel && input.controller !== id) return;
    menus.pause();
    hud.toast(wheel ? '🎮 The wheel is unplugged' : '🎮 The controller is gone');
  });
  addTouchControls(ui, hud.root, input);
}
