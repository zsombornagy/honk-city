import { MAP_NAME, WORLD } from '../world/plan';
import { h } from './dom';
import type { MapPin } from './hud';
import type { WorldMap } from './worldMap';

export interface MapView {
  world: WorldMap;
  x: number;
  z: number;
  yaw: number;
  /** `name` is written next to the icon. */
  pins: (MapPin & { name?: string })[];
}
const WIDE = 1100;

/** The whole world as a picture, with the names of what was found and a red arrow for the car. */
export function mapPicture({ world, x, z, yaw, pins }: MapView): HTMLCanvasElement {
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
