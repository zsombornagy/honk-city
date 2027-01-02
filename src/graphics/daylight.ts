import * as THREE from 'three';
import { SUNRISE, SUNSET } from '../core/clock';
import { clamp, lerp } from '../core/math';
import { FINE, type Weather } from '../core/weather';

type Rgb = [number, number, number];
/** The colours of one moment, all as amounts of light, so more than 1 is allowed. */
interface Look {
  /** Straight up, and further down. */
  skyTop: Rgb;
  skyLow: Rgb;
  /** What far away things fade into, and how it is tinted away from the sun and towards it. */
  haze: Rgb;
  cool: Rgb;
  warm: Rgb;
  /** Clouds: the side in the light and the belly. */
  cloudLit: Rgb;
  cloudDark: Rgb;
  /** Light from the whole sky and back from the ground. */
  above: Rgb;
  below: Rgb;
  /** Colour and strength of the sun. */
  sun: Rgb;
}
/**
 * The look of the sky for each height of the sun: 1 is straight above, 0 the horizon, below 0 it is gone. Everything
 * between two rows is mixed. To change the mood of an hour, change its row and look at the photo album.
 */
const LOOKS: [height: number, look: Look][] = [
  [
    -0.3,
    {
      skyTop: [0.005, 0.011, 0.036],
      skyLow: [0.016, 0.032, 0.078],
      haze: [0.02, 0.036, 0.075],
      cool: [1, 1, 1],
      warm: [1, 1, 1],
      cloudLit: [0.05, 0.064, 0.115],
      cloudDark: [0.012, 0.018, 0.04],
      above: [0.17, 0.27, 0.56],
      below: [0.06, 0.07, 0.12],
      sun: [0, 0, 0],
    },
  ],
  [
    -0.1,
    {
      skyTop: [0.016, 0.042, 0.17],
      skyLow: [0.1, 0.11, 0.27],
      haze: [0.13, 0.12, 0.23],
      cool: [0.6, 0.75, 1.1],
      warm: [2.6, 1.35, 0.75],
      cloudLit: [0.3, 0.17, 0.26],
      cloudDark: [0.05, 0.055, 0.13],
      above: [0.2, 0.27, 0.56],
      below: [0.1, 0.09, 0.14],
      sun: [0, 0, 0],
    },
  ],
  [
    0.0,
    {
      skyTop: [0.045, 0.12, 0.37],
      skyLow: [0.46, 0.33, 0.42],
      haze: [0.5, 0.33, 0.36],
      cool: [0.6, 0.72, 1.15],
      warm: [2.5, 1.45, 0.62],
      cloudLit: [1.9, 0.72, 0.36],
      cloudDark: [0.2, 0.17, 0.32],
      above: [0.42, 0.42, 0.62],
      below: [0.3, 0.22, 0.2],
      sun: [0.9, 0.24, 0.06],
    },
  ],
  [
    0.16,
    {
      skyTop: [0.065, 0.2, 0.55],
      skyLow: [0.52, 0.55, 0.66],
      haze: [0.64, 0.53, 0.47],
      cool: [0.78, 0.92, 1.18],
      warm: [1.85, 1.25, 0.66],
      cloudLit: [1.7, 1.08, 0.66],
      cloudDark: [0.42, 0.4, 0.54],
      above: [0.5, 0.58, 0.78],
      below: [0.36, 0.28, 0.2],
      sun: [4.1, 1.95, 0.72],
    },
  ],
  [
    0.6,
    {
      skyTop: [0.06, 0.235, 0.66],
      skyLow: [0.33, 0.62, 0.9],
      haze: [0.565, 0.738, 0.838],
      cool: [0.93, 0.98, 1.04],
      warm: [1.2, 1.08, 0.9],
      cloudLit: [1.16, 1.09, 1.0],
      cloudDark: [0.6, 0.67, 0.78],
      above: [0.48, 0.66, 0.95],
      below: [0.32, 0.26, 0.15],
      sun: [3.9, 2.9, 1.78],
    },
  ],
];
const KEYS = Object.keys(LOOKS[0][1]) as (keyof Look)[];
const smooth = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Where something stands that rises in the east (+x), crosses the south (+z) and sets in the west. 0 rises, 1 sets. */
function arc(t: number, south: number, height: number, to: THREE.Vector3) {
  const a = t * Math.PI;
  return to.set(Math.cos(a), Math.sin(a) * height, south).normalize();
}

const luminance = ({ r, g, b }: THREE.Color) => 0.3 * r + 0.55 * g + 0.15 * b,
  GREY = new THREE.Color();

/** The light of one moment, worked out from the time of day. One object that is changed, not a new one each time. */
export class Daylight {
  hour = -1;
  readonly sun = new THREE.Vector3();
  readonly moon = new THREE.Vector3();
  /** Where shadows come from: the sun, or the moon when the sun is gone. Never quite level with the ground. */
  readonly from = new THREE.Vector3();
  readonly light = new THREE.Color();
  readonly colors = Object.fromEntries(KEYS.map((k) => [k, new THREE.Color()])) as Record<keyof Look, THREE.Color>;
  /** 0 by day, 1 in the night. */
  night = 0;
  /** How bright it is outside, for things that Three.js does not light. 1 by day. */
  daylight = 1;
  /** Lamps, windows and signs: 0 off, 1 on. */
  lamps = 0;
  /** The same on a clear evening: how dark it gets, and not how much fog there is. */
  dusk = 0;
  stars = 0;
  /** White air close to the ground. */
  mist = 0;
  /** Part of the windows in homes where somebody is up. */
  awake = 0;
  exposure = 1;
  /** How much of the sky is grey, how thick the fog is, and how hard it rains. */
  weather: Weather = FINE;

  constructor(hour = 10) {
    this.set(hour);
  }

  set(hour: number, weather = FINE): this {
    this.hour = hour;
    this.weather = weather;
    const up = (hour - SUNRISE) / (SUNSET - SUNRISE),
      // Below the horizon it hurries through the shorter rest of the circle.
      t = up < 0 ? up * 1.28 : up > 1 ? 1 + (up - 1) * 1.28 : up;
    arc(t, 0.42, 0.95, this.sun);
    // Low enough to be seen from a car
    arc((hour < 12 ? hour + 24 - 18.2 : hour - 18.2) / 13, 0.6, 0.55, this.moon);
    const h = this.sun.y,
      i = LOOKS.findIndex((_, n) => n === LOOKS.length - 1 || h < LOOKS[n + 1][0]),
      [low, a] = LOOKS[i],
      [high, b] = LOOKS[Math.min(i + 1, LOOKS.length - 1)],
      mix = high > low ? clamp((h - low) / (high - low), 0, 1) : 0;
    for (const k of KEYS)
      this.colors[k].setRGB(lerp(a[k][0], b[k][0], mix), lerp(a[k][1], b[k][1], mix), lerp(a[k][2], b[k][2], mix));
    const morning = hour < 12;
    // The morning is pink, the evening is orange.
    if (morning && h < 0.3) {
      const pink = smooth(-0.29, -0.1, h) * (1 - smooth(0.1, 0.3, h));
      for (const k of ['warm', 'cloudLit'] as const) {
        this.colors[k].g *= 1 - 0.06 * pink;
        this.colors[k].b *= 1 + 0.65 * pink;
      }
    }
    this.night = smooth(-0.02, -0.24, h);
    this.daylight = lerp(0.045, 1, smooth(-0.2, 0.3, h));
    this.dusk = this.lamps = smooth(0.12, -0.03, h);
    this.stars = smooth(-0.07, -0.26, h);
    // Thick in the morning, a veil in the evening, and never quite gone at night
    this.mist =
      0.74 * smooth(4, 6, hour) * smooth(9.6, 7, hour) +
      0.3 * smooth(17.6, 19.6, hour) * smooth(23, 20.6, hour) +
      0.16 * this.night;
    this.awake =
      this.lamps * (hour > 12 ? lerp(0.62, 0.42, smooth(22, 24, hour)) : lerp(0.18, 0.42, smooth(4, 6.5, hour)));
    this.exposure = lerp(0.95, 1.15, this.night);
    if (hour <= 12 && hour < 4) this.awake = this.lamps * lerp(0.42, 0.18, smooth(0, 2, hour));

    // One lamp for both: it is dark for a moment in the twilight, and then the moon takes over.
    if (h > -0.1) {
      this.from.copy(this.sun);
      this.light.copy(this.colors.sun).multiplyScalar(smooth(-0.03, 0.07, h));
    } else {
      this.from.copy(this.moon);
      this.light.setRGB(0.3, 0.44, 0.82).multiplyScalar(1.35 * smooth(-0.1, -0.24, h) * smooth(0.02, 0.2, this.moon.y));
    }
    if (this.from.y < 0.1) this.from.setY(0.1).normalize();
    this.cover(weather);
    return this;
  }
  /** Clouds take the colours and most of the sun, and fog takes the distance. */
  private cover({ clouds, fog, rain }: Weather) {
    const grey = Math.max(clouds, fog * 0.8);
    if (!grey) return;
    const { colors } = this,
      bright = luminance(colors.skyLow) * 0.8 + luminance(colors.skyTop) * 0.35,
      to = (key: keyof Look, share: number, part = grey) =>
        colors[key].lerp(GREY.setRGB(0.95, 0.99, 1.07).multiplyScalar(bright * share), part);
    to('skyTop', 0.86 - 0.16 * rain);
    to('skyLow', 1);
    to('haze', 0.98 + 0.25 * fog);
    to('cloudLit', 1.08 - 0.18 * rain);
    to('cloudDark', 0.72 - 0.16 * rain);
    for (const key of ['cool', 'warm'] as const) colors[key].lerp(GREY.setRGB(1, 1, 1), grey);
    const { above } = colors;
    above.lerp(GREY.setRGB(0.97, 0.99, 1.05).multiplyScalar(luminance(above) * 1.25), grey);
    const sun = 1 - 0.9 * grey;
    colors.sun.multiplyScalar(sun);
    this.light.multiplyScalar(sun);
    this.stars *= 1 - grey;
    this.exposure *= 1 + 0.18 * grey * this.daylight;
    // People switch on their lamps when they cannot see the next house.
    this.lamps = Math.max(this.lamps, 0.85 * fog, 0.45 * rain);
    this.mist = Math.max(this.mist, 0.95 * fog);
  }
}
