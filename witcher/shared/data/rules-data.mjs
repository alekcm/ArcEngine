// ============================================================================
//  Witcher: Old World — rule tables that are not cards.
//  Every table carries the source it was read from; tools/audit.test.mjs re-reads
//  those sources and fails if a number here drifts from the Markdown.
// ============================================================================

import { SK_LOC_ACTIONS, SK_LOC_ACTION_TEXT } from './skellige-data.mjs';
import { MAGES, MAGE_TROPHIES } from './mages-data.mjs';
import { POTIONS } from './gen-data.mjs';
import { MUTAGENS } from './trail-data.mjs';

/** Schools: hero name (Начальные колоды.md), home location (Игровой стол.md), colour of the board art. */
export const SCHOOLS = {
    wolf: { name: 'Волк', school: 'Школа Волка', hero: 'Эрим', home: 3, color: '#8a6a4a', spec: 'Владение мечом', model: 'Witcher/Ведьмаки/Волк.obj', base: true },
    cat: { name: 'Кот', school: 'Школа Кота', hero: 'Кайлар', home: 17, color: '#4b4f8f', spec: 'Прыть', model: 'Witcher/Ведьмаки/Кошка.obj', base: true },
    bear: { name: 'Медведь', school: 'Школа Медведя', hero: 'Ауфар', home: 10, color: '#a8382f', spec: 'Доспехи', model: 'Witcher/Ведьмаки/Медведь.obj', base: true },
    viper: { name: 'Змея', school: 'Школа Змеи', hero: 'Джаспер', home: 15, color: '#3f7f4a', spec: 'Отравленный клинок', model: 'Witcher/Ведьмаки/Змея.obj', base: true },
    griffin: { name: 'Грифон', school: 'Школа Грифона', hero: 'Годрик', home: 1, color: '#c9a640', spec: 'Магия', model: 'Witcher/Ведьмаки/Грифон.obj', base: true },
    // «Цири и доп. события», p. 4: home school is Каэр Морхен (3), shared with the Wolf.
    ciri: { name: 'Цири', school: 'Дитя Старшей Крови', hero: 'Цири', home: 3, color: '#d9dde6', spec: 'Старшая Кровь', model: 'Witcher/Ведьмаки/Цири.obj', exp: 'ciri' },
    // «По следу монстра», p. 3: the Manticore school, home Бехельт Нар (0).
    manticore: { name: 'Мантикора', school: 'Школа Мантикоры', hero: 'Алувар', home: 0, color: '#d9792b', spec: 'Быстрый метаболизм', model: 'Witcher/Ведьмаки/Мантикора.obj', exp: 'trail:manticore' },
    // «Чародеи» (p. 4): the start location is chosen at setup (a free school location) — `p.home`.
    ...Object.fromEntries(Object.values(MAGES).map(m => [m.id, {
        name: m.hero, school: m.title, hero: m.hero, home: null, color: m.color, spec: m.spec, model: `Witcher/Маги/${m.hero}.obj`, exp: 'mages', mage: true,
    }])),
};
/** A saved character name can be a stale mage hero after switching schools; carry the selection forward. */
export const normalizeMageName = (name, school) => {
    const target = SCHOOLS[school];
    const mageName = Object.values(SCHOOLS).some(sc => sc.mage && sc.hero === name);
    return target?.mage && mageName ? target.hero : name;
};
/** A bot is named after the hero it plays: a mage bot is called by its mage, a witcher bot by a
 *  free witcher name (never «Ламберт, чародей»). */
export function botName(seats, school, idx = null) {
    const target = SCHOOLS[school];
    if (target?.mage) return target.hero;
    const used = new Set(seats.filter((_, i) => i !== idx).map(s => s.name));
    return BOT_NAMES.find(n => !used.has(n)) || BOT_NAMES[seats.length % BOT_NAMES.length];
}
export const MAGE_ORDER = ['alzur', 'ardea', 'gehira', 'otar', 'philippa'];
export const isMage = (p) => !!(p && SCHOOLS[p.school] && SCHOOLS[p.school].mage);
export const SCHOOL_ORDER = ['wolf', 'cat', 'bear', 'viper', 'griffin'];

/** Specialization tables, levels I..V (Ведьмаки/Планшеты.md). */
/** The alternative balance's Cat «Прыть»: the mulligan picks per specialization level I..V (fight.mjs). */
export const CAT_MULLIGAN = [1, 2, 3, 3, 3];
export const SPEC_TABLE = {
    wolf: [[1, 0], [1, 1], [1, 2], [2, 2], [2, 2]],      // damage, draw — after a combo of 3+ cards
    viper: [[3, 0], [2, 1], [4, 1], [4, 2], [4, 2]],     // look, send to discard
    cat: [[1, 1], [3, 1], [3, 2], [3, 3], [3, 3]],       // look, take — first fight turn
    bear: [[0, 1], [1, 1], [1, 2], [2, 2], [2, 2]],      // shield+, draw — automatic at shield 0
    griffin: [['top', 2], ['top', 1], ['top', 0], ['any', 0], ['any', 0]], // take from discard, then discard
    ciri: [[0, -1], [0, 1], [1, 1], [2, 1], [2, 1]],     // «Старшая Кровь» link: damage, draw at the end of the fight turn
    manticore: [[2, 1, 0], [1, 1, 0], [1, 1, 2], [1, 2, 2], [1, 2, 2]], // «Быстрый метаболизм»: discard elixirs, damage, draw
    // «Чародеи» (Маги/Планшеты.md): Альзур/Филиппа — die modifier; Ардея — energy, draw; Гехира —
    // damage, energy (for 1 card of the hand); Отар — barrier, energy (first fight turn).
    ...Object.fromEntries(Object.values(MAGES).map(m => [m.id, m.table])),
};

/** Skill value -> effect (Планшеты.md «Общие значения навыков»): combat draw, defence max shield, alchemy elixirs per fight. */
export const SKILL_VALUE = [0, 1, 2, 3, 4, 4];
/** Witcher level reached -> cards drawn at once (Планшеты.md). */
export const LEVEL_DRAW = { 2: 1, 3: 1, 4: 2, 5: 2 };
export const SKILLS = ['combat', 'defense', 'alchemy', 'spec'];
export const SKILL_NAME = { combat: 'Сражение', defense: 'Защита', alchemy: 'Алхимия', spec: 'Специализация' };
/** «Чародеи» (p. 6): a mage has Мудрость instead of Защита (the same skill slot `defense`). */
export const skillName = (p, s) => (s === 'defense' && isMage(p) ? 'Мудрость' : SKILL_NAME[s]);

/** Starting cards and gold by turn order (База.md p. 8). */
export const START_RES = {
    1: [[5, 3]],
    2: [[3, 2], [5, 4]],
    3: [[3, 2], [4, 4], [5, 6]],
    4: [[2, 4], [3, 5], [4, 6], [5, 7]],
    5: [[2, 5], [3, 5], [4, 5], [4, 7], [5, 7]],
};

/** Row cost modifiers, slot 1 (left) .. 6 (right) (Игровой стол.md). */
export const ROW_MODS = [1, 1, 0, 0, 0, -1];

/** Trophy track: gold for defeating a player at this position, exhaustion on reaching it (Игровой стол.md). */
export const TRACK_GOLD = [1, 2, 3, 3];
export const EXHAUST = [0, 1, 2, 3];
export const TROPHIES_TO_WIN = 4;

/** Witcher trophies (Ведьмаки/Трофеи.md): 4 cards per school, WITCHER-TROPHY-01..28 in this order.
 *  The effect is the same on all four cards of a school (texts: gen-data WITCHERTROPHIES). */
export const WTROPHY_ORDER = ['wolf', 'cat', 'bear', 'viper', 'griffin', 'manticore', 'ciri'];
/** The 4 trophy card ids of a school (or Цири; «Чародеи»: MAGE-TROPHY-01..20 of a mage). */
export const wtrophyCards = (school) => {
    const m = MAGE_TROPHIES.filter(t => t.mage === school);
    if (m.length) return m.map(t => t.id);
    const i = WTROPHY_ORDER.indexOf(school); return i < 0 ? [] : [1, 2, 3, 4].map(k => `WITCHER-TROPHY-${String(i * 4 + k).padStart(2, '0')}`);
};

export const HAND_LIMIT = 7;
export const ELIXIR_LIMIT = 4;
export const PHASE3_HAND = 3;

/** Location action kinds keyed by board number (Игровой стол.md, База.md pp. 35–36). */
export const LOC_ACTIONS = {
    0: { kind: 'school' }, 1: { kind: 'school' }, 3: { kind: 'school' }, 10: { kind: 'school' }, 15: { kind: 'school' }, 17: { kind: 'school' },
    2: { kind: 'hunt' }, 13: { kind: 'hunt' },
    4: { kind: 'raise', skill: 'alchemy' }, 5: { kind: 'raise', skill: 'defense' }, 12: { kind: 'raise', skill: 'spec' }, 18: { kind: 'raise', skill: 'combat' },
    6: { kind: 'poker' }, 14: { kind: 'poker' },
    7: { kind: 'poor' },
    8: { kind: 'swap' },
    9: { kind: 'elixir' }, 11: { kind: 'elixir' }, 16: { kind: 'elixir' },
    // «Скеллиге»: the islands (skellige-data.mjs).
    ...SK_LOC_ACTIONS,
};
export const LOC_ACTION_TEXT = {
    school: 'Тренировка в школе: навык +1 за (навык + 1) золота',
    hunt: '+1 золото и задание на выслеживание',
    raise: 'Повысить навык, если он не выше уровня ведьмака',
    poker: 'Покер с горожанами: ставка 1 золото, выигрыш 3',
    poor: 'Если 0 золота: +1 золото; убрать до 2 карт ряда',
    swap: 'Убрать карту из руки и взять из ряда карту дороже не более чем на 1',
    elixir: '+1 эликсир',
    ...SK_LOC_ACTION_TEXT,
};

export const TERRAINS = ['forest', 'mountain', 'water'];
export const TERRAIN_NAME = { forest: 'Лес', mountain: 'Горы', water: 'Вода', joker: 'Джокер' };
export const COLOR_NAME = { blue: 'Быстрая атака', red: 'Мощная атака', green: 'Защитный приём', purple: 'Атакующий Знак', yellow: 'Защитный Знак', grey: 'Серая карта' };
export const COLOR_SHORT = { blue: 'синяя', red: 'красная', green: 'зелёная', purple: 'фиолетовая', yellow: 'жёлтая', grey: 'серая' };

/** Seat colours for player bases/UI, in school order — the school colour is the base of the miniature. */
export const BOT_NAMES = ['Весемир', 'Ламберт', 'Эскель', 'Койон', 'Лето'];

/** Base game monster pool: MON-01..28 (28 cards, База.md p. 4). 29 Кащей and 30 Тролль are expansions; Сирена is excluded. */
export const BASE_MONSTERS = Array.from({ length: 28 }, (_, i) => 'MON-' + String(i + 1).padStart(2, '0'));

// ---------------------------------------------------------------------------------------------
// Game modes and house rules (lobby). «Кастомная игра»: the host toggles each rule freely.
// «Игра на MMR»: every rule is forced on, so rated games are always played the same way.
// ---------------------------------------------------------------------------------------------
export const GAME_MODES = {
    custom: { name: 'Кастомная игра', text: 'Правила стола выбираются свободно.' },
    mmr: { name: 'Игра на MMR', text: 'Рейтинговая партия: все правила стола включены и не меняются.' },
};
export const HOUSE_RULES = [
    { id: 'openEvents', name: 'Открытые последствия', text: 'Последствия обоих вариантов карты события видны до выбора.' },
];
/** Lobby settings → { mode, rules } with MMR forcing every rule on. */
/** Expansions that can already be switched on in the lobby. */
export const TRAIL_PART_IDS = ['bombs', 'manticore', 'troll', 'mutagens', 'unique', 'masters', 'vuln'];
export const EXPANSIONS_READY = ['legendary', 'ciri', 'skellige', 'mages', 'trail', ...TRAIL_PART_IDS.map(x => 'trail:' + x)];
/** «Легендарная охота» settings carried in the expansion list (see legend-data.mjs legendOpts). */
const LEGEND_SUB = /^legendary:(A|mon:(golem|cyclops|toad|fiend|unseen|icegiant|gaunter|kayran)|solo:(easy|normal|hard))$/;
/** Keeps known ids; the «По следу монстра» parts only together with 'trail'. A bare 'trail'
 *  (saves made before the parts existed) means the bombs only. */
export function normalizeExp(exp) {
    if (!Array.isArray(exp)) return [];
    let out = EXPANSIONS_READY.filter(x => exp.includes(x));
    if (!out.includes('trail')) out = out.filter(x => !x.startsWith('trail:'));
    else if (!out.some(x => x.startsWith('trail:'))) out.push('trail:bombs');
    if (out.includes('legendary')) {
        const subs = exp.filter(x => typeof x === 'string' && LEGEND_SUB.test(x));
        const mon = subs.filter(x => x.startsWith('legendary:mon:')).pop();
        const solo = subs.filter(x => x.startsWith('legendary:solo:')).pop();
        out.push(...(subs.includes('legendary:A') ? ['legendary:A'] : []), ...(mon ? [mon] : []), ...(solo ? [solo] : []));
    }
    if (out.includes('mages') && exp.includes('mages:koshchei')) out.push('mages:koshchei');
    return [...new Set(out)];
}
/** Mandatory content and MMR hunting, enforced at the room boundary. */
export function normalizeLobbyExp(exp, mode = 'custom') {
    const parts = ['trail', ...TRAIL_PART_IDS.map(x => 'trail:' + x), 'ciri', 'mages', 'skellige', 'mages:koshchei'];
    const requested = [...(Array.isArray(exp) ? exp : []), ...parts];
    if (mode === 'mmr') requested.push('legendary');
    const normalized = normalizeExp(requested);
    // MMR uses the standard Legendary Hunt setup (side B) and classic turn order.
    return mode === 'mmr' ? normalized.filter(x => x !== 'legendary:A') : normalized;
}
/** Is a «По следу монстра» part on? `s` is a state/view (with .exp) or an exp array. */
export const trailOn = (s, part) => { const e = Array.isArray(s) ? s : (s && s.exp) || []; return e.includes('trail') && (e.includes('trail:' + part) || (part === 'bombs' && !e.some(x => x.startsWith('trail:')))); };

export function normalizeRules(mode, rules = {}) {
    const m = GAME_MODES[mode] ? mode : 'custom';
    const out = {};
    for (const r of HOUSE_RULES) out[r.id] = m === 'mmr' ? true : !!rules[r.id];
    return { mode: m, rules: out };
}

// -------------------------------------------------------------------------------------------
// Alternative balance (альтернативный баланс): a separate lobby setting, not a house rule
// (modes.test.mjs pins normalizeRules to exactly the printed house-rule ids). Design notes and
// the reasoning for each change live in docs/witcher/02-decisions.md.
// -------------------------------------------------------------------------------------------

/** The two balances the lobby can choose from; `classic` reproduces the printed rules. */
export const BALANCES = {
    classic: { name: 'Классический баланс', text: 'Правила по книгам: «Сражение» даёт добор в ходе битвы, зелья в городах и за события — случайные, за уровень — карты колоды.' },
    alt: {
        name: 'Альтернативный баланс',
        text: '«Сражение» в начале битвы добирает до 0/1/2/3 карт в руке по уровню навыка (I–V: 0/0/1/2/3/3), если в руке на начало боя меньше, и даёт добор по уровню персонажа; Алхимия при росте выбирает рецепт зелья и 2 мутагена из 5; навык Защиты — карту в сброс за рост; в городах с зельем — выбор 1 из 3 случайных; после битвы эликсиры возвращаются по навыку Алхимии (1 уровень: 1 за 2 золота, 2: 1 за 1, 3: 2 по 1, 4: 2 — первое бесплатно, второе за 1; трофей навыка — 4 бесплатно); вид бомбы при взятии — из 3 случайных. Трофей Дагона считается в счёте трофеев.',
    },
};
/** Keeps a known balance id (saves made before the setting existed are classic). */
export const normalizeBalance = (b) => (BALANCES[b] ? b : 'classic');
/** Is the alternative balance on? Accepts a state, a view or a plain balance id. */
export const altOn = (s) => (typeof s === 'string' ? s : s && s.balance) === 'alt';

/** Mage renames of the potion cards (point 12): the card keeps its id and effect. */
export const MAGE_POTION_NAME = {
    'POTION-01': 'Состав на основе Рубедо',
    'POTION-02': 'Состав на основе Нигредо',
    'POTION-03': 'Состав на основе Вермильона',
    'POTION-04': 'Состав на основе Фульгуры',
    'POTION-05': 'Состав на основе Каэлума',
    'POTION-06': 'Состав на основе Эфира',
    'POTION-07': 'Состав на основе Ребиса',
};
/** Mage renames of the mutagen cards (runes); keyed by the printed MUT-NN id. */
/** Mage rune conditions: the witcher's card colours named as the mage's spell directions (Чародеи, p. 5):
 *  red — fire, blue — water, green — earth, yellow — air, purple — mind. Longest phrases first. */
const MAGE_COND_PHRASES = [
    ['карта защитного приёма (зелёная)', 'карта заклинания земли (зелёная)'],
    ['карты защитного приёма (зелёной)', 'карты заклинания земли (зелёной)'],
    ['карты защитных приёмов (зелёных)', 'карты заклинаний земли (зелёных)'],
    ['карты быстрых атак (синих)', 'карты заклинаний воды (синих)'],
    ['карта быстрой атаки (синяя)', 'карта заклинания воды (синяя)'],
    ['картой мощной атаки (красной)', 'картой заклинания огня (красной)'],
    ['карта мощной атаки (красная)', 'карта заклинания огня (красная)'],
    ['карты атакующего Знака (фиолетовой)', 'карты заклинания разума (фиолетовой)'],
    ['картой атакующего Знака (фиолетовой)', 'картой заклинания разума (фиолетовой)'],
    ['карта атакующего Знака (фиолетовая)', 'карта заклинания разума (фиолетовая)'],
    ['карты защитных Знаков (жёлтых)', 'карты заклинаний воздуха (жёлтых)'],
    ['карта защитного Знака (жёлтая)', 'карта заклинания воздуха (жёлтая)'],
    ['карты атакующих Знаков (фиолетовых)', 'карты заклинаний разума (фиолетовых)'],
    ['увеличила ваш щит до вашего максимума', 'увеличила вашу энергию до максимума'],
    ['увеличить ваш уровень щита', 'увеличить ваш уровень энергии'],
];
/** The rune's condition text for a mage. */
export const mageCond = (text) => MAGE_COND_PHRASES.reduce((t, [a, b]) => t.split(a).join(b), text);
export const MAGE_GLYPH_NAME = {
    'MUT-01': 'Руна Даждьбог', 'MUT-06': 'Руна Даждьбог', 'MUT-13': 'Руна Даждьбог',
    'MUT-02': 'Руна Девана', 'MUT-05': 'Руна Девана', 'MUT-11': 'Руна Девана',
    'MUT-03': 'Руна Зоря', 'MUT-09': 'Руна Зоря', 'MUT-15': 'Руна Зоря',
    'MUT-04': 'Руна Марена', 'MUT-07': 'Руна Марена', 'MUT-14': 'Руна Марена',
    'MUT-08': 'Руна Стрибог', 'MUT-10': 'Руна Стрибог', 'MUT-12': 'Руна Стрибог',
};
const POTION_BY_ID = Object.fromEntries(POTIONS.map(p => [p.id, p]));
const MUTAGEN_BY_ID = Object.fromEntries(MUTAGENS.map(m => [m.id, m]));
/** Display name of an elixir/potion instance (`POTION-01#3` or a base id); mages under the
 *  alternative balance see the alchemical names. */
export function potionName(state, owner, inst) {
    const id = String(inst || '').split('#')[0];
    if (altOn(state) && isMage(owner) && MAGE_POTION_NAME[id]) return MAGE_POTION_NAME[id];
    return (POTION_BY_ID[id] && POTION_BY_ID[id].name) || id;
}
/** Display name of a mutagen: mages under the alternative balance see glyphs. */
export function mutagenName(state, owner, id) {
    const key = String(id || '');
    if (altOn(state) && isMage(owner) && MAGE_GLYPH_NAME[key]) return MAGE_GLYPH_NAME[key];
    return (MUTAGEN_BY_ID[key] && MUTAGEN_BY_ID[key].name) || key;
}
/** Category nouns for the HUD/prompts: «Эликсиры»/«Мутагены» become «Алхимические
 *  составы»/«Руны» for mages under the alternative balance. */
export function elixirCategory(state, owner) {
    return altOn(state) && isMage(owner) ? 'Алхимические составы' : 'Эликсиры';
}
export function mutagenCategory(state, owner) {
    return altOn(state) && isMage(owner) ? 'Руны' : 'Мутагены';
}
/**
 * The alternative balance's changed card texts. A trophy keeps its printed wording on the card
 * unless the balance rewrites the effect itself (the reader sees what the card actually does).
 */
export const ALT_TROPHY_TEXT = {
    // «Кладбищенская баба»: look at 3 elixirs and take 2 of them, not 1 (turn.mjs elixirLook3).
    'MON-25': 'Каждый раз, когда вы должны взять эликсир, вместо этого посмотрите 3 верхние карты из колоды эликсиров и возьмите 2 из них. Остальные просмотренные карты поместите под низ колоды эликсиров.',
};
/** The trophy text a reader of this table should see: the alternative balance wins over print. */
export function trophyText(state, id, base) {
    return (altOn(state) && ALT_TROPHY_TEXT[id]) || base;
}

/** The alternative balance recipe upgrades: the improved potion text for the recipe-choice
 *  hover preview (client only). `<span class="upg">` marks what changes against print; green
 *  is applied nowhere else — ordinary potion cards always show the printed text plainly. */
export const POTION_UP_TEXT = {
    'POTION-01': 'Увеличьте свой уровень щита на <span class="upg">2</span>. В конце этого хода битвы возьмите на 1 карту меньше.',
    'POTION-02': 'Сбросьте 1 карту из руки, чтобы нанести <span class="upg">3</span> урона.',
    'POTION-03': 'Нанесите <span class="upg">2</span> урона. В этот ход битвы вы можете разыграть комбинацию только из 1 карты.',
    'POTION-04': 'Возьмите 2 карты из своей колоды <span class="upg">без потери щита</span>.',
    'POTION-05': 'В этот ход битвы добавьте в комбинацию ещё 1 карту из руки, даже если её цвет не совпадает ни с одной связью предыдущей карты — <span class="upg">в любом месте комбинации, а не только в конце</span>.',
    'POTION-06': 'Если у вас в руке <span class="upg">2</span> карты или меньше, возьмите 2 карты из своей колоды.',
    'POTION-07': 'Если у вас в руке 2 карты или меньше, возьмите 1 карту <span class="upg">любую из своего сброса</span>.',
};
