/** Around 60 pictures a second are enough. A faster screen gets every second or third picture, and the fans rest. */
const WISH = 0.0172;
/** A picture that takes longer than this is late on every screen. */
const LONGEST_WISH = 0.02;
/** Up to here a slower rhythm is hardly seen, so it is tried before the picture gets simpler. */
const STILL_FINE = 0.0225;
/** Slower than this is no fun, however even it is. */
const SLOWEST = 1 / 28;
/** Seconds in which late pictures are counted before anything is done about them. */
const WINDOW = 1.5;
/** Gaps between two moments that are looked at together, and how often a slower screen has to be seen. */
const GAPS = 20,
  SURE = 3;
/** So long all has to be well until the faster rhythm is tried again. It doubles too. */
const PATIENCE = 30;
/** So long all has to be well until the picture may get more beautiful again. Each time that was too much, it waits twice as long. */
const HOPE = 40;
/** When pictures come late so soon after that, this was the reason. */
const TRIAL = 15;
/** At the start there is still something to prepare. */
const WARM_UP = 4;

/**
 * Keeps all frames the same length. A screen shows pictures at fixed moments, so a computer that is a little too slow
 * for it swings between one and two moments for each picture, which looks worse than always two. On a fast screen every
 * picture then stays for one moment more. Where that would be too slow, the picture gets simpler first.
 */
export class Pace {
  /** One picture for this many moments of the screen. */
  every = 1;
  /** How long the last picture really was on the screen. */
  length = 0;
  /** Seconds between two moments of the screen. */
  private refresh = 1 / 60;
  private known = false;
  /** A slower screen than we know, and how often it was seen in a row. */
  private slower = { refresh: 0, seen: 0 };
  private gaps: number[] = [];
  private last = 0;
  private drawn = 0;
  /** Time that passed and was not handed out yet. */
  private debt = 0;

  private played = 0;
  private frames = 0;
  private late = 0;
  private span = 0;
  private badWindows = 0;
  private wasLong = false;
  private extra = 0;
  private steady = 0;
  private patience = PATIENCE;
  private hope = HOPE;
  /** When the picture was made more beautiful for the last time. */
  private tried = -TRIAL;
  /** It is more beautiful now than it was after the last slow moment. */
  private richer = false;

  /**
   * `simplify` makes the picture easier to draw and returns false when that is no longer possible. `enrich` takes one such step back.
   * A browser does not tell how busy the graphics card is, so trying is the only way to find out whether there is time again.
   */
  constructor(
    private readonly simplify: () => boolean,
    private readonly enrich: () => boolean = () => false,
  ) {}

  /** Somebody has chosen another picture: what was learnt about the old one does not count any more. */
  judgeAgain() {
    this.extra = this.badWindows = this.frames = this.late = this.span = this.steady = 0;
    this.patience = PATIENCE;
    this.hope = HOPE;
    this.tried = -TRIAL;
    this.richer = false;
    this.choose();
  }
  /** After a rest: the time in between does not count. */
  start(now: number) {
    this.last = this.drawn = now;
    this.debt = this.frames = this.late = this.span = 0;
    this.wasLong = false;
  }

  /** Called for every moment of the screen. Returns the seconds for the game, or undefined to leave this one out. */
  next(now: number): number | undefined {
    this.measure((now - this.last) / 1000);
    this.last = now;
    const { refresh, every } = this;
    const passed = Math.max(0, (now - this.drawn) / 1000);
    if (every > 1 && passed < (every - 0.5) * refresh) return undefined;
    this.drawn = now;
    this.length = passed;
    this.judge(passed);
    // The clock of the browser trembles a little and the screen does not, so the game gets whole moments.
    const moments = Math.round(passed / refresh);
    if (moments < 1 || Math.abs(passed - moments * refresh) > refresh * 0.2) return passed;
    this.debt += passed - moments * refresh;
    const back = this.debt * 0.05;
    this.debt -= back;
    return moments * refresh + back;
  }

  private measure(gap: number) {
    if (gap < 0.002) return;
    this.gaps.push(gap);
    if (this.gaps.length < GAPS) return;
    // Some gaps are longer because the computer was late. The short ones show the screen.
    const found = this.gaps.sort((a, b) => a - b)[GAPS / 5];
    this.gaps = [];
    const change = found / this.refresh;
    if (!this.known || change < 0.85) this.refresh = found;
    else if (Math.abs(change - 1) < 0.05) this.refresh += (found - this.refresh) * 0.2;
    else if (change > 1 && found < 0.021 && !this.trying) {
      // Another screen, or a laptop that saves its battery. Longer gaps than that are a slow computer, and after more beauty was tried it is that.
      const { slower } = this;
      slower.seen = Math.abs(found / slower.refresh - 1) < 0.05 ? slower.seen + 1 : 1;
      slower.refresh = found;
      if (slower.seen < SURE) return;
      this.refresh = found;
      this.extra = this.badWindows = this.frames = this.late = this.span = 0;
    } else return;
    this.slower.seen = 0;
    this.known = true;
    this.choose();
  }
  /** One step simpler. When it was made more beautiful before, that was too much, here or in the next town: it takes longer until the next try. */
  private plain() {
    if (!this.simplify()) return false;
    if (this.richer) this.hope *= 2;
    this.richer = false;
    return true;
  }
  /** The picture has just become more beautiful, and nobody knows yet whether that was too much. */
  private get trying() {
    return this.played - this.tried < TRIAL;
  }
  private choose() {
    this.every = Math.max(1, Math.floor(WISH / this.refresh)) + this.extra;
  }

  private judge(passed: number) {
    // One very long frame is a jump to another town. One after the other is a very slow computer.
    const long = passed > 0.25,
      alone = long && !this.wasLong;
    this.wasLong = long;
    if (alone) return;
    this.played += passed;
    if (this.played < WARM_UP) return;
    const wish = this.every * this.refresh;
    this.frames++;
    this.span += passed;
    if (passed > (this.extra ? wish : Math.min(wish, LONGEST_WISH)) * 1.15) this.late++;
    if (this.span < WINDOW) return;
    const share = this.late / this.frames;
    const { span } = this;
    this.frames = this.late = this.span = 0;
    if (share <= 0.1) {
      this.badWindows = 0;
      this.steady += span;
      // Maybe something else was busy. Try the faster rhythm again, but less and less often.
      if (this.extra && this.steady > this.patience) {
        this.extra--;
        this.steady = 0;
        this.patience *= 2;
        this.choose();
      } else if (!this.extra && this.steady > this.hope) {
        this.steady = 0;
        if (this.enrich()) {
          this.tried = this.played;
          this.richer = true;
        }
      }
      return;
    }
    this.steady = 0;
    if (++this.badWindows < 2 && share < 0.5) return;
    this.badWindows = 0;
    if (this.trying) {
      this.tried = -TRIAL;
      if (this.plain()) return;
    }
    const next = (this.every + 1) * this.refresh;
    if (next > STILL_FINE && (this.plain() || share < 0.2 || next > SLOWEST)) return;
    this.extra++;
    this.choose();
  }
}
