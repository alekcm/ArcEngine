// eu-holdings.mjs — EU4/review/holdings-1444.txt -> data/holdings1444.json
//                  EU4/review/holdings-1618.txt -> data/holdings1618.json
//
//   node tools/eu-holdings.mjs          write the JSON
//   node tools/eu-holdings.mjs --check  fail if the JSON is out of date or a name/id is unknown
//
// Each line of a review file is «Провинция — держава». Territories without an
// owner are written there as «none (...)» and are NOT Provinces: they are left
// out of the JSON. Every realm id must exist in realms.json; every Province name
// must exist in geography.json for that year. A name that does not match is an
// error, not a silent skip (DEBT-NPR-1: the exact 1444 holdings replace the
// heuristic; the 1618 side is read from the Deluxe 1618 map board).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const realms = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'EU4/transcription/data/realms.json'), 'utf8')).realms.map(r => r.id));
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, 'EU4/transcription/data/geography.json'), 'utf8'));

// The printed name of a Province on the board can differ from its key in
// geography.json. Aliases come from geography.json (provinceAliases, lower
// case keys); the two below are spelling differences found in review (see
// the file's errors before they were added): Kärnten -> Karnten by the
// diacritics rule, Tafilalt -> Tafiltalt written here.
const EXTRA_ALIASES = { tafilalt: 'Tafiltalt' };
const aliases = geo.provinceAliases || {};

/** Holders of one side of the board: {year, source, provinces}. */
function build({ year, source, file }) {
    const provinces = new Set(Object.keys(geo.years[String(year)].provinces));
    const canonical = name => {
        const low = name.toLowerCase();
        if (aliases[low]) return aliases[low];
        if (EXTRA_ALIASES[low]) return EXTRA_ALIASES[low];
        const plain = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return plain !== name && provinces.has(plain) ? plain : name;
    };
    const errors = [];
    const map = {};
    for (const line of fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n')) {
        const i = line.indexOf(' — ');
        if (i < 0) continue;
        const printed = line.slice(0, i).trim();
        const rest = line.slice(i + 3).trim();
        if (/^(Формат|Владения|Источник|Статус)/.test(printed)) continue;
        if (rest.startsWith('none')) continue;
        const id = rest.split(' ')[0];
        if (!realms.has(id)) { errors.push(`неизвестная держава «${id}» у «${printed}»`); continue; }
        const name = canonical(printed);
        if (!provinces.has(name)) { errors.push(`провинции «${printed}» нет в geography.json (${year})`); continue; }
        if (map[name] && map[name] !== id) { errors.push(`конфликт «${name}»: ${map[name]} и ${id}`); continue; }
        map[name] = id; // the same line may appear in two sections of the review file
    }
    return { errors, data: { year, source, provinces: map } };
}

const FILES = [
    { year: '1444', source: 'EU4/review/holdings-1444.txt', file: 'EU4/review/holdings-1444.txt',
        out: 'EU4/transcription/data/holdings1444.json' },
    { year: '1618', source: 'EU4/review/holdings-1618.txt', file: 'EU4/review/holdings-1618.txt',
        out: 'EU4/transcription/data/holdings1618.json' },
];

let failed = false;
for (const spec of FILES) {
    const { errors, data } = build(spec);
    if (errors.length) {
        for (const e of errors) console.error('  ✗ ' + e);
        console.error(`\nholdings-${spec.year}: ${errors.length} ошибок`);
        failed = true;
        continue;
    }
    const text = JSON.stringify(data, null, 2) + '\n';
    const out = path.join(ROOT, spec.out);
    if (process.argv.includes('--check')) {
        const before = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : null;
        if (before !== text) { console.error(`holdings${spec.year}.json устарел: node tools/eu-holdings.mjs`); failed = true; continue; }
        console.log(`holdings${spec.year}: ${Object.keys(data.provinces).length} провинций, актуально`);
    } else {
        fs.writeFileSync(out, text);
        console.log(`holdings${spec.year}: ${Object.keys(data.provinces).length} провинций -> ${path.relative(ROOT, out)}`);
    }
}
if (failed) process.exit(1);
