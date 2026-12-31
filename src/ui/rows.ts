/** Where a button is on the screen. */
export type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

const high = (b: Box) => b.bottom - b.top;
/** Two boxes stand beside each other when they share more than half of the height of the lower one. */
const beside = (a: Box, b: Box) =>
  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(high(a), high(b)) / 2;

/**
 * The button in the next row below (`way` 1) or above (-1), as near to `column` as possible: that is where the last step to
 * the side ended, so that a wide button in between does not lead to another column. After the last row comes the first one.
 */
export function otherRow(boxes: readonly Box[], from: number, way: 1 | -1, column: number): number {
  const here = boxes[from],
    middle = (b: Box) => (b.top + b.bottom) / 2,
    others = boxes.map((b, i) => ({ b, i })).filter(({ b }) => !beside(b, here));
  if (!others.length) return from;
  const further = others.filter(({ b }) => (middle(b) - middle(here)) * way > 0),
    // Nothing further on: from the other end again.
    all = further.length ? further : others,
    first = all.reduce((a, c) => ((middle(c.b) - middle(a.b)) * way < 0 ? c : a)),
    far = ({ b }: { b: Box }) =>
      Math.max(b.left - column, column - b.right, 0) + Math.abs((b.left + b.right) / 2 - column) / 1000;
  return all.filter(({ b }) => beside(b, first.b)).reduce((a, c) => (far(c) < far(a) ? c : a)).i;
}
