import { clockText } from '../core/text';
import { MEDAL_ICONS } from '../rules/jobs';
import type { ScreenHost, Task } from '../ui/screens';
import { pathLength, route } from '../world/plan';
import type { Game } from './game';
import type { StartPoint } from './jobDirector';

/** What the menus can see and do. The menus know nothing else about the game. */
export function makeScreenHost(game: Game): ScreenHost {
  const { save, sound, jobs, player, navigator } = game;
  const task = (point: StartPoint): Task => {
    const course = point.job?.course,
      medal = course && MEDAL_ICONS[save.medals[course.id] ?? 0],
      best = course && save.times[course.id];
    return {
      icon: medal || point.icon,
      name: point.name,
      about: best ? `${point.about} Your best time: ${clockText(best)}` : point.about,
      metres: Math.round(pathLength(route(player.physics, point)) / 10) * 10,
      go() {
        if (jobs.current) jobs.end('Job cancelled');
        jobs.destination = point;
        point.armed = true;
        navigator.refresh();
      },
    };
  };
  return {
    save,
    tasks: () => jobs.startPoints.map(task),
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
    cancelJob: () => (jobs.current ? () => jobs.end('Job cancelled') : undefined),
    backToRoad: () => game.rescue(),
    setVolume: (v) => sound.setVolume(v),
  };
}
