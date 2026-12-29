import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { stringify } from 'yaml';
import { buildFiles, loadContent } from './index.ts';

const NAMES = 'nala angada sushena mainda dvivida hanuman sugriva panasa kesari gavaksha'.split(
  ' ',
);
let dir: string;

const write = (file: string, data: unknown) => writeFileSync(join(dir, file), stringify(data));
const question = (overrides: object = {}, ref = '4.65') => ({
  id: 'q-1',
  prompt: 'Name a vanara',
  scope: 'valmiki',
  answers: NAMES.map((entity, i) => ({
    entity,
    tier: (i % 5) + 1,
    sources: [{ text: 'valmiki-ramayana', ref }],
  })),
  status: 'reviewed',
  ...overrides,
});
const errors = () => loadContent(dir).errors;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gahan-'));
  mkdirSync(join(dir, 'entities'));
  mkdirSync(join(dir, 'questions'));
  for (const id of NAMES) write(`entities/${id}.yaml`, { id, name: id });
  write('questions/q-1.yaml', question());
  write('schedule.yaml', { days: [] });
});
afterEach(() => rmSync(dir, { recursive: true }));

test('accepts good content', () => {
  expect(errors()).toEqual([]);
});

test.each<[string, () => void, RegExp]>([
  [
    'a tier out of range',
    () =>
      write(
        'questions/q-1.yaml',
        question({ answers: [{ entity: 'nala', tier: 6, sources: [{ text: 'x', ref: '1' }] }] }),
      ),
    /answers\.0\.tier/,
  ],
  [
    'an unknown field',
    () => write('entities/nala.yaml', { id: 'nala', name: 'Nala', alias: ['x'] }),
    /nala\.yaml.*alias/,
  ],
  ['broken YAML', () => writeFileSync(join(dir, 'entities/nala.yaml'), 'id: [nala'), /nala\.yaml/],
  [
    'a stray file',
    () => writeFileSync(join(dir, 'entities/nala.yml'), 'id: nala'),
    /expected a \.yaml/,
  ],
  [
    'an id that differs from the file name',
    () => write('entities/nala.yaml', { id: 'nal', name: 'Nala' }),
    /must match the file name/,
  ],
  ['a missing entity', () => rmSync(join(dir, 'entities/nala.yaml')), /no entity "nala"/],
  [
    'a repeated answer',
    () =>
      write(
        'questions/q-1.yaml',
        question({ answers: [...question().answers, ...question().answers.slice(0, 1)] }),
      ),
    /listed twice/,
  ],
  [
    'names that collide',
    () => write('entities/angada.yaml', { id: 'angada', name: 'Angada', aliases: ['Nal'] }),
    /both match "nal"/,
  ],
  [
    'too few answers',
    () => write('questions/q-1.yaml', question({ answers: question().answers.slice(0, 5) })),
    /5 answers/,
  ],
  [
    'too few tiers',
    () =>
      write(
        'questions/q-1.yaml',
        question({ answers: question().answers.map((a) => ({ ...a, tier: 1 })) }),
      ),
    /1 tiers/,
  ],
  [
    'a repeated prompt',
    () => write('questions/q-2.yaml', question({ id: 'q-2' })),
    /same prompt as q-1/,
  ],
  [
    'a reviewed question without refs',
    () => write('questions/q-1.yaml', question({}, 'TODO')),
    /unverified source ref/,
  ],
  [
    'a day without 7 questions',
    () => write('schedule.yaml', { days: [{ date: '2027-01-01', questions: ['q-1'] }] }),
    /schedule\.yaml/,
  ],
])('rejects %s', (_, breakIt, message) => {
  breakIt();
  expect(errors().join('\n')).toMatch(message);
});

function scheduleWeek(status: string) {
  const ids = [1, 2, 3, 4, 5, 6, 7].map((n) => `q-${n}`);
  for (const id of ids) {
    write(`questions/${id}.yaml`, question({ id, prompt: `Name a vanara ${id}`, status }));
  }
  return ids;
}

test('only reviewed questions can be scheduled', () => {
  write('schedule.yaml', { days: [{ date: '2027-01-01', questions: scheduleWeek('draft') }] });
  expect(errors().join('\n')).toMatch(/"q-1" is a draft/);
});

test('rejects repeated dates, repeated questions and unknown questions', () => {
  const ids = scheduleWeek('reviewed');
  const day = { date: '2027-01-01', questions: [...ids.slice(0, 5), 'q-1', 'q-9'] };
  write('schedule.yaml', { days: [day, day] });
  const found = errors().join('\n');
  expect(found).toMatch(/date is listed twice/);
  expect(found).toMatch(/question is listed twice/);
  expect(found).toMatch(/no question "q-9"/);
});

test('builds one file per day', () => {
  write('schedule.yaml', { days: [{ date: '2027-01-01', questions: scheduleWeek('scheduled') }] });
  const { content, errors: found } = loadContent(dir);
  expect(found).toEqual([]);
  const files = buildFiles(content);
  expect([...files.keys()]).toEqual(['entities.json', 'days/2027-01-01.json']);
  const day = JSON.parse(files.get('days/2027-01-01.json') ?? '');
  expect(day.questions).toHaveLength(7);
  expect(day.questions[0].answers[0]).toEqual({
    entity: { id: 'nala', name: 'nala', aliases: [] },
    tier: 1,
  });
});
