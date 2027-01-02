import * as THREE from 'three';
import { makeRng } from '../core/math';
import { type Glow, type Lamp, lightOnRoad } from '../graphics/lamplight';
import { tunnelIsNear } from '../graphics/tunnelLight';
import type { CarSpec } from '../vehicles/catalog';
import { lampSpots } from '../vehicles/lampSpots';
import type { Ride } from '../vehicles/ride';
import type { CountryTraffic } from '../world/countryTraffic';
import { MAST } from '../world/island/stadium';
import {
  BAR,
  type Building,
  directionOf,
  FIELD,
  HONK_CITY,
  ISLAND_HALF,
  land,
  planCountry,
  RAILWAY,
  TOWNS,
} from '../world/plan';
import type { Props } from '../world/props';
import type { Traffic } from '../world/traffic';
import type { GameContext } from './context';
import type { JobDirector } from './jobDirector';
import type { PlayerCar } from './playerCar';
import type { PoliceSystem } from './policeSystem';
import { LIGHT } from './pursuit/helicopter';
import type { Rides } from './rides';
import type { ThiefSystem } from './thiefSystem';
import type { Together } from './together/together';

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
  'skyscraper',
  'diner',
  'fuel',
  'station',
  'bar',
]);
/** Higher than this the lamp of a plane does not reach the ground, metres. */
const RUNWAY_LAMP = 30;
const TURN = new THREE.Quaternion(),
  EULER = new THREE.Euler(),
  AT = new THREE.Vector3();
const FIREFLIES = 90;
/** Lamps on a platform throw light on it only when somebody is so near. */
/** White and strong, and from so far away the field is lit, in metres. */
const FLOODLIGHT: Rgb = [1, 0.97, 0.88],
  STADIUM_LIT = 420;
const PLATFORM_LIT = 170,
  PLATFORM_LAMP: Rgb = [6, 4.1, 2.1];
/** From further away one does not see a street lamp any more. */
const GLOW_REACH = 1100;

/** On the map of a real place houses are everywhere. There the light on the ground moves along, in steps of so many metres. */
const MOVING = { side: 620, step: 100 };

/** A town with its lamps. The graphics card keeps the light on the ground for one town at a time. */
interface Area {
  x: number;
  z: number;
  /** Side of the square that is lit. */
  side: number;
  shops: Lamp[];
  lamps: Lamp[];
  glows: Glow[];
}

const times = ([r, g, b]: Rgb, k: number): Rgb => [r * k, g * k, b * k];
/** So many metres before a tunnel a driver switches the lights on, and as far behind it off again. */
const BEFORE_TUNNEL = 14;
/** In a tunnel, or close to it on the way in or out. The road leads there the way the car looks. */
export function underground(x: number, y: number, z: number, yaw: number): boolean {
  return [0, BEFORE_TUNNEL, -BEFORE_TUNNEL].some((ahead) => {
    const over = land.roads.overAt(x + Math.sin(yaw) * ahead, z + Math.cos(yaw) * ahead);
    return over?.over === 'tunnel' && Math.abs(over.y - y) < 5;
  });
}

/** Collects every lamp in town: street lamps and shops once, cars, police, fire and rings in every frame. */
export class NightLights {
  private readonly areas: Area[];
  private area?: Area;
  private readonly flies: { x: number; z: number; phase: number }[] = [];
  private seen = -1;

  constructor(
    private readonly game: GameContext,
    private readonly others: {
      player: PlayerCar;
      props: Props;
      traffic: Traffic;
      countryTraffic: CountryTraffic;
      police: PoliceSystem;
      thief: ThiefSystem;
      jobs: JobDirector;
      rides?: Rides;
      together: Together;
    },
  ) {
    const { buildings, blocks } = game.layout,
      rng = makeRng(23);
    this.areas = (
      HONK_CITY
        ? [
            { x: 0, z: 0, side: (ISLAND_HALF + 6) * 2 },
            ...TOWNS.map(({ at, half }) => ({ x: at[0], z: at[1], side: Math.max(...half) * 2 + 60 })),
            // It stands alone between two towns.
            { x: BAR.x + 8, z: BAR.z, side: 100 },
          ]
        : [{ x: 0, z: 0, side: 1e5 }]
    ).map((a) => ({ ...a, shops: [], lamps: [], glows: [] }));
    for (const b of [...buildings, ...planCountry().buildings])
      if (BRIGHT.has(b.kind)) this.areaOf(b)?.shops.push(...shopLamps(b));
    const parks = blocks.filter((b) => b.kind === 'park' || b.kind === 'lake');
    for (let i = 0; i < FIREFLIES && parks.length; i++) {
      const park = parks[i % parks.length],
        a = rng() * 6.28,
        r = 14 + rng() * 13;
      this.flies.push({ x: park.x + Math.cos(a) * r, z: park.z + Math.sin(a) * r, phase: rng() * 100 });
    }
  }

  /** A plane has a lamp for the runway, and red and green lamps on its wings; a train has a lamp for the rails. */
  private lightRide({ pose, nose, lamps: places }: Ride, lamps: Lamp[], glows: Glow[]) {
    const { x, y, z, yaw } = pose,
      high = y - this.game.ground.height(x, z);
    if (high < RUNWAY_LAMP)
      lamps.push({
        x: x + Math.sin(yaw) * nose,
        y: y + 2,
        z: z + Math.cos(yaw) * nose,
        above: 2 + high,
        color: times(HEAD, 1 - high / RUNWAY_LAMP),
        reach: 60,
        yaw,
      });
    TURN.setFromEuler(EULER.set(pose.pitch, yaw, pose.roll, 'YXZ'));
    for (const lamp of places) {
      AT.set(...lamp.at).applyQuaternion(TURN);
      glows.push({ x: x + AT.x, y: y + AT.y, z: z + AT.z, color: lamp.color, size: lamp.size });
    }
  }
  /** The platforms that the player can see, because they lie outside of the towns. */
  private lightStations(from: { x: number; z: number }, lamps: Lamp[], glows: Glow[]) {
    for (const { ring, lamps: bulbs } of RAILWAY?.stations ?? []) {
      const far = Math.hypot(ring.x - from.x, ring.z - from.z);
      if (far > GLOW_REACH) continue;
      for (const { x, y, z } of bulbs) {
        glows.push({ x, y, z, color: [1.0, 0.72, 0.38], size: 2.4 });
        if (far < PLATFORM_LIT) lamps.push({ x, y, z, above: 4.3, color: PLATFORM_LAMP, reach: 14 });
      }
    }
  }
  /** The four masts of the stadium. Their light falls onto all of the field: as if there were lamps over it, because one from the corner would only make a bright corner. */
  private lightStadium(from: { x: number; z: number }, lamps: Lamp[], glows: Glow[]) {
    const { x, y, z, length, width } = FIELD,
      far = Math.hypot(x - from.x, z - from.z);
    if (far > GLOW_REACH) return;
    for (const s of [-1, 1])
      for (const e of [-1, 1])
        glows.push({ x: x + s * MAST.x, y: y + MAST.high, z: z + e * (MAST.z - 0.4), color: FLOODLIGHT, size: 9 });
    if (far > STADIUM_LIT) return;
    for (const s of [-0.8, -0.27, 0.27, 0.8])
      for (const e of [-0.55, 0.55])
        lamps.push({
          x: x + s * length,
          y: y + 15,
          z: z + e * width,
          above: 15,
          color: times(FLOODLIGHT, 5),
          reach: 42,
        });
  }
  update() {
    const { stage, time, effects } = this.game,
      { light, lamplight } = stage,
      { player, props, traffic, countryTraffic, police, thief, jobs } = this.others;
    // By day only cars in a tunnel have their lights on.
    const byDay = light.lamps <= 0,
      tunnel = byDay && tunnelIsNear();
    lamplight.set(light.lamps, light.awake, tunnel);
    if (byDay && !tunnel) return;
    if (!byDay && this.seen !== props.lampChanges) {
      this.seen = props.lampChanges;
      this.area = undefined;
      this.lightStreets(props);
    }
    const { position: eye } = stage.camera,
      far = (a: Area) => Math.max(Math.abs(a.x - eye.x), Math.abs(a.z - eye.z)) - a.side / 2,
      // A big town is seen from further away than a village next to the camera
      view = (a: Area) => (far(a) > 0 ? far(a) / a.side : far(a)),
      here = this.areas.reduce((a, b) => (view(b) < view(a) ? b : a));
    if (byDay) this.area = undefined;
    else if (!HONK_CITY) this.moveAlong(here, eye);
    else if (here !== this.area) {
      this.area = here;
      lamplight.drawTown([...here.lamps, ...here.shops], here.x, here.z, here.side);
    }
    const lamps: Lamp[] = [],
      glows: Glow[] = byDay
        ? []
        : HONK_CITY
          ? this.areas.filter((a) => far(a) < GLOW_REACH).flatMap((a) => a.glows)
          : [...this.nearGlows];
    /** `pitch` is how far the nose points down, and `onRoad` how much of the light still falls onto the ground ahead. */
    const car = (
      spec: CarSpec,
      p: { x: number; z: number; yaw: number; mesh?: { root: { rotation: { x: number } } } },
      y = 0,
      bright = 1,
      pitch = p.mesh?.root.rotation.x ?? 0,
      onRoad = 1,
    ) => {
      const inTunnel = tunnelIsNear() && underground(p.x, y, p.z, p.yaw);
      if (byDay && !inTunnel) return;
      const { head, tail } = lampSpots(spec),
        rise = Math.tan(-pitch),
        fx = Math.sin(p.yaw),
        fz = Math.cos(p.yaw);
      lamps.push({
        x: p.x + fx * head.z,
        y: y + 3,
        z: p.z + fz * head.z,
        above: 3,
        color: times(HEAD, bright * onRoad),
        reach: 44,
        yaw: p.yaw,
        rise,
      });
      lamps.push({
        x: p.x + fx * (tail.z - 0.5),
        y: y + 0.3,
        z: p.z + fz * (tail.z - 0.5),
        above: 0.3,
        color: TAIL,
        reach: 4.5,
      });
      for (const s of [-1, 1]) {
        // In a tunnel it is always dark: there the lights are as bright at dusk as at midnight.
        const at = (l: typeof head, color: Rgb, size: number, yaw: number) =>
          glows.push({
            x: p.x + fx * l.z + fz * l.side * s,
            y: y + l.y + l.z * rise,
            z: p.z + fz * l.z - fx * l.side * s,
            color: inTunnel ? times(color, 1 / lamplight.brightness) : color,
            size,
            yaw,
          });
        at(head, [1.0, 0.92, 0.75], 2.6, p.yaw);
        at(tail, [0.5, 0.02, 0.015], 1.1, p.yaw + Math.PI);
      }
    };
    const own = player.physics,
      train = this.others.rides?.train.train;
    if (!byDay) {
      this.lightStations(own, lamps, glows);
      if (HONK_CITY) this.lightStadium(own, lamps, glows);
    }
    /** By day nobody else has lights either, unless it is in the tunnel. */
    const dark = ({ x, y, z, yaw }: { x: number; y: number; z: number; yaw: number }) =>
      !byDay || underground(x, y, z, yaw);
    if (player.ride && dark(player.ride.pose)) this.lightRide(player.ride, lamps, glows);
    if (train && train !== player.ride && dark(train.pose)) this.lightRide(train, lamps, glows);
    if (!player.ride && !player.broken) {
      const ahead = (metres: number) =>
          this.game.ground.height(own.x + Math.sin(own.yaw) * metres, own.z + Math.cos(own.yaw) * metres, own.y + 2),
        road = Math.atan2(ahead(16) - ahead(3), 13);
      car(player.spec, own, own.y, 1, own.pitch, lightOnRoad(-own.pitch - road, own.airborne));
    }
    for (const d of [...traffic.cars, ...countryTraffic.cars]) if (d.mesh.root.visible) car(d.mesh.spec, d, d.y);
    if (thief.thief.car.visible) car(thief.thief.car.spec, thief.thief.car, thief.thief.car.y);
    const flashing = (c: { x: number; y: number; z: number; yaw: number }) => {
      if (!dark(c)) return;
      const blue = Math.sin(time * 15) > 0,
        color: Rgb = blue ? [0.5, 1.4, 9] : [9, 0.7, 0.6];
      lamps.push({ x: c.x, y: c.y + 3.4, z: c.z, above: 3.4, color, reach: 24 });
      glows.push({ x: c.x, y: c.y + 2.1, z: c.z, color: times(color, 0.16), size: 5 });
    };
    for (const c of police.police.cars) {
      if (!c.visible) continue;
      car(c.spec, c, c.y);
      flashing(c);
    }
    // A searchlight is so bright that one sees it by day as well, but then only the beam.
    for (const h of byDay ? [] : [police.police.helicopter, ...this.others.together.flyers])
      if (h.visible) lamps.push({ ...h.light, y: h.light.y + 9, above: 9, color: [9, 9.5, 11], reach: LIGHT * 1.5 });
    const { lit } = this.others.together,
      squad = Math.max(1, lit.filter((c) => c.beacon).length);
    for (const c of lit) {
      // Three police cars at the bumper would light up the robber like a lamp. All together they are as bright as one.
      car(c.spec, c, c.y, c.beacon ? 1 / squad : 1);
      if (c.beacon) flashing(c);
    }
    if (!byDay && effects.fire.group.visible) {
      const p = effects.fire.center,
        power = effects.fire.power * (0.85 + 0.15 * Math.sin(time * 17) * Math.sin(time * 7.3));
      lamps.push({ x: p.x, y: p.y + 3, z: p.z, above: 6, color: [12 * power, 4.6 * power, 1.1 * power], reach: 32 });
      glows.push({ x: p.x, y: p.y, z: p.z, color: [0.5 * power, 0.17 * power, 0.03 * power], size: 16 });
    }
    for (const m of byDay ? [] : jobs.rings) {
      const at = m.group.position;
      lamps.push({ x: at.x, y: at.y + 1.6, z: at.z, above: 1.6, color: m.glow, reach: 11 });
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
    lamplight.drawNear(lamps, stage.camera);
  }

  /** The middle of the light that lies on the ground now. */
  private middle = { x: Infinity, z: Infinity };
  private nearGlows: Glow[] = [];
  private moveAlong(all: Area, eye: { x: number; z: number }) {
    const { side, step } = MOVING,
      x = Math.round(eye.x / step) * step,
      z = Math.round(eye.z / step) * step;
    if (this.area === all && x === this.middle.x && z === this.middle.z) return;
    this.area = all;
    this.middle = { x, z };
    const within = (reach: number) => (l: { x: number; z: number }) =>
      Math.max(Math.abs(l.x - x), Math.abs(l.z - z)) < reach;
    this.game.stage.lamplight.drawTown([...all.lamps, ...all.shops].filter(within(side / 2 + 25)), x, z, side);
    this.nearGlows = all.glows.filter(within(GLOW_REACH * 0.7));
  }

  private areaOf(p: { x: number; z: number }) {
    return this.areas.find((a) => Math.max(Math.abs(a.x - p.x), Math.abs(a.z - p.z)) < a.side / 2);
  }
  /** A lamp that lies in the street is out. */
  private lightStreets(props: Props) {
    for (const a of this.areas) a.lamps = [];
    for (const a of this.areas) a.glows = [];
    for (const p of props.standing('lamp')) {
      const bulb = { x: p.x + Math.sin(p.yaw) * 1.6, y: (p.y ?? 0) + 5.4, z: p.z + Math.cos(p.yaw) * 1.6 },
        area = this.areaOf(p);
      area?.lamps.push({ ...bulb, above: 5.4, color: STREET, reach: 25 });
      area?.glows.push({ ...bulb, color: [1.0, 0.66, 0.32], size: 3.4 });
    }
  }
}

/** Light that falls out of the windows of a shop onto the pavement. */
function shopLamps(b: Building): Lamp[] {
  const [ax, az] = directionOf(b.facing),
    s = Math.sin(b.yaw ?? 0),
    c = Math.cos(b.yaw ?? 0),
    [dx, dz] = [ax * c + az * s, az * c - ax * s],
    count = Math.max(2, Math.round(b.w / 4.5));
  return Array.from({ length: count }, (_, i) => {
    const along = ((i + 0.5) / count - 0.5) * b.w,
      out = b.d / 2 + 0.9;
    return {
      x: b.x + dx * out + dz * along,
      y: (b.y ?? 0) + 2.6,
      z: b.z + dz * out - dx * along,
      above: 2.6,
      color: SHOP,
      reach: 7.5,
    };
  });
}
