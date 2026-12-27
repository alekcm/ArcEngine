// Reviewed executable annotations for printed base-game rewards. This is an
// extraction input, not a runtime rule engine. Amounts and alternatives below
// come from the cited mission sheet; unannotated text remains unsupported.
const gain = (field, amount) => ({ op: 'gain', field, amount });
const pick = (op, selector, amount = 1, count = 1) => ({ op, selector, amount, count });
const areas = (...names) => ({ kind: 'areas', names });
const adjacent = (names, extra = {}) => ({ kind: 'adjacent', names, ...extra });
const own = extra => ({ kind: 'own', ...extra });
const claim = selector => pick('claim', selector);
const influence = (amount, selector) => pick('influence', selector, amount);
const unrest = (amount, names) => pick('unrest', { kind: 'unrest', names }, -1, amount);
const core = (selector = own({ full: true }), count = 1) => pick('core', selector, 1, count);
const ships = (type, amount, names) => pick('ships', { kind: 'seas', names }, amount, 1);
const light = (amount, ...names) => ({ ...ships('lightShip', amount, names), type: 'lightShip' });
const galley = (amount, ...names) => ({ ...ships('galley', amount, names), type: 'galley' });
const variants = (...steps) => steps.map((s, i) => ({ id: String(i), steps: Array.isArray(s) ? s : [s] }));
const single = (...steps) => variants(steps);
const rewards = {
    'AUSTRIA-r01c01': single(claim({ kind: 'electors', influence: true })),
    'AUSTRIA-r01c02': variants(influence(2, areas('ROYAL HUNGARY', 'HUNGARIAN PLAIN')), claim(areas('ROYAL HUNGARY', 'HUNGARIAN PLAIN'))),
    'AUSTRIA-r01c03': variants([gain('authority', 1), influence(3, { kind: 'hre', distribute: true })], [gain('stability', 1), influence(3, { kind: 'hre', distribute: true })]),
    'AUSTRIA-r01c04': variants(gain('authority', 1), { ...pick('faith', { kind: 'hre' }), faith: 'counter-reformed' }),
    'AUSTRIA-r01c06': variants([gain('authority', 1), influence(2, { kind: 'hre', distribute: true })], [claim(areas('DALMATIA', 'VENETIA', 'NAPLES', 'SICILY')), influence(2, { kind: 'hre', distribute: true })]),
    'AUSTRIA-r01c09': variants(gain('mil', 2), claim(areas('CROATIA & BOSNIA', 'SERBIA & ALBANIA'))),
    'AUSTRIA-r02c01': single(unrest(2, ['DALMATIA', 'CROATIA & BOSNIA', 'SERBIA & ALBANIA', 'WALLACHIA & BULGARIA'])),
    'AUSTRIA-r02c02': variants(claim(areas('BRANDENBURG', 'WESTERN UKRAINE')), influence(2, areas('BRANDENBURG', 'WESTERN UKRAINE'))),
    'CASTILE-SPAIN-r01c01': variants(claim(areas('NAPLES', 'SICILY', 'CORSICA & SARDINIA')), influence(2, adjacent())),
    'CASTILE-SPAIN-r01c03': variants(gain('colonists', 3), claim(areas('Antilles'))),
    'CASTILE-SPAIN-r01c04': single({ op: 'core', area: 'ANDALUCIA' }, { op: 'core', area: 'ARAGON' }, unrest(2)),
    'CASTILE-SPAIN-r01c07': single(pick('claim', areas('CENTRAL ITALY', 'LOMBARDY', 'LANGUEDOC', 'BURGUNDY', 'FLANDERS & WALLONIA'), 1, 2)),
    'CASTILE-SPAIN-r01c08': variants(gain('adm', 3), light(3, 'CENTRAL ATLANTIC')),
    'CASTILE-SPAIN-r02c01': single(gain('stability', 1), gain('cardinal', 1)),
    'CASTILE-SPAIN-r02c02': single(light(2, 'EAST INDIES')),
    'ENGLAND-r01c01': variants(
        [claim(areas('IRELAND')), claim(areas('SCOTLAND'))],
        [claim(areas('IRELAND')), influence(2, areas('SCOTLAND'))],
        [pick('alliance', { kind: 'npr', areas: ['IRELAND'] }), claim(areas('SCOTLAND'))],
        [pick('alliance', { kind: 'npr', areas: ['IRELAND'] }), influence(2, areas('SCOTLAND'))]),
    'ENGLAND-r01c03': single(influence(3, adjacent(['SEINE'], { distribute: true }))),
    'ENGLAND-r01c07': single({ op: 'core', area: 'IRELAND' }, { op: 'core', area: 'SCOTLAND' }, unrest(2)),
    'ENGLAND-r01c08': single(claim({ kind: 'coasts', seas: ['CENTRAL MEDITERRANEAN', 'EASTERN MEDITERRANEAN'] })),
    'ENGLAND-r01c09': single(influence(3, { kind: 'faith', distribute: true })),
    'FRANCE-r01c01': variants([{ op: 'claim', area: 'SEINE' }, unrest(2)], [{ op: 'claim', area: 'SEINE' }, influence(2, areas('AQUITAINE', 'BRITTANY & NORMANDY', 'LANGUEDOC'))]),
    'FRANCE-r01c02': single(claim(areas('BURGUNDY', 'LOMBARDY')), { op: 'coresIfOwned', areas: ['BRITTANY & NORMANDY', 'AQUITAINE'], otherwise: [gain('mil', 2)] }),
    'FRANCE-r01c03': variants(unrest(2), claim(areas('RHINELAND', 'FLANDERS & WALLONIA', 'LOMBARDY'))),
    'FRANCE-r01c05': variants([core(), galley(2, 'GULF OF LION')], [core(), light(1, 'GULF OF LION')]),
    'FRANCE-r01c06': variants(influence(4, adjacent(undefined, { hre: true, distribute: true })), pick('claim', adjacent(undefined, { hre: true }), 1, 2)),
    'FRANCE-r01c07': single(gain('dip', 2), light(2, 'ENGLISH CHANNEL')),
    'FRANCE-r01c08': variants(claim(areas('CENTRAL ITALY', 'ARAGON')), influence(2, areas('CENTRAL ITALY', 'ARAGON'))),
    'FRANCE-r02c01': single(claim({ kind: 'coasts', seas: ['CENTRAL MEDITERRANEAN', 'EASTERN MEDITERRANEAN'] })),
    'GENERIC-r01c01': single(claim(adjacent(undefined, { land: true }))),
    'GENERIC-r01c04': single(pick('marriage', { kind: 'npr', influence: 2 })),
    'GENERIC-r01c06': variants(gain('merchant', 1), gain('dip', 2)),
    'GENERIC-r01c07': variants(gain('authority', 1), gain('manpowerBonus', 1)),
    'GENERIC-r01c08': variants(gain('mil', 2), claim(adjacent())),
    'GENERIC-r01c10': single(gain('manpowerBonus', 1), core()),
    'GENERIC-r02c04': single(gain('ducats', 5), influence(2, adjacent())),
    'GENERIC-r02c07': variants(gain('authority', 1), gain('stability', 1)),
    'GENERIC-r02c08': single(claim({ kind: 'nearestOpponent' })),
    'GENERIC-r02c10': variants(gain('stability', 1), unrest(2)),
    'GENERIC-r03c01': single(influence(2, adjacent())),
    'GENERIC-r03c03': single(gain('authority', 2), gain('dip', 2)),
    'GENERIC-r03c04': single(core()),
    'GENERIC-r04c01': variants(gain('dip', 2), gain('mil', 2)),
    'GENERIC-r04c02': single(gain('mil', 2), core({ kind: 'areas', names: ['LOMBARDY', 'VENETIA', 'CENTRAL ITALY', 'NAPLES', 'SICILY', 'CORSICA & SARDINIA'], full: true }, 2)),
    'GENERIC-r04c04': variants([gain('dip', 2), { op: 'leaveHre' }], [gain('colonists', 3), { op: 'leaveHre' }]),
    'GENERIC-r04c05': single(claim({ kind: 'nearestOpponent' })),
    'GENERIC-r04c08': single(influence(2, { kind: 'hre' }), { op: 'authorityZero' }),
    'KALMAR-UNION-r01c01': single(light(2, 'NORTH SEA'), claim(adjacent(['ØSTLANDET']))),
    'KALMAR-UNION-r01c02': variants(claim(adjacent(['POMERANIA'], { include: true, land: true })), influence(2, adjacent(['POMERANIA'], { include: true, land: true }))),
    'KALMAR-UNION-r01c03': variants(gain('adm', 2), gain('dip', 2)),
    'KALMAR-UNION-r01c04': variants(claim(adjacent(['GÖTALAND & SKÅNE'])), influence(2, adjacent(['GÖTALAND & SKÅNE']))),
    'KALMAR-UNION-r01c05': variants(gain('dip', 2), gain('merchant', 1)),
    'KALMAR-UNION-r01c07': single(gain('stability', 1), core({ kind: 'adjacentCapital', full: true }, 2)),
    'OTTOMANS-r01c10': single(light(2)),
    'POLAND-r01c03': variants({ op: 'draw', deck: 'adm' }, { op: 'draw', deck: 'dip' }, [{ op: 'claim', area: 'LITHUANIA' }, { op: 'claim', area: 'RED RUTHENIA' }]),
    'POLAND-r01c05': single(claim({ kind: 'coasts', ownPorts: true })),
    'POLAND-r01c06': variants(claim({ kind: 'cores', realms: ['bohemia', 'hungary'] }), influence(2, { kind: 'cores', realms: ['bohemia', 'hungary'] })),
    'POLAND-r01c07': variants(gain('merchant', 1), gain('dip', 3)),
    'POLAND-r01c10': variants([light(1, 'BLACK SEA'), claim({ kind: 'coasts', seas: ['BLACK SEA'] })], [galley(2, 'BLACK SEA'), claim({ kind: 'coasts', seas: ['BLACK SEA'] })]),
    'POLAND-r02c01': single(light(2, 'BALTIC SEA')),
    'POLAND-r02c02': single(influence(3, { kind: 'hre', distribute: true })),
    'SECONDARY-REALMS-r01c01': single(influence(2, adjacent(undefined, { hre: true }))),
    'SECONDARY-REALMS-r01c02': single(gain('manpowerBonus', 1), claim(adjacent())),
    'SECONDARY-REALMS-r01c03': single(pick('develop', { kind: 'smallTowns' })),
    'SECONDARY-REALMS-r01c07': single(influence(2, adjacent())),
    'SECONDARY-REALMS-r01c08': single(gain('mil', 2), core({ kind: 'areas', names: ['NORTHERN MOROCCO', 'ALGIERS', 'TUNISIA', 'TRIPOLITANIA', 'KURDISTAN', 'IRAQ'], full: true }, 2)),
    'SECONDARY-REALMS-r01c09': variants(gain('merchant', 1), gain('dip', 2)),
    'SECONDARY-REALMS-r01c10': single(pick('develop', { kind: 'smallTowns' }), gain('manpowerBonus', 1), { op: 'claim', area: 'FLANDERS & WALLONIA' }),
    'SECONDARY-REALMS-r02c03': variants(gain('mil', 2), claim(adjacent(['CENTRAL ITALY'], { include: true, land: true }))),
    'SECONDARY-REALMS-r02c05': variants(gain('mil', 2), gain('ducats', 10)),
    'SECONDARY-REALMS-r02c07': variants(gain('mil', 2), claim(areas('TUNISIA', 'SOUTHERN MOROCCO'))),
    'SECONDARY-REALMS-r02c08': single(gain('dip', 2), gain('ducats', 10)),
    'SECONDARY-REALMS-r02c09': single(gain('colonists', 2), gain('manpowerBonus', 1)),
    'SECONDARY-REALMS-r02c10': single(light(2, 'EAST INDIES')),
    'SECONDARY-REALMS-r03c01': variants(gain('mil', 2), claim(areas('LOMBARDY', 'CENTRAL ITALY'))),
    'SECONDARY-REALMS-r03c03': variants(gain('dip', 3), gain('mil', 3)),
    'SECONDARY-REALMS-r03c04': variants(light(2, 'ADRIATIC SEA'), galley(4, 'ADRIATIC SEA')),
};

Object.assign(rewards, {
    'AUSTRIA-r01c05': variants(claim(adjacent(['BOHEMIA', 'ROYAL HUNGARY'], { ownedFrom: true, withVassals: true, fromProvinces: ['Silesia', 'Zagreb', 'Rijeka'] })), influence(2, adjacent(['BOHEMIA', 'ROYAL HUNGARY'], { ownedFrom: true, withVassals: true, fromProvinces: ['Silesia', 'Zagreb', 'Rijeka'] }))),
    'CASTILE-SPAIN-r01c10': single(pick('alliance', { kind: 'npr', areas: ['LOMBARDY', 'VENETIA', 'CENTRAL ITALY'] })),
    'KALMAR-UNION-r01c08': variants(gain('mil', 2), influence(2, { kind: 'hre', faith: 'protestant' })),
    'KALMAR-UNION-r01c09': single(gain('mil', 1), claim(areas('KARELIA', 'ESTONIA & LIVONIA', 'PRUSSIA'))),
    'KALMAR-UNION-r01c10': single(gain('ducats', 10), gain('colonists', 2)),
    'KALMAR-UNION-r02c01': single(gain('mil', 2), { op: 'claim', area: 'ESTONIA & LIVONIA' }),
    'MUSCOVY-RUSSIA-r01c01': variants([{ op: 'claim', area: 'URAL' }, claim(areas('NOVGOROD', 'Perm', 'Beloozero', 'Pskov', 'Yaroslavl', 'Tver', 'Odoyev', 'Ryazan'))], [{ op: 'claim', area: 'URAL' }, influence(2, areas('NOVGOROD', 'Perm', 'Beloozero', 'Pskov', 'Yaroslavl', 'Tver', 'Odoyev', 'Ryazan'))]),
    'MUSCOVY-RUSSIA-r01c02': single(claim(areas('NOVGOROD', 'WHITE RUTHENIA', 'KAZAN', 'SARATOV'))),
    'MUSCOVY-RUSSIA-r01c04': single(claim(adjacent()), influence(2, areas('MOSCOW & RYAZAN', 'CENTRAL RUSSIA', 'PERM'))),
    'MUSCOVY-RUSSIA-r01c05': variants(pick('claim', adjacent(), 1, 2), influence(4, adjacent(undefined, { distribute: true }))),
    'MUSCOVY-RUSSIA-r01c06': single(claim(areas('CRIMEA', 'NOGAI', 'TYUMEN'))),
    'MUSCOVY-RUSSIA-r01c07': single({ op: 'claim', area: 'EAST SIBERIA' }),
    'MUSCOVY-RUSSIA-r01c08': single(core(areas('MOSCOW & RYAZAN', 'CENTRAL RUSSIA', 'VOLOGDA', 'PERM', 'NOVGOROD', 'KARELIA', 'POMORYE'), 3), claim(areas('SARATOV', 'WHITE RUTHENIA'))),
    'MUSCOVY-RUSSIA-r01c09': single(light(2, 'BLACK SEA')),
    'MUSCOVY-RUSSIA-r02c01': variants([light(1, 'SEA OF OKHOTSK'), gain('dip', 2)], [light(1, 'SEA OF OKHOTSK'), claim(areas('FURDAN'))]),
    'MUSCOVY-RUSSIA-r02c02': single(pick('develop', { kind: 'smallTowns', seas: ['BALTIC SEA', 'GULF OF BOTHNIA'] }), gain('dip', 2)),
    'OTTOMANS-r01c03': single(galley(1), claim(areas('AEGEAN ARCHIPELAGO', 'CYPRUS'))),
    'OTTOMANS-r01c04': single(pick('claim', areas('DALMATIA', 'HUNGARIAN PLAIN', 'TRANSYLVANIA', 'SERBIA & ALBANIA', 'CROATIA & BOSNIA', 'WALLACHIA & BULGARIA'), 1, 3)),
    'OTTOMANS-r01c05': single(pick('claim', areas('RUM', 'KURDISTAN', 'CRIMEA', 'SYRIA', 'PALESTINE'), 1, 3)),
    'OTTOMANS-r01c06': single(light(1), claim(areas('NAPLES', 'SICILY'))),
    'OTTOMANS-r01c07': single(gain('mil', 2), { op: 'claim', area: 'ROYAL HUNGARY' }),
    'OTTOMANS-r01c08': single(gain('mil', 2), { op: 'claim', area: 'EGYPT' }, { op: 'claim', area: 'CYRENAICA' }),
    'OTTOMANS-r01c09': single(galley(2), claim(areas('TRIPOLITANIA', 'TUNISIA', 'ALGIERS'))),
    'OTTOMANS-r02c02': single(pick('claim', areas('Hejaz', 'Yemen', 'AEGEAN ARCHIPELAGO', 'TRIPOLITANIA', 'TUNISIA', 'ALGIERS'), 1, 3)),
});

// Explicit optional actions: declining is a real variant, never an automatic
// payment. A research reward may need a replacement on the Idea display.
const pay = (field, amount) => ({ op: 'pay', field, amount });
const research = (idea, field, amount) => [pay(field, amount), { op: 'researchReward', idea,
    selector: { kind: 'ideaReplacement', idea }, empty: 'apply' }];
const expand = (...names) => ({ op: 'expandTrade', selector: { kind: 'tradeNodes', names } });
const maybeResearch = (base, idea, field, amount) => base.flatMap(v => [v,
    { id: v.id + '-research', steps: [...v.steps, ...research(idea, field, amount)] }]);
const appoint = (kind, source) => ({ op: 'appointReward', selector: { kind: 'characters', role: kind, source }, role: kind, source });
const infantry = () => ({ op: 'units', type: 'infantry', amount: 2, selector: { kind: 'own', distant: true, safe: true } });
Object.assign(rewards, {
    'AUSTRIA-r01c08': single(gain('cardinal', 1), gain('mil', 1), { op: 'deployedDucats' }),
    'AUSTRIA-r01c10': variants([], galley(3, 'ADRIATIC SEA'), [pay('adm', 1), expand('Adriatic Sea')]),
    'CASTILE-SPAIN-r01c02': maybeResearch(variants(claim(areas('ARAGON', 'NORTHERN MOROCCO')),
        { op: 'faith', area: 'ANDALUCIA', faith: 'catholic' }), 'Tercios/Janissaries', 'mil', 2),
    'CASTILE-SPAIN-r01c06': variants(gain('colonists', 2), [pay('adm', 1), expand('Sevilla')]),
    'CASTILE-SPAIN-r01c09': variants(...['mil', 'colonists'].flatMap(field => [
        [gain(field, 2)], [gain(field, 2), gain('prestige', -2), pay('adm', 2), gain('ducats', 30)],
        [gain(field, 2), gain('prestige', -2), { op: 'interest', amount: 2 }, gain('ducats', 30)]])),
    'ENGLAND-r01c02': variants(gain('dip', 2), [gain('dip', 2), appoint('advisor', 'hand')], [gain('dip', 2), appoint('admiral', 'hand')]),
    'ENGLAND-r01c04': variants(...[0, 1, 2, 3, 4].map(amount => [gain('dip', 1), ...(amount ? [{ op: 'buildReward', type: 'lightShip', amount,
        price: 2, selector: { kind: 'seas', build: true } }] : [])])),
    'ENGLAND-r01c05': single(claim({ kind: 'enemyColoniesByShips', include: ['ANDALUCIA'] })),
    'ENGLAND-r01c06': variants(gain('colonists', 1), [gain('colonists', 1), pay('adm', 1), expand('English Channel')]),
    'ENGLAND-r01c10': single(gain('colonists', 3), { ...light(1), selector: { kind: 'seas', ownedFacing:
        ['SOUTHEASTERN ATLANTIC', 'EAST AFRICAN COAST', 'EAST INDIES', 'GREAT AUSTRALIAN BIGHT'] } }),
    'ENGLAND-r02c02': variants(infantry(), research('Trade Companies', 'dip', 3)),
    'FRANCE-r01c09': variants([], [pay('adm', 1), expand('Bordeaux')]),
    'FRANCE-r02c02': variants(infantry(), research('Trade Companies', 'dip', 3)),
    'GENERIC-r01c03': variants(gain('dip', 1), appoint('admiral', 'discard')),
    'GENERIC-r02c02': variants(gain('colonists', 1), [pay('adm', 1), { op: 'expandTrade', selector: { kind: 'tradeNodes', capital: true } }, gain('colonists', 1)]),
    'GENERIC-r02c06': single({ ...light(2), selector: { kind: 'seas', dominatedNode: true } }),
    'GENERIC-r03c07': variants(gain('adm', 2), [gain('adm', 2), appoint('advisor', 'discard')]),
    'GENERIC-r03c08': single(claim({ kind: 'overseasAdjacent' })),
    'GENERIC-r03c09': variants(gain('mil', 2), claim({ kind: 'convertedAdjacent' })),
    'GENERIC-r04c03': variants(gain('dip', 2), appoint('admiral', 'discard')),
    'GENERIC-r04c06': single(pick('alliance', { kind: 'npr', distant: true, adjacent: true })),
    'GENERIC-r04c09': variants(gain('mil', 2), claim(adjacent(['DALMATIA', 'CROATIA & BOSNIA', 'SERBIA & ALBANIA', 'WALLACHIA & BULGARIA'], { land: true, ownedFrom: true, fullFrom: true, withVassals: true }))),
    'MUSCOVY-RUSSIA-r01c03': maybeResearch(single(pick('claim', areas('ASTRAKHAN', 'SARATOV', 'KAZAN', 'VOLGA'), 1, 2)), 'Noble Knights', 'mil', 3),
    'MUSCOVY-RUSSIA-r01c10': single(gain('mil', 3), claim(adjacent(['TYUMEN', 'NOGAI', 'KAZAKHSTAN'], { ownedFrom: true }))),
    'OTTOMANS-r01c01': maybeResearch(single({ op: 'core', area: 'MACEDONIA & THRACE' }, { op: 'claim', area: 'SERBIA & ALBANIA' }), 'Tolerance', 'adm', 2),
    'OTTOMANS-r01c02': maybeResearch(single({ op: 'claim', area: 'NORTHERN ANATOLIA' }, { op: 'claim', area: 'KARAMAN' }), 'Tercios/Janissaries', 'mil', 2),
    'POLAND-r01c01': maybeResearch(single(gain('stability', 1)), 'Tolerance', 'adm', 3),
    'POLAND-r01c02': variants([galley(2, 'BALTIC SEA'), claim({ kind: 'coasts', seas: ['BALTIC SEA'] })], research('Noble Knights', 'mil', 3)),
    'POLAND-r01c04': variants(pick('claim', areas('RED RUTHENIA', 'WHITE RUTHENIA', 'WESTERN UKRAINE', 'EASTERN UKRAINE', 'MOLDAVIA'), 1, 2),
        pick('influence', areas('RED RUTHENIA', 'WHITE RUTHENIA', 'WESTERN UKRAINE', 'EASTERN UKRAINE', 'MOLDAVIA'), 2, 2)),
    'POLAND-r01c08': variants([], [pay('adm', 1), expand('Baltic Sea', 'Lübeck')]),
    'SECONDARY-REALMS-r01c06': maybeResearch(variants(gain('mil', 1), light(1, 'INDIAN OCEAN')), 'Noble Knights', 'mil', 3),
    'SECONDARY-REALMS-r02c02': variants(research('Trade Companies', 'dip', 3), gain('dip', 2)),
    'SECONDARY-REALMS-r03c02': variants([], [pay('adm', 1), expand('Adriatic Sea', 'Alexandria')]),
});

// Collective events are resolved by their recipients in clockwise order, not
// by applying the active player's A/B answer to every seat (§16.3).
export function eventProgram(card) {
    const ownUnrest = n => pick('addUnrest', { kind: 'calmTowns' }, 1, n);
    const all = { recipients: 'all', before: [] };
    if (card.id === '151B') return { ...all, variants: [
        { id: 'A', steps: [gain('prestige', -3)] },
        { id: 'B', steps: [ownUnrest(2), { op: 'sameChoicePrestige' }] },
    ] };
    if (card.id === '152B') return { recipients: 'other', before: [gain('prestige', -1)], variants: [
        { id: 'A', steps: [gain('stability', -1), gain('mil', 1)] },
        { id: 'B', steps: [{ op: 'interest', amount: 2 }] },
    ] };
    if (card.id === '153B') return { recipients: 'pair', before: [], variants: [
        ...['adm', 'dip', 'mil'].map(field => ({ id: 'A-' + field,
            steps: [gain('prestige', 1), gain(field, 1), gain('stability', -1)] })),
        { id: 'B', steps: [gain('ducats', 5), pick('unrestRebel', { kind: 'calmTowns' })] },
    ] };
    if (card.id === '159B') return { ...all, before: [gain('adm', 1), gain('dip', 1)], variants: [
        { id: 'A', steps: [{ op: 'largeTownPower', field: 'adm', limit: 4 }, { op: 'capitalFaith', faith: 'diverse' }] },
        { id: 'B', steps: [{ op: 'pay', field: 'adm', amount: 1 }, { ...pick('faith', own()), faith: 'state' }] },
    ] };
    if (card.id === '452B') return { ...all, variants: [
        { id: 'A', steps: [{ op: 'pay', field: 'adm', amount: 3 }, { op: 'pay', field: 'mil', amount: 2 }] },
        { id: 'B', steps: [gain('stability', -1), { op: 'largeTownUnrest' }] },
    ], afterEach: [{ op: 'ideaBonus', idea: 'Constitutional Monarchy', steps: [{ op: 'draw', deck: 'dip' }] },
        { op: 'ideaBonus', idea: 'Absolute Monarchy', steps: [gain('stability', -1), gain('mil', 1)] }] };
    if (card.id === '21A-2') return { ...all, eligible: { faith: 'catholic' },
        before: [{ op: 'faith', area: 'CENTRAL ITALY', faith: 'counter-reformed' }], variants: [
            { id: 'A-pay', steps: [pay('adm', 3), { op: 'stateFaith', faith: 'counter-reformed' }, { op: 'capitalFaith', faith: 'counter-reformed' }] },
            { id: 'A-stability', steps: [gain('stability', -1), { op: 'stateFaith', faith: 'counter-reformed' }, { op: 'capitalFaith', faith: 'counter-reformed' }] },
            { id: 'B', steps: [gain('prestige', -2)] },
        ] };
    if (card.id === '34A-2') return { ...all, eligible: { ideas: 6 }, variants: [
        { id: 'decline', label: 'Не принимать ни один вариант', steps: [] },
        { id: 'A', steps: [gain('stability', -1)] },
        { id: 'A-research', steps: [gain('stability', -1), ...research('Absolute Monarchy', 'adm', 0)] },
        { id: 'B', steps: [gain('prestige', -5), gain('stability', 1)] },
        { id: 'B-research', steps: [gain('prestige', -5), gain('stability', 1), ...research('Constitutional Monarchy', 'dip', 4)] },
    ] };
    if (card.id === '354B') return { ...all, before: [{ op: 'addIdeaRow' }, gain('adm', 1)], actorMust: 'A', variants: [
        { id: 'A', steps: [{ ...research('Scientific Revolution', 'adm', 0)[1], allowKnown: true }, gain('stability', -1)] },
        { id: 'B', steps: [gain('stability', 1)] },
    ] };
    if (card.id === '44A-1') return { ...all, variants: [
        { id: 'A', steps: [{ op: 'pay', field: 'ducats', amountFrom: 'halfTax', forced: true }, { op: 'pay', field: 'adm', amountFrom: 'largeTowns' }] },
        { id: 'B', steps: [ownUnrest(3), gain('stability', -2)] },
    ] };
    if (['254B', '351B'].includes(card.id)) return { ...all, variants: [
        { id: 'A', steps: [gain('stability', -1), { op: 'pay', field: 'ducats', amountFrom: 'volatileHalf', forced: true }] },
        { id: 'B', steps: [{ op: 'pay', field: 'ducats', amountFrom: 'volatileFull', forced: true }, gain('stability', 1)] },
    ] };
    if (card.id === '451B') return { ...all, eligible: { distantTowns: 1 }, variants: [
        { id: 'A-unrest', steps: [pick('discardAdvisor', { kind: 'ownAdvisors' }),
            { ...ownUnrest(1), countFrom: 'halfDistant', selector: { kind: 'calmTowns', distant: true } }] },
        { id: 'A-pay', steps: [pick('discardAdvisor', { kind: 'ownAdvisors' }), pay('adm', 3),
            { ...ownUnrest(1), empty: 'apply', selector: { kind: 'calmTowns', distant: true } }] },
        { id: 'B', steps: [gain('prestige', -2),
            { ...ownUnrest(1), empty: 'apply', selector: { kind: 'calmTowns', distant: true } },
            { op: 'pay', field: 'ducats', amountFrom: 'doubleDistantTax', forced: true }] },
    ] };
    if (card.id === '453B') return { ...all, variants: [{ id: 'resolve', steps: [
        { op: 'casualty', amountFrom: 'desertionCasualties', selector: { kind: 'deployedLand', distribute: true } },
        { op: 'exhaust', amountFrom: 'desertionExhaustion' },
    ] }], after: [{ op: 'refreshHalf' }] };
    if (card.id === '454B') return { ...all, variants: [
        { id: 'A-stability', steps: [gain('stability', -1), { ...research('Mass Conscription', 'mil', 0)[1], allowKnown: true },
            { op: 'ideaBonus', idea: 'Revolutionary Regime', steps: [pick('revolutionClaim', adjacent(undefined, { land: true }))] }] },
        { id: 'A-pay', steps: [pay('mil', 3), { ...research('Mass Conscription', 'mil', 0)[1], allowKnown: true },
            { op: 'ideaBonus', idea: 'Revolutionary Regime', steps: [pick('revolutionClaim', adjacent(undefined, { land: true }))] }] },
        { id: 'B', steps: [pay('adm', 3), gain('stability', 1), { ...unrest(1), empty: 'apply' }, { op: 'exhaust', amount: 3 }] },
    ] };
    if (card.id === '44A-2') return { ...all, before: [gain('prestige', 1)], variants: [
        { id: 'decline', steps: [] },
        { id: 'research', steps: [{ op: 'pay', field: 'adm', amountFrom: 'rightsAdm' },
            { op: 'pay', field: 'dip', amountFrom: 'rightsDip' }, ...research('Tolerance', 'adm', 0).slice(1)] },
    ], afterEach: [
        { op: 'ideaBonus', idea: 'Tolerance', steps: [{ ...unrest(2), empty: 'apply' }] },
        { op: 'ideaBonus', idea: 'Absolute Monarchy', steps: [gain('stability', -1), ownUnrest(3)] },
    ], researchRemoval: 'Tolerance' };
    if (card.id === '33A-2') return { ...all, recipientBefore: [
        { op: 'ideaBonus', idea: 'Constitutional Monarchy', steps: [gain('adm', 2)] },
    ], variants: [
        { id: 'A', taxBrackets: true, steps: [] },
        { id: 'B-unrest', steps: [{ ...ownUnrest(5), selector: { kind: 'calmTowns', nonCore: true } }, gain('stability', -1)] },
        { id: 'B-vassals', steps: [pick('townToVassal', { kind: 'towns', nonCore: true }, 1, 5), gain('stability', -1)] },
    ] };
    if (card.id === '43A-1') return { ...all, eligible: { withoutIdeas: ['Constitutional Monarchy', 'Revolutionary Regime'] }, variants: [
        { id: 'A', taxBrackets: true, steps: [{ op: 'discardAdvisors' }] },
        { id: 'B', steps: [gain('prestige', 2), gain('mil', 2), gain('stability', -2),
            { op: 'capitalUnrest' }, { ...ownUnrest(4), selector: { kind: 'calmTowns', notCapital: true } }] },
    ] };
    return null;
}

export function missionReward(face) {
    const text = (face.text || []).filter(t => /^\*\*Effect:/i.test(t)).join(' ').replace(/^\*\*Effect:\*\*\s*/, '');
    if (face.source.includes('/dd-')) return { text, program: null };
    if (rewards[face.id]) return { text, program: rewards[face.id] };
    // Whole-text matching is intentional: parsing a prefix would grant Prestige
    // while silently throwing away the rest of the printed reward.
    const m = /^Gain (\d+|a) \[(Administrative Power|Diplomatic Power|Military Power|Ducats|Colonists?|Cardinal|Stability)\]\.$/.exec(text);
    const fields = { 'Administrative Power': 'adm', 'Diplomatic Power': 'dip', 'Military Power': 'mil', Ducats: 'ducats', Colonist: 'colonists', Colonists: 'colonists', Cardinal: 'cardinal', Stability: 'stability' };
    return { text, program: m ? single(gain(fields[m[2]], m[1] === 'a' ? 1 : Number(m[1]))) : null };
}
