// ============================================================================
//  eu-extract.mjs — markdown of the transcription -> strict data (JSON)
// ----------------------------------------------------------------------------
//  node tools/eu-extract.mjs            parse and write EU4/transcription/data/*.json
//  node tools/eu-extract.mjs --check    parse and compare (exit 1 on drift)
//
//  The transcription (EU4/transcription/**/*.md) is the single source of truth.
//  This script only READS it: no image is opened, no fact is questioned — every
//  record carries the file (and the table row) it came from, so a later reader
//  can find the printed origin without leaving the repository.
//
//  What is parsed in this first version:
//    boards/realm-player-aid-*.md   realms: capital Area, religion+tax 1444/1618,
//                                   vassal-of arrow, "Not HRE" marker
//    cards/setup-1444-*.md          the 17 starting setup cards: provinces,
//                                   influence, relations, merchants, military,
//                                   character (ruler), colonists, ill health
//    boards/realm-player-aid-eastern-europe.md
//                                   the symbol table -> the canonical icon list
//    every .md                      every [symbol] -> alias counts for icons
//
//  The output is data/*.json: strict values, one entry per printed thing. The
//  game reads js/eu/EUData.js which eu-import.mjs builds from these files.
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

export const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
export const TX = path.join(ROOT, 'EU4', 'transcription');
export const DATA = path.join(TX, 'data');

const UAID = new Map([
    ['а', 'a'], ['б', 'b'], ['в', 'v'], ['г', 'g'], ['д', 'd'], ['е', 'e'], ['ё', 'e'], ['ж', 'zh'],
    ['з', 'z'], ['и', 'i'], ['й', 'y'], ['к', 'k'], ['л', 'l'], ['м', 'm'], ['н', 'n'], ['о', 'o'],
    ['п', 'p'], ['р', 'r'], ['с', 's'], ['т', 't'], ['у', 'u'], ['ф', 'f'], ['х', 'h'], ['ц', 'ts'],
    ['ч', 'ch'], ['ш', 'sh'], ['щ', 'sch'], ['ъ', ''], ['ы', 'y'], ['ь', ''], ['э', 'e'], ['ю', 'yu'],
    ['я', 'ya'],
]);

// Letters that do not decompose under NFD: without them "Lübeck" collapses to
// "l-beck" and "Münster" to "m-nster" — two different Realms sharing one id. A
// printed accent is not a word break, so the few letters of the corpus that are
// not precomposed are spelled out by hand.
const LETTER = new Map([
    ['ø', 'o'], ['æ', 'ae'], ['œ', 'oe'], ['ß', 'ss'], ['ł', 'l'], ['đ', 'd'],
]);

/** "Lübeck" -> "lubeck": lowercase, accents and the hand table above. */
function slugFold(text) {
    return String(text).toLowerCase()
        .replace(/[øæœßłđ]/g, ch => LETTER.get(ch))
        .normalize('NFD').replace(/\p{M}/gu, '');
}

/** A stable id from a printed name: "Bavaria & Swa." -> "bavaria-swa". */
function slug(name) {
    return slugFold(String(name))
        .replace(/[’'`]/g, '')
        .replace(/[^a-zа-яё0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .split('-')
        .map(part => [...part].map(ch => UAID.has(ch) ? UAID.get(ch) : ch).join(''))
        .join('-')
        .replace(/[^a-z0-9-]/g, '');
}

const files = rel => path.join(TX, rel);
const read = rel => fs.readFileSync(files(rel), 'utf8');

/** Markdown table rows of one file: [{ cells, line }] (separator rows skipped). */
function tableRows(text) {
    const out = [];
    text.split('\n').forEach((line, i) => {
        const t = line.trim();
        if (!t.startsWith('|')) return;
        if (/^\|[\s:|-]+\|?$/.test(t)) return;
        const cells = t.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
        out.push({ cells, line: i + 1 });
    });
    return out;
}

// Printed abbreviations of the aid -> the id of the Realm's setup card.
const REALM_ALIAS = {
    // The boards print the Province "Pfalz" and the aid prints the Realm
    // "The Palatinate": the same Realm, under two names.
    'pfalz': 'the-palatinate',
    // The aid abbreviates two Realms that other boards print in full: "Papal
    // St." is the "Papal States" of the map, "Bran.-Prussia" the "Brandenburg-
    // Prussia" of 1618. One Realm, one id, whatever the page calls it.
    'papal-st': 'papal-states', 'papal-states': 'papal-states',
    'bran-prussia': 'brandenburg-prussia', 'brandenburg-prussia': 'brandenburg-prussia',
    // A Scenario book may print the short half of the hyphen alone ("Prussia"
    // in S3-03) where the realms file's own name is the full "Bran.-Prussia":
    // the word-by-word match in parseCuria's `named()` cannot split a hyphenated
    // single token, so the short form is listed here instead.
    'prussia': 'brandenburg-prussia',
    'polish-lith-c': 'polish-lithuania', 'teutonic-o': 'teutonic-order',
    'teutonic-ord': 'teutonic-order', 'livonian-ord': 'livonian-order',
};

// A numbered Spain is not the generic Realm `spain`: the book's own setup text
// identifies Spain I as Castile and Spain II as Aragon. Keep those identities
// scoped to the Scenario whose Player Realms / Curia line prints them.
const SCENARIO_REALM_ALIAS = {
    'S1-05': { 'spain-i': 'castile' },
    'S3-08': { 'spain-ii': 'aragon' },
};

// ---------------------------------------------------------------------------
//  1. Realms from the Realm Player Aid
// ---------------------------------------------------------------------------
const RELIGION = { C: 'catholic', CR: 'counter-reformed', P: 'protestant', O: 'orthodox', M: 'muslim' };

/** "C 9+v" -> { religion, tax, vassalMarker }; "—" -> null. */
function parseEconomy(cell) {
    const text = String(cell || '').trim();
    if (!text || text === '—' || text === '-') return null;
    const m = /^([A-Z]{1,2})\s+(\d+)(\+v)?/.exec(text);
    if (!m) return null;
    const arrow = text.indexOf('→');
    const overlord = arrow >= 0 ? text.slice(arrow + 1).trim() : null;
    return {
        religion: RELIGION[m[1]] || m[1],
        tax: Number(m[2]),
        vassal: Boolean(m[3]),
        overlord,
        printed: m[0],
    };
}

/**
 * The Distant Continents realm aid prints economy differently from WE/EE's
 * "C 9+v": the tax comes first with a trailing "D" ("2D", "2D+v"), religion
 * — when printed at all — is the full word, not a letter code ("Muslim
 * 15D+v"), and an overlord is prose ("1D; сюзерен Timurids"), not a "→"
 * glyph. DEBT-DC-1: without this, every DC-only Realm's row fails
 * parseEconomy's letter-code regex and the realm is silently dropped.
 */
function parseEconomyDC(cell) {
    let text = String(cell || '').trim();
    if (!text || text === '—' || text === '-') return null;
    if (/^On (West|East) Eur/.test(text)) return null;
    let overlord = null;
    const suzerain = /;\s*сюзерен\s+([^;]+)$/i.exec(text);
    if (suzerain) { overlord = suzerain[1].trim(); text = text.slice(0, suzerain.index).trim(); }
    const arrow = text.indexOf('→');
    if (arrow >= 0) { overlord = text.slice(arrow + 1).trim(); text = text.slice(0, arrow).trim(); }
    const m = /^(?:([A-Za-z][A-Za-z\- ]*?)\s+)?(\d+)D(\+v)?$/.exec(text);
    if (!m) return null;
    const religion = m[1] ? m[1].trim().toLowerCase().replace(/\s+/g, '-') : null;
    return {
        religion,
        tax: Number(m[2]),
        vassal: Boolean(m[3]),
        overlord,
        printed: m[0],
    };
}

function parseAid(file, board) {
    const text = read(file);
    const parseEcon = board === 'DC' ? parseEconomyDC : parseEconomy;
    const realms = [];
    let section = '';
    text.split('\n').forEach((line, i) => {
        const h = /^## (.+)$/.exec(line.trim());
        if (h) { section = h[1].trim(); return; }
        const t = line.trim();
        if (!t.startsWith('|') || /Realm/.test(t) || /^\|[\s:|-]+\|?$/.test(t)) return;
        const cells = t.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
        if (cells.length < 4) return;
        const e1444 = parseEcon(cells[2]);
        const e1618 = parseEcon(cells[3]);
        if (!e1444 && !e1618 && !/On (West|East) Eur/.test(cells[2] + cells[3])) return;
        const rawId = slug(cells[0]);
        realms.push({
            id: REALM_ALIAS[rawId] || rawId,
            name: cells[0],
            board,
            section,
            capitalArea: cells[1].replace(/[()]/g, '').trim(),
            capitalOffBoard: /^\(/.test(cells[1]) || /Друг/i.test(cells[1]),
            y1444: e1444,
            y1618: e1618,
            marker: cells[4] || '',
            source: `EU4/transcription/${file}:${i + 1}`,
        });
    });
    return realms;
}

// ---------------------------------------------------------------------------
//  2. Setup cards: the printed starting position of the playable Realms
// ---------------------------------------------------------------------------
const SETUP_CARDS = ['cards/setup-1444-001-005.md', 'cards/setup-1444-006-010.md',
    'cards/setup-1444-011-015.md', 'cards/setup-1444-016-017.md'];

/** "Wien (L), Österreich, ..." -> [{ name, large }] */
function parseProvinceList(list) {
    return String(list)
        .split(/[,;]/)
        .map(s => s.trim())
        .filter(Boolean)
        .map(s => {
            const large = /\(L\)/.test(s);
            const name = s.replace(/\s*\(L\)\s*/gi, ' ').replace(/\s+/g, ' ').replace(/\.$/, '').trim();
            return { name, large };
        })
        .filter(p => p.name && p.name !== '-');
}

function parseSetupCard(body, headerLine, source) {
    const line = re => {
        const m = new RegExp('\\*\\*' + re + ':\\*\\*\\s*([^\\n]+)').exec(body);
        return m ? m[1].trim() : '';
    };
    const provincesRaw = line('Provinces');
    const distant = /Distant\s+\[Town\]:\s*([^;]+)/.exec(provincesRaw);
    const ownPart = provincesRaw.split(/Distant/)[0];
    const townMatch = /\[Town\]:\s*([^;]+)/.exec(ownPart);
    const vassalMatch = /\[Vassal token\]:\s*([^;]+)/.exec(provincesRaw);
    const choice = /Choose between/.test(provincesRaw);

    const influence = [];
    const infRaw = line('Influence');
    for (const m of infRaw.matchAll(/([A-Z][A-Za-zÀ-ÿ .&'’\-]+?)\s*\((\d+)\)/g)) {
        influence.push({ area: m[1].trim(), value: Number(m[2]) });
    }
    const imperial = [];
    for (const m of line('Imperial Influence').matchAll(/([A-Z][A-Za-zÀ-ÿ .&'\-]+?)\s*\((\d+)\)/g)) {
        imperial.push({ area: m[1].trim(), value: Number(m[2]) });
    }
    const merchants = [];
    for (const m of line('Merchants').matchAll(/([A-Za-zÀ-ÿ.+’' \-]+?)\s*\[Trade Node\]/g)) {
        merchants.push(m[1].trim());
    }

    const ruler = {};
    const person = line('Персонаж');
    if (person) {
        const interregnum = /\(Interregnum\)/.test(person);
        const council = /\((Privy Council|Estates-General)\)/.exec(person);
        const years = /(\d{3,4}[–-]\d{2,4}(?:\s+and\s+\d{3,4}[–-]\d{2,4})?)/.exec(person);
        const abilities = /Administrative (\d), Diplomatic (\d), Military (\d)/.exec(person);
        ruler.interregnum = interregnum;
        ruler.council = council ? council[1] : null;
        ruler.name = interregnum || council ? null
            : person.split(',')[0].replace(/^\(/, '').trim();
        ruler.years = years ? years[1] : null;
        ruler.mortality = (/смертность\s*—\s*([а-яё]+)/.exec(person) || [])[1] || null;
        ruler.abilities = abilities
            ? { adm: Number(abilities[1]), dip: Number(abilities[2]), mil: Number(abilities[3]) } : null;
        ruler.illHealth = /\[Ill Health token\]/.test(person);
        ruler.noDiceMentioned = /боевые кубики на ленте отсутствуют/.test(person);
        const dice = /; ([^;]*(?:Dice|Die))[;.]/.exec(person);
        ruler.battleDice = dice ? dice[1].trim() : null;
    }

    const military = [];
    const milRaw = line('Military');
    if (milRaw) {
        for (const part of milRaw.split(/,(?![^()]*\))/)) {
            const m = /^([A-Z][A-Za-z .&'’\-]+?)\s*\((.*)\)$/.exec(part.trim());
            if (m) military.push({ where: m[1].trim(), what: m[2].trim() });
            else if (part.trim()) military.push({ where: part.trim(), what: '' });
        }
    }

    return {
        card: headerLine.split(/\s+/)[0],
        provinces: townMatch ? parseProvinceList(townMatch[1]) : [],
        provinceChoice: choice,
        vassals: vassalMatch ? parseProvinceList(vassalMatch[1]) : [],
        distantProvinces: distant ? parseProvinceList(distant[1]) : [],
        influence,
        imperialInfluence: imperial,
        relations: line('Relations'),
        merchants,
        military,
        colonists: Number(line('Colonists')) || 0,
        ruler,
        source,
    };
}

function parseSetupCards() {
    const out = new Map();
    for (const file of SETUP_CARDS) {
        const text = read(file);
        const parts = text.split(/\n## /).slice(1);
        for (const part of parts) {
            const [head, ...rest] = part.split('\n');
            const body = rest.join('\n');
            const m = /^(\d{3}-\d)\s+(.+?)\s+1444$/.exec(head.trim());
            if (!m) continue;
            const name = m[2].trim();
            out.set(slug(name), {
                id: slug(name), name, nameEn: name,
                ...parseSetupCard(body, head, `EU4/transcription/${file} › ${m[1]} ${name} 1444`),
            });
        }
    }
    return out;
}

// ---------------------------------------------------------------------------
//  The icon id of every name the corpus may use inside [...]. One icon id per
//  printed symbol: the same id paints the map, the card and the panel.
// ---------------------------------------------------------------------------
/** Symbol-table row (slug of the printed label) -> icon id. */
const SYMBOL_ICON = {
    'ducat': 'ducats', 'town': 'town', 'vassal-token': 'vassal-token', 'vassal': 'vassal-token',
    'vassals': 'vassal-token', 'royal-marriage-token': 'royal-marriage',
    'royal-marriage-tokens': 'royal-marriage', 'royal-marriage': 'royal-marriage',
    'royal-marriages': 'royal-marriage', 'disputed-succession-token': 'disputed-succession',
    'disputed-succession': 'disputed-succession', 'influence': 'influence',
    'influence-cube': 'influence', 'influence-cubes': 'influence', 'claim-token': 'claim',
    'claim-tokens': 'claim', 'claim': 'claim', 'claims': 'claim', 'core-token': 'core-token',
    'core-tokens': 'core-token', 'core': 'core-token', 'cores': 'core-token',
    'colonist': 'colonist', 'colonists': 'colonist', 'cardinal': 'cardinal',
    'cardinals': 'cardinal', 'cube': 'cube', 'cubes': 'cube', 'prestige': 'prestige',
    'stability': 'stability', 'manpower': 'manpower', 'trade-power': 'trade-power',
    'trade-node': 'trade-node', 'trade-nodes': 'trade-node', 'imperial-authority': 'imperial-authority',
    'imperial-favor': 'imperial-favor', 'imperial-favors': 'imperial-favor',
    'imperial-favor-tokens': 'imperial-favor',
    'not-hre': 'not-hre', 'not-hre-token': 'not-hre', 'not-hre-tokens': 'not-hre',
    'ill-health-token': 'ill-health', 'ill-health': 'ill-health', 'interest-token': 'interest',
    'interest-tokens': 'interest', 'interest': 'interest', 'dnpr-token': 'dnpr-token',
    'dnpr-tokens': 'dnpr-token', 'revolutionary-token': 'revolutionary-token',
    'revolutionary-tokens': 'revolutionary-token', 'unrest': 'unrest', 'bot-power': 'bot-power',
    'rebel-unit': 'rebel-unit', 'rebel-units': 'rebel-unit', 'rebel-town': 'rebel-town',
    'rebel-towns': 'rebel-town', 'alliance': 'alliance', 'alliances': 'alliance',
    'alliance-token': 'alliance', 'allies': 'alliance', 'active-ally': 'active-ally',
    'activated-alliance': 'active-ally', 'reaction': 'reaction', 'battle-action': 'battle-action',
    'administrative-power': 'admin-power', 'diplomatic-power': 'dip-power',
    'military-power': 'mil-power', 'monarch-power': 'monarch-power',
    'battleground-area': 'battleground', 'battleground': 'battleground',
    'battleground-areas': 'battleground', 'power-struggle': 'battleground',
    'administrative-action-card': 'card-adm', 'diplomatic-action-card': 'card-dip',
    'military-action-card': 'card-mil', 'display-card': 'display-card',
    'covert-action': 'covert-action', 'religion': 'religion', 'religion-token': 'religion',
    'diverse-faiths': 'religion', 'elector-token': 'elector', 'blockade-token': 'blockade',
    'fortresses': 'fortress', 'merchants': 'merchant', 'province': 'province', 'area': 'area',
    'action': 'action', 'action-card': 'action-card', 'native-uprising': 'native-uprising',
    'on-the-13': 'on-the-13',
};
const SYMBOL_ICON_BY_LABEL = SYMBOL_ICON;

/** Symbols the prose writes in a shape of its own (a sentence, a combined token). */
const EXTRA_ICONS = {
    'icon': 'note', 'item-icon': 'note', 'icon-name': 'note',
    'towns': 'town', 'ducats': 'ducats', 'vassal-tokens': 'vassal-token',
    'power-struggle-token': 'battleground', 'power-struggle-symbol': 'battleground',
    'power-struggle-token-token': 'battleground',
    'skull': 'character-mortality', 'icon': 'note', 'item-icon': 'note',
    'covert-action-reaction': 'covert-action', 'covert-action-reaction-': 'covert-action',
    'protestant-counter-reformed-token': 'religion',
    '2-infantery-dice-1-cavalry-die': 'die-infantry',
    '2-infantry-dice-1-cavalry-die': 'die-infantry',
    'dnpr-expansion-icon': 'dnpr-token', '1618-start-variant': 'note', '1618-start': 'note',
    'battleground-area-token-yellow-circle': 'battleground',
    'battleground-area-token-yellow-circle-': 'battleground',
    'battleground-area-token': 'battleground', 'token-yellow-circle': 'battleground',
    'yellow-circle': 'battleground', 'shield-crown': 'realm-marker', 'port-dot': 'port-dot',
    'trade-good-icon': 'trade-good', '3-of-completed-ages': 'age',
};

// Print-set names of the four kinds of battle dice and their results.
const DICE_ALIASES = {
    'infantry': 'die-infantry', 'cavalry': 'die-cavalry', 'artillery': 'die-artillery',
    'single-infantery': 'die-infantry', 'single-infantry': 'die-infantry',
    'double-infantery': 'die-infantry-double', 'double-infantry': 'die-infantry-double',
    'artillery-result': 'die-artillery', 'artillery-results': 'die-artillery',
    'artillery-hit': 'die-artillery', 'd-die': 'die-artillery',
    '2-infantery-dice-1-cavalry-die': 'die-infantry',
    '2-artillery-dice': 'die-artillery', '3-battle-dice-of-your-choice': 'die-infantry',
};

// ---------------------------------------------------------------------------
//  3. The symbol table of the Realm Player Aid -> canonical icons
// ---------------------------------------------------------------------------
function parseSymbols() {
    const text = read('boards/realm-player-aid-eastern-europe.md');
    const start = text.indexOf('## Символы и сокращения на листе');
    if (start < 0) return [];
    const out = [];
    for (const { cells, line } of tableRows(text.slice(start))) {
        if (cells.length < 2) continue;
        if (/^Символ/.test(cells[0])) continue;
        out.push({ id: slug(cells[0]), label: cells[0], gloss: cells[1], source: `boards/realm-player-aid-eastern-europe.md:${line}` });
    }
    return out;
}

// ---------------------------------------------------------------------------
//  4. Every [symbol] in the corpus -> what the icons must cover
// ---------------------------------------------------------------------------
/** Tokens that are typography notes, not game symbols. */
const NOTE_TOKENS = new Set(['sic', 'sic; как напечатано', 'sic — пропущено «at»', 'зачёркнуто',
    'серый', 'все названия серые', 'корона', 'gold', 'красный', 'green 2', 'orange 3', 'blue 1',
    'hazard', 'hazard icon', 'icon-name', 'жёлтая точка-порт', 'gold-картуш',
    'щит-корона', 'жёлтая точка-порт на карте', 'жетон+жёлтый круг', 'товар-иконка',
    'значок DNPR Expansion', 'жетон Battleground Area + жёлтый круг',
    'Battleground Area token + yellow circle',
    'пиктограмма «скрещённые молотки/топоры»', 'пиктограмма «три короны»', 'пиктограмма «куб со звездой»',
    'зелёный квадрат с цифрой «2»', 'оранжевый круг', 'orange circle', 'жёлтый круг']);

function scanTokens() {
    const counts = new Map();
    const walk = dir => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            if (e.name === 'data' || e.name.startsWith('.')) continue;
            const full = path.join(dir, e.name);
            if (e.isDirectory()) { walk(full); continue; }
            if (!e.name.endsWith('.md')) continue;
            const rel = path.relative(TX, full).split(path.sep).join('/');
            const text = fs.readFileSync(full, 'utf8');
            for (const m of text.matchAll(/\[([^\]\[\n]{1,40})\]/g)) {
                const raw = m[1].trim();
                if (/^[`']/.test(raw) || /^(стр\.|сдругой)/.test(raw)) continue;
                const entry = counts.get(raw) || { raw, count: 0, files: new Set() };
                entry.count++;
                entry.files.add(rel);
                counts.set(raw, entry);
            }
        }
    };
    walk(TX);
    return counts;
}

// ---------------------------------------------------------------------------
//  Idea cards and Mission cards: cards/ideas-*.md, cards/missions-*.md
//  An Idea sheet is one deck of ten: "## 1. Cannons", a Basic-idea flag, an Age
//  marker, a Government Form label and the printed text lines.
//  A Mission sheet is twelve faces: "## r01c01 — Claims in Aragon", the printed
//  Prestige, the chain of prerequisites and the requirement line.
// ---------------------------------------------------------------------------
const DECK_WORD = { administrative: 'adm', diplomatic: 'dip', military: 'mil' };

function parseIdeaSheet(name) {
    const rel = 'cards/' + name;
    const deck = DECK_WORD[/ideas-(\w+)-2023/.exec(name)[1]] || 'adm';
    const text = read(rel);
    const ideas = [];
    for (const block of text.split(/\n## /).slice(1)) {
        const lines = block.split('\n');
        const head = /^(\d+)\.\s+(.+)$/.exec(lines[0]);
        if (!head) continue;                       // "## Свод листа" is not a face
        const num = Number(head[1]);
        const body = lines.slice(1).join('\n').trim();
        const age = /Метка:\s*(IV|III|II|I)\b/.exec(body);
        ideas.push({
            id: deck.toUpperCase() + '-IDEA-' + String(num).padStart(2, '0'),
            deck,
            num,
            title: head[2].trim(),
            // Every face of the 2023 sheets prints the same price; the note at the
            // top of each sheet is where the number is written.
            cost: Number((/(\d+)\s+(?:Administrative|Diplomatic|Military) Power/.exec(text) || [0, 0])[1]),
            age: age ? { I: 1, II: 2, III: 3, IV: 4 }[age[1]] : null,
            basic: /Basic Idea/.test(body),
            government: /Government Form/.test(body),
            text: body.split('\n').map(l => l.trim()).filter(Boolean),
            source: rel + ' #' + num,
        });
    }
    return ideas;
}

function parseMissionSheet(name) {
    const rel = 'cards/' + name;
    const realm = /^missions-(.+?)-2023\.md$/.exec(name);
    const text = read(rel);
    const missions = [];
    for (const block of text.split(/\n## /).slice(1)) {
        const lines = block.split('\n');
        const head = /^(r\d+c\d+)\s+—\s+(.+)$/.exec(lines[0]);
        if (!head) continue;
        const body = lines.slice(1).join('\n');
        const prestige = /Престиж:\s*(\d+)/.exec(body);
        const chain = /Цепочка:\s*([^\n]+)/.exec(body);
        const requirement = body.split('\n').find(l => l.trim() && !/^(\*\*)?(Престиж|Цепочка|Effect|\*\*Effect)/.test(l.trim()));
        // A sheet is named after the Realms it serves: "castile-spain" is the deck
        // of Castile (Spain is the same Realm later in the game), so the first
        // name is the affiliation and the whole sheet name is kept as the deck.
        const realms = realm ? realm[1].split('-') : ['generic'];
        missions.push({
            id: (realm ? realm[1].toUpperCase() : 'GENERIC') + '-' + head[1],
            position: head[1],
            realm: realms[0],
            deck: realm ? realm[1] : 'generic',
            title: head[2].trim(),
            prestige: prestige ? Number(prestige[1]) : 0,
            chain: chain ? chain[1].trim() : '',
            requirement: requirement ? requirement.trim() : '',
            text: body.split('\n').map(l => l.trim()).filter(Boolean),
            source: rel + ' ' + head[1],
        });
    }
    return missions;
}

/**
 * Milestones — cards/milestones-age-N.md. Not a table but a sheet of faces:
 * "## MS1-r01c01 — Acquire Subjects", a line with the Category and the extra
 * Reward, then the requirement in plain prose. The 5/3/1 Prestige ladder is the
 * same on every face and lives in EURulesData.MISSIONS, not here.
 */
function parseMilestoneSheet(name) {
    const rel = 'cards/' + name;
    const age = Number(/(\d)/.exec(/milestones-age-(\d)/.exec(name)[1])[1]);
    const text = read(rel);
    const milestones = [];
    for (const block of text.split(/\n## /).slice(1)) {
        const lines = block.split('\n');
        const head = /^(MS\d-r\d+c\d+)\s+—\s+(.+)$/.exec(lines[0]);
        if (!head) continue;
        const body = lines.slice(1).join('\n');
        const cat = /Категория\s*\/\s*фон:\**\s*([A-Za-z]+)/.exec(body);
        const reward = /Награда:\**\s*([^.\n]+)/.exec(body);
        const requirement = lines.slice(1).find(l => l.trim() && !/^(\*\*)?(Категория|Награда)/.test(l.trim()));
        milestones.push({
            id: head[1],
            age,
            position: head[1].split('-')[1] || '',
            category: cat ? cat[1].toLowerCase() : '',
            title: head[2].trim(),
            // The lower-right corner: "+2 Military Power" or "+5 Ducats". Parsed
            // here so no rule file has to read a sentence for a number.
            reward: reward ? reward[1].trim() : '',
            rewardKind: reward ? (/Ducats?$/i.test(reward[1].trim()) ? 'ducats' : (/Power$/i.test(reward[1].trim()) ? 'power' : '')) : '',
            rewardAmount: reward ? Number((/\+?(\d+)/.exec(reward[1]) || [0, 0])[1]) : 0,
            rewardPower: reward ? ((/(Administrative|Diplomatic|Military)/.exec(reward[1]) || [0, ''])[1].slice(0, 3).toLowerCase()) : '',
            requirement: requirement ? requirement.trim() : '',
            source: rel + ' ' + head[1],
        });
    }
    return milestones;
}

// ---------------------------------------------------------------------------
//  Event Cards (p. 39-41): cards/dd-events-*.md
//
//  An Event is a card of the Age deck, not a rule: the transcription prints its
//  ID, its sort mark, its A/B options word for word, the Realm it belongs to and
//  the symbols along its bottom edge. Those bottom symbols are what an UNPICKED
//  Event still resolves (§16.4), so they are kept as data, never re-worded.
// ---------------------------------------------------------------------------

/** Sort mark of an Event card: "**Маркер:** X." -> "X" (else ""). */
function parseEventMark(text) {
    const m = /\*\*Маркер:\*\*\s*([0-9X]+)/i.exec(text || '');
    return m ? m[1].toUpperCase() : '';
}

/** Age of an Event from its printed ID: the first digit is the Age (§16.1). */
function ageOfEventId(id) {
    const m = /^(\d)/.exec(id || '');
    return m ? Number(m[1]) : 0;
}

/**
 * The A/B options of one Event, in the order printed. A line that starts with
 * "A)" or "B)" opens an option; the lines under it belong to that option until
 * the next heading. An Event without an option is a plain card: its text is the
 * whole body, and `options` is empty.
 */
function parseEventOptions(body) {
    const options = [];
    const plain = [];
    let current = null;
    for (const raw of body.split('\n')) {
        const line = raw.trim();
        if (!line || line.startsWith('##') || line.startsWith('|')) continue;
        const bare = line.replace(/\*\*/g, '').trim();
        // "A) Follow Alfons' testament: Remove all …" — the option headline and
        // the first sentence of its text sit on the same printed line.
        const opt = /^([AB])\)\s*(.+)$/.exec(bare);
        if (opt) {
            if (current) options.push(current);
            const rest = opt[2];
            const cut = /^(.{2,60}?[:.])\s+(.*)$/.exec(rest);
            current = cut
                ? { choice: opt[1], title: cut[1].replace(/[:.]$/, '').trim(), text: cut[2].trim() }
                : { choice: opt[1], title: rest.replace(/[:.]$/, '').trim(), text: '' };
            continue;
        }
        // The card's own labels (Маркер / Персонаж / Вторичные эффекты / Нижние
        // символы) are read separately; they are not part of the Event's text.
        if (/^(Маркер|Персонаж|Вторичные эффекты|Нижни[ех] символ|Правитель|Принадлежность|Примечание|Источник):/.test(bare)) continue;
        if (line.startsWith('**') && /^\*\*[^*]+:\*\*/.test(line)) continue;
        if (current) current.text = (current.text ? current.text + ' ' : '') + bare;
        else plain.push(bare);
    }
    if (current) options.push(current);
    // A printed card may carry the same letter twice (134-1 says so in a note,
    // 229-2 shows it on the card). Two choices are still two choices: each keeps
    // its printed letter and gets a stable key — "A" and "A2".
    const used = new Map();
    for (const option of options) {
        const seen = (used.get(option.choice) || 0) + 1;
        used.set(option.choice, seen);
        option.key = seen === 1 ? option.choice : option.choice + seen;
    }
    return { options, plain };
}

/** The printed name of a Realm on an Event card -> the id of that Realm. */
function realmIdOfName(name) {
    const slug = slugFold(name);
    const book = JSON.parse(fs.readFileSync(path.join(DATA, 'realms.json'), 'utf8'));
    const realms = book.realms || [];
    const exact = realms.find(r => r.id === slug);
    if (exact) return exact.id;
    const named = REALM_ALIAS[slug];
    if (named && realms.some(r => r.id === named)) return named;
    const byName = realms.find(r => slugFold(String(r.name).replace('*', '')) === slug);
    if (byName) return byName.id;
    // "Teutonic Order" is the card's name; the aid abbreviates it ("Teutonic
    // Ord."), and the file of the aid already carries that translation.
    // "Teutonic Order" the card name -> "Teutonic-Ord" the aid's print.
    const words = name.split(/\s+/);
    const abbreviated = slugFold(words[0]) + '-ord';
    const alias = REALM_ALIAS[abbreviated] || REALM_ALIAS[slugFold(name).split('-').slice(0, 2).join('-')];
    if (alias && realms.some(r => r.id === alias)) return alias;
    // "Savoy/Piedmont" is printed as one card name for the Realm of Savoy.
    for (const part of name.split('/')) {
        const hit = realms.find(r => r.id === slugFold(part) || slugFold(String(r.name).replace('*', '')) === slugFold(part));
        if (hit) return hit.id;
    }
    // A Realm the guide never names (Persia is not in the 1444 table): the card
    // still belongs to it, and the gap is printed by the data check, not hidden.
    return slug;
}

/**
 * §16.5 Secondary Effects: the symbols along the bottom edge of an Event card,
 * left to right, in the order the Active Player resolves them. The transcription
 * prints them as one line, "Unrest/Rebellion; DNPR Expansion — зелёный,
 * фиолетовый; Character Mortality — квадрат", so the line is split on the printed
 * separators and each piece read for its name, its printed colours and the shape
 * of its mortality symbol.
 * @param {string} line the printed "Вторичные эффекты" note
 * @returns {{keys: string[], mortality: string, colours: string[]}}
 */
function parseSecondary(line) {
    const NAMES = {
        'unrest/rebellion': 'unrest', 'native uprising': 'native', 'lost at sea': 'lostAtSea',
        'pirates': 'pirates', 'cardinal dies': 'cardinal', 'attrition': 'attrition',
        'disloyal vassals': 'disloyal', 'dnpr expansion': 'dnpr',
        'spread of religious ideas': 'religious', 'spread of the revolution': 'revolution',
        'activate power struggle': 'powerStruggle',
    };
    const COLOURS = { 'зелёный': 'green', 'синий': 'blue', 'фиолетовый': 'violet',
        'жёлтый': 'yellow', 'оранжевый': 'orange', 'красный': 'red' };
    const keys = [];
    const colours = [];
    let mortality = '';
    for (const raw of String(line || '').split(/[;]/)) {
        const piece = raw.trim();
        if (!piece) continue;
        // "Character Mortality — квадрат" is a die shape, not a colour: it says
        // which characters the Event may sicken, and its shape is kept as printed.
        if (/character mortality/i.test(piece)) {
            mortality = (piece.split(/—|–/)[1] || '').trim().replace(/\.$/, '');
            continue;
        }
        if (/dnpr expansion/i.test(piece)) {
            if (!keys.includes('dnpr')) keys.push('dnpr');
            for (const m of piece.matchAll(/зелёный|синий|фиолетовый|жёлтый|оранжевый|красный/gi)) {
                const id = COLOURS[m[0].toLowerCase()];
                if (id && !colours.includes(id)) colours.push(id);
            }
            continue;
        }
        // The name of a symbol is the printed name, matched without case.
        const name = piece.split(/—|–|\s+значок/i)[0].trim().toLowerCase().replace(/\.$/, '');
        const key = NAMES[name];
        if (key && !keys.includes(key)) keys.push(key);
    }
    return { keys, mortality, colours };
}

/**
 * A Realm name as a Scenario book prints it ("Spain I", "Papal St.", "Prussia")
 * resolved to the id of `realms.json` — one matcher shared by every reader of a
 * printed Realm name (the Papal Curia line, the Player Realms line), so "Papal
 * States" and "Papal St." are never two different answers in two different places.
 * @param {Array<any>} all realms.json's own `realms` array
 * @returns {(raw: string) => string} the id of a name the page prints, or "" —
 *   never a guess by position
 */
function realmNamer(all, scenarioId = '') {
    // The aid abbreviates ("Papal St.", "Spain*"), the Scenario prints the name in
    // full ("Papal States", "Spain I"): both are matched word by word unless that
    // Scenario explicitly names a distinct historical Realm (see the aliases above).
    const known = new Map();
    for (const r of all) {
        const full = String(r.name).replace(/\*/g, '').toUpperCase();
        known.set(full, r.id);
        const head = full.replace(/\.$/, '');
        if (!known.has(head)) known.set(head, r.id);
    }
    return raw => {
        const contextual = SCENARIO_REALM_ALIAS[scenarioId] && SCENARIO_REALM_ALIAS[scenarioId][slug(raw)];
        if (contextual && all.some(r => r.id === contextual)) return contextual;
        // Roman numerals are normally a version label, but never assume that for
        // Spain: in these Scenarios they distinguish Castile from Aragon above.
        const want = String(raw || '').toUpperCase().replace(/\s+[IVX]+$/, '').trim();
        if (known.has(want)) return known.get(want);
        const words = want.replace(/\./g, '').split(/\s+/).filter(Boolean);
        // The Scenario prints the name in full, the aid abbreviates it ("Papal
        // St."): the same number of words, each one a beginning of the other.
        const fits = all.filter(r => {
            const parts = String(r.name).replace(/\*/g, '').toUpperCase().replace(/\./g, '')
                .split(/\s+/).filter(Boolean);
            if (parts.length !== words.length) return false;
            return words.every((w, i) => parts[i].startsWith(w) || w.startsWith(parts[i]));
        });
        if (fits.length === 1) return fits[0].id;
        // A hyphenated Realm name ("Bran.-Prussia") is one token to the word-split
        // above, so a Scenario book that prints only its short half ("Prussia")
        // falls through to here instead of a guess — REALM_ALIAS already carries
        // this fact for every other reader of a printed name.
        const alias = REALM_ALIAS[slug(raw)];
        return alias && all.some(r => r.id === alias) ? alias : '';
    };
}

/**
 * §19.1 with the Scenario books: the Papal Curia's opening position. Every Scenario
 * prints one line, "›Castile controls [Cardinal] #1, ›Austria [Cardinal] #2, …", and
 * the Roma slot is printed separately ("›Papal States controls the Roma [Cardinal]"
 * in S1-02). Those lines are facts of the setup, so they are read, not invented: a
 * Realm the aid names is matched by the Realm names of the realms file.
 *
 * The three Scenario books do not all spell the Token the same way: Scenarios I and
 * III print "[Cardinal] #N" in full, Scenarios II abbreviates it to "C #N" (and once,
 * S2-05, writes "the Rome C." where every other book writes "the Roma [Cardinal]") —
 * both are the same printed Token, read either way. A Realm given two slots without
 * repeating its own name ("›Venice controls C #1 and C #2") is read by splitting the
 * line at each "›Name", not by assuming one slot per mention.
 * @returns {{scenarios: Array<any>}}
 */
function parseCuria() {
    const dir = 'scenarios';
    const out = [];
    const book = JSON.parse(fs.readFileSync(path.join(DATA, 'realms.json'), 'utf8'));
    const all = book.realms || [];
    const glob = /^scenarios-(?:i-s1|ii-s2|iii-s3)-\d+\.md$/;
    for (const name of fs.readdirSync(files(dir)).filter(n => glob.test(n)).sort()) {
        const rel = dir + '/' + name;
        const text = read(rel);
        const head = /^#\s+(S[123]-\d+):\s*(.+)$/m.exec(text);
        if (!head) continue;
        const named = realmNamer(all, head[1]);
        // "### Papal Curia", "### Papal Curia setup", "### Papal Curia (see …)" —
        // one heading per Scenario (a second "Papal Curia" mention in the body, as
        // prose, is not this heading and is never matched by the leading "###").
        const part = /###\s*Papal Curia[^\n]*\n+([^\n]+)/.exec(text);
        if (!part) continue;
        const line = part[1].trim();
        // "the Roma [Cardinal]" (most books) or "the Rome C." (S2-05, as printed):
        // the Realm before it is the Roma Controller, never a numbered slot.
        const roma = /›([^,\n]+?)\s+controls\s+the\s+Rom[ae]\s*(?:\[Cardinal\]|C)\.?/i.exec(line);
        const cards = [];
        // One chunk per "›Name" mention, from it to the next "›" or line's end: every
        // #N inside a chunk is a slot of that one Realm, however many there are.
        const marks = [...line.matchAll(/›/g)].map(m => m.index);
        for (let i = 0; i < marks.length; i++) {
            const chunk = line.slice(marks[i] + 1, i + 1 < marks.length ? marks[i + 1] : line.length);
            const slots = [...chunk.matchAll(/#(\d+)/g)].map(m => Number(m[1]));
            if (!slots.length) continue;
            // The name is everything before the first printed Token in this chunk
            // ("[Cardinal]" or the abbreviation "C"), "controls" included.
            const cut = /\[Cardinal\]|\bC\b/.exec(chunk);
            const printed = (cut ? chunk.slice(0, cut.index) : chunk)
                .replace(/\bcontrols\b/i, '').replace(/[,.]$/, '').trim();
            const id = named(printed);
            for (const slot of slots) cards.push({ realm: id, printed, slot });
        }
        // "This means that the Papal Curia is not in play" (S1-00) is a scenario
        // where §19 is switched off; it has no line of its own and is not listed.
        out.push({
            id: head[1],
            title: head[2].trim(),
            source: rel,
            cards,
            roma: roma ? named(roma[1]) : '',
            romaPrinted: roma ? roma[1].trim() : '',
            // Slots a Scenario leaves empty are blocked off: §19.1 numbers the slots
            // 1-6 and plays only those up to Catholic PRs + 1.
            inPlay: cards.length + (roma ? 1 : 0),
        });
    }
    return { scenarios: out };
}

/**
 * Hand-maintained facts the "Key Information"/"Setup Instructions" prose of a
 * Scenario does not print as a clean table row, so a generic parser would have to
 * guess them (an Area named in the body of a paragraph, a single Mission swapped
 * for another). Keyed by Scenario id; a Scenario not listed here gets `null` for
 * the field, which the engine reads as "no override — play the generic setup".
 *
 * `offLimitsAreas` is sourced from the board's own section headers, not invented:
 * S2-01 excludes "Russia and North Asia" — the Eastern Europe board's own "Россия
 * (E2b)" section (boards/e2-ee-1444.md) names NOVGOROD, MOSCOW & RYAZAN, CENTRAL
 * RUSSIA, VOLOGDA, PERM, KAZAN, SARATOV, ASTRAKHAN, and the Distant Continents'
 * "Northern & Central Asia" inset (boards/e3-distant-continents.md §5) names URAL,
 * WEST SIBERIA, EAST SIBERIA, OKHOTSK, VOLGA, TYUMEN, OIRAT, NOGAI, KAZAKHSTAN,
 * CHAGATAI, MONGOLIA, MANCHU, FURDAN — 21 Areas, matching the scenario's own note
 * that the Astrakhan and Novgorod NPRs stay in play even though their Areas do not.
 */
const SCENARIO_OVERRIDES = {
    'S2-01': {
        offLimitsAreas: [
            'NOVGOROD', 'MOSCOW & RYAZAN', 'CENTRAL RUSSIA', 'VOLOGDA', 'PERM', 'KAZAN', 'SARATOV', 'ASTRAKHAN',
            'URAL', 'WEST SIBERIA', 'EAST SIBERIA', 'OKHOTSK', 'VOLGA', 'TYUMEN', 'OIRAT', 'NOGAI',
            'KAZAKHSTAN', 'CHAGATAI', 'MONGOLIA', 'MANCHU', 'FURDAN',
        ],
        missions: {
            // "›Poland, instead of their native Mission 3A, has the generic Mission
            // 2F" — 3A is POLAND-r01c07 ("Break the Rus", requiring Provinces
            // adjacent to MOSCOW & RYAZAN, off-limits above), 2F is the pooled
            // Secondary-Realms deck's SECONDARY-REALMS-r01c03 ("Baltic Ports").
            substitutions: [
                { realm: 'poland', remove: 'POLAND-r01c07', add: 'SECONDARY-REALMS-r01c03' },
            ],
        },
        // "1st Player Round 1: ›Ottomans" (Key Information) — the first seat of the
        // clockwise order Player Realms are printed in.
        firstPlayer: 'ottomans',
        // The Event decks table ("Event Decks", per Age, 1st and 2nd half). Each
        // half is shuffled on its own and used for two Rounds of its Age. The
        // printed `44-1` of Age IV, 1st half, is the A-Event `44A-1` (every half
        // holds four A-Events, and 44A-1 "Soaring Bread Prices" is the card the
        // event transcription prints under that number).
        eventDecks: [
            { age: 1, first: ['11A-1', '12A-1', '13A-1', '14A-1', '156B', '157B', '158B', '160B', '101-1', '102-1', '103-1', '104-1', '106-1', '107-1'],
              second: ['11A-2', '12A-2', '13A-2', '14A-2', '154B', '155B', '159B', '162B', '101-2', '102-2', '103-2', '104-2', '106-2', '107-2'] },
            { age: 2, first: ['21A-1', '22A-1', '23A-1', '24A-1', '251B', '253B', '260B', '264B', '201-1', '202-1', '203-1', '204-1', '206-1', '207-1'],
              second: ['21A-2', '22A-2', '23A-2', '24A-2', '252B', '254B', '259B', '262B', '201-2', '202-2', '203-2', '204-2', '206-2', '207-2'] },
            { age: 3, first: ['31A-1', '32A-1', '33A-1', '34A-1', '352B', '353B', '358B', '360B', '301-1', '302-1', '303-1', '304-1', '306-1', '307-1'],
              second: ['31A-2', '32A-2', '33A-2', '34A-2', '351B', '354B', '362B', '364B', '301-2', '302-2', '303-2', '304-2', '306-2', '307-2'] },
            { age: 4, first: ['41A-1', '42A-1', '43A-1', '44A-1', '451B', '453B', '454B', '455B', '401-1', '402-1', '403-1', '404-1', '406-1', '407-1'],
              second: ['41A-2', '42A-2', '43A-2', '44A-2', '452B', '456B', '457B', '458B', '401-2', '402-2', '403-2', '404-2', '406-2', '407-2'] },
        ],
    },
};

/**
 * The "Key Information" and a handful of "Setup Instructions" facts of every
 * Scenario book (rules/03-game-setup.md is the generic 1444 setup; a Scenario
 * amends it), read once so the engine can set a table up for the Scenario a host
 * names instead of always dealing the same four Realms.
 *
 * Only the facts a Scenario page prints as a clean, single-line fact are read
 * here (Number of Players, Player Realms, the Area-board edition, which Trade
 * Card marks are set aside): a Realm name this build cannot match to a *playable*
 * setup for the Scenario's board edition (1618 setup cards are not transcribed —
 * DEBT-BOT-4 — and some Scenario books name a merged faction like "Protestant
 * League" that is not a Realm of the 1444 roster at all) leaves `realms` null, so
 * pickRealm keeps today's unrestricted behaviour there instead of enforcing a
 * list this build cannot fill. Everything a page prints in prose instead of a table (an exact
 * Milestone list, an Idea/Action Card removal list, a per-Realm starting Mission
 * table) is deliberately left out: `SCENARIO_OVERRIDES` is where a verified
 * reading of those paragraphs belongs, one Scenario at a time.
 * @param {Array<any>} realms realms.json's own `realms` array (already enriched)
 * @returns {{scenarios: Array<any>}}
 */
function scenarioBoardEdition(text) {
    // Read the primary `### Boards…` setup paragraph only. Later variant prose
    // can name the other side (S2-03 and S3-06), and must not change the base
    // Scenario's edition.
    const start = /^###\s+Boards[^\n]*\n/im.exec(text);
    if (!start) return null;
    const rest = text.slice(start.index + start[0].length);
    const nextHeading = /^#{1,6}\s/m.exec(rest);
    const boardSection = nextHeading ? rest.slice(0, nextHeading.index) : rest;
    const match = /\b(1444|1618)\s+(?:setup\s+)?side\b/i.exec(boardSection);
    return match ? match[1] : null;
}

function parseScenarios(realms) {
    const playableIds = new Set(realms.filter(r => r.setup && r.set !== '1618').map(r => r.id));
    const dir = 'scenarios';
    const glob = /^scenarios-(?:i-s1|ii-s2|iii-s3)-\d+\.md$/;
    const out = [];
    for (const name of fs.readdirSync(files(dir)).filter(n => glob.test(n)).sort()) {
        const rel = dir + '/' + name;
        const text = read(rel);
        const head = /^#\s+(S[123]-\d+):\s*(.+)$/m.exec(text);
        if (!head) continue;
        const named = realmNamer(realms, head[1]);
        const edition = scenarioBoardEdition(text);
        const lines = text.split('\n');

        const playersLine = lines.find(l => /Number of Players/.test(l)) || '';
        const playersMatch = /(\d+)/.exec(playersLine.split(/Number of Players/)[1] || '');
        const players = playersMatch ? Number(playersMatch[1]) : null;

        const realmsLine = lines.find(l => /Player Realms/.test(l)) || '';
        let realmsRaw = [];
        if (realmsLine) {
            let after = realmsLine.slice(realmsLine.indexOf('Player Realms') + 'Player Realms'.length);
            after = after.replace(/\(in clockwise order\)/i, '').replace(/\*\*/g, '');
            const colon = after.indexOf(':');
            const namesPart = colon >= 0 ? after.slice(colon + 1) : after;
            // A comma inside "France (blue, First Player in Round 1)" is not a
            // separator between Realms, so the split only cuts at paren-depth 0.
            const parts = [];
            let depth = 0, cur = '';
            for (const ch of namesPart) {
                if (ch === '(') depth++;
                if (ch === ')') depth = Math.max(0, depth - 1);
                if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; continue; }
                cur += ch;
            }
            if (cur.trim()) parts.push(cur);
            realmsRaw = parts.map(t => t
                // Boilerplate connectors a list prints before a name ("and
                // ›Austria", "and two Bots: ›Denmark", "and either ›France").
                .replace(/^\s*(?:and|or|either)\b\s*/i, '')
                .replace(/^\s*(?:\d+|one|two|three|four)\s+Bots?:\s*/i, '')
                .replace(/^-+\s*/, '')
                .replace(/›/g, '')
                .replace(/\s*\([^)]*\)\s*/g, ' ')
                .replace(/Bot$/, '')
                .trim())
                .filter(Boolean);
        }
        const resolved = realmsRaw.map(printed => ({ printed, id: named(printed) }));
        // This build has only 1444 Realm starts. Even a name that maps to a
        // 1444 Realm must not make a 1618 Scenario look playable with the wrong
        // setup; keep that Scenario's roster unenforced until 1618 setups exist.
        const unresolved = resolved.filter(r => edition === '1618' || !r.id || !playableIds.has(r.id))
            .map(r => r.printed);
        const realmIds = unresolved.length ? null : resolved.map(r => r.id);

        // "### Trade Deck" + "Take out all cards that are marked with a †[...]"
        const tradeSection = /###\s*Trade Deck\s*\n+([^\n]+(?:\n[^\n#][^\n]*)*)/.exec(text);
        const tradeText = tradeSection ? tradeSection[1] : '';
        const tradeDeck = /marked with a/i.test(tradeText)
            ? { dagger: /†/.test(tradeText), star: /\*/.test(tradeText) }
            : null;

        // "All players may pick two Missions from their green starting Missions."
        const missionSection = /###\s*Missions\s*\n+([^\n]+(?:\n[^\n#][^\n]*)*)/.exec(text);
        const missionText = missionSection ? missionSection[1] : '';
        const picksMatch = /pick (\w+) Missions/i.exec(missionText);
        const WORD_NUM = { one: 1, two: 2, three: 3, four: 4 };
        const picks = picksMatch ? (WORD_NUM[picksMatch[1].toLowerCase()] || Number(picksMatch[1]) || null) : null;

        const overrides = SCENARIO_OVERRIDES[head[1]] || {};
        out.push({
            id: head[1],
            title: head[2].trim(),
            source: rel,
            players,
            realms: realmIds,
            realmsRaw,
            unresolved,
            edition,
            tradeDeck,
            offLimitsAreas: overrides.offLimitsAreas || [],
            missions: { picks, substitutions: (overrides.missions && overrides.missions.substitutions) || [] },
            firstPlayer: overrides.firstPlayer || null,
            eventDecks: overrides.eventDecks || null,
        });
    }
    return { scenarios: out };
}

/**
 * Bot data of the Solo & Bot booklet: the 24-card deck, the four difficulty levels,
 * and the numbers of the printed flowcharts. All of it is tables in prose —
 * `cards/bot-deck.md` and `rules/solo-bot-01-03-*.md` — so none of it is guessed:
 * a missing row is a missing row, and the reader says so by leaving it out.
 */
function parseBots() {
    const deck = [];
    const deckRel = 'cards/bot-deck.md';
    for (const { cells, line } of tableRows(read(deckRel))) {
        if (cells.length < 7 || !/^\d+$/.test(cells[0])) continue;
        const [id, position, first, second, war, power, discard] = cells;
        // "—" is what the card does not print, and it is kept as null, not as a
        // word: a card without a War Action is a different card from one with it.
        const action = cell => (/^—$|^$/.test(cell) ? null : cell.trim());
        deck.push({
            id: id.padStart(2, '0'),
            position,
            first: action(first),
            second: action(second),
            war: action(war),
            power: Number(power),
            discard: action(discard),
            source: deckRel,
            line,
        });
    }
    // The difficulty table: one row per level, five printed numbers. The levels are
    // a list, not a ladder — "Very Hard" is a name, not "Hard + 1".
    const levels = [];
    const rulesRel = 'rules/solo-bot-01-03-setup-sequence-choices.md';
    for (const { cells, line } of tableRows(read(rulesRel))) {
        if (cells.length < 5 || !/^(Easy|Normal|Hard|Very Hard)$/.test(cells[0])) continue;
        levels.push({
            level: cells[0],
            power: Number(cells[1]),
            focus: Number(cells[2]),
            minPower: Number(cells[3]),
            units: Number(cells[4]),
            source: rulesRel,
            line,
        });
    }
    // The bot's own printed numbers, quoted with the line they were read from so a
    // reader can find the sentence: the deck size, the Power a Pass pays, the
    // minimum Manpower, and the two Towns that add Power in Phase 4.
    const text = read(rulesRel);
    const at = sentence => {
        const m = new RegExp(sentence, 'i').exec(text);
        return m ? m[0].replace(/\s+/g, ' ').trim() : '';
    };
    const facts = {
        deckSize: deck.length,
        passFirst: Number((/Passes first, it gains (\d+)/i.exec(text) || [])[1]) || null,
        passSecond: Number((/Passes second it gains (\d+)/i.exec(text) || [])[1]) || null,
        minManpower: Number((/minimum of (\d+) \[Manpower\]/i.exec(text) || [])[1]) || null,
        smallTownsForPower: Number((/(\d+)\+ Small \[Towns\]/i.exec(text) || [])[1]) || null,
        largeTownsForPower: Number((/(\d+) Large \[Towns\]/i.exec(text) || [])[1]) || null,
        maxNprInvasions: Number((/maximum of (\d+) NPR Invasion/i.exec(text) || [])[1]) || null,
        maxReligiousUnrest: Number((/maximum of (\d+) \[Unrest\] in this step/i.exec(text) || [])[1]) || null,
        warUnrest: Number((/gain (\d+) \[Unrest\] for being at War/i.exec(text) || [])[1]) || null,
        sources: {
            deck: at('Each Bot Deck initially has the same \\d+ cards'),
            difficulty: at('Bots gain \\[Bot Power\\] according to the chosen difficulty level'),
        },
    };
    return { deck, levels, facts };
}

/**
 * The 42 Targeting Charts of the Bot Realms (`boards/bot-targeting-*.md`).
 *
 * Each chart is printed as a graph: `START` is the opening die roll, every other
 * line is a node whose outgoing arrows carry die numbers (`1–2 → Owner of Navarra`)
 * or none at all (a single unlabelled arrow). Three printed shapes are handled:
 *
 *   START: 1–2 → Owner of Navarra; 3–5 → Realm in Andalucia; 6 → Realm in Portugal
 *   Owner of Brugge → Realm in Netherlands            (one unlabelled arrow)
 *   Owner of Great Lakes → Owner of Mississippi → Owner of Deccan   (a chain)
 *
 * A chain is not one arrow: it is an arrow out of each link, so the middle link
 * becomes a node with its own arrow (`Owner of Mississippi` is reachable and has
 * a target). Nothing is interpreted here: a range is a list of die faces, a name
 * is the printed name, and a node the page does not list has no arrows. The rules
 * that read a chart (invalid target, substitute, backtrack) live in EURules.
 */
function parseTargeting() {
    const dir = 'boards';
    const names = fs.readdirSync(files(dir)).filter(n => /^bot-targeting-.*\.md$/.test(n)).sort();

    /** "1–2–3", "4-5", "6" -> [1,2,3], [4,5], [6]; anything else -> null. */
    const rollsOf = label => {
        const t = label.trim().replace(/\s+/g, '');
        if (!/^\d(?:[–-]\d)*$/.test(t)) return null;
        const nums = t.split(/[–-]/).map(Number);
        if (nums.some(n => !(n >= 1 && n <= 6))) return null;
        // "1–3" is a range (three faces); "1–2–3" is the same range, printed out.
        if (nums.length === 2) {
            const out = [];
            for (let n = nums[0]; n <= nums[1]; n++) out.push(n);
            return out.length ? out : null;
        }
        if (nums.length > 2) {
            let ok = true;
            for (let i = 1; i < nums.length; i++) if (nums[i] !== nums[i - 1] + 1) ok = false;
            return ok ? nums : null;
        }
        return nums;
    };

    /** Cards printed as "Remove the following cards …: Age I: 8/11/12/18; …" */
    const removed = text => {
        const out = {};
        const m = /\*\*Remove the following cards from (?:their|[\w/]+)'?s? Bot [Dd]eck:\*\*([^\n]*)/.exec(text);
        if (!m) return out;
        for (const part of m[1].split(';')) {
            const age = /Age (IV\*?|III|II|I):\s*(.*)/.exec(part.trim());
            if (!age) continue;
            // The printed line ends with a full stop ("… Age IV*: 2/8/12/23."), and
            // the last card number of the last Age carries it. Left in, the number
            // failed the digit test and was dropped: every Realm lost the fourth
            // card of Age IV, and the deck looked 3 cards smaller than it prints.
            out[age[1].replace('*', '')] = age[2].split('/')
                .map(x => x.trim().replace(/[.;,]+$/, '')).filter(x => /^\d+$/.test(x))
                .map(x => x.padStart(2, '0'));
        }
        return out;
    };

    /** One printed chart block -> { start, nodes: { name: [{rolls, to}] } }. */
    const parseChart = block => {
        const nodes = {};
        // A node exists as soon as it is named — as the head of a line or as the
        // target of an arrow — so a node without outgoing arrows is `[]`, not
        // `undefined`: the reader of the chart sees "no arrows", not "no page".
        const touch = name => {
            if (!name) return;
            if (!nodes[name]) nodes[name] = [];
            return name;
        };
        const add = (from, arrow) => {
            if (!from) return;
            touch(from);
            nodes[from].push(arrow);
            touch(arrow.to);
        };
        for (const line of block.split('\n')) {
            const t = line.trim();
            if (!t.startsWith('- ')) continue;
            // A correction note in italic carries arrows of its own ("Curved-рёбра
            // Aquitaine→Brittany…"): it is prose about the page, not the page.
            let body = t.slice(2).replace(/\*\([\s\S]*?\)\*/g, '').trim();
            body = body.replace(/\.$/, '').trim();
            if (!body) continue;
            // The node this line is about: before the first ':' if a ':' comes
            // before any arrow, else the head of the first arrow.
            const colon = body.indexOf(':');
            const arrowAt = body.indexOf('→');
            const head = colon >= 0 && (arrowAt < 0 || colon < arrowAt)
                ? body.slice(0, colon).trim() : null;
            const rest = head ? body.slice(colon + 1) : body;
            // Clauses by ';', arrows inside a clause by '→'.
            for (const clause of rest.split(';')) {
                const parts = clause.split('→').map(x => x.trim()).filter(x => x !== '');
                if (!parts.length) continue;
                const rolls = rollsOf(parts[0]);
                if (rolls) {
                    // "1–2 → Target" (and a second target after the roll is a
                    // printing slip no chart has: the page gives one target a roll)
                    for (let i = 1; i < parts.length; i++) add(head, { rolls, to: parts[i] });
                    continue;
                }
                // A chain of node names: each link is its own node.
                for (let i = 0; i < parts.length - 1; i++) {
                    const from = i === 0 && head ? head : parts[i];
                    add(from, { rolls: null, to: parts[i + 1] });
                }
                // A lone name with no arrow is a node with no outgoing arrows.
                if (parts.length === 1) touch(head || parts[0]);
            }
        }
        return { start: nodes.START ? 'START' : null, nodes };
    };

    const bots = [];
    for (const name of names) {
        const rel = dir + '/' + name;
        const text = read(rel);
        const heads = [...text.matchAll(/^## (.+)$/gm)];
        heads.forEach((head, i) => {
            const title = head[1].trim();
            if (/Targeting/i.test(title)) return;
            const body = text.slice(head.index, i + 1 < heads.length ? heads[i + 1].index : text.length);
            // "AragonBot" -> aragon; "CastileBot/SpainBot" -> castile (the Realm the
            // chart is printed for); "Brandenburg/PrussiaBot" -> brandenburg.
            const first = title.split('/')[0].trim().replace(/Bot$/, '').trim();
            const id = first.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
            const setup = (/Setup Cards:\*\*\s*([^\n]*)/.exec(body) || [])[1] || '';
            const chart = kind => {
                const at = body.indexOf('### ' + kind + ' Targeting Chart');
                if (at < 0) return null;
                const rest = body.slice(at + 1);
                const next = rest.indexOf('\n### ');
                return parseChart(next < 0 ? rest : rest.slice(0, next));
            };
            const military = chart('Military');
            const diplomatic = chart('Diplomatic');
            if (!military && !diplomatic) return;
            bots.push({
                id,
                name: title,
                setupCards: setup.split(',').map(x => x.trim()).filter(Boolean),
                military,
                diplomatic,
                removed: removed(body),
                source: rel,
            });
        });
    }
    return { bots };
}

function parseEvents() {
    const dir = 'cards';
    // Two sources print the same kind of card:
    //  - `dd-events-*.md` (Defying Destiny / Fate of Empires): the 24 secondary
    //    and Deluxe-only Realms, read from the DD PDF.
    //  - `events-age-N-rowNN.md`: the physical printed sheet of the base game,
    //    read cell by cell (10 per row) — the 17 base/featured Realms (Austria,
    //    Brandenburg(-Prussia), Byzantium, Castile(/Spain), Denmark, England,
    //    France, Mamluks, Muscovy(/Russia), Netherlands, Ottomans, Papal States,
    //    Poland, Portugal, Sweden, Ulm, Venice) plus every A- and B-Event of the
    //    base game. Disjoint ID ranges from `dd-`, confirmed by `seen`.
    const names = fs.readdirSync(files(dir))
        .filter(n => /^dd-events-.*\.md$/.test(n) || /^events-age-\d-row\d+\.md$/.test(n))
        .sort();
    const cards = [];
    const seen = new Map();
    for (const name of names) {
        const rel = dir + '/' + name;
        const text = read(rel);
        // Each "## …" is one card: "## 11A-4 Growth of Cities", "## Aragon —
        // 118-1 The Aragonese Succession" (a dd- Realm-specific card), or
        // "## r03c03 — 101-1 The Hungarian Throne" (a row-sheet cell: the grid
        // position is not a Realm name and is discarded below).
        const parts = text.split(/^## /m).slice(1);
        for (const part of parts) {
            const lines = part.split('\n');
            const head = lines[0].trim();
            const m = /^(?:([^—]+?)\s+—\s+)?(\d+A?-?\d*[AB]?)\s+(.*)$/.exec(head);
            if (!m) continue;
            const id = m[2].trim();
            if (seen.has(id)) continue;
            // A Realm-specific card prints its Realm in up to three ways: in
            // front of the ID ("## Aragon — 118-1 …"), after the title
            // ("## 102-3 The Impotent King — Castile"), or on the row sheet's
            // own "**Принадлежность:**" line next to the sort mark (read below,
            // once the body is known) — the grid cell "rNNcNN" before the ID is
            // never a Realm name.
            let realmName = m[1] && !/^r\d+c\d+$/i.test(m[1].trim()) ? m[1].trim() : '';
            let title = m[3].trim();
            if (!realmName) {
                const tail = /\s+—\s+([A-Z][A-Za-z ./]+)$/.exec(title);
                if (tail) { realmName = tail[1].trim(); title = title.slice(0, tail.index).trim(); }
            }
            const body = lines.slice(1).join('\n');
            // The row sheet prints the Realm on the same line as the sort mark:
            // "**Маркер:** 1. **Принадлежность:** Austria." — read it before the
            // line is stripped below. A-/B-Events carry no such field.
            if (!realmName) {
                const owner = /\*\*Принадлежность:\*\*\s*([^\n.]+)/.exec(body);
                if (owner) realmName = owner[1].trim();
            }
            const { options, plain } = parseEventOptions(body.replace(/\*\*Маркер:[\s\S]*?\n/, '\n'));
            let secondary = /\*\*Вторичные эффекты:\*\*\s*([^\n]+)/.exec(body);
            // The row sheet spells out "не изображены" (none printed) instead of
            // omitting the line the way dd- cards do when a card has no bottom
            // symbols at all; a trailing transcription note ("Подчёркивание …
            // сохранено") is not a fourth effect either. Both read as "no
            // secondary effects", same as the dd- cards' missing line.
            if (secondary && /^не изображен/i.test(secondary[1].trim())) secondary = null;
            const bottoms = /\*\*Нижни[ех] символ[ыа]:?\*\*\s*([^\n]+)/.exec(body);
            // The row sheet names its character line "Правитель" (Ruler) where
            // the dd- cards say "Персонаж" (Character) — same fact either way.
            const character = /\*\*(?:Персонаж|Правитель):\*\*\s*([^\n]+)/.exec(body);
            const record = {
                id,
                age: ageOfEventId(id),
                // §16.1: A-Events "make the engine tick", B-Events may be swapped,
                // a card without a letter is a Realm-specific Event.
                kind: /A/i.test(id) ? 'A' : (/B/i.test(id) ? 'B' : 'realm'),
                // The printed Realm name of the card -> the Realm's own id, by the
                // names the realms file carries. "Savoy/Piedmont" is one card name
                // for two ids, and the data says which of them exists.
                realm: realmName ? realmIdOfName(realmName) : '',
                realmName,
                title,
                mark: parseEventMark(body),
                options,
                // Same letter on two options: the card prints it that way.
                misprint: options.length > new Set(options.map(o => o.choice)).size,
                // An Event with no A/B choice: the printed text acts as it says.
                text: plain.join(' ').replace(/\s+/g, ' ').trim(),
                secondary: secondary ? secondary[1].trim() : '',
                // §16.5: the same line, read as symbols: what resolves, in which
                // order, and the shape of the mortality symbol of the card.
                effects: secondary ? parseSecondary(secondary[1])
                    : { keys: [], mortality: '', colours: [] },
                bottom: bottoms ? bottoms[1].trim() : (secondary ? '' : ''),
                character: character ? character[1].trim() : '',
                source: rel,
            };
            seen.set(id, record);
            cards.push(record);
        }
    }
    return cards;
}

function parseIdeasAndMissions() {
    const dir = 'cards';
    const names = fs.readdirSync(files(dir));
    const ideas = [];
    for (const name of names.filter(n => /^ideas-.*\.md$/.test(n)).sort()) ideas.push(...parseIdeaSheet(name));
    const missions = [];
    for (const name of names.filter(n => /^missions-.*\.md$/.test(n)).sort()) missions.push(...parseMissionSheet(name));
    // Milestones are faces of a sheet per Age, one sheet each.
    const milestones = [];
    for (const name of names.filter(n => /^milestones-age-\d\.md$/.test(n)).sort()) milestones.push(...parseMilestoneSheet(name));
    return { ideas, missions, milestones };
}

// ---------------------------------------------------------------------------
//  Assembly
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
//  Action cards: cards/actions-*.md
//  A file is a list of card groups: "## Title — DECK-NN-1–4", a cost line, the
//  action text (a list or paragraphs), and a table of copies with the character
//  printed on the bottom half of each card.
// ---------------------------------------------------------------------------
const POWER_WORD = { Administrative: 'adm', Diplomatic: 'dip', Military: 'mil' };

/** "2 Administrative Power и 2 Ducats" -> { adm:2, cost:2, repeat:false }. */
function parseCardCost(line) {
    const out = { adm: 0, dip: 0, mil: 0, cost: 0 };
    // A star after a power cost is the printed "may be paid in any combination".
    const power = /(\d+)(\*?)\s+(Administrative|Diplomatic|Military)\s+Power/.exec(line);
    if (power) out[POWER_WORD[power[3]]] = Number(power[1]);
    const ducats = /(\d+)\s+Ducats?/.exec(line);
    if (ducats) out.cost = Number(ducats[1]);
    return out;
}

/** The character line of one card: "Leader; ... навыки 3/1/2; 2 Cavalry Dice". */
function parseCharacter(cell) {
    const out = { kind: '', advisor: '', mortality: '', skills: null, dice: '', appoint: 0, name: '' };
    if (/^Leader/i.test(cell)) out.kind = 'leader';
    else if (/Advisor/i.test(cell)) out.kind = 'advisor';
    const advisor = /(Administrative|Diplomatic|Military) Advisor \+(\d)/.exec(cell);
    if (advisor) out.advisor = POWER_WORD[advisor[1]] + advisor[2];
    const mortality = /смертность:\s*([^;|]+)/.exec(cell);
    if (mortality) out.mortality = mortality[1].trim();
    const skills = /навыки\s+(\d)\/(\d)\/(\d)/.exec(cell);
    if (skills) out.skills = { adm: Number(skills[1]), dip: Number(skills[2]), mil: Number(skills[3]) };
    const dice = /(\d+)\s+(Infantry|Cavalry|Artillery)\s+Di(?:e|ce)/i.exec(cell);
    if (dice) out.dice = dice[1] + ' ' + dice[2].toLowerCase();
    // The cost in Military Power to employ the Leader as a General. A printed
    // dash is not zero: a Leader that can only rule or advise has no price.
    if (/(?:General|стоимость назначения):\s*прочерк/.test(cell)) out.appoint = null;
    else {
        const appoint = /(?:General|стоимость назначения):\s*(\d+)\s+Military Power/.exec(cell);
        if (appoint) out.appoint = Number(appoint[1]);
    }
    // The Ducats to Appoint and to keep an Advisor, printed in its lower-right
    // corner. It is a cost of the character, not of the card's Action.
    const upkeep = /(?:стоимость и содержание|Upkeep):\s*(\d+)\s+Ducat/i.exec(cell);
    if (upkeep) out.upkeep = Number(upkeep[1]);
    // §7.2: an Advisor adds its skill to the Realm's Total Skill Level, and
    // 'adm2' says which type it is. The panel and the budget read these two.
    if (out.kind === 'advisor') {
        const skills = /^(adm|dip|mil)(\d)$/.exec(out.advisor || '');
        if (skills) { out.type = skills[1]; out.skill = Number(skills[2]); }
    }
    return out;
}

// ---------------------------------------------------------------------------
//  Areas and their Provinces: boards/e1*-we-1444-*.md
//
//  Every board of Western Europe prints a table "| AREA | Provinces | Ports |",
//  so the Area of a Province is IN THE TEXT — no image is needed for it. Rows of
//  other tables (sea labels, an index of markers) are filtered out by requiring
//  a province-looking cell; the same Area may appear on two boards, and its two
//  lists are merged, because a border runs through both.
// ---------------------------------------------------------------------------

/**
 * One cell of a printed province list -> the provinces it names, in the order
 * the board prints them, and whether the board prints the name clearly.
 *
 * Two kinds of doubt are marked IN THE TRANSCRIPTION and must stay marked here:
 *  - a "?" after the name ("Rzhhev?", "Polockas?") — the reader was unsure of
 *    the spelling, so the name may not match the card's own wording;
 *  - a name in brackets ("(Kijev?)") — the reader was unsure it belongs to that
 *    Area at all.
 * Dropping the mark would turn a doubt into a fact. So a suspected name still
 * gives its Province an Area (it is the best reading the text offers), and the
 * list of suspects is handed to the game as `uncertain`, where the screen can say
 * so. A name whose spelling is in doubt is also looked up among the alternatives
 * the cell prints in quotes.
 */
/** Split a cell on ";" and "," that stand outside (…). */
function splitOutsideBrackets(cell) {
    const out = [];
    let depth = 0;
    let cur = '';
    for (const ch of String(cell)) {
        if (ch === '(') depth += 1;
        if (ch === ')') depth = Math.max(0, depth - 1);
        if ((ch === ';' || ch === ',') && depth === 0) { out.push(cur); cur = ''; continue; }
        cur += ch;
    }
    out.push(cur);
    return out;
}

function parseProvinceCell(cell) {
    const sure = [];
    const uncertain = [];
    // Provinces are separated by ";" on the Western boards and by "," on the
    // Eastern ones; no printed Province name contains either mark.
    // Provinces are separated by ";" and by "," — but a "," inside a bracket is
    // the reader's note on the Province ("**Kastamonu ✓** (красный щит, белая
    // звезда+полумесяц?; [gold]?)”), not a separator. Splitting on every comma cut
    // such a Province in two and threw both halves away.
    for (const raw of splitOutsideBrackets(String(cell))) {
        // "**Edirne ✓ [gold-картуш]**" — the bracket is the reader's note on the
        // frame of the shield, not part of the printed name. Left in, "Edirne" and
        // "Edirne  [gold-картуш]" became two Provinces of one Area.
        let text = raw.replace(/\*\*/g, '').replace(/\s*\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!text || text.startsWith('—') || /^(тёмн|серебр|золот)/i.test(text)) continue;
        // In brackets: "the reader is not sure this Province is here".
        const bracketed = /^\(/.test(text);
        // "Kastamonu ✓ (красный щит, …)" — the tick sits against the name and the
        // name is followed by a SPACE before the bracket. Cut the badge of an
        // underline first, or `^\s*\(` misses and the Province is read as a
        // sentence of five words and thrown away.
        text = text.replace(/[✓★]\s*/g, '').replace(/\s*\?\s*(?=\()/g, ' ').trim();
        text = text.replace(/\s*\(.*$/, '').trim();           // the note in brackets
        text = text.replace(/\s+—.*$/, '').trim();             // a dash note
        // "Ottoman crescent)" — a bracket the reader could not close is a note of
        // the board (the Muslim crescent), not a Province. No printed name ends in
        // a bracket.
        if (/[()]/.test(text) || text.split(/\s+/).length > 3) continue;
        // A cell that names something other than a Province ("Trade Node-круг
        // «Saxony»") is a note of the board: a Province name never says so.
        if (/Trade Node|Sea Zone|икон|маркер|щит|watermark/i.test(text)) continue;
        // "**RUM** label" is a note that the Area label is printed there, not a
        // Province named "RUM label": the words after a name that say what kind of
        // print it is belong to the reader.
        text = text.replace(/\s+label$/i, '').trim();
        if (/^(label|ярлык)$/i.test(text)) continue;
        // A "?" in the NAME is a doubt about the name ("Rzhhev?", "Olonets?"). A
        // "?" inside a note ("Venezia (**?подчёркнута** — флаг)") is a doubt about
        // an underline, not about the Province, and the note is already gone above.
        const unsure = /\?/.test(text);
        text = text.replace(/[?✓★]/g, '').trim();
        if (!text || !/^[A-ZÀ-Þ]/.test(text)) continue;
        if (text.split(/\s+/).length > 3) continue;            // a sentence, not a name
        // One Province is printed once: a cell that names it again (the gold frame
        // repeats it) is the same Town, not a second one.
        const list = bracketed || unsure ? uncertain : sure;
        if (!list.includes(text) && !sure.includes(text)) list.push(text);
    }
    return { sure, uncertain };
}

/**
 * Is this Area a sea zone rather than a land Area? "AEGEAN ARCHIPELAGO" is the
 * one printed name that is BOTH — the board prints the label inside the island
 * group as a Sea Zone AND draws a grey-dashed Area border around the same
 * islands (Naxos, Rhodes, Creta), exactly like CORSICA & SARDINIA or
 * MACARONESIA elsewhere on the map (boards/e1f-we-1444-italy-africa-edge.md
 * §1, §2). So it is excluded from the sea-only keyword match here — the
 * table row that names it is read as a land Area like any other.
 */
function isSeaArea(name) {
    return /SEA\b|OCEAN|ATLANTIC|CHANNEL|BANK|MEDITERRANEAN|GULF|BAY|STRAIT|SOUND/.test(name)
        && name !== 'AEGEAN ARCHIPELAGO';
}

/**
 * Capital markers of the boards: "London — столица", "Dresden (подчёркнута =
 * столица ›Saxony)", "Salamanca — картуш столицы". The marker sits on ONE
 * Province and names the Realm whose capital it is — the only printed fact that
 * ties a Realm to a single Province (a setup card lists them alphabetically).
 * A marker the reader flagged ("флаг", "?", "★") is NOT read: a doubt is not
 * a fact, and the row it sits in already says so.
 * @param {Array<{file:string, line:string}>} rows
 * @returns {Array<{realm:string, province:string, source:string}>}
 */
function parseCapitals(rows, provinceOf) {
    const out = new Map();              // Province (lower case) -> the marker
    const NAMES = /[A-ZÀ-Þ][A-Za-zÀ-ÿØøÆæ.'’\-]{2,24}/g;
    const known = name => Object.keys(provinceOf).some(p => p.toLowerCase() === String(name).toLowerCase());
    // A name the boards print for a Realm must be a Realm: "Papal States" is one,
    // a run of prose is not, and a marker with no Realm is read from its Province.
    const book = JSON.parse(fs.readFileSync(path.join(DATA, 'realms.json'), 'utf8')).realms || [];
    /**
     * The Realm id a printed name stands for, or null. `realmIdOfName` folds a name
     * to a slug without joining its words ("Papal States" -> "papal states"), so
     * the boards' own spellings are matched on the slug the realm ids use.
     * @returns {string|null}
     */
    const resolveRealm = name => {
        const key = slug(name);
        const alias = REALM_ALIAS[key] || (book.some(r => r.id === key) ? key : null);
        if (alias && book.some(r => r.id === alias)) return alias;
        const byName = book.find(r => slug(String(r.name).replace('*', '')) === key);
        return byName ? byName.id : null;
    };
    for (const { file, line } of rows) {
        // The boards print a marker in the Area tables and in their prose
        // ("- **Milano ✓** = столица ›Milan (подчёркнута, кроп U)"): both are
        // the transcription's word on the same thing, so both are read.
        if (!line.startsWith('|') && !line.startsWith('- ')) continue;
        for (const mark of line.matchAll(/столиц[а-яё]*/g)) {
            // One note of the board, not the whole row: ";" and "|" separate them,
            // so a doubt printed about another Province cannot silence this one.
            const from = Math.max(-1, line.lastIndexOf(';', mark.index),
                line.lastIndexOf('|', mark.index), line.lastIndexOf('; ', mark.index));
            const stop = [line.indexOf(';', mark.index), line.indexOf('|', mark.index)]
                .filter(i => i > 0).sort((a, b) => a - b)[0];
            const note = line.slice(from >= 0 ? from : 0, stop > 0 ? stop : line.length);
            // A flagged reading is not a fact ("Sevilla — картуш (флаг: столица
            // ›Castile — Madrid или Sevilla?)"), and a word that denies the marker
            // says the opposite ("Lyon без подчёркивания (не столица)").
            if (/флаг|\?|★/.test(note)) continue;
            const start = from >= 0 ? from + 1 : 0;
            const before = line.slice(start, mark.index).replace(/\*+/g, '');
            if (/(^|[\s(])не\s*$/.test(before)) continue;
            // "по Player Aid столица-Holstein = Area Jutland" reads "the capital of
            // Holstein is the Area Jutland": a hyphen after the word names the
            // owner of the capital, not the Province that carries it.
            if (/^\s*столиц[а-яё]*\s*[-–—]/.test(note.slice(mark.index - start))) continue;
            const names = [...before.matchAll(NAMES)].map(m => ({ name: m[0], at: m.index }))
                .filter(n => !/^(player|aid|area|кроп|см|это|не|без|и)$/i.test(n.name));
            const last = names.length ? names[names.length - 1] : null;
            const province = last ? last.name : null;
            // The marker follows the Province it marks ("Milano ✓ = столица"); a
            // keyword far down a paragraph of prose marks nothing there.
            if (last && before.length - (last.at + province.length) > 40) continue;
            // A capital is a Province of the map: anything else before the word
            // ("Austria-style", "Major", "сундук") is a note of the board.
            if (!province || !known(province)) continue;
            const after = line.slice(mark.index, stop > 0 ? stop : line.length);
            const named = /столиц[а-яё]*[^›]{0,20}›\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ.'’\- ]{1,28})/.exec(after);
            let realm = named ? named[1].replace(/\s+(per|player|aid|кроп|см)\b.*$/i, '')
                .replace(/\s*[,(;].*$/, '').replace(/[*_]+/g, '').trim() : '';
            // A name the boards print for a Realm is resolved to its id here
            // ("Papal States" -> "papal-states"); a run of prose is no Realm, and
            // the marker is then read from its Province instead.
            if (realm) realm = resolveRealm(realm) || '';
            const key = province.toLowerCase();
            // Two rows may mark one Province; the row that also names its Realm
            // says more, so it wins over a bare marker of the same Province.
            if (out.has(key) && (out.get(key).realm || !realm)) continue;
            // The board names the Realm only sometimes ("London — столица" names
            // none); the Province is the fact, the Realm is read from it later.
            out.set(key, { province, realm: realm || null, source: file });
        }
    }
    return [...out.values()].sort((a, b) => a.province.localeCompare(b.province));
}

/**
 * The faith of each Area, from the boards' printed watermarks (§15.3: "Religions
 * apply to Areas, rather than Provinces"). The boards say it in their notes, once
 * per group of Areas: "«Catholic» (Leon, Castile, Portugal, …)" and "Orthodox
 * (доминирует: Karelia/Pomorye/Novgorod/…)". The names are the abbreviations of
 * the map, so each one is resolved against the Areas the same tables gave; a name
 * that resolves to nothing is dropped, not guessed into the nearest Area. The
 * token a board prints on a row ("watermark «Diverse Faiths»") is read too.
 * @param {Array<{file:string, line:string}>} rows
 * @param {Array<{name:string}>} areas the Areas the boards printed
 * @returns {Record<string,string>} Area (as the map prints it) -> faith id
 */
function parseFaiths(rows, areas) {
    const FAITH = { catholic: 'catholic', orthodox: 'orthodox', muslim: 'muslim',
        'diverse faiths': 'diverse' };
    const known = new Map(areas.map(a => [a.name.toUpperCase(), a.name]));
    /** Areas a board names beside a stamp but flags as a doubt: not a faith yet. */
    const uncertainFaiths = [];
    const out = new Map();
    const resolve = name => {
        const key = String(name).toUpperCase().replace(/[.’']/g, '').replace(/\s+/g, ' ').trim();
        if (known.has(key)) return known.get(key);
        // The board abbreviates ("Flan. & Wall."); the same word-by-word reading as
        // EUNpr.resolveArea, kept here because the extractor runs before the game.
        const words = key.replace(/\./g, '').split(' ').filter(w => w && w !== '&' && w !== 'AND');
        const fits = [...known.values()].filter(full => {
            const parts = full.toUpperCase().replace(/&/g, ' ').replace(/\./g, '')
                .split(/\s+/).filter(w => w && w !== 'AND');
            const used = parts.map(() => false);
            for (const word of words) {
                const at = parts.findIndex((p, i) => !used[i] && p.startsWith(word));
                if (at < 0) return false;
                used[at] = true;
            }
            return used.every(Boolean);
        });
        return fits.length === 1 ? fits[0] : null;
    };
    /** A name list of a board: "A; B; C", "A/B/C", "A, B" — never a sentence. */
    const names = text => String(text).split(/[;,/]/).map(x => x.replace(/^\(+|\)+$/g, '').trim())
        .filter(x => x && /^[A-ZÀ-Þ][A-Za-zÀ-ÿØøÆæ.'’\- &]{1,28}$/.test(x)
            && !/^(доминирует|the|and|или|см)$/i.test(x));
    for (const { line } of rows) {
        // The stamp and the Area it belongs to. Three shapes are printed:
        //  - "| ANDALUCIA | Cordoba; … | Gibraltar | **watermark «Diverse Faiths»**":
        //    the stamp stands in the note cell and the row's first cell is the Area;
        //  - "| TRANSYLVANIA | Torda, Hunyad | **watermark «Diverse Faiths»**": the
        //    Area is again the first cell, the stamp just sits in the second cell;
        //  - "**watermark «Diverse Faiths»** у восточной кромки Bohemia": the Area
        //    is named after the stamp, in words, and is read from there.
        // A stamp the reader flagged ("флаг", "vs", "?") marks a doubt, and a doubt
        // is not a faith.
        // The stamp is printed both ways: «Catholic watermark» in quotes on E1a and
        // bare on E4 ("Muslim watermark; gold-рамки = …"). Both are the same stamp;
        // reading only the quoted form left the Ottoman core and the beyliks with
        // no faith at all, which is what a Crusade reads.
        for (const mark of line.matchAll(/(?:watermark\s*«([^»]+)»)|(?:(Catholic|Orthodox|Muslim|Diverse Faiths)\s+watermarks?)/gi)) {
            const faith = FAITH[String(mark[1] || mark[2]).trim().toLowerCase()];
            if (!faith) continue;
            const note = line.slice(mark.index, mark.index + 160);
            const row = /^\|([^|]*)\|/.exec(line);
            if (row) {
                // In a table the row's first cell is the Area, and the stamp is
                // printed on that row. The row's own doubts are about other things
                // (a cartouche, a coat of arms) and do not contradict the stamp —
                // but a doubt printed after it does: E1e stamps «Diverse Faiths»
                // over BOHEMIA and then calls it "расхождение … флаг E7".
                // The same reader's name as in the Area table: "(Ottoman core)" is
                // the row's whole heading, and cutting the bracket left no name at
                // all — the stamp was printed there and never read.
                const whole = /^\s*\(([^)]+)\)\s*$/.exec(row[1]);
                const first = whole ? whole[1].trim()
                    : row[1].replace(/\s*\([^)]*\)\s*$/g, '').replace(/\[([A-Za-z]+)\]/g, '$1');
                // "Bosnia/Hum (кромка)" names two places at the map's edge: a doubt.
                const area = first.includes('/') ? null : resolve(first);
                if (!area) continue;
                const cells = line.split('|');
                const cell = cells.find(c => c.includes(mark[0])) || '';
                // "флаг: столица ›Castile" is the doubt of another matter on the
                // same row; a doubt of the stamp is the nearest flag, close by.
                const tail = cell.slice(cell.indexOf(mark[0]) + mark[0].length, cell.indexOf(mark[0]) + 90);
                const doubt = /флаг|\bvs\b|\?/i.test(tail);
                if (doubt) uncertainFaiths.push({ area, faith, line: line.trim().slice(0, 120) });
                else if (!out.has(area)) out.set(area, faith);
                continue;
            }
            // In prose the Area is guessed from the words around the stamp, so a
            // doubt printed there ("board «…» vs player aid «C 5+v» — флаг") keeps
            // the Area out: the guess is not a reading.
            // In prose the stamp is followed by the place it is printed over:
            // "у восточной кромки Bohemia", "над WIELKOPOLSKA", "внутри BOHEMIA-ре".
            // The parenthesised asides are skipped, and the first name after the
            // stamp is taken as the Area; the words after it are read for a doubt,
            // which keeps the reading in `uncertain` instead of the faith table.
            const flat = note.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ');
            const after = /"[^"]*"|«[^»]*»([^«»]{0,60}?)\b([A-ZÀ-Þ][A-Za-zÀ-ÿØøÆæ.'’\-]{2,24})\b/.exec(flat);
            const area = (after && resolve(after[2])) || null;
            // E1e prints "watermark «Diverse Faiths» … внутри BOHEMIA-регионы;
            // расхождение: player aid даёт Bohemia «C 5+v» … флаг E7": the board
            // and the player aid disagree, and the reader did not settle it. That
            // is a doubt, and a doubt goes to `faithsUncertain`, not to a faith.
            const doubt = /флаг|\bvs\b|\?/i.test(note.slice(0, 110));
            if (area) {
                if (doubt) uncertainFaiths.push({ area, faith, line: line.trim().slice(0, 120) });
                else if (!out.has(area)) out.set(area, faith);
            }
        }
        // A group of Areas: "«Catholic» (Leon, Castile, …)", "Orthodox (доминирует: …)".
        const group = /(?:«([^»]+)»|\b(Catholic|Orthodox|Muslim|Protestant|Diverse Faiths)\b)\s*\(([^)]{3,400})\)/gi;
        for (const mark of line.matchAll(group)) {
            const faith = FAITH[String(mark[1] || mark[2]).trim().toLowerCase()];
            if (!faith) continue;
            for (const name of names(mark[3].replace(/^[^:]*:\s*/, ''))) {
                const area = resolve(name.replace(/\s*\?$/, ''));
                if (area && !out.has(area)) out.set(area, faith);
            }
        }
    }
    // A doubt of one board does not outlive a plain reading of another: the group
    // line of E2 says "Diverse Faiths (Transylvania)" without any question mark.
    return { faiths: Object.fromEntries([...out].sort((a, b) => a[0].localeCompare(b[0]))),
        uncertain: uncertainFaiths.filter(u => !out.has(u.area)) };
}

/**
 * DEBT-DC-1/DEBT-DC-2: the Distant Continents board (`boards/e3-distant-
 * continents.md`) prints no "| Area | Provinces |" table at all — unlike
 * WE/EE/ME it is read as free prose (shields and circle-numbers crop by
 * crop), so `parseAreas()`'s table walk cannot see it and every DC-only
 * Realm's Capital Area was invisible to `data/areas.json`. The survey itself
 * is already careful and cited (every name below is quoted verbatim from
 * e3's own numbered sections), so this is transcribed by hand from that
 * prose rather than guessed by a second, fragile table-shaped regex.
 *
 * Every named Province the board draws with a shield is its OWN Area of one
 * Province (`realm-player-aid-distant-continents.md` prints the Capital Area
 * of a DC Realm as that same shield's name — "Timbuktu | Timbuktu",
 * "Aztec | Mexico" — never a group of several Provinces under one label, the
 * way WE/EE areas hold 3-6 Provinces each).
 *
 * A Territory (a circle-numbered Area with no shield) is not owned by
 * anyone at 1444 — Colonize/Explore fills it in later — so it is recorded
 * with an empty Province list and its own `territory` number (the circle
 * the rules match a Discover roll against, 05:68-79); `emptyArea()`-style
 * NPR logic already treats a Province-less Area as "nobody's land", so this
 * costs the ownership tests nothing while it still answers DEBT-DC-2.
 *
 * 'Kazakhstan' (Northern & Central Asia) was missing from this table even
 * though the board prints it as an ordinary underlined Province shield
 * between Nogai and Chagatai — the same board doc (e3-distant-continents.md
 * §5), the realm player aid (capital "Kazakh"), and the scenario map notes
 * all independently name it. Found and added while reading that inset's
 * adjacency for DEBT-MAP-1; areas.json grew from 195 to 196 areas.
 */
const DISTANT_PROVINCES = {
    'AMERICA (green «1»)': ['Mexico', 'Central America', 'Quito', 'Cuzco', 'Charcas', 'Chile'],
    'AFRICA (green «2»)': ['Timbuktu', 'Songhai', 'Mali', 'Katsina', 'Benin', 'Upper Egypt',
        'Ethiopia', 'Adal', 'Ajuuraan', 'Central Africa', 'Kongo', 'Kilwa', 'Mutapa', 'Madagascar'],
    'INDIA & ARABIA (green «3»)': ['Khiva', 'Samarkand', 'Isfahan', 'Basra', 'Herat', 'Balkh',
        'Delhi', 'Fars', 'Baluchistan', 'Najd', 'Hejaz', 'Hormuz', 'Gujarat', 'Doab', 'Deccan',
        'Bengal', 'Goa', 'Coromandel', 'Yemen'],
    'FAR EAST (green «4»)': ['Beijing', "Xi'an", 'Chengdu', 'Hangzhou', 'Canton', 'Korea',
        'Honshu', 'Kyushu', 'Siam', 'Burma', 'Aceh', 'Malacca', 'Brunei', 'Java'],
    'NORTHERN & CENTRAL ASIA': ['Volga', 'Tyumen', 'Oirat', 'Nogai', 'Kazakhstan', 'Chagatai',
        'Mongolia', 'Manchu', 'Furdan'],
};
/** name -> circle number (05:68-79's Discover roll target). */
const DISTANT_TERRITORIES = {
    'AMERICA (green «1»)': { 'Hudson Bay': 3, Canada: 2, 'Great Plains': 2, 'Great Lakes': 2,
        Virginia: 1, 'New England': 1, California: 2, Mississippi: 2, Florida: 2, Antilles: 1,
        'New Granada': 2, Guyana: 2, Amazonas: 3, Pernambuco: 1, Bahia: 1, 'Minas Gerais': 3,
        'Rio de Janeiro': 2, 'La Plata': 2 },
    'AFRICA (green «2»)': { 'Gold Coast': 2, Angola: 1, 'Cape of Good Hope': 2, Natal: 2 },
    'FAR EAST (green «4»)': { Philippines: 1, 'South Sumatra': 1, Moluccas: 1, Vogelkop: 2,
        Papua: 3, Timor: 1, 'Western Australia': 2, 'Eastern Australia': 1, 'Southern Australia': 2 },
    'NORTHERN & CENTRAL ASIA': { Ural: 1, 'West Siberia': 1, 'East Siberia': 1, Okhotsk: 1 },
};
const DC_SOURCE = 'boards/e3-distant-continents.md';

function parseDistantAreas() {
    const areas = [];
    const province = {};
    for (const names of Object.values(DISTANT_PROVINCES)) {
        for (const name of names) {
            areas.push({ name: name.toUpperCase(), provinces: [name], uncertain: [],
                boards: [DC_SOURCE], owners: [], religion: null });
            province[name] = name.toUpperCase();
        }
    }
    for (const byName of Object.values(DISTANT_TERRITORIES)) {
        for (const [name, circle] of Object.entries(byName)) {
            areas.push({ name: name.toUpperCase(), provinces: [], uncertain: [],
                boards: [DC_SOURCE], owners: [], religion: null, territory: circle });
        }
    }
    return { areas, province };
}

function parseAreas() {
    const dir = 'boards';
    // Every board that prints "| Area | Provinces |": Western Europe (e1a-e1f),
    // Eastern Europe (e2) and the Near East (e4). The other boards print sea
    // labels and markers, not province lists.
    const list = fs.readdirSync(files(dir)).filter(f => /^e[124][a-f]?[-.].*\.md$/.test(f)).sort();
    /** @type {Map<string, {name:string, provinces:string[], uncertain:string[], boards:string[], owners:string[]}>} */
    const areas = new Map();
    const seen = new Map();          // province -> Area (first board wins)
    const conflicts = [];
    const unnamed = [];              // a row with Provinces whose heading is a note
    for (const name of list) {
        const rel = dir + '/' + name;
        for (const rawLine of read(rel).split('\n')) {
            // A quoted player-aid cite inside a cell ("Poland \| (Maz. & Malop.)")
            // prints an escaped pipe for a literal "|" character, same as any
            // markdown table. `[^|]*` does not know the backslash and ends the
            // column there — Sandomierz's own cell (MAZOVIA & MALOPOLSKA, e2) was
            // being cut in half by one such cite in the Province BEFORE it, and
            // "Sandomierz" fell into the notes column instead of the Provinces one.
            // Hidden here, restored right after the column split.
            const ESCAPED_PIPE = '\u0001';
            const line = rawLine.replace(/\\\|/g, ESCAPED_PIPE);
            const cells = /^\|([^|]*)\|([^|]*)\|([^|]*)\|/.exec(line);
            if (!cells) continue;
            for (let i = 1; i <= 3; i++) cells[i] = cells[i].replace(new RegExp(ESCAPED_PIPE, 'g'), '|');
            // "WALES & WESSEX (коричневая)" -> "WALES & WESSEX": the colour of the
            // mass is a note of the board, not part of the printed Area name.
            // "LOMBAR[DI]" — the transcription puts the letters it could not read
            // with certainty in brackets; the Area itself is LOMBARDI, so the
            // brackets are dropped and their letters kept, not invented.
            const raw = cells[1].trim();
            // A heading that is ONLY a bracket — "(Ottoman core)", "(beyliks)",
            // "(Persia?)" — is the reader's own name for a stretch whose Area label
            // the board does not print. Cutting a trailing bracket first would leave
            // an empty name and take the whole row with it: eleven Ottoman Provinces,
            // Trebizond, Karaman, Tabriz. Such a name is kept and marked as the
            // reader's; the notes column says which printed labels cover it.
            let reader = false;
            let area = raw;
            const only = /^\(([^)]+)\)$/.exec(raw);
            // An Area NAME is compared in capitals across the whole engine
            // (`areaHolders`, `EURules` creed counts, the bot's Area lookups), so a
            // reader's name is stored the same way; `readerName` remembers it was
            // not printed that way.
            if (only) {
                // `(island)` is a note on the row, not a name — the row names Malta
                // under a Sicily card. `(beyliks)` is a note too — the cell prints
                // TWO Area labels of its own ("RUM label", "NORTHERN ANATOLIA
                // label"), so the four Provinces under it belong to those, not to
                // a stand-in Area named after the note. A reader's own name is
                // taken only when it is capitalised English ("Ottoman core",
                // "Persia?"); a lower-case or Russian word stays `area = raw` so
                // the row below falls through to `unnamed` instead of inventing an
                // Area that was never named — the row is still kept in the report,
                // not silently dropped.
                const phrase = only[1].trim().replace(/\?$/, '');
                if (/^[A-ZÀ-Þ]/.test(phrase) && !isSeaArea(phrase.toUpperCase())) {
                    area = phrase.toUpperCase();
                    reader = true;
                }
            }
            else {
                area = area.replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+/g, ' ')
                    .replace(/\[([A-Za-z]+)\]/g, '$1');
            }
            // A printed Area name is all capitals ("WALES & WESSEX"); a reader's own
            // name is a written phrase ("Ottoman core"). Both are read, but a lower-
            // case bracket ("(island)", "(beyliks)") is not a name at all — it is a
            // note, and a row with Provinces under it goes to `unnamed` of the
            // report instead of being invented into an Area.
            const PRINTED = /^[A-ZÀ-Þ][A-ZÀ-Þ &.,''’\[\]-]{2,}$/;
            const READER = /^[A-ZÀ-Þ][A-Za-zÀ-ÿ &.,''’\/-]{2,}$/;
            const cell = parseProvinceCell(cells[2]);
            if (!(reader ? READER : PRINTED).test(area) || isSeaArea(area)) {
                // Table headers ("Area") and legend rows are not land: only a heading
                // that reads like a place may ask the transcription for a name.
                const legend = /^(Area|Зона|Узел|Обозначение|Провинция|Province)\b/i.test(raw)
                    || /^(Provinces|Провинция)$/i.test(String(cells[2]).trim());
                if (cell.sure.length && !legend) {
                    unnamed.push({ board: name, name: raw, provinces: cell.sure.slice() });
                }
                continue;
            }
            if (!cell.sure.length && !cell.uncertain.length) continue;
            // An index table repeats a name with a colour ("BOHEMIA | золотой");
            // parseProvinceCell already dropped those, so this is a real Area.
            if (!areas.has(area)) areas.set(area, { name: area, provinces: [], uncertain: [], boards: [], owners: [] });
            const entry = areas.get(area);
            if (reader) entry.readerName = true;
            if (!entry.boards.includes(name)) entry.boards.push(name);
            for (const province of cell.sure) {
                if (entry.uncertain.includes(province)) continue;   // now printed for sure
                if (!entry.provinces.includes(province)) entry.provinces.push(province);
                if (seen.has(province) && seen.get(province) !== area) {
                    if (!conflicts.some(c => c.province === province && c.a === seen.get(province) && c.b === area)) {
                        conflicts.push({ province, a: seen.get(province), b: area });
                    }
                } else {
                    seen.set(province, area);
                }
            }
            // A name the board prints with a "?" is still the best reading of that
            // Province, so it gets the Area — but it is listed as uncertain too.
            for (const province of cell.uncertain) {
                if (entry.provinces.includes(province)) continue;
                if (!entry.uncertain.includes(province)) entry.uncertain.push(province);
                if (!seen.has(province)) seen.set(province, area);
            }
            // "| JUTLAND | Vestjylland… | … | ›Denmark (…); Holstein — NPR |" — the
            // Realm that holds the Area, as the board's last cell prints it. In an
            // index table the same cell is a Province list, so this only reads a
            // flag mark, never a bare name.
            const own = /›([^;)+]+)/.exec(cells[3]);
            if (own) {
                const who = own[1].trim().replace(/\s*\(.*$/, '').trim();
                if (who && who.split(/\s+/).length <= 3 && !entry.owners.includes(who)) entry.owners.push(who);
            }
        }
    }
    // Some boards print a table whose first column IS the Province and name the
    // Area in the heading above it: "### Lower Saxony" over "| Province |
    // Подчёркивание | …". The heading is the only word on the Area there, so it is
    // read and the rows below it are that Area's Provinces. A heading the reader
    // put in brackets or split with "/" names a doubt or two things at once, and
    // is skipped.
    for (const name of list) {
        const rel = dir + '/' + name;
        let section = null;
        let firstColumn = false;
        const lines = read(rel).split('\n');
        for (const [at, line] of lines.entries()) {
            const head = /^###\s+(.+)$/.exec(line);
            if (head) {
                // "### WIELKOPOLSKA / восточная кромка" names one Area and the part
                // of the map it sits on: the first word before the slash is the
                // Area, the rest is where the reader cropped the board.
                const label = head[1].split(/\s*\(/)[0].split(/\s*\//)[0].trim();
                section = /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ &.,'’\-]{2,}$/.test(label)
                    ? label.toUpperCase() : null;
                firstColumn = false;
                continue;
            }
            if (!line.startsWith('|')) { firstColumn = false; continue; }
            const cells = line.split('|').slice(1, -1).map(c => c.trim());
            if (/^(Province|Провинция)$/i.test(cells[0] || '')) { firstColumn = true; continue; }
            if (!firstColumn || !section) continue;
            if (!/^[-: ]+$/.test(cells[0] || '')) {
                const province = String(cells[0] || '').replace(/[*✓★?]/g, '').trim();
                // À-ÿ (Latin-1 Supplement) covers Kraków's ó but not Poznań's ń —
                // the Polish diacritics ą ć ę ł ń ó ś ź ż sit in Latin Extended-A,
                // one code block further out. Without them this is the ONLY name
                // in the whole corpus that silently failed the full-string match
                // here (WIELKOPOLSKA's own first Province, dropped while Kalisz,
                // Sieradz, Silesia, Danzig, Kulm right below it were kept).
                if (/^[A-ZÀ-ÞĄĆĘŁŃÓŚŹŻ][A-Za-zÀ-ÿØøÆæąćęłńóśźż.'’\- ]{2,24}$/.test(province)
                    && !isSeaArea(province.toUpperCase())) {
                    if (!areas.has(section)) {
                        areas.set(section, { name: section, provinces: [], uncertain: [], boards: [], owners: [] });
                    }
                    // A Province an Area table already placed keeps that Area: the
                    // heading pass only adds land the tables did not name.
                    const held = seen.get(province);
                    const entry = areas.get(section);
                    if (!entry.boards.includes(name)) entry.boards.push(name);
                    if (held && held !== section) {
                        // Two boards print one Province in two Areas (Bremen is in
                        // WESTPHALIA on E1b and under "Lower Saxony" on E1e). The
                        // first reading keeps it, and the doubt is printed instead
                        // of being resolved in silence.
                        if (!conflicts.some(c => c.province === province && c.a === held && c.b === section)) {
                            conflicts.push({ province, a: held, b: section });
                        }
                    } else if (!held) {
                        if (!entry.provinces.includes(province)) entry.provinces.push(province);
                        seen.set(province, section);
                    }
                }
            }
        }
    }
    const provinceOf = {};
    for (const area of areas.values()) for (const p of area.provinces) provinceOf[p] = area.name;
    // A name read with a "?" gets its Area above, and is named here as a doubt:
    // the screen prints "?" by it instead of passing a guess off as print.
    const uncertain = {};
    for (const area of areas.values()) {
        for (const p of area.uncertain) {
            if (provinceOf[p]) continue;
            if (!uncertain[p]) uncertain[p] = { area: area.name, why: '?' };
        }
    }
    // The capital markers are printed in the same tables, so they are read in the
    // same pass: one walk over the boards, and the Province of a Realm's capital
    // cannot disagree with the Area table it came from.
    const rows = [];
    for (const name of list) {
        for (const line of read(dir + '/' + name).split('\n')) rows.push({ file: dir + '/' + name, line });
    }
    const capitals = parseCapitals(rows, provinceOf);
    // The faiths are read after the Areas, because a printed name is resolved
    // against them: a name that matches no Area is a note of the board, not faith.
    const { faiths, uncertain: faithsUnsure } = parseFaiths(rows, [...areas.values()]);
    // Kept on the Area itself as well, because the game reads an Area's faith from
    // the Area (EUNpr.area), not from a side table. A board is still the source.
    for (const area of areas.values()) {
        area.religion = faiths[area.name] || null;
    }
    // Rows the boards print with Provinces but whose heading is a note rather than a
    // name. They are kept in the report so they are VISIBLE: a land of eleven Towns
    // that no Area holds is a debt of the transcription, not a silence.
    return { areas: [...areas.values()], province: provinceOf, uncertain, conflicts, capitals,
        unnamed, faiths, faithsUncertain: faithsUnsure };
}

/** "r01c01, ADM-01-1" -> { position: 'r01c01', id: 'ADM-01-1' }. */
function parsePosition(cell) {
    const m = /^\s*(r\d+c\d+)\s*,\s*([A-Z]{3}-[0-9]{2}-[0-9]+)\s*$/.exec(cell);
    return m ? { position: m[1], id: m[2] } : null;
}

function parseActionCards() {
    const dir = 'cards';
    const list = fs.readdirSync(files(dir)).filter(f => /^actions-.*\.md$/.test(f)).sort();
    const groups = [];
    const cards = [];
    for (const name of list) {
        const rel = dir + '/' + name;
        const lines = read(rel).split('\n');
        let deck = '';
        let group = null;
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const head = /^##\s+(.+?)\s+—\s+([A-Z]{3})-([0-9]{2})-(.+)$/.exec(line);
            if (head) {
                deck = head[2];
                group = {
                    title: head[1].trim(),
                    deck,
                    key: head[2] + '-' + head[3],
                    source: rel,
                    cost: { adm: 0, dip: 0, mil: 0, cost: 0 },
                    type: '',
                    uses: 0,
                    repeat: false,
                    text: [],
                    cards: [],
                };
                groups.push(group);
                continue;
            }
            if (!group) continue;
            if (/^\*\*Стоимость/.test(line)) {
                const parsed = parseCardCost(line);
                group.cost = parsed;
                group.repeat = /\d\*/.test(line);
                const type = /\*\*Тип:\*\*\s*([^.]+)\./.exec(line);
                if (type) group.type = type[1].trim();
                const uses = /\*\*Uses:\*\*\s*(\d+)/.exec(line);
                if (uses) group.uses = Number(uses[1]);
                continue;
            }
            const row = /^\|\s*(r\d+c\d+)\s*,\s*([A-Z]{3}-[0-9]{2}-[0-9]+)\s*\|\s*([^|]*)\|\s*([^|]*)\|/.exec(line);
            if (row) {
                const character = parseCharacter(row[4]);
                character.name = row[3].trim();
                const card = {
                    id: row[2],
                    position: row[1],
                    group: group.key,
                    title: group.title,
                    deck,
                    cost: group.cost,
                    type: group.type,
                    uses: group.uses,
                    repeat: group.repeat,
                    text: group.text.slice(),
                    character,
                    source: rel + ' (' + row[1] + ')',
                };
                group.cards.push(card.id);
                cards.push(card);
                continue;
            }
            // Body of the action: lines that are not blanks, tables or headings.
            const body = line.trim();
            if (!body || body.startsWith('|') || body.startsWith('#') || body.startsWith('**Источник')
                || body.startsWith('**Метод') || body.startsWith('---')) continue;
            group.text.push(body);
        }
    }
    return { cards, groups };
}

// A setup card prints a Trade Node short ("Champ.", "Eng. Ch.") and the deck
// prints it in full. Both spellings are printed, so the pair is DATA, not a guess:
// this table names every short token the setup cards of 1444 use, and the node of
// the deck it stands for. A token that is not here is matched by its first word
// and only when exactly one node answers it (see EUTrade.nodeId).
const TRADE_NODE_ALIAS = {
    'champ.': 'champagne',
    'eng. ch.': 'english-channel',
    'e. indies': 'east-indies',
    'n. amer.': 'n-america',
};

// ---------------------------------------------------------------------------
//  Trade cards: cards/trade-*.md
//  Each face is "## r01c01 — T01-1 Chinaware†" followed by the Continent line
//  (the numbers in it), the printed income rows, the requirement line of some
//  nodes, and one table of Trade Node + Key Provinces.
//
//  Two printed shapes of the income line exist, and both are read as printed:
//    "6+ → 16/19; 3–5 → 12/14; 1–2 → 7/8"   — the Power interval is spelled out
//    "7/9; 5/7; 3/4"                         — the rows come in the printed order
//  A Gold card prints ONE column ("22*; 16*; 10*"): `expanded` is then null, and
//  that is a fact of the card, not a missing value.
// ---------------------------------------------------------------------------
/** One "a/b" or "a" cell of the income table -> [regular, expanded|null]. */
function parseIncomeCell(text) {
    const clean = String(text).replace(/\([^)]*\)/g, '').replace(/[*†]/g, '').trim();
    const nums = [...clean.matchAll(/\d+/g)].map(m => Number(m[0]));
    if (!nums.length) return null;
    return [nums[0], nums.length > 1 ? nums[1] : null];
}

/** The three income rows of a face, in the printed order. */
function parseIncomeRows(line) {
    const raw = /Доход:\s*([^.]+(?:\.[^.]*)?)/.exec(line);
    if (!raw) return { rows: [], oneColumn: false };
    const text = raw[1];
    const oneColumn = /один зелёный столбец|отдельного расширенного нет/.test(text);
    const parts = text.split(';').map(s => s.trim()).filter(Boolean);
    const rows = [];
    for (const part of parts) {
        const labelled = /^(6\+|3[–-]5|1[–-]2)\s*→\s*(.+)$/.exec(part);
        // A labelled row states its own interval; an unlabelled row takes the
        // printed order of the table (6+, 3–5, 1–2), which is what the sheet note
        // at the top of every trade file says.
        let order = rows.length;
        if (labelled) {
            order = labelled[1] === '6+' ? 0 : /^3/.test(labelled[1]) ? 1 : 2;
        }
        const cell = parseIncomeCell(labelled ? labelled[2] : part);
        if (!cell) continue;
        const band = order === 0 ? { min: 6, max: null } : order === 1 ? { min: 3, max: 5 } : { min: 1, max: 2 };
        rows[order] = { power: band, regular: cell[0], expanded: cell[1] };
    }
    return { rows: rows.filter(Boolean), oneColumn };
}

/** One node cell of the table -> { name, id, maritime, secondary, requirement }. */
function parseTradeNode(cell) {
    let text = String(cell).trim();
    const grey = /\[серый\]/.test(text);
    text = text.replace(/\[серый\]/g, '').replace(/\[все названия серые\]/g, '').trim();
    let requirement = null;
    const colon = /:\s*(.+)$/.exec(text);
    if (colon) {
        requirement = colon[1].trim();
        text = text.slice(0, colon.index).trim();
    }
    let secondary = null;
    const paren = /\(([^)]+)\)\s*$/.exec(text);
    if (paren) {
        secondary = parseTradeNode(paren[1]);
        secondary.secondary = true;
        text = text.slice(0, paren.index).trim();
    }
    const maritime = /\sM$/.test(text);
    const name = text.replace(/\sM$/, '').trim();
    return { name, id: slug(name), maritime, grey, secondary, requirement };
}

function parseTradeCards() {
    const dir = 'cards';
    const files_ = fs.readdirSync(files(dir)).filter(f => /^trade-.*\.md$/.test(f)).sort();
    const cards = [];
    for (const name of files_) {
        const rel = dir + '/' + name;
        const text = read(rel);
        for (const block of text.split(/\n## /).slice(1)) {
            const lines = block.split('\n');
            const head = /^(r\d+c\d+(?:[–-]r\d+c\d+)?)\s+—\s+(.+)$/.exec(lines[0].trim());
            if (!head) continue;                       // the sheet's own headings
            const position = head[1];
            const tail = head[2].trim();
            // "T11-2 и T11-3 Gold†" is ONE printed face with two card ids.
            const ids = [...tail.matchAll(/T\d+-\d+/g)].map(m => m[0]);
            const goodText = tail.split(/\s+/).filter(w => !/^T\d+-\d+$/.test(w) && w !== 'и').join(' ');
            const good = goodText.replace(/[*†]/g, '').trim();
            const body = lines.slice(1).join('\n');
            const contLine = /Континенты:\s*([^.]+\.)/.exec(body);
            const continents = contLine ? [...contLine[1].matchAll(/\b([1-4])\b/g)].map(m => Number(m[1])) : [];
            const incomeLine = (body.split('\n').find(l => l.includes('Доход:')) || '');
            const income = parseIncomeRows(incomeLine);
            const requirementLine = /Для каждого из трёх узлов:[^\n]*/.exec(body);
            const cardRequirement = requirementLine ? requirementLine[0].replace(/^Для каждого из трёх узлов:\s*/, '').replace(/\*\*/g, '').trim() : null;
            const gold = /Gold/.test(good);
            const slaves = /Slaves/.test(good);
            // The node table: two cells, a header row and a separator row skipped.
            const nodes = [];
            for (const line of body.split('\n')) {
                const t = line.trim();
                if (!t.startsWith('|')) continue;
                if (/^\|[\s:|-]+\|?$/.test(t)) continue;
                const cells = t.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
                if (cells.length < 2) continue;
                if (/^(Trade Node|.*Key Provinces)/i.test(cells[0])) continue;
                const node = parseTradeNode(cells[0]);
                const greyProvinces = /\[все названия серые\]/.test(cells[1]);
                const provinces = cells[1].replace(/\[все названия серые\]/g, '')
                    .split(';').map(p => p.trim()).filter(Boolean)
                    .map(p => {
                        const plus = /\s*(\+\+|\+)\s*$/.exec(p);
                        const plusCount = plus ? (plus[1] === '++' ? 2 : 1) : 0;
                        const provName = p.replace(/\s*(\+\+|\+)\s*$/, '').trim();
                        return { name: provName, id: slug(provName), plus: plusCount };
                    });
                node.provinces = provinces;
                node.greyProvinces = greyProvinces || node.grey;
                if (gold && cardRequirement) node.requirement = node.requirement || cardRequirement;
                nodes.push(node);
            }
            for (const id of ids) {
                cards.push({
                    id,
                    position,
                    good,
                    continents,
                    dagger: /†/.test(tail),
                    star: /\*/.test(tail) && !gold,
                    gold,
                    slaves,
                    rows: income.rows.map(r => ({ ...r })),
                    oneColumn: income.oneColumn,
                    nodes,
                    requirement: cardRequirement,
                    source: rel + ' ' + position,
                });
            }
        }
    }
    return cards;
}

export function build() {
    const aid = [
        ...parseAid('boards/realm-player-aid-western-europe.md', 'WE'),
        ...parseAid('boards/realm-player-aid-eastern-europe.md', 'EE'),
        ...parseAid('boards/realm-player-aid-distant-continents.md', 'DC'),
    ];

    // One record per realm: the aid gives tax/capital, the setup card the rest.
    const byId = new Map();
    for (const r of aid) {
        const prev = byId.get(r.id);
        if (!prev) { byId.set(r.id, { ...r, boards: [r.board] }); continue; }
        // The same Realm may be listed on two boards (a capital on the other map).
        prev.boards.push(r.board);
        if (r.y1444 && !prev.y1444) prev.y1444 = r.y1444;
        if (r.y1618 && !prev.y1618) prev.y1618 = r.y1618;
    }

    const setups = parseSetupCards();
    for (const [id, card] of setups) {
        const r = byId.get(id);
        if (r) { r.setup = card; continue; }
        // A playable Realm the aid lists under another spelling (Ottomans vs Ottoman).
        byId.set(id, { id, name: card.name, board: 'WE', boards: ['WE'], section: 'Setup cards',
            capitalArea: '', capitalOffBoard: false, y1444: null, y1618: null, marker: '',
            source: card.source, setup: card });
    }

    const realms = [...byId.values()].map(r => {
        const tax1444 = r.y1444 ? r.y1444.tax : null;
        const setup = r.setup || null;
        // DEBT-BOT-4: a Realm with no 1444 tax AND no 1444 setup card never sat at
        // the 1444 table at all — it is a `*` Realm the aid itself foots as "only
        // present on the 1618 map" (e.g. Spain, Russia, Polish-Lithuania). The
        // Netherlands is the one name that looks the same (tax1444 === null) but
        // is NOT one of them: it has a 1444 setup card of its own (the Dutch
        // Revolt mechanic seats it mid-game, not at setup) — `setup` is what
        // tells the two apart, `tax1444` alone cannot.
        const set = (tax1444 === null && !setup) ? '1618' : 'both';
        return {
            id: r.id,
            name: r.name,
            boards: r.boards,
            section: r.section,
            capitalArea: r.capitalArea,
            religion1444: r.y1444 ? r.y1444.religion : null,
            tax1444,
            hasVassalToken: r.y1444 ? !!r.y1444.vassal : null,
            overlord1444: r.y1444 ? r.y1444.overlord : null,
            marker1444: r.marker || '',
            religion1618: r.y1618 ? r.y1618.religion : null,
            tax1618: r.y1618 ? r.y1618.tax : null,
            printed: { y1444: r.y1444 ? r.y1444.printed : null, y1618: r.y1618 ? r.y1618.printed : null },
            setup,
            set,
            source: r.source,
        };
    }).sort((a, b) => a.id.localeCompare(b.id));

    // `→ Burgundy` in the aid is a printed name: link it to an id when one exists.
    for (const r of realms) {
        const needle = String(r.overlord1444 || '').replace(/[*()]/g, '').trim().toLowerCase();
        r.overlordId1444 = needle
            ? (realms.find(x => x.name.replace(/[*()]/g, '').trim().toLowerCase() === needle) || {}).id || null
            : null;
    }

    const symbols = parseSymbols().map(s => {
        const base = SYMBOL_ICON[s.id] || s.id;
        return { ...s, icon: base };
    });

    // Abbreviations of the rulebook (CB, DoW, MC…) name a rule, they are not drawn.
    const TERMS = new Set(['cb', 'dow', 'cta', 'mc', 'nc', 'pr', 'npr', 'dnpr', 'hre']);
    const symbols2 = symbols.map(s2 => TERMS.has(s2.id) ? { ...s2, kind: 'term', icon: null } : s2);

    const actionCards = parseActionCards();
    const areaBookWE = parseAreas();
    const distant = parseDistantAreas();
    // The Main Map's Areas (from the table walk) and the Distant Continents'
    // (hand-transcribed from e3's prose, DEBT-DC-1) are two disjoint books —
    // checked disjoint above — concatenated into the one `areas.json` every
    // reader (EUNpr, EUView, the bot) already expects as a single table.
    const areaBook = {
        ...areaBookWE,
        areas: areaBookWE.areas.concat(distant.areas),
        province: { ...areaBookWE.province, ...distant.province },
    };
    const tradeCards = parseTradeCards();
    const curia = parseCuria();
    const scenarios = parseScenarios(realms);
    const bots = parseBots();
    const targeting = parseTargeting();
    const extra = parseIdeasAndMissions();
    const tokens = scanTokens();
    const aliases = [];
    for (const { raw, count, files: fs_ } of tokens.values()) {
        const top = [...fs_].sort((a, b) => a.localeCompare(b)).slice(0, 3);
        // Typography notes and translation remarks are not game symbols.
        if (NOTE_TOKENS.has(raw) || /^(sic\b|печатно|названия|обозначение|как напечатано|Предложение есть|зачёркнуто в издании|скобках)/.test(raw)) {
            aliases.push({ raw, count, kind: 'note', files: top }); continue;
        }
        if (/^\d+\s+Prestige$/.test(raw) || /^[Nn]\s+Prestige$/.test(raw)) {
            aliases.push({ raw, count, kind: 'value', icon: 'prestige', files: top }); continue;
        }
        if (raw === 'icon' || raw === 'item-icon' || raw === 'icon-name' || /\[icon:/.test(raw)) {
            aliases.push({ raw, count, kind: 'note', files: top }); continue;
        }
        // A quoted exemplar from the prose ("w-mediterranean") is not a printed symbol.
        if (/^["'`]/.test(raw) || /^\d+$/.test(raw) || raw === '…' || raw.length < 2
            || /\\x\{|\\u\{/.test(raw)) {
            aliases.push({ raw, count, kind: 'note', files: top }); continue;
        }
        const id = slug(raw);
        const singular = id.replace(/s$/, '');
        const known = SYMBOL_ICON[id] || SYMBOL_ICON[singular] || DICE_ALIASES[id] || EXTRA_ICONS[id];
        if (known === 'note') { aliases.push({ raw, count, kind: 'note', files: top }); continue; }
        if (known) { aliases.push({ raw, count, kind: 'icon', icon: known, files: top }); continue; }
        if (/^[A-Z]{1,3}$/.test(raw) || /^[a-z]+-[a-z]+$/.test(raw)) {
            aliases.push({ raw, count, kind: 'abbrev', files: top }); continue;
        }
        aliases.push({ raw, count, kind: 'unknown', files: top });
    }
    // Equal counts would otherwise swap places between runs: the printed name is
    // the tie-break, so the same corpus always gives the same file.
    aliases.sort((a, b) => b.count - a.count || String(a.raw).localeCompare(String(b.raw)));

    const report = {
        realms: realms.length,
        playable: realms.filter(r => r.setup).length,
        symbols: symbols.length,
        tokens: tokens.size,
        tokensTotal: [...tokens.values()].reduce((n, t) => n + t.count, 0),
        unknownTokens: aliases.filter(a => a.kind === 'unknown').map(a => a.raw),
        abbrevTokens: aliases.filter(a => a.kind === 'abbrev').map(a => a.raw),
        noteTokens: aliases.filter(a => a.kind === 'note').length,
        actionCards: actionCards.cards.length,
        actionGroups: actionCards.groups.length,
        areas: areaBook.areas.length,
        areaProvinces: Object.keys(areaBook.province).length,
        areaConflicts: areaBook.conflicts.length,
        areaUnnamed: areaBook.unnamed.map(u => u.name + ' (' + u.provinces.length + ')'),
        capitals: areaBook.capitals.length,
        faiths: Object.keys(areaBook.faiths).length,
        tradeCards: tradeCards.length,
        tradeGoods: [...new Set(tradeCards.map(c => c.good))].length,
        tradeNodes: [...new Set(tradeCards.flatMap(c => c.nodes.map(n => n.id)))]
            .length,
        ideas: extra.ideas.length,
        missions: extra.missions.length,
        milestones: extra.milestones.length,
        curiaScenarios: curia.scenarios.length,
        botCards: bots.deck.length,
        botLevels: bots.levels.map(l => l.level),
        curiaCards: curia.scenarios.reduce((n, s2) => n + s2.cards.length, 0),
        decks: [...new Set(actionCards.cards.map(c => c.deck))].sort(),
        scenarios: scenarios.scenarios.length,
        scenariosReady: scenarios.scenarios.filter(s2 => s2.realms).map(s2 => s2.id),
    };

    return {
        'realms.json': { version: 1, source: 'EU4/transcription (text only)', realms },
        'icons.json': (() => {
            // Icons that no bracket token names but the map/board needs drawn.
            const MAP_ICONS = ['realm-marker', 'port-dot', 'trade-good'];
            const canonical = [...new Set([
                ...MAP_ICONS,
                ...symbols2.filter(x => x.icon).map(x => x.icon),
                ...aliases.filter(a => a.kind === 'icon' || a.kind === 'value').map(a => a.icon),
            ])].filter(id => id && id !== 'note').sort();
            return { version: 1, symbols: symbols2, 'map-icons': MAP_ICONS, canonical, aliases };
        })(),
        'cards.json': { version: 1, source: 'cards/actions-*.md', groups: actionCards.groups, cards: actionCards.cards },
        'trade.json': { version: 1, source: 'cards/trade-*.md', alias: TRADE_NODE_ALIAS, cards: tradeCards },
        'areas.json': { version: 1,
            source: 'boards/e[124][a-f]?-*.md (Areas and their Provinces, as the boards print them)',
            areas: areaBook.areas, province: areaBook.province,
            uncertain: areaBook.uncertain, conflicts: areaBook.conflicts,
            capitals: areaBook.capitals, faiths: areaBook.faiths,
            faithsUncertain: areaBook.faithsUncertain },
        'events.json': { version: 1, source: 'cards/dd-events-*.md (Event Cards, p. 39-41)',
            cards: parseEvents() },
        'curia.json': { version: 1,
            source: 'scenarios/scenarios-i-s1-*.md (the printed Papal Curia of each Scenario)',
            scenarios: curia.scenarios },
        'scenarios.json': { version: 1,
            source: 'scenarios/scenarios-{i-s1,ii-s2,iii-s3}-*.md (Key Information + Setup Instructions)',
            scenarios: scenarios.scenarios },
        'bots.json': { version: 1,
            source: 'cards/bot-deck.md, rules/solo-bot-01-03-setup-sequence-choices.md',
            deck: bots.deck, levels: bots.levels, facts: bots.facts },
        'targeting.json': { version: 1,
            source: 'boards/bot-targeting-*.md (the Targeting Charts of the Bot Realms)',
            bots: targeting.bots },
        'ideas.json': { version: 1, source: 'cards/ideas-*.md, cards/missions-*.md, cards/milestones-age-*.md',
            ideas: extra.ideas, missions: extra.missions, milestones: extra.milestones },
        'report-extract.json': report,
    };
}

/** Write every data file that changed; return the list of changed names. */
export function write(data, { check = false } = {}) {
    fs.mkdirSync(DATA, { recursive: true });
    const changed = [];
    for (const [name, value] of Object.entries(data)) {
        const file = path.join(DATA, name);
        const text = JSON.stringify(value, null, 2) + '\n';
        const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
        if (before === text) continue;
        changed.push(name);
        if (!check) fs.writeFileSync(file, text);
    }
    return changed;
}

const isMain = Boolean(process.argv[1]) && import.meta.url === url.pathToFileURL(process.argv[1]).href;
if (isMain) {
    const check = process.argv.includes('--check');
    const data = build();
    const changed = write(data, { check });
    const r = data['report-extract.json'];
    console.log(`realms ${r.realms} (playable ${r.playable}), symbols ${r.symbols}, ` +
        `tokens ${r.tokens} / ${r.tokensTotal} uses, unknown ${r.unknownTokens.length}`);
    console.log(`trade ${r.tradeCards} cards, ${r.tradeGoods} goods, ${r.tradeNodes} primary nodes`);
    console.log(`scenarios ${r.scenarios}, realm list ready: ${r.scenariosReady.join(', ') || '(none)'}`);
    if (r.unknownTokens.length) console.log('  unknown: ' + r.unknownTokens.join(', '));
    if (check && changed.length) {
        console.log('drift: ' + changed.join(', '));
        process.exit(1);
    }
    console.log(changed.length ? 'written: ' + changed.join(', ') : 'data is up to date');
}
