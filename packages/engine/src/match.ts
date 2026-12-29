import type { Entity, PlayableQuestion, Tier } from '@gahan/schema';
import { fold, normalise } from './normalise.ts';

export type MatchResult =
  | { kind: 'match'; entityId: string; tier: Tier }
  /** Recognised, but not an answer here. `reason` is present when the question gives one. */
  | { kind: 'rejected'; reason?: string }
  /** Not recognised, or too close to call. Record `text` for review. */
  | { kind: 'unknown'; text: string };

/** Names shorter than this must be spelled correctly. */
const MIN_TYPO_LENGTH = 5;
/** Names this long after folding may contain two typos, such as Dhrishtadyumna. */
const TWO_TYPO_LENGTH = 9;

interface Candidate {
  key: string;
  result: MatchResult;
  names: { normal: string; folded: string }[];
}

export function entityNames(entity: Entity): string[] {
  return [entity.name, ...entity.aliases, ...(entity.devanagari ? [entity.devanagari] : [])];
}

function candidate(key: string, names: string[], result: MatchResult): Candidate {
  return {
    key,
    result,
    names: names.map((name) => ({ normal: normalise(name), folded: fold(name) })),
  };
}

/** Edits needed to turn `a` into `b`. A swap of neighbouring letters counts as one. */
export function editDistance(a: string, b: string): number {
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const at = (row: number[], index: number) => row[index] ?? Infinity;
      let cost = Math.min(
        at(previous, j) + 1,
        at(current, j - 1) + 1,
        at(previous, j - 1) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        cost = Math.min(cost, at(beforePrevious, j - 2) + 1);
      }
      current.push(cost);
    }
    beforePrevious = previous;
    previous = current;
  }
  return previous[b.length] ?? Infinity;
}

function typosAllowed(name: { normal: string; folded: string }): number {
  if (name.normal.length < MIN_TYPO_LENGTH) return 0;
  return name.folded.length >= TWO_TYPO_LENGTH ? 2 : 1;
}

/**
 * Build a matcher for one question.
 *
 * `otherEntities` is every known entity. A correctly spelled name that belongs to someone else is
 * then rejected, instead of being taken as a typo for an answer (Shalva is not Shalya).
 */
export function createMatcher(
  question: PlayableQuestion,
  otherEntities: readonly Entity[] = [],
): (input: string) => MatchResult {
  const answerIds = new Set(question.answers.map(({ entity }) => entity.id));
  const here = [
    ...question.answers.map(({ entity, tier }) =>
      candidate(entity.id, entityNames(entity), { kind: 'match', entityId: entity.id, tier }),
    ),
    ...question.rejects.map(({ match, reason }) =>
      candidate(`reject:${match}`, [match], { kind: 'rejected', reason }),
    ),
  ];
  const elsewhere = otherEntities
    .filter((entity) => !answerIds.has(entity.id))
    .map((entity) => candidate(entity.id, entityNames(entity), { kind: 'rejected' }));

  return (input) => {
    const unknown: MatchResult = { kind: 'unknown', text: input.trim() };
    const normal = normalise(input);
    const folded = fold(input);
    if (normal === '') return unknown;

    const tests: ((name: { normal: string; folded: string }) => boolean)[] = [
      (name) => name.normal === normal,
      (name) => name.folded === folded,
    ];
    for (const pool of [here, elsewhere]) {
      for (const test of tests) {
        const hits = pool.filter(({ names }) => names.some(test));
        if (hits.length === 1 && hits[0]) return hits[0].result;
        if (hits.length > 1) return pool === here ? unknown : { kind: 'rejected' };
      }
    }

    const near = here.filter(({ names }) =>
      names.some((name) => {
        const allowed = typosAllowed(name);
        return allowed > 0 && editDistance(folded, name.folded) <= allowed;
      }),
    );
    return near.length === 1 && near[0] ? near[0].result : unknown;
  };
}

/** Pairs of answers or rejects in one question that a player's input could not tell apart. */
export function findCollisions(question: PlayableQuestion): string[] {
  const owners = new Map<string, string>();
  const collisions: string[] = [];
  const claim = (owner: string, names: string[]) => {
    for (const key of new Set(names.map(fold))) {
      const existing = owners.get(key);
      if (existing === undefined) owners.set(key, owner);
      else if (existing !== owner) collisions.push(`${existing} and ${owner} both match "${key}"`);
    }
  };
  for (const { entity } of question.answers) claim(entity.id, entityNames(entity));
  for (const { match } of question.rejects) claim(`reject "${match}"`, [match]);
  return collisions;
}
