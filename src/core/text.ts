/** Seconds as minutes and seconds, 1:05. */
export const clockText = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
/** Without the numbers of the maker that a browser puts behind the name of a controller. */
export const shortName = (id: string) => id.replace(/\(.*\)/, '').trim() || id;
