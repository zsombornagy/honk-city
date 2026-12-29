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
}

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
    const all = await use<PlaceMap[]>('readonly', (s) => s.getAll());
    return all.map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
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
  const map = readPlace(data);
  try {
    await use('readwrite', (s) => s.put(map));
  } catch {
    throw new Error('This browser has no room for the map.');
  }
  return { id: map.id, name: map.name };
}
export async function removeMap(id: string) {
  await use('readwrite', (s) => s.delete(id));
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
    const map = await use<unknown>('readonly', (s) => s.get(id));
    return readPlace(map);
  } catch (error) {
    giveUpMap(error);
    return undefined;
  }
}
/** Back to Honk City, which always works. */
export function giveUpMap(error: unknown) {
  console.error(error);
  try {
    chooseMap();
    sessionStorage.setItem(TROUBLE, error instanceof Error ? error.message : 'Something is wrong with it.');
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
