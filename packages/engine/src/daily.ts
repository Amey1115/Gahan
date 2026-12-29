import type { Schedule } from '@gahan/schema';

const DAY_MS = 24 * 60 * 60 * 1000;
/** India has no daylight saving, so a fixed offset is exact. */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The game date (YYYY-MM-DD) at an instant. Days turn over at midnight IST. */
export function gameDate(nowMs: number): string {
  return new Date(nowMs + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function msUntilNextGame(nowMs: number): number {
  const sinceMidnight = (((nowMs + IST_OFFSET_MS) % DAY_MS) + DAY_MS) % DAY_MS;
  return DAY_MS - sinceMidnight;
}

/** The questions to play at an instant, or `null` if nothing is scheduled. */
export function selectDaily(schedule: Schedule, nowMs: number): readonly string[] | null {
  const today = gameDate(nowMs);
  return schedule.days.find(({ date }) => date === today)?.questions ?? null;
}
