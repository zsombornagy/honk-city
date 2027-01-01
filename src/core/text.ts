/** The number and its unit stay on one line: the space between them does not break. */
export const metresText = (m: number) => `${m}\u00a0m`;
export const distanceText = (m: number) => (m < 1000 ? metresText(m) : `${(m / 1000).toFixed(1)}\u00a0km`);
/** Seconds as minutes and seconds, 1:05. */
export const clockText = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
/** Without the numbers of the maker that a browser puts behind the name of a controller. */
export const shortName = (id: string) => id.replace(/\(.*\)/, '').trim() || id;
