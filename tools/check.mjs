// ============================================================================
//  ArcEngine — code check: types (tsc) and the rules audit
// ----------------------------------------------------------------------------
//  node tools/check.mjs            types, rules, cards, smoke, LAN, screens, walk, play
//  node tools/check.mjs --types    types only
//  node tools/check.mjs --rules    the rules audit only
//  node tools/check.mjs --cards    the covered faction card regressions
//  node tools/check.mjs --smoke    the smoke test only
//  node tools/check.mjs --lan      real-server identity and reconnect checks
//  node tools/check.mjs --screens  the screens only (fs-screens.mjs)
//  node tools/check.mjs --walk     the walk only (fs-walk.mjs): a party through the client's eyes
//  node tools/check.mjs --play     bot games, level arena (duels and 2×2 teams) and every persona's mirrored-game check
//
//  Types: TypeScript checks the JS via JSDoc — tsconfig.json (game) and
//  _utils/editor/tsconfig.json (editor). TypeScript is not a project dependency:
//  npx takes it from the npm cache (the first run downloads it). Babylon types —
//  libs/babylon.d.ts, own declarations — globals.d.ts. None of this goes into the archive.
//
//  Single source: tools/fs-single-source.mjs — у каждого правила одна реализация
//  (цена покупки, ценность жетона запасов); копия формулы валит проверку.
//
//  Rules audit: tools/fs-audit.mjs — every check quotes a line of the Rules
//  Reference (docs/forbidden-stars/01-rules-reference.md), builds the state of
//  exactly that case and looks at what the engine does. There are no unit tests
//  of the game: they missed rules and were replaced by this audit.
// ============================================================================
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import url from 'node:url';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const TSC = 'npx --yes -p typescript@7.0.2 tsc';

const C = { r: '\x1b[0m', b: '\x1b[1m', dim: '\x1b[2m', red: '\x1b[31m', grn: '\x1b[32m', cyn: '\x1b[36m' };

// Only factions with behavioral card checks are listed. An empty selection is
// an error in the card checker, so a typo cannot silently pass this gate.
const CARD_FACTIONS = ['адептус-механикус', 'тираниды', 'эльдары', 'империя-тау', 'космодесант-хаоса',
  'имперская-гвардия', 'некроны', 'инквизиция', 'сестры-битвы', 'темные-эльдары', 'космодесант', 'орки'];
const STEPS = [
  { flag: '--types', title: 'типы игры', run: () => spawnSync(TSC + ' -p tsconfig.json', { cwd: ROOT, shell: true, stdio: 'inherit' }) },
  { flag: '--types', title: 'типы редактора', run: () => spawnSync(TSC + ' -p _utils/editor/tsconfig.json', { cwd: ROOT, shell: true, stdio: 'inherit' }) },
  { flag: '--rules', title: 'правила', run: () => spawnSync(process.execPath, ['tools/fs-audit.mjs'], { cwd: ROOT, stdio: 'inherit' }) },
  { flag: '--rules', title: 'значки импорта событий', run: () => spawnSync(process.execPath, ['tools/fs-import-check.mjs'], { cwd: ROOT, stdio: 'inherit' }) },
  { flag: '--rules', title: 'единственность правил', run: () => spawnSync(process.execPath, ['tools/fs-single-source.mjs'], { cwd: ROOT, stdio: 'inherit' }) },
  ...CARD_FACTIONS.map(faction => ({ flag: '--cards', title: 'карты: ' + faction,
    run: () => spawnSync(process.execPath, ['tools/fs-card-check.mjs', '--faction=' + faction], { cwd: ROOT, stdio: 'inherit' }) })),
  { flag: '--smoke', title: 'дым', run: () => spawnSync(process.execPath, ['tools/fs-smoke.mjs'], { cwd: ROOT, stdio: 'inherit' }) },
  { flag: '--lan', title: 'сеть', run: () => spawnSync(process.execPath, ['tools/fs-lan-check.mjs'], { cwd: ROOT, stdio: 'inherit' }) },
  { flag: '--screens', title: 'экраны', run: () => spawnSync(process.execPath, ['tools/fs-screens.mjs'], { cwd: ROOT, stdio: 'inherit' }) },
  { flag: '--walk', title: 'проход', run: () => spawnSync(process.execPath, ['tools/fs-walk.mjs'], { cwd: ROOT, stdio: 'inherit' }) },
  // Every faction plays whole games against the others (random legal play, two
  // seeds: a hand-built map and a ready one). Battles, strikes, purchases,
  // upgrades, events and the questions of the cards all happen in one state.
  { flag: '--play', title: 'партии ботов', run: () => spawnSync(process.execPath, ['tools/fs-play.mjs', '--games=2'], { cwd: ROOT, stdio: 'inherit' }) },
  // The arena of the bots: «Обычный» against «Новичок» over sixteen seeded
  // parties (the seats alternate). The evaluation must beat the random choice —
  // the gate fails when it wins fewer than half of the decided parties.
  { flag: '--play', title: 'арена ботов', run: () => spawnSync(process.execPath, ['tools/fs-bot-arena.mjs', '--games=16', '--quiet', '--expect=0.5'], { cwd: ROOT, stdio: 'inherit' }) },
  // The same arena at the team table (2×2): two «Обычный» bots against two «Новичок» ones.
  // The gate is looser than the duel's — shared tokens and a teammate make a party less
  // decisive — but a team of evaluating bots must not lose to a random one, and the
  // bots must play the team table through (an illegal command they must make, or a
  // bot with nothing to do, stops the arena with an error).
  { flag: '--play', title: 'арена ботов: команды 2×2', run: () => spawnSync(process.execPath, ['tools/fs-bot-arena.mjs', '--teams', '--games=16', '--quiet', '--expect=0.4'], { cwd: ROOT, stdio: 'inherit' }) },
  // Every faction doctrine plays both seats over the interactive and ready setups.
  { flag: '--play', title: 'зеркальные партии всех доктрин', run: () => spawnSync(process.execPath, ['tools/fs-bot-persona-check.mjs'], { cwd: ROOT, stdio: 'inherit' }) },
];

const only = ['--types', '--rules', '--cards', '--smoke', '--lan', '--screens', '--walk', '--play'].filter(f => process.argv.includes(f));
const failed = [];
console.log('\n' + C.cyn + C.b + '  ArcEngine' + C.r + ' ' + C.dim + '— проверка' + C.r);
for (const step of STEPS) {
  if (only.length && !only.includes(step.flag)) continue;
  console.log('\n' + C.b + '  ' + step.title + C.r);
  const r = step.run();
  if (r.status === 0) {
    console.log('  ' + C.grn + 'ok' + C.r);
  } else {
    failed.push(step.title);
    console.log('  ' + C.red + 'FAIL' + C.r + (r.error ? ' ' + r.error.message : ''));
  }
}
console.log('\n' + (failed.length
  ? C.red + C.b + '  Не прошло: ' + failed.join(', ') + C.r
  : C.grn + C.b + '  Всё прошло.' + C.r) + '\n');
process.exit(failed.length ? 1 : 0);
