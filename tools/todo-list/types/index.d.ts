export type Item = { text: string; state: 'done' | 'now' | 'next' | 'idea' };
export type Group = { title: string; items: Item[] };

declare module 'claude-code' {
  interface PluginState {
    'todo-list': { groups: Shaped<Group[]> };
  }
}
