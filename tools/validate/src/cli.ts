import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { buildFiles, loadContent } from './index.ts';

const { values } = parseArgs({
  options: { content: { type: 'string', default: 'content' }, out: { type: 'string' } },
});

const { content, errors } = loadContent(values.content);
if (errors.length > 0) {
  for (const error of errors) console.error(error);
  console.error(`\n${errors.length} content error(s)`);
  process.exit(1);
}

if (values.out !== undefined) {
  for (const [path, json] of buildFiles(content)) {
    const target = join(values.out, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, json);
  }
}
const { entities, questions, schedule } = content;
console.log(
  `Content OK: ${questions.length} questions, ${entities.length} entities, ${schedule.days.length} days scheduled`,
);
