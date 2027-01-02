/** The choice in the menu: the game looks for itself, or somebody has decided. */
export type PictureMode = 'auto' | 'beautiful' | 'fast';
export const PICTURE_MODES: Record<PictureMode, string> = {
  auto: 'By itself',
  beautiful: 'Beautiful',
  fast: 'Fast',
};

/** How the picture is drawn. */
export interface Look {
  /** Corners and gaps are darker. That costs the most of all single things. */
  corners: boolean;
  /** Points that are drawn for each point of the page, in one direction. */
  sharp: number;
}
/** With fewer points than this one cannot read the signs any more. */
const LEAST_SHARP = 0.7;

/** All looks for a screen, from the most beautiful to the fastest one. */
export function looksFor(sharpest: number): Look[] {
  const looks = [
    { corners: true, sharp: sharpest },
    { corners: false, sharp: sharpest },
  ];
  for (let sharp = sharpest; sharp > LEAST_SHARP; ) {
    sharp = Math.max(LEAST_SHARP, sharp * 0.85);
    looks.push({ corners: false, sharp });
  }
  return looks;
}

/** Decides how beautiful the picture is: one step down when pictures come late, and up again when all is well. */
export class Quality {
  /** 0 is the most beautiful look. */
  step = 0;
  private mode?: PictureMode;
  private readonly looks: Look[];
  /** `sharpest` is what the screen can show. `show` is called whenever the look changes. */
  constructor(
    sharpest: number,
    private readonly show: (look: Look) => void,
  ) {
    this.looks = looksFor(sharpest);
  }

  /**
   * `step` is where the game has ended by itself, so that a slow computer does not have to find it out again. Who wants it fast gets at least that.
   * Returns false when this was the choice already.
   */
  choose(mode: PictureMode, step = 0): boolean {
    if (mode === this.mode) return false;
    this.mode = mode;
    this.go(mode === 'beautiful' ? 0 : Math.max(this.best, step));
    return true;
  }
  get look() {
    return this.looks[this.step];
  }
  /** Nothing is left to give up. */
  get simplest() {
    return this.step === this.looks.length - 1;
  }
  /** One step faster. Returns false when that is not possible, or when somebody wants it beautiful, whatever it costs. */
  simplify(): boolean {
    return this.mode !== 'beautiful' && this.go(this.step + 1);
  }
  /** One step more beautiful. Returns false when it is as beautiful as it may be. */
  enrich(): boolean {
    return this.step > this.best && this.go(this.step - 1);
  }

  /** Who wants it fast gets a picture without dark corners, and no more points than the page has. */
  private get best() {
    return this.mode === 'fast' ? this.looks.findIndex((l) => !l.corners && l.sharp <= 1) : 0;
  }
  private go(to: number) {
    const step = Math.min(this.looks.length - 1, Math.max(0, Math.round(to)));
    if (step === this.step) return false;
    this.step = step;
    this.show(this.look);
    return true;
  }
}
