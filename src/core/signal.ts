/** Tells others that something happened, without knowing who they are. */
export class Signal<Args extends unknown[] = []> {
  private readonly listeners: ((...args: Args) => void)[] = [];
  on(listener: (...args: Args) => void) {
    this.listeners.push(listener);
  }
  emit(...args: Args) {
    for (const listener of this.listeners) listener(...args);
  }
}
