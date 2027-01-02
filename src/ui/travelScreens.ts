import { distanceText } from '../core/text';
import { button, h } from './dom';
import type { MapRow, PickedPlace, PlaceRow, ScreenHost } from './host';
import { mapPicture } from './mapScreen';
import { entry, heading, page } from './page';

interface MapWays {
  back(): void;
  /** Takes the pin into the hand. */
  aim(): void;
  /** Somebody has pointed at the picture: 0..1 from the left and from the top. */
  point(u: number, v: number): void;
  otherMaps(): void;
  forget(): void;
  /** Leads somewhere. `yes` is what the button says if a job has to be stopped for it. */
  go(yes: string, leave: () => void): () => void;
}
/**
 * The whole world, and ways to get to its places. `picked` is what somebody has pointed at, and while `aiming` the pin is moved. `place` puts the pin
 * somewhere on the picture.
 */
export function mapScreen(
  host: ScreenHost,
  { picked, aiming }: { picked?: PickedPlace; aiming: boolean },
  { back, aim, point, otherMaps, forget, go }: MapWays,
) {
  const noJump = host.noJump(),
    target = host.target(),
    picture = mapPicture(host.map()),
    pin = h('div', { class: 'pin' }, '📍'),
    row = (r: PlaceRow, chosen = false) => {
      const it = entry(
        r.icon,
        r.name,
        r.about,
        h(
          'div',
          { class: 'row' },
          r.show
            ? button(`Show me · ${distanceText(r.metres)}`, go(`Stop it, show me ${r.name}`, r.show))
            : h('small', {}, 'You are here'),
          r.jump && button('⚡ Jump', go(`Stop it, jump to ${r.name}`, r.jump)),
        ),
      );
      it.classList.toggle('chosen', chosen);
      return it;
    };
  pin.classList.toggle('hidden', !picked && !aiming);
  picture.addEventListener('click', (e) => {
    const { left, top, width, height } = picture.getBoundingClientRect();
    point((e.clientX - left) / width, (e.clientY - top) / height);
  });
  const screen = h(
    'div',
    { class: 'screen' },
    h(
      'div',
      { class: 'panel map-panel' },
      h('div', { class: 'picture' }, picture, pin),
      h(
        'div',
        { class: 'places' },
        heading(['Map'], button('Back', back, 'main')),
        aiming
          ? h(
              'p',
              { role: 'status' },
              h('b', { class: 'for-touch' }, 'Tap a place on the map, then tap “Show me”. '),
              'Move the pin with the right stick, the arrow keys or the little cross, or steer it: turn the wheel for left and right, gas is up and brake is down. Then press the button that chooses, Enter or the horn, and the round map shows you the way.',
            )
          : h(
              'div',
              { class: 'row' },
              button(
                host.devices().controller ? '📍 Put a pin on the map (right stick)' : '📍 Put a pin on the map',
                aim,
              ),
              button('🌍 Other maps', otherMaps),
              !!target &&
                button(`Forget ${target.icon} ${target.name}`, () => {
                  target.forget();
                  forget();
                }),
            ),
        noJump && h('p', { role: 'status' }, noJump),
        !!picked && !aiming && row(picked, true),
        ...host.places().map((r) => row(r)),
      ),
    ),
  );
  return {
    screen,
    pin,
    place({ u, v }: { u: number; v: number }) {
      pin.style.left = `${u * 100}%`;
      pin.style.top = `${v * 100}%`;
    },
  };
}

interface MapsWays {
  back(): void;
  remove(map: MapRow): void;
  /** Somebody has chosen a file. */
  open(file: File): void;
}
/** Which world to drive in. `added` is the one that has just come, and `ways` also holds the button that leads there. */
export function mapsScreen(
  rows: readonly MapRow[],
  { said, added, busy }: { said: string; added: string; busy: boolean },
  { back, remove, open }: MapsWays,
) {
  const go = new Map(rows.map((m) => [m.id, button(m.here ? 'Load it again' : 'Drive there', m.play)])),
    file = h('input', {
      type: 'file',
      accept: '.json,application/json',
      class: 'hidden',
      onchange: () => {
        const [picked] = file.files ?? [];
        if (picked) open(picked);
      },
    });
  const screen = page(
    'Maps',
    back,
    !!said && h('p', { role: 'status' }, said),
    busy && h('p', {}, 'Your job ends when you go to another map. You keep your coins and cars.'),
    ...rows.map((m) =>
      entry(
        m.id ? '🏡' : '🏙️',
        m.name,
        m.about,
        h(
          'div',
          { class: 'row' },
          m.here && h('small', {}, 'You are here'),
          // A newer file of the map that is played now only counts after loading.
          (!m.here || m.id === added) && go.get(m.id)!,
          m.remove && button('Remove', () => remove(m)),
        ),
      ),
    ),
    h(
      'div',
      { class: 'row' },
      button('📂 Open a map file…', () => file.click()),
      file,
    ),
    h(
      'small',
      {},
      'A map file is made from OpenStreetMap, with real streets and houses. It stays on this computer. A mouse or the keyboard is needed to choose it.',
    ),
  );
  // By its id, because two villages can have the same name.
  return { screen, toAdded: added ? go.get(added) : undefined };
}
