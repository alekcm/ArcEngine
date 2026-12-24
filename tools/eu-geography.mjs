// Approved editable geography -> one generated map book. No legacy board tables
// or generated JSON are inputs. A malformed or unrecognised value is an error.
import fs from 'node:fs';
import path from 'node:path';

export const SOURCES = {
    areas: 'EU4/review/areas.md',
    adjacency: 'EU4/review/adjacency.md',
    hre: 'EU4/review/hre-boundary.md',
    seas: 'EU4/transcription/Моря и океаны.txt',
    ports: 'EU4/review/ports.md',
};
export const YEARS = [1444, 1618];
const FAITHS = {
    'католичество': 'catholic', 'православие': 'orthodox', 'ислам': 'muslim',
    'протестантизм': 'protestant', 'контр-реформы': 'counter-reformed',
    'разные вероисповедания': 'diverse',
};
// Spelling correspondences, not a second geography. Targets are names in the
// approved list; diacritics/case are handled by nameKey, not individual aliases.
export const PROVINCE_ALIASES = {
    ulaidh: 'Ulaith', nantes: 'Nante', canaries: 'Canarias', sardegna: 'Sardenya',
    iskandariya: 'Iskandariyya', tripoli: 'Tripolis', 'new granada': 'New Grenada',
    tbilisi: 'Tblisi', tafilalt: 'Tafiltalt', 'nizhny novgor': 'Nizhny Novgorod',
    // The setup cards abbreviate compass words ("C. America", "N. America") where
    // the board prints them in full; nameKey splits "C." into a bare "c".
    'c america': 'Central America',
    // The 1618 Setup Cards (005-2 Russia, 015-2 Ottomans II) abbreviate "W.
    // Siberia" for the Area/Province the board prints WEST SIBERIA, and keep the
    // 1444 spelling "Qusantinah" for the town the 1618 board prints as Kabylia.
    'w siberia': 'West Siberia', qusantinah: 'Kabylia',
    // Two printed spellings the board answers to its own way: S1-01/S1-04/S3-04
    // print "Poszony" for POZSONY, and S3-04 prints "Berslagen [sic]" for
    // BERGSLAGEN (its own note calls the second a misprint, the first is a plain
    // letter swap). Same Province, so the same name.
    poszony: 'Pozsony', berslagen: 'Bergslagen',
    // S3-04 prints the Portuguese capital in its English spelling.
    lisbon: 'Lisboa',
    // S3-02's SpainBot row prints the Sicilian port with a double "s".
    messina: 'Mesina',
    // S3-05 prints the Inca capital with an "s"; the board spells it CUZCO.
    cusco: 'Cuzco',
    // S2-05's Ottomans row prints "Smeredevo" for the Serbian town the board
    // spells SMEDEREVO — a letter swap in the same word, not another Province.
    smeredevo: 'Smederevo',
    // Book III scenario tables spell these Provinces without diacritics or in
    // their English/variant form; each maps to one approved board Province.
    tripoli: 'Tripolis', cordoba: 'Córdoba', 'franche comte': 'Franche-Comté',
    valencia: 'València', poznan: 'Poznań', luxemburg: 'Luxembourg',
};
// Yarkand names the same position in 1618 (realm-player-aid-distant-continents.md).
// The approved area's stable name remains CHAGATAI; the two Realms stay separate.
// 'C. Russia' is the printed short form of CENTRAL RUSSIA: realm-player-aid-eastern-europe.md
// lists Yaroslavl as 'C. Russia', and areas.md puts Yaroslavl in CENTRAL RUSSIA.
const AREA_ALIASES = {
    lombardi: 'LOMBARDY', yarkand: 'CHAGATAI', 'c russia': 'CENTRAL RUSSIA',
    // S3-03's Russia row prints "Moscov & Ryazan" for the Area MOSCOW & RYAZAN
    // (its own note marks it [sic]); the halves are the same two Areas.
    'moscov ryazan': 'MOSCOW & RYAZAN',
    // S3-04's Poland row prints "Pussia" for PRUSSIA (marked [sic]).
    pussia: 'PRUSSIA',
};
const TRADE_NODE_ALIASES = {
    'north america': 'n-america', 'n america': 'n-america',
    'south america': 's-america', 's america': 's-america',
    'indian ocn': 'indian-ocean',
};
export const tradeNodeId = raw => TRADE_NODE_ALIASES[nameKey(raw)] || nameKey(raw).replaceAll(' ', '-');
// Printed short forms of a Zone on the setup cards ("S.W. ATL.", "S.E. PACIFIC.",
// "CARIB. SEA", "INDIAN OCN.") are the same Zone as the Sea table's full name.
// Each pair is a spelling of the card, not a guess: the card and the table print
// the two names for one Zone.
const SEA_ALIASES = {
    caribbean: 'CARIBBEAN SEA', 'carib sea': 'CARIBBEAN SEA', 'gulf of lyon': 'GULF OF LION',
    // nameKey keeps single letters apart ("S.W." -> "s w"), so the card's
    // compass abbreviations are listed in that shape.
    's w atlantic': 'SOUTHWESTERN ATLANTIC', 's e atlantic': 'SOUTHEASTERN ATLANTIC',
    's w atl': 'SOUTHWESTERN ATLANTIC', 's e atl': 'SOUTHEASTERN ATLANTIC',
    'n w atl': 'NORTHWESTERN ATLANTIC', 'n e atl': 'NORTHEASTERN ATLANTIC',
    's e pacific': 'SOUTHEASTERN PACIFIC', 'n w atlantic': 'NORTHWESTERN ATLANTIC',
    'n e atlantic': 'NORTHEASTERN ATLANTIC', 'north sea': 'NORTH SEA',
    'baltic sea': 'BALTIC SEA', 'red sea': 'EAST AFRICAN COAST',
    'indian ocn': 'INDIAN OCEAN', 'indian ocean': 'INDIAN OCEAN',
    'east indies': 'EAST INDIES', 'east afr coast': 'EAST AFRICAN COAST',
    'c mediterranean': 'CENTRAL MEDITERRANEAN', 'eastern mediterranean': 'EASTERN MEDITERRANEAN',
    'western mediterranean': 'WESTERN MEDITERRANEAN',
};
const MAIN_REGIONS = new Set(['Британия и Ирландия', 'Скандинавия и Финляндия', 'Франция и Нидерланды',
    'Иберия и Атлантические острова', 'Германия и Альпы', 'Италия и острова', 'Польша, Литва и Прибалтика',
    'Венгрия и Балканы', 'Восточная Европа и Поволжье', 'Кавказ', 'Анатолия, Левант и Египет', 'Северная Африка']);
const DISTANT_REGIONS = new Set(['Америка', 'Африка — дальняя карта', 'Индия и Аравия',
    'Дальний Восток и Австралия', 'Северная и Центральная Азия']);

export function nameKey(value) {
    const letters = { ø: 'o', æ: 'ae', œ: 'oe', ß: 'ss', ł: 'l', đ: 'd' };
    return String(value || '').toLowerCase().replace(/[øæœßłđ]/g, c => letters[c])
        .normalize('NFD').replace(/\p{M}/gu, '').replace(/[’'`]/g, '')
        .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\band\b/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Exact spelling or an explicit alias. No edit-distance/nearest-name guesses. */
export function resolveProvince(name, snapshot, aliases = PROVINCE_ALIASES) {
    const key = nameKey(name), alias = aliases[key];
    return Object.keys(snapshot.provinces).find(p => nameKey(p) === key)
        || (alias && Object.hasOwn(snapshot.provinces, alias) ? alias : null);
}

/** Printed abbreviations must cover every word, and match exactly one name. */
export function resolveArea(name, names, aliases = AREA_ALIASES) {
    const key = nameKey(name);
    const exact = names.find(n => nameKey(n) === key);
    if (exact) return exact;
    // A two-sided Area ("Mazovia & Malopolska") is printed in either order
    // (S2-01's Poland controls "Malopolska & Mazovia"): the sides name the same
    // Area, so the order of the two halves is not part of the name.
    // A two-sided name ("Mazovia & Malopolska") is printed in either order and
    // nameKey drops the "&", so the SAME SET of words names the same Area.
    const wordList = key.split(' ').filter(Boolean);
    if (wordList.length > 1) {
        const sortedKey = wordList.slice().sort().join(' ');
        const sameWords = names.filter(n => nameKey(n).split(' ').filter(Boolean).sort().join(' ') === sortedKey);
        if (sameWords.length === 1) return sameWords[0];
    }
    if (aliases[key] && names.includes(aliases[key])) return aliases[key];
    const words = key.split(' ');
    const fits = names.filter(n => {
        const full = nameKey(n).split(' ');
        return full.length === words.length && words.every((w, i) => w && full[i].startsWith(w));
    });
    return fits.length === 1 ? fits[0] : null;
}

const insist = (ok, source, message) => { if (!ok) throw new Error(`${source}: ${message}`); };
const cleanEnd = text => text.trim().replace(/\.$/, '').trim();
const sorted = values => [...values].sort((a, b) => a.localeCompare(b));
function parts(text, separator = ',') {
    const out = []; let depth = 0, start = 0;
    for (let i = 0; i < text.length; i++) {
        if (text[i] === '(') depth++;
        if (text[i] === ')') depth--;
        if (text[i] === separator && !depth) { out.push(text.slice(start, i).trim()); start = i + 1; }
    }
    out.push(text.slice(start).trim());
    return out;
}
function byYear(text, year, source) {
    const values = text.split('/').map(s => s.trim());
    insist(values.length <= 2 && values.every(Boolean), source, `неверная пара лет «${text}»`);
    return values.length === 1 ? values[0] : values[YEARS.indexOf(year)];
}

function provinceEntry(raw, year, source) {
    const alternatives = parts(raw, '/');
    insist(alternatives.length <= 2, source, `неверная запись провинции «${raw}»`);
    let text = alternatives.length === 2 ? alternatives[YEARS.indexOf(year)] : raw;
    if (text === 'нет') return null;
    // Edirne (крупная; столица)/(обычная): the second side inherits the name,
    // but not the first side's attributes or capital marker.
    if (text.startsWith('(')) text = alternatives[0].split('(')[0].trim() + ' ' + text;
    const match = /^([^()]+?)(?:\s*\(([^()]*)\))?$/.exec(text.trim());
    insist(match, source, `неразобранная провинция «${text}»`);
    const name = match[1].trim();
    insist(/^\p{L}/u.test(name) && !/[А-Яа-яЁё/;]/.test(name), source, `неверное имя провинции «${name}»`);
    const attrs = (match[2] || '').split(/[,;]/).map(s => s.trim()).filter(Boolean)
        .map(s => byYear(s, year, source));
    let size = 'small', capital = false, realm = null, gold = false, crown = false;
    for (const attr of attrs) {
        if (attr === 'крупная') size = 'large';
        else if (attr === 'обычная') size = 'small';
        else if (attr === 'золото') gold = true;
        else if (attr === 'символ короны') crown = true;
        else if (/^столица(?: |$)/.test(attr)) {
            capital = true;
            const owner = attr.slice('столица'.length).trim();
            insist(!owner || owner === 'Papal St.', source, `неизвестное имя столицы «${owner}»`);
            if (owner) realm = 'papal-states';
        } else insist(false, source, `неизвестное свойство «${attr}»`);
    }
    return { name, size, tax: size === 'large' ? 2 : 1, gold, capital, realm, crown };
}

function parseAreas(text) {
    const snapshots = Object.fromEntries(YEARS.map(year => [year, {
        year, areas: [], province: {}, provinces: {}, capitals: [], faiths: {},
    }]));
    const shared = []; let region = '';
    const seen = new Set();
    text.split(/\r?\n/).forEach((line, i) => {
        if (line.startsWith('## ')) {
            region = line.slice(3).trim();
            insist(MAIN_REGIONS.has(region) || DISTANT_REGIONS.has(region), SOURCES.areas, `неизвестный регион ${region}`);
            return;
        }
        if (!line.startsWith('- ')) return;
        const source = `${SOURCES.areas}:${i + 1}`;
        const row = /^- (.+?) — (.+)$/.exec(line);
        insist(row && region, source, 'ожидалась область и список провинций');
        const [, name, body] = row;
        insist(!seen.has(name), source, `дубль области ${name}`); seen.add(name);
        const sentence = body.search(/\.\s+(?=Религия|Католичество|Православие|Ислам|Протестантизм|Контр-реформы|Знак)/i);
        const content = cleanEnd(sentence < 0 ? body : body.slice(0, sentence));
        const tail = sentence < 0 ? '' : body.slice(sentence + 1).trim();
        const faith = /^(?:Религия:\s*)?([^.]*)\./i.exec(tail);
        const religionText = faith && !/^Религия с|^Знак/.test(faith[1]) ? faith[1].trim() : '';
        const spreading = /Религия с этой области также распространяется на ([^.]+)\./.exec(tail);
        if (spreading) shared.push({ from: name, to: spreading[1].split(/,\s*| и /), source });
        let remaining = religionText ? tail.slice(faith[0].length).trim() : tail;
        if (spreading) remaining = remaining.replace(spreading[0], '').trim();
        remaining = remaining.replace('Знак орла.', '').trim();
        insist(!remaining, source, `неразобранное свойство области «${remaining}»`);
        const territory = /^территория(?: \((золото)\))?; число в круге — (.+)$/.exec(content);
        for (const year of YEARS) {
            const snapshot = snapshots[year];
            const area = { name, region, distant: DISTANT_REGIONS.has(region), provinces: [],
                religion: null, elector: /Знак орла\./.test(tail), ports: [], source };
            if (religionText) {
                const value = byYear(religionText, year, source).toLowerCase();
                insist(FAITHS[value], source, `неизвестная религия «${value}»`);
                area.religion = FAITHS[value];
            }
            let provinces;
            if (territory) {
                const value = byYear(territory[2], year, source);
                area.gold = !!territory[1];
                if (/^\d+$/.test(value)) {
                    area.territory = Number(value); provinces = [];
                    insist(area.territory >= 1 && area.territory <= 3, source, 'число территории вне 1–3');
                } else {
                    provinces = [provinceEntry(value + (area.gold ? ' (золото)' : ''), year, source)];
                }
            } else {
                provinces = parts(content).map(p => provinceEntry(p, year, source)).filter(Boolean);
            }
            for (const entry of provinces) {
                insist(!Object.keys(snapshot.province).some(n => nameKey(n) === nameKey(entry.name)), source, `дубль провинции ${entry.name}`);
                area.provinces.push(entry.name);
                snapshot.province[entry.name] = name;
                snapshot.provinces[entry.name] = { ...entry, area: name, hre: false, ports: [], island: false, source };
                if (entry.capital) snapshot.capitals.push({ province: entry.name, realm: entry.realm, source });
            }
            snapshot.areas.push(area);
        }
    });
    insist(seen.size > 0, SOURCES.areas, 'нет областей');
    for (const { from, to, source } of shared) for (const year of YEARS) {
        const snapshot = snapshots[year], origin = snapshot.areas.find(a => a.name === from);
        insist(origin.religion, source, `${from}: нет религии для общей метки`);
        for (const name of to) {
            const target = snapshot.areas.find(a => a.name === name);
            insist(target, source, `неизвестная область общей религии ${name}`);
            insist(!target.religion || target.religion === origin.religion, source, `две религии у ${name}`);
            target.religion = origin.religion; target.religionFrom = from;
        }
    }
    for (const snapshot of Object.values(snapshots)) {
        for (const area of snapshot.areas) if (area.religion) snapshot.faiths[area.name] = area.religion;
    }
    return snapshots;
}

function parseAdjacency(text, names) {
    const adjacency = {}, directed = new Map();
    text.split(/\r?\n/).forEach((line, i) => {
        if (!line.startsWith('- ')) return;
        const source = `${SOURCES.adjacency}:${i + 1}`;
        const row = /^- (.+?) — (.+)$/.exec(line);
        insist(row, source, 'ожидалась область и список соседей');
        const [, name, body] = row;
        insist(names.has(name) && !Object.hasOwn(adjacency, name), source, `неизвестная/повторная область ${name}`);
        adjacency[name] = [];
        if (/^(?:соседей нет|нет)\.$/i.test(body)) return;
        for (const entry of parts(cleanEnd(body))) {
            const m = /^([^()]+?)(?:\s*\(([^)]+)\))?$/.exec(entry);
            insist(m, source, `неверный сосед «${entry}»`);
            const target = m[1].trim(), note = (m[2] || '').trim();
            const kind = { '': 'ordinary', 'горы': 'mountain', 'другая карта': 'cross-map', 'пролив': 'strait' }[note];
            insist(kind, source, `неизвестная граница «${note}»`);
            insist(names.has(target) && name !== target, source, `неверный сосед ${target}`);
            insist(!adjacency[name].includes(target), source, `дубль связи ${name} — ${target}`);
            adjacency[name].push(target); directed.set(`${name}\0${target}`, kind);
        }
    });
    insist(names.size === Object.keys(adjacency).length, SOURCES.adjacency, 'списки областей не совпали');
    const edges = [];
    for (const [from, targets] of Object.entries(adjacency)) for (const to of targets) {
        const kind = directed.get(`${from}\0${to}`);
        insist(directed.get(`${to}\0${from}`) === kind, SOURCES.adjacency, `нет такой же обратной связи ${to} — ${from}`);
        if (from < to) edges.push({ from, to, kind });
    }
    return { adjacency, edges };
}

function parseHre(text, years) {
    let section = '', splitArea = ''; const whole = [], divisions = [], electors = [];
    const assigned = Object.fromEntries(YEARS.map(year => [year, new Set()]));
    const set = (year, area, raw, inside, source) => {
        const s = years[year], p = resolveProvince(raw, s);
        insist(p && s.province[p] === area, source, `провинция ${raw} не в ${area} (${year})`);
        insist(!assigned[year].has(p), source, `повторное положение ${p} в СРИ (${year})`);
        assigned[year].add(p);
        s.provinces[p].hre = inside;
    };
    text.split(/\r?\n/).forEach((line, i) => {
        const source = `${SOURCES.hre}:${i + 1}`;
        if (line.startsWith('## ')) { section = line.slice(3); splitArea = ''; return; }
        if (line.startsWith('### ')) {
            splitArea = line.slice(4).trim(); divisions.push(splitArea);
            insist(years[1444].areas.some(a => a.name === splitArea), source, `неизвестная область ${splitArea}`);
            return;
        }
        if (section === 'Области целиком внутри границы' && line.startsWith('- ')) {
            const area = line.slice(2).trim();
            insist(years[1444].areas.some(a => a.name === area), source, `неизвестная область ${area}`);
            insist(!whole.includes(area), source, `дубль области ${area}`); whole.push(area);
            for (const year of YEARS) for (const p of years[year].areas.find(a => a.name === area).provinces) set(year, area, p, true, source);
        } else if (splitArea && /^- (Внутри|Снаружи):/.test(line)) {
            const m = /^- (Внутри|Снаружи): (.+)\.$/.exec(line);
            insist(m, source, 'неверный список частей СРИ');
            for (const year of YEARS) for (const p of parts(m[2])) set(year, splitArea, p, m[1] === 'Внутри', source);
        } else if (section.startsWith('CENTRAL ITALY') && line.startsWith('- ')) {
            const m = /^- (.+?) — (.+)\.$/.exec(line); insist(m, source, 'неверная граница CENTRAL ITALY');
            for (const year of YEARS) {
                const value = byYear(m[2], year, source);
                insist(['внутри', 'снаружи'].includes(value), source, `неверное положение «${value}»`);
                set(year, 'CENTRAL ITALY', m[1], value === 'внутри', source);
            }
        } else if (section === 'Курфюршеские области' && line.trim()) {
            electors.push(...parts(cleanEnd(line)));
        }
    });
    insist(whole.length && electors.length, SOURCES.hre, 'нет границ или курфюрстов');
    for (const s of Object.values(years)) {
        for (const name of whole.concat(divisions, ['CENTRAL ITALY'])) {
            const area = s.areas.find(a => a.name === name);
            insist(area.provinces.every(p => assigned[s.year].has(p)), SOURCES.hre, `неполная граница ${name} (${s.year})`);
        }
        for (const area of s.areas) {
            const n = area.provinces.filter(p => s.provinces[p].hre).length;
            area.hre = !n ? 'outside' : n === area.provinces.length ? 'inside' : 'partial';
        }
        insist(JSON.stringify(sorted(electors)) === JSON.stringify(sorted(s.areas.filter(a => a.elector).map(a => a.name))), SOURCES.hre, 'курфюршеские отметки не совпали со справочником областей');
        s.hre = { wholeAreas: whole.slice(), splitAreas: divisions.filter(a => s.areas.find(x => x.name === a).hre === 'partial'),
            areas: s.areas.filter(a => a.hre !== 'outside').map(a => a.name),
            provinces: Object.keys(s.provinces).filter(p => s.provinces[p].hre), electors: electors.slice() };
        if (s.areas.find(a => a.name === 'CENTRAL ITALY').hre === 'partial') s.hre.splitAreas.push('CENTRAL ITALY');
    }
}

function parseSeas(text, years) {
    const zones = [], bridgeRows = [], fields = new Map(); let zone = null, panel = '';
    text.split(/\r?\n/).forEach((line, i) => {
        const source = `${SOURCES.seas}:${i + 1}`, t = line.trim();
        if (!t || t.startsWith('Буква\t')) return;
        if (/^[A-I]\t/.test(t)) { bridgeRows.push({ cells: t.split('\t'), source }); return; }
        if (/^(Главная карта|Панел|Врезка)/.test(t)) { panel = t; zone = null; return; }
        const head = /^(\d+)\. (.+?)([†*]?)$/.exec(t);
        if (head) {
            insist(Number(head[1]) === zones.length + 1 && panel, source, 'неверный номер/панель моря');
            zone = { name: head[2], panel, marker: head[3] || null, slots: null,
                nodes: [], ports: [], neighbours: [], letters: [], source };
            insist(!zones.some(z => z.name === zone.name), source, `дубль моря ${zone.name}`);
            zones.push(zone); fields.set(zone.name, new Set()); return;
        }
        insist(zone, source, `неразобранная строка «${t}»`);
        const field = t.split(':')[0];
        insist(!fields.get(zone.name).has(field), source, `повтор поля ${field}`);
        fields.get(zone.name).add(field);
        if (t.startsWith('Порты: ')) {
            zone.ports = (t.slice(7) === 'нет' ? [] : parts(t.slice(7))).map(raw => ({ name: raw.replace(/\s*\(остр\.\)$/, ''), island: /\(остр\.\)/.test(raw) }));
        } else if (t.startsWith('Узлы: ')) {
            const m = /^Узлы: (.+?)\s*[·]?\s*слоты: (\d+|нет)$/.exec(t);
            insist(m, source, 'неверные торговые узлы/слоты');
            zone.nodes = m[1].trim() === 'нет' ? [] : parts(m[1].replace(/\s*·$/, '').trim());
            zone.slots = m[2] === 'нет' ? null : Number(m[2]);
        } else if (t.startsWith('Смежные: ')) {
            for (const raw of parts(cleanEnd(t.slice(9)))) {
                if (/^букв/.test(raw)) zone.letters.push(...(raw.match(/[A-I]/g) || []));
                else zone.neighbours.push(raw);
            }
        } else insist(false, source, `неразобранная строка «${t}»`);
    });
    insist(zones.length > 0, SOURCES.seas, 'нет морских зон');
    for (const z of zones) insist(['Порты', 'Узлы', 'Смежные'].every(f => fields.get(z.name).has(f)), z.source, 'неполная морская зона');
    const names = zones.map(z => z.name), edges = new Map(), connections = [];
    const resolve = (raw, source) => {
        const name = resolveArea(raw, names, SEA_ALIASES);
        insist(name, source, `неизвестное море «${raw}»`); return name;
    };
    const edge = (a, b, extraMonarchPower = 0, letter = null) => {
        insist(a !== b, SOURCES.seas, `петля моря ${a}`);
        const [from, to] = [a, b].sort(), key = `${from}\0${to}`;
        const prev = edges.get(key);
        if (prev) {
            insist(prev.extraMonarchPower === extraMonarchPower, SOURCES.seas, `разная цена перехода ${a} — ${b}`);
            if (letter && !prev.letters.includes(letter)) prev.letters.push(letter);
        } else edges.set(key, { from, to, extraMonarchPower, letters: letter ? [letter] : [] });
    };
    for (const z of zones) for (const n of z.neighbours) edge(z.name, resolve(n, z.source));
    for (const { cells, source } of bridgeRows) {
        insist(cells.length === 4, source, 'неверная строка межкарточного перехода');
        const [letter, left, right, cost] = cells;
        insist(['—', '+ сила монарха'].includes(cost), source, `неизвестная цена «${cost}»`);
        const sides = raw => raw.split(';').flatMap(p => p.replace(/^[^:]+:\s*/, '').split('+')).map(p => resolve(p.trim(), source));
        const a = sides(left), b = sides(right), extraMonarchPower = cost === '—' ? 0 : 1;
        insist(!connections.some(c => c.letter === letter), source, `дубль перехода ${letter}`);
        for (const name of a.concat(b)) insist(zones.find(z => z.name === name).letters.includes(letter), source, `${name} не указывает переход ${letter}`);
        for (const from of a) for (const to of b) edge(from, to, extraMonarchPower, letter);
        connections.push({ letter, from: a, to: b, extraMonarchPower, source });
    }
    for (const z of zones) for (const letter of z.letters) {
        const c = connections.find(c => c.letter === letter);
        insist(c && c.from.concat(c.to).includes(z.name), z.source, `неразрешённый переход ${letter}`);
    }
    const adjacency = Object.fromEntries(names.map(n => [n, []]));
    for (const e of edges.values()) { adjacency[e.from].push(e.to); adjacency[e.to].push(e.from); }
    const tradeZones = {};
    for (const z of zones) for (const node of z.nodes) {
        const id = tradeNodeId(node);
        (tradeZones[id] ||= []).push(z.name);
    }
    for (const s of Object.values(years)) {
        s.ports = {};
        for (const z of zones) for (const port of z.ports) {
            const province = resolveProvince(port.name, s);
            const areaName = province ? s.province[province] : resolveArea(port.name, s.areas.map(a => a.name));
            const area = s.areas.find(a => a.name === areaName);
            insist(area && (province || area.territory), z.source, `порт ${port.name} не найден (${s.year})`);
            const name = province || area.name;
            const entry = s.ports[name] ||= { name, province, area: area.name, island: false, seas: [] };
            entry.island ||= port.island;
            if (!entry.seas.includes(z.name)) entry.seas.push(z.name);
            if (!area.ports.includes(name)) area.ports.push(name);
            if (province) {
                s.provinces[province].ports.push(z.name); s.provinces[province].island ||= port.island;
            }
        }
    }
    return { zones, adjacency, edges: [...edges.values()], connections, tradeZones,
        aliases: { ...SEA_ALIASES }, tradeNodeAliases: { ...TRADE_NODE_ALIASES } };
}

// The printed Asian Continent board («Asian Continent Map», DD p. 394-399) is
// a THIRD start map beside the 1444 and 1618 sides, over the 1444 era — Asia
// plays in one time period only. Yarkand and Tibet are ordinary distant Areas
// of that board and the theatre's roads differ from the base board's, so the
// map itself is geography: baked into `boards['eastern-asia']`. Scenario
// rules only SELECT the board and carry setup (closed Regions, the Tsang NPR,
// Yarkand's vassalage).
const EASTERN_ASIA = {
    key: 'eastern-asia',
    source: 'EU4/Допчик/ddaeff23-f6bc-49e7-b6f5-61f65500ee18.webp',
    areas: ['YARKAND', 'TIBET'],
    provinces: [
        { name: 'Yarkand', area: 'YARKAND', size: 'small', tax: 1, realm: 'yarkand' },
        { name: 'Tibet', area: 'TIBET', size: 'small', tax: 1, realm: 'tsang' },
    ],
    addEdges: [['YARKAND', 'KAZAKHSTAN'], ['YARKAND', 'SAMARKAND'], ['YARKAND', 'BALKH'],
        ['YARKAND', 'CHAGATAI'], ['YARKAND', 'TIBET'], ['TIBET', 'CHAGATAI'], ['TIBET', 'CHENGDU']],
    removeEdges: [['SAMARKAND', 'CHAGATAI']],
};

/** The third start map: the 1444 snapshot + its two Areas and its own roads. */
function easternAsiaBoard(years, adjacency, edges) {
    const base = years[1444];
    const board = { ...base, areas: base.areas.slice(), province: { ...base.province },
        provinces: { ...base.provinces }, faiths: { ...base.faiths }, capitals: base.capitals.slice() };
    for (const row of EASTERN_ASIA.provinces) {
        board.areas.push({ name: row.area, region: 'Индия и Аравия', distant: true, provinces: [row.name],
            religion: null, elector: false, ports: [], hre: 'outside', source: EASTERN_ASIA.source });
        board.province[row.name] = row.area;
        board.provinces[row.name] = { ...row, gold: false, capital: true, crown: false, hre: false,
            ports: [], island: false, source: EASTERN_ASIA.source };
        board.faiths[row.area] = null;
        board.capitals.push({ province: row.name, realm: row.realm, source: EASTERN_ASIA.source });
    }
    const drop = new Set(EASTERN_ASIA.removeEdges.map(([a, b]) => [a, b].sort().join('|')));
    board.adjacency = Object.fromEntries(Object.entries(adjacency).map(([a, list]) => [a, list.slice()]));
    board.adjacency.YARKAND = [];
    board.adjacency.TIBET = [];
    for (const [a, list] of Object.entries(board.adjacency))
        board.adjacency[a] = list.filter(b => !drop.has([a, b].sort().join('|')));
    for (const [a, b] of EASTERN_ASIA.addEdges) {
        if (!board.adjacency[a].includes(b)) board.adjacency[a].push(b);
        if (!board.adjacency[b].includes(a)) board.adjacency[b].push(a);
    }
    board.edges = edges.filter(e => !drop.has([e.from, e.to].sort().join('|')))
        .concat(EASTERN_ASIA.addEdges.map(([from, to]) => ({ from, to, kind: 'ordinary' })));
    return board;
}

/** Read approved editable sources. Text overrides support parser tests. */
export function buildGeography(root, overrides = {}) {
    const read = key => overrides[key] ?? fs.readFileSync(path.join(root, SOURCES[key]), 'utf8');
    const areaText = read('areas'), years = parseAreas(areaText), secondaryCores = {};
    for (const match of areaText.matchAll(/^Core ([a-z-]+): (.+)\.$/gm)) {
        insist(!secondaryCores[match[1]], SOURCES.areas, 'повтор дополнительных Core-флагов');
        secondaryCores[match[1]] = parts(match[2]);
        for (const name of secondaryCores[match[1]]) insist(!!years[1444].provinces[name], SOURCES.areas, 'неизвестная Core-провинция: ' + name);
    }
    const { adjacency, edges } = parseAdjacency(read('adjacency'), new Set(years[1444].areas.map(a => a.name)));
    parseHre(read('hre'), years);
    const seas = parseSeas(read('seas'), years);
    const seenYears=new Set();
    for(const [line,row] of read('ports').split(/\r?\n/).entries()){
        if(!row.startsWith('- '))continue;
        const source=SOURCES.ports+':'+(line+1),match=/^- (1444|1618) — (.+)\.$/.exec(row);
        insist(match,source,'ожидался год и список неактивных портов');
        const year=Number(match[1]),snapshot=years[year],seen=new Set();
        insist(!seenYears.has(year),source,'повтор года');seenYears.add(year);
        for(const raw of parts(match[2])){
            const key=resolveProvince(raw,snapshot)||resolveArea(raw,snapshot.areas.map(a=>a.name));
            insist(key&&snapshot.ports[key],source,'неизвестный порт: '+raw);
            insist(!seen.has(key),source,'повтор порта: '+raw);seen.add(key);
            snapshot.ports[key].inactive=true;snapshot.ports[key].inactiveSource=source;
        }
    }
    insist(seenYears.size===2,SOURCES.ports,'нужны обе стороны поля');
    const book = { version: 2, sources: { ...SOURCES }, defaultYear: 1444, years, adjacency, edges, seas, secondaryCores,
        provinceAliases: { ...PROVINCE_ALIASES }, areaAliases: { ...AREA_ALIASES },
        boards: { [EASTERN_ASIA.key]: easternAsiaBoard(years, adjacency, edges) } };
    const errors = validateGeography(book);
    insist(!errors.length, 'география', errors.join('; '));
    // The third start map must stay self-contained: every Area named on it is
    // a node of its own adjacency and every road lands on one of its Areas.
    const asia = book.boards[EASTERN_ASIA.key];
    const areaNames = new Set(asia.areas.map(a => a.name));
    for (const name of EASTERN_ASIA.areas)
        insist(areaNames.has(name) && asia.adjacency[name], 'география', 'asian board: Area without adjacency: ' + name);
    for (const e of asia.edges)
        insist(areaNames.has(e.from) && areaNames.has(e.to), 'география', 'asian board: road off the board: ' + e.from + '–' + e.to);
    for (const [a, list] of Object.entries(asia.adjacency))
        for (const b of list)
            insist(areaNames.has(b) && (asia.adjacency[b] || []).includes(a), 'география', 'asian board: one-way adjacency ' + a + '–' + b);
    return book;
}

/** Structural checks also run on the stored artifact, not only parser output. */
export function validateGeography(book) {
    const errors = [], check = (ok, why) => { if (!ok) errors.push(why); };
    check(book && book.version === 2 && book.defaultYear === 1444, 'версия/год географии');
    if (!book || !book.years || !book.seas) return errors.concat('нет годов или морей');
    check(JSON.stringify(Object.keys(book.years).sort()) === JSON.stringify(YEARS.map(String)), 'состав годов');
    const graph = book.adjacency || {}, names = Object.keys(graph);
    check(new Set(names.map(nameKey)).size === names.length, 'совпадающие имена областей');
    const zones = book.seas.zones || [];
    const seaNames = new Set(zones.map(z => z.name));
    check(seaNames.size === zones.length && new Set([...seaNames].map(nameKey)).size === zones.length, 'совпадающие имена морей');
    for (const year of YEARS) {
        const s = book.years[year];
        if (!s) { errors.push(`нет среза ${year}`); continue; }
        const areas = s.areas || [], byName = new Map(areas.map(a => [a.name, a]));
        check(byName.size === areas.length && names.length === areas.length && names.every(n => byName.has(n)), `${year}: состав областей/графа`);
        const seen = new Set();
        check(s.year === year, `${year}: неверная дата среза`);
        check(new Set(Object.keys(s.provinces).map(nameKey)).size === Object.keys(s.provinces).length, `${year}: совпадающие имена провинций`);
        for (const area of areas) {
            check(Array.isArray(area.ports), `${year}/${area.name}: нет портов`);
            check(area.provinces.length > 0 || Number.isInteger(area.territory), `${year}/${area.name}: ни провинций, ни территории`);
            const inside = area.provinces.filter(n => s.provinces[n]?.hre).length;
            check(area.hre === (!inside ? 'outside' : inside === area.provinces.length ? 'inside' : 'partial'), `${year}/${area.name}: граница СРИ`);
            check(s.hre.electors.includes(area.name) === area.elector, `${year}/${area.name}: курфюрст`);
            if (area.religionFrom) check(byName.get(area.religionFrom)?.religion === area.religion, `${year}/${area.name}: общая религиозная метка`);
            for (const name of area.ports || []) check(s.ports[name]?.area === area.name, `${year}/${area.name}: лишний порт ${name}`);
            check((area.religion || null) === (s.faiths[area.name] || null), `${year}/${area.name}: религия`);
            check(!area.religion || Object.values(FAITHS).includes(area.religion), `${year}/${area.name}: неизвестная религия`);
            check(!area.territory || (area.provinces.length === 0 && area.territory >= 1 && area.territory <= 3), `${year}/${area.name}: территория`);
            for (const name of area.provinces) {
                const p = s.provinces[name];
                check(!seen.has(name), `${year}: повтор провинции ${name}`); seen.add(name);
                check(p && p.name === name && p.area === area.name && s.province[name] === area.name, `${year}/${name}: область`);
                if (!p) continue;
                check(['small', 'large'].includes(p.size) && p.tax === (p.size === 'large' ? 2 : 1), `${year}/${name}: размер`);
                check(typeof p.hre === 'boolean' && s.hre.provinces.includes(name) === p.hre, `${year}/${name}: СРИ`);
                check(p.ports.every(n => seaNames.has(n)), `${year}/${name}: неизвестное море`);
                check(typeof p.gold === 'boolean' && typeof p.capital === 'boolean' && typeof p.crown === 'boolean' && typeof p.island === 'boolean', `${year}/${name}: отметки провинции`);
                const port = s.ports[name];
                check(JSON.stringify(sorted(p.ports)) === JSON.stringify(sorted(port?.seas || [])), `${year}/${name}: морские зоны порта`);
                check(p.island === !!port?.island, `${year}/${name}: остров`);
            }
        }
        check(Object.keys(s.province).length === seen.size && Object.keys(s.provinces).length === seen.size, `${year}: пропущенная провинция`);
        for (const key of Object.keys(s.faiths)) check(byName.has(key), `${year}: вера неизвестной области ${key}`);
        check(JSON.stringify(sorted(s.capitals.map(c => c.province))) === JSON.stringify(sorted(Object.keys(s.provinces).filter(n => s.provinces[n].capital))), `${year}: состав столичных меток`);
        for (const c of s.capitals) check(s.provinces[c.province]?.capital && s.provinces[c.province].realm === c.realm, `${year}/${c.province}: столица`);
        for (const [field, status] of [['wholeAreas', 'inside'], ['splitAreas', 'partial']]) {
            check(JSON.stringify(sorted(s.hre[field])) === JSON.stringify(sorted(areas.filter(a => a.hre === status).map(a => a.name))), `${year}: СРИ ${field}`);
        }
        check(JSON.stringify(sorted(s.hre.areas)) === JSON.stringify(sorted(areas.filter(a => a.hre !== 'outside').map(a => a.name))), `${year}: области СРИ`);
        check(new Set(s.hre.provinces).size === s.hre.provinces.length, `${year}: повтор провинции СРИ`);
        check(s.hre.provinces.every(n => s.provinces[n]?.hre), `${year}: неизвестная провинция СРИ`);
        for (const p of Object.values(s.ports)) {
            check(byName.has(p.area) && byName.get(p.area).ports.includes(p.name), `${year}/${p.name}: порт вне области`);
            check(p.seas.length > 0 && p.seas.every(n => seaNames.has(n)), `${year}/${p.name}: порт без моря`);
            check(!p.province || s.provinces[p.province]?.area === p.area, `${year}/${p.name}: неверная провинция порта`);
            check(p.province || byName.get(p.area)?.territory, `${year}/${p.name}: порт не в провинции и не в территории`);
            for (const sea of p.seas) {
                const z = zones.find(z => z.name === sea);
                check(z && z.ports.some(raw => (resolveProvince(raw.name, s) || resolveArea(raw.name, names)) === p.name), `${year}/${p.name}: порт не напечатан в ${sea}`);
            }
        }
        for (const z of zones) for (const raw of z.ports) {
            const name = resolveProvince(raw.name, s) || resolveArea(raw.name, names);
            const port = s.ports[name];
            check(port && port.seas.includes(z.name) && (!raw.island || port.island), `${year}/${z.name}: потерян порт ${raw.name}`);
        }
    }
    for (const [from, list] of Object.entries(graph)) {
        check(new Set(list).size === list.length, `повтор сухопутной связи у ${from}`);
        for (const to of list) {
            check(from !== to && graph[to]?.includes(from), `обратная связь ${from} — ${to}`);
            check((book.edges || []).filter(e => (e.from === from && e.to === to) || (e.from === to && e.to === from)).length === 1, `тип границы ${from} — ${to}`);
        }
    }
    for (const e of book.edges || []) check(graph[e.from]?.includes(e.to) && ['ordinary', 'mountain', 'cross-map', 'strait'].includes(e.kind), `неверная граница ${e.from} — ${e.to}`);
    for (const [alias, target] of Object.entries(book.provinceAliases || {})) {
        check(alias === nameKey(alias) && YEARS.some(y => book.years[y]?.provinces[target]), `неверный вариант провинции ${alias} → ${target}`);
    }
    for (const [alias, target] of Object.entries(book.areaAliases || {})) check(alias === nameKey(alias) && names.includes(target), `неверный вариант области ${alias} → ${target}`);
    const seaGraph = book.seas.adjacency || {}, seaEdges = book.seas.edges || [];
    check(Object.keys(seaGraph).length === seaNames.size && Object.keys(seaGraph).every(n => seaNames.has(n)), 'состав морского графа');
    for (const z of zones) {
        check(z.slots === null || (Number.isInteger(z.slots) && z.slots >= 0), `${z.name}: торговые слоты`);
        check(Array.isArray(z.nodes) && Array.isArray(z.ports), `${z.name}: нет узлов или портов`);
    }
    for (const [from, list] of Object.entries(seaGraph)) {
        check(new Set(list).size === list.length, `повтор морской связи у ${from}`);
        for (const to of list) {
            check(from !== to && seaNames.has(from) && seaNames.has(to) && seaGraph[to]?.includes(from), `морская связь ${from} — ${to}`);
            check(seaEdges.filter(e => (e.from === from && e.to === to) || (e.from === to && e.to === from)).length === 1, `морской переход ${from} — ${to}`);
        }
    }
    for (const e of seaEdges) check(seaGraph[e.from]?.includes(e.to) && [0, 1].includes(e.extraMonarchPower), `морской переход ${e.from} — ${e.to}`);
    const connections = book.seas.connections || [];
    check(new Set(connections.map(c => c.letter)).size === connections.length, 'дубли буквенных переходов');
    for (const c of connections) {
        check(/^[A-I]$/.test(c.letter) && [0, 1].includes(c.extraMonarchPower), `неверный переход ${c.letter}`);
        for (const name of c.from.concat(c.to)) check(zones.find(z => z.name === name)?.letters.includes(c.letter), `неизвестная сторона ${c.letter}/${name}`);
        for (const from of c.from) for (const to of c.to) {
            check(seaEdges.some(e => ((e.from === from && e.to === to) || (e.from === to && e.to === from))
                && e.letters.includes(c.letter) && e.extraMonarchPower === c.extraMonarchPower), `потерян переход ${c.letter}: ${from} — ${to}`);
        }
    }
    const trade = {};
    for (const z of zones) {
        for (const letter of z.letters) check(connections.some(c => c.letter === letter && c.from.concat(c.to).includes(z.name)), `${z.name}: неизвестная буква ${letter}`);
        for (const n of z.nodes) (trade[tradeNodeId(n)] ||= []).push(z.name);
    }
    check(JSON.stringify(trade) === JSON.stringify(book.seas.tradeZones), 'привязки торговых узлов к морям');
    return errors;
}
