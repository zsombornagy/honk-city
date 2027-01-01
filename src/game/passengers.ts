import * as THREE from 'three';
import { clamp, lerp } from '../core/math';
import type { Body } from '../graphics/people/body';
import { cheering, leaping, waving } from '../graphics/people/pose';
import { makePerson } from '../world/people';
import type { Point } from '../world/plan';

interface Passenger {
  body: Body;
  mesh: THREE.Mesh;
  mode: 'wait' | 'enter' | 'leave';
  time: number;
  size: number;
  y: number;
  /** Where the door is, when that is not the car of the player. */
  to?: Point;
}
/** Where people stand at a stop. */
export interface Kerbside extends Point {
  /** Height of the ground there. */
  y: number;
  /** The way from there to the lane. */
  dx: number;
  dz: number;
}
/** Middle of the pavement in Honk City, seen from the lane where cars stop. */
export const TO_PAVEMENT = 5.6;

/** People who wait for a lift, jump in, and wave when they are out again. */
export class Passengers {
  readonly group = new THREE.Group();
  private list: Passenger[] = [];
  /** Whoever waits at the taxi sign. */
  private atTaxiSign?: Passenger;

  /** `taxiSign` is where people wait for a taxi. At a railway station there is none. */
  constructor(private readonly taxiSign?: Kerbside) {
    this.fillTaxiSign();
  }

  /** Somebody on the pavement next to a ring. */
  private stand({ x, y, z, dx, dz }: Kerbside, mode: Passenger['mode'], size: number, aside = 0): Passenger {
    const person = makePerson(Math.random),
      { body } = person,
      { mesh } = body;
    size *= person.size;
    y += 0.15;
    mesh.position.set(x + dz * aside, y, z - dx * aside);
    mesh.scale.setScalar(size);
    this.group.add(mesh);
    return { body, mesh, mode, time: 0, size, y };
  }

  wait(at: Kerbside, size = 1) {
    this.list.push(this.stand(at, 'wait', size));
  }
  /** Everybody who waits at a stop jumps into the car, or to the nearest door of something longer. */
  enter(door?: (from: Point) => Point) {
    for (const p of this.list)
      if (p.mode === 'wait') {
        p.mode = 'enter';
        p.time = 0;
        p.to = door?.(p.mesh.position);
      }
  }
  leave(count: number, at: Kerbside, size = 1) {
    for (let i = 0; i < count; i++) this.list.push(this.stand(at, 'leave', size, (i - (count - 1) / 2) * 1.4));
  }
  /** The next one for a taxi, if nobody is there yet. */
  fillTaxiSign() {
    if (this.taxiSign) this.atTaxiSign ??= this.stand(this.taxiSign, 'wait', 1);
  }
  /** The one at the taxi sign gets in, and brings friends. */
  enterFromTaxiSign(count: number) {
    const first = this.atTaxiSign;
    if (!first || !this.taxiSign) return;
    this.list.push({ ...first, mode: 'enter', time: 0 });
    for (let i = 1; i < count; i++) {
      const friend = this.stand(this.taxiSign, 'enter', 1);
      friend.time = -0.4;
      this.list.push(friend);
    }
    this.atTaxiSign = undefined;
  }
  /** Nobody comes any more. */
  sendHome() {
    for (const p of this.list)
      if (p.mode === 'wait') {
        p.body.dispose();
        p.mesh.geometry.dispose();
      }
    this.list = this.list.filter((p) => p.mode !== 'wait');
  }

  update(dt: number, time: number, car: Point) {
    for (const p of this.atTaxiSign ? [...this.list, this.atTaxiSign] : this.list) {
      p.time += dt;
      const { mesh } = p,
        at = mesh.position;
      if (p.mode === 'enter') {
        // A jump into the car, getting smaller on the way.
        const k = clamp(p.time / 0.6, 0, 1),
          door = p.to ?? car;
        at.set(lerp(at.x, door.x, k), p.y + Math.sin(k * Math.PI) * 2, lerp(at.z, door.z, k));
        mesh.scale.setScalar(p.size * (1 - k * 0.8));
        p.body.hold(leaping());
        if (k === 1) mesh.removeFromParent();
      } else {
        mesh.visible = Math.hypot(at.x - car.x, at.z - car.z) < 220;
        // Whoever waits waves, and whoever has arrived is happy.
        const hop = p.mode === 'leave' ? Math.abs(Math.sin(time * 7)) : 0;
        at.y = p.y + hop * 0.3;
        mesh.rotation.set(0, Math.atan2(car.x - at.x, car.z - at.z), 0);
        p.body.hold(p.mode === 'leave' ? cheering(time, hop) : waving(time));
        if (p.mode === 'leave' && p.time > 7) mesh.removeFromParent();
      }
    }
    for (const p of this.list)
      if (!p.mesh.parent) {
        p.body.dispose();
        p.mesh.geometry.dispose();
      }
    this.list = this.list.filter((p) => p.mesh.parent);
  }
}
