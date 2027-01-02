import { clockText } from '../core/text';
import { backupName, merged, pack } from '../rules/backup';
import { MEDAL_ICONS } from '../rules/jobs';
import { addMap, chooseMap, knownMaps, removeMap } from '../rules/maps';
import type { PickedPlace, PlaceRow, ScreenHost, Task } from '../ui/host';
import { tuned } from '../vehicles/tuning';
import { HONK_CITY, MAP_ID, NETWORK, type Place, type Point, pathLength, route } from '../world/plan';
import type { Game } from './game';
import type { Destination, StartPoint } from './startPoints';

/** What the menus can see and do. The menus know nothing else about the game. */
export function makeScreenHost(game: Game): ScreenHost {
  const { save, progress, sound, jobs, player, navigator, explorer, hud } = game;
  const metresTo = (p: { x: number; z: number }) => Math.round(pathLength(route(player.physics, p)) / 10) * 10;
  const place = (p: Place): PlaceRow => {
    const found = explorer.isFound(p),
      there = Math.hypot(p.x - player.physics.x, p.z - player.physics.z) < p.reach;
    return {
      icon: found ? p.icon : '❓',
      name: found ? p.name : 'Not found yet',
      about: p.hint,
      metres: metresTo(p),
      show: there
        ? undefined
        : () => leadTo({ x: p.x, z: p.z, icon: found ? p.icon : '❓', name: found ? p.name : p.hint }),
      jump:
        found && !game.police.police.active && !player.ride && !game.together.match.playing
          ? () => game.moving.jumpTo(p.arrive)
          : undefined,
    };
  };
  const leadTo = (to: Destination) => {
    jobs.destination = to;
    navigator.refresh();
  };
  /** What somebody means who points at the map: something close to it, or else the nearest road. */
  const pick = (x: number, z: number, reach: number): PickedPlace => {
    const far = (p: Point) => Math.hypot(p.x - x, p.z - z),
      nearest = <T extends Point>(all: T[]) =>
        all.filter((p) => far(p) < reach).sort((a, b) => far(a) - far(b))[0] as T | undefined;
    const sight = nearest(explorer.places),
      // In a chase against the clock there are no rings.
      ring = game.police.police.hunt ? undefined : nearest(jobs.startPoints.filter((p) => !p.job || p.alwaysOnMap));
    if (ring && (!sight || far(ring) < far(sight))) {
      const { icon, name, about, metres, go } = task(ring);
      return { icon, name, about, metres, x: ring.x, z: ring.z, show: go };
    }
    if (sight) return { ...place(sight), x: sight.x, z: sight.z };
    const { edge, at, s } = NETWORK.nearest({ x, z }),
      { y } = NETWORK.along(edge, s);
    return {
      icon: '📍',
      name: edge.name,
      about: 'The place on the road that you have chosen.',
      metres: metresTo(at),
      x: at.x,
      z: at.z,
      show: () => leadTo({ x: at.x, y, z: at.z, icon: '📍', name: edge.name, pin: true }),
    };
  };
  const task = (point: StartPoint): Task => {
    const course = point.job?.course,
      medal = course && MEDAL_ICONS[progress.medals[course.id] ?? 0],
      best = course && progress.times[course.id],
      most = course && progress.points[course.id];
    return {
      icon: medal || point.icon,
      name: point.name,
      about: best
        ? `${point.about} Your best time: ${clockText(best)}`
        : most
          ? `${point.about} Your best: ${most} points`
          : point.about,
      metres: metresTo(point),
      going: !!point.job && jobs.current?.definition === point.job,
      go() {
        jobs.destination = point;
        point.armed = true;
        navigator.refresh();
      },
    };
  };
  const { portraits } = game;
  return {
    save,
    tasks: () => {
      const far = (p: Point) => Math.hypot(p.x - player.physics.x, p.z - player.physics.z);
      return jobs.startPoints
        .filter((p) => !p.oneOf || !jobs.startPoints.some((q) => q.oneOf === p.oneOf && far(q) < far(p)))
        .map(task);
    },
    places: () => explorer.places.map(place),
    pick,
    noJump: () =>
      game.together.match.playing
        ? 'No jumping in a game with others!'
        : player.ride
          ? `Get out of the ${player.ride.name} first. Then you can jump to places again.`
          : game.police.police.active
            ? 'No jumping in a chase! Win it, or give up in the menu.'
            : undefined,
    target: () => {
      const { destination } = jobs;
      return destination && !jobs.current
        ? {
            icon: destination.icon,
            name: destination.name,
            forget() {
              jobs.destination = undefined;
              navigator.clear();
            },
          }
        : undefined;
    },
    map: () => ({
      world: hud.world,
      x: player.physics.x,
      z: player.physics.z,
      yaw: player.physics.yaw,
      path: navigator.path,
      pins: [
        ...jobs.startPoints.filter((p) => !p.job || p.alwaysOnMap).map(({ x, z, icon }) => ({ x, z, icon })),
        ...explorer.places.map((p) =>
          explorer.isFound(p) ? { x: p.x, z: p.z, icon: p.icon, name: p.name } : { x: p.x, z: p.z, icon: '❓' },
        ),
        ...game.together.pins.map(({ x, z, icon }) => ({ x, z, icon })),
        ...(jobs.destination?.pin && !jobs.current ? [jobs.destination].map(({ x, z, icon }) => ({ x, z, icon })) : []),
      ],
    }),
    changed() {
      game.applySettings();
      game.dashboard.purse();
      game.store();
    },
    redraw: () => game.loop.drawStill(),
    changeCar() {
      player.change();
      game.loop.drawStill();
    },
    picture: (spec, place) =>
      portraits.ask(tuned(spec, save.setups[spec.id]), save.colors[spec.id] ?? spec.defaultPaint, place),
    pictureOf: (spec, place, first) => portraits.ask(spec, save.colors[spec.id] ?? spec.defaultPaint, place, first),
    testDrive: (setup) => game.menus.testDrive(setup),
    honk: (id) => sound.horn(id),
    coin: () => sound.coin(3),
    play: () => game.menus.play(),
    setUp: (what, back) => game.menus.openSetup(what, back),
    devices: () => ({ wheel: !!save.bindings?.steer, controller: game.input.connectedController }),
    garageClosed: () => game.menus.garageClosed,
    garage: () => game.menus.openGarage(),
    startHunt: (minutes) => game.menus.startHunt(minutes),
    giveUp: () => (game.police.police.hunt && !game.police.police.helpers ? () => game.police.giveUp() : undefined),
    jobName: () => jobs.current?.definition.name,
    cancelJob: () => (jobs.current && !game.together.match.playing ? () => jobs.end('Job cancelled') : undefined),
    backToRoad: () => game.backToRoad(),
    riding: () => !!player.ride,
    setVolume: (v) => sound.setVolume(v),
    maps: async () => {
      const go = (id?: string) => () => {
          game.store();
          chooseMap(id);
          location.reload();
        },
        mine = await knownMaps();
      return [
        { id: '', name: 'Honk City', about: 'The city, and the big island around it.', here: HONK_CITY, play: go() },
        ...mine.map((map) => {
          const { id, name, roads, buildings } = map;
          const here = id === MAP_ID;
          return {
            id,
            name,
            about: `A real place with ${roads} roads and ${buildings} buildings. Only on this computer.`,
            here,
            play: go(id),
            remove: here ? undefined : () => removeMap(map),
          };
        }),
      ];
    },
    addMap,
    backUp() {
      game.store();
      const now = new Date(),
        name = backupName(now),
        link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([pack(save, now)], { type: 'application/json' }));
      link.download = name;
      link.click();
      // Some browsers only begin to read it a moment later.
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      return name;
    },
    startWith: (file) => game.keeper.startWith(merged(file, save)),
    onlyFingers: () => game.input.fingers,
    surprises: () => game.surprises.known,
    rumble: () => game.input.rumble(0.6, 0.6, 0.3),
    games: game.together,
    stopGame() {
      const { together } = game,
        { playing, state } = together.match;
      return playing ? () => together.stop(state?.id) : undefined;
    },
    together: HONK_CITY ? game.together : undefined,
  };
}
