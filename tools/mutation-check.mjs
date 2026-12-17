#!/usr/bin/env node
// Reproducible, project-local entry point for the Node.js mutation audit.
// Dependencies are fetched into npm's cache; the repository does not acquire a package.json
// or a runtime dependency just to execute the optional audit.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import url from 'node:url';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const args = [
  'exec', '--yes',
  '--package=@stryker-mutator/core@10.1.1',
  '--package=@muirjs/siryn-node-test@0.0.3',
  '--package=typescript@5.9.3',
  '--', 'stryker', 'run', 'tools/stryker.game.config.mjs',
  ...process.argv.slice(2),
];
const result = spawnSync(npm, args, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
if (result.error) {
  console.error('Mutation audit could not start:', result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
