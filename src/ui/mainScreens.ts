import { RELEASES, type Release, VERSION } from '../rules/releases';
import { HONK_CITY, MAP_CREDITS, MAP_NAME } from '../world/plan';
import { button, h, tile } from './dom';
import type { ScreenHost } from './host';
import { loadingTimes } from './loadingTimes';
import { heading, panel } from './page';

/** What changed in a version, and buttons to look at the older ones. `unseen` are those that this player does not know yet. */
export const newsScreen = (
  release: Release,
  unseen: readonly Release[],
  back: () => void,
  open: (release: Release, focus: number) => void,
) =>
  panel(
    heading([`🎁 What’s new in ${release.version}`], button('Great!', back, 'main')),
    h('h3', {}, release.title),
    ...release.news.map((n) => h('div', { class: 'news' }, h('span', { class: 'icon' }, n.icon), n.text)),
    h('h3', {}, 'All versions'),
    h(
      'div',
      { class: 'row' },
      ...RELEASES.map((r, i) =>
        button(`${r.version}${unseen.includes(r) ? ' · new' : ''}`, () => open(r, i + 1), r === release ? 'on' : ''),
      ),
    ),
  );

type Way = () => void;
interface TitleWays {
  play: Way;
  controls: Way;
  /** Undefined where one plays alone. */
  together?: Way;
  maps: Way;
  goals: Way;
  news: Way;
}
/** The first screen. `again`: this player has driven here before. */
export const titleScreen = (again: boolean, ways: TitleWays) =>
  h(
    'div',
    { class: 'screen title' },
    loadingTimes(),
    h(
      'div',
      {},
      h('h1', {}, 'Honk', h('span', {}, 'City')),
      h(
        'div',
        { class: 'lead' },
        HONK_CITY
          ? 'Deliver pizza, catch the thief, race up the mountain and jump off everything. Best with a steering wheel.'
          : `Now in ${MAP_NAME}! Deliver pizza, catch the thief, race around the village and find all the stars.`,
      ),
      h(
        'div',
        { class: 'stack' },
        button(again ? 'Keep driving' : 'Drive!', ways.play, 'main large'),
        h(
          'div',
          { class: 'row' },
          button('🎮 Controls', ways.controls),
          !!ways.together && button('👥 Play together', ways.together),
          button('🌍 Maps', ways.maps),
          button('🏆 Goals', ways.goals),
          button('🎁 What’s new', ways.news),
        ),
      ),
      h(
        'div',
        { class: 'credit' },
        h('a', { href: './sounds/CREDITS.txt', target: '_blank', rel: 'noopener' }, 'Sound credits'),
        ' · ',
        h('a', { href: './licences.txt', target: '_blank', rel: 'noopener' }, 'Licences'),
        !!MAP_CREDITS && ` · Map: ${MAP_CREDITS}`,
        ` · Version ${VERSION}`,
      ),
    ),
  );

interface PauseWays {
  back: Way;
  map: Way;
  tasks: Way;
  games: Way;
  together: Way;
  goals: Way;
  surprises: Way;
  settings: Way;
  controls: Way;
}
/** Only what somebody wants in the middle of a game. Everything that is set once is on the screens behind the last two buttons. */
export function pauseScreen(host: ScreenHost, ways: PauseWays) {
  const then = (f: () => void) => () => {
      f();
      ways.back();
    },
    cancelJob = host.cancelJob(),
    giveUp = host.giveUp(),
    stopGame = host.stopGame(),
    closed = host.garageClosed();
  return panel(
    h('h2', {}, 'Break time'),
    h(
      'div',
      { class: 'row' },
      button('Keep driving', ways.back, 'main large'),
      button(
        host.riding() ? '🚗 Back into the car' : '🛟 Back to the road',
        then(() => host.backToRoad()),
      ),
      cancelJob && button('✋ Stop this job', then(cancelJob)),
      giveUp && button('🏳️ Give up the chase', then(giveUp)),
      stopGame && button('🏳️ Stop the game', then(stopGame)),
    ),
    h(
      'div',
      { class: 'tiles' },
      tile('🗺️', 'Map', ways.map),
      tile('📋', 'Things to do', ways.tasks),
      tile('🚗', 'Cars', () => host.garage(), closed),
      tile('🎲', 'Games', ways.games),
      !!host.together && tile('👥', 'Play together', ways.together),
      tile('🏆', 'Goals', ways.goals),
      !!host.surprises() && tile('🔎', 'Surprises', ways.surprises),
      tile('⚙️', 'Settings', ways.settings),
      tile('🎮', 'Controls', ways.controls),
    ),
    h('small', {}, `Honk City ${VERSION}${MAP_CREDITS ? ` · Map: ${MAP_CREDITS}` : ''}`),
  );
}
