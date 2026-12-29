import { expect, test } from 'vitest';
import { gameDate, msUntilNextGame, scoreGame, selectDaily } from './index.ts';

test('scores by tier, with nothing for a miss', () => {
  expect(scoreGame([1, 2, 3, 4, 5, null, null])).toBe(260);
  expect(scoreGame([5, 5, 5, 5, 5, 5, 5])).toBe(700);
  expect(scoreGame([])).toBe(0);
});

const BEFORE = Date.parse('2027-01-01T18:29:59.999Z');
const MIDNIGHT = Date.parse('2027-01-01T18:30:00Z');

test('the day turns over at midnight IST', () => {
  expect(gameDate(BEFORE)).toBe('2027-01-01');
  expect(gameDate(MIDNIGHT)).toBe('2027-01-02');
  expect(msUntilNextGame(BEFORE)).toBe(1);
  expect(msUntilNextGame(MIDNIGHT)).toBe(24 * 60 * 60 * 1000);
});

test('selects the scheduled questions for the day', () => {
  const schedule = { days: [{ date: '2027-01-02', questions: ['a'] }] };
  expect(selectDaily(schedule, MIDNIGHT)).toEqual(['a']);
  expect(selectDaily(schedule, BEFORE)).toBeNull();
});
