import { MAP_NAME, WORLD } from '../world/plan';
import { h } from './dom';
import type { MapPin } from './mapPins';
import type { WorldMap } from './worldMap';

export interface MapView {
  world: WorldMap;
  x: number;
  z: number;
  yaw: number;
  /** The way to where the arrow leads. */
  path: { x: number; z: number }[];
  /** `name` is written next to the icon. */
  pins: (MapPin & { name?: string })[];
}
const WIDE = 1100;
/** Metres around a point of the map that belong to an icon there. */
export const ICON_REACH = (22 / WIDE) * (WORLD.east - WORLD.west);
/** Parts of the picture, 0 to 1 from the north-west corner, to a place in the world, and back. */
export const fromPicture = (u: number, v: number) => ({
  x: WORLD.west + u * (WORLD.east - WORLD.west),
  z: WORLD.north + v * (WORLD.south - WORLD.north),
});
export const toPicture = (p: { x: number; z: number }) => ({
  u: (p.x - WORLD.west) / (WORLD.east - WORLD.west),
  v: (p.z - WORLD.north) / (WORLD.south - WORLD.north),
});

/** The whole world as a picture, with the names of what was found and a red arrow for the car. */
export function mapPicture({ world, x, z, yaw, path, pins }: MapView): HTMLCanvasElement {
  const scale = WIDE / (WORLD.east - WORLD.west),
    canvas = h('canvas', {
      class: 'world',
      width: WIDE,
      height: Math.round((WORLD.south - WORLD.north) * scale),
      role: 'img',
      'aria-label': `Map of ${MAP_NAME}`,
    }),
    g = canvas.getContext('2d')!,
    at = (p: { x: number; z: number }) => [(p.x - WORLD.west) * scale, (p.z - WORLD.north) * scale] as const;
  g.setTransform(scale, 0, 0, scale, -WORLD.west * scale, -WORLD.north * scale);
  world.draw(g);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.lineJoin = g.lineCap = 'round';
  for (const [wide, color] of [
    [9, '#fff'],
    [5, '#f2553d'],
  ] as const) {
    g.lineWidth = wide;
    g.strokeStyle = color;
    g.beginPath();
    for (const p of path) g.lineTo(...at(p));
    g.stroke();
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const p of pins) {
    const [u, v] = at(p);
    g.fillStyle = '#fffaf0';
    g.strokeStyle = '#1f2a44';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(u, v, p.name ? 19 : 15, 0, 7);
    g.fill();
    g.stroke();
    g.fillStyle = '#1f2a44';
    g.font = `${p.name ? 23 : 18}px system-ui`;
    g.fillText(p.icon, u, v + 1);
    if (!p.name) continue;
    g.font = '700 22px Fredoka, sans-serif';
    g.lineWidth = 6;
    g.lineJoin = 'round';
    g.strokeStyle = '#fffaf0';
    g.strokeText(p.name, u, v + 34);
    g.fillText(p.name, u, v + 34);
  }
  const [u, v] = at({ x, z });
  g.translate(u, v);
  g.rotate(Math.PI - yaw);
  g.fillStyle = '#f2553d';
  g.strokeStyle = '#fff';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(0, -20);
  g.lineTo(14, 15);
  g.lineTo(0, 7);
  g.lineTo(-14, 15);
  g.closePath();
  g.stroke();
  g.fill();
  return canvas;
}
