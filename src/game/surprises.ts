import * as THREE from 'three';
import {
  allFound,
  discover,
  foundSurprises,
  LETTER_COINS,
  LETTERS,
  SURPRISE_REWARD,
  SURPRISES,
} from '../rules/surprises';
import { addHideoutColliders, Hideouts } from '../world/hideouts';
import { catPlaces, type Discovery, HONK_CITY, inBigTown, land, planCountry } from '../world/plan';
import type { GameContext } from './context';
import type { PlayerCar } from './playerCar';

/** Seconds of driving in the dark before the owl comes, and until it comes again in a night that never ends. */
const FIRST_MAIL = 25,
  NEXT_MAIL = 300;

/** What is out there without a word about it: tells the player when something is found, and never before. */
export class Surprises {
  readonly hideouts: Hideouts;
  /** Seconds in the dark until the next letter. */
  private mail = FIRST_MAIL;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {
    const { ground, obstacles, layout, stage, sound, hud, effects } = game;
    if (HONK_CITY) addHideoutColliders(obstacles);
    this.hideouts = new Hideouts(
      catPlaces(layout.buildings, planCountry().buildings),
      (x, z, r, y) => obstacles.hit(x, z, r, y),
      (x, z, y) => ground.height(x, z, y),
    );
    stage.scene.add(this.hideouts.group);
    this.hideouts.onFound = (what) => this.found(what);
    this.hideouts.onSound = (name, volume) => {
      if (volume > 0.02) sound.surprise(name, volume);
    };
    this.hideouts.onSay = (text, x, y, z) => hud.say(text, new THREE.Vector3(x, y, z), 1.8);
    this.hideouts.onPuff = (x, y, z, size) => effects.puffs.add(x, y, z, size);
  }

  /** `free` is without a job and without the police: then there is time for a letter. */
  update(dt: number, speed: number, free: boolean) {
    const { player, hideouts, game } = this,
      { sound, stage } = game,
      c = player.physics;
    if (player.aloft) {
      sound.level('purr', 0, dt);
      return;
    }
    const { keep, contact } = hideouts.update(dt, player.outline);
    c.vx *= keep;
    c.vz *= keep;
    if (keep < 0.97) player.shake = Math.max(player.shake, 0.3);
    if (contact) player.hitThing(contact);
    sound.level('purr', hideouts.purr * 0.8, dt);

    const { night } = stage.light,
      { owl } = hideouts;
    if (night < 0.3) {
      this.mail = FIRST_MAIL;
      if (owl.busy) owl.leave();
      return;
    }
    const over = land.roads.overAt(c.x, c.z);
    if (!free || night < 0.7 || speed < 4 || owl.busy || (over && Math.abs(over.y - c.y) < 5)) return;
    this.mail -= dt;
    // It lives where it is dark and quiet. In a big town it waits until the car is out on the land.
    if (this.mail > 0 || inBigTown(c.x, c.z)) return;
    this.mail = NEXT_MAIL;
    owl.come(Math.atan2(c.vx, c.vz));
  }
  honk() {
    const { x, z } = this.player.physics;
    this.hideouts.honk(x, z);
  }
  /** For the menu: nothing at all until something is found, and never how much there is. */
  get known() {
    const { surprises } = this.game.save;
    return surprises.length ? { found: foundSurprises(surprises), all: allFound(surprises) } : undefined;
  }

  private found(what: Discovery) {
    const { save, sound, hud } = this.game,
      isNew = discover(save, what);
    if (what === 'owl') {
      const letter = LETTERS[save.letters % LETTERS.length];
      save.letters++;
      if (!isNew) save.money += LETTER_COINS;
      sound.coin();
      hud.toast('✉️ A letter, for you!', `“${letter}”`, true, 9);
    } else if (isNew) {
      const { icon, name, text } = SURPRISES[what];
      hud.toast(`${icon} ${name}`, `${text} +${SURPRISE_REWARD} coins`, true, 5.5);
    } else return;
    if (isNew) sound.fanfare();
    this.game.store();
  }
}
