import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('../src/ui/loadingTimes', () => ({ showTimes() {} }));

const track = { style: { transform: '' } };
beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  track.style.transform = '';
  const element = { ...track, setAttribute() {}, textContent: '', hidden: false },
    screen = { ...element, querySelector: (what: string) => (what === '.track' ? track : { ...element }) };
  vi.stubGlobal('document', { hidden: true, querySelector: () => screen });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const at = () => Number(/[\d.]+/.exec(track.style.transform)?.[0]);

it('drives in whole pieces, and still arrives where the work is when nothing else is said for a while', async () => {
  const { progress } = await import('../src/ui/loading');
  void progress(0.1);
  expect(at()).toBe(10);
  await vi.advanceTimersByTimeAsync(200);
  void progress(0.4);
  await vi.advanceTimersByTimeAsync(100);
  void progress(0.6);
  // In the middle of a piece nothing changes.
  expect(at()).toBe(10);
  await vi.advanceTimersByTimeAsync(210);
  expect(at()).toBe(60);
  // The end does not wait.
  void progress(1);
  expect(at()).toBe(100);
  await vi.advanceTimersByTimeAsync(2000);
  expect(at()).toBe(100);
});
