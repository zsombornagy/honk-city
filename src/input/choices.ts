/** What each use has: a key, or the number of a button. */
export type Choices<U extends string, T> = Partial<Record<U, T>>;

/**
 * The usual keys or buttons, with what the player has changed. Only changes are saved, so somebody who never changed anything gets what a
 * newer game thinks is best. One key does one thing: what the player has chosen wins against what is usual.
 */
export function chosen<U extends string, T>(usual: Record<U, T>, changed: Choices<U, T>): Choices<U, T> {
  const all: Choices<U, T> = {},
    taken = new Set<T>(),
    uses = Object.keys(usual) as U[];
  const give = (use: U, value: T | undefined) => {
    if (value === undefined || taken.has(value)) return;
    taken.add(value);
    all[use] = value;
  };
  for (const use of uses) give(use, changed[use]);
  for (const use of uses) if (all[use] === undefined) give(use, usual[use]);
  return all;
}

/**
 * Gives something to a use. If another one had it, the two swap, so that nothing is left without a key. `swapped` is that other one.
 */
export function choose<U extends string, T>(
  usual: Record<U, T>,
  changed: Choices<U, T>,
  use: U,
  value: T,
): { changed: Choices<U, T>; swapped?: U } {
  const now = chosen(usual, changed),
    swapped = (Object.keys(now) as U[]).find((u) => u !== use && now[u] === value),
    next: Choices<U, T> = { ...now, [use]: value };
  if (swapped) {
    if (now[use] === undefined) delete next[swapped];
    else next[swapped] = now[use];
  }
  for (const u of Object.keys(next) as U[]) if (next[u] === usual[u]) delete next[u];
  return { changed: next, swapped };
}
