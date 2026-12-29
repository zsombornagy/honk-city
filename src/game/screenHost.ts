import { clockText } from '../core/text';
import { controllerHelp } from '../input/controller';
import { MEDAL_ICONS } from '../rules/jobs';
import { addMap, chooseMap, knownMaps, removeMap } from '../rules/maps';
import type { PlaceRow, ScreenHost, Task } from '../ui/screens';
import { HONK_CITY, MAP_ID, type Place, pathLength, route } from '../world/plan';
import type { Game } from './game';
import type { StartPoint } from './jobDirector';

/** What the menus can see and do. The menus know nothing else about the game. */
export function makeScreenHost(game: Game): ScreenHost {
  const { save, progress, sound, jobs, player, navigator, explorer, hud } = game;
  const metresTo = (p: { x: number; z: number }) => Math.round(pathLength(route(player.physics, p)) / 10) * 10;
  const place = (p: Place): PlaceRow => {
    const found = explorer.isFound(p),
      free = !jobs.current && !game.police.police.active,
      there = Math.hypot(p.x - player.physics.x, p.z - player.physics.z) < p.reach;
    return {
      icon: found ? p.icon : '❓',
      name: found ? p.name : 'Not found yet',
      about: p.hint,
      metres: metresTo(p),
      show:
        free && !there
          ? () => {
              jobs.destination = { x: p.x, z: p.z, icon: found ? p.icon : '❓', name: found ? p.name : p.hint };
              navigator.refresh();
            }
          : undefined,
      jump: found && free ? () => game.jumpTo(p.arrive) : undefined,
    };
  };
  const task = (point: StartPoint): Task => {
    const course = point.job?.course,
      medal = course && MEDAL_ICONS[progress.medals[course.id] ?? 0],
      best = course && progress.times[course.id];
    return {
      icon: medal || point.icon,
      name: point.name,
      about: best ? `${point.about} Your best time: ${clockText(best)}` : point.about,
      metres: metresTo(point),
      go() {
        jobs.destination = point;
        point.armed = true;
        navigator.refresh();
      },
    };
  };
  return {
    save,
    tasks: () => jobs.startPoints.map(task),
    places: () => explorer.places.map(place),
    noJump() {
      const chased = game.police.police.active;
      if (jobs.current)
        return chased
          ? 'Lose the police and finish your job, then you can jump to places again.'
          : 'Finish your job first, then you can jump to places again.';
      return chased ? 'Lose the police first, or stop and pay. Then you can jump to places again.' : undefined;
    },
    map: () => ({
      world: hud.world,
      x: player.physics.x,
      z: player.physics.z,
      yaw: player.physics.yaw,
      pins: [
        ...jobs.startPoints.filter((p) => !p.job || p.alwaysOnMap).map(({ x, z, icon }) => ({ x, z, icon })),
        ...explorer.places.map((p) =>
          explorer.isFound(p) ? { x: p.x, z: p.z, icon: p.icon, name: p.name } : { x: p.x, z: p.z, icon: '❓' },
        ),
      ],
    }),
    changed() {
      game.applySettings();
      game.store();
    },
    redraw: () => game.loop.drawStill(),
    changeCar() {
      player.change();
      game.loop.drawStill();
    },
    honk: (id) => sound.horn(id),
    coin: () => sound.coin(3),
    play: () => game.play(),
    wheelSetup: () => game.openWheelSetup(),
    garageClosed: () => game.garageClosed,
    garage: () => game.openGarage(),
    jobName: () => jobs.current?.definition.name,
    cancelJob: () => (jobs.current ? () => jobs.end('Job cancelled') : undefined),
    backToRoad: () => game.rescue(),
    setVolume: (v) => sound.setVolume(v),
    controllerHelp() {
      const { connectedController: id } = game.input;
      return id === undefined ? undefined : controllerHelp(id);
    },
    maps: async () => {
      const go = (id?: string) => () => {
          game.store();
          chooseMap(id);
          location.reload();
        },
        mine = await knownMaps();
      return [
        { name: 'Honk City', about: 'The city, and the big island around it.', here: HONK_CITY, play: go() },
        ...mine.map(({ id, name }) => {
          const here = id === MAP_ID;
          return {
            name,
            about: 'A real place. This map is only on this computer.',
            here,
            play: go(id),
            remove: here ? undefined : () => removeMap(id),
          };
        }),
      ];
    },
    addMap: async (file) => (await addMap(file)).name,
    surprises: () => game.surprises.known,
    rumble: () => game.input.rumble(0.6, 0.6, 0.3),
  };
}
