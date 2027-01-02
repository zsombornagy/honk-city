import type { EngineInterface, Register } from 'claude-code';
import { atom, read, update } from 'claude-code';

import type { Group } from '../types';
import { parse } from './parse';

const PANE = 'todo-list';
const FILE = 'docs/todo.md';
const groups = atom({ plugin: 'todo-list', key: 'groups' } as const, [], { shape: 'groups-2' });

const MARKS = { done: '✓', now: '▶', next: '○', idea: '?' } as const;

/** The version of the file that is shown, so that it is only read again after a change. */
let shown = '';

async function look($: EngineInterface): Promise<boolean> {
  let text = '',
    seen = 'none';
  try {
    const { mtimeMs, size } = await $.fs.stat(FILE);
    seen = `${mtimeMs} ${size}`;
    if (seen === shown) return true;
    text = await $.fs.read(FILE);
  } catch {
    seen = 'none';
    if (shown === seen) return false;
  }
  shown = seen;
  await update($, groups, () => parse(text));
  return seen !== 'none';
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'todo', description: 'Show the to-do list of this project beside the chat' });
    if (await look($)) void $.ui.open({ id: PANE, title: 'To do' });
    $.clock.every(2000, () => void look($));
    return next(e);
  });

  on('command.run', { command: 'todo' }, async ($) => {
    const found = await look($);
    await $.ui.open({ id: PANE, title: 'To do' });
    return { text: found ? 'The to-do list is open.' : `There is no ${FILE} here.` };
  });

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e);
    const all: Group[] = await read($, groups);
    if (!all.length) return <Text dimColor>No {FILE} here.</Text>;
    // Ideas are no tasks: they are not counted, and stand below everything else.
    const isIdea = (g: Group) => g.items.every((i) => i.state === 'idea'),
      items = all.flatMap((g) => g.items).filter((i) => i.state !== 'idea'),
      ideas = all.filter(isIdea),
      count = (of: Group['items']) => of.filter((i) => i.state === 'done').length;

    return (
      <Box flexDirection="column">
        <Text bold>
          {count(items)} of {items.length} done
        </Text>
        {all
          .filter((g) => !isIdea(g))
          .map((group) => {
            const done = count(group.items),
              isDone = done === group.items.length,
              isNow = !isDone && group.items.some((i) => i.state !== 'next');
            return (
              <Box flexDirection="column" marginTop={1}>
                <Text bold color={isDone ? 'success' : isNow ? 'warning' : 'text'}>
                  {isDone ? '✓ ' : ''}
                  {group.title} {isDone ? '' : `${done}/${group.items.length}`}
                </Text>
                {!isDone &&
                  group.items.map((item) => (
                    <Box flexDirection="row" gap={1}>
                      <Text color={item.state === 'done' ? 'success' : item.state === 'now' ? 'warning' : 'text'}>
                        {MARKS[item.state]}
                      </Text>
                      <Text dimColor={item.state === 'done'}>{item.text}</Text>
                    </Box>
                  ))}
              </Box>
            );
          })}
        {ideas.map((group) => (
          <Box flexDirection="column" marginTop={1}>
            <Text bold>{group.title}</Text>
            {group.items.map((item) => (
              <Box flexDirection="row" gap={1}>
                <Text dimColor>{MARKS.idea}</Text>
                <Text>{item.text}</Text>
              </Box>
            ))}
          </Box>
        ))}
      </Box>
    );
  });
};
