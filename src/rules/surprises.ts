import type { Discovery } from '../world/plan';

export const SURPRISE_REWARD = 15;
interface Surprise {
  icon: string;
  name: string;
  /** What one reads when it is found, and later in the menu. */
  text: string;
}
/**
 * Things that nobody tells the player about: no task, no pin on the map, and no word in the menu before the first one is
 * found. The ids are in the saves.
 */
export const SURPRISES: Record<Discovery, Surprise> = {
  cat: { icon: '🐈', name: 'A cat', text: 'It lives here. You are only visiting.' },
  bigCat: { icon: '😺', name: 'The very big cat', text: 'Sleeps all day. Stop next to it and listen.' },
  train: {
    icon: '🚂',
    name: 'Clack Junction',
    text: 'A train for somebody with very big hands. It answers your horn.',
  },
  bricks: { icon: '🧱', name: 'The giant’s playroom', text: 'Drive through. Somebody will build it up again.' },
  cubes: { icon: '🌳', name: 'The square meadow', text: 'Whoever made this had no round pieces left.' },
  gem: { icon: '💎', name: 'Something that glitters', text: 'It pays to look inside a hill.' },
  wall: { icon: '🚪', name: 'Yard 7½', text: 'Some walls only look like walls. Do not slow down.' },
  broom: { icon: '🧹', name: 'A tidy broom', text: 'It does the yard by itself. Honk, and it was never moving.' },
  owl: { icon: '🦉', name: 'Night mail', text: 'Some letters only come when it is dark.' },
};
const known = (id: string): id is Discovery => id in SURPRISES;

/** Those that were found, in the order in which that happened. */
export const foundSurprises = (ids: readonly string[]) => ids.filter(known).map((id) => SURPRISES[id]);
export const allFound = (ids: readonly string[]) => Object.keys(SURPRISES).every((id) => ids.includes(id));
/** Puts it into the save. False when it was there already. */
export function discover(save: { surprises: string[]; money: number }, id: Discovery): boolean {
  if (save.surprises.includes(id)) return false;
  save.surprises.push(id);
  save.money += SURPRISE_REWARD;
  return true;
}

/** What the owl brings, one after the other. */
export const LETTERS = [
  'Dear driver, your wish for a flying car has arrived. Please wait until your car has grown feathers.',
  'Dear driver, the moon asks you to turn down your headlights. It was here first.',
  'You are invited to the Midnight Tea of Very Quiet Cars. Please bring a biscuit and no horn.',
  'Dear driver, we have your left sock. The thief says sorry. Kind of.',
  'Dear driver, somebody has painted a door that looks like a wall. Or was it the other way round?',
  'Homework for tonight: look up, and count the stars that are looking back.',
  'Dear driver, your potion is ready: hot chocolate, two spoons, stir against the clock.',
  'Dear driver, this letter is empty. The ink was invisible. It was a very good joke, too.',
];
export const LETTER_COINS = 5;
