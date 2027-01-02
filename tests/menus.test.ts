import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Keeper } from '../src/game/keeper';
import { Menus } from '../src/game/menus';
import { load, newSave } from '../src/rules/save';

// Which menu is open, and whether the world goes on behind it. The screens themselves are tried out in the browser: npm run controls
vi.mock('../src/game/inputSetup', () => ({
  inputSetup: () => ({ root: 'wheel', back() {}, update() {}, movedBy: 'all' }),
}));

const nothing = () => {};
function menus() {
  const said: string[] = [],
    opened: string[] = [],
    screens = {
      open: false,
      asking: false,
      close() {
        screens.open = screens.asking = false;
      },
      question(q: { answer(plays: boolean): void }) {
        opened.push('question');
        screens.open = screens.asking = true;
        screens.answer = q.answer;
      },
      answer: nothing as (plays: boolean) => void,
      refresh: nothing,
      point: nothing,
      pointWithStick: nothing,
      key: nothing,
      ...Object.fromEntries(
        ['title', 'pause', 'map', 'planes', 'game', 'garage', 'show'].map((name) => [
          name,
          () => {
            screens.close();
            screens.open = true;
            opened.push(name);
          },
        ]),
      ),
    },
    sound = { silent: false, pause: (quiet: boolean) => (sound.silent = quiet), start: nothing, hush: nothing },
    hud = { visible: false, show: () => (hud.visible = true), toast: (text: string) => said.push(text) },
    input = { learning: false, menuKeys: [], typedMenuKeys: [], pressed: new Set<string>(), forgetMenuKeys: nothing },
    parts = {
      player: { ride: undefined as { name: string } | undefined, stop: nothing, repairAtOnce: nothing },
      jobs: { current: undefined as object | undefined },
      police: { police: { active: false }, leave: nothing, startHunt: () => opened.push('hunt') },
      moving: { dark: false },
      trial: { stop: nothing },
      together: { inCompany: false, match: { playing: false } },
      dashboard: { purse: nothing, gears: nothing },
    },
    game = { save: newSave(), time: 0, hud, sound, input, store: nothing },
    it = new Menus(game as never, screens as never, parts as never, nothing);
  return { it, said, opened, screens, sound, input, parts, game };
}

describe('the menus', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { hidden: false, hasFocus: () => true });
  });
  it('let nobody drive when a question is over and another window has come in front meanwhile', () => {
    for (const focused of [true, false]) {
      const { it, opened } = menus();
      it.play();
      it.ask({ title: 'A race?', text: '', answer: nothing } as never);
      vi.stubGlobal('document', { hidden: false, hasFocus: () => focused });
      it.pause();
      it.ask(undefined);
      expect([it.playing, opened.at(-1)]).toEqual(focused ? [true, 'question'] : [false, 'pause']);
    }
  });
  it('open the door at which the car stands, and only once', () => {
    for (const [door, screen] of [
      ['garage', 'garage'],
      ['planes', 'planes'],
      ['stadium', 'game'],
    ] as const) {
      const { it, opened } = menus();
      it.play();
      it.door = door;
      it.openDoor();
      expect(opened).toEqual([screen]);
      expect(it.playing).toBe(false);
      it.play();
      it.openDoor();
      expect(opened).toEqual([screen]);
    }
  });
  it('do not open a door behind another menu, or later when that is closed', () => {
    const { it, opened } = menus();
    it.play();
    it.pause();
    it.door = 'garage';
    it.openDoor();
    it.play();
    it.openDoor();
    expect(opened).toEqual(['pause']);
  });
  it('lead back to where one was when another player has asked something', () => {
    const question = { title: '', text: '', answer: nothing };
    for (const [before, after] of [
      ['title', 'title'],
      ['menu', 'pause'],
      ['road', undefined],
    ]) {
      const { it, opened, screens } = menus();
      if (before !== 'title') it.play();
      if (before === 'menu') it.pause();
      it.ask(question);
      screens.answer(false);
      expect(opened.slice(opened.indexOf('question') + 1)[0], before).toBe(after);
      expect(it.playing, before).toBe(before === 'road');
    }
  });
  it('keep a question until the wheel is set up', () => {
    const { it, opened, said } = menus();
    it.play();
    it.openSetup('wheel', nothing);
    it.ask({ title: 'A race?', text: '', answer: nothing });
    expect(said).toContain('A race?');
    expect(opened).not.toContain('question');
    it.play();
    expect(opened).toContain('question');
  });
  it('let the world rest, but not when others are in it', () => {
    const { it, parts } = menus();
    it.play();
    expect([it.running, it.mayRest]).toEqual([true, false]);
    it.pause();
    expect([it.running, it.mayRest]).toEqual([false, true]);
    parts.together.inCompany = true;
    expect([it.running, it.mayRest]).toEqual([true, false]);
    // A plane cannot go on without its pilot.
    parts.player.ride = { name: 'plane' };
    expect(it.running).toBe(false);
  });
  it('stop the flight behind the title when nobody is there, and go on when somebody comes', () => {
    const { it, game } = menus();
    expect(it.mayRest).toBe(false);
    game.time = 60;
    expect(it.mayRest).toBe(true);
    it.somebodyIsThere();
    expect(it.mayRest).toBe(false);
  });
  it('are silent behind the pause, but in the garage one hears the horns', () => {
    const { it, sound } = menus();
    it.play();
    it.pause();
    expect(sound.silent).toBe(true);
    it.play();
    it.openGarage();
    expect(sound.silent).toBe(false);
  });
  it('close the map with the button that has opened it, and no other menu', () => {
    const { it, input } = menus();
    input.pressed.add('map');
    it.play();
    it.pause();
    it.useKeys();
    expect(it.playing).toBe(false);
    it.play();
    it.openMap();
    it.useKeys();
    expect(it.playing).toBe(true);
  });
  it('say why there is no garage and no chase now', () => {
    const { it, parts, opened } = menus();
    expect(it.garageClosed).toBeUndefined();
    parts.jobs.current = {};
    expect(it.garageClosed).toBe('after this job');
    it.startHunt(1);
    expect(opened).toEqual([]);
    parts.jobs.current = undefined;
    parts.player.ride = { name: 'train' };
    expect(it.garageClosed).toBe('not in a train');
    parts.player.ride = undefined;
    it.startHunt(1);
    expect(opened).toEqual(['hunt']);
  });
  it('tell a new driver where to begin, once', () => {
    const { it, said } = menus();
    it.play();
    it.pause();
    it.play();
    expect(said).toHaveLength(1);
  });
});

describe('the keeper of the progress', () => {
  const heard = new Map<string, (e?: unknown) => void>();
  let full = false,
    reloads = 0,
    kept = 0,
    text: string | null = null;
  const keeper = (seen = () => true) => {
    const said: string[] = [];
    return { said, it: new Keeper(newSave(), { toast: (text: string) => said.push(text) } as never, seen) };
  };
  beforeEach(() => {
    heard.clear();
    full = false;
    reloads = kept = 0;
    text = null;
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => (key === 'honk-city' ? text : null),
      removeItem() {},
      setItem(key: string, value: string) {
        if (full) throw new Error('full');
        kept++;
        if (key === 'honk-city') text = value;
      },
    });
    vi.stubGlobal('location', { reload: () => reloads++ });
    vi.stubGlobal('addEventListener', (name: string, f: () => void) => heard.set(name, f));
    vi.stubGlobal('document', { hidden: false, hasFocus: () => true, addEventListener: nothing });
  });
  it('says once that nothing is kept, and only when somebody can see it', () => {
    let seen = false;
    const { it, said } = keeper(() => seen);
    full = true;
    it.store();
    expect(said).toEqual([]);
    seen = true;
    it.tell();
    it.store();
    expect(said).toHaveLength(1);
  });
  it('writes nothing over the progress of a file, and starts again', () => {
    const { it } = keeper();
    expect(it.startWith(newSave())).toBe(true);
    expect(reloads).toBe(1);
    kept = 0;
    it.store();
    expect(kept).toBe(0);
  });
  // The browser tells of another tab a moment later, and a page that comes back out of its memory is never told.
  it('never writes over what another tab has saved, even when nobody has told it yet', () => {
    text = JSON.stringify({ ...newSave(), money: 10 });
    load();
    const { it } = keeper();
    let stopped = 0;
    it.watchOtherTabs(() => stopped++);
    it.store();
    const other = JSON.stringify({ ...newSave(), money: 500 });
    text = other;
    it.store();
    expect(text).toBe(other);
    expect([stopped, reloads]).toEqual([1, 1]);
  });
  it('notices on the way back into the window that the game was played elsewhere', () => {
    text = JSON.stringify(newSave());
    load();
    const { it } = keeper();
    it.watchOtherTabs(nothing);
    heard.get('focus')?.();
    expect(reloads).toBe(0);
    text = JSON.stringify({ ...newSave(), money: 500 });
    heard.get('pageshow')?.();
    expect(reloads).toBe(1);
  });
  it('saves again after somebody has emptied the browser', () => {
    text = JSON.stringify(newSave());
    load();
    const { it } = keeper();
    it.watchOtherTabs(nothing);
    text = null;
    it.store();
    expect(text).not.toBe(null);
    expect(reloads).toBe(0);
  });
  it('goes on as before when there is no room for the file', () => {
    const { it } = keeper();
    full = true;
    expect(it.startWith(newSave())).toBe(false);
    expect(reloads).toBe(0);
    full = false;
    it.store();
    expect(kept).toBeGreaterThan(0);
  });
});
