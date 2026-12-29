import { CITY_HALF, LANE, roadAt } from './grid';
import { islandPlaces, islandStars, type Place } from './island/places';
import { type Country, planIsland } from './island/towns';
import { honkCityLayout } from './layout';
import { chosenPlace } from './place/chosen';
import { planPlace } from './place/country';
import { placeLayout } from './place/layout';
import { placeHome, placeSights, placeStars } from './place/sights';
import type { Layout, Star } from './types';

const place = chosenPlace();

/** All that people have built outside of Honk City. Always the same. */
export const planCountry: () => Country = place ? planPlace : planIsland;
/** The city, or what takes its place on this map: where the jobs begin. */
export const makeLayout: () => Layout = place ? placeLayout : honkCityLayout;
/** Something to find on this map. */
export const PLACES: Place[] = place ? placeSights() : islandPlaces();
/** Stars outside of Honk City, in the order of their numbers in the saves. */
export const ISLAND_STARS: Star[] = place ? placeStars() : islandStars();
/** Everybody knows this one from the start. */
export const HOME: Place = place
  ? placeHome()
  : {
      id: 'honkCity',
      icon: '🍕',
      name: 'Honk City',
      hint: '',
      x: 0,
      z: 0,
      reach: CITY_HALF,
      arrive: { x: roadAt(3) + 26, y: 0, z: roadAt(3) + LANE, yaw: Math.PI / 2 },
    };
/** The name under which progress on this map is saved, and the one that players read. */
export const MAP_ID = place?.id ?? 'honkCity',
  MAP_NAME = place?.name ?? 'Honk City',
  MAP_CREDITS = place?.credits;
