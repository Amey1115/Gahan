import type { Entity } from '@gahan/schema';
import { describe, expect, test } from 'vitest';
import { createMatcher } from './index.ts';

// Real spellings players type. Add a row whenever a valid answer is wrongly refused.
const SPELLINGS: Record<string, string[]> = {
  Bhima: ['Bheem', 'Bhim', 'Bheema', 'BHIMA', ' bhima '],
  Angada: ['Angad', 'Aṅgada', 'Angadha'],
  Krishna: ['Krishnaa', 'Krishnaaa', 'Krsna', 'Kṛṣṇa', 'Shri Krishna', 'Lord Krishna', 'Krishn'],
  Draupadi: ['Draupadee', 'Drupadi', 'Dropadi', 'Draupadī'],
  Kaikeyi: ['Kekeyi', 'Kaikeyee', 'Kaikayi'],
  Sita: ['Seeta', 'Seetha', 'Sītā', 'Sita.'],
  Vishvamitra: ['Vishwamitra', 'Viswamitra', 'Viśvāmitra', 'Rishi Vishwamitra', 'Vishwamitr'],
  Dhrishtadyumna: ['Dhrstadyumna', 'Dhristadyumna', 'Drishtadyumna', 'Dhṛṣṭadyumna'],
  Ashvatthama: ['Ashwathama', 'Aswatthama', 'Ashwatthaama'],
  Surpanakha: ['Shurpanakha', 'Śūrpaṇakhā', 'Surpanaka', 'Shoorpanakha'],
  Kumbhakarna: ['Kumbhkaran', 'Kumbakarna', 'Kumbhakarn'],
};

const slug = (name: string) => name.toLowerCase();
const entities: Entity[] = Object.keys(SPELLINGS).map((name) => ({
  id: slug(name),
  name,
  aliases: [],
}));
const match = createMatcher({
  id: 'spellings',
  prompt: 'Name anyone',
  scope: 'test',
  answers: entities.map((entity) => ({ entity, tier: 1 })),
  rejects: [],
});

describe.each(Object.entries(SPELLINGS))('%s', (name, spellings) => {
  test.each([name, ...spellings])('accepts %j', (spelling) => {
    expect(match(spelling)).toEqual({ kind: 'match', entityId: slug(name), tier: 1 });
  });
});
