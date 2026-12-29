import { z } from 'zod';

const id = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'must be lower-case words joined by hyphens');
const text = z.string().trim().min(1);

export const tierSchema = z.literal([1, 2, 3, 4, 5]);

/** The value of `ref` until a person has opened the source and filled it in. */
export const UNVERIFIED_REF = 'TODO';

export const entitySchema = z.strictObject({
  id,
  name: text,
  aliases: z.array(text).default([]),
  devanagari: text.optional(),
});

export const sourceSchema = z.strictObject({ text: id, ref: text });

export const questionSchema = z.strictObject({
  id,
  prompt: text,
  scope: id,
  answers: z
    .array(z.strictObject({ entity: id, tier: tierSchema, sources: z.array(sourceSchema).min(1) }))
    .min(1),
  rejects: z.array(z.strictObject({ match: text, reason: text })).default([]),
  status: z.enum(['draft', 'reviewed', 'scheduled']),
});

export const QUESTIONS_PER_DAY = 7;

export const scheduleSchema = z.strictObject({
  days: z.array(
    z.strictObject({ date: z.iso.date(), questions: z.array(id).length(QUESTIONS_PER_DAY) }),
  ),
});

export type Tier = z.infer<typeof tierSchema>;
export type Entity = z.infer<typeof entitySchema>;
export type Question = z.infer<typeof questionSchema>;
export type Schedule = z.infer<typeof scheduleSchema>;

/** A question with its entities inlined: what the build emits and the game plays. */
export interface PlayableQuestion {
  id: string;
  prompt: string;
  scope: string;
  answers: { entity: Entity; tier: Tier }[];
  rejects: { match: string; reason: string }[];
}
