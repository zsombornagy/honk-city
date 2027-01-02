import { expect, test } from 'claude-code/testing';

const PANE = {
  plugin: 'todo-list',
  component: 'Pane',
  requestId: 'todo-list',
  props: {
    title: 'To do',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const;

const LIST = `# To do
Some words.
## 1.0 · Old
- [x] was done
## 1.1 · Now
- [x] first
- [~] second
- [ ] third
## Ideas
- [?] a submarine
`;

test('shows the groups, what is done and what is next', async ($, on) => {
  on('command.register', () => ({ value: { command: 'todo' } }));
  on('ui.open', () => ({ value: { isPlaced: true } }));
  on('clock.every', () => new Promise(() => {}));
  on('session.start', (_, e) => ({ cwd: e.cwd }));
  on('fs.stat', () => ({ value: { kind: 'file', size: LIST.length, mtimeMs: 1 } as never }));
  on('fs.read', () => ({ value: LIST }));

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true });
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' });
  expect((await ui.find({ type: 'Text', text: /of 4/ }))?.text).toBe('2 of 4 done');
  expect((await ui.find({ type: 'Text', text: /1\.0/ }))?.text).toContain('✓');
  expect((await ui.find({ type: 'Text', text: /1\.1/ }))?.text).toContain('1/3');
  expect(await ui.find({ type: 'Text', text: /second/ })).toBeDefined();
  // An idea is shown, but it is no open task.
  expect(await ui.find({ type: 'Text', text: /submarine/ })).toBeDefined();
  expect(await ui.find({ type: 'Text', text: /0\/1/ })).toBe(undefined);
  // A group that is done is only one line.
  expect(await ui.find({ type: 'Text', text: /was done/ })).toBe(undefined);
  await ui.unmount();
});
