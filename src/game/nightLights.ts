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
/** White and strong, and from so far away the field is lit, in metres. */
const FLOODLIGHT: Rgb = [1, 0.97, 0.88],
  STADIUM_LIT = 420;
/** Lamps on a platform throw light on it only when somebody is so near. */
const PLATFORM_LIT = 170,
  PLATFORM_LAMP: Rgb = [6, 4.1, 2.1];
/** From further away one does not see a street lamp any more. */
const GLOW_REACH = 1100;

/** On the map of a real place houses are everywhere. There the light on the ground moves along, in steps of so many metres. */
const MOVING = { side: 620, step: 100 };

interface Place {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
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
  private lightRide({ pose, nose, lamps: places }: Ride) {
    const { lamps, glows } = this;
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
  private lightStations(from: { x: number; z: number }) {
    const { lamps, glows } = this;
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
  private lightStadium(from: { x: number; z: number }) {
    const { lamps, glows } = this;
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
  /** By day only cars in a tunnel have their lights on. */
  private byDay = false;
  private lamps: Lamp[] = [];
  private glows: Glow[] = [];

  update() {
    const { stage } = this.game,
      { light, lamplight } = stage,
      { player, props, traffic, countryTraffic, police, thief, rides, together } = this.others;
    this.byDay = light.lamps <= 0;
    const { byDay } = this,
      tunnel = byDay && tunnelIsNear();
    lamplight.set(light.lamps, light.awake, tunnel);
    if (byDay && !tunnel) return;
    if (!byDay && this.seen !== props.lampChanges) {
      this.seen = props.lampChanges;
      this.area = undefined;
      this.lightStreets(props);
    }
    this.lamps = [];
    this.glows = this.lightTown();
    const own = player.physics,
      train = rides?.train.train;
    if (!byDay) {
      this.lightStations(own);
      if (HONK_CITY) this.lightStadium(own);
    }
    if (player.ride && this.needsLight(player.ride.pose)) this.lightRide(player.ride);
    if (train && train !== player.ride && this.needsLight(train.pose)) this.lightRide(train);
    if (!player.ride && !player.broken) this.lightOwnCar();
    for (const d of [...traffic.cars, ...countryTraffic.cars]) if (d.mesh.root.visible) this.lightCar(d.mesh.spec, d);
    if (thief.thief.car.visible) this.lightCar(thief.thief.car.spec, thief.thief.car);
    for (const c of police.police.cars) {
      if (!c.visible) continue;
      this.lightCar(c.spec, c);
      this.lightBeacon(c);
    }
    const squad = Math.max(1, together.lit.filter((c) => c.beacon).length);
    for (const c of together.lit) {
      // Three police cars at the bumper would light up the robber like a lamp. All together they are as bright as one.
      this.lightCar(c.spec, c, { bright: c.beacon ? 1 / squad : 1 });
      if (c.beacon) this.lightBeacon(c);
    }
    if (!byDay) this.lightThings();
    if (light.night > 0.3) this.lightFlies(light.night);
    lamplight.showGlows(this.glows);
    lamplight.drawNear(this.lamps, stage.camera);
  }
  /** Chooses the town whose light lies on the ground. Returns how the lamps of all towns in sight look themselves. */
  private lightTown(): Glow[] {
    const { stage } = this.game,
      { position: eye } = stage.camera,
      far = (a: Area) => Math.max(Math.abs(a.x - eye.x), Math.abs(a.z - eye.z)) - a.side / 2,
      // A big town is seen from further away than a village next to the camera
      view = (a: Area) => (far(a) > 0 ? far(a) / a.side : far(a)),
      here = this.areas.reduce((a, b) => (view(b) < view(a) ? b : a));
    if (this.byDay) {
      this.area = undefined;
      return [];
    }
    if (!HONK_CITY) {
      this.moveAlong(here, eye);
      return [...this.nearGlows];
    }
    if (here !== this.area) {
      this.area = here;
      stage.lamplight.drawTown([...here.lamps, ...here.shops], here.x, here.z, here.side);
    }
    return this.areas.filter((a) => far(a) < GLOW_REACH).flatMap((a) => a.glows);
  }
  /** By day nobody has lights, unless it is in the tunnel. */
  private needsLight({ x, y, z, yaw }: Place) {
    return !this.byDay || underground(x, y, z, yaw);
  }
  /** `pitch` is how far the nose points down, and `onRoad` how much of the light still falls onto the ground ahead. */
  private lightCar(
    spec: CarSpec,
    { x, y, z, yaw, mesh }: Place & { mesh?: { root: { rotation: { x: number } } } },
    { bright = 1, pitch = mesh?.root.rotation.x ?? 0, onRoad = 1 } = {},
  ) {
    const inTunnel = tunnelIsNear() && underground(x, y, z, yaw);
    if (this.byDay && !inTunnel) return;
    const { head, tail } = lampSpots(spec),
      { lamps, glows } = this,
      { brightness } = this.game.stage.lamplight,
      rise = Math.tan(-pitch),
      fx = Math.sin(yaw),
      fz = Math.cos(yaw);
    lamps.push({
      x: x + fx * head.z,
      y: y + 3,
      z: z + fz * head.z,
      above: 3,
      color: times(HEAD, bright * onRoad),
      reach: 44,
      yaw,
      rise,
    });
    lamps.push({
      x: x + fx * (tail.z - 0.5),
      y: y + 0.3,
      z: z + fz * (tail.z - 0.5),
      above: 0.3,
      color: TAIL,
      reach: 4.5,
    });
    for (const s of [-1, 1]) {
      // In a tunnel it is always dark: there the lights are as bright at dusk as at midnight.
      const at = (l: typeof head, color: Rgb, size: number, yaw: number) =>
        glows.push({
          x: x + fx * l.z + fz * l.side * s,
          y: y + l.y + l.z * rise,
          z: z + fz * l.z - fx * l.side * s,
          color: inTunnel ? times(color, 1 / brightness) : color,
          size,
          yaw,
        });
      at(head, [1.0, 0.92, 0.75], 2.6, yaw);
      at(tail, [0.5, 0.02, 0.015], 1.1, yaw + Math.PI);
    }
  }
  /** Here one looks along the light, so it knows how the road ahead climbs. */
  private lightOwnCar() {
    const { player } = this.others,
      own = player.physics,
      ahead = (metres: number) =>
        this.game.ground.height(own.x + Math.sin(own.yaw) * metres, own.z + Math.cos(own.yaw) * metres, own.y + 2),
      road = Math.atan2(ahead(16) - ahead(3), 13);
    this.lightCar(player.spec, own, { pitch: own.pitch, onRoad: lightOnRoad(-own.pitch - road, own.airborne) });
  }
  /** Red and blue in turns. */
  private lightBeacon(c: Place) {
    if (!this.needsLight(c)) return;
    const blue = Math.sin(this.game.time * 15) > 0,
      color: Rgb = blue ? [0.5, 1.4, 9] : [9, 0.7, 0.6];
    this.lamps.push({ x: c.x, y: c.y + 3.4, z: c.z, above: 3.4, color, reach: 24 });
    this.glows.push({ x: c.x, y: c.y + 2.1, z: c.z, color: times(color, 0.16), size: 5 });
  }
  /** Searchlights, a house on fire and the rings of the jobs. */
  private lightThings() {
    const { time, effects } = this.game,
      { police, jobs, together } = this.others,
      { lamps, glows } = this;
    for (const h of [police.police.helicopter, ...together.flyers])
      if (h.shines) lamps.push({ ...h.light, y: h.light.y + 9, above: 9, color: [9, 9.5, 11], reach: LIGHT * 1.5 });
    if (effects.fire.group.visible) {
      const p = effects.fire.center,
        power = effects.fire.power * (0.85 + 0.15 * Math.sin(time * 17) * Math.sin(time * 7.3));
      lamps.push({ x: p.x, y: p.y + 3, z: p.z, above: 6, color: [12 * power, 4.6 * power, 1.1 * power], reach: 32 });
      glows.push({ x: p.x, y: p.y, z: p.z, color: [0.5 * power, 0.17 * power, 0.03 * power], size: 16 });
    }
    for (const m of jobs.rings) {
      const at = m.group.position;
      lamps.push({ x: at.x, y: at.y + 1.6, z: at.z, above: 1.6, color: m.glow, reach: 11 });
    }
  }
  private lightFlies(night: number) {
    for (const f of this.flies) {
      const t = this.game.time * 0.35 + f.phase,
        bright = Math.max(0, Math.sin(t * 4.3)) ** 2 * night;
      this.glows.push({
        x: f.x + Math.sin(t) * 2.2 + Math.sin(t * 2.7) * 0.6,
        y: 1.1 + Math.sin(t * 1.7) * 0.7,
        z: f.z + Math.cos(t * 0.8) * 2.2,
        color: [0.5 * bright, 0.85 * bright, 0.12 * bright],
        size: 0.75,
      });
    }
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
