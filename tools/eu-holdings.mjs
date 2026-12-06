// eu-holdings.mjs — EU4/review/holdings-1444.txt -> EU4/transcription/data/holdings1444.json
//
//   node tools/eu-holdings.mjs          write the JSON
//   node tools/eu-holdings.mjs --check  fail if the JSON is out of date or a name/id is unknown
//
// Each line of the review file is «Провинция — держава». Territories without a
// shield are written there as «none (...)» and are NOT Provinces: they are left
// out of the JSON. Every realm id must exist in realms.json; every Province name
// must exist in geography.json (1444). A name that does not match is an error,
// not a silent skip (DEBT-NPR-1: the exact 1444 holdings replace the heuristic).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'EU4', 'review', 'holdings-1444.txt');
const OUT = path.join(ROOT, 'EU4', 'transcription', 'data', 'holdings1444.json');
const realms = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'EU4/transcription/data/realms.json'), 'utf8')).realms.map(r => r.id));
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, 'EU4/transcription/data/geography.json'), 'utf8'));
const provinces1444 = new Set(Object.keys(geo.years['1444'].provinces));

// The printed name of a Province on the board can differ from its key in
// geography.json. Aliases come from geography.json (provinceAliases, lower
// case keys); the two below are spelling differences found in review (see
// the file's errors before they were added): Kärnten -> Karnten by the
// diacritics rule, Tafilalt -> Tafiltalt written here.
const EXTRA_ALIASES = { tafilalt: 'Tafiltalt' };
const aliases = geo.provinceAliases || {};
function canonical(name) {
    const low = name.toLowerCase();
    if (aliases[low]) return aliases[low];
    if (EXTRA_ALIASES[low]) return EXTRA_ALIASES[low];
    const plain = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return plain !== name && provinces1444.has(plain) ? plain : name;
}

function build() {
    const errors = [];
    const map = {};
    for (const line of fs.readFileSync(SRC, 'utf8').split('\n')) {
        const i = line.indexOf(' — ');
        if (i < 0) continue;
        const printed = line.slice(0, i).trim();
        const rest = line.slice(i + 3).trim();
        if (/^(Формат|Владения|Источник)/.test(printed)) continue;
        if (rest.startsWith('none')) continue;
        const id = rest.split(' ')[0];
        if (!realms.has(id)) { errors.push(`неизвестная держава «${id}» у «${printed}»`); continue; }
        const name = canonical(printed);
        if (!provinces1444.has(name)) { errors.push(`провинция «${printed}» нет в geography.json (1444)`); continue; }
        if (map[name] && map[name] !== id) { errors.push(`конфликт «${name}»: ${map[name]} и ${id}`); continue; }
        map[name] = id; // the same line may appear in two sections of the review file
    }
    return { errors, data: { year: '1444', source: 'EU4/review/holdings-1444.txt', provinces: map } };
}

const { errors, data } = build();
if (errors.length) {
    for (const e of errors) console.error('  ✗ ' + e);
    console.error(`\nholdings-1444: ${errors.length} ошибок`);
    process.exit(1);
}
const text = JSON.stringify(data, null, 2) + '\n';
if (process.argv.includes('--check')) {
    const before = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : null;
    if (before !== text) { console.error('holdings1444.json устарел: node tools/eu-holdings.mjs'); process.exit(1); }
    console.log(`holdings1444: ${Object.keys(data.provinces).length} провинций, актуально`);
} else {
    fs.writeFileSync(OUT, text);
    console.log(`holdings1444: ${Object.keys(data.provinces).length} провинций -> ${path.relative(ROOT, OUT)}`);
}
