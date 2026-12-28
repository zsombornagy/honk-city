import type { CarInput } from '../core/controls';
import type { TestBench } from './testBench';

type Drive = Partial<CarInput>;
interface Place {
  x: number;
  z: number;
}
const limit = (v: number) => Math.max(-1, Math.min(1, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Follows the route on the map like a careful driver. */
export function autopilot(bench: TestBench): Drive {
  const c = bench.car,
    path: Place[] = bench.path;
  if (path.length < 2) return { gas: 0, brake: 1 };
  const away = (p: Place) => Math.hypot(p.x - c.x, p.z - c.z),
    end = path[path.length - 1],
    left = away(end),
    v = c.speed;
  const aim = path.find((p, i) => i > 0 && away(p) > 9) ?? end;
  const turn = wrap(Math.atan2(aim.x - c.x, aim.z - c.z) - c.yaw),
    corner = path.length > 2 ? away(path[1]) : 99;
  const want = left < 4 ? 0 : Math.min(15, 3 + left * 0.3, Math.abs(turn) > 0.4 ? 5 : 99, 5 + corner * 0.3);
  return {
    steer: limit(-turn * 2.2),
    gas: v < want ? 0.8 : 0,
    brake: v > want + 1 && v > 0.5 ? 0.7 : 0,
    handbrake: want === 0,
  };
}

/** Goes after the thief: along the roads first, then straight at the car. */
export function hunter(bench: TestBench): Drive {
  const c = bench.car,
    t = bench.thief;
  if (Math.hypot(t.x - c.x, t.z - c.z) > 24) {
    // Only real corners are a reason to slow down.
    const p = autopilot(bench),
      [, a, b]: Place[] = bench.path;
    const left =
      b && Math.abs(Math.sin(Math.atan2(b.x - a.x, b.z - a.z) - c.yaw)) > 0.5 ? Math.hypot(a.x - c.x, a.z - c.z) : 99;
    return left > 25 ? { ...p, gas: c.speed < 21 ? 1 : 0, brake: 0, handbrake: false } : { ...p, handbrake: false };
  }
  const turn = wrap(
      Math.atan2(t.x + Math.sin(t.yaw) * t.speed * 0.3 - c.x, t.z + Math.cos(t.yaw) * t.speed * 0.3 - c.z) - c.yaw,
    ),
    sharp = Math.abs(turn) > 0.7;
  return {
    steer: limit(-turn * 2.2),
    gas: c.speed < (sharp ? 7 : 19) ? 1 : 0,
    brake: c.speed > (sharp ? 9 : 22) ? 0.7 : 0,
  };
}
