import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { findCollisions } from '@gahan/engine';
import {
  entitySchema,
  questionSchema,
  scheduleSchema,
  UNVERIFIED_REF,
  type Entity,
  type PlayableQuestion,
  type Question,
  type Schedule,
} from '@gahan/schema';
import { parse } from 'yaml';

/** Rare-answer play needs a deep enough list, spread over enough tiers to be worth digging. */
export const MIN_ANSWERS = 10;
export const MIN_TIERS = 4;

export interface Content {
  entities: Entity[];
  questions: Question[];
  schedule: Schedule;
  playable: Map<string, PlayableQuestion>;
}

interface Parser<T> {
  safeParse(
    value: unknown,
  ):
    | { success: true; data: T }
    | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
}

/** Read and check a content directory. The content is safe to use only if `errors` is empty. */
export function loadContent(dir: string): { content: Content; errors: string[] } {
  const errors: string[] = [];

  function read<T>(file: string, schema: Parser<T>): T | undefined {
    try {
      const result = schema.safeParse(parse(readFileSync(join(dir, file), 'utf8')));
      if (result.success) return result.data;
      for (const { path, message } of result.error.issues) {
        errors.push(`${file}: ${path.join('.') || 'file'}: ${message}`);
      }
    } catch (error) {
      errors.push(`${file}: ${error instanceof Error ? error.message : String(error)}`);
    }
    return undefined;
  }

  function readAll<T extends { id: string }>(folder: string, schema: Parser<T>): T[] {
    return readdirSync(join(dir, folder))
      .sort()
      .flatMap((name) => {
        const file = `${folder}/${name}`;
        if (!name.endsWith('.yaml')) {
          errors.push(`${file}: expected a .yaml file`);
          return [];
        }
        const item = read(file, schema);
        if (item && item.id !== basename(name, '.yaml')) {
          errors.push(`${file}: id "${item.id}" must match the file name`);
        }
        return item ? [item] : [];
      });
  }

  const entities = readAll('entities', entitySchema);
  const questions = readAll('questions', questionSchema);
  const schedule = read('schedule.yaml', scheduleSchema) ?? { days: [] };

  const entityById = new Map(entities.map((entity) => [entity.id, entity]));
  const playable = new Map<string, PlayableQuestion>();
  const prompts = new Map<string, string>();

  for (const question of questions) {
    const fail = (message: string) => errors.push(`questions/${question.id}.yaml: ${message}`);

    const sameAs = prompts.get(question.prompt.toLowerCase());
    if (sameAs) fail(`same prompt as ${sameAs}`);
    prompts.set(question.prompt.toLowerCase(), question.id);

    const seen = new Set<string>();
    const answers = question.answers.flatMap(({ entity: id, tier }) => {
      if (seen.has(id)) fail(`answer "${id}" is listed twice`);
      seen.add(id);
      const entity = entityById.get(id);
      if (!entity) fail(`no entity "${id}"`);
      return entity ? [{ entity, tier }] : [];
    });

    const { id, prompt, scope, rejects } = question;
    const compiled = { id, prompt, scope, answers, rejects };
    playable.set(id, compiled);
    findCollisions(compiled).forEach(fail);

    if (question.answers.length < MIN_ANSWERS) {
      fail(`has ${question.answers.length} answers, needs at least ${MIN_ANSWERS}`);
    }
    const tiers = new Set(question.answers.map(({ tier }) => tier)).size;
    if (tiers < MIN_TIERS) fail(`uses ${tiers} tiers, needs at least ${MIN_TIERS}`);

    if (question.status !== 'draft') {
      for (const { entity, sources } of question.answers) {
        if (sources.some(({ ref }) => ref.toUpperCase().startsWith(UNVERIFIED_REF))) {
          fail(`is ${question.status}, but "${entity}" has an unverified source ref`);
        }
      }
    }
  }

  const statusById = new Map(questions.map(({ id, status }) => [id, status]));
  const dates = new Set<string>();
  for (const { date, questions: ids } of schedule.days) {
    const fail = (message: string) => errors.push(`schedule.yaml: ${date}: ${message}`);
    if (dates.has(date)) fail('date is listed twice');
    dates.add(date);
    if (new Set(ids).size !== ids.length) fail('a question is listed twice');
    for (const id of ids) {
      const status = statusById.get(id);
      if (!status) fail(`no question "${id}"`);
      else if (status === 'draft') fail(`"${id}" is a draft, only reviewed questions can be used`);
    }
  }

  return { content: { entities, questions, schedule, playable }, errors };
}

/** Files the game loads, keyed by path. One per day, so future days can be blocked by URL. */
export function buildFiles({ entities, schedule, playable }: Content): Map<string, string> {
  const files = new Map([['entities.json', JSON.stringify(entities)]]);
  for (const { date, questions } of schedule.days) {
    const day = { date, questions: questions.map((id) => playable.get(id)) };
    files.set(`days/${date}.json`, JSON.stringify(day));
  }
  return files;
}
