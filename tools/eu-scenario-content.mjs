// Extraction inputs reviewed against the base Scenario Books I and II.
// This module never runs in the browser. It records exceptions which are not
// regular table rows; tables and printed card ids are still read from Markdown.
// The Western Europe board ends inside Prussia/Royal Hungary/Hungarian Plain.
// Its remaining provinces are explicitly excluded, never inferred from an Area
// centre or from the geographic atlas projection (base-board image x≈4409).
const WESTERN_ONLY = {
    closedRegions: ['Восточная Европа и Поволжье', 'Кавказ', 'Анатолия, Левант и Египет', 'Северная и Центральная Азия'],
    closedAreas: ['FINLAND', 'OSTROBOTHNIA', 'ESTONIA & LIVONIA', 'LITHUANIA', 'MAZOVIA & MALOPOLSKA',
        'AEGEAN ARCHIPELAGO', 'GREECE', 'MACEDONIA & THRACE', 'MOLDAVIA', 'SERBIA & ALBANIA', 'TRANSYLVANIA', 'WALLACHIA & BULGARIA', 'CYRENAICA'],
    closedProvinces: ['Königsberg', 'Marienburg', 'Osterode', 'Szepes', 'Szabolcs'],
    closedSeas: ['GULF OF BOTHNIA', 'AEGEAN SEA', 'BLACK SEA', 'EASTERN MEDITERRANEAN', 'CASPIAN SEA'],
};
export const SCENARIO_CONTENT = {
    'S1-00': { ...WESTERN_ONLY, normalEndTriggers: false,
        firstPlayer: 'france', noReplace: true,
        fixedMissions: { france: ['1A', '1B'], castile: ['1A', '1B'], england: ['1A', '1C'] },
        disabled: ['explore', 'colonize', 'stateReligion', 'research', 'papalAction', 'cardinal',
            'electEmperor', 'nprEmperor', 'leaveHre', 'rejoinHre', 'raiseAuthority', 'imperialAuthority',
            'coreToken', 'subjugate'],
        features: { ideas: false, curia: false, hre: false, vassals: false, secondary: false, distant: false },
        eventOptions: { '11A-1': ['B'] },
        milestones: ['Full Cabinet', 'Build a Trade Fleet', 'Dynastic Ties', 'Victorious in Battle'],
        removeActions: ['ADM-01', 'ADM-02', 'ADM-07', 'ADM-08', 'DIP-02', 'DIP-05', 'DIP-06', 'DIP-07', 'MIL-01', 'MIL-03', 'MIL-05', 'MIL-06', 'MIL-09'],
    },
    'S1-01': { ...WESTERN_ONLY },
    'S1-02': { ...WESTERN_ONLY, requiredBots: ['austria'], forbiddenVassals: ['england', 'aragon'], noElections: true,
        closedRegions: [...WESTERN_ONLY.closedRegions, 'Британия и Ирландия', 'Иберия и Атлантические острова', 'Северная Африка'] },
    'S1-03': { ...WESTERN_ONLY, firstRound: 3, tradeReturn: [2], startingIdeas: { portugal: ['Quest for the New World'], bots: ['Quest for the New World'] } },
    'S1-04': { ...WESTERN_ONLY, extraPower: 2, startingPrestige: { england: 10, austria: 5 } },
    'S1-05': { ...WESTERN_ONLY, forbiddenVassals: ['england'], permanentAlliance: ['castile', 'aragon'], extraPower: 3, powerCap: 5, roundsPerAge: 6, roundsPerHalf: 3, eventDisplay: 4 },
    'S1-06': { ...WESTERN_ONLY, requiredBots: ['austria', 'denmark'], noElections: true,
        instantProvinces: ['København', 'Wien', 'Paris'],
        // Denmark has B-Events in the base scenario, not the Scandinavian variant.
        botEventReplacements: { denmark: { '151B': '104-1', '159B': '104-2', '255B': '204-1', '259B': '204-2', '360B': '304-1', '358B': '304-2' } },
    },
    'S2-01': {},
    'S2-02': { tradeRemove: ['T22-1'],
        closedRegions: ['Британия и Ирландия', 'Франция и Нидерланды', 'Иберия и Атлантические острова'],
        closedAreas: ['NORTHERN MOROCCO', 'SOUTHERN MOROCCO', 'ALGIERS', 'NORTH SAHARA'],
        closedSeas: ['WESTERN MEDITERRANEAN'],
    },
    'S2-03': { objectives: ['Athína', 'Baleares', 'Cyprus', 'Firenze', 'Genova', 'Napoli', 'Provence', 'Rhodes', 'Tangiers', 'Tunis'], tradeRemove: ['T09-1', 'T16-1'], tradeReturn: [2, 3],
        closedRegions: ['Британия и Ирландия', 'Скандинавия и Финляндия', 'Северная и Центральная Азия'],
        closedAreas: ['NETHERLANDS', 'FLANDERS & WALLONIA', 'RHINELAND', 'BOHEMIA', 'BAVARIA & SWABIA',
            'BRANDENBURG', 'LOWER SAXONY', 'POMERANIA', 'SAXONY', 'WESTPHALIA',
            'ROYAL HUNGARY', 'HUNGARIAN PLAIN', 'TRANSYLVANIA'],
    },
    'S2-04': { startingPrestige: { 'brandenburg-prussia': 10 }, manpowerBonus: { 'brandenburg-prussia': 2 }, noMissions: true, extraPower: 4, powerCap: 5, eventDisplay: 6,
        closedRegions: ['Северная и Центральная Азия'],
        closedAreas: ['AYDIN', 'NORTHERN ANATOLIA', 'KARAMAN', 'RUM', 'TRANSCAUCASIA', 'KURDISTAN', 'IRAQ'] },
    'S2-05': { normalEndTriggers: false, realmNames: { castile: 'Habsburgs', brandenburg: 'Protestant League' },
        coreRealms: { castile: ['castile', 'austria'] }, eventRealms: { austria: 'castile' },
        capitals: { castile: 'Madrid', ottomans: 'Constantinople' }, tradeReturn: [1],
        noMissions: true, extraPower: 2, closedRegions: ['Северная и Центральная Азия'],
        closedAreas: ['FINLAND', 'OSTROBOTHNIA', 'ESTONIA & LIVONIA', 'LITHUANIA', 'WHITE RUTHENIA',
            'RED RUTHENIA', 'WESTERN UKRAINE', 'EASTERN UKRAINE'] },
    'S2-06': { startingDucats: { byzantium: 20 }, manpowerBonus: { venice: 1 }, noDistantIdeas: true, requiredBots: ['ottomans', 'venice'], tierMissions: true },
    'S2-07': { startingCards: ['DIP-05-1', 'DIP-07-1'], botRemove: { france: ['3', '4', '11', '12'] }, botStartingPower: { france: 5 }, requiredBots: ['austria', 'france'], tierMissions: true, firstPlayer: 'ulm', startAge: 1 },
};

/** One named heading, bounded by the next heading of equal or higher level.
 * In particular, the base ## Event Decks cannot absorb ### decks of a variant. */
export function scenarioSection(text, name, level) {
    const re = new RegExp('^' + '#'.repeat(level) + ' ' + name + '\\s*$', 'im');
    const match = re.exec(text);
    if (!match) return '';
    const rest = text.slice(match.index + match[0].length);
    const end = new RegExp('^#{1,' + level + '} ', 'm').exec(rest);
    return end ? rest.slice(0, end.index) : rest;
}

/** Deck markers change the origin of subsequent labels. Underlining identifies
 * starting candidates, never silently an entire dealt hand. */
export function scenarioMissionDecks(text, named) {
    const decks = {}, completed = {};
    for (const line of text.split('\n')) {
        const row = /^\s*-?\s*(?:\*\*)?›([^:<]+):\**\s*(.+)$/.exec(line);
        if (!row) continue;
        const realm = named(row[1].replace(/\*/g, '').replace(/\s*\(.*$/, '').trim());
        if (!realm) continue;
        let body = row[2];
        const done = /\((?:completed:\s*)?((?:\d[A-Z][,\s]*)+)\)/i.exec(body);
        if (done) { completed[realm] = done[1].match(/\d[A-Z]/g) || []; body = body.slice(0, done.index); }
        if (/^None\b/i.test(body)) { decks[realm] = []; continue; }
        let deck = 'native';
        const cards = [];
        for (const token of body.matchAll(/(Native|Generic|Gen\.?)\s*:\s*|(<u>\s*)?(\d[A-Z])(?:\s*<\/u>)?/gi)) {
            if (token[1]) { deck = /^Native$/i.test(token[1]) ? 'native' : 'generic'; continue; }
            cards.push({ deck, label: token[3].toUpperCase(), start: !!token[2] });
        }
        if (cards.length) decks[realm] = cards;
    }
    return { decks, completed };
}

export function scenarioEventDecks(text) {
    const section = scenarioSection(text, 'Event Decks?', 2);
    const ageNo = { I: 1, II: 2, III: 3, IV: 4 }, out = [];
    // Parentheses on S2-07 contain an alternative Bot, NOT extra base cards.
    const ids = cell => (cell.replace(/\([^)]*\)/g, '').match(/\b\d{2,3}[AB]?(?:-\d)?\b/g) || [])
        .map(id => id === '44-1' ? '44A-1' : id);
    for (const line of section.split('\n')) {
        const cells = line.split('|').slice(1, -1);
        if (cells.length < 3) continue;
        const age = /Age\s+(IV|III|II|I)\b/.exec(cells[0]);
        if (age) out.push({ age: ageNo[age[1]], first: ids(cells[1]), second: ids(cells[2]), optional: /optional/i.test(cells[0]) });
    }
    if (!out.length) {
        const age = /\*\*Age\s+(IV|III|II|I):\*\*\s*([^\n]+)/.exec(section);
        if (age) out.push({ age: ageNo[age[1]], first: ids(age[2]), second: [], optional: false });
    }
    return out.length ? out.filter(d => !d.optional) : null;
}

/** S2-04 has separately shuffled ROUNDS, not the two halves of one Age. */
export function scenarioRoundEvents(text) {
    const section = scenarioSection(text, 'Event Decks?', 2);
    const rounds = [];
    for (const line of section.split('\n')) {
        const m = /^\|\s*(\d+)(?:st|nd|rd|th) Round\s*\|([^|]+)\|/.exec(line);
        if (m) rounds.push({ round: Number(m[1]), cards: m[2].match(/\b\d{2,3}[AB]?(?:-\d)?\b/g) || [] });
    }
    return rounds;
}

/** Convert the prose setup blocks in Book I to the same columns as Book II. */
export function scenarioSetupRows(text) {
    const parts = text.split(/^###\s+›?(?=[A-Z])/m).slice(1);
    return parts.map(part => {
        const [head, ...lines] = part.split('\n');
        const end = lines.findIndex(l => /^#{1,3} /.test(l));
        const body = (end < 0 ? lines : lines.slice(0, end)).join('\n').replace(/~~[^~]*~~/g, '');
        const field = name => (new RegExp('\\*\\*' + name + ':\\*\\*\\s*([^\\n]+)').exec(body) || [])[1] || '';
        const clean = value => value.replace(/\*\*/g, '').replace(/Not on Setup Card:\s*/g, '');
        const provinces = clean(field('Provinces')).replace(/\[Town\]/g, 't').replace(/\[Vassal token\]/g, 'v');
        if (!provinces) return '';
        const relations = clean(field('State Religion') + '; ' + field('Relations'))
            .replace(/Distant\s+/g, '').replace(/\[Core(?: tokens?)?\]/g, 'F');
        let military = clean(field('Military'));
        // The Dutch fleet lists eight sea zones once, with a shared unit count.
        const each = /(\d+) L\. Ships? in each of:\s*(.+)$/.exec(military);
        if (each) military = military.slice(0, each.index) + each[2].split(',').map(sea => sea.trim() + ' (' + each[1] + ' L. Ship)').join(', ');
        return '| ›' + head + ' | ' + provinces + ' | ' + clean(field('Influence')) + ' | Imperial [Influence]: '
            + clean(field('Imperial Influence')) + ' | State Religion: ' + relations
            + ' | <: ' + field('Colonists') + ' | ' + field('Merchants') + ' | ' + military + ' |';
    }).filter(Boolean).join('\n');
}

/** Shared opening facts read from bounded setup paragraphs, not later variants. */
export function scenarioOpening(text, named, areaName) {
    const setup = scenarioSection(text, '(?:Setup Instructions|Setup Notes)', 2);
    const emp = /›([^\n]+?) is the Emperor of the HRE[,\s]*(?:\(starting (?:at|with) \+|with \+)(\d)/.exec(setup);
    const left = /Place \[Not HRE\] in ([^.]+)\./i.exec(setup);
    const notHre = left ? left[1].split(/,|\band\b/).map(areaName).filter(Boolean) : [];
    const faiths = {};
    for (const m of scenarioSection(setup, 'Religion', 3).matchAll(/([A-Za-z &]+) is (Catholic|Protestant)/g)) {
        const area = areaName(m[1]); if (area) faiths[area] = m[2].toLowerCase();
    }
    const ideaText = scenarioSection(setup, 'Ideas on Display[^\n]*', 3);
    const ideas = [];
    for (const m of ideaText.matchAll(/“([^”]+)”\s*\(([^)]+)\)/g)) {
        const owners = m[2].includes('all') ? ['all'] : m[2].split(',').map(t => named(t.replace(/›/g, '').trim())).filter(Boolean);
        const except = /except\s*›([^,]+)/.exec(m[2]);
        ideas.push({ title: m[1] === 'QftNW' ? 'Quest for the New World' : m[1], owners,
            except: except ? named(except[1]) : null });
    }
    const rows = ideaText ? (/4 x 3/.test(setup) ? 4 : 3) : null;
    const extra = scenarioSection(setup, 'Extra NPR Manpower', 3);
    const list = /tokens? on ([^.]+)\./.exec(extra);
    const extraNpr = list ? list[1].split(/,|\band\b/).map(t => t.trim()).filter(Boolean) : [];
    return { emperor: emp ? { realm: named(emp[1].replace(/\s*\([^)]*\)/g, '').trim()), authority: Number(emp[2]) } : null,
        notHre, faiths, ideas, rows, extraNpr };
}

// The solo scenarios print their own twelve tiered Missions, not a two-card
// hand drawn from the Realm deck. The prose below is read from that same page;
// only the executable requirements/rewards are recorded here.
const fx = (op, args = {}) => ({ op, ...args });
const gain = values => fx('gain', { values });
const areas = (...names) => ({ kind: 'areas', names });
const claim = (selector, count = 'all', upTo = false) => fx('claim', { selector, count, upTo });
const may = (...steps) => fx('choice', { choices: [{ id: 'yes', steps: steps.flat() }, { id: 'no', steps: [] }] });
const either = (...steps) => fx('choice', { choices: steps.map((s, i) => ({ id: String(i), steps: [s].flat() })) });
const when = (condition, ...steps) => fx('if', { condition, steps });
const action = (action, args = {}) => fx('action', { action, ...args });
const expand = names => fx('expand', { selector: { kind: 'nodes', ...(names ? { names } : {}) }, count: 1 });
const seaClaim = (...seas) => claim({ kind: 'areas', seas }, 1);
const power = amount => fx('power', { amount });
const imperialUnrest = () => fx('unrest', { selector: { kind: 'towns', owner: 'emperor' }, count: 3, upTo: true });
const SOLO_MISSIONS = {
    'S2-06': {
        '1A': [{ fullAreas: ['GREECE', 'MACEDONIA & THRACE'], vassals: true }, [fx('core', { selector: areas('MACEDONIA & THRACE') }), claim(areas('SERBIA & ALBANIA', 'WALLACHIA & BULGARIA')), gain({ manpowerBonus: 1 })]],
        '1B': [{ trade: { power: 6 } }, [may(fx('pay', { values: { adm: 1 } }), expand(['Black Sea', 'Alexandria']))]],
        '2A': [{ all: [{ count: 7, areasBySea: ['AEGEAN SEA'] }, { count: 4, areas: ['GREECE', 'AEGEAN ARCHIPELAGO'] }, { peace: true }] }, [claim(areas('CYPRUS', 'SICILY')), seaClaim('BLACK SEA')]],
        '2B': [{ count: 6, areas: ['DALMATIA', 'CROATIA & BOSNIA', 'SERBIA & ALBANIA', 'WALLACHIA & BULGARIA'] }, [claim(areas('VENETIA', 'NAPLES', 'CENTRAL ITALY'))]],
        '2C': [{ faithAreas: ['NORTHERN ANATOLIA', 'AYDIN', 'RUM', 'KARAMAN'], count: 2 }, [claim(areas('SYRIA', 'PALESTINE'))]],
        '3A': [{ owns: ['Napoli'], vassals: true }, [claim(areas('CORSICA & SARDINIA', 'SICILY'))]],
        '3B': [{ owns: ['Venezia'], occupied: true }, [fx('reduceTown', { selector: { kind: 'towns', owner: 'any', names: ['Venezia'], includeOccupied: true } }), gain({ ducats: 15 })]],
        '3C': [{ owns: ['Al-Quds'] }, [claim(areas('EGYPT')), when({ faith: 'orthodox' }, fx('draw')), when({ faith: 'catholic' }, gain({ cardinal: 1 }))]],
        '3D': [{ owns: ['Roma'] }, [claim(areas('LOMBARDY'))]],
        '4A': [{ owns: ['Roma', 'Constantinople', 'Iskandariyya', 'Halab', 'Al-Quds'] }, [fx('convertChristianRealm')]],
        '4B': [{ coastalEach: ['WESTERN MEDITERRANEAN', 'GULF OF LION', 'CENTRAL MEDITERRANEAN', 'ADRIATIC SEA', 'EASTERN MEDITERRANEAN', 'AEGEAN SEA'], count: 4, vassals: true }, [gain({ ducats: 2 }), may(expand())]],
        '4C': [{ all: [{ count: 4, areas: ['ANDALUCIA', 'ARAGON', 'CASTILE'] }, { count: 4, areas: ['AQUITAINE', 'LANGUEDOC', 'BURGUNDY', 'LOIRE', 'SEINE'] }] }, [claim(areas('ANDALUCIA', 'ARAGON', 'CASTILE', 'AQUITAINE', 'LANGUEDOC', 'BURGUNDY', 'LOIRE', 'SEINE'), 4, true)]],
    },
    'S2-07': {
        '1A': [{ spentSpyNetwork: true }, [fx('botCards', { count: 3, discard: true })]],
        '1B': [{ annexRealm: ['saxony', 'bavaria', 'switzerland'] }, [either(fx('influence', { amount: 3, selector: { kind: 'areas' } }), gain({ dip: 2 }))]],
        '1C': [{ trade: { power: 3, nodes: ['Saxony', 'Wien'] } }, [action('trade')]],
        '2A': [{ vassalTokens: 10 }, [imperialUnrest()]],
        '2B': [{ fleet: { galley: 6, heavyShip: 1 } }, [claim({ kind: 'areas', near: 'self', seaOnly: true }, 1), action('naval')]],
        '2C': [{ shipsByRealm: { type: 'lightShip', count: 3, realm: 'england' } }, [either(action('trade'), fx('removePirates', { count: 2 }))]],
        '2D': [{ trade: { power: 3, nodes: ['Adriatic Sea'] } }, [either(gain({ dip: 2 }), seaClaim('ADRIATIC SEA'))]],
        '3A': [{ owns: ['Venezia'] }, [either(gain({ mil: 2 }), fx('develop', { selector: { kind: 'towns', owner: 'self', small: true, coastal: true }, count: 1 }))]],
        '3B': [{ cores: ['ottomans', 'sweden'], count: 3, vassals: true }, [power(3)]],
        '3C': [{ trade: { power: 3, nodes: ['English Channel'] } }, [claim({ kind: 'areas', seas: ['ENGLISH CHANNEL', 'NORTH SEA'] }, 2)]],
        '4A': [{ allVassals: true }, [imperialUnrest()]],
        '4B': [{ originalElectors: true }, [power(3)]],
    },
};
export function scenarioTierMissions(text, id) {
    const spec = SOLO_MISSIONS[id]; if (!spec) return [];
    return Object.entries(spec).map(([mark, [condition, script]]) => {
        const escaped = mark.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const block = new RegExp('^- \\*\\*' + escaped + ' ([^\\n]+)\\n([\\s\\S]*?)(?=^- \\*\\*|^##|(?![\\s\\S]))', 'm').exec(text);
        if (!block) throw new Error(id + ': missing tier Mission ' + mark);
        const heading = block[1], body = block[2];
        const title = heading.replace(/[“”"]/g, '').replace(/\s*[–—-]\s*\d+\*\*.*$/, '').trim();
        const prestige = Number(/[–—-]\s*(\d+)/.exec(heading)?.[1]);
        const requirement = /(?:Requirements|R):\s*([^\n]+)/.exec(body)?.[1];
        const effect = /(?:Effects|E):\s*([^\n]+)/.exec(body)?.[1];
        if (!prestige || !requirement || !effect) throw new Error(id + '/' + mark + ': incomplete tier Mission');
        return { id: id + '-' + mark, realm: id === 'S2-06' ? 'byzantium' : 'ulm', tier: Number(mark[0]), mark, title, prestige,
            requirement, condition, reward: { text: effect, script }, source: 'scenarios/scenarios-ii-' + id.toLowerCase() + '.md' };
    });
}
