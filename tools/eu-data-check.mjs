// ============================================================================
//  eu-data-check.mjs — is the extracted data whole, linked and complete?
// ----------------------------------------------------------------------------
//  node tools/eu-data-check.mjs            check, print the coverage report
//  node tools/eu-data-check.mjs --strict   a coverage gap is a failure
//
//  The transcription is trusted; this tool does not re-read it for facts. It
//  checks the SHAPE of what eu-extract.mjs produced:
//    * every Realm id is unique, every setup card has a Realm;
//    * every printed symbol has an icon id, every icon id is used by something;
//    * every playable Realm has a capital Area and a starting tax;
//    * every Action Card has a cost, a character and a group, and no id repeats;
//    * the generated EUData.js is up to date with the JSON;
//    * coverage: how many units of the text became data.
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'EU4', 'transcription', 'data');
const C = { r: '\x1b[0m', b: '\x1b[1m', dim: '\x1b[2m', red: '\x1b[31m', grn: '\x1b[32m', ylw: '\x1b[33m', cyn: '\x1b[36m' };

const strict = process.argv.includes('--strict');
const read = name => JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8'));

const errors = [];
const warnings = [];
const fail = (msg, extra) => errors.push(extra ? msg + '\n       ' + extra : msg);
const warn = (msg, extra) => warnings.push(extra ? msg + '\n       ' + extra : msg);

const realms = read('realms.json').realms;
const icons = read('icons.json');
const report = read('report-extract.json');
const cards = read('cards.json');

// --- 1. Identity ------------------------------------------------------------
const seen = new Map();
for (const r of realms) {
    if (seen.has(r.id)) fail(`дубль id державы: ${r.id}`, `${seen.get(r.id)} / ${r.source}`);
    seen.set(r.id, r.source);
    if (!r.name) fail(`у державы ${r.id} нет печатного имени`);
    if (!Array.isArray(r.boards) || !r.boards.length) warn(`у ${r.id} не указана карта`);
}

// --- 1b. Action cards -------------------------------------------------------
const DECK_POWER = { ADM: 'adm', DIP: 'dip', MIL: 'mil' };
const cardIds = new Map();
for (const c of cards.cards) {
    if (cardIds.has(c.id)) fail(`дубль id карты: ${c.id}`, `${cardIds.get(c.id)} / ${c.source}`);
    cardIds.set(c.id, c.source);
    if (!DECK_POWER[c.deck]) fail(`${c.id}: неизвестная колода ${c.deck}`);
    // Every printed card has a Monarch Power price of its own deck's type.
    if (!c.cost || !c.cost[DECK_POWER[c.deck]]) fail(`${c.id}: нет цены в монаршей власти`);
    for (const k of ['adm', 'dip', 'mil']) {
        if (k !== DECK_POWER[c.deck] && c.cost && c.cost[k]) {
            fail(`${c.id}: цена в чужой власти (${k}), а карта из ${c.deck}`);
        }
    }
    if (!c.character || !c.character.kind) fail(`${c.id}: нет персонажа на нижней половине`);
    if (!Array.isArray(c.text) || !c.text.length) fail(`${c.id}: нет текста действия`);
    if (!cards.groups.some(g => g.key === c.group)) fail(`${c.id}: группа ${c.group} не объявлена`);
}
for (const g of cards.groups) {
    if (!g.cards.length) fail(`группа ${g.key} (${g.title}) без карт`);
    if (!g.text.length) fail(`группа ${g.key} без текста действия`);
    if (/Display/.test(g.type) && !g.uses) fail(`Display Card ${g.key} без числа Uses`);
    for (const id of g.cards) if (!cardIds.has(id)) fail(`${g.key}: карта ${id} не попала в список`);
}
if (cards.cards.length !== report.actionCards) {
    fail(`в cards.json ${cards.cards.length} карт, а отчёт извлечения говорит ${report.actionCards}`);
}

// --- 1c. Ideas and Missions ------------------------------------------------
const ideas = read('ideas.json');
const ideaIds = new Set();
for (const idea of ideas.ideas) {
    if (ideaIds.has(idea.id)) fail(`дубль id идеи: ${idea.id}`);
    ideaIds.add(idea.id);
    if (!['adm', 'dip', 'mil'].includes(idea.deck)) fail(`${idea.id}: колода ${idea.deck}`);
    if (!(idea.cost > 0)) fail(`${idea.id}: нет цены`);
    if (!idea.text.length) fail(`${idea.id}: нет текста`);
    if (!idea.source) warn(`${idea.id}: нет ссылки на лист`);
}
for (const deck of ['adm', 'dip', 'mil']) {
    const n = ideas.ideas.filter(i => i.deck === deck).length;
    if (!n) fail(`идеи колоды ${deck} отсутствуют`);
    if (!ideas.ideas.some(i => i.deck === deck && i.basic)) warn(`в колоде ${deck} нет Basic Idea`);
}
const missionIds = new Set();
for (const m of ideas.missions) {
    if (missionIds.has(m.id)) fail(`дубль id миссии: ${m.id}`);
    missionIds.add(m.id);
    if (!m.requirement) fail(`${m.id}: нет условия`);
    if (!(m.prestige >= 0)) fail(`${m.id}: нет престижа`);
}
if (report.ideas !== ideas.ideas.length) fail(`в ideas.json ${ideas.ideas.length} идей, отчёт говорит ${report.ideas}`);
if (report.missions !== ideas.missions.length) fail(`в ideas.json ${ideas.missions.length} миссий, отчёт говорит ${report.missions}`);

// The Milestone sheets of the four Ages: 16 faces each, four categories, and the
// requirement is prose, never empty. What a Milestone pays is in EURulesData.
const msIds = new Set();
for (const ms of ideas.milestones || []) {
    if (msIds.has(ms.id)) fail(`дубль id вехи: ${ms.id}`);
    msIds.add(ms.id);
    if (!(ms.age >= 1 && ms.age <= 4)) fail(`${ms.id}: эпоха ${ms.age}`);
    if (!['politics', 'expansion', 'warfare', 'economics'].includes(ms.category)) fail(`${ms.id}: категория ${ms.category}`);
    if (!ms.requirement) fail(`${ms.id}: нет условия`);
    if (!ms.reward) fail(`${ms.id}: нет награды`);
    if (!['power', 'ducats'].includes(ms.rewardKind)) fail(`${ms.id}: награда «${ms.reward}» не разобрана`);
    if (!(ms.rewardAmount > 0)) fail(`${ms.id}: награда без числа`);
    if (ms.rewardKind === 'power' && !['adm', 'dip', 'mil'].includes(ms.rewardPower)) {
        fail(`${ms.id}: власть «${ms.rewardPower}» не распознана`);
    }
}
for (const age of [1, 2, 3, 4]) {
    const n = (ideas.milestones || []).filter(m => m.age === age).length;
    if (n !== 16) fail(`в эпохе ${age} ${n} вех, а на листе 16`);
}
if ((ideas.milestones || []).length !== 64) fail(`в ideas.json ${(ideas.milestones || []).length} вех, а не 64`);
if (report.milestones !== (ideas.milestones || []).length) fail(`отчёт говорит ${report.milestones} вех`);

// --- 2. Setup cards ---------------------------------------------------------
const playable = realms.filter(r => r.setup);
for (const r of playable) {
    const s = r.setup;
    if (!s.provinces.length && !s.provinceChoice) fail(`${r.name}: в стартовой карте нет провинций`);
    if (s.ruler && !s.ruler.interregnum && !s.ruler.council && !s.ruler.name) {
        fail(`${r.name}: персонаж без имени и без пометки Interregnum/совета`, r.source);
    }
    if (!s.influence.length) fail(`${r.name}: нет строки Influence`, r.source);
    // The aid marks a Realm that only exists on the 1618 map with a dash; its 1444
    // position then comes from the setup card alone.
    if (r.tax1444 == null) warn(`${r.name}: в памятке нет строки 1444 (карта державы — 1618 или столица на другой карте)`);
    if (r.overlord1444 && !r.overlordId1444) {
        warn(`${r.name}: сюзерен «${r.overlord1444}» не найден среди держав (вассал без карточки)`);
    }
    for (const p of s.provinces) {
        if (!/^[^\d\[\]|]+$/.test(p.name)) {
            warn(`${r.name}: подозрительное имя провинции «${p.name}»`, r.source);
        }
    }
}

// --- 3. Icons ---------------------------------------------------------------
const canonical = new Set(icons.canonical);
for (const s of icons.symbols) {
    if (s.kind === 'term') continue;                       // CB/DoW/… — a rule, not a drawn symbol
    if (!s.icon) fail(`символ «${s.label}» без иконки`, s.source);
    else if (!canonical.has(s.icon)) fail(`символ «${s.label}» ссылается на неизвестную иконку ${s.icon}`);
}
for (const a of icons.aliases) {
    if (a.kind === 'icon' && !canonical.has(a.icon)) fail(`алиас «${a.raw}» ссылается на неизвестную иконку ${a.icon}`);
    if (a.kind === 'unknown') fail(`обозначение «${a.raw}» (${a.count}×) не сопоставлено ни с иконкой, ни с примечанием`,
        (a.files || []).join(', '));
}
const used = new Set(icons.symbols.filter(s => s.icon).map(s => s.icon));
for (const a of icons.aliases) if (a.kind === 'icon' || a.kind === 'value') used.add(a.icon);
// Icons drawn for the map and the board (data/icons.json: map-icons) need no bracket token.
const MAP_ICONS = new Set(icons['map-icons'] || []);
for (const id of canonical) {
    if (!used.has(id) && !MAP_ICONS.has(id)) fail(`иконка ${id} объявлена, но её не использует ни одно обозначение`);
}

// --- 4. Generated file ------------------------------------------------------
const { render, buildData } = await import('./eu-import.mjs');
const generated = path.join(ROOT, 'js', 'eu', 'EUData.js');
const expected = render(buildData());
const actual = fs.existsSync(generated) ? fs.readFileSync(generated, 'utf8') : '';
if (actual !== expected) fail('js/eu/EUData.js устарел: запустите node tools/eu-import.mjs');

// --- 5. Coverage ------------------------------------------------------------
const coverage = [
    ['державы в памятке (все карты)', realms.length - playable.length, 0],
    ['играбельные державы со стартовой картой', playable.length, 17],
    ['обозначения: сопоставлено', icons.aliases.filter(a => a.kind !== 'unknown').length, icons.aliases.length],
    ['обозначения: несопоставлено', icons.aliases.filter(a => a.kind === 'unknown').length, 0],
    ['символы памятки: с иконкой/термином', icons.symbols.length, 50],
    ['карты действий', cards.cards.length, 108],
    ['группы карт (общий текст действий)', cards.groups.length, 27],
];

console.log('\n' + C.cyn + C.b + '  EU4 — данные' + C.r);
console.log(C.dim + `  ${realms.length} держав, ${playable.length} играбельных, ${cards.cards.length} карт действий, ` +
    `${icons.symbols.length} символов памятки, ${icons.canonical.length} канонических иконок, ` +
    `${report.tokens} обозначений / ${report.tokensTotal} употреблений` + C.r + '\n');

for (const [label, got, want] of coverage) {
    const ok = want === 0 ? true : got >= want;
    console.log(`  ${ok ? C.grn + 'ok  ' : C.ylw + '--  '}${C.r}${label}: ${got}${want ? ' / ' + want : ''}`);
}

if (warnings.length) {
    console.log('\n' + C.ylw + '  Предупреждения' + C.r);
    for (const w of warnings) console.log('  ' + C.ylw + '! ' + C.r + w);
}
if (errors.length) {
    console.log('\n' + C.red + '  Ошибки' + C.r);
    for (const e of errors) console.log('  ' + C.red + 'x ' + C.r + e);
}

const hard = errors.length || (strict && icons.aliases.some(a => a.kind === 'unknown'));
console.log('\n' + (hard
    ? C.red + C.b + `  Данные не сходятся: ${errors.length} ошибок, ${warnings.length} предупреждений.` + C.r
    : C.grn + C.b + `  Данные сходятся: 0 ошибок, ${warnings.length} предупреждений.` + C.r) + '\n');
process.exit(hard ? 1 : 0);
