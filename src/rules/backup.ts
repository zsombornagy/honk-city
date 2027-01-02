import { mend, migrate, SAVE_VERSION, type Save } from './save';

/** What a file with somebody's progress looks like. Only `progress` counts; the rest tells people what they have found. */
interface BackupFile {
  game: string;
  about: string;
  /** The day and the time, as 2027-01-31 23:59: somebody may save twice on one day. */
  when: string;
  progress: string;
  /** Belongs to `progress`: with a changed letter it does not fit any more. */
  seal: string;
}
const GAME = 'Honk City',
  ABOUT = 'Your progress. To get it back: open the game, Settings, "Load from a file".';

/** What is in a file, or why it cannot be used. */
export type Unpacked = { save: Save; when: string } | { trouble: string };
const TROUBLE = {
  other: 'This is not a file with progress of Honk City.',
  damaged: 'Something in this file was changed or got lost, so it cannot be loaded. Do you have another copy?',
  newer: 'This file is from a newer version of the game. Load the page again, and then the file.',
};

/** A number that depends on every letter. */
function sealOf(text: string): string {
  let a = 0x811c9dc5,
    b = 0x1b873593;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193);
    b = Math.imul(b ^ (text.charCodeAt(i) + i), 0x5bd1e995) ^ (b >>> 13);
  }
  return [a, b].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
}
/** The same again makes it readable. This hides nothing from somebody who really wants to know: it only keeps the coins from standing there as a plain number. */
function stir(bytes: Uint8Array): Uint8Array {
  let dice = 20_270_101;
  return bytes.map((byte) => {
    dice = (Math.imul(dice, 1_103_515_245) + 12_345) | 0;
    return byte ^ ((dice >>> 16) & 255);
  });
}
const toLetters = (bytes: Uint8Array) => {
  let all = '';
  for (const byte of bytes) all += String.fromCharCode(byte);
  return btoa(all);
};
const toBytes = (letters: string) => Uint8Array.from(atob(letters), (c) => c.charCodeAt(0));

const two = (n: number) => String(n).padStart(2, '0'),
  timeText = (t: Date) =>
    `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())} ${two(t.getHours())}:${two(t.getMinutes())}`;

/** The text of the file. `now` is when it was asked for. */
export function pack(save: Save, now: Date): string {
  const progress = toLetters(stir(new TextEncoder().encode(JSON.stringify(save)))),
    file: BackupFile = {
      game: GAME,
      about: ABOUT,
      when: timeText(now),
      progress,
      seal: sealOf(progress),
    };
  return JSON.stringify(file, null, 2);
}
/** With the time: two files of one day must not be mixed up. */
export const backupName = (now: Date) => `honk-city-${timeText(now).replace(/[ :]/g, '-')}.json`;

export function unpack(text: string): Unpacked {
  let file: Partial<BackupFile>;
  try {
    file = JSON.parse(text);
  } catch {
    return { trouble: TROUBLE.other };
  }
  if (file?.game !== GAME || typeof file.progress !== 'string') return { trouble: TROUBLE.other };
  if (file.seal !== sealOf(file.progress)) return { trouble: TROUBLE.damaged };
  try {
    const old = JSON.parse(new TextDecoder().decode(stir(toBytes(file.progress))));
    if (Number(old.version) > SAVE_VERSION) return { trouble: TROUBLE.newer };
    return { save: mend(migrate(old)), when: String(file.when ?? '') };
  } catch {
    return { trouble: TROUBLE.damaged };
  }
}

/**
 * What this computer keeps when it gets the progress of a file: a wheel that is set up here, because that of another computer may have another name, and how
 * beautiful the picture can be.
 */
export const merged = (file: Save, here: Save): Save => ({
  ...file,
  bindings: here.bindings ?? file.bindings,
  picture: here.picture,
  pictureStep: here.pictureStep,
});
