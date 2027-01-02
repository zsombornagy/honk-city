import { exchange, onSavedElsewhere, type Save, savedElsewhere, store } from '../rules/save';
import type { Hud } from '../ui/hud';

/** Writes the progress into the browser, and looks after what can go wrong with it: another tab, or a browser that keeps nothing. */
export class Keeper {
  /** The game was played in another tab since, or a file has replaced the progress. So this one must not save any more. */
  private outdated = false;
  private notKept = false;
  private told = false;
  private stop = () => {};

  constructor(
    private readonly save: Save,
    private readonly hud: Hud,
    /** Somebody can see the game, and no menu is in front of it. */
    private readonly seen: () => boolean,
  ) {}

  store() {
    if (this.outdated) return;
    if (savedElsewhere()) {
      this.giveWay();
      return;
    }
    this.notKept = !store(this.save);
    this.tell();
  }
  /** Says it once, and when somebody can see it. */
  tell() {
    if (!this.notKept || this.told || !this.seen()) return;
    this.told = true;
    this.hud.toast('💾 This browser keeps no progress', 'You can play, but next time you start again.', false, 6);
  }
  /** Starts again with the progress of a file. What this game knows must not be written over it on the way out. */
  startWith(save: Save): boolean {
    if (!exchange(save)) return false;
    this.outdated = true;
    location.reload();
    return true;
  }
  /** Two tabs with one save: the one that was played last is right, and the other one stops and starts again from there. */
  watchOtherTabs(stop: () => void) {
    this.stop = stop;
    const look = () => {
      if (!this.outdated && savedElsewhere()) this.giveWay();
      else this.catchUp();
    };
    onSavedElsewhere(() => this.giveWay());
    addEventListener('focus', look);
    // Also when the browser brings back a page that it had put aside: nobody has told that one anything.
    addEventListener('pageshow', look);
    document.addEventListener('visibilitychange', look);
  }
  private giveWay() {
    this.outdated = true;
    this.stop();
    this.catchUp();
  }
  private catchUp() {
    if (this.outdated && !document.hidden && document.hasFocus()) location.reload();
  }
}
