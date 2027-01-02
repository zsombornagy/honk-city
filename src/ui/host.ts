import type { HornId } from '../audio/sound';
import type { Save } from '../rules/save';
import type { CarSpec } from '../vehicles/catalog';
import type { Setup } from '../vehicles/tuning';
import type { GamesView } from './gameScreens';
import type { MapView } from './mapScreen';
import type { TogetherView } from './togetherScreens';

export interface Task {
  icon: string;
  name: string;
  about: string;
  metres: number;
  /** This is the job that the player is doing. */
  going: boolean;
  /** Shows the way there. Not in the middle of a job. */
  go(): void;
}

/** A place on the big map. */
export interface PlaceRow {
  icon: string;
  name: string;
  about: string;
  metres: number;
  /** The arrow leads there. */
  show?(): void;
  /** Only to places that were found, and not away from the police. */
  jump?(): void;
}
export interface PickedPlace extends PlaceRow {
  x: number;
  z: number;
}

/** A map that can be played. */
export interface MapRow {
  /** Empty for Honk City. */
  id: string;
  name: string;
  about: string;
  /** This one is played now. */
  here: boolean;
  play(): void;
  /** False when there is a newer file by now, which stays. */
  remove?(): Promise<boolean>;
}

/** Everything that menus can see and do. The game makes it: `src/game/screenHost.ts`. */
export interface ScreenHost {
  maps(): Promise<MapRow[]>;
  /** Keeps the map of a file. Throws an error with a text for the player. */
  addMap(file: File): Promise<{ id: string; name: string }>;
  /** Nobody can change gears, because there are only the buttons on the screen. */
  onlyFingers(): boolean;
  tasks(): Task[];
  places(): PlaceRow[];
  /** What is at a point of the map: an icon less than `reach` metres away, or else the nearest road. */
  pick(x: number, z: number, reach: number): PickedPlace;
  /** Where the arrow leads, if somebody has chosen that. */
  target(): { icon: string; name: string; forget(): void } | undefined;
  /** Why one cannot jump to a place at the moment. */
  noJump(): string | undefined;
  map(): MapView;
  save: Save;
  changed(): void;
  /** Shows the world behind the menu as it is now. */
  redraw(): void;
  changeCar(): void;
  /** Paints a small picture of a car in its colour, and hands over its address. */
  picture(car: CarSpec, place: HTMLImageElement): void;
  /** The same for a car with exactly these parts. */
  pictureOf(car: CarSpec, place: HTMLImageElement, first?: boolean): void;
  /** Drives around with these parts for a moment, for free, and then comes back into the shop. */
  testDrive(setup: Setup): void;
  honk(id: HornId): void;
  coin(): void;
  play(): void;
  /** Opens the screen where a wheel, a controller or the keyboard is learnt. `back` is where it leads afterwards. */
  setUp(what: 'wheel' | 'controller' | 'keyboard', back: () => void): void;
  /** Whether there is a wheel that was set up, and the name of a game controller that is plugged in. */
  devices(): { wheel: boolean; controller?: string };
  /** A police chase that takes so many minutes, or as long as the player can get away. */
  startHunt(minutes?: number): void;
  /** Undefined when there is no such chase. */
  giveUp(): (() => void) | undefined;
  /** Why one cannot change the car or start a chase now, if there is a reason. */
  garageClosed(): string | undefined;
  garage(): void;
  /** Undefined without a job. */
  cancelJob(): (() => void) | undefined;
  jobName(): string | undefined;
  /** Out of a plane it leads back into the car. */
  backToRoad(): void;
  /** In something else than the car. */
  riding(): boolean;
  setVolume(v: number): void;
  /** Saves a file with all the progress, and returns its name. */
  backUp(): string;
  /** Starts again with the progress of a file. False when this browser keeps nothing. */
  startWith(save: Save): boolean;
  /** What was found out there. Undefined as long as that is nothing: then the menu does not speak of it. */
  surprises(): { found: { icon: string; name: string; text: string }[]; all: boolean } | undefined;
  /** Lets it shake once, to try it. */
  rumble(): void;
  games: GamesView;
  /** Ends the game that this player plays. Undefined without one. */
  stopGame(): (() => void) | undefined;
  /** Undefined on maps of real places: those never leave this computer. */
  together?: TogetherView;
}
