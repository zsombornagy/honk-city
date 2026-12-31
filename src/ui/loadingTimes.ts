import { timings } from '../core/timings';
import { h } from './dom';

let kept: HTMLTableElement | undefined;
/** Where the time went while loading, for the first screen: loading is over before anybody has read it there. Fills itself. */
export function loadingTimes(): HTMLTableElement {
  kept ??= h('table', { class: 'timings' });
  return kept;
}
/** Writes the newest times into the loading screen and into the first screen. */
export function showTimes(corner: HTMLElement) {
  const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`,
    rows = [...timings.list, { name: 'All together', ms: timings.total }];
  for (const table of [corner, loadingTimes()])
    table.replaceChildren(...rows.map(({ name, ms }) => h('tr', {}, h('td', {}, name), h('td', {}, seconds(ms)))));
}
