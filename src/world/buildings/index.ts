import type { BuildingKind } from '../plan';
import type { DrawBuilding } from './architect';
import { fireStation } from './fireStation';
import { garage } from './garage';
import { hospital } from './hospital';
import { house } from './house';
import { pizzeria } from './pizzeria';
import { policeStation } from './policeStation';
import { school } from './school';
import { shop } from './shop';
import { tower } from './tower';

/** How each kind of building looks. */
export const BUILDINGS: Record<BuildingKind, DrawBuilding> = {
  house,
  shop,
  tower,
  pizzeria,
  garage,
  hospital,
  school,
  fireStation,
  policeStation,
};
