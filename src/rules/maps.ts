import { type PlaceMap, readPlace } from '../world/plan/place/format';

/** Map files are too big for the save, so they lie in a database of the browser. Only this browser has them. */
const DATABASE = 'honk-city',
  STORE = 'maps',
  /** Which map is played. Empty is Honk City. */
  CHOSEN = 'honk-city-map',
  /** Why the last map could not be played: told once, after the page was loaded again. */
  TROUBLE = 'honk-city-map-trouble';
/** No map of a village is that big: somebody has picked a film. */
const BIGGEST = 20e6;

export interface KnownMap {
  id: string;
  name: string;
  /** How much there is, to tell two villages with the same name apart. */
  roads: number;
  buildings: number;
  /** When this file was added. A newer file of the same map has the same id, and maybe the same name. Files from before 2.31.3 have none. */
  added?: number;
}
/** As it lies in the database. */
type KeptMap = PlaceMap & { added?: number };
/**
 * The map that a newer file has replaced. It is kept until the new one was seen working, because a file can be fine and
 * its world still impossible. No map has such an id: see `readPlace`.
 */
interface Before {
  id: string;
  map: KeptMap;
}
const beforeOf = (id: string) => `${id}~before`;
const isBefore = (m: KeptMap | Before): m is Before => m.id.endsWith(beforeOf(''));
/**
 * The map that this tab is trying out, as it was in the database. Another tab may choose another map meanwhile, or put a newer file in the place of this one, and then what happens here
 * says nothing about that.
 */
let tried: { id: string; map: unknown } | undefined;
const isTried = (map: unknown) => JSON.stringify(map) === JSON.stringify(tried?.map);
const known = ({ id, name, roads, buildings, added }: KeptMap): KnownMap => ({
  id,
  name,
  roads: roads.length,
  buildings: buildings.length,
  added,
});

function open(): Promise<IDBDatabase> {
  return new Promise((done, fail) => {
    const ask = indexedDB.open(DATABASE, 1);
    ask.onupgradeneeded = () => ask.result.createObjectStore(STORE, { keyPath: 'id' });
    ask.onsuccess = () => done(ask.result);
    ask.onerror = () => fail(ask.error);
  });
}
async function use<T>(mode: IDBTransactionMode, ask: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((done, fail) => {
      const work = db.transaction(STORE, mode),
        request = ask(work.objectStore(STORE));
      // Only a finished transaction is really on the disk.
      work.oncomplete = () => done(request.result);
      work.onerror = work.onabort = () => fail(work.error);
    });
  } finally {
    db.close();
  }
}

/** All maps that were opened in this browser. None when it keeps nothing. */
export async function knownMaps(): Promise<KnownMap[]> {
  try {
    const all = await use<(KeptMap | Before)[]>('readonly', (s) => s.getAll());
    return all.flatMap((m) => (isBefore(m) ? [] : [known(m)])).sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}
/** Reads a map file and keeps it. Throws an error that a player can read. */
export async function addMap(file: Blob): Promise<KnownMap> {
  if (file.size > BIGGEST) throw new Error('This file is too big for a map.');
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('This is not a map for this game.');
  }
  const map: KeptMap = { ...readPlace(data), added: Date.now() };
  try {
    await use('readwrite', (s) => {
      const old: IDBRequest<KeptMap | undefined> = s.get(map.id);
      old.onsuccess = () => {
        s.put(map);
        if (!old.result) return;
        // One that is there already is better: what replaced it was never seen working.
        const { result } = old,
          kept = s.getKey(beforeOf(map.id));
        kept.onsuccess = () => {
          if (kept.result === undefined) s.put({ id: beforeOf(map.id), map: result } satisfies Before);
        };
      };
      return old;
    });
  } catch {
    throw new Error('This browser has no room for the map.');
  }
  return known(map);
}
/** Removes the map that was on the list. False when another tab has put a newer file in its place meanwhile: nobody has asked to remove that one. */
export async function removeMap({ id, added }: KnownMap): Promise<boolean> {
  let removed = true;
  await use('readwrite', (s) => {
    const now: IDBRequest<KeptMap | undefined> = s.get(id);
    now.onsuccess = () => {
      removed = !now.result || now.result.added === added;
      if (!removed) return;
      s.delete(beforeOf(id));
      s.delete(id);
    };
    return now;
  });
  return removed;
}
/** The map works, so the one that it replaced is not needed any more. */
export async function keepMap() {
  if (!tried) return;
  const { id } = tried;
  await use('readwrite', (s) => {
    const kept = s.getKey(beforeOf(id));
    kept.onsuccess = () => {
      if (kept.result === undefined) return;
      const now = s.get(id);
      now.onsuccess = () => {
        if (isTried(now.result)) s.delete(beforeOf(id));
      };
    };
    return kept;
  }).catch(() => {});
}
/** Puts back what the map has replaced. Says whether there was something, or that a newer file is there by now: that one deserves a try of its own. */
async function bringBack(id: string): Promise<'back' | 'nothing' | 'newer'> {
  let result: 'back' | 'nothing' | 'newer' = 'nothing';
  await use<unknown>('readwrite', (s) => {
    const now: IDBRequest<unknown> = s.get(id);
    now.onsuccess = () => {
      if (!isTried(now.result)) {
        result = 'newer';
        return;
      }
      const kept: IDBRequest<Before | undefined> = s.get(beforeOf(id));
      kept.onsuccess = () => {
        if (!kept.result) return;
        s.put(kept.result.map);
        s.delete(beforeOf(id));
        result = 'back';
      };
    };
    return now;
  });
  return result;
}

/** The map to play from the next time the page is loaded. Without an id it is Honk City. */
export function chooseMap(id?: string) {
  if (id) localStorage.setItem(CHOSEN, id);
  else localStorage.removeItem(CHOSEN);
}
/** The map that was chosen, or undefined for Honk City. A map that is gone or damaged is Honk City as well. */
export async function chosenMap(): Promise<PlaceMap | undefined> {
  try {
    const id = localStorage.getItem(CHOSEN);
    if (!id) return undefined;
    tried = { id, map: undefined };
    tried.map = await use<unknown>('readonly', (s) => s.get(id));
    return readPlace(tried.map);
  } catch (error) {
    await giveUpMap(error);
    return undefined;
  }
}
/** Back to Honk City, which always works. If the map has replaced an older one, that one is there again. */
export async function giveUpMap(error: unknown) {
  console.error(error);
  try {
    const id = tried?.id,
      why = error instanceof Error ? error.message : 'Something is wrong with it.',
      before = id ? await bringBack(id).catch(() => 'nothing') : 'nothing';
    if (before === 'newer') return;
    if (localStorage.getItem(CHOSEN) === id) chooseMap();
    sessionStorage.setItem(TROUBLE, before === 'back' ? `${why} The one you had before is back.` : why);
  } catch {
    /* a browser that keeps nothing has no maps either */
  }
}
export function mapTrouble(): string | undefined {
  try {
    const text = sessionStorage.getItem(TROUBLE) ?? undefined;
    sessionStorage.removeItem(TROUBLE);
    return text;
  } catch {
    return undefined;
  }
}
