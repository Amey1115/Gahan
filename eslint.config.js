import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const impure = [
  'window',
  'document',
  'navigator',
  'localStorage',
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'process',
  'performance',
  'setTimeout',
  'setInterval',
];

export default tseslint.config(
  { ignores: ['**/dist', 'coverage'] },
  js.configs.recommended,
  tseslint.configs.strict,
  {
    // packages/engine is pure: no DOM, no network, no clock or randomness.
    files: ['packages/engine/src/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...impure.map((name) => ({ name, message: 'packages/engine must stay pure.' })),
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: 'Pass time in as an argument.' },
        { object: 'Math', property: 'random', message: 'packages/engine must be deterministic.' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'NewExpression[callee.name="Date"][arguments.length=0]',
          message: 'Pass time in as an argument.',
        },
        {
          selector: 'CallExpression[callee.name="Date"]',
          message: 'Pass time in as an argument.',
        },
      ],
    },
  },
);
