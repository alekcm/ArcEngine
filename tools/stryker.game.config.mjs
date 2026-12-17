import { readdirSync } from 'node:fs';

const testFiles = [
  ...readdirSync('tests')
    .filter((name) => name.endsWith('.test.mjs') && !['ui.test.mjs', 'editor-save.test.mjs'].includes(name))
    .map((name) => `tests/${name}`),
  ...readdirSync('nemesis/tools')
    .filter((name) => name.endsWith('.test.mjs') && !['server.test.mjs', 'sheet-decks.test.mjs', 'random-map.test.mjs'].includes(name))
    .map((name) => `nemesis/tools/${name}`),
];

/**
 * Mutation-test the Nemesis rules/data runtime against the node:test suite.
 *
 * These test files are run in the normal full test command as well. Five files are kept
 * out of repeated mutation runs for harness reasons: two compare generated editor source
 * byte-for-byte (Stryker's sandbox adds a type-check directive), one asserts an exact source
 * fragment inside the instrumented engine, one combines seeded map-generation stress cases, and
 * the server integration file spawns child servers. Their ordinary, unmutated checks remain in
 * the full test suite; the seeded map stress test is excluded from mutation runs because it is too
 * slow in the sandbox.
 *
 * @type {import('@stryker-mutator/api/core').PartialStrykerOptions}
 */
export default {
  mutate: ['nemesis/shared/**/*.mjs'],
  testFiles,
  appendPlugins: ['@muirjs/siryn-node-test'],
  testRunner: 'muir-siryn-node-test',
  coverageAnalysis: 'perTest',
  ignorePatterns: ['tsconfig.json', '_utils/editor/tsconfig.json'],
  concurrency: 2,
  reporters: ['clear-text'],
  thresholds: {
    high: 80,
    low: 60,
    break: 0,
  },
};
