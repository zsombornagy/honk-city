/** Time of day in Honk City: hours from 0 to 24. No clock on the wall, only the sun and the moon care. */

/** The sun is up from about here to there. */
export const SUNRISE = 6,
  SUNSET = 19.5;
/** How long day and night take for the player, in seconds. The night is shorter: it is beautiful, but it is night. */
const DAY_LASTS = 11 * 60,
  NIGHT_LASTS = 5 * 60;

export const wrapHour = (hour: number) => ((hour % 24) + 24) % 24;
export const isDay = (hour: number) => hour >= SUNRISE && hour < SUNSET;

/** What time it is `seconds` later. */
export function later(hour: number, seconds: number): number {
  const day = SUNSET - SUNRISE;
  return wrapHour(hour + seconds * (isDay(hour) ? day / DAY_LASTS : (24 - day) / NIGHT_LASTS));
}

/** The same for somebody who counts the days as well: a new one begins at midnight. */
export function passTime(at: { hour: number; day: number }, seconds: number) {
  const hour = later(at.hour, seconds);
  if (hour < at.hour) at.day++;
  at.hour = hour;
}

/** The choice in the menu: time goes on, or it stays at one hour. */
export type DayMode = 'passes' | 'dawn' | 'day' | 'evening' | 'night';
export const DAY_MODES: Record<DayMode, { name: string; hour?: number }> = {
  passes: { name: 'Goes by' },
  dawn: { name: 'Dawn', hour: 6.6 },
  day: { name: 'Day', hour: 10 },
  evening: { name: 'Evening', hour: 18.7 },
  night: { name: 'Night', hour: 22.5 },
};
/** For the display: whole ten minutes, so that it does not change all the time. */
export function hourText(hour: number): string {
  const tens = Math.floor(wrapHour(hour) * 6 + 1e-6);
  return `${Math.floor(tens / 6)}:${tens % 6}0`;
}
