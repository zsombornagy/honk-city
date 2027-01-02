import type { Group, Item } from '../types';

const stateOf = (mark = ' '): Item['state'] =>
  mark === '~' ? 'now' : mark === ' ' ? 'next' : mark === '?' ? 'idea' : 'done';

/** Reads `## title` and `- [x] text`, `- [~] text`, `- [ ] text`, and `- [?] text` for an idea that nobody has decided on. Everything else is left out. */
export function parse(markdown: string): Group[] {
  const groups: Group[] = [];
  for (const line of markdown.split('\n')) {
    const [, title] = /^## (.+)/.exec(line) ?? [];
    if (title) groups.push({ title: title.trim(), items: [] });
    const [, mark, text] = /^\s*- \[([x~? ])\] (.+)/i.exec(line) ?? [];
    if (text) groups.at(-1)?.items.push({ text: text.trim(), state: stateOf(mark) });
  }
  return groups.filter((g) => g.items.length > 0);
}
