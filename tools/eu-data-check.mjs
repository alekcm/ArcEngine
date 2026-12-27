// ============================================================================
//  eu-data-check.mjs — is the extracted data whole, linked and complete?
// ----------------------------------------------------------------------------
//  node tools/eu-data-check.mjs            check, print the coverage report
//  node tools/eu-data-check.mjs --strict   a coverage gap is a failure
//
//  Checks structure, cross-references and drift against the trusted editable
//  sources (including all four geography files):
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
import { build, write } from './eu-extract.mjs';
import { validateGeography, resolveProvince, resolveArea, YEARS } from './eu-geography.mjs';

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
    // §6/§7.2: the bottom half must be usable — an Advisor needs its type, skill
    // and upkeep, a Leader its skills and a printed price for a General.
    const ch = c.character || {};
    if (ch.kind === 'advisor') {
        if (!['adm', 'dip', 'mil'].includes(ch.type)) fail(`${c.id}: советник без типа власти`);
        if (!(ch.skill >= 1 && ch.skill <= 3)) fail(`${c.id}: советник без навыка 1–3`);
        if (!(ch.upkeep >= 1)) fail(`${c.id}: советник без печатного содержания`);
    } else if (ch.kind === 'leader') {
        if (!ch.skills || !('adm' in ch.skills)) fail(`${c.id}: лидер без навыков 3/1/2`);
        if (ch.appoint === undefined) fail(`${c.id}: лидер без печатной цены генерала`);
        if (ch.appoint === null && ch.dice) fail(`${c.id}: генерал без цены, но с боевыми кубиками`);
        if (ch.appoint !== null && !ch.dice && !/Advisor/i.test(ch.advisor || '')) {
            // A General that adds no dice is legal (a Ruler-only Leader), so this
            // is a note, not a failure — but a price with no dice is worth seeing.
            warn(`${c.id}: лидер за ${ch.appoint} MP без боевых кубиков`);
        }
    }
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

// --- 1d. Trade cards --------------------------------------------------------
// §12.1-12.2: every face names 2-3 Trade Nodes, each with Key Provinces, and the
// printed income table of three rows. A node the setup cards place a Merchant in
// must be a node of the deck — otherwise a Merchant stands where no card can pay.
const trade = read('trade.json');
const tradeIds = new Set();
const nodeIds = new Set();
let nodeCount = 0;
for (const c of trade.cards) {
    if (tradeIds.has(c.id)) fail(`дубль id торговой карты: ${c.id}`);
    tradeIds.add(c.id);
    if (!c.good) fail(`${c.id}: нет названия товара`);
    if (!c.nodes.length) fail(`${c.id}: нет ни одного торгового узла`);
    for (const n of c.nodes) {
        nodeCount += 1;
        nodeIds.add(n.id);
        if (n.secondary) nodeIds.add(n.secondary.id);
        for (const p of n.provinces) if (!p.name) fail(`${c.id}: ключевая провинция без имени`);
        if (!n.provinces.length) fail(`${c.id} / ${n.name}: узел без ключевых провинций`);
    }
    if (c.rows.length !== 3) fail(`${c.id}: строк дохода ${c.rows.length}, а на лице их 3`);
    // The printed bands are the same on every card: 6+, 3-5, 1-2.
    const bands = c.rows.map(r => `${r.power.min}-${r.power.max === null ? '+' : r.power.max}`).join(' ');
    if (bands !== '6-+ 3-5 1-2') fail(`${c.id}: полосы дохода «${bands}»`);
    // The income of a card never falls as Trade Power grows.
    for (let i = 1; i < c.rows.length; i++) {
        if (c.rows[i].regular >= c.rows[i - 1].regular) fail(`${c.id}: доход не убывает сверху вниз`);
    }
    const expanded = c.rows.filter(r => r.expanded !== null).length;
    if (expanded !== 0 && expanded !== 3) fail(`${c.id}: расширенный столбец заполнен не целиком`);
    if (c.gold && !c.oneColumn) fail(`${c.id}: на Gold-карте один столбец дохода (правила 12.1)`);
    for (const continent of c.continents) {
        if (!(continent >= 1 && continent <= 4)) fail(`${c.id}: континент ${continent}`);
    }
}
if (tradeIds.size !== 44) fail(`в trade.json ${tradeIds.size} карт, а по листам их 44`);
if (report.tradeCards !== tradeIds.size) fail(`отчёт извлечения говорит ${report.tradeCards} торговых карт`);
if (report.tradeNodes !== [...nodeIds].filter(id => trade.cards.some(c => c.nodes.some(n => n.id === id))).length) {
    fail(`отчёт извлечения говорит ${report.tradeNodes} основных узлов`);
}
// A Merchant of a setup card stands in a node the deck must print (§12.4). The
// setup cards abbreviate ("Champ.", "Eng. Ch."), so the name is matched by its
// first word, and only when one node answers it — the same reading as
// EUTrade.nodeId, kept here as a check and not as a second rule.
const nodeNames = [];
for (const c of trade.cards) {
    for (const n of c.nodes) {
        nodeNames.push(n);
        if (n.secondary) nodeNames.push(n.secondary);
    }
}
const nodeOfName = raw => {
    const text = String(raw || '').trim().toLowerCase();
    if (!text) return null;
    const alias = (trade.alias || {})[text];
    if (alias) return nodeNames.find(n => n.id === alias) || null;
    const exact = nodeNames.find(n => n.name.toLowerCase() === text || n.id === text);
    if (exact) return exact;
    const first = text.split(/[\s.&]+/)[0];
    const byFirst = [...new Set(nodeNames
        .filter(n => n.name.toLowerCase().split(/[\s.&]+/)[0] === first).map(n => n.id))];
    return byFirst.length === 1 ? nodeNames.find(n => n.id === byFirst[0]) : null;
};
for (const [short, id] of Object.entries(trade.alias || {})) {
    if (!nodeNames.some(n => n.id === id)) fail(`сокращение узла «${short}» ссылается на несуществующий ${id}`);
}
for (const r of realms) {
    for (const merchant of (r.setup || {}).merchants || []) {
        if (!nodeOfName(merchant)) fail(`купец «${merchant}» (${r.id}) стоит в узле, которого нет в колоде`, r.source);
    }
}

// --- 2. Setup cards ---------------------------------------------------------
const playable = realms.filter(r => r.setup);
for (const r of playable) {
    const s = r.setup;
    if (!s.provinces.length && !s.areas?.length && !s.distantProvinces?.length && !s.provinceChoice) fail(`${r.name}: в стартовой карте нет провинций`);
    if (s.ruler && !s.ruler.interregnum && !s.ruler.council && !s.ruler.name) {
        fail(`${r.name}: персонаж без имени и без пометки Interregnum/совета`, r.source);
    }
    if (!Array.isArray(s.influence)) fail(`${r.name}: потерян список Influence`, r.source);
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

// --- 2b. The approved land/sea geography, both printed board sides -----------
const geography = read('geography.json');
for (const error of validateGeography(geography)) fail(error);
for (const year of YEARS) {
    const s = geography.years[year], names = s.areas.map(a => a.name);
    for (const realm of realms) {
        const capital = realm['capitalArea' + year];
        if (capital && !resolveArea(capital, names, geography.areaAliases)) {
            fail(`${realm.id}: неизвестная столичная область ${capital} (${year})`);
        }
        if (realm['tax' + year] !== null && !capital) fail(`${realm.id}: нет столичной области (${year})`);
    }
    const counts = report.geography && report.geography[year];
    if (!counts || counts.areas !== s.areas.length || counts.provinces !== Object.keys(s.province).length
        || counts.territories !== s.areas.filter(a => a.territory).length
        || counts.capitals !== s.capitals.length || counts.faiths !== Object.keys(s.faiths).length
        || counts.ports !== Object.keys(s.ports).length || counts.hreProvinces !== s.hre.provinces.length) {
        fail(`${year}: отчёт географии разошёлся с данными`);
    }
}
const opening = geography.years[geography.defaultYear];
// A card is checked against the BOARD SIDE it is played on: S2-04/S2-05 print
// 1618 cards, whose Town sizes are the 1618 board's, not 1444's.
const sideOf = card => (card && card.set === '1618' ? geography.years[1618] : opening);
const areaNames = opening.areas.map(a => a.name);
const seaNames = geography.seas.zones.map(z => z.name);
// A card is checked as a card, wherever it is printed: the book's default one
// for a Realm, or the row a Scenario's own table prints (S2-01's Ottomans, whose
// printed Influence line sits in the vassal column). Two Scenarios that print
// different cards for one Realm are checked apart, and only the cards of ONE
// Scenario may not claim the same Province twice.
function checkCard(label, setup, owners, scenario = false) {
    if (setup.provinceChoice && (!setup.provinceOptions?.length || setup.provinces.length)) {
        fail(`${label}: выбор провинций смешан с владениями`);
    }
    // An entry is either a Town (`{name}`) or a whole printed Area (`{area}`);
    // the Area is checked against the board's Areas, its Towns are not guessed.
    const lists = [setup.provinces, setup.vassals, setup.distantProvinces, ...(setup.provinceOptions || [])];
    const board = sideOf(setup);
    const place = raw => resolveProvince(raw, board) || board.areas.find(a => a.territory && a.name === resolveArea(raw, board.areas.map(a => a.name), geography.areaAliases))?.name;
    for (const p of lists.flat().filter(p => p && p.name)) {
        const name = place(p.name);
        if (!name) { fail(`${label}: стартовая провинция «${p.name}» не найдена`); continue; }
        if (!scenario && board.provinces[name] && p.large !== (board.provinces[name].size === 'large')) {
            fail(`${label}/${p.name}: размер на карте настройки не совпал со справочником ${setup.set || 1444}`);
        }
    }
    for (const p of setup.provinces.concat(setup.distantProvinces).filter(t => t && t.area)) {
        if (!resolveArea(p.area, board.areas.map(a => a.name), geography.areaAliases)) {
            fail(`${label}: стартовая область «${p.area}» не найдена`);
        }
    }
    for (const p of setup.provinces.concat(setup.distantProvinces).filter(p => p && p.name)) {
        const name = place(p.name);
        if (!name) continue;
        if (owners && owners.has(name) && owners.get(name) !== label) {
            fail(`${name}: стартовые карты задают разных владельцев (${owners.get(name)} и ${label})`);
        }
        if (owners) owners.set(name, label);
    }
    for (const i of setup.influence.concat(setup.imperialInfluence)) {
        if (!resolveArea(i.area, areaNames, geography.areaAliases)) fail(`${label}: влияние вне карты — ${i.area}`);
    }
    for (const m of setup.military) {
        if (/^NOT ON MAP$/i.test(m.where) && !/Ship|Galley/i.test(m.what)) continue;
        const names = /Ship|Galley|Galleys/i.test(m.what) ? seaNames : areaNames;
        const aliases = names === seaNames ? geography.seas.aliases : geography.areaAliases;
        if (!resolveArea(m.where, names, aliases)) fail(`${label}: войска вне карты — ${m.where}`);
    }
}
const scenarios = read('scenarios.json');
const setupOwners = new Map();
for (const r of playable) {
    // A default taken from a later Scenario is an alternate setup, not another
    // simultaneous owner in the 1444 base setup (e.g. the two Spains).
    const alternate = /scenarios\//.test(r.setup.source || '');
    checkCard(r.id, r.setup, alternate ? null : setupOwners, alternate);
}
// A Scenario card stands for its own table: checked on its own, with only the
// rows of that same Scenario sharing the owner map.
for (const sc of scenarios.scenarios) {
    const owners = new Map();
    for (const [realmId, card] of Object.entries(sc.setups || {})) {
        checkCard(`${sc.id}/${realmId}`, card, owners, true);
        if (!card.provinces.length && !card.areas?.length && !card.distantProvinces?.length && !card.provinceChoice) fail(`${sc.id}/${realmId}: в карте сценария нет провинций`);
    }
}
for (const [id, zones] of Object.entries(geography.seas.tradeZones)) {
    if (!nodeIds.has(id)) fail(`морские зоны ссылаются на торговый узел ${id}, которого нет в колоде`);
    if (!zones.length || zones.some(n => !seaNames.includes(n))) fail(`${id}: неизвестная торговая морская зона`);
}
for (const card of trade.cards) for (const node of card.nodes) for (const p of node.provinces) {
    // Some Key Provinces are Territories on one or both starting sides. Keep
    // them as such; never manufacture Towns just to complete the trade list.
    const present = YEARS.some(year => {
        const s = geography.years[year];
        return resolveProvince(p.name, s) || s.areas.some(a => a.territory
            && resolveArea(p.name, areaNames, geography.areaAliases) === a.name);
    });
    if (!present) fail(`${card.id}/${node.name}: ключевая провинция ${p.name} не найдена ни на одной стороне`);
}
if (report.landLinks !== geography.edges.length || report.seaZones !== geography.seas.zones.length
    || report.seaConnections !== geography.seas.connections.length) fail('отчёт связей карты разошёлся с данными');

// --- 2c. Event Cards (§16) --------------------------------------------------
const events = read('events.json');
const evIds = new Set();
for (const c of events.cards) {
    if (evIds.has(c.id)) fail(`событие ${c.id} разобрано дважды`);
    evIds.add(c.id);
    if (!(c.age >= 1 && c.age <= 4)) fail(`событие ${c.id}: нет эпохи`);
    if (!c.mark) fail(`событие ${c.id}: нет маркера (1/2/X)`);
    if (!c.title) fail(`событие ${c.id}: нет названия`);
    if (!c.options.length && !c.text) fail(`событие ${c.id}: ни текста, ни вариантов`);
    const seenChoice = new Set();
    const keys = new Set();
    for (const o of c.options) {
        if (!['A', 'B'].includes(o.choice)) fail(`событие ${c.id}: вариант «${o.choice}»`);
        if (!o.key || keys.has(o.key)) fail(`событие ${c.id}: вариант без ключа или с повтором ключа`);
        keys.add(o.key);
        if (seenChoice.has(o.choice) && !c.misprint) {
            fail(`событие ${c.id}: вариант ${o.choice} повторяется без пометки misprint`);
        }
        seenChoice.add(o.choice);
        if (!o.text) fail(`событие ${c.id}: вариант ${o.choice} без текста`);
    }
    if (c.misprint && seenChoice.size === c.options.length) fail(`событие ${c.id}: misprint без повтора буквы`);
    if (c.kind === 'realm' && !c.realm) fail(`событие ${c.id}: державное, но без державы`);
    if (c.kind !== 'realm' && c.realm) fail(`событие ${c.id}: общее, но с державой ${c.realm}`);
}
// A Realm-specific Event of a Realm the 1444 aid never names (Persia is on the
// 1618 side) has nowhere to land: its card is printed, its Realm is not in play.
// That is a gap of the scenario, so it is named here and never filled in.
const eventRealmGap = new Set();
for (const c of events.cards.filter(c => c.realm)) {
    if (!realms.some(r => r.id === c.realm)) eventRealmGap.add(c.realmName + ' (' + c.realm + ')');
}
if (eventRealmGap.size) {
    fail(`события держав, которых нет в справочнике: ${[...eventRealmGap].join(', ')} — такие карты в колоду не попадут`);
}
// §16.5: every symbol printed along the bottom edge of a card has to be read as
// one of the twelve the section names, in the order the card prints them; a card
// that prints a note nobody recognised is a card this build would resolve quietly.
const EFFECT_KEYS = new Set(['unrest', 'native', 'lostAtSea', 'pirates', 'cardinal',
    'attrition', 'disloyal', 'dnpr', 'religious', 'revolution', 'powerStruggle']);
const MORTALITY = new Set(['квадрат', 'круг', 'крест', 'треугольник', '']);
for (const c of events.cards) {
    const printed = (c.secondary || '').trim();
    const read = c.effects || { keys: [], mortality: '', colours: [] };
    if (!printed && read.keys.length) fail(`событие ${c.id}: символы прочитаны, а напечатанных нет`);
    if (printed && !read.keys.length) fail(`событие ${c.id}: вторичные эффекты напечатаны, но не прочитаны: ${printed}`);
    if (/Activate Power Struggle/i.test(printed) && !read.keys.includes('powerStruggle')) {
        fail(`событие ${c.id}: потерян Activate Power Struggle`);
    }
    const powerColour = /Activate Power Struggle \(значок (белый|серый)\)/i.exec(printed);
    const expectedColour = powerColour ? (powerColour[1].toLowerCase() === 'белый' ? 'white' : 'gray') : undefined;
    if (read.powerStruggleColour !== expectedColour) fail(`событие ${c.id}: цвет Activate Power Struggle разошёлся с источником`);
    for (const key of read.keys) {
        if (!EFFECT_KEYS.has(key)) fail(`событие ${c.id}: символ «${key}» не назван в §16.5`);
    }
    if (!MORTALITY.has(read.mortality || '')) fail(`событие ${c.id}: смертность «${read.mortality}» — не печатная фигура`);
    if (/character mortality/i.test(printed) && !read.mortality) {
        fail(`событие ${c.id}: смертность напечатана без фигуры`);
    }
}
const symbolCards = events.cards.filter(c => (c.effects || {}).keys.length).length;
const misprints = events.cards.filter(c => c.misprint).map(c => c.id);
if (misprints.length) warn(`на картах событий повторяется буква варианта (как напечатано): ${misprints.join(', ')}`);
const perAge = [1, 2, 3, 4].map(a => events.cards.filter(c => c.age === a).length);
if (perAge.some(n => n === 0)) fail('в одной из эпох нет событий: ' + perAge.join('/'));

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

// --- 4. Source -> JSON -> runtime drift ------------------------------------------------------
const stale = write(build(), { check: true });
if (stale.length) fail('JSON устарел относительно источников: ' + stale.join(', ') + '; запустите node tools/eu-extract.mjs');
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
    ['торговые карты', trade.cards.length, 44],
    ['торговые узлы (упоминаний на картах)', nodeCount, 0],
    ...YEARS.flatMap(year => [
        ['области ' + year, geography.years[year].areas.length, 0],
        ['провинции ' + year, Object.keys(geography.years[year].provinces).length, 0],
        ['территории ' + year, geography.years[year].areas.filter(a => a.territory).length, 0],
    ]),
    ['сухопутные связи', geography.edges.length, 0],
    ['морские зоны', geography.seas.zones.length, 0],
    ['буквенные морские переходы', geography.seas.connections.length, 0],
];

console.log('\n' + C.cyn + C.b + '  EU4 — данные' + C.r);
console.log(C.dim + `  ${realms.length} держав, ${playable.length} играбельных, ${cards.cards.length} карт действий, ` +
    `${trade.cards.length} торговых карт, ${[...nodeIds].length} узлов, ` +
    `${icons.symbols.length} символов памятки, ${icons.canonical.length} канонических иконок, ` +
    `${report.tokens} обозначений / ${report.tokensTotal} употреблений` + C.r + '\n');

for (const [label, got, want] of coverage) {
    const ok = want === 0 ? true : got >= want;
    if (strict && !ok) fail(`${label}: покрытие ${got}, требуется ${want}`);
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
