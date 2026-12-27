// ============================================================================
//  eu-extract.mjs — markdown of the transcription -> strict data (JSON)
// ----------------------------------------------------------------------------
//  node tools/eu-extract.mjs            parse and write EU4/transcription/data/*.json
//  node tools/eu-extract.mjs --check    parse and compare (exit 1 on drift)
//
//  Editable inputs: EU4/transcription/**/*.md plus the approved geography in
//  EU4/review/{areas,adjacency,hre-boundary}.md and transcription/Моря и океаны.txt.
//  Generated JSON is never an input to extraction. geography.json is the single
//  land/sea map book; eu-import.mjs bundles these artifacts for browser and server.
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { buildGeography, tradeNodeId } from './eu-geography.mjs';
import { missionReward, eventProgram } from './eu-content.mjs';
import { scriptEvent } from './eu-event-content.mjs';
import { scenarioVariants } from './eu-scenario-variants.mjs';
import { SCENARIO_CONTENT, scenarioSection, scenarioMissionDecks, scenarioEventDecks, scenarioRoundEvents, scenarioSetupRows, scenarioOpening, scenarioTierMissions } from './eu-scenario-content.mjs';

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
    'polish-lith-c': 'polish-lithuania', 'p-l-commonwealth': 'polish-lithuania',
    'polish-lith c': 'polish-lithuania',
    'polish-lith-c-wealth': 'polish-lithuania', 'polish-lith-commonwealth': 'polish-lithuania',
    'teutonic-o': 'teutonic-order',
    'teutonic-ord': 'teutonic-order', 'livonian-ord': 'livonian-order',
    'persia-qara-qoyunlu': 'persia',
};

// A numbered Spain is not the generic Realm `spain`: the book's own setup text
// identifies Spain I as Castile and Spain II as Aragon. Keep those identities
// scoped to the Scenario whose Player Realms / Curia line prints them.
const SCENARIO_REALM_ALIAS = {
    'S1-05': { 'spain-i': 'castile' },
    'S3-03': { poland: 'polish-lithuania' },
    'S3-08': { 'spain-ii': 'aragon', 'spain': 'aragon' },
    'S4-07': {
        'spain-i': 'castile', 'spain': 'castile', 'spain-ii': 'aragon',
        'ottomans-i': 'ottomans', 'ottomans-ii': 'mamluks',
    },
    'S4-08': { ottoman: 'ottomans' },
    // S2-04 is played on the 1618 side and seats the Realm the aid still calls
    // England under its later name: the same Realm, one printed name each.
    'S2-04': { 'great-britain': 'england', 'britain': 'england' },
    // S2-05 seats the Habsburg inheritance under the family name (its card 102-2
    // is the Castile/aSpain start) and the Protestant League under the Realm that
    // leads it: the aid calls that card "Brandenburg" (113-2).
    'S2-05': { habsburgs: 'castile', 'habsburg': 'castile',
        'protestant-league': 'brandenburg', 'protestant-l': 'brandenburg',
        'protestant-league-brandenburg': 'brandenburg' },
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

function normalizeReligion(raw) {
    const s = String(raw || '').trim();
    if (/^sunni\b/i.test(s)) return 'sunni';
    if (/^shia\b/i.test(s)) return 'shia';
    return s;
}

/** "Wien (L), Österreich, ..." -> [{ name, large }] */
function parseProvinceList(list) {
    return String(list)
        .replace(/<\/?u>/gi, '')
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
    const distant = /Distant\s+\[Town\]:\s*(.*?)(?=;|,?\s*Distant\s+\[|$)/.exec(provincesRaw);
    const ownPart = provincesRaw.split(/Distant/)[0];
    const townMatch = /\[Town\]:\s*([^;]+)/.exec(ownPart);
    const vassalMatch = /\[Vassal token\]:\s*([^;]+)/.exec(provincesRaw);
    const choice = /Choose between/.test(provincesRaw);

    const influence = [];
    const infRaw = line('Influence');
    for (const m of infRaw.matchAll(/([\p{Lu}][\p{L}\p{M} .&'’\-]+?)\s*\((\d+)\)/gu)) {
        influence.push({ area: m[1].trim(), value: Number(m[2]) });
    }
    const imperial = [];
    for (const m of line('Imperial Influence').matchAll(/([\p{Lu}][\p{L}\p{M} .&'’\-]+?)\s*\((\d+)\)/gu)) {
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
        // One shape for every banner: "1 Infantry Die", "2 Cavalry Dice", and the
        // "?" die of 009-2 Sweden as "3 Battle Dice of choice" (the wording the
        // Event characters already use for a Battle Die of any type).
        ruler.battleDice = dice ? dice[1].trim()
            .replace(/^(один|одна|два|две|три|четыре)\s+/i, (_, w) => DD_DICE_WORDS[w.toLowerCase()] + ' ')
            .replace(/^(\d+) Any-Type Battle Dice$/i, '$1 Battle Dice of choice') : null;
    }

    const military = [];
    const milRaw = line('Military');
    if (milRaw) {
        for (const part of milRaw.split(/,(?![^()]*\))/)) {
            const m = /^([\p{Lu}][\p{L}\p{M} .&'’\-]+?)\s*\((.*)\)$/u.exec(part.trim());
            if (m) military.push({ where: m[1].trim(), what: m[2].trim() });
            else if (part.trim()) military.push({ where: part.trim(), what: '' });
        }
    }

    const govForm = line('Government Form');
    const stateRel = normalizeReligion(line('State Religion'));
    return {
        card: headerLine.split(/\s+/)[0],
        provinces: townMatch && !choice ? parseProvinceList(townMatch[1]) : [],
        provinceChoice: choice,
        ...(choice ? { provinceOptions: townMatch[1].split(/,?\s+or\s+/i)
            .map(option => parseProvinceList(option.replace(/\s+and\s+/gi, ', '))) } : {}),
        vassals: vassalMatch ? parseProvinceList(vassalMatch[1]) : [],
        distantProvinces: distant ? parseProvinceList(distant[1]) : [],
        influence,
        imperialInfluence: imperial,
        relations: line('Relations'),
        merchants,
        military,
        colonists: Number(line('Colonists')) || 0,
        ...(govForm ? { governmentForm: govForm } : {}),
        ...(stateRel && (stateRel === 'sunni' || stateRel === 'shia') ? { religion: stateRel } : {}),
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

/** Defying Destiny 1444 Setup Cards (018-1 … 035-1), kept apart from the 17 base cards. */
function parseDdSetupCards() {
    const out = new Map();
    const list = fs.readdirSync(files('cards')).filter(n => /^dd-setup-cards-.*\.md$/.test(n)).sort();
    for (const name0 of list) {
        const file = 'cards/' + name0;
        const text = read(file);
        for (const part of text.split(/\n## /).slice(1)) {
            const [head, ...rest] = part.split('\n');
            const m = /^(\d{3}-\d)\s+(.+?)\s+1444$/.exec(head.trim());
            if (!m) continue;
            const name = m[2].trim();
            const rawId = slug(name);
            const id = REALM_ALIAS[rawId] || rawId;
            const parsed = parseSetupCard(rest.join('\n'), head, `EU4/transcription/${file} › ${m[1]} ${name} 1444`);
            // Card 029-2 Novgorod 1444 is transcribed under 029-2 but prints 029-1 in S4-01.
            if (id === 'novgorod' && parsed.card === '029-2') parsed.card = '029-1';
            out.set(id, { id, name, nameEn: name, ...parsed });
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

/** Bracketed printed icons, excluding Markdown link labels and code notes. */
export function symbolTokens(text) {
    return [...text.matchAll(/\[([^\]\[\n]{1,40})\]/g)]
        .filter(m => text[m.index + m[0].length] !== '(')
        .map(m => m[1].trim())
        .filter(raw => !/^[`']/.test(raw) && !/^(стр\.|сдругой)/.test(raw));
}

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
            for (const raw of symbolTokens(text)) {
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
        // "r01c01, r01c02 — Rearmament": one face standing in several columns, so
        // the heading lists every position of the same card.
        const head = /^((?:r\d+c\d+)(?:\s*,\s*r\d+c\d+)*)\s+—\s+(.+)$/.exec(lines[0]);
        if (!head) continue;
        const body = lines.slice(1).join('\n');
        const prestige = /Престиж:\s*(\d+)/.exec(body);
        const chain = /Цепочка:\s*([^\n]+)/.exec(body);
        // The heraldry line ("Герб: Brandenburg. Престиж: 2. …") of a Secondary Realms sheet is a header, not the condition.
        const requirement = body.split('\n').find(l => l.trim() && !/^(\*\*)?(Герб|Престиж|Цепочка|Effect|\*\*Effect)/.test(l.trim()));
        // A sheet is named after the Realms it serves: "castile-spain" is the deck
        // of Castile (Spain is the same Realm later in the game), so the first
        // name is the affiliation and the whole sheet name is kept as the deck.
        const realms = realm ? realm[1].split('-') : ['generic'];
        const positions = head[1].split(/\s*,\s*/).filter(Boolean);
        missions.push({
            id: (realm ? realm[1].toUpperCase() : 'GENERIC') + '-' + positions[0],
            position: positions[0],
            positions,
            realm: /Герб:\s*([^.]+)\./.test(body)
                ? slug(/Герб:\s*([^.]+)\./.exec(body)[1]) : realms[0],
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
/**
 * The Realm-specific Mission sheets of Defying Destiny: `dd-missions-*.md`. The
 * Realm is the `## Name` heading, the card's own column and row are `### cN-rN`,
 * and the printed face is the same shape a 2023 sheet has (Prestige, chain,
 * condition, Effect). These cards belong to the Realms that print them, never to
 * the Generic deck, so they carry their own deck id.
 * @returns {Array<any>}
 */
function parseDdMissions(name) {
    const rel = 'cards/' + name;
    const text = read(rel);
    const out = [];
    for (const block of text.split(/\n## /).slice(1)) {
        const lines = block.split('\n');
        const head = lines[0].trim();
        const faces = lines.slice(1).join('\n').split(/\n### /).slice(1);
        if (!faces.length) continue;
        const slug = head.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
        for (const face of faces) {
            const rows = face.split('\n');
            const card = /^(c\d+-r\d+)\s+—\s+(.+)$/.exec(rows[0]);
            if (!card) continue;
            const rest = rows.slice(1).join('\n');
            const prestige = /Престиж:\s*(\d+)/.exec(rest);
            const chain = /Цепочка:\s*([^\n]+)/.exec(rest);
            const effectAt = rest.search(/\*\*Effect:\*\*|\bEffect:/);
            const condition = rest.slice(0, effectAt >= 0 ? effectAt : rest.length);
            const effect = effectAt >= 0
                ? rest.slice(effectAt).replace(/^\*\*Effect:\*\*\s*|^Effect:\s*/, '').trim()
                : '';
            const requirement = condition.split('\n')
                .find(line => line.trim() && !/^(\*\*)?(Герб|Престиж|Цепочка)\s*[:.]/.test(line.trim()));
            out.push({
                id: head.toUpperCase().replace(/[^A-Z]+/g, '-').replace(/^-|-$/g, '') + '-' + card[1],
                position: card[1],
                realm: slug,
                deck: 'dd-' + slug,
                title: card[2].trim(),
                prestige: prestige ? Number(prestige[1]) : 0,
                chain: chain ? chain[1].trim() : '',
                requirement: requirement ? requirement.trim() : '',
                effect,
                text: rest.split('\n').map(l => l.trim()).filter(Boolean),
                source: rel + ' ' + card[1],
            });
        }
    }
    return out;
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
function realmIdOfName(name, realms) {
    // A slash names the same card across Realm identities, not a hyphenated aid
    // record. Keep Brandenburg/Prussia attached to Brandenburg's continuing
    // 1444 game; the 1618 side seats it as `brandenburg-prussia`. Likewise
    // Savoy/Piedmont.
    if (name.includes('/')) for (const part of name.split('/')) {
        const id = realmIdOfName(part.trim(), realms);
        if (realms.some(r => r.id === id)) return id;
    }
    const id = slug(name);
    const folded = slugFold(name);
    const exact = realms.find(r => r.id === id);
    if (exact) return exact.id;
    const named = REALM_ALIAS[id];
    if (named && realms.some(r => r.id === named)) return named;
    const byName = realms.find(r => slugFold(String(r.name).replace('*', '')) === folded);
    if (byName) return byName.id;
    // "Teutonic Order" is the card's name; the aid abbreviates it ("Teutonic
    // Ord."), and the file of the aid already carries that translation.
    // "Teutonic Order" the card name -> "Teutonic-Ord" the aid's print.
    const words = name.split(/\s+/);
    const abbreviated = slugFold(words[0]) + '-ord';
    const alias = REALM_ALIAS[abbreviated] || REALM_ALIAS[slugFold(name).split('-').slice(0, 2).join('-')];
    if (alias && realms.some(r => r.id === alias)) return alias;
    // A Realm the guide never names (Persia is not in the 1444 table): the card
    // still belongs to it, and the gap is printed by the data check, not hidden.
    return id;
}

/**
 * §16.5 Secondary Effects: the symbols along the bottom edge of an Event card,
 * left to right, in the order the Active Player resolves them. The transcription
 * prints them as one line, "Unrest/Rebellion; DNPR Expansion — зелёный,
 * фиолетовый; Character Mortality — квадрат", so the line is split on the printed
 * separators and each piece read for its name, its printed colours and the shape
 * of its mortality symbol.
 * @param {string} line the printed "Вторичные эффекты" note
 * @returns {{keys: string[], mortality: string, colours: string[], powerStruggleColour?: string}}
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
    const keys = [], order = [];
    const colours = [];
    let mortality = '', powerStruggleColour = '';
    for (const raw of String(line || '').split(/[;]/)) {
        const piece = raw.trim();
        if (!piece) continue;
        // "Character Mortality — квадрат" is a die shape, not a colour: it says
        // which characters the Event may sicken, and its shape is kept as printed.
        if (/character mortality/i.test(piece)) {
            order.push('mortality');
            mortality = (piece.split(/—|–/)[1] || '').trim().replace(/\.$/, '');
            continue;
        }
        if (/dnpr expansion/i.test(piece)) {
            if (!keys.includes('dnpr')) { keys.push('dnpr'); order.push('dnpr'); }
            for (const m of piece.matchAll(/зелёный|синий|фиолетовый|жёлтый|оранжевый|красный/gi)) {
                const id = COLOURS[m[0].toLowerCase()];
                if (id && !colours.includes(id)) colours.push(id);
            }
            continue;
        }
        // The name of a symbol is the printed name, matched without case.
        const name = piece.split(/—|–|\s+\(?значок/i)[0].trim().toLowerCase().replace(/\.$/, '');
        const key = NAMES[name];
        if (key && !keys.includes(key)) { keys.push(key); order.push(key); }
        if (key === 'powerStruggle') {
            const mark = /\(значок (белый|серый)\)/i.exec(piece);
            if (mark) powerStruggleColour = mark[1].toLowerCase() === 'белый' ? 'white' : 'gray';
        }
    }
    // DNPR colours and Power Struggle marks are different facts. An unmarked
    // transcription is not permission to infer the colour of its printed icon.
    return { keys, order, mortality, colours, ...(powerStruggleColour ? { powerStruggleColour } : {}) };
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
    const realName = raw => {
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
    return raw => {
        // "›Cusco/Inca" prints ONE Realm under both its names (the capital and
        // the empire): the sheet's own aid lists it as Inca, so either half names it.
        const halves = String(raw || '').split('/').map(part => part.trim()).filter(Boolean);
        if (halves.length > 1) {
            for (const part of halves) {
                const one = realName(part);
                if (one) return one;
            }
        }
        return realName(raw);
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
function scenarioFiles() {
    const base = fs.readdirSync(files('scenarios'))
        .filter(n => /^scenarios-(?:i-s1|ii-s2|iii-s3)-\d+\.md$/.test(n))
        .sort()
        .map(n => 'scenarios/' + n);
    const ddDir = files('dd');
    const dd = fs.existsSync(ddDir)
        ? fs.readdirSync(ddDir).filter(n => /^dd-s4-\d+\.md$/.test(n)).sort().map(n => 'dd/' + n)
        : [];
    return [...base, ...dd];
}

function parseCuria(all) {
    const out = [];
    for (const rel of scenarioFiles()) {
        const text = read(rel);
        const head = /^#\s+(S[1-4]-\d+):\s*(.+?)(?:\s+—\s+шаг\s+\S+)?$/m.exec(text);
        if (!head) continue;
        const named = realmNamer(all, head[1]);
        // "### Papal Curia", "### Papal Curia setup", "### Papal Curia (see …)" —
        // or Defying Destiny's "- **Papal Curia:** ›Aragon controls Cardinal #1…" bullet.
        const part = /###\s*Papal Curia[^\n]*\n+([^\n]+)/.exec(text)
            || /^-\s*\*\*Papal Curia[^*]*\*\*\s*([^\n]+)/im.exec(text);
        if (!part) continue;
        if (/not in play/i.test(part[1]) && !/#\d/.test(part[1])) continue;
        const line = part[1].trim().replace(/\([^)]*\)/g, '');
        // "the Roma [Cardinal]" (most books) or "the Rome C." (S2-05, as printed):
        // the Realm before it is the Roma Controller, never a numbered slot.
        const roma = /›([^,\n]+?)\s+controls\s+the\s+Rom[ae]\s*(?:\[Cardinal\]|Cardinal|C)\.?/i.exec(line);
        const cards = [];
        // One chunk per "›Name" mention, from it to the next "›" or line's end: every
        // #N inside a chunk is a slot of that one Realm, excluding explicit empty slots.
        const marks = [...line.matchAll(/›/g)].map(m => m.index);
        for (let i = 0; i < marks.length; i++) {
            const rawChunk = line.slice(marks[i] + 1, i + 1 < marks.length ? marks[i + 1] : line.length);
            const chunk = rawChunk.replace(/(?:\[Cardinal\]|Cardinal|C)\s*#\d+\s+is\s+empty/gi, '');
            const slots = [...chunk.matchAll(/#(\d+)/g)].map(m => Number(m[1]));
            if (!slots.length) continue;
            // The name is everything before the first printed Token in this chunk
            // ("[Cardinal]", "Cardinal" or the abbreviation "C"), "controls" included.
            const cut = /\[Cardinal\]|\bCardinal\b|\bC\b/.exec(chunk);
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
 * S2-01's shaded map and its Boards and Areas in play paragraph are recorded
 * in scenarios/scenarios-ii-s2-01.md. KARELIA/POMORYE and Northern & Central Asia
 * are closed; the Novgorod and Astrakhan Trade Nodes remain open.
 */
const SCENARIO_OVERRIDES = {
    'S2-07': {
        dynamicNprs: [
            { realm: 'ferrara', colour: 'green' },
            { realm: 'siena', colour: 'orange' },
            { realm: 'the-palatinate', colour: 'blue' },
            { realm: 'frankfurt', colour: 'pink' },
        ],
    },
    'S2-06': {
        dynamicNprs: [
            { realm: 'hungary', colour: 'green', includeVassals: true },
            { realm: 'mamluks', colour: 'orange' },
        ],
    },
    'S2-04': {
        dynamicNprs: [
            { realm: 'dnpr-united-states', colour: 'pink', provinces: ['VIRGINIA', 'NEW ENGLAND'], forced: true, capital: 'VIRGINIA' },
            { realm: 'netherlands', colour: 'orange', provinces: ['Amsterdam', 'Gent', 'Antwerpen', 'Brugge', 'Namur', 'Luxembourg', 'CAPE OF GOOD HOPE'], forced: true, capital: 'Amsterdam' },
            { realm: 'sweden', colour: 'blue', provinces: ['Stockholm', 'Lund', 'Gotland', 'Stralsund'], forced: true, capital: 'Stockholm' },
            { realm: 'dnpr-two-sicilies', colour: 'green', provinces: ['Napoli', 'Salerno', 'Bari', 'Palermo', 'Mesina'], forced: true, capital: 'Napoli' },
            { realm: 'savoy', colour: 'pink', provinces: ['Savoie', 'Piemonte', 'Sardenya', 'Milano', 'Cremona'], forced: true, capital: 'Savoie' },
        ],
    },
    'S2-02': {
        dynamicNprs: [
            { realm: 'hungary', colour: 'green' },
            { realm: 'denmark', colour: 'pink' },
            { realm: 'mamluks', colour: 'orange' },
        ],
    },
    'S1-06': {
        dynamicNprs: [
            { realm: 'france', colour: 'blue' },
        ],
    },
    'S1-05': {
        dynamicNprs: [
            { realm: 'hungary', colour: 'pink', provinces: ['Pozsony', 'Sopron', 'Zagreb', 'Rijeka'], capital: 'Pozsony' },
            { realm: 'dnpr-peru', colour: 'green', provinces: ['Cuzco', 'Quito', 'New Grenada', 'Charcas', 'Chile', 'La Plata'], capital: 'Cuzco' },
            { realm: 'dnpr-new-spain', colour: 'orange', provinces: ['Mexico', 'Central America', 'FLORIDA', 'ANTILLES'], capital: 'Mexico' },
        ],
    },
    'S1-04': {
        dynamicNprs: [
            { realm: 'portugal', colour: 'green', provinces: ['Lisboa', 'Porto', 'Beira', 'Ceuta', 'Madeira', 'Tangiers', 'ANGOLA', 'GOA', 'Malacca'], forced: true },
            { realm: 'venice', colour: 'blue' },
            { realm: 'denmark', colour: 'pink', provinces: ['Slesvig', 'Holstein'] },
            { realm: 'poland', colour: 'pink', provinces: ['Danzig', 'Kulm'], alternativeTo: 'denmark' },
        ],
    },
    'S1-03': {
        dynamicNprs: [
            { realm: 'austria', colour: 'blue' },
        ],
    },
    'S1-02': {
        dynamicNprs: [
            { realm: 'france', colour: 'blue', includeVassals: true },
            { realm: 'denmark', colour: 'pink', includeVassals: true },
        ],
    },
    'S1-01': {
        dynamicNprs: [
            { realm: 'portugal', colour: 'green', includeVassals: true },
            { realm: 'denmark', colour: 'pink', includeVassals: true },
        ],
    },
    'S2-01': {
        offLimitsAreas: [
            'KARELIA', 'POMORYE', 'NOVGOROD', 'MOSCOW & RYAZAN', 'CENTRAL RUSSIA', 'VOLOGDA', 'PERM', 'KAZAN', 'SARATOV', 'ASTRAKHAN',
            'URAL', 'WEST SIBERIA', 'EAST SIBERIA', 'OKHOTSK', 'VOLGA', 'TYUMEN', 'OIRAT', 'NOGAI',
            'KAZAKHSTAN', 'CHAGATAI', 'MONGOLIA', 'MANCHU', 'FURDAN',
        ],
        missions: {
            // "›Poland, instead of their native Mission 3A, has the generic Mission
            // 2F" — 3A is POLAND-r01c07 ("Break the Rus", requiring Provinces
            // adjacent to MOSCOW & RYAZAN, off-limits above). Generic 2F is
            // GENERIC-r02c08 ("Marching On", cards/missions-generic.md). The
            // Secondary Realms sheet is not a deck of any scenario's text, so it
            // is not used here.
            substitutions: [
                { realm: 'poland', remove: 'POLAND-r01c07', add: 'GENERIC-r02c08' },
            ],
        },
        // "If you want to start with DNPRs on the map board, we suggest using
        // ›Denmark (pink), ›Portugal (green), and ›Mamluks (orange)." The colour is
        // printed beside the Realm by ITSELF — the map board does not carry the
        // colour table — so the Scenario's own line is the source of it, and the
        // Event symbols (`effects.colours`) name the same palette.
        dynamicNprs: [
            { realm: 'denmark', colour: 'pink' },
            { realm: 'portugal', colour: 'green' },
            { realm: 'mamluks', colour: 'orange' },
        ],
        // "1st Player Round 1: ›Ottomans" — read from the Key Information below.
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
    'S3-01': {
        dynamicNprs: [
            { realm: 'england', colour: 'pink', capital: 'London', provinces: ['London'] },
            { realm: 'france', colour: 'blue', capital: 'Paris', provinces: ['Paris'] },
            { realm: 'castile', colour: 'orange', capital: 'Madrid', provinces: ['Madrid'] },
        ],
    },
    'S3-02': {
        dynamicNprs: [
            { realm: 'austria', colour: 'pink', markCoreProvinces: true },
        ],
    },
    'S3-03': {
        // Printed 007-2 erratum lists Kazan under PolandBot; Russia holds Kazan in 1618.
        excludeSetupAreas: { 'polish-lithuania': ['KAZAN'] },
    },
    'S3-04': {
        offLimitsAreas: [
            'KARELIA', 'POMORYE', 'NOVGOROD', 'MOSCOW & RYAZAN', 'CENTRAL RUSSIA', 'VOLOGDA', 'PERM', 'KAZAN', 'SARATOV', 'ASTRAKHAN',
            'URAL', 'WEST SIBERIA', 'EAST SIBERIA', 'OKHOTSK', 'VOLGA', 'TYUMEN', 'OIRAT', 'NOGAI',
            'KAZAKHSTAN', 'CHAGATAI', 'MONGOLIA', 'MANCHU', 'FURDAN',
        ],
        dynamicNprs: [
            { realm: 'austria', colour: 'green' },
            { realm: 'lithuania', colour: 'pink' },
        ],
        powerStruggles: ['Thirty Years’ War', 'War of Spanish Succession', 'Seven Years’ War'],
        // Printed PDF misprints 112-1 (Xystus IV) on Portugal's "The Duke of Coimbra"; Afonso V is 110-1.
        rulerEvents: { portugal: '110-1' },
    },
    'S3-05': {
        dynamicNprs: [
            { realm: 'quillacos', colour: 'pink', area: 'QUITO' },
            { realm: 'charcas', colour: 'orange', area: 'CHARCAS' },
            { realm: 'mapuche', colour: 'blue', area: 'CHILE' },
            { realm: 'portugal', colour: 'green', markCoreProvinces: true },
        ],
    },
    'S3-06': {
        dynamicNprs: [
            { realm: 'austria', colour: 'blue' },
            { realm: 'ottomans', colour: 'green' },
            { realm: 'denmark', colour: 'pink', includeVassals: true },
        ],
        missions: {
            substitutions: [{ realm: 'sweden', remove: 'KALMAR-UNION-r01c10', add: 'GENERIC-r04c01' }],
        },
    },
    'S3-07': {
        dynamicNprs: [
            { realm: 'austria', colour: 'blue', markCoreProvinces: true },
        ],
    },
    'S3-08': {
        powerStruggles: ['Thirty Years’ War', 'Great Northern War', 'The Italian Wars'],
    },
    'S4-01': {
        rulerEvents: { lithuania: '107-1' },
        dynamicNprs: [
            { realm: 'france', colour: 'blue', includeVassals: true },
            { realm: 'denmark', colour: 'pink', includeVassals: true },
            { realm: 'castile', colour: 'orange', includeVassals: true },
            { realm: 'austria', colour: 'orange', includeVassals: true },
            { realm: 'ottomans', colour: 'green', includeVassals: true },
        ],
        powerStruggles: ['Defying Destiny', 'Lord of the Pontic Steppes'],
        // Default Age III/IV pick the non-Russia DD cards (359B/374B/453B/458B);
        // swap to 305-1/305-2/405-1/405-2 in EURules when Novgorod forms Russia (229-2).
        eventDecks: [
            { age: 1, optional: false,
                first: ['11A-4', '12A-2', '13A-3', '14A-1', '156B', '164B', '165B', '168B', '118-1', '121-1', '124-1', '125-1', '129-1', '130-1'],
                second: ['11A-3', '12A-1', '13A-1', '14A-3', '155B', '159B', '160B', '169B', '118-2', '121-2', '124-2', '125-2', '129-2', '130-2'] },
            { age: 2, optional: false,
                first: ['21A-3', '22A-1', '23A-1', '24A-1', '255B', '267B', '272B', '274B', '218-1', '221-1', '224-1', '225-1', '229-1', '230-1'],
                second: ['21A-2', '22A-2', '23A-3', '24A-4', '262B', '263B', '269B', '271B', '218-2', '221-2', '224-2', '225-2', '229-2', '230-2'] },
            { age: 3, optional: false,
                first: ['31A-2', '32A-2', '33A-2', '34A-3', '367B', '368B', '369B', '370B', '318-1', '321-1', '324-1', '325-1', '330-1', '359B'],
                second: ['31A-3', '32A-3', '33A-3', '34A-4', '365B', '366B', '372B', '373B', '318-2', '321-2', '324-2', '325-2', '330-2', '374B'] },
            { age: 4, optional: false,
                first: ['41A-3', '42A-1', '43A-3', '44A-3', '455B', '459B', '460B', '462B', '418-1', '421-1', '424-1', '425-1', '430-1', '453B'],
                second: ['41A-2', '42A-3', '43A-2', '44A-1', '461B', '466B', '467B', '468B', '418-2', '421-2', '424-2', '425-2', '430-2', '458B'] },
        ],
    },
    'S4-02': {
        dynamicNprs: [
            { realm: 'france', colour: 'blue', includeVassals: true },
            { realm: 'england', colour: 'orange', includeVassals: true },
            { realm: 'denmark', colour: 'pink', includeVassals: true },
        ],
        powerStruggles: ['Seven Years’ War', 'Distant Trade'],
    },
    'S4-03': {
        dynamicNprs: [
            { realm: 'lithuania', colour: 'pink', includeVassals: true },
            { realm: 'hungary', colour: 'green', includeVassals: true },
            { realm: 'muscovy', colour: 'orange', includeVassals: true },
        ],
        excludeSetupInfluence: { mamluks: ['TRIPOLITANIA'] },
        powerStruggles: ['Lord of the Pontic Steppes', 'Silk Route Rivalry'],
    },
    'S4-04': {
        rounds: 6,
        tradeDeck: { dagger: true, star: true },
        dynamicNprs: [
            { realm: 'france', colour: 'blue', includeVassals: true, markCoreProvinces: true },
            { realm: 'austria', colour: 'pink', includeVassals: true, markCoreProvinces: true },
            { realm: 'aragon', colour: 'orange', includeVassals: true, markCoreProvinces: true },
            { realm: 'ottomans', colour: 'green', includeVassals: true, markCoreProvinces: true },
        ],
        powerStruggles: ['Defying Destiny'],
    },
    'S4-05': {
        tradeDeck: { dagger: true, star: true },
        dynamicNprs: [
            { realm: 'france', colour: 'blue', includeVassals: true, markCoreProvinces: true },
            { realm: 'austria', colour: 'green', includeVassals: true, markCoreProvinces: true },
            { realm: 'denmark', colour: 'pink', includeVassals: true, markCoreProvinces: true },
        ],
        powerStruggles: ['Defying Destiny'],
    },
    'S4-06': {
        powerStruggles: ['Barbary Pirate Menace', 'Distant Trade'],
    },
    'S4-07': {
        rulerEvents: { aragon: '221-1', ottomans: '206-1', castile: '202-1', mamluks: '251B' },
        // S4-07 uses the 1618 board where 1444's Qusantinah is printed as Kabylia.
        renameSetupProvinces: { mamluks: { Qusantinah: 'Kabylia' } },
        dynamicNprs: [
            { realm: 'france', colour: 'blue' },
            { realm: 'austria', colour: 'pink' },
            { realm: 'persia', colour: 'green' },
        ],
    },
    'S4-08': {
        tradeDeck: { dagger: true, star: false },
        dynamicNprs: [
            { realm: 'poland', colour: 'pink', includeVassals: true },
            { realm: 'tunis', colour: 'orange', includeVassals: true },
        ],
    },
    'S4-09': {
        dynamicNprs: [
            { realm: 'denmark', colour: 'pink', includeVassals: true },
            { realm: 'england', colour: 'orange' },
            { realm: 'castile', colour: 'green' },
        ],
    },
    'S4-10': {
        dynamicNprs: [
            { realm: 'sweden', colour: 'blue' },
            { realm: 'austria', colour: 'pink' },
            { realm: 'muscovy', colour: 'orange', includeVassals: true },
        ],
    },
};


// ---------------------------------------------------------------------------
//  1618 starting positions
// ---------------------------------------------------------------------------
// The 1618 Setup Cards (001-2 … 018-2) are read from their printed sheet
// (`cards/setup-1618-*.md`, see parseSetupCards1618). A Scenario's own
// "Player Realm Setups" table still overrides a card for that Scenario, and a
// Realm with neither stays unplayable in 1618: a mat is never assembled from a
// guess.

/** "Wien (L)" -> { name: 'Wien', large: true } */
function setupTown(text) {
    const large = /\(L(?:[,)]|\s)/.test(text), unrest = /\([^)]*\bu\b/.test(text);
    return { name: String(text).replace(/\s*\([^)]*\)\s*/g, '').trim(), large, unrest };
}

/** One 1618 card record of a Realm: the same fields a 1444 setup card has. */
function card1618(realmId, card, source) {
    // "All Provinces in X" is a whole Area the Realm holds, not a Town: it goes to
    // `areas` the way `parseSetupCard` writes it, so a reader of a mat never has
    // to tell a Town from a bare `{area}` entry in the same list.
    const provinces = (card.provinces || []).map(raw => {
        const [name, mark = ''] = String(raw).split('\u0000');
        return { name, large: mark.includes('L'), ...(mark.includes('U') ? { unrest: true } : {}) };
    })
        .concat((card.extra || []).map(setupTown));
    const areas = (card.areas || []).slice();
    const distant = (card.distant || []).map(setupTown);
    return {
        id: realmId,
        name: card.name || realmId,
        card: card.card,
        capital: card.capital || null, cores: card.cores || [],
        set: '1618',
        religion: card.religion || '',
        provinces,
        distantProvinces: distant,
        // The Areas the card names whole ("All Provinces in Moscow & Ryazan").
        areas,
        provinceChoice: Boolean(card.provinceChoice),
        // A choice is a list of pairs of `{name, large}` Provinces, the same shape
        // `parseSetupCard` prints, so every reader of a mat reads one shape.
        ...(card.provinceChoice ? {
            provinceOptions: (card.provinceOptions || []).map(pair => pair.map(name => ({ name, large: false }))),
        } : {}),
        vassals: (card.vassals || []).map(raw => {
            const [name, mark = ''] = String(raw).split('\u0000');
            return { name, large: mark.includes('L'), ...(mark.includes('U') ? { unrest: true } : {}) };
        }),
        influence: (card.influence || []).map(([area, value]) => ({ area, value })),
        imperialInfluence: (card.imperialInfluence || []).map(([area, value]) => ({ area, value })),
        relations: card.relations || '',
        merchants: (card.merchants || []).slice(),
        // The Military line of a setup card is one entry per place, where each
        // entry may hold several Units or Fleets: the 1444 parser reads that
        // shape, so the 1618 one is written into it rather than a second one.
        military: (card.military || []).filter(([where]) => where)
            .map(([where, what]) => ({ where, what })),
        colonists: card.colonists || 0,
        // The rulers of a 1618 card are printed on the cards themselves, not in
        // the Scenario tables: a mat without one opens as an interregnum, and no
        // name or skill is invented here.
        ruler: { interregnum: true, name: null, abilities: null },
        source,
    };
}

/**
 * A "Player Realm Setups" table (S3-08 prints one for its six Realms, and it
 * overrides the generic setup cards: "Realm setups differ significantly from the
 * Setup Cards"). Each row is `| ›Realm (Setup Card NNN-2) | t: …; v: … | Influence |
 * State Religion: … | Merchants | Military |`, and every cell is read as the page
 * prints it — nothing is filled in from the 1444 card the row names.
 * @returns {Record<string, any>} realmId -> the card, in `card1618`'s shape
 */
function realmSetupTable(text, named, edition = '1618', cards = new Map()) {
    const out = {};
    // A row may print its Realm with the › markup or as a bare name (S3-02 seats
    // its two Bots as plain "FranceBot" / "SpainBot": the booklet's own note says
    // Bot rows carry no ›).
    const rows = text.split('\n').filter(line => /^\|\s*›?[A-Za-zÀ-ÿ]/.test(line) && line.split('|').length >= 7);
    for (const line of rows) {
        const cells = line.split('|').slice(1, -1).map(c => c.replace(/\*\*/g, '').trim());
        // The row prints "(Setup Card 004-2)" on some cards and "(Setup card 008-2)"
        // on others, and Aragon's row carries its own parenthetical first.
        const head = /^›?(.+?)\s*(?:\(Setup card ([^)]+)\))?$/i.exec(
            cells[0].replace(/\s*\((?!Setup card)[^)]*\)/gi, ''));
        if (!head) continue;
        // "FranceBot" and "SpainBot" are the printed names of those seats: the
        // "Bot" suffix names the deck that plays them, not another Realm.
        const printedName = head[1].trim().replace(/\s*Bot$/i, '');
        const id = named(printedName);
        if (!id) continue;
        // "same setup as in S3-01" is a POINTER, not a card: the row carries no
        // Provinces of its own, so the Realm keeps the card printed elsewhere.
        if (/same setup as in/i.test(cells[1] || '')) continue;
        const card = { card: (head[2] || '').trim(), name: head[1].trim(), provinces: [], extra: [],
            areas: [], vassals: [], influence: [], imperialInfluence: [], relations: '',
            merchants: [], military: [], provinceChoice: false, set: edition };
        // Book IV (Defying Destiny) tables print Setup Card as its own second
        // column ("| Realm | Setup Card | Provinces | …"), unlike Books I–III.
        const hasCardCol = !card.card && cells.length >= 7
            && /^(?:\d{3}-\d[a-z]?(?:\s*\([^)]*\))?|\(as printed[^)]*\)|none|-)$/i.test(cells[1] || '');
        const cardIdMatch = hasCardCol && /^(\d{3}-\d[a-z]?)/i.exec(cells[1] || '');
        if (cardIdMatch) card.card = cardIdMatch[1].trim();
        const provIdx = hasCardCol ? 2 : 1;
        const restStart = provIdx + 1;
        if (/same setup as in/i.test(cells[provIdx] || '')) continue;
        // Provinces: "t: All in Austria, Tirol, Bohemia, Royal Hungary, plus Sundgau"
        // and "v: Holstein". A trailing "(L)" marks a Large Town; "(u)" a Religion
        // token, which is not a Province of this list.
        const capital = /<u>([^<]+)<\/u>/.exec(cells[provIdx] || '');
        card.capital = capital ? capital[1] : null;
        const provCell = cleanCell(cells[provIdx] || '').replace(/<\/?u>/g, '');
        // "Choose between: Amsterdam and Zeeland, or Vlaanderen and Gent" is the
        // printed province CHOICE of the setup card, not a list of Towns.
        const choose = /Choose between:\s*([^;|]*)/i.exec(provCell);
        const townsPart = choose ? null : /t:\s*([^;|]*)/.exec(provCell.split(/Distant\s+t:/i)[0]);
        if (townsPart) {
            // "All Provinces in Austria, Tirol, Castile, Leon, Aragon, Andalucia, and
            // Sicily, plus: Krain, Sundgau" — the whole phrase is AREAS: every name
            // after "in" and before "plus" is one, and the names after "plus"
            // are individual Towns OR Areas, told apart by the map below.
            const parts = String(townsPart[1]).split(/\bplus:?\s+/i);
            const areaPhrase = /All\s+(?:in\s+)?(?:Provinces?\s+)?in\s+(.+)$/i.exec(parts[0]);
            if (areaPhrase) {
                for (const name of splitNames(areaPhrase[1].replace(/\bAreas?\b/g, '').replace(/\band\b/gi, ','))) {
                    const key = EUGeographyNames(name);
                    if (key) card.areas.push(key);
                }
                parts[0] = '';
            }
            for (const raw of splitNames(parts.join(', '))) {
                const large = /\(L\b/i.test(raw);
                const unrest = /\b(?:u)\b|\(u\)/i.test((raw.match(/\(([^)]*)\)/) || ['', ''])[1]);
                // "(u)" marks unrest, "(L)" Large, "(Battleground)" S4-05 Bohemia.
                const clean = raw.replace(/\s*\((?:L|u|Battleground)(?:,\s*(?:L|u|Battleground))*\)\s*/gi, ' ')
                    .replace(/^plus\s+/i, '').replace(/^and\s+/i, '')
                    .replace(/\s+/g, ' ').trim();
                if (!clean) continue;
                // "Bohemia", "Royal Hungary": the card names an AREA here, because
                // the map prints no Town of that name. A name that IS a Province
                // (Tirol, Sundgau) stays a Province — the map's own answer decides.
                // "Cusco" on S3-05's card is the map's `Cuzco`: the alias list
                // decides, so the data holds the spelling every reader resolves.
                const canon = PROVINCE_CANON.get(clean.toUpperCase())
                    || PROVINCE_CANON.get(clean.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, ' ').trim().toUpperCase())
                    || clean;
                if (!PROVINCE_KEYS.has(canon.toUpperCase()) && EUGeographyNames(clean)) {
                    card.areas.push(EUGeographyNames(clean));
                } else {
                    const mark = (large ? 'L' : '') + (unrest ? 'U' : '');
                    card.provinces.push(mark ? canon + '\u0000' + mark : canon);
                }
            }
        }
        const distantPart = /Distant\s+t:\s*([^;|]*)/i.exec(provCell);
        card.distant = distantPart ? splitNames(distantPart[1]).map(raw => raw.replace(/\(L,\s*u\)/g, '(L)').replace(/\s*\(u\)/g, '')) : [];
        const vassalMatches = [...provCell.matchAll(/(?:Distant\s+)?\bv:\s*([^;|]*)/gi)];
        for (const vassalPart of vassalMatches) {
            for (const raw of splitNames(vassalPart[1])) {
                // "v: Karaman (2), Kurdistan (1)" on S2-01's Ottomans row is the
                // printed Influence line of card 006-1, not a list of vassal Towns:
                // a number in parentheses names an Area to place Influence in.
                const pair = /^(.+?)\s*\((\d+)\)$/.exec(raw.trim());
                if (pair && EUGeographyNames(pair[1].trim())) {
                    card.influence.push([EUGeographyNames(pair[1].trim()), Number(pair[2])]);
                    continue;
                }
                const vassalLarge = /\(L\)/i.test(raw);
                const vassalUnrest = /\(u\)/i.test(raw);
                const clean = raw.replace(/\s*\((?:L|u)\)\s*/gi, ' ').replace(/\s+/g, ' ').trim();
                const canon = PROVINCE_CANON.get(clean.toUpperCase())
                    || PROVINCE_CANON.get(clean.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, ' ').trim().toUpperCase())
                    || clean;
                const mark = (vassalLarge ? 'L' : '') + (vassalUnrest ? 'U' : '');
                // A vassal Town prints its size/unrest exactly like an owned one.
                if (canon) card.vassals.push(mark ? canon + '\u0000' + mark : canon);
            }
        }
        // The columns a table prints after the Provinces are read by WHAT they
        // hold, not by their position: S2-01's Ottomans row has no Influence cell
        // of its own (the printed card 006-1 carries that line) and its Z/A/M/G
        // column therefore sits where the other rows keep Influence. A cell is
        // classified once, and each kind is read by its own rule.
        // `[Trade Node]` and `[Influence]` are printed ICONS, not notes: only the
        // transcription's own `[sic; …]` notes are dropped before classifying.
        const rest = cells.slice(restStart).map(cell => String(cell).replace(/\s*\[sic[^\]]*\]/gi, ''));
        // "Portugal (1) [зачёркнуто в издании — см. примечание]" strikes the whole
        // ENTRY, not just its note: the bracket is a claim about the row, so the
        // name and number before it are what the Scenario does NOT give.
        const rest2 = rest.map(cell => cell.replace(/([^,;]+?)\s*\[зачёркнуто[^\]]*\]/gi, ''));

        const isReligion = cell => /State Religion:/i.test(cell);
        const isMilitary = cell => /\((?:(?:Army|Fleet)\b|(?:\d+ )?(?:L\.|H\.|Light|Heavy|Galley|Infantry|Cavalry|Artillery))/i.test(cell);
        const isMerchants = cell => /\[Trade Node\]|\bN\s*$|\bN\s*,/.test(cell) && !/State Religion:/i.test(cell);
        // Influence is the only kind printed as "NAME (number)" areas with no
        // Army behind them; a cell with neither a label nor a Trade Node is it.
        const isInfluence = cell => (pairsOf(cell).length > 0 || /Imperial\s*(?:\[Influence\]|Influence|I):/i.test(cell)) && !isReligion(cell) && !isMilitary(cell);
        const infCells = rest2.filter(isInfluence);
        for (const cell of infCells) {
            const imperial = /Imperial\s*(?:\[Influence\]|Influence|I):\s*(.*)$/i.exec(cell);
            const plainInf = imperial ? cell.slice(0, imperial.index) : cell;
            for (const [area, value] of pairsOf(plainInf)) card.influence.push([area, value]);
            if (imperial) for (const [area, value] of pairsOf(imperial[1])) card.imperialInfluence.push([area, value]);
        }
        // Z/A/M/G: State Religion, Alliances, Royal Marriages, Claims, Government Form.
        const relCell = rest2.filter(c => !isMilitary(c) && !isMerchants(c) && !isInfluence(c)).join('; ');
        const religion = /State Religion:\s*([^;]+)/i.exec(relCell);
        if (religion) card.religion = normalizeReligion(religion[1]);
        const govForm = /Government Form:\s*([^;]+)/i.exec(relCell);
        if (govForm) card.governmentForm = govForm[1].trim();
        // Long icon labels and the short table labels carry identical tokens.
        // DD tables spell out "Guarantee:" / "Alliance:" / "Royal Marriage:" / "Claim:".
        const relationText = relCell.replace(/\bA(?=\s*[:+])/g, '[Alliance]')
            .replace(/\bM(?=\s*[:+])/g, '[Royal Marriage]').replace(/\bG:/g, '[Claim]:')
            .replace(/\bGuarantees?:/gi, '[Claim]:').replace(/\bAlliances?:/gi, '[Alliance]:')
            .replace(/\bRoyal Marriages?:/gi, '[Royal Marriage]:').replace(/\bClaims?:/gi, '[Claim]:');
        const groups = relationText.match(/(?:\[(?:Alliance|Royal Marriage|Claim)\]\s*\+\s*)?\[(?:Alliance|Royal Marriage|Claim)\]:\s*[^;]*/g) || [];
        card.relations = groups.map(g => g.replace(/\s*[–—]\s*permanent/i, '')).join('; ');
        const core = /(?:\bF|\[Core(?: tokens?)?\]):\s*([^;]+)/.exec(relCell);
        card.cores = core ? splitNames(core[1]).map(EUGeographyNames).filter(Boolean) : [];
        const colonists = /(?:<|\[Colonists\]):\s*(\d+)/.exec(relCell);
        card.colonists = colonists ? Number(colonists[1]) : 0;
        if (/Emperor of HRE/i.test(relCell)) card.relations += '; Emperor of HRE; ';
        // Merchants: "Wien [Trade Node], Saxony [Trade Node]" or "Black Sea N".
        for (const cell of rest2.filter(isMerchants)) {
            for (const raw of splitNames(cell)) {
                // "Black Sea N" is the printed short tail of "Black Sea [Trade
                // Node]": the setup cards write the node, the tables write "N".
                const name = raw.replace(/\s*\[Trade Node\]/gi, '').replace(/\s+N$/, '').trim();
                if (name) card.merchants.push(name);
            }
        }
        // Military: "Austria (Army 1: 2 Infantry, 1 Cavalry, 1 Artillery), Baltic Sea (2 L. Ships)".
        for (const cell of rest2.filter(isMilitary)) {
            for (const piece of splitParens(cell)) {
                const m = /^(.+?)\s*\((.+)\)$/.exec(piece.trim());
                if (!m) {
                    // S4-03 Mamluks/Ottomans print ", Fleet: 2 Galleys" after a sea zone's parens.
                    if (/^Fleet:\s*/i.test(piece.trim()) && card.military.length
                        && /Ship|Galley/i.test(card.military[card.military.length - 1][1])) {
                        card.military[card.military.length - 1][1] += ', ' + piece.trim();
                    }
                    continue;
                }
                // "FranceBot (Army 1: 7 Infantry)" names the SEAT, not a place on
                // the board: the booklet's Bot rows put the deck's name where a
                // player's row puts its Realm, and pieces stand on the Towns.
                if (/Bot$/i.test(m[1].trim())) continue;
                const whereRaw = m[1].replace(/\s*\[[^\]]*\]/g, '').replace(/:+$/, '').trim();
                // "Cusco (Army 1: …)" on S3-05's card names the map's `Cuzco`.
                const whereCanon = PROVINCE_CANON.get(whereRaw.toUpperCase()) || whereRaw;
                card.military.push([whereCanon, m[2].trim()]);
            }
        }
        if (choose) {
            const options = choose[1].split(/,\s*or\s+/i).map(option => splitNames(
                option.replace(/^or\s+/i, '').replace(/\s+and\s+/gi, ', ')));
            card.provinceOptions = options.filter(o => o.length);
            card.provinceChoice = true;
            // The printed card the row names is the statement of its own Provinces:
            // S3-01 writes "Vlaanderen" for the Low Countries pair where card 011-1
            // prints Brugge, and the map has no Province of the first name — so the
            // pairs come from the card, and the table only says there is a choice.
            const ownCard = cards.get(id);
            const printedPairs = ownCard && ownCard.provinceOptions;
            if (printedPairs && printedPairs.length) card.provinceOptions = printedPairs.map(pair => pair.map(p => p.name));
        }
        // A table row that NAMES a printed Setup Card and prints fewer columns
        // than that card (S2-07's AustriaBot row gives no Military and no
        // Merchants; S2-01's Ottomans row folds Influence into the Province cell)
        // states the card, it does not replace it: the columns the row does print
        // win, and a column it leaves empty keeps the card's own.
        const printed = cards.get(id);
        if (printed && head[2]) {
            // The printed card is a LATER, finished shape (`{area, value}`,
            // `{where, what}`); the table still holds raw pairs, so each field is
            // copied back into the raw shape the table itself prints.
            if (!card.influence.length) {
                card.influence = (printed.influence || []).map(i => [i.area, i.value]);
            }
            if (!card.imperialInfluence.length) {
                card.imperialInfluence = (printed.imperialInfluence || []).map(i => [i.area, i.value]);
            }
            if (!card.military.length) {
                card.military = (printed.military || []).map(m => [m.where, m.what]);
            }
            if (!card.merchants.length) card.merchants = (printed.merchants || []).slice();
            if (!card.relations) card.relations = printed.relations || '';
            if (!card.religion && printed.religion) card.religion = printed.religion;
            // An explicitly empty Vassal column is not filled from another scenario.
            if (!card.provinces.length && !card.areas.length && !card.provinceChoice) {
                card.provinces = (printed.provinces || []).map(p => p.name + (p.large ? '\u0000L' : ''));
                card.areas = structuredClone(printed.areas || []);
            }
        }
        out[id] = card;
    }
    return out;
}

/**
 * The map's own Area name for a printed one ("Westph." -> WESTPHALIA). The list is
 * the 1444 Areas the map prints, and the aliases are the geography book's.
 */
function EUGeographyNames(raw) {
    const key = String(raw || '').trim().toUpperCase()
        .replace(/\s+/g, ' ').replace(/[.]$/, '');
    if (!key) return null;
    if (key === 'BRITTANY & NORMANDIE') return 'BRITTANY & NORMANDY';
    if (AREA_KEYS.has(key)) return AREA_KEYS.get(key);
    // "Westph." and "Bav. & Swab.": the printed word is cut short, so each word of
    // it must begin a word of exactly one Area's name.
    const words = key.split(' ');
    const fits = [...new Set(AREA_KEYS.values())].filter(name => {
        const full = name.split(' ');
        return full.length === words.length
            && words.every((w, i) => w && full[i].startsWith(w.replace(/\.$/, '')));
    });
    return fits.length === 1 ? fits[0] : null;
}

/** The printed Province names of the 1444 board, upper-cased. */
let PROVINCE_KEYS = new Set();
/** Printed Town name -> the spelling the map uses ("Cusco" is "Cuzco" there). */
let PROVINCE_CANON = new Map();
/** The printed Area names of the 1444 board, with the geography aliases. */
let AREA_KEYS = new Map();
function loadAreaKeys() {
    const book = buildGeography(ROOT);
    PROVINCE_KEYS = new Set(Object.keys(book.years[1444].provinces || {}).map(n => n.toUpperCase()));
    // A Scenario card may spell a Town the way its own page does: S3-05's
    // "Cusco/Inca" prints `Cusco` where the map prints `Cuzco`. The geography
    // book's own alias list is the only authority for that, so it is applied —
    // not guessed from a fuzzy match.
    PROVINCE_CANON = new Map();
    for (const name of Object.keys(book.years[1444].provinces || {})) {
        const key = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, ' ').trim().toUpperCase();
        if (!PROVINCE_CANON.has(key)) PROVINCE_CANON.set(key, name);
    }
    for (const [alias, target] of Object.entries(book.provinceAliases || {})) {
        PROVINCE_CANON.set(String(alias).toUpperCase(), target);
        PROVINCE_CANON.set(String(alias).replace(/\s+/g, '-').toUpperCase(), target);
    }
    const map = new Map();
    for (const area of book.years[1444].areas) map.set(String(area.name).toUpperCase(), area.name);
    for (const [alias, target] of Object.entries(book.areaAliases || {})) {
        if (map.has(String(target).toUpperCase())) map.set(String(alias).toUpperCase(), target);
    }
    // The page abbreviates at the head of a word ("Westph.", "Bav. & Swab."):
    // a unique prefix of one Area name is that Area.
    AREA_KEYS = map;
    return map;
}

/** Split a printed list at commas that are not inside parentheses. */
function splitParens(text) {
    const out = [];
    let depth = 0, cur = '';
    for (const ch of String(text || '')) {
        if (ch === '(') depth++;
        if (ch === ')') depth = Math.max(0, depth - 1);
        if (ch === ',' && depth === 0) { out.push(cur); cur = ''; continue; }
        cur += ch;
    }
    if (cur.trim()) out.push(cur);
    return out.map(x => x.trim()).filter(Boolean);
}

/** Split a printed list of names at top-level commas, dropping "plus". */
function splitNames(text) {
    return splitParens(String(text || '').replace(/\s+plus\s+/gi, ', '))
        .map(x => x.trim()).filter(Boolean);
}

/**
 * Drop the transcription's own bracketed notes from a cell: "[sic; см. примечание]"
 * and "[как напечатано]". They are notes ABOUT the page, never part of a name.
 */
function cleanCell(text) {
    return String(text || '').replace(/\s*\[[^\]]*\]/g, '');
}

/**
 * "Jutland (1), Westphalia(1)" -> [["JUTLAND", 1], ["WESTPHALIA", 1]], with the
 * Area resolved by the map so a short print ("Westph.") still names its Area.
 */
function pairsOf(text) {
    const out = [];
    for (const m of String(text).matchAll(/([^,;:()]+)\s*\((\d+)\)/g)) {
        const area = EUGeographyNames(m[1]);
        if (area) out.push([area, Number(m[2])]);
    }
    return out;
}

/**
 * A 1444 setup card built from a Scenario's "Player Realm Setups" table (S3-07).
 * The shape is the one a printed 1444 card has, so every reader of a mat takes it
 * without a second code path.
 */
function card1444FromTable(realmId, card, source) {
    // The shape of `parseSetupCard`: `provinces` are the printed Towns (a large one
    // keeps its `large`), and an "All in AREA" row is written into `areas` — the
    // same split every reader of a mat already makes.
    return {
        card: card.card,
        capital: card.capital || null, cores: card.cores || [],
        // The towns the row prints, each with the `(L)` the row marks.
        provinces: (card.provinces || []).map(raw => {
            const [name, mark = ''] = String(raw).split('\u0000');
            return { name, large: mark.includes('L'), ...(mark.includes('U') ? { unrest: true } : {}) };
        }),
        provinceChoice: Boolean(card.provinceChoice),
        // A choice is a list of pairs of `{name, large}` Provinces: the same shape
        // `parseSetupCard` prints, so every reader of a mat reads one shape.
        ...(card.provinceChoice ? {
            provinceOptions: (card.provinceOptions || []).map(pair => pair.map(name => ({ name, large: false }))),
        } : {}),
        vassals: (card.vassals || []).map(raw => {
            const [name, mark = ''] = String(raw).split('\u0000');
            return { name, large: mark.includes('L'), ...(mark.includes('U') ? { unrest: true } : {}) };
        }),
        distantProvinces: (card.distant || []).map(setupTown),
        influence: (card.influence || []).map(([area, value]) => ({ area, value })),
        imperialInfluence: (card.imperialInfluence || []).map(([area, value]) => ({ area, value })),
        relations: card.relations || '',
        merchants: (card.merchants || []).slice(),
        military: (card.military || []).map(([where, what]) => ({ where, what })),
        colonists: card.colonists || 0,
        ruler: { interregnum: true, name: null, abilities: null },
        religion: card.religion || '',
        ...(card.governmentForm ? { governmentForm: card.governmentForm } : {}),
        // "t: All in Austria, …" is a whole Area the Realm holds, not a list of
        // Town names — kept apart so no reader has to guess which is which.
        areas: (card.areas || []).slice(),
        source,
    };
}

/**
 * The printed 1618 Setup Cards (`cards/setup-1618-*.md`, read off
 * `EU4/cards/setup-cards-1618-sheet.png`): `## NNN-2 Name 1618` sections in the
 * same field shape as the 1444 sheet, plus the lines only the 1618 cards print —
 * "All in AREA, …, plus Town", "[Vassal token]:", "Distant [Vassal token]:",
 * "Ideas:", "Truce:", "(perm.)" Alliances, the Emperor's printed Authority and a
 * Regent's restriction. Returns realmId -> card in `card1618`'s shape.
 * @returns {Map<string, any>}
 */
function parseSetupCards1618() {
    const out = new Map();
    const list = fs.readdirSync(files('cards')).filter(n => /^setup-1618-.*\.md$/.test(n)).sort();
    const nameAlias = {
        'spain-i': 'castile', 'spain-ii': 'aragon', 'ottomans-i': 'ottomans', 'ottomans-ii': 'mamluks',
        'polish-lithuanian-commonwealth': 'polish-lithuania',
    };
    for (const name0 of list) {
        const file = 'cards/' + name0;
        const text = read(file);
        for (const part of text.split(/\n## /).slice(1)) {
            const [head, ...rest] = part.split('\n');
            const m = /^(\d{3}-\d)\s+(.+?)\s+1618$/.exec(head.trim());
            if (!m) continue;
            const printedName = m[2].trim();
            // "Spain I (Castile)" is the Realm the book calls Castile elsewhere.
            const rawId = slug(printedName.replace(/\s*\([^)]*\)\s*/g, ' ').trim());
            const id = nameAlias[rawId] || REALM_ALIAS[rawId] || rawId;
            const body = rest.join('\n');
            const base = parseSetupCard(body, head, `EU4/transcription/${file} › ${m[1]} ${printedName} 1618`);
            const line = re => {
                const hit = new RegExp('\\*\\*' + re + ':\\*\\*\\s*([^\\n]+)').exec(body);
                return hit ? hit[1].trim() : '';
            };
            // Provinces: ";"-separated groups, each "[Distant] [Town|Vassal token]: list".
            const areas = [], provinces = [], vassals = [], distant = [], distantVassals = [];
            for (const group of line('Provinces').split(';')) {
                const g = /^\s*(Distant\s+)?\[(Town|Vassal token)\]:\s*(.*)$/.exec(group.trim());
                if (!g) continue;
                const isDistant = !!g[1], kind = g[2];
                let list = g[3].replace(/<\/?u>/gi, '');
                if (kind === 'Town' && !isDistant && /^All in\s/i.test(list)) {
                    const [areaPart, plusPart = ''] = list.replace(/^All in\s+/i, '').split(/,\s*plus\s+/i);
                    for (const a of areaPart.split(',')) if (a.trim()) areas.push(a.trim());
                    list = plusPart;
                }
                const items = list.split(',').map(t => t.trim()).filter(Boolean).map(t => {
                    const large = /\(L\)/.test(t), unrest = /\(u\)/.test(t);
                    const name = t.replace(/\s*\((?:L|u)\)\s*/g, ' ').replace(/\*+$/, '').replace(/\s+/g, ' ').trim();
                    return { name, large, ...(unrest ? { unrest: true } : {}) };
                });
                (kind === 'Vassal token' ? (isDistant ? distantVassals : vassals) : (isDistant ? distant : provinces)).push(...items);
            }
            // Relations: the three token labels stay for EUPlayers.relations; the
            // lines only this sheet prints are read here.
            const relRaw = line('Relations');
            const truces = [...relRaw.matchAll(/Truce:\s*([^;\[]+)/g)]
                .flatMap(x => x[1].split(',')).map(t => t.replace(/[›»]/g, '').trim()).filter(t => t && t !== '-');
            const permanentAlliances = [...relRaw.matchAll(/›([^,;›]+?)\s*\(perm\.\)/g)].map(x => x[1].trim());
            const emperor = /Emperor of (?:the )?HRE\s*\((\d+)\s*\[Imperial Authority\]\)/.exec(relRaw);
            const relations = relRaw === '-' ? '' : relRaw.replace(/\s*\(perm\.\)/g, '').replace(/Truce:\s*[^;\[]+;?\s*/g, '');
            const ideas = line('Ideas').split(',').map(t => t.trim()).filter(Boolean);
            const capitalHit = /<u>([^<]+)<\/u>/.exec(line('Provinces'));
            const ruler = { ...base.ruler };
            const person = line('Персонаж');
            if (/\(regent\)/i.test(person)) {
                ruler.regent = true;
                ruler.name = person.split(/[;,]/)[0].replace(/\s*\(regent\)/i, ' (regent)').trim();
                ruler.noWar = /May not Declare War/i.test(person);
                ruler.noMarriage = /enter \[Royal Marriage\]/i.test(person);
            }
            out.set(id, {
                id, name: printedName, nameEn: printedName, card: m[1], set: '1618',
                religion: line('State Religion'),
                capital: capitalHit ? capitalHit[1].trim() : null, cores: [],
                provinces, distantProvinces: distant, areas, vassals, distantVassals,
                provinceChoice: false,
                influence: base.influence, imperialInfluence: base.imperialInfluence,
                relations, truces, permanentAlliances,
                ...(emperor ? { emperor: true, imperialAuthority: Number(emperor[1]) } : {}),
                merchants: base.merchants, military: base.military, colonists: base.colonists,
                ideas, ruler, source: base.source,
            });
        }
    }
    return out;
}

/**
 * Attach `setup1618` to every Realm the printed 1618 sheet gives a card for.
 */
function attachSetup1618(realms) {
    // The printed sheet is the card itself: a Realm on it takes that card.
    for (const [realmId, card] of parseSetupCards1618()) {
        const realm = realms.find(r => r.id === realmId);
        if (!realm) throw new Error('setup-1618: нет державы ' + realmId + ' для карты ' + card.card);
        realm.setup1618 = card;
        realm.set1618Scenario = 'sheet';
    }
}


/**
 * The underlined starting Missions of a Scenario's Missions block, per Realm:
 * "**›Austria:** <u>2A</u>, <u>2C</u>, <u>2D</u>, 3A, 3C (completed: …)" -> the
 * numbers inside the `<u>…</u>` tags, in the printed order. A Scenario that
 * underlines nothing leaves the map empty, and `start` then deals the green
 * Missions as usual (§17.2).
 * @returns {Record<string, string[]>}
 */
function printedMissions(text, named) {
    const section = /###\s*Missions\s*\n+([^#]+)/.exec(text);
    const out = {};
    if (!section) return out;
    for (const line of section[1].split('\n')) {
        if (!/^\s*-\s/.test(line)) continue;
        const realm = /^[\s\-*]*›([^*:<,]+)[^:]*:/.exec(line);
        if (!realm) continue;
        const id = named(realm[1].trim().replace(/\s*\(.*$/, ''));
        if (!id) continue;
        const labels = [...line.matchAll(/<u>\s*([0-9][A-Z])\s*<\/u>/g)].map(m => m[1]);
        if (labels.length) out[id] = labels;
        // "**›Spain I (Castile):** None" — the page names the Realm only to say
        // it has no Mission hand at all, and an empty entry is what keeps the
        // engine from dealing it the green fallback deck.
        else if (/:\**\s*None\b/i.test(line)) out[id] = [];
    }
    return out;
}
/**
 * The "Key Information" and a handful of "Setup Instructions" facts of every
 * Scenario book (rules/03-game-setup.md is the generic 1444 setup; a Scenario
 * amends it), read once so the engine can set a table up for the Scenario a host
 * names instead of always dealing the same four Realms.
 *
 * Only the facts a Scenario page prints as a clean, single-line fact are read
 * here (Number of Players, Player Realms, the Area-board edition, which Trade
 * Card marks are set aside): a Realm name this build cannot match to a *playable*
 * setup for the Scenario's board edition (a Scenario that prints its Realm table
 * for the 1618 side carries the card set this build reads for it; some books name
 * a merged faction like "Protestant League" that is not a Realm of either
 * roster) leaves `realms` null, so pickRealm keeps the side's card rule instead
 * of enforcing a list this build cannot fill. Everything a page prints in prose instead of a table (an exact
 * Milestone list, an Idea/Action Card removal list, a per-Realm starting Mission
 * table) is deliberately left out: `SCENARIO_OVERRIDES` is where a verified
 * reading of those paragraphs belongs, one Scenario at a time.
 * @param {Array<any>} realms realms.json's own `realms` array (already enriched)
 * @returns {{scenarios: Array<any>}}
 */
function scenarioBoardEdition(text) {
    // Read the primary `### Boards…` setup paragraph (or DD's `- **Boards…:**`
    // bullet). Later variant prose can name the other side (S2-03, S3-06).
    const start = /^###\s+Boards[^\n]*\n/im.exec(text);
    const bullet = !start && /^-\s*\*\*(?:Map )?Boards[^*]*\*\*\s*([^\n]+)/im.exec(text);
    if (!start && !bullet) return null;
    let boardSection;
    if (start) {
        const rest = text.slice(start.index + start[0].length);
        const nextHeading = /^#{1,6}\s/m.exec(rest);
        boardSection = nextHeading ? rest.slice(0, nextHeading.index) : rest;
    } else {
        boardSection = bullet[1].replace(/\*\*/g, '');
    }
    const match = /\b(1444|1618)\s+(?:setup\s+)?side\b/i.exec(boardSection);
    return match ? match[1] : null;
}

/**
 * A Scenario table names the printed Setup Card of each row ("(Setup Card
 * 016-1)") and sometimes leaves out the size that card prints (S2-06 prints
 * "Constantinople" where 016-1 marks the Town Large). The card is the column's
 * source, so a missing size is read from the card the row itself names — never
 * invented, and never a second owner of the name.
 * @param {any[]} scenarios
 * @param {Map<string, any>} setups cards by realm id, as `parseSetupCards` reads them
 */
function fillSizesFromSetupCards(scenarios, setups) {
    for (const sc of scenarios) {
        for (const [id, card] of Object.entries(sc.setups || {})) {
            const printed = setups.get(id);
            if (!printed || String(sc.edition) === '1618') continue;
            const byName = new Map();
            for (const p of (printed.provinces || []).concat(printed.vassals || [])) byName.set(p.name, p.large);
            for (const key of ['provinces', 'vassals']) {
                for (const town of card[key] || []) {
                    if (town.large || !byName.has(town.name)) continue;
                    if (byName.get(town.name)) town.large = true;
                }
            }
        }
    }
}

function parseScenarios(realms, printCards = new Map(), actionCards = new Map(), ddPrintCards = new Map()) {
    const playableIds = new Set(realms.filter(r => r.setup && r.set !== '1618').map(r => r.id));
    // A Scenario of the 1618 side is seated from the 1618 setup cards, which the
    // Scenario tables print (`setup1618`); the 1444 roster does not apply there.
    const playable1618 = new Set(realms.filter(r => r.setup1618).map(r => r.id));
    const out = [];
    const geo = buildGeography(ROOT);
    const portraits = new Map(parseEvents(realms).map(e => [e.id, e]));
    const ddNewRulesText = fs.existsSync(files('dd/dd-new-rules.md')) ? read('dd/dd-new-rules.md') : '';
    const ddSuggestedLines = ddNewRulesText.split('\n')
        .map(line => /^\|\s*(›[^|]+)\|\s*([^|]+)\|\s*([^|]+)\|/.exec(line))
        .filter(Boolean)
        .map(m => `${m[1].trim()}: Native: ${m[2].trim()}; Generic: ${m[3].trim()}`)
        .join('\n');
    for (const rel of scenarioFiles()) {
        const text = read(rel);
        const head = /^#\s+(S[1-4]-\d+):\s*(.+?)(?:\s+—\s+шаг\s+\S+)?$/m.exec(text);
        if (!head) continue;
        const isDd = head[1].startsWith('S4-');
        const named = realmNamer(realms, head[1]);
        const edition = scenarioBoardEdition(text);
        const lines = text.split('\n');
        const content = SCENARIO_CONTENT[head[1]] || {};
        const overrides = SCENARIO_OVERRIDES[head[1]] || {};

        const playersLine = lines.find(l => /Number of Players/.test(l)) || '';
        const playersMatch = /(\d+)/.exec(playersLine.split(/Number of Players/)[1] || '');
        const players = playersMatch ? Number(playersMatch[1]) : null;

        const realmsLine = lines.find(l => /Player Realms/.test(l)) || '';
        let realmsRaw = [];
        if (realmsLine) {
            let after = realmsLine.slice(realmsLine.indexOf('Player Realms') + 'Player Realms'.length);
            after = after.replace(/\((?:in clockwise order|play in the listed order)\)/i, '').replace(/\*\*/g, '');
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
                // "AustriaBot (white) / EnglandBot (red)" (S4-09): take the default
                // before the slash so the roster matches the 3-seat baseline.
                .replace(/\\\*/g, '')
                .replace(/^\s*(?:(?:and|or|either)\b\s*)+/i, '')
                .replace(/^\s*(?:\d+|one|two|three|four)\s+Bots?:\s*/i, '')
                .replace(/^-+\s*/, '')
                .replace(/›/g, '')
                .replace(/\s*\/\s*[^,]*Bot\b.*$/i, '')
                // The colour parentheses go before the "or" is cut: the choice is
                // printed as "either ›France (blue) or ›Venice (red)".
                .replace(/\s*\([^)]*\)\s*/g, ' ')
                .replace(/\s+or\s+.+$/i, '')
                .trim()
                .replace(/Bot$/i, '')
                .trim())
                .filter(Boolean);
        }
        const resolved = realmsRaw.map(printed => ({ printed, id: named(printed) }));
        // "### Player Realm Setups": a Scenario that prints a full table gives every
        // seated Realm a 1618 card of its own, so its roster is playable by its own
        // printed tables even where the generic cards have none (S3-08: Denmark,
        // Sweden, Aragon).
        // The table belongs to the side the Scenario's boards print: S3-07 is a
        // 1444 Scenario and its rows are 1444 cards, S3-08 is a 1618 one.
        const side = edition === '1618' ? '1618' : '1444';
        const setupSection = scenarioSection(text, '(?:Player(?: and Bot)? Realm Setups)', 2)
            || scenarioSection(text, '(?:Player(?: and Bot)? Realm Setups)', 3)
            || text;
        const sideCards = side === '1444'
            ? new Map([...(isDd ? ddPrintCards : []), ...printCards])
            : new Map(realms.filter(r => r.setup1618).map(r => [r.id, r.setup1618]));
        const tableText = setupSection + '\n' + scenarioSetupRows(setupSection);
        const table = new Map(Object.entries(realmSetupTable(tableText, named, side, sideCards)));
        const scenarioSetups = new Map();
        for (const [id, card] of table) {
            const realm = realms.find(r => r.id === id);
            // The table is the Scenario's own setup and overrides a card read
            // elsewhere: "Realm setups differ significantly from the Setup Cards".
            if (!realm) continue;
            const made = side === '1618'
                ? card1618(id, card, rel + ' › ' + (card.card || 'Player Realm Setups'))
                : card1444FromTable(id, card, rel + ' › ' + (card.card || 'Player Realm Setups'));
            for (const p of [...made.provinces, ...made.distantProvinces, ...made.vassals]) {
                const base = p.name.replace(/\s*\(u\)/g, '').trim();
                if (base !== p.name) { p.name = base; p.unrest = true; }
            }
            // The Realm keeps ONE card per side as its default (the book's own
            // Setup Cards), and a Scenario that prints a row of its own keeps that
            // row in `sc.setups` — S2-01 prints different Ottomans vassals than
            // S3-04, and neither may overwrite the other.
            const printed = (isDd && ddPrintCards.get(id)) || printCards.get(id);
            const heading = tableText.split('\n').find(line => line.startsWith('|') && named(line.split('|')[1].replace(/^\s*›/, '').replace(/\s*\(.*$/, '').replace(/\s*Bot$/i, '').trim()) === id) || '';
            const headerCell = heading.split('|')[1] || '';
            if (side === '1444' && printed && (printed.card === made.card
                || (isDd && made.card && printed.card && printed.card.slice(0, 3) === made.card.slice(0, 3))
                || (!made.card && /\bSetup Card\b/i.test(headerCell)))) {
                made.ruler = printed.ruler;
                if (printed.governmentForm && !made.governmentForm) made.governmentForm = printed.governmentForm;
                if (printed.religion && !made.religion) made.religion = printed.religion;
            }
            const overrideEvent = overrides.rulerEvents && overrides.rulerEvents[id];
            const reference = overrideEvent ? [overrideEvent, overrideEvent] : /\b(\d{3}(?:-[12]|B))\)/.exec(headerCell);
            const event = reference && portraits.get(reference[1]);
            const chText = (event && event.character) || '';
            const skills = /(?:навыки|характеристики)\s+(\d)\/(\d)\/(\d)/i.exec(chText)
                || /Administrative\s+(\d)\s*,\s*Diplomatic\s+(\d)\s*,\s*Military\s+(\d)/i.exec(chText);
            if (skills) {
                const rawName = chText.includes(';') && !/^[^;]*,/.test(chText) ? chText.split(';')[0]
                    : chText.split(';')[0].replace(/,\s*\(?\d{3,4}[–-]\d{2,4}.*$/, '').trim();
                made.ruler = { name: rawName, interregnum: false,
                    abilities: { adm: Number(skills[1]), dip: Number(skills[2]), mil: Number(skills[3]) },
                    mortality: (/смертност[ьи][: —]+([^.;,]+)/.exec(chText) || [])[1]?.trim() || null,
                    battleDice: (/\b(\d+ [A-Za-z ]+ Di(?:ce|e))\b/.exec(chText) || [])[1] || null,
                    event: event.id };
            }
            const leaderRef = /\b((?:ADM|DIP|MIL)-\d{2}-\d)\b/.exec(headerCell);
            const leaderCard = leaderRef && actionCards.get(leaderRef[1]);
            if (!skills && leaderCard && leaderCard.character && leaderCard.character.skills) {
                const ch = leaderCard.character;
                made.ruler = { name: ch.name || leaderCard.id, interregnum: false,
                    abilities: { ...ch.skills }, mortality: ch.mortality || null,
                    battleDice: ch.dice || null, card: leaderCard.id };
            }
            if ((content.rulerIllHealth || []).includes(id) && made.ruler) {
                made.ruler = { ...made.ruler, illHealth: true };
            }
            const renames = overrides.renameSetupProvinces && overrides.renameSetupProvinces[id];
            if (renames) for (const list of [made.provinces, made.distantProvinces, made.vassals]) {
                for (const p of list || []) if (renames[p.name]) p.name = renames[p.name];
            }
            const dropInf = overrides.excludeSetupInfluence && overrides.excludeSetupInfluence[id];
            if (dropInf && dropInf.length && Array.isArray(made.influence)) {
                made.influence = made.influence.filter(i => !dropInf.includes(i.area));
            }
            const dropAreas = overrides.excludeSetupAreas && overrides.excludeSetupAreas[id];
            if (dropAreas && dropAreas.length && Array.isArray(made.areas)) {
                made.areas = made.areas.filter(a => !dropAreas.includes(a));
            }
            scenarioSetups.set(id, made);
            // A Realm's DEFAULT card is the one the book PRINTS for it (the
            // "Setup Cards" of the 1444/1618 sheets). A Scenario table states
            // this Scenario's own position (S3-07 strikes Portugal from Castile,
            // S2-01's Ottomans fold Influence into the Province cell) and must not
            // become every other Scenario's default — the two never overwrite each
            // other. A Realm the book prints no card for takes the table's row as
            // its default, because that row is the only card it has.
            if (printCards.has(id) || isDd) continue;
            if (side === '1618' && !realm.setup1618) {
                realm.setup1618 = made;
                realm.set1618Scenario = head[1];
            } else if (side !== '1618' && !realm.setup) {
                realm.setup = made;
                realm.set1444Scenario = head[1];
            }
        }
        const playableSide = side === '1618' ? playable1618 : playableIds;
        for (const row of resolved) if (row.id && table.has(row.id)) playableSide.add(row.id);
        // A Scenario's roster is enforced only when every printed name has a
        // setup card for that Scenario's own board side: a Realm with no card is
        // not dealt a mat, and no 1444 card is used for a 1618 table.
        // A Scenario's own table is the last word on who sits at it: a 1444
        // Scenario that prints a seat's card (S3-02's SpainBot) makes that seat
        // playable even where the book's generic cards have none.
        const playable = playableSide;
        const unresolved = resolved.filter(r => !r.id || !playable.has(r.id)).map(r => r.printed);
        const realmIds = unresolved.length ? null : resolved.map(r => r.id);

        // "### Trade Deck" or DD "- **Trade Deck:** ..."
        const tradeSection = /###\s*Trade Deck\s*\n+([^\n]+(?:\n[^\n#][^\n]*)*)/i.exec(text)
            || /^-\s*\*\*Trade Deck[^*]*\*\*\s*([^\n]+)/im.exec(text);
        const tradeText = tradeSection ? tradeSection[1] : '';
        const tradeDeck = overrides.tradeDeck !== undefined
            ? overrides.tradeDeck
            : (/marked\s+with\b/i.test(tradeText)
                ? { dagger: /†/.test(tradeText), star: /\*/.test(tradeText) }
                : null);

        // "All players may pick two Missions from their green starting Missions."
        const missionSection = /###\s*Missions(?:,[^\n]*)?\s*\n+([^\n]+(?:\n[^\n#][^\n]*)*)/.exec(text)
            || /^-\s*\*\*Missions(?:,[^*]*)?\*\*\s*([^\n]+(?:\n\s+[^\n]*)*)/im.exec(text);
        const missionText = missionSection ? missionSection[1] : '';
        // DD uses a colon inside the bold heading. Read the pick instruction
        // without replacing the independently sourced suggested Mission decks.
        const ddMissionHeading = /^-\s*\*\*Missions[^*]*\*\*\s*([^\n]+)/im.exec(text);
        const picksMatch = /pick (\w+) (?:starting )?Missions/i.exec(missionText || (ddMissionHeading ? ddMissionHeading[1] : ''));
        const WORD_NUM = { one: 1, two: 2, three: 3, four: 4 };
        const picks = picksMatch ? (WORD_NUM[picksMatch[1].toLowerCase()] || Number(picksMatch[1]) || null) : null;

        // "›Portugal: Native: 1F, 2B, …; Gen: 1B, …" — a Scenario that composes a
        // Realm's starting Mission deck out of the printed Missions. The labels are
        // the green numbers the Mission cards print (`chain` starts with one).
        const missionBlock = scenarioSection(text, 'Missions', 3) || missionText;
        const defaults = head[1].startsWith('S1-') ? 'scenarios/scenarios-i-04-mission-decks.md'
            : 'scenarios/scenarios-ii-mission-decks.md';
        const suggestedBase = scenarioMissionDecks(read(defaults), named).decks;
        const suggestedDd = isDd ? scenarioMissionDecks(ddSuggestedLines, named).decks : {};
        const suggested = { ...suggestedBase, ...suggestedDd };
        const parsedMissions = scenarioMissionDecks(missionBlock.replace(/\*/g, ''), named);
        const deckMissions = { ...Object.fromEntries(Object.entries(suggested)
            .filter(([id]) => (realmIds || []).includes(id))), ...parsedMissions.decks };
        const starts = { ...printedMissions(text, named) };
        for (const [id, deck] of Object.entries(deckMissions)) {
            if (deck.some(c => c.start)) starts[id] = deck.filter(c => c.start).map(c => c.label);
        }
        if (content.fixedMissions) Object.assign(starts, content.fixedMissions);
        if (content.tierMissionRealm) {
            deckMissions[content.tierMissionRealm] = [];
            starts[content.tierMissionRealm] = [];
        }
        if (content.tierMissions || content.noMissions) {
            for (const id of realmIds || []) { deckMissions[id] = []; starts[id] = []; }
        }

        // "1st Player Round 1: ›Austria" is a clean single-line fact of every
        // Key Information block, so it is read, not copied per Scenario.
        // "Time Period: 1618 – 1720 (Age III)" opens the game in that Age, so its
        // Events, Ideas and Rounds are that Age's, not Age I's.
        const timeLine = lines.find(l => /Time Period/i.test(l)) || '';
        const timeYear = /(\d{4})/.exec(timeLine);
        const startYear = timeYear ? Number(timeYear[1]) : null;
        const ageNamed = /Age\s+(I{1,3}V?|IV)\b/i.exec(timeLine);
        const AGE_NUMBER = { I: 1, II: 2, III: 3, IV: 4 };
        const startAge = ageNamed ? AGE_NUMBER[ageNamed[1].toUpperCase()] || null : null;
        // A Scenario that prints its own display size ("place only 4 Events on
        // display … even if it has 4 players") overrides the generic +1.
        const displayLine = lines.find(l => /Events? on display/i.test(l)) || '';
        const displayNamed = /place only (\d+) Events? on display/i.exec(displayLine);
        const eventDisplay = displayNamed ? Number(displayNamed[1]) : null;
        // "### Power Struggles" followed by "1. The Italian Wars, 2. Struggle for the
        // Balkans, …": the page's recommended order, in its own words. The cards are
        // the BASE deck's (`PSB-*`); the order is read here and the rules resolve
        // each name against the deck, never by position.
        const psAt = lines.findIndex(l => /^\s*#{2,4}\s*Power Struggles/i.test(l));
        let powerStruggles = [];
        if (psAt >= 0) {
            for (const line of lines.slice(psAt + 1, psAt + 8)) {
                const row = /^\s*(\d+)\.\s*(.+)$/.exec(line);
                if (!row) { if (powerStruggles.length) break; continue; }
                for (const piece of row[2].split(/,\s*(?=\d+\.\s)/)) {
                    const name = piece.replace(/^\s*\d+\.\s*/, '').trim().replace(/[.;]$/, '');
                    if (name) powerStruggles.push(name);
                }
            }
        }
        if (!powerStruggles.length && overrides.powerStruggles) powerStruggles = overrides.powerStruggles.slice();
        // "### Variant with Muscovy" prints a whole way of playing S2-01: one PR
        // replaced ("you can replace ›Austria with ›Muscovy, using Setup Card
        // 005-1") and a list of Event swaps, per Age. Both halves are read, because
        // the lobby offers the variant and the Event deck must follow it.
        const mvAt = lines.findIndex(l => /^\s*#{2,4}\s*Variant with /i.test(l));
        let variant = null;
        if (mvAt >= 0) {
            const block = lines.slice(mvAt + 1, mvAt + 14);
            const swap = /replace\s*›?\s*([A-Z][\w' -]+?)\s+with\s*›?\s*([A-Z][\w' -]+?)\s*[,.]\s*(?:using\s+Setup Card\s*([\d-]+))?/i
                .exec(block.join(' '));
            if (swap) {
                const swaps = [];
                for (const line of block) {
                    const row = /^\s*-\s*Age\s+(I{1,3}V?|IV)\s*:\s*(.+)$/i.exec(line);
                    if (!row) continue;
                    const AGE = { I: 1, II: 2, III: 3, IV: 4 };
                    for (const pair of row[2].split('/')) {
                        // "101-1 → 105-1" — the arrow is printed, the pair is the fact.
                        for (const one of pair.split(',')) {
                            const m2 = /([\dA-Z-]+)\s*→\s*([\dA-Z-]+)/.exec(one);
                            if (m2) swaps.push({ age: AGE[row[1].toUpperCase()] || 1,
                                out: m2[1].trim(), in: m2[2].trim() });
                        }
                    }
                }
                variant = { title: 'Variant with ' + swap[2].trim(),
                    replaces: swap[1].trim(), with: swap[2].trim(),
                    card: swap[3] || null, eventSwaps: swaps };
            }
        }
        const printedDecks = scenarioEventDecks(text) || [];
        const firstLine = lines.find(l => /1st Player Round 1/i.test(l)) || '';
        // "**1st Player Round 1:** ›Ottomans" — the bold markers sit between the
        // label and the name, so the whole remainder after the colon is matched.
        const firstNamed = /1st Player Round 1[:\s]*\**\s*›?\s*([^\n,()*]+)/i.exec(firstLine);
        const printedFirst = firstNamed ? named(firstNamed[1]) : '';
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
            offLimitsAreas: [...new Set([...(overrides.offLimitsAreas || []), ...(content.closedAreas || []),
                ...geo.years[side].areas.filter(a => (content.closedRegions || []).includes(a.region)
                    || (content.features && content.features.distant === false && a.distant)).map(a => a.name)])],
            offLimitsSeas: content.closedSeas || [],
            rules: content,
            opening: scenarioOpening(text, named, EUGeographyNames),
            tierMissions: scenarioTierMissions(text, head[1]),
            rounds: overrides.rounds || Number((/Number of Rounds[^\d]*(\d+)/.exec(text) || [])[1]) || null,
            requiredBots: content.requiredBots || [],
            dynamicNprs: overrides.dynamicNprs || [],
            powerStruggles,
            variant,
            missions: {
            picks: content.tierMissions || content.noMissions ? 0 : (picks || (Object.values(starts).some(list => list.length > 2) ? 2 : null)),
            noReplace: !!content.noReplace,
            completed: parsedMissions.completed,
            fixed: content.fixedMissions || {},
            substitutions: (overrides.missions && overrides.missions.substitutions) || [],
            // A Realm whose deck the Scenario composes (S3-07: ›Portugal, ›Burgundy,
            // ›Aragon); an empty map means every Realm uses its own printed deck.
            decks: deckMissions,
            // "**›Austria:** <u>2A</u>, <u>2C</u>, …" — the Missions a Scenario
            // underlines as the ones its players may pick (S1-05 prints one line
            // per Realm of its table). A Mission number with no underline is named
            // but not pickable, so only the underlined part is kept.
            printed: starts,
        },
            // The cards this Scenario prints for its own seats, when the Scenario
            // prints a table of its own (S2-01: Ottomans vassals differ from
            // S3-04's). `realm.setup` stays the book's default card; the game
            // reads this first so two Scenarios never overwrite each other.
            setups: scenarioSetups.size ? Object.fromEntries(scenarioSetups) : null,
            firstPlayer: content.firstPlayer || overrides.firstPlayer || printedFirst || null,
            startAge: content.startAge || overrides.startAge || startAge || null,
            startYear: overrides.startYear || startYear || null,
            eventDisplay: content.eventDisplay || overrides.eventDisplay || eventDisplay || null,
            eventDecks: overrides.eventDecks || printedDecks.filter(d => !d.optional),
            // "Age III (optional)": the deck of an Age the page plays only in its
            // longer variant ("One and Three Age Variants").
            optionalEventDecks: printedDecks.filter(d => d.optional),
            // The page's own optional variants (3-Player, 5-Player, Flavor Pack …),
            // transcribed in eu-scenario-variants.mjs; the lobby offers them.
            variants: scenarioVariants(head[1], portraits),
            roundEvents: scenarioRoundEvents(text),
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

// Read printed portraits at extraction time, never parse prose in the engine.
// Base-game portraits print "характеристики 3 / 1 / 1"; the Defying Destiny
// reprints print either "3 / 1 / 1" or "Administrative 2, Diplomatic 2,
// Military 3", a Russian dice legend, a split/golden shield (Mercenary
// Leader), Home Areas in parentheses and a Religious Family symbol.
const DD_DICE_WORDS = { 'один': 1, 'одна': 1, 'два': 2, 'две': 2, 'три': 3, 'четыре': 4 };
function parseEventRuler(text, id) {
    let skills = /(?:навыки|характеристики)\s*(\d)\s*\/\s*(\d)\s*\/\s*(\d)/i.exec(text)
        || /(?:^|;)\s*(\d)\s*\/\s*(\d)\s*\/\s*(\d)\s*(?:[;.]|$)/.exec(text);
    const named = /Administrative\s*(\d)\s*,\s*Diplomatic\s*(\d)\s*,\s*Military\s*(\d)/i.exec(text);
    const advisor = /Administrative\s*\+(\d)|Diplomatic\s*\+(\d)|Military\s*\+(\d)/i.exec(text);
    if (!skills && named) skills = named;
    const generalOnly = /Administrative\s*—/i.test(text);
    if (!skills && !advisor && !generalOnly) return null;
    const health = /\[Ill Health token\]|значок Ill Health/i.test(text) ? 1 : 0;
    const mortality = /(?:смертности|смертность)\s*[:—]\s*(круг|квадрат|крест|треугольник)/i.exec(text)?.[1] || '';
    let battleDice = /(?:\d+ (?:Infantry|Cavalry|Artillery|Battle) Dic?e?(?: of (?:your )?choice)?|\d+ (?:Infantry|Cavalry|Artillery) Die)/i.exec(text)?.[0] || '';
    if (!battleDice) {
        const ru = /(один|одна|два|две|три|четыре)\s+(?:символ[а-я]*|кубик[а-я]*)\s+(пехоты|кавалерии|артиллерии)/i.exec(text)
            || /(один|одна|два|две|три|четыре)\s+(Infantry|Cavalry|Artillery)\s+Dic?e/i.exec(text);
        if (ru) {
            const n = DD_DICE_WORDS[ru[1].toLowerCase()];
            const type = ({ 'пехоты': 'Infantry', 'кавалерии': 'Cavalry', 'артиллерии': 'Artillery' })[ru[2].toLowerCase()] || ru[2];
            battleDice = n + ' ' + type + (n === 1 ? ' Die' : ' Dice');
        }
    }
    const head = text.split(';')[0].trim();
    const name = ({ '358B': 'Oliver Cromwell', '359B': 'Armand Jean de Richelieu' })[id]
        || head.replace(/\s*\((?![IVX]+\))[A-Z][A-Z .&\/,'’-]*\)\s*,?/g, ' ').replace(/,?\s*(?:\(?\b(?:b\.|d\.)?\s*\d{3,4}.*)$/, '').replace(/\s+/g, ' ').replace(/,\s*$/, '').trim() || head;
    const homes = /\((?![IVX]+\))([A-Z][A-Z .&\/,'’-]*)\)/.exec(head);
    const homeAreas = homes ? homes[1].split(/[,\/]/).map(a => a.trim()).filter(a => a.length > 2 && !/^[IVX]+$/.test(a) && !/^\d/.test(a)) : [];
    const mercenary = /золотой щит/i.test(text) || /вторая половина золот/i.test(text);
    const families = [];
    if (/крест у портрета/i.test(text)) families.push('christian');
    if (/полумесяц/i.test(text)) families.push('muslim');
    const kind = advisor ? 'advisor' : mercenary || generalOnly || homeAreas.length || families.length ? 'leader' : 'ruler';
    const council = /Privy Council/i.test(head) || /May not Declare War/i.test(text);
    const cleanName = name.replace(/,\s*правитель.*$/i, '').trim();
    const abilities = skills ? { adm: +skills[1], dip: +skills[2], mil: +skills[3] } : null;
    const advisorInfo = advisor ? { type: advisor[1] ? 'adm' : advisor[2] ? 'dip' : 'mil', skill: +(advisor[1] || advisor[2] || advisor[3]), upkeep: +(/стоимость\s*(\d)/i.exec(text)?.[1] || 0) } : null;
    return { name: /Privy Council/i.test(head) ? 'Privy Council' : cleanName, abilities: abilities || (generalOnly ? null : { adm: 1, dip: 1, mil: 1 }), mortality, battleDice, illHealth: health,
        kind, ...(homeAreas.length ? { homeAreas } : {}), ...(families.length ? { families } : {}), ...(advisorInfo ? { advisor: advisorInfo } : {}),
        ...(council ? { council: true, noWar: true, noMarriage: true } : {}) };
}

function parseEvents(realms) {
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
    //  - `fpN-events-*.md`: the Flavor Pack 1 (Britannia) and 2 (Holy Roman
    //    Empire) cards the Scenario variants swap in (103-3, 281B …).
    const names = fs.readdirSync(files(dir))
        .filter(n => /^dd-events-.*\.md$/.test(n) || /^events-age-\d-row\d+\.md$/.test(n) || /^fp\d-events-.*\.md$/.test(n))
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
                realm: realmName ? realmIdOfName(realmName, realms) : '',
                realmName,
                title,
                mark: parseEventMark(body),
                options,
                // Same letter on two options: the card prints it that way.
                misprint: options.length > new Set(options.map(o => o.choice)).size,
                // An Event with no A/B choice: the printed text acts as it says.
                text: plain.join(' ').replace(/\s+/g, ' ').trim(),
                secondary: secondary ? secondary[1].trim()
                    : (id === '14A-4' && bottoms ? bottoms[1].trim() : ''),
                // §16.5: the same line, read as symbols: what resolves, in which
                // order, and the shape of the mortality symbol of the card.
                effects: secondary ? parseSecondary(secondary[1])
                    : (id === '14A-4' && bottoms ? parseSecondary(bottoms[1]) : { keys: [], mortality: '', colours: [] }),
                bottom: bottoms ? bottoms[1].trim() : (secondary ? '' : ''),
                character: character ? character[1].trim() : '',
                ruler: character ? parseEventRuler(character[1], id) : null,
                source: rel,
            };
            seen.set(id, record);
            cards.push(record);
        }
    }
    return cards;
}

/**
 * §17.4 Power Struggle cards: `cards/dd-power-struggles.md`. Each card prints its
 * Battleground Areas above the line and its scoring criteria below it. The file is
 * the transcription of the Deluxe overview sheet; the numbers are the card's own.
 * @returns {Array<{id:string, title:string, battleground:string[], criteria:string[]}>}
 */
function parsePowerStruggles() {
    const rel = 'cards/dd-power-struggles.md';
    if (!fs.existsSync(files(rel))) return [];
    const text = read(rel);
    const out = [];
    for (const part of text.split(/^## /m).slice(1)) {
        const lines = part.split('\n');
        // "1 — Barbary Pirate Menace": the number is the sheet position.
        const m = /^(\d+)\s+—\s+(.+)$/.exec(lines[0].trim());
        if (!m) continue;
        const body = lines.slice(1).join('\n');
        const battlegroundLine = /\*\*Battleground:\*\*\s*([^\n]+)/.exec(body);
        if (!battlegroundLine) continue;
        // The Areas are printed as names — a printed Region ("AFRICA") or a map Area
        // in capitals — separated by commas and "and". A name like "all Areas
        // adjacent to SAXONY" is a RULE, not an Area: it is kept in the criterion
        // text and NOT guessed into a list of Areas. The delivered `battleground`
        // key is read by the rules; `battlegroundRaw` keeps the card's own sentence
        // whole, so a rule shape is never lost.
        const rawBg = battlegroundLine[1].trim();
        const battleground = rawBg
            .split(/\s*,\s*(?:and\s+)?|\s+and\s+/)
            .map(x => x.trim().replace(/\.$/, ''))
            .filter(x => x && !/\badjacent\b|\bAll\b|\bwith\b/i.test(x)
                && /^([A-ZÀ-Þ0-9 .&'’-]+|[A-Z][a-z]+)$/.test(x));
        // Everything under "Battleground" is the criterion list: bullets and the
        // prose line that introduces them.
        const criteria = body.slice(battlegroundLine.index + battlegroundLine[0].length)
            .split('\n')
            .map(x => x.replace(/^[-\s]+/, '').trim())
            .filter(x => x && !/^\*\*Battleground/.test(x));
        out.push({ id: 'PS-' + m[1], number: Number(m[1]), title: m[2].trim(),
            battleground, battlegroundRaw: rawBg, criteria, source: rel });
    }
    return out;
}

/**
 * §17.4 Power Struggle cards of the BASE game: `cards/power-struggles-fronts.md`.
 * The Deluxe sheet in `dd-power-struggles.md` is a different deck (six cards of the
 * add-on), and the two number their cards independently — so these carry their own
 * id space, `PSB-<n>`, and the Scenario pages that name them ("The Italian Wars",
 * "Seven Years' War") resolve against it.
 * @returns {Array<{id:string, number:number, title:string, battleground:string[], battlegroundRaw:string, criteria:string[], source:string}>}
 */
function parsePowerStrugglesBase() {
    const rel = 'cards/power-struggles-fronts.md';
    if (!fs.existsSync(files(rel))) return [];
    const text = read(rel);
    const out = [];
    for (const part of text.split(/^## /m).slice(1)) {
        const lines = part.split('\n');
        // "PS-r01c04 — The Italian Wars": row and column of the printed sheet.
        const m = /^PS-r(\d+)c(\d+)\s+—\s+(.+)$/.exec(lines[0].trim());
        if (!m) continue;
        const body = lines.slice(1).join('\n');
        const battlegroundLine = /\*\*Battleground:\*\*\s*([^\n]+)/.exec(body);
        if (!battlegroundLine) continue;
        const rawBg = battlegroundLine[1].trim();
        // Same reading of the printed names as the Deluxe parser: a name that is a
        // rule ("Areas adjacent to these Trade Nodes", "All HRE Elector Areas")
        // stays in the criterion text and is never guessed into an Area list.
        const battleground = rawBg
            .split(/\s*,\s*(?:and\s+)?|\s+and\s+/)
            .map(x => x.trim().replace(/\.$/, ''))
            .filter(x => x && !/\badjacent\b|\bAll\b|\bwith\b/i.test(x)
                && /^([A-ZÀ-Þ0-9 .&'’-]+|[A-Z][a-z]+)$/.test(x));
        const criteria = body.slice(battlegroundLine.index + battlegroundLine[0].length)
            .split('\n')
            .map(x => x.replace(/^[-\s]+/, '').trim())
            .filter(x => x && !/^\*\*Battleground/.test(x));
        const col = Number(m[2]);
        out.push({ id: 'PSB-' + col, number: col, position: 'r' + m[1] + 'c' + m[2],
            title: m[3].trim(), battleground, battlegroundRaw: rawBg, criteria, source: rel });
    }
    return out;
}

/** Defying Destiny generic Missions (dd-generic-missions-columns-*.md). */
function parseDdGenericMissions(name) {
    const rel = 'cards/' + name;
    const text = read(rel);
    const out = [];
    for (const face of text.split(/\n### /).slice(1)) {
        const rows = face.split('\n');
        const card = /^(c\d+-r\d+)\s+—\s+(.+)$/.exec(rows[0].trim());
        if (!card) continue;
        const rest = rows.slice(1).join('\n');
        const prestige = /Престиж:\s*(\d+)/.exec(rest);
        const chain = /Цепочка:\s*([^\n]+)/.exec(rest);
        const effectAt = rest.search(/\*\*Effect:\*\*|\bEffect:/);
        const condition = rest.slice(0, effectAt >= 0 ? effectAt : rest.length);
        const effect = effectAt >= 0
            ? rest.slice(effectAt).replace(/^\*\*Effect:\*\*\s*|^Effect:\s*/, '').trim()
            : '';
        const requirement = condition.split('\n')
            .find(line => line.trim() && !/^(\*\*)?(Герб|Престиж|Цепочка)\s*[:.]/.test(line.trim()));
        out.push({
            id: 'DD-GENERIC-' + card[1],
            position: card[1],
            realm: 'generic',
            deck: 'dd-generic',
            title: card[2].trim(),
            prestige: prestige ? Number(prestige[1]) : 0,
            chain: chain ? chain[1].trim() : '',
            requirement: requirement ? requirement.trim() : '',
            effect,
            text: rest.split('\n').map(l => l.trim()).filter(Boolean),
            source: rel + ' ' + card[1],
        });
    }
    return out;
}

/** Defying Destiny 9 Ideas + 3 Government Forms (cards/dd-ideas-government-forms.md). */
function parseDdIdeasAndGov() {
    const rel = 'cards/dd-ideas-government-forms.md';
    if (!fs.existsSync(files(rel))) return { ddIdeas: [], governmentForms: [] };
    const text = read(rel);
    const ddIdeas = [], governmentForms = [];
    const DECK = { administrative: 'adm', diplomatic: 'dip', military: 'mil', 'government forms': 'gov' };
    let seq = 0;
    for (const sec of text.split(/\n## /).slice(1)) {
        const secLines = sec.split('\n');
        const deck = DECK[secLines[0].trim().toLowerCase()];
        if (!deck) continue;
        for (const block of secLines.slice(1).join('\n').split(/\n### /).slice(1)) {
            const lines = block.split('\n');
            const head = /^(r\d+(?:c\d+)?)\s+—\s+(.+)$/.exec(lines[0].trim());
            if (!head) continue;
            const pos = head[1], title = head[2].trim();
            const body = lines.slice(1).join('\n');
            const ageMatch = /Метка эпохи:\**\s*(I{1,3}V?|IV)/.exec(body);
            const AGE = { I: 1, II: 2, III: 3, IV: 4 };
            const textLines = lines.slice(1)
                .map(l => l.trim())
                .filter(l => l && !/^\*\*Метка эпохи:|^На изображении после|^\*Примечание:/.test(l));
            if (deck === 'gov') {
                governmentForms.push({
                    id: 'DD-GOV-' + slug(title).toUpperCase(),
                    position: pos, deck: 'gov', title, cost: 0, age: null,
                    basic: false, government: true, text: textLines, source: rel + ' ' + pos,
                });
            } else {
                seq += 1;
                ddIdeas.push({
                    id: 'DD-IDEA-' + String(seq).padStart(2, '0'),
                    position: pos, deck, title, cost: 5, age: ageMatch ? AGE[ageMatch[1]] || null : null,
                    basic: false, government: false, text: textLines, source: rel + ' ' + pos,
                });
            }
        }
    }
    return { ddIdeas, governmentForms };
}

/** Defying Destiny 32 Milestones (cards/dd-milestones-age-1-4.md). */
function parseDdMilestones() {
    const rel = 'cards/dd-milestones-age-1-4.md';
    if (!fs.existsSync(files(rel))) return [];
    const text = read(rel);
    const AGE = { I: 1, II: 2, III: 3, IV: 4 };
    const REW = {
        economics: age => ({ reward: '+2 Administrative Power', rewardKind: 'power', rewardAmount: 2, rewardPower: 'adm' }),
        expansion: age => ({ reward: '+2 Diplomatic Power', rewardKind: 'power', rewardAmount: 2, rewardPower: 'dip' }),
        politics: age => ({ reward: '+2 Military Power', rewardKind: 'power', rewardAmount: 2, rewardPower: 'mil' }),
        warfare: age => ({ reward: `+${4 + age} Ducats`, rewardKind: 'ducats', rewardAmount: 4 + age, rewardPower: '' }),
    };
    const out = [];
    for (const ageBlock of text.split(/\n## Age /).slice(1)) {
        const ageLines = ageBlock.split('\n');
        const age = AGE[ageLines[0].trim().split(/\s+/)[0]] || 1;
        for (const face of ageLines.slice(1).join('\n').split(/\n### /).slice(1)) {
            const rows = face.split('\n');
            const m = /^([A-Za-z]+)\s+(r\d+)\s+—\s+(.+)$/.exec(rows[0].trim());
            if (!m) continue;
            const category = m[1].toLowerCase(), pos = m[2], title = m[3].trim();
            const requirement = rows.slice(1).map(l => l.trim()).filter(l => l && !/^\*/.test(l)).join(' ');
            const rw = (REW[category] || REW.warfare)(age);
            out.push({
                id: `DD-MS${age}-${category.slice(0, 3).toUpperCase()}-${pos}`,
                age, position: pos, category, title, ...rw, requirement,
                source: `${rel} Age ${age} ${category} ${pos}`,
            });
        }
    }
    return out;
}

/** Defying Destiny 4 Trade Cards (cards/dd-trade-cards.md), stored separately from the 44 base cards. */
function parseDdTradeCards() {
    const rel = 'cards/dd-trade-cards.md';
    if (!fs.existsSync(files(rel))) return [];
    const text = read(rel);
    const out = [];
    const canonNode = raw => {
        const maritime = /\s+M$/.test(raw.trim());
        const name0 = raw.trim().replace(/\s+M$/, '').trim();
        const name = name0 === 'English Ch.' ? 'English Channel' : name0;
        const aliasId = TRADE_NODE_ALIAS[name.toLowerCase()] || TRADE_NODE_ALIAS[name0.toLowerCase()];
        const id = aliasId || slug(name);
        return { name, id, maritime };
    };
    const PROV_FIX = { 'Östergötaland': 'Östergötland', 'Xi’an': "Xi'an" };
    const parseProv = raw => {
        const plus = (raw.match(/\+/g) || []).length;
        const name0 = raw.replace(/\+/g, '').trim();
        const name = PROV_FIX[name0] || name0;
        return { name, id: slug(name), plus };
    };
    for (const block of text.split(/\n## (r\d+)\s+—\s+/).slice(1).reduce((a, v, i) => {
        if (i % 2 === 0) a.push([v]); else a[a.length - 1].push(v); return a;
    }, [])) {
        const [position, rest] = block;
        const lines = rest.split('\n');
        const hm = /^(T\d+-\d+)\s+(.+)$/.exec(lines[0].trim());
        if (!hm) continue;
        const printedId = hm[1], goodRaw = hm[2].trim();
        const id = printedId === 'T12-3' ? 'T12-3-DD' : printedId;
        const star = /\*/.test(goodRaw), dagger = /†/.test(goodRaw);
        const good = goodRaw.replace(/[*†]/g, '').trim();
        const body = lines.slice(1).join('\n');
        const contMatch = /Континенты:\s*([^.]+)/i.exec(body);
        const continents = contMatch && !/нет/i.test(contMatch[1])
            ? contMatch[1].split(',').map(x => Number(x.trim())).filter(Boolean) : [];
        const rows = [];
        for (const rm of body.matchAll(/(\d+)\s*(?:\+|–\s*(\d+))\s*→\s*(\d+)\s*\/\s*(\d+)/g)) {
            rows.push({
                power: { min: Number(rm[1]), max: rm[2] ? Number(rm[2]) : null },
                regular: Number(rm[3]), expanded: Number(rm[4]),
            });
        }
        const nodes = [];
        for (const line of lines.filter(l => /^\|/.test(l.trim()))) {
            const cells = line.split('|').slice(1, -1).map(c => c.trim());
            if (cells.length < 2 || /^Trade Node$|^---/.test(cells[0])) continue;
            const secMatch = /^(.+?)\s*\(([^)]+)\)$/.exec(cells[0]);
            const primary = canonNode(secMatch ? secMatch[1] : cells[0]);
            const sec = secMatch ? canonNode(secMatch[2]) : null;
            const provinces = cells[1].split(';').map(parseProv).filter(p => p.name);
            nodes.push({
                name: primary.name, id: primary.id, maritime: primary.maritime,
                grey: false,
                secondary: sec ? { name: sec.name, id: sec.id, maritime: sec.maritime,
                    grey: false, secondary: true, requirement: null } : null,
                requirement: null, provinces, greyProvinces: false,
            });
        }
        out.push({ id, printedId, position, good, continents, dagger, star,
            gold: false, slaves: false, rows, oneColumn: false, nodes,
            requirement: null, source: rel + ' ' + position });
    }
    return out;
}

/** Defying Destiny 8 New Bot Realms (Deck removals from dd/dd-variants.md). */
function parseDdBots() {
    const rel = 'dd/dd-variants.md';
    if (!fs.existsSync(files(rel))) return [];
    const text = read(rel);
    const out = [];
    // "| Bot | Realm(s) | Setup Card(s) | Manpower | Bot Deck removals (Age I / II / III / IV*) |":
    // four groups of four card numbers separated by "·", one group per Age.
    for (const line of text.split('\n')) {
        const m = /^\|\s*([A-Za-z]+Bot)\s*\|\s*([^|]*)\|\s*([^|]*)\|\s*([^|]*)\|\s*([^|]*)\|/.exec(line);
        if (!m) continue;
        const id = slug(m[1].replace(/Bot$/, ''));
        const realms = (m[2].match(/›([A-Za-z' -]+)/g) || []).map(x => slug(x.replace(/^›/, '').trim()));
        const setupCards = m[3].match(/\d{3}-\d/g) || [];
        const manpower = /\+(\d)/.test(m[4]) ? Number(/\+(\d)/.exec(m[4])[1]) : 0;
        const groups = m[5].split('·').map(g => (g.match(/\d+/g) || []).map(n => n.padStart(2, '0')));
        out.push({
            id, name: m[1].trim(), realms, setupCards, manpower,
            removed: { I: groups[0] || [], II: groups[1] || [], III: groups[2] || [], IV: groups[3] || [] },
            source: rel,
        });
    }
    // The printed special Military Actions of these Bots (dd-variants.md, "Дополнительно").
    const special = {
        horde: { raid: { nodes: { 1: 'Kiev', 2: 'Kiev', 3: 'Astrakhan', 4: 'Astrakhan', 5: 'Kazan', 6: 'Kazan' }, prestige: 2 } },
        barbary: { raid: { nodes: { 1: 'Sevilla', 2: 'Sevilla', 3: 'Genoa', 4: 'Genoa', 5: 'Adriatic Sea', 6: 'Adriatic Sea' }, prestige: 2 } },
        teutonic: { cleanseHeresy: { manpower: 1 } },
    };
    for (const bot of out) {
        if (!special[bot.id]) continue;
        if (text.includes('RAID (' + bot.name) || text.includes('CLEANSE HERESY (' + bot.name)) Object.assign(bot, special[bot.id]);
        // Bots with no Realm column play the Realm of their name (NorwayBot → ›Norway).
    }
    for (const bot of out) if (!bot.realms.length) bot.realms = [bot.id === 'teutonic' ? 'teutonic-order' : bot.id];
    return out;
}

function parseIdeasAndMissions() {
    const dir = 'cards';
    const names = fs.readdirSync(files(dir));
    const ideas = [];
    for (const name of names.filter(n => /^ideas-.*\.md$/.test(n)).sort()) ideas.push(...parseIdeaSheet(name));
    const missions = [];
    for (const name of names.filter(n => /^missions-.*\.md$/.test(n)).sort()) missions.push(...parseMissionSheet(name));
    // The Defying Destiny Realm-specific sheets: their IDs are the Realm's own
    // 1A/2A/… and must never be pooled with the Generic deck's same numbers.
    for (const name of names.filter(n => /^dd-missions-.*\.md$/.test(n)).sort()) {
        missions.push(...parseDdMissions(name));
    }
    for (const name of names.filter(n => /^dd-generic-missions-.*\.md$/.test(n)).sort()) {
        missions.push(...parseDdGenericMissions(name));
    }
    // Milestones are faces of a sheet per Age, one sheet each.
    const milestones = [];
    for (const name of names.filter(n => /^milestones-age-\d\.md$/.test(n)).sort()) milestones.push(...parseMilestoneSheet(name));
    for (const mission of missions) mission.reward = missionReward(mission);
    const { ddIdeas, governmentForms } = parseDdIdeasAndGov();
    const ddMilestones = parseDdMilestones();
    return { ideas, ddIdeas, governmentForms, missions, milestones, ddMilestones };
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
    // Setup tables abbreviate Champagne with its first five letters.
    'champag.': 'champagne',
    'champag': 'champagne',
    'eng. ch.': 'english-channel',
    'e. indies': 'east-indies',
    'n. amer.': 'n-america',
    // The card prints the node accent-less, the tables with Polish letters.
    'krakow': 'krakow',
    'kraków': 'krakow',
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
    return { name, id: tradeNodeId(name), maritime, grey, secondary, requirement };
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
        const capital = year => {
            if (!r['y' + year]) return null;
            const pair = r.capitalArea.split('/').map(s => s.trim());
            return pair.length === 1 ? pair[0] : pair[year === 1444 ? 0 : 1];
        };
        const capitals = { capitalArea1444: capital(1444), capitalArea1618: capital(1618) };
        const prev = byId.get(r.id);
        if (!prev) { byId.set(r.id, { ...r, ...capitals, boards: [r.board] }); continue; }
        // The same Realm may be listed on two boards (a capital on the other map).
        prev.boards.push(r.board);
        if (r.y1444 && !prev.y1444) prev.y1444 = r.y1444;
        if (r.y1618 && !prev.y1618) prev.y1618 = r.y1618;
        for (const key of ['capitalArea1444', 'capitalArea1618']) {
            if (capitals[key] && prev[key] && capitals[key] !== prev[key]) throw new Error(`${r.id}: two ${key} values`);
            if (capitals[key]) prev[key] = capitals[key];
        }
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
        // A Realm with no 1444 tax AND no 1444 setup card never sat at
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
            capitalArea: r.capitalArea1444 || r.capitalArea1618 || r.capitalArea,
            capitalArea1444: r.capitalArea1444 || null,
            capitalArea1618: r.capitalArea1618 || null,
            religion1444: r.y1444 ? r.y1444.religion : null,
            tax1444,
            hasVassalToken: r.y1444 ? !!r.y1444.vassal : null,
            overlord1444: r.y1444 ? r.y1444.overlord : null,
            marker1444: r.marker || '',
            religion1618: r.y1618 ? r.y1618.religion : null,
            tax1618: r.y1618 ? r.y1618.tax : null,
            overlord1618: r.y1618 ? r.y1618.overlord : null,
            printed: { y1444: r.y1444 ? r.y1444.printed : null, y1618: r.y1618 ? r.y1618.printed : null },
            setup,
            // The 1618 card of the same Realm, when a Scenario table prints it.
            setup1618: r.setup1618 || null,
            set,
            source: r.source,
        };
    }).sort((a, b) => a.id.localeCompare(b.id));

    // The 1618 Setup Cards, as the Scenario tables print them. A Scenario that
    // prints a full "Player Realm Setups" table (S3-08) overrides the cards.
    loadAreaKeys();
    attachSetup1618(realms);
    // `→ Burgundy` in the aid is a printed name: link it to an id when one exists.
    for (const r of realms) {
        for (const year of [1444, 1618]) {
            const needle = String(r['overlord' + year] || '').replace(/[*()]/g, '').trim().toLowerCase();
            r['overlordId' + year] = needle
                ? (realms.find(x => x.name.replace(/[*()]/g, '').trim().toLowerCase() === needle) || {}).id || null
                : null;
        }
    }

    const symbols = parseSymbols().map(s => {
        const base = SYMBOL_ICON[s.id] || s.id;
        return { ...s, icon: base };
    });

    // Abbreviations of the rulebook (CB, DoW, MC…) name a rule, they are not drawn.
    const TERMS = new Set(['cb', 'dow', 'cta', 'mc', 'nc', 'pr', 'npr', 'dnpr', 'hre']);
    const symbols2 = symbols.map(s2 => TERMS.has(s2.id) ? { ...s2, kind: 'term', icon: null } : s2);

    const ddSetups = parseDdSetupCards();
    for (const [id, card] of ddSetups) {
        const r = realms.find(x => x.id === id);
        if (r) r.setupDd = card;
    }
    const actionCards = parseActionCards();
    const geography = buildGeography(ROOT);
    const tradeCards = parseTradeCards();
    const ddTradeCards = parseDdTradeCards();
    const curia = parseCuria(realms);
    const scenarios = parseScenarios(realms, setups, new Map(actionCards.cards.map(c => [c.id, c])), ddSetups);
    // A Scenario table prints "(Setup Card 016-1)" and may then omit the size the
    // card prints (S2-06 writes "Constantinople" where 016-1 marks it Large): the
    // sizes are the card's own fact, so a row that names its card borrows them.
    fillSizesFromSetupCards(scenarios.scenarios, new Map([...ddSetups, ...setups]));
    for (const scenario of scenarios.scenarios) for (const area of scenario.offLimitsAreas || []) {
        if (!Object.hasOwn(geography.adjacency, area)) throw new Error(`${scenario.id}: unknown off-limits Area ${area}`);
    }
    const bots = parseBots();
    const ddBots = parseDdBots();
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
        geography: Object.fromEntries(Object.entries(geography.years).map(([year, data]) => [year, {
            areas: data.areas.length, provinces: Object.keys(data.province).length,
            territories: data.areas.filter(a => a.territory).length, capitals: data.capitals.length,
            faiths: Object.keys(data.faiths).length, ports: Object.keys(data.ports).length,
            hreProvinces: data.hre.provinces.length,
        }])),
        landLinks: geography.edges.length,
        seaZones: geography.seas.zones.length,
        seaConnections: geography.seas.connections.length,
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
        'trade.json': { version: 1, source: 'cards/trade-*.md', alias: TRADE_NODE_ALIAS, cards: tradeCards, ddCards: ddTradeCards },
        'geography.json': geography,
        'events.json': { version: 1, source: 'cards/dd-events-*.md (Event Cards, p. 39-41)',
            cards: parseEvents(realms).map(card => ({ ...card, program: scriptEvent(card) || eventProgram(card) })) },
        'curia.json': { version: 1,
            source: 'scenarios/scenarios-{i-s1,ii-s2,iii-s3}-*.md, dd/dd-s4-*.md (the printed Papal Curia of each Scenario)',
            scenarios: curia.scenarios },
        'scenarios.json': { version: 1,
            source: 'scenarios/scenarios-{i-s1,ii-s2,iii-s3}-*.md, dd/dd-s4-*.md (Key Information + Setup Instructions)',
            scenarios: scenarios.scenarios },
        'bots.json': { version: 1,
            source: 'cards/bot-deck.md, rules/solo-bot-01-03-setup-sequence-choices.md, dd/dd-variants.md',
            deck: bots.deck, levels: bots.levels, facts: bots.facts, ddBots },
        'targeting.json': { version: 1,
            source: 'boards/bot-targeting-*.md (the Targeting Charts of the Bot Realms)',
            bots: targeting.bots },
        'ideas.json': { version: 1, source: 'cards/ideas-*.md, cards/missions-*.md, cards/milestones-age-*.md, cards/dd-*.md',
            ideas: extra.ideas, ddIdeas: extra.ddIdeas, governmentForms: extra.governmentForms,
            missions: extra.missions, milestones: extra.milestones, ddMilestones: extra.ddMilestones },
        // §17.4 has two printed decks: the base sheet's ten cards and the Deluxe
        // add-on's six. They are numbered independently, so each card keeps its own
        // id space (`PS-*` and `PSB-*`) and its own source line.
        'powerstruggles.json': { version: 1, source: 'cards/dd-power-struggles.md + cards/power-struggles-fronts.md (§17.4)',
            cards: parsePowerStruggles().concat(parsePowerStrugglesBase()) },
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
