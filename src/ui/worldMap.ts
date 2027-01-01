import {
  coast,
  FIELD,
  freshWater,
  HONK_CITY,
  ISLAND_HALF,
  inRegion,
  inVillage,
  NETWORK,
  placeWaters,
  planCountry,
  RAILWAY,
  RUNWAY,
  SNOW_LINE,
  TARMAC,
  TOWN_WALL,
  WORLD,
  wildHeight,
} from '../world/plan';
import { h } from './dom';

/** Dots of the finished map for each metre. */
const SCALE = 0.8;
/** The land is painted this coarsely, in metres, and then drawn larger: that makes it soft like a painting. */
const CELL = 10;

type Color = [number, number, number];
const SEA_BLUE: Color = [63, 180, 216],
  SHALLOW: Color = [112, 208, 226],
  LAKE_BLUE: Color = [85, 191, 224],
  SAND: Color = [243, 223, 168],
  MEADOW: Color = [165, 217, 138],
  FOREST: Color = [122, 184, 108],
  DESERT: Color = [240, 205, 140],
  ROCK: Color = [186, 180, 166],
  SNOW: Color = [250, 252, 255];
const mix = (a: Color, b: Color, k: number): Color => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

function landColor(x: number, z: number, height: number): Color {
  const shore = coast(x, z);
  if (shore < 0) return mix(SHALLOW, SEA_BLUE, Math.min(1, -shore / 55));
  if (freshWater(x, z) !== undefined) return LAKE_BLUE;
  if (shore < 16) return SAND;
  let color = mix(MEADOW, FOREST, inRegion('forest', x, z));
  color = mix(color, DESERT, inRegion('desert', x, z));
  color = mix(color, ROCK, Math.min(1, Math.max(0, (height - 70) / 60)));
  return height > SNOW_LINE ? SNOW : color;
}
/** Light from the north-west, as on every good map. */
function paintLand(): HTMLCanvasElement {
  const wide = (WORLD.east - WORLD.west) / CELL,
    high = (WORLD.south - WORLD.north) / CELL,
    canvas = h('canvas', { width: Math.ceil(wide), height: Math.ceil(high) }),
    g = canvas.getContext('2d')!,
    picture = g.createImageData(canvas.width, canvas.height);
  let above = new Float32Array(canvas.width);
  for (let j = 0; j < canvas.height; j++) {
    const row = new Float32Array(canvas.width);
    for (let i = 0; i < canvas.width; i++) {
      const x = WORLD.west + (i + 0.5) * CELL,
        z = WORLD.north + (j + 0.5) * CELL,
        height = wildHeight(x, z),
        slope = height < 0 || !i || !j ? 0 : (height * 2 - row[i - 1] - above[i]) / CELL,
        light = 1 + Math.max(-0.28, Math.min(0.2, slope * 0.3)),
        color = landColor(x, z, height);
      row[i] = height;
      for (let k = 0; k < 3; k++) picture.data[(j * canvas.width + i) * 4 + k] = color[k] * light;
      picture.data[(j * canvas.width + i) * 4 + 3] = 255;
    }
    above = row;
  }
  g.putImageData(picture, 0, 0);
  return canvas;
}

/** The whole world on one sheet, without the names. Honk City itself has a sheet of its own. */
export class WorldMap {
  readonly paper: HTMLCanvasElement;
  constructor(private readonly city?: HTMLCanvasElement) {
    const c = h('canvas', {
        width: Math.round((WORLD.east - WORLD.west) * SCALE),
        height: Math.round((WORLD.south - WORLD.north) * SCALE),
      }),
      g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(paintLand(), 0, 0, c.width, c.height);
    g.scale(SCALE, SCALE);
    g.translate(-WORLD.west, -WORLD.north);
    const { fields, squares, buildings } = planCountry();
    const box = (x: number, z: number, w: number, d: number, yaw: number, color: string) => {
      g.save();
      g.translate(x, z);
      // Seen from above, z points down: turning goes the other way around.
      g.rotate(-yaw);
      g.fillStyle = color;
      g.fillRect(-w / 2, -d / 2, w, d);
      g.restore();
    };
    for (const f of fields) box(f.x, f.z, f.w, f.d, f.yaw, f.crop === 'soil' ? '#b98f62' : '#dccb6c');
    for (const s of squares) if (!s.round) box(s.x, s.z, s.w, s.d, 0, s.kind === 'grass' ? '#a5d98a' : '#ddd5c6');
    if (HONK_CITY) {
      for (const t of TARMAC) box(t.x, t.z, t.w + 5, t.d + 5, 0, '#fffaf0');
      for (const t of TARMAC) box(t.x, t.z, t.w, t.d, 0, '#6d7280');
      box(RUNWAY.x, RUNWAY.z, RUNWAY.w - 30, 2.5, 0, '#ffffff');
      box(FIELD.x, FIELD.z, FIELD.length * 2 + 12, FIELD.width * 2 + 12, 0, '#fffaf0');
      box(FIELD.x, FIELD.z, FIELD.length * 2, FIELD.width * 2, 0, '#7fbd5b');
      box(FIELD.x, FIELD.z, 2, FIELD.width * 2, 0, '#ffffff');
      g.strokeStyle = '#a8977a';
      g.lineWidth = 6;
      g.beginPath();
      g.arc(TOWN_WALL.x, TOWN_WALL.z, TOWN_WALL.radius, 0, 7);
      g.stroke();
    }
    this.drawStreams(g);
    this.drawRails(g);
    this.drawRoads(g);
    for (const b of buildings) box(b.x, b.z, b.w, b.d, b.yaw ?? 0, `#${b.accent.toString(16).padStart(6, '0')}`);
    this.paper = c;
  }

  /** A brook is narrower than the dots of the painted land. */
  private drawStreams(g: CanvasRenderingContext2D) {
    g.strokeStyle = '#55bfe0';
    g.lineJoin = g.lineCap = 'round';
    for (const { points, wide } of placeWaters?.rivers ?? []) {
      g.lineWidth = Math.max(5, wide);
      g.beginPath();
      // They go on for a while under the sea.
      for (const p of points) if (coast(p.x, p.z) > 0) g.lineTo(p.x, p.z);
      g.stroke();
    }
  }
  /** Black and white, like railways on paper maps. */
  private drawRails(g: CanvasRenderingContext2D) {
    if (!RAILWAY) return;
    g.lineCap = 'butt';
    for (const [color, width, dash] of [
      ['#4a4f5c', 7, []],
      ['#fffaf0', 3.6, [14, 14]],
    ] as const) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.setLineDash([...dash]);
      g.beginPath();
      for (const p of RAILWAY.track.points) g.lineTo(p.x, p.z);
      g.stroke();
    }
    g.setLineDash([]);
  }
  private drawRoads(g: CanvasRenderingContext2D) {
    g.lineJoin = g.lineCap = 'round';
    for (const casing of [true, false])
      for (const { road } of NETWORK.edges) {
        if (!road) continue;
        const { points, half, kind } = road,
          loose = kind === 'dirt';
        // Piece by piece, because a road may go through a tunnel or over a bridge on the way
        for (let i = 1, from = 0; i < points.length; i++) {
          if (i < points.length - 1 && points[i].over === points[from].over) continue;
          const { over } = points[from];
          g.setLineDash(over === 'tunnel' ? [14, 16] : []);
          g.strokeStyle = casing ? (over === 'bridge' ? '#8a3a2e' : '#fffaf0') : loose ? '#b98f62' : '#6d7280';
          g.lineWidth = half * 2 + (casing ? 6 : 1);
          g.beginPath();
          for (let k = from; k <= i; k++) g.lineTo(points[k].x, points[k].z);
          if (!casing || over !== 'tunnel') g.stroke();
          from = i;
        }
      }
    g.setLineDash([]);
  }

  /** Lays the sheets under a picture that is already moved to where x and z are metres. */
  draw(g: CanvasRenderingContext2D) {
    g.drawImage(this.paper, WORLD.west, WORLD.north, WORLD.east - WORLD.west, WORLD.south - WORLD.north);
    if (!this.city) return;
    const half = this.city.width / 4;
    g.drawImage(this.city, -half, -half, half * 2, half * 2);
  }
  /** Outside of the city one drives faster and wants to see further. 1 in the city, 0 in the country. */
  static closeUp(x: number, z: number) {
    if (!HONK_CITY) return inVillage(x, z) ? 0.5 : 0;
    const out = Math.max(Math.abs(x), Math.abs(z)) - ISLAND_HALF;
    return Math.max(0, Math.min(1, 1 - out / 120));
  }
}
