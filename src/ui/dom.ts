type Child = Node | string | false | undefined;
type Props = Record<string, unknown> & { class?: string };

/** A few lines instead of a framework: h('button', { class: 'btn', onclick }, 'Play') */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') e.className = String(v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'style') e.setAttribute('style', String(v));
    else if (k in e) (e as unknown as Record<string, unknown>)[k] = v;
    else e.setAttribute(k, String(v));
  }
  e.append(...children.filter((c): c is Node | string => !!c));
  return e;
}
/** The coin emoji is a grey moon on some systems, so the coin is drawn with CSS. */
export const coins = (n: number) => h('span', {}, h('span', { class: 'coin' }), String(n));
export const button = (text: string, onclick: () => void, cls = '') =>
  h('button', { class: `btn ${cls}`, onclick }, text);
/**
 * A tile that has to wait for something that others do. One can still select it, and pressing it does nothing. If it could not be selected,
 * the others would move up at any moment, and the next press would be for another one.
 */
export const waitingTile = (icon: string, text: string, onclick: () => void, closed?: string) => {
  const it = tile(icon, text, closed ? () => {} : onclick);
  it.dataset.name = text;
  if (closed) {
    it.setAttribute('aria-disabled', 'true');
    it.append(h('small', {}, ` ${closed}`));
  }
  return it;
};
/** A big button with a picture. `closed` says why it cannot be used now. */
export const tile = (icon: string, text: string, onclick: () => void, closed?: string) =>
  h(
    'button',
    { class: 'btn tile', onclick, disabled: !!closed },
    h('span', { class: 'icon' }, icon),
    ' ',
    text,
    !!closed && h('small', {}, ` ${closed}`),
  );

/** One of several, side by side. Shows the new choice without building the screen again, so the selected button stays where it is. */
export function choice<T>(all: readonly (readonly [value: T, text: string])[], now: () => T, set: (v: T) => void) {
  const buttons = all.map(([value, text]) => ({
    value,
    b: button(text, () => {
      set(value);
      draw();
    }),
  }));
  const draw = () => {
    for (const { value, b } of buttons) b.classList.toggle('on', value === now());
  };
  draw();
  return h('div', { class: 'row' }, ...buttons.map(({ b }) => b));
}
/** A line of a settings page: what it is about, and then the choice. */
export const setting = (name: string, ...what: (Node | false)[]) => h('div', { class: 'setting' }, name, ...what);
