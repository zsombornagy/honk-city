import { HORNS, PAINTS } from '../rules/shop';
import { CAR_SPECS } from '../vehicles/catalog';
import { topSpeed } from '../vehicles/topSpeed';
import { button, coins, h } from './dom';
import type { ScreenHost } from './host';
import { heading, panel } from './page';

interface GarageWays {
  out(): void;
  tuning(): void;
  /** Does something with the car, and draws the garage again. */
  again(f: () => void): (e: Event) => void;
}
/** Cars, paint and horns. */
export function garageScreen(host: ScreenHost, { out, tuning, again }: GarageWays) {
  const s = host.save;
  const paint = s.colors[s.car] ?? CAR_SPECS.find((c) => c.id === s.car)?.defaultPaint;
  const tooDear = (own: boolean, price: number) => String(!own && s.money < price);
  const buy = (price: number, f: () => void) => {
    s.money -= price;
    host.coin();
    f();
  };
  return panel(
    heading(['Greasy Garage · ', coins(s.money)], button('Drive out', out, 'main')),
    h('h3', {}, 'Cars'),
    h(
      'div',
      { class: 'cards' },
      ...CAR_SPECS.map((c) => {
        const own = s.cars.includes(c.id),
          using = s.car === c.id;
        const picture = h('img', { alt: '', width: 300, height: 196 });
        host.picture(c, picture);
        return h(
          'button',
          {
            class: `btn card ${using ? 'on' : ''}`,
            // It can still be looked at: with a wheel or a controller one would otherwise never get to it.
            'aria-disabled': tooDear(own, c.price),
            onclick: again(() => {
              if (!own && s.money < c.price) return;
              const take = () => {
                s.car = c.id;
                host.changeCar();
              };
              if (own) take();
              else
                buy(c.price, () => {
                  s.cars.push(c.id);
                  take();
                });
            }),
          },
          picture,
          h('b', {}, c.name),
          h('small', {}, c.blurb),
          h(
            'small',
            { class: 'facts' },
            `🏁 ${Math.floor(topSpeed(c) / 5) * 5} km/h${c.offroad ? ' · 🌱 likes grass' : ''}`,
          ),
          h(
            'em',
            {},
            using ? 'You drive this one' : own ? 'Take this one' : coins(c.price),
            !own && s.money < c.price && ` · ${(c.price - s.money).toLocaleString('en')} to go`,
          ),
        );
      }),
    ),
    h('h3', {}, 'The tuning shop'),
    h('div', { class: 'row' }, button('🔧 Parts, stripes and hats', tuning)),
    h('h3', {}, 'Paint (free!)'),
    !PAINTS.some((p) => p.color === paint) && h('p', {}, 'It has the paint that it came with.'),
    h(
      'div',
      { class: 'row' },
      ...PAINTS.map((p) =>
        h('button', {
          class: `btn swatch ${paint === p.color ? 'on' : ''}`,
          'aria-label': `${p.name} paint`,
          'aria-pressed': String(paint === p.color),
          style: `background:#${p.color.toString(16).padStart(6, '0')}`,
          onclick: again(() => {
            s.colors[s.car] = p.color;
            host.changeCar();
          }),
        }),
      ),
    ),
    h('h3', {}, 'Horns'),
    h(
      'div',
      { class: 'row' },
      ...HORNS.map((o) => {
        const own = s.horns.includes(o.id);
        return h(
          'button',
          {
            class: `btn ${s.horn === o.id ? 'on' : ''}`,
            'aria-disabled': tooDear(own, o.price),
            onclick: again(() => {
              if (!own && s.money < o.price) return;
              if (!own) buy(o.price, () => s.horns.push(o.id));
              s.horn = o.id;
              host.honk(o.id);
            }),
          },
          own ? o.name : `${o.name} · `,
          !own && coins(o.price),
        );
      }),
    ),
  );
}
