import { makeRng } from '../core/math';
import type { Glow, Lamp } from '../graphics/lamplight';
import type { CarSpec } from '../vehicles/catalog';
import { lampSpots } from '../vehicles/lampSpots';
import { type Building, directionOf, ISLAND_HALF } from '../world/plan';
import type { Props } from '../world/props';
import type { Traffic } from '../world/traffic';
import type { GameContext } from './context';
import type { JobDirector } from './jobDirector';
import type { PlayerCar } from './playerCar';
import type { PoliceSystem } from './policeSystem';
import type { ThiefSystem } from './thiefSystem';

type Rgb = readonly [number, number, number];
const STREET: Rgb = [9, 5.7, 2.7],
  SHOP: Rgb = [2.5, 1.75, 0.95],
  HEAD: Rgb = [13, 12, 9.6],
  TAIL: Rgb = [0.75, 0.05, 0.03];
/** Shops, and what else has bright windows on the ground floor. */
const BRIGHT = new Set<Building['kind']>([
  'shop',
  'tower',
  'pizzeria',
  'hospital',
  'policeStation',
  'fireStation',
  'garage',
  'school',
]);
/** Cars further away than this throw no light that anybody could see. */
const FAR = 120;
const FIREFLIES = 90;

const times = ([r, g, b]: Rgb, k: number): Rgb => [r * k, g * k, b * k];

/** Collects every lamp in town: street lamps and shops once, cars, police, fire and rings in every frame. */
export class NightLights {
  private readonly shops: Lamp[];
  private readonly flies: { x: number; z: number; phase: number }[] = [];
  private streetGlows: Glow[] = [];
  private seen = -1;

  constructor(
    private readonly game: GameContext,
    private readonly others: {
      player: PlayerCar;
      props: Props;
      traffic: Traffic;
      police: PoliceSystem;
      thief: ThiefSystem;
      jobs: JobDirector;
    },
  ) {
    const { buildings, blocks } = game.layout,
      rng = makeRng(23);
    this.shops = buildings.filter((b) => BRIGHT.has(b.kind)).flatMap(shopLamps);
    const parks = blocks.filter((b) => b.kind === 'park' || b.kind === 'lake');
    for (let i = 0; i < FIREFLIES; i++) {
      const park = parks[i % parks.length],
        a = rng() * 6.28,
        r = 14 + rng() * 13;
      this.flies.push({ x: park.x + Math.cos(a) * r, z: park.z + Math.sin(a) * r, phase: rng() * 100 });
    }
  }

  update() {
    const { stage, time, effects } = this.game,
      { light, lamplight } = stage,
      { player, props, traffic, police, thief, jobs } = this.others;
    lamplight.set(light.lamps, light.awake);
    if (light.lamps <= 0) return;
    if (this.seen !== props.lampChanges) {
      this.seen = props.lampChanges;
      this.lightStreets(props);
    }
    const { x, z } = stage.camera.position,
      lamps: Lamp[] = [],
      glows: Glow[] = [...this.streetGlows],
      near = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z) < FAR;
    const car = (spec: CarSpec, p: { x: number; z: number; yaw: number }, y = 0) => {
      const { head, tail } = lampSpots(spec),
        fx = Math.sin(p.yaw),
        fz = Math.cos(p.yaw);
      lamps.push({ x: p.x + fx * head.z, y: 3, z: p.z + fz * head.z, color: HEAD, reach: 44, yaw: p.yaw });
      lamps.push({ x: p.x + fx * (tail.z - 0.5), y: 0.3, z: p.z + fz * (tail.z - 0.5), color: TAIL, reach: 4.5 });
      for (const s of [-1, 1]) {
        const at = (l: typeof head, color: Rgb, size: number, yaw: number) =>
          glows.push({
            x: p.x + fx * l.z + fz * l.side * s,
            y: y + l.y,
            z: p.z + fz * l.z - fx * l.side * s,
            color,
            size,
            yaw,
          });
        at(head, [1.0, 0.92, 0.75], 2.6, p.yaw);
        at(tail, [0.5, 0.02, 0.015], 1.1, p.yaw + Math.PI);
      }
    };
    const own = player.physics;
    if (!player.broken) car(player.spec, own, own.y);
    for (const d of traffic.cars) if (near(d)) car(d.mesh.spec, d);
    if (thief.thief.car.visible) car(thief.thief.car.spec, thief.thief.car);
    for (const c of police.police.cars) {
      if (!c.visible) continue;
      car(c.spec, c);
      const blue = Math.sin(time * 15) > 0,
        color: Rgb = blue ? [0.5, 1.4, 9] : [9, 0.7, 0.6];
      lamps.push({ x: c.x, y: 3.4, z: c.z, color, reach: 24 });
      glows.push({ x: c.x, y: 2.1, z: c.z, color: times(color, 0.16), size: 5 });
    }
    if (effects.fire.group.visible) {
      const p = effects.fire.center,
        power = effects.fire.power * (0.85 + 0.15 * Math.sin(time * 17) * Math.sin(time * 7.3));
      lamps.push({ x: p.x, y: 6, z: p.z, color: [12 * power, 4.6 * power, 1.1 * power], reach: 32 });
      glows.push({ x: p.x, y: p.y, z: p.z, color: [0.5 * power, 0.17 * power, 0.03 * power], size: 16 });
    }
    for (const m of jobs.rings) {
      const at = m.group.position;
      if (near(at)) lamps.push({ x: at.x, y: 1.6, z: at.z, color: m.glow, reach: 11 });
    }
    if (light.night > 0.3)
      for (const f of this.flies) {
        const t = time * 0.35 + f.phase,
          bright = Math.max(0, Math.sin(t * 4.3)) ** 2 * light.night;
        glows.push({
          x: f.x + Math.sin(t) * 2.2 + Math.sin(t * 2.7) * 0.6,
          y: 1.1 + Math.sin(t * 1.7) * 0.7,
          z: f.z + Math.cos(t * 0.8) * 2.2,
          color: [0.5 * bright, 0.85 * bright, 0.12 * bright],
          size: 0.75,
        });
      }
    lamplight.showGlows(glows);
    lamplight.drawNear(lamps, x, z);
  }

  /** A lamp that lies in the street is out. */
  private lightStreets(props: Props) {
    const bulbs = props.standing('lamp').map((p) => ({
      x: p.x + Math.sin(p.yaw) * 1.6,
      y: 5.4,
      z: p.z + Math.cos(p.yaw) * 1.6,
    }));
    this.streetGlows = bulbs.map((b) => ({ ...b, color: [1.0, 0.66, 0.32], size: 3.4 }));
    this.game.stage.lamplight.drawTown(
      [...bulbs.map((b) => ({ ...b, color: STREET, reach: 25 })), ...this.shops],
      (ISLAND_HALF + 6) * 2,
    );
  }
}

/** Light that falls out of the windows of a shop onto the pavement. */
function shopLamps(b: Building): Lamp[] {
  const [dx, dz] = directionOf(b.facing),
    count = Math.max(2, Math.round(b.w / 4.5));
  return Array.from({ length: count }, (_, i) => {
    const along = ((i + 0.5) / count - 0.5) * b.w,
      out = b.d / 2 + 0.9;
    return { x: b.x + dx * out + dz * along, y: 2.6, z: b.z + dz * out - dx * along, color: SHOP, reach: 7.5 };
  });
}
