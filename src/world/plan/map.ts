import { BLOCKS, CITY_HALF, PITCH, roadAt } from './grid';
import type { Block, BlockKind } from './types';

/** The map of the city, north at the top. Change a letter and the block, its jobs and its ground follow. */
const MAP = ['rrsrCp', 'rYstrS', 'sttFtr', 'rtPtsr', 'pGstrL', 'rrHrBr'];
const LEGEND: Record<string, BlockKind> = {
  r: 'houses',
  s: 'shops',
  t: 'towers',
  p: 'park',
  L: 'lake',
  Y: 'stuntYard',
  F: 'fountainSquare',
  P: 'pizzeria',
  G: 'garage',
  H: 'hospital',
  S: 'school',
  B: 'fireStation',
  C: 'policeStation',
};

export const blockAt = (x: number, z: number): BlockKind | undefined =>
  LEGEND[MAP[Math.floor((z + CITY_HALF) / PITCH)]?.[Math.floor((x + CITY_HALF) / PITCH)]];

/** All blocks, row by row from the north-west. */
export const allBlocks = (): Block[] =>
  Array.from({ length: BLOCKS * BLOCKS }, (_, i) => {
    const column = i % BLOCKS,
      row = Math.floor(i / BLOCKS);
    return { kind: LEGEND[MAP[row][column]], column, row, x: roadAt(column) + PITCH / 2, z: roadAt(row) + PITCH / 2 };
  });
