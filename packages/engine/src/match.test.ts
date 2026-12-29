import type { Entity, PlayableQuestion } from '@gahan/schema';
import { describe, expect, test } from 'vitest';
import { createMatcher, findCollisions, fold, normalise } from './index.ts';
import { editDistance } from './match.ts';

const entity = (name: string, ...aliases: string[]): Entity => ({
  id: name.toLowerCase(),
  name,
  aliases,
});
const question = (
  answers: Entity[],
  rejects: PlayableQuestion['rejects'] = [],
): PlayableQuestion => ({
  id: 'q',
  prompt: 'Name one',
  scope: 'test',
  answers: answers.map((item) => ({ entity: item, tier: 3 })),
  rejects,
});
const matched = (entityId: string) => ({ kind: 'match', entityId, tier: 3 });

describe('normalise and fold', () => {
  test('an honorific alone is kept', () => {
    expect(normalise('Shri')).toBe('shri');
    expect(normalise('Shri Rama')).toBe('rama');
  });
  test('Devanagari vowel signs survive', () => {
    expect(normalise('सीता')).toBe('सीता');
    expect(normalise('नल')).not.toBe(normalise('नील'));
  });
  test('short names keep their final a', () => {
    expect(fold('Aja')).toBe('aja');
    expect(fold('Rama')).toBe(fold('Ram'));
  });
});

test.each([
  ['nala', 'nala', 0],
  ['nala', 'nila', 1],
  ['sushena', 'sushean', 1],
  ['', 'abc', 3],
  ['abc', '', 3],
])('editDistance(%j, %j) is %i', (a, b, expected) => {
  expect(editDistance(a, b)).toBe(expected);
});

describe('matching', () => {
  test('uses aliases and Devanagari', () => {
    const match = createMatcher(question([{ ...entity('Arjuna', 'Partha'), devanagari: 'अर्जुन' }]));
    expect(match('Partha')).toEqual(matched('arjuna'));
    expect(match('अर्जुन')).toEqual(matched('arjuna'));
  });

  test.each(['', '   ', '?!'])('treats %j as unknown', (input) => {
    expect(createMatcher(question([entity('Nala')]))(input).kind).toBe('unknown');
  });

  test('gives the reason for a known wrong answer, typos included', () => {
    const reason = 'Jambavan is a bear, not a vanara';
    const match = createMatcher(question([entity('Nala')], [{ match: 'Jambavan', reason }]));
    expect(match('Jambavan')).toEqual({ kind: 'rejected', reason });
    expect(match('Jambvan')).toEqual({ kind: 'rejected', reason });
  });

  test('short names get no typo allowance', () => {
    const match = createMatcher(question([entity('Nala')]));
    expect(match('Nela')).toEqual({ kind: 'unknown', text: 'Nela' });
  });

  test('two typos are allowed only in long names', () => {
    const match = createMatcher(question([entity('Sushena'), entity('Dhrishtadyumna')]));
    expect(match('Sosheni').kind).toBe('unknown');
    expect(match('Dristadyumna')).toEqual(matched('dhrishtadyumna'));
  });

  test('never guesses between two near names', () => {
    const match = createMatcher(question([entity('Shalya'), entity('Shalva')]));
    expect(match('Shalma').kind).toBe('unknown');
    expect(match('Shalva')).toEqual(matched('shalva'));
  });

  test('another real name is not a typo for an answer', () => {
    const shalya = entity('Shalya');
    const match = createMatcher(question([shalya]), [shalya, entity('Shalva')]);
    expect(match('Shalva')).toEqual({ kind: 'rejected' });
    expect(match('Shalyaa')).toEqual(matched('shalya'));
  });

  test('does not guess when two answers share a name', () => {
    const arjuna = entity('Arjuna', 'Krishna');
    const krishna = entity('Krishna');
    expect(createMatcher(question([arjuna, krishna]))('Krishna').kind).toBe('unknown');
    expect(createMatcher(question([entity('Nala')]), [arjuna, krishna])('Krishna')).toEqual({
      kind: 'rejected',
    });
  });
});

describe('findCollisions', () => {
  test('reports names equal after folding, across answers and rejects', () => {
    expect(findCollisions(question([entity('Uttara'), entity('Uttar')]))).toHaveLength(1);
    expect(
      findCollisions(question([entity('Nala')], [{ match: 'Nal', reason: 'x' }])),
    ).toHaveLength(1);
  });
  test('ignores repeated spellings of one entity', () => {
    expect(findCollisions(question([entity('Bhima', 'Bheem'), entity('Nala')]))).toEqual([]);
  });
});
