import type { DriveInput } from '../core/controls';
import { clamp, damp, lerp } from '../core/math';
import type { CarSpec } from './catalog';

export type GearMode = 'auto' | 'stick' | 'clutch';
export const GEAR_MODES: Record<GearMode, string> = {
  auto: 'Automatic',
  stick: 'Gear stick',
  clutch: 'Gear stick + clutch',
};

/** What the engine gives at a point of the rev range (0 standing, 1 red line). */
function torque(rev: number, gear: number): number {
  if (rev > 1.03) return 0;
  // A high gear at walking speed bogs down, so changing gears matters.
  const low = gear <= 1 ? 0.75 : gear === 2 ? 0.4 : 0.14;
  return rev < 0.55 ? lerp(low, 1, rev / 0.55) : lerp(1, 0.72, (rev - 0.55) / 0.48);
}

export class Gearbox {
  /** -1 reverse, 0 neutral, 1.. forward. */
  gear = 1;
  /** Engine speed, 0 idle to 1 red line. */
  rev = 0;
  /** Set for one step when a gear is changed without the clutch. */
  grind = false;
  shifted = false;
  /** How far the pedal that drives the car is pressed: in an automatic car the brake drives it backwards. */
  throttle = 0;
  private cool = 0;
  private still = 0;
  private lastStick?: number;

  constructor(public mode: GearMode = 'auto') {}

  /** Between two gears the engine is on its own for a moment. */
  get shifting() {
    return this.cool > 0;
  }

  /**
   * Returns the push along the car in m/s² and how hard to brake (0..1). `wheels` is how fast those turn when that is not the speed of the car:
   * the engine hangs on the wheels, but in the air an automatic gearbox does not change up because they race.
   */
  step(spec: CarSpec, speed: number, input: DriveInput, dt: number, wheels = speed): { accel: number; brake: number } {
    this.grind = this.shifted = false;
    this.cool = Math.max(0, this.cool - dt);
    let { gas, brake } = input;
    const before = this.gear;

    if (this.mode === 'auto') {
      // Standing still with the brake held means "backwards please", as in most driving games.
      this.still = Math.abs(speed) < 0.6 ? this.still + dt : 0;
      if (this.gear > 0 && brake > 0.3 && gas < 0.1 && this.still > 0.25) this.gear = -1;
      else if (this.gear <= 0 && gas > 0.1 && speed > -0.8) this.gear = 1;
      if (this.gear < 0) [gas, brake] = [brake, gas];
      else this.automatic(spec, speed);
    } else {
      this.manual(spec, input);
    }
    this.throttle = gas;
    if (this.gear !== before) {
      this.shifted = true;
      this.cool = this.mode === 'auto' ? 0.35 : 0.12;
    }

    const grip = this.mode === 'clutch' ? 1 - input.clutch : 1;
    const top = this.gear < 0 ? spec.reverse : spec.gears[Math.max(0, this.gear - 1)];
    const wheelRev = this.gear === 0 ? 0 : Math.max(0, (this.gear < 0 ? -wheels : wheels) / top);
    const freeRev = gas * 0.95;
    const target = this.gear === 0 ? freeRev : lerp(freeRev, wheelRev, grip);
    this.rev = damp(this.rev, clamp(target, 0, 1.15), 14, dt);

    if (this.gear === 0) return { accel: 0, brake };
    const ratio = (spec.gears[0] / top) ** 0.62;
    let push = gas * spec.power * torque(wheelRev, this.gear) * ratio;
    if (this.cool > 0) push *= 0.35;
    // Engine braking, strong when a low gear is chosen at high speed.
    if (gas < 0.05 && wheelRev > 0.12) push -= 1.1 * ratio;
    if (wheelRev > 1.05) push -= Math.min(9, (wheelRev - 1.05) * 22);
    return { accel: push * grip * (this.gear < 0 ? -1 : 1), brake };
  }

  private automatic(spec: CarSpec, speed: number) {
    if (this.cool > 0) return;
    if (this.gear < spec.gears.length && speed > spec.gears[this.gear - 1] * 0.92) this.gear++;
    else if (this.gear > 1 && speed < spec.gears[this.gear - 2] * 0.62) this.gear--;
  }

  private manual(spec: CarSpec, input: DriveInput) {
    let want = this.gear;
    if (input.stick !== undefined) {
      // After a refused change the gear stays out until the clutch is pressed or the stick moves again.
      const moved = input.stick !== this.lastStick;
      this.lastStick = input.stick;
      if (moved || input.clutch > 0.5 || this.mode === 'stick') want = input.stick;
    }
    if (input.shiftUp) want = this.gear + 1;
    if (input.shiftDown) want = this.gear - 1;
    want = clamp(want, -1, spec.gears.length);
    if (want === this.gear) return;
    if (this.mode === 'clutch' && want !== 0 && input.clutch < 0.5) {
      this.grind = true;
      this.gear = 0;
      return;
    }
    this.gear = want;
  }
}
