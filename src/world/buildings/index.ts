import type { BuildingKind } from '../plan';
import type { DrawBuilding } from './architect';
import { bar } from './bar';
import { church, townHall } from './church';
import { barn, windmill } from './farm';
import { fireStation } from './fireStation';
import { garage } from './garage';
import { hospital } from './hospital';
import { house } from './house';
import { pizzeria } from './pizzeria';
import { policeStation } from './policeStation';
import { chalet, diner, fuel } from './roadside';
import { school } from './school';
import { shed } from './shed';
import { shop } from './shop';
import { skyscraper, statue } from './skyscraper';
import { station } from './station';
import { timber } from './timber';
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
  timber,
  church,
  townHall,
  barn,
  windmill,
  chalet,
  diner,
  fuel,
  skyscraper,
  statue,
  shed,
  station,
  bar,
};
