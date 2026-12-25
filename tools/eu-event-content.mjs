// Executable transcriptions of base-game Events (§16.3). This module is an
// extraction input. No browser parses card prose or chooses a player's answer.
// The small instruction vocabulary preserves order, optional costs, recipients,
// conditions, and dependent targets. Counts here are printed card numbers.
const op = (op, args = {}) => ({ op, ...args });
const seq = (...steps) => steps.flat(Infinity).filter(Boolean);
const who = (who, ...steps) => op('each', { who, steps: seq(steps) });
const when = (condition, ...steps) => op('if', { condition, steps: seq(steps) });
const either = (...choices) => op('choice', { choices: choices.map((steps, i) => ({ id: String(i), steps: seq(steps) })) });
const may = (...steps) => op('choice', { optional: true, choices: [{ id: 'yes', steps: seq(steps) }, { id: 'no', steps: [] }] });
const branch = (A, B) => op('choice', { main: true, choices: [{ id: 'A', steps: seq(A) }, { id: 'B', steps: seq(B) }] });
const gain = values => op('gain', { values });
const cost = values => op('pay', { values });
const tax = (factor = 1, min = 0) => ({ metric: 'tax', factor, min });
const pick = (key, selector, count = 1, extra = {}) => op('select', { key, selector, count, ...extra });
const areas = (...names) => ({ kind: 'areas', names });
const near = (from = 'self', extra = {}) => ({ kind: 'areas', near: from, ...extra });
const towns = (extra = {}) => ({ kind: 'towns', owner: 'self', ...extra });
const nprs = extra => ({ kind: 'realms', npr: true, ...extra });
const ports = (...seas) => ({ kind: 'areas', seas });
const claim = (selector, count = 1) => op('claim', { selector: typeof selector === 'string' ? areas(selector) : selector, count });
const influence = (amount, selector) => op('influence', { amount, selector: typeof selector === 'string' ? areas(selector) : selector });
const discardInfluence = (amount, selector = { kind: 'areas' }) => op('influence', { amount: amount === 'all' ? 'all' : -amount, selector: typeof selector === 'string' ? areas(selector) : selector });
const unrest = (count, selector = towns(), extra = {}) => op('unrest', { count, selector, ...extra });
const removeUnrest = (count, selector = towns({ vassals: true }), extra = {}) => op('unrest', { count, selector, remove: true, ...extra });
const rebels = (amount, selector, extra = {}) => op('rebels', { amount, selector: typeof selector === 'string' ? areas(selector) : selector, ...extra });
const relation = (type, selector, count = 1, extra = {}) => op('relation', { type, selector: typeof selector === 'string' ? { kind: 'realms', ids: [selector] } : selector, count, ...extra });
const alliance = (selector, count = 1, extra = {}) => relation('alliance', selector, count, extra);
const marriage = (selector, count = 1) => relation('marriage', selector, count);
const develop = (selector = towns({ small: true }), count = 1) => op('develop', { selector, count });
const faith = (religion, selector, count = 'all') => op('faith', { religion, selector: typeof selector === 'string' ? areas(selector) : selector, count });
const research = (idea, values = {}, extra = {}) => op('research', { idea, values, ...extra });
const act = (action, extra = {}) => op('action', { action, ...extra });
const war = (selector, extra = {}) => op('war', { selector: typeof selector === 'string' ? { kind: 'realms', ids: [selector] } : selector, ...extra });
const units = (type, amount, extra = {}) => op('units', { type, amount, ...extra });
const draw = (deck, count = 1) => op('draw', { deck, count });
const discard = (role, extra = {}) => op('discardCharacter', { role, ...extra });
const appoint = (role, source = 'discard', extra = {}) => op('appoint', { role, source, ...extra });
const exhaust = amount => op('exhaust', { amount });
const refresh = () => op('refresh', { fraction: 0.5 });
const succession = selector => op('succession', { selector: typeof selector === 'string' ? { kind: 'realms', ids: [selector] } : selector });
const stateFaith = religion => op('stateFaith', { religion });
const reject = extra => op('reject', extra);
const take = (kind, selector, extra = {}) => op('province', { kind, selector, count: 'all', ...extra });
const province = (...names) => ({ kind: 'provinces', names });
const realmAreas = (realm = 'self', extra = {}) => ({ kind: 'areas', owner: realm, ...extra });
const realmTowns = (realm, extra = {}) => towns({ owner: realm, ...extra });
const inAreas = (...names) => towns({ owner: 'any', vassals: true, areas: names });
const loseIdea = idea => op('loseIdea', { idea });
const expand = (...names) => op('expand', { selector: { kind: 'nodes', maritime: true, names } });
const cb = (target = 'actor') => op('cb', { target });
const R = (...steps) => who('realm', steps);
const A = (...steps) => who('actor', steps);
const all = (...steps) => who('all', steps);
const emperor = (...steps) => who('emperor', steps);
const F = {};
const card = (id, ...steps) => { F[id] = seq(steps); };

card('101-1', branch([R(gain({ prestige: 1 }), claim(areas('ROYAL HUNGARY', 'HUNGARIAN PLAIN'), 'all')), succession('hungary'), gain({ mil: 1 })],
    [R(gain({ prestige: -2 }), influence(2, realmAreas('hungary'))), gain({ dip: 2 })]));
card('101-2', branch([R(gain({ mil: 3 }), claim({ ...areas('LOMBARDY', 'CENTRAL ITALY', 'VENETIA', 'NAPLES'), tokensOf: 'france' }, 'all')),
    who('france', claim('LOMBARDY'), alliance('florence'))], [R(gain({ prestige: -1 }), influence(2, areas('LOMBARDY', 'CENTRAL ITALY', 'VENETIA', 'NAPLES'))), gain({ dip: 1 })]));
card('116-1', branch([R(gain({ prestige: 2, stability: 1 }), alliance(nprs({ faith: 'orthodox' }))), gain({ mil: 1 })],
    R(stateFaith('catholic'), gain({ prestige: -3, stability: -2 }), discardInfluence(4), alliance({ kind: 'realms', ids: ['papal-states', 'venice'] }, 'all'), influence(2, 'CENTRAL ITALY'))));
card('116-2', branch(R(may(op('annexAllies', { maxTax: 1, price: { dip: 1 } }))),
    [R(may(cost({ dip: 1 }), alliance(nprs({ taxMax: 2, seas: ['BLACK SEA', 'EASTERN MEDITERRANEAN'] }), 3))), gain({ mil: 1 })]));
card('102-1', branch([unrest(2, inAreas('LEON')), rebels(3, 'LEON'), R(gain({ prestige: 1 }), marriage('aragon'), alliance('aragon'), influence(4, realmAreas('aragon')))],
    [R(gain({ prestige: -1, stability: 1 }), discardInfluence(2, areas('ARAGON')), influence(1, 'PORTUGAL')), gain({ dip: 1 })]));
card('102-2', branch(op('columbus'), [op('dnpr', { realm: 'portugal', colour: 'green', selector: { kind: 'provinces', vacant: true, territory: true, seas: ['CARIBBEAN SEA'] }, count: 1 }), gain({ dip: 1 })]));
card('108-1', branch([R(may(cost({ ducats: 5 }), take('town', province('Slesvig', 'Holstein'), { ownVassal: true }), unrest('all', towns({ names: ['Holstein'] })))), gain({ mil: 1 })],
    [R(may(take('town', province('Slesvig'), { ownVassal: true })), op('removeHoldings', { selector: { ...province('Holstein'), owner: 'self', vassalsOnly: true } })), gain({ dip: 1 })]));
card('108-2', branch(R(unrest(5, towns({ vassals: true, core: 'sweden' }), { rebelsPer: 1 }), gain({ adm: 2, dip: 2, mil: 2 })), R(when({ ownsCores: 'sweden' }, may(reject(), op('changeRealm', { realm: 'sweden' }), rebels(6, 'JUTLAND'), unrest('all', inAreas('JUTLAND', 'SJÆLLAND & FYN')))))));
card('103-1', unrest(3, inAreas('NORTHUMBRIA')), rebels(3, 'NORTHUMBRIA'), branch([R(either(exhaust(2), unrest(1, towns({ areas: ['WALES & WESSEX'] }))), gain({ mil: 1, prestige: 2 })), gain({ mil: 1 })], [R(gain({ stability: -1, prestige: -1 })), gain({ dip: 1 })]));
card('103-2', branch([unrest(2, realmTowns('realm')), R(gain({ prestige: 1 })), gain({ mil: 1 })],
    [R(gain({ prestige: -1, cardinal: -1 }), discardInfluence(4, { kind: 'areas', faith: 'catholic' })), when({ faith: 'catholic', notRealm: 'england' }, gain({ cardinal: 1 }))]));
card('104-1', branch([who(['france', 'england'], gain({ mil: 1 })), gain({ mil: 1 })], [op('maine'), gain({ dip: 1 })]));
card('104-2', branch([R(gain({ prestige: 1 }), claim('NAPLES'), discardInfluence('all', realmAreas('aragon'))), either(gain({ mil: 1 }), alliance({ kind: 'realms', ids: ['milan', 'venice'] }))], [R(gain({ prestige: -2 }), influence(2, 'NAPLES')), gain({ dip: 2 })]));
card('115-1', branch([R(either(claim(areas('KARAMAN', 'KURDISTAN')), alliance(nprs({ capitals: ['KARAMAN', 'KURDISTAN'] })))), gain({ mil: 1 })], R(gain({ mil: -2, prestige: -2 }), may(alliance('ottomans', 1, { both: { mil: 1 } })))));
card('115-2', branch([R(may(exhaust(3), cost({ ducats: 6 }), pick('area', realmAreas('ottomans')), unrest(2, inAreas('$area')), rebels(3, areas('$area')), who('ottomans', claim(realmAreas('realm'))))), gain({ mil: 1 })], R(gain({ dip: -2 }), may(alliance(nprs({ seas: ['EASTERN MEDITERRANEAN', 'INDIAN OCEAN'] }))))));
card('105-1', branch(R(gain({ stability: 1, adm: 2 })), [R(when({ provinceFaithNot: ['Constantinople', 'orthodox'] }, may(cost({ dip: 1 }), either(claim('MACEDONIA & THRACE'), unrest(2, inAreas('MACEDONIA & THRACE')))))), op('nprManpower', { province: 'Constantinople', realm: 'byzantium', amount: 1 }), gain({ mil: 1 })]));
card('105-2', branch([R(gain({ mil: 4 }), may(gain({ manpowerBonus: 1 }))), act('recruit')], [R(gain({ prestige: -1, merchant: 1, dip: 1 })), act('trade')]));
card('111-1', branch([R(op('developPaid', { maximum: 2, values: { adm: 1, ducats: 2 } })), gain({ ducats: 4 })], [R(op('shipPaid', { maximum: 3, type: 'lightShip', ducats: 2 })), act('trade')]));
card('111-2', branch(R(may(cost({ ducats: 4 }), gain({ adm: 2 }), may(appoint('advisor', 'discard', { deck: 'adm' })))), R(may(cost({ ducats: 4 }), either(act('alliance'), influence(3, near()))))));
card('106-1', branch([R(may(war('venice'), gain({ mil: 1 }), claim(areas('AEGEAN ARCHIPELAGO', 'GREECE')), who('pope', may(cost({ dip: 1 }), op('crusade', { selector: realmAreas('ottomans') }))))), gain({ mil: 1 })], R(gain({ prestige: -1, mil: -1 }), op('removeClaim', { selector: ports('AEGEAN SEA'), count: 1 }))));
card('106-2', op('safavid'), branch(R(gain({ mil: 2 }), war('persia')), unrest(3, { ...inAreas(), near: 'persia' })));
card('112-1', branch(R(discardInfluence(2, areas('CENTRAL ITALY')), op('pazzi')), [R(gain({ prestige: -1 }), act('trade')), gain({ dip: 1 })]));
card('112-2', branch([R(gain({ mil: 1 }), claim(near())), gain({ mil: 1 })], [R(gain({ ducats: 5 }), alliance(nprs({ near: 'self' }), 1, { save: 'ally' }), who({ playersNear: '$ally', except: 'self' }, alliance(nprs({ near: 'papal-states' })))), gain({ dip: 1 })]));
card('107-1', branch([R(gain({ stability: 1 }), alliance('lithuania'), influence(3, realmAreas('lithuania'))), gain({ dip: 1 })], [R(reject(), gain({ mil: 2 }), marriage(nprs({ near: 'self' })), claim(near('$lastRealm'))), gain({ mil: 1 })]));
card('107-2', branch([R(claim('PRUSSIA'), may(war('teutonic-order'), take('vassal', province('Danzig')))), gain({ mil: 1 })], [R(marriage({ kind: 'realms', ids: ['bohemia', 'hungary'] }, 2)), succession({ kind: 'realms', ids: ['bohemia', 'hungary'] }), gain({ dip: 2 })]));
card('110-1', branch(R(gain({ stability: 1 }), discard('advisor', { preferDeck: 'adm' })), [unrest(3, realmTowns('realm')), rebels(2, 'PORTUGAL'), gain({ adm: 1 })]));
card('110-2', branch(R(op('explorer', { extraMove: 1, continents: ['Африка', 'Индия и Аравия'] })), R(gain({ prestige: -2, merchant: 1 }))));
card('113-1', branch([R(may(cost({ dip: 1, ducats: 5 }), develop(towns({ names: ['Berlin'], small: true })), gain({ prestige: 1 }), influence(2, 'PRUSSIA'))), gain({ dip: 1 })], [R(gain({ prestige: -2 }), claim('PRUSSIA')), gain({ mil: 1 })]));
card('113-2', branch([R(claim('POMERANIA'), when({ npr: 'pomerania' }, either(war('pomerania'), gain({ prestige: -3 })))), gain({ mil: 1 })], [R(may(take('vassal', { ...province('Stettin'), nprPeace: true }, { unrest: true }))), gain({ dip: 1 })]));
card('109-1', branch([R(gain({ prestige: 1, mil: 1 }), unrest(3), op('endAlliance', { realm: 'denmark' }), may(cost({ dip: 2 }), alliance('norway'))), who('denmark', may(war('sweden')))], [R(reject({ council: true }), gain({ adm: 2, prestige: -1 })), gain({ dip: 1 })]));
card('109-2', branch([R(op('endAlliance', { realm: 'denmark' }), may(war('denmark'), gain({ prestige: 2, mil: 2 }), unrest(2))), gain({ mil: 1 })], [R(reject({ council: true }), alliance('denmark'), gain({ adm: 2, prestige: -2 })), gain({ dip: 1 })]));
card('117-1', R(may(cost({ adm: 1 }), develop())), branch(R(may(either(gain({ cardinal: 1 }), research('Church Attendance Duty', { adm: 3 })))), [R(may(appoint('advisor', 'hand+discard'))), gain({ adm: 1 })]));
card('117-2', branch(R(may(op('inlandInfluence', { maximum: 4 })), may(research('Free Trade', { dip: 3 }))), [R(may(research('Mercantilism', { dip: 3 }), gain({ interest: 1 }))), gain({ adm: 1 })]));
card('114-1', unrest('all', { ...inAreas(), names: ['Brescia', 'Verona'], orCore: 'milan', townsOnly: true }), rebels({ metric: 'unrest', areas: ['LOMBARDY'] }, 'LOMBARDY'), branch([R(claim('LOMBARDY'), alliance('mantua')), gain({ mil: 1 })], R(either(act('activate', { landOnly: true }), act('recruit')))));
card('114-2', branch([R(claim('GREECE')), who('ottomans', claim('AEGEAN ARCHIPELAGO')), gain({ mil: 2 })], [who(['venice', 'ottomans'], gain({ prestige: -2 })), may(cost({ dip: 1 }), expand('Alexandria', 'Black Sea'), act('trade'))]));

card('201-1', op('leaveAreas', { areas: ['LOMBARDY', 'CENTRAL ITALY'] }), branch([emperor(gain({ prestige: 2 }), may(take('vassal', { kind: 'provinces', core: 'milan', independent: true }))), gain({ mil: 2 }), unrest(3, inAreas('LOMBARDY')), rebels(3, 'LOMBARDY')], [emperor(gain({ prestige: -2, authority: -2 })), gain({ dip: 1 })]));
card('201-2', branch([emperor(gain({ prestige: 2, mil: 1 })), pick('nprs', nprs({ hre: true, faith: 'protestant' }), 3), op('nprWars', { realms: '$nprs', target: 'emperor', removeInfluence: true }), gain({ mil: 1 })], [emperor(gain({ prestige: -2, authority: -1 })), gain({ dip: 2 })]));
card('216-1', branch(R(may(cost({ dip: 1 }), alliance('genoa'), units('galley', 2), act('trade'))), [R(claim('CRIMEA'), may(war({ kind: 'realms', owns: ['Caffa'] }), gain({ mil: 1 }))), gain({ mil: 1 })]));
card('216-2', branch(R(gain({ prestige: 3 }), op('caesaropapism')), [R(gain({ prestige: -2, stability: 1 })), gain({ dip: 1 })]));
card('202-1', branch([R(gain({ mil: 2 }), claim({ ...areas('LOMBARDY', 'CENTRAL ITALY', 'VENETIA', 'NAPLES', 'SICILY'), tokensOf: 'france' }, 'all')),
    who('france', claim({ ...areas('LOMBARDY', 'CENTRAL ITALY', 'VENETIA', 'NAPLES', 'SICILY'), tokensOf: 'castile' }, 'all')), gain({ mil: 1 })], [R(gain({ prestige: -1 }), influence(2, areas('LOMBARDY', 'CENTRAL ITALY', 'VENETIA', 'NAPLES', 'SICILY'))), gain({ dip: 1 })]));
card('202-2', branch(R(influence(2, 'PORTUGAL'), when({ married: 'portugal', mostInfluence: 'portugal' }, alliance('portugal'))), [R(gain({ prestige: 1 })), gain({ dip: 2 })]));
card('208-1', branch([unrest(2, realmTowns('realm'), { rebelsPer: 1 }), faith('protestant', 'SJÆLLAND & FYN'), R(stateFaith('protestant'), gain({ prestige: 1, ducats: tax(2) }), discardInfluence(3, { kind: 'areas', faith: 'catholic' }))], [R(gain({ prestige: -2 }), reject()), gain({ adm: 2 })]));
card('208-2', branch([expand('North Sea'), R(gain({ ducats: 10 }), influence(2, 'NETHERLANDS')), gain({ dip: 2 })], [R(units('lightShip', 1), may(develop(towns({ small: true, areas: ['JUTLAND', 'VESTLANDET'] })))), gain({ adm: 1 })]));
card('203-1', branch(R(stateFaith('protestant'), gain({ prestige: 1, adm: 3, ducats: tax(2), stability: -2 }), discardInfluence(3, { kind: 'areas', faith: 'catholic' })), [R(gain({ prestige: -2, stability: 1, cardinal: 1 }), influence(2, 'CENTRAL ITALY')), gain({ dip: 1 })]));
card('203-2', unrest(1, inAreas('NORTHUMBRIA')), rebels(2, 'NORTHUMBRIA'), R(may(cost({ adm: 1 }), develop())), branch(R(gain({ stability: 1, ducats: { metric: 'lightShips' } })), R(act('recruit', { shipsOnly: true, halfCost: true, maximum: 3 }))));
card('204-1', branch([R(claim('LOMBARDY')), gain({ mil: 1 }), claim('VENETIA'), act('war', { target: 'venice', mandatory: true })], R(gain({ prestige: -2 }), op('removeClaim', { selector: { ...areas('LOMBARDY', 'CENTRAL ITALY', 'NAPLES', 'SICILY'), noOwnTokens: true }, count: 'all' }))));
card('204-2', pick('area', realmAreas('france')), faith('protestant', areas('$area')), unrest(3, inAreas('$area')), rebels(3, areas('$area')), R(gain({ stability: -1 })), op('rebelTown', { name: 'Paris' }), branch(R(may(research('Tolerance', { adm: 3 }))), [R(gain({ stability: -1 }), exhaust(2)), gain({ mil: 1 })]));
card('215-1', branch(R(either([cost({ adm: 3, ducats: 12 })], [unrest(3, towns({ areas: ['SYRIA'] })), rebels(5, 'SYRIA'), gain({ stability: -1 })])), [who({ playersNear: 'mamluks' }, claim(realmAreas('mamluks'))), R(gain({ stability: -1 }), op('disband', { count: 4 }), exhaust(3), discard('general'))]));
card('215-2', branch([R(when({ selector: towns({ names: ['Hejaz', 'Yemen'] }) }, may(cost({ ducats: 3 }), alliance(nprs({ seas: ['INDIAN OCEAN'] }), 2)))), gain({ mil: 1 })], [R(units('lightShip', 1, { seas: ['INDIAN OCEAN'] }), act('trade')), gain({ dip: 1 })]));
card('205-1', R(gain({ stability: -1 }), may(appoint('advisor', 'discard', { deck: 'dip' }))), branch(R(gain({ adm: 1, dip: 1, mil: 2 })), [R(op('reduceTown', { selector: towns({ names: ['Novgorod'] }), count: 1 })), gain({ mil: 1 })]));
card('205-2', branch(R(exhaust(3), gain({ ducats: -10 })), [R(gain({ stability: -1, adm: -2 }), when({ stabilityBelow: 0 }, unrest(4)), op('rebelDice', { all: true })), claim({ kind: 'areas', faith: 'orthodox' })]));
card('211-1', branch([R(gain({ adm: 2, dip: 2, mil: 2, ducats: tax() }), stateFaith('protestant')), faith('protestant', 'NETHERLANDS'), may(alliance({ kind: 'realms', players: true, faith: 'protestant' }, 1, { fromGain: { mil: 1 } }))], R(gain({ stability: 1, dip: 3 }))));
card('211-2', all(op('rebelDice', { faith: 'protestant' })), R(gain({ mil: 2 }), may(cost({ dip: 2 }), take('town', { kind: 'provinces', core: 'netherlands', npr: true }), claim(areas('NETHERLANDS', 'FLANDERS & WALLONIA'), 'all')), act('recruit', { mercenaryOnly: true, maximum: 8, halfCost: true })), gain({ mil: 1 }));
card('206-1', branch([R(gain({ prestige: 1, adm: 2 }), may(removeUnrest(2))), gain({ dip: 1 })], [R(gain({ mil: 1 }), claim(areas('Hejaz', 'IRAQ', 'HUNGARIAN PLAIN')), war({ kind: 'realms', areas: '$last' }, { breakAlliance: true, breakTruce: true })), gain({ mil: 2 })]));
card('206-2', branch(R(op('janissaryPay'), when({ idea: 'Tercios/Janissaries' }, gain({ mil: 1 }))), [R(when({ idea: 'Tercios/Janissaries' }, gain({ stability: -1 }))), gain({ dip: 1 })]));
// The Papal recipient owns the Claims; the Active player gains the Alliance
// in those same Areas, so its child scope must inherit the Papal selection.
card('212-1', branch(R(gain({ ducats: 5 }), claim(near('self', { opponentTown: true }), 2), A(alliance(nprs({ areas: '$last' })))), R(gain({ ducats: 5 }), may(alliance({ kind: 'realms', players: true }, 1, { both: { dip: 1, mil: 1 } })))));
card('212-2', branch([op('convertWithUnrest', { religion: 'counter-reformed', from: 'protestant', selector: near('CENTRAL ITALY', { land: true, include: true }), count: 2 }), R(gain({ prestige: 2, ducats: 5 }))], [R(may(op('crusade', { selector: { kind: 'areas', faith: 'muslim' } }), gain({ ducats: 10 }))), gain({ mil: 1 })]));
card('207-1', branch([R(op('mazovia', { annex: true })), gain({ adm: 1 })], [R(op('mazovia', { annex: false })), gain({ dip: 1 })]));
card('207-2', branch([R(op('power', { amount: 2 }), gain({ stability: -2 })), unrest(3, realmTowns('realm', { vassals: true })), gain({ mil: 1 })], [R(gain({ prestige: -2, ducats: -10 }), exhaust(6), may(removeUnrest(1))), gain({ dip: 1 })]));
card('210-1', branch(R(when({ shipContinent: ['Индия и Аравия'] }, may(op('removeSeaPiece', { continents: ['Индия и Аравия'], opponent: true }), act('trade')))), [R(may(alliance(nprs({ distant: true, byShips: true })))), gain({ dip: 1 })]));
card('210-2', branch([op('crusade', { selector: realmAreas('morocco') }), who('ottomans', may(alliance('morocco'))), R(either(gain({ prestige: -1 }), [war('morocco'), op('commitCrusade'), gain({ cardinal: 1, prestige: 2, mil: 1 }), units('infantry', 2, { mercenary: true })]))], R(gain({ prestige: -2 }), act('trade'))));
card('213-1', branch([faith('protestant', areas('PRUSSIA', 'BRANDENBURG')), R(may(stateFaith('protestant'), gain({ ducats: tax(2), stability: -1 }), either(influence(4, 'PRUSSIA'), claim('PRUSSIA')), discardInfluence(3, { kind: 'areas', faith: 'catholic' })))], faith('counter-reformed', 'PRUSSIA')));
card('213-2', branch(R(op('hohenzollern')), R(may(alliance('poland', 1, { both: { mil: 1 } })))));
card('209-1', branch([faith('protestant', 'SVEALAND'), R(stateFaith('protestant'), gain({ ducats: tax(2) }), may(cost({ adm: 1, mil: 1 }), develop(), gain({ manpowerBonus: 1 })), discardInfluence(3, { kind: 'areas', faith: 'catholic' })), gain({ mil: 1 })], [R(gain({ prestige: -2, stability: 1 })), gain({ adm: 1 })]));
card('209-2', branch([R(gain({ stability: -1 }), discard('advisor')), gain({ adm: 2 })], [R(gain({ stability: -2 }), reject(), op('randomRuler', { deck: 'MIL' })), unrest(3, realmTowns('realm')), rebels(3, areas('$affectedAreas')), gain({ mil: 1 })]));
card('217-1', branch(R(op('truceAlliances', { price: { dip: 1 } })), [R(alliance(nprs({ influence: 3 }))), gain({ dip: 1 })]));
card('217-2', branch(R(stateFaith('protestant'), gain({ stability: -1 }), discardInfluence(3, { kind: 'areas', faith: 'catholic' }), may(either(research('Shrewd Trade Practices'), gain({ ducats: tax(2, 8) })))), [R(may(cost({ adm: 2 }), unrest(2, towns({ vassalsOnly: true })), research('Inquisition'))), gain({ adm: 1 })]));
card('214-1', branch([who('pope', may(op('excommunicate', { realm: 'venice' }), who({ playersNear: 'venice', faith: 'catholic' }, either(claim('VENETIA'), alliance(nprs({ areas: ['LOMBARDY', 'CENTRAL ITALY'] })))))), R(gain({ mil: 2 }))], R(gain({ dip: 1, prestige: -2 }), op('removeClaim', { selector: { kind: 'areas' }, count: 2 }))));
card('214-2', branch([R(may(cost({ ducats: 6 }), op('pirate', { selector: { kind: 'nodes', names: ['Sevilla', 'Indian Ocean'] }, count: 2, distribute: true }), act('trade'))), gain({ mil: 1 })], [expand('Adriatic Sea', 'Alexandria'), gain({ dip: 1 })]));

card('301-1', R(when({ faith: 'catholic' }, alliance(nprs({ hre: true, faith: 'catholic' }), 2))), branch(emperor(gain({ mil: { metric: 'count', selector: { kind: 'areas', electors: true, faith: 'protestant' } } }), claim({ kind: 'areas', electors: true, faith: 'protestant' })), faith('catholic', { kind: 'areas', hre: true, faith: 'protestant' }, 1)));
card('301-2', branch([unrest(4, { ...inAreas('ROYAL HUNGARY', 'HUNGARIAN PLAIN', 'TRANSYLVANIA'), notOwner: 'hungary', townsOnly: true }), rebels(4, areas('$affectedAreas')), gain({ mil: 2 })], R(when({ selector: towns({ areas: ['ROYAL HUNGARY', 'HUNGARIAN PLAIN', 'TRANSYLVANIA'] }) }, gain({ adm: -1, dip: -1, mil: -2 })))));
card('316-1', branch(R(gain({ mil: 1 }), claim(near('self', { faith: 'muslim' }), 2), war({ kind: 'realms', faith: 'muslim' })), [R(gain({ prestige: -3 }), act('trade')), gain({ dip: 1 })]));
card('316-2', op('reduceTown', { selector: towns({ owner: 'any', large: true, seas: ['AEGEAN SEA'] }), count: 1 }), branch(R(op('forcedPay', { values: { ducats: tax() } }), may(discard('advisor'), op('advisorPower', { amount: 5 }))), [unrest(2, inAreas('MACEDONIA & THRACE')), rebels(7, 'MACEDONIA & THRACE')]));
card('302-1', op('eachAreaUnrest', { realm: 'castile', areas: ['ARAGON', 'PORTUGAL', 'SICILY', 'NAPLES'], count: 2 }), branch([rebels(8, areas('$affectedAreas'), { distribute: true, count: 8 }), R(gain({ prestige: 2, mil: 2 })), gain({ mil: 1 })], R(gain({ prestige: -2 }), op('disband', { count: 6 }), may(cost({ dip: 3 }), removeUnrest(4)))));
card('302-2', branch([R(op('habsburgHeir')), gain({ mil: 2 })], R(gain({ prestige: -2, stability: -1, dip: -2 }), unrest(5, towns({ nonCore: true })))));
card('308-1', branch([R(may(cost({ dip: 1 }), act('explore'), act('trade'))), gain({ mil: 1 })], [R(may(op('core', { selector: realmAreas('self', { full: true }), count: 1 })), may(develop(towns({ small: true, core: 'self' })))), gain({ adm: 1 })]));
card('308-2', branch([R(gain({ adm: 3 }), either(cost({ ducats: 10 }), gain({ stability: -1 }))), unrest(1, realmTowns('realm'))], [pick('recipient', { kind: 'realms', players: true, near: 'denmark', allowSelf: true }), who('$recipient', gain({ mil: 2 }), claim(realmAreas('denmark'))), R(gain({ mil: -1 })), gain({ dip: 1 })]));
card('303-1', branch([R(gain({ prestige: 2 }), exhaust(4), op('civilWar')), gain({ mil: 2 })], [R(gain({ prestige: -2, adm: -2, mil: -3 }), op('disband', { count: 4 })), gain({ dip: 1 })]));
card('303-2', branch([R(alliance(nprs({ faith: 'state' }))), gain({ mil: 1 })], [R(reject(), may(appoint('ruler', 'hand')), alliance(nprs({ faith: 'catholic' })), when({ faith: 'protestant' }, gain({ stability: -2 }))), unrest(2, realmTowns('england', { faith: 'protestant' }))]));
card('304-1', branch([unrest(2, realmTowns('france')), rebels(3, areas('$affectedAreas'), { distribute: true, count: 3 }), R(may(draw(null)), may(faith('counter-reformed', realmAreas(), 1))), gain({ mil: 1 })], [R(gain({ prestige: -2, stability: -1 })), gain({ dip: 1 })]));
card('304-2', branch([R(may(pick('area', realmAreas()), faith('state', areas('$area')), gain({ prestige: 2 }), unrest(1, towns({ areas: ['$area'] })), exhaust(2), loseIdea('Tolerance'))), gain({ mil: 1 })], [R(gain({ stability: -1, prestige: -2 })), gain({ dip: 1 })]));
card('315-1', branch([R(gain({ adm: 2 }), discard('advisor')), unrest(2, realmTowns('mamluks', { areas: ['SYRIA', 'KARAMAN', 'KURDISTAN'] })), rebels(3, areas('$affectedAreas'))], [R(gain({ stability: -2 })), unrest(1, { ...inAreas(), names: ['Qahirah'] }), who('all', when({ faith: 'muslim', notRealm: 'mamluks' }, may(claim(realmAreas('mamluks')))))]));
card('315-2', branch([R(gain({ dip: 2 }), op('forcedPay', { values: { mil: 1, ducats: 8 } })), act('trade')], [unrest(2, realmTowns('mamluks', { vassals: true, areasOrContinents: [['PALESTINE'], ['Индия и Аравия']] })), R(discardInfluence(3, { kind: 'areas', faith: 'muslim' })), gain({ mil: 1 })]));
card('305-1', branch([R(gain({ mil: 2 })), unrest(4, realmTowns('muscovy', { vassals: true, areas: ['CRIMEA', 'SARATOV', 'EASTERN UKRAINE'] })), rebels(4, areas('$affectedAreas'))], R(gain({ prestige: -2 }), either(cost({ adm: 1, mil: 1, ducats: 8 }), op('townToVassal', { selector: towns({ areas: ['CRIMEA', 'SARATOV', 'EASTERN UKRAINE'] }), count: 4 })))));
card('305-2', branch([unrest(2, realmTowns('muscovy', { core: 'muscovy' })), R(may(draw('adm', 2)), may(research({}, { adm: 2 }))), gain({ dip: 2 })], R(gain({ stability: 2 }), discardInfluence(4))));
card('311-1', R(op('leaveCoreAreas')), act('trade'), branch(R(gain({ dip: 2 }), act('explore')), R(may(either(gain({ adm: 2 }), research({}, {}, { discount: 3 }))))));
card('311-2', branch([R(op('grandAlliance', { count: 2, both: { mil: 1 }, noAcceptance: { prestige: -2, dip: -1 } })), gain({ dip: 1 })], [R(may(pick('area', near()), unrest(2, inAreas('$area')), claim(areas('$area')))), gain({ mil: 1 })]));
card('306-1', branch([R(when({ idea: 'Tercios/Janissaries' }, gain({ stability: -2 }), op('discardAdvisors'))), gain({ mil: 1 })], [pick('area', realmAreas('ottomans')), unrest(2, realmTowns('ottomans', { areas: ['$area'] })), rebels(5, areas('$area')), R(when({ idea: 'Tercios/Janissaries' }, loseIdea('Tercios/Janissaries'), gain({ prestige: -3 }))), gain({ adm: 1 })]));
card('306-2', branch([unrest(3, realmTowns('ottomans')), R(may(war({ kind: 'realms', players: true }), gain({ mil: 2 }), may(refresh())))], R(gain({ stability: -1, mil: 1 }), when({ idea: 'Tercios/Janissaries' }, loseIdea('Tercios/Janissaries'), research({ deck: 'mil' })))));
card('312-1', branch([faith('protestant', 'LOMBARDY'), R(may(op('replaceCubes', { selector: areas('NAPLES', 'CENTRAL ITALY', 'LOMBARDY'), count: 3 }))), unrest(3, inAreas('NAPLES', 'CENTRAL ITALY', 'LOMBARDY'))], faith('counter-reformed', near('papal-states', { land: true }), 2)));
card('312-2', branch([R(may(cost({ adm: 3 }), gain({ ducats: tax(2) }), op('removeCardinals', { count: 2, upTo: true }))), gain({ adm: 1 })], [R(gain({ prestige: 1, adm: -2 })), who('all', when({ faith: 'catholic' }, op('transferDucats', { target: 'papal-states', amount: 5 }), op('dissentUnrest')))]));
card('307-1', branch([op('khmelnytsky', { areas: ['EASTERN UKRAINE', 'WESTERN UKRAINE', 'MOLDAVIA', 'CRIMEA'] }), R(gain({ mil: 1, prestige: 2 })), gain({ mil: 1 })], R(gain({ stability: -2, ducats: -8, prestige: -2 }))));
card('307-2', branch([R(gain({ mil: 2, stability: 1 }), may(refresh())), may(claim(near('poland')))], [R(gain({ stability: -2, mil: 1 }), may(research({}, {}, { discount: 4 }))), unrest(1, realmTowns('poland')), rebels(4, areas('$affectedAreas')), gain({ adm: 1 })]));
card('310-1', R(gain({ stability: -1 })), unrest(1, { ...inAreas(), names: ['Lisboa'] }), branch([who('castile', claim('PORTUGAL'), op('endAlliance', { realm: 'portugal' })), R(may(alliance('france', 1, { both: { dip: 1 } }))), either(gain({ dip: 1 }), gain({ mil: 1 }))], [R(alliance('castile')), gain({ adm: 1 })]));
card('310-2', op('brazilGold'));
card('313-1', R(op('purchasePrussia')));
card('313-2', branch(R(gain({ stability: -1, ducats: -3, manpowerBonus: 2 }), may(develop()), when({ faith: 'protestant' }, gain({ prestige: 1 })), when({ not: { faith: 'protestant' } }, unrest(3))), R(gain({ adm: 2 }), when({ faith: 'protestant' }, gain({ prestige: -2 })))));
card('309-1', branch([R(may(either(op('militaryReforms', { noStability: true }), draw('mil', 2)))), gain({ mil: 2 })], [expand('Baltic Sea'), R(units('lightShip', 1), act('trade')), gain({ dip: 1 })]));
card('309-2', branch(R(may(research({ deck: 'mil' }, { mil: 2 }), gain({ manpowerBonus: 1 }))), [R(act('activate', { landOnly: true, extraDice: 3 })), gain({ mil: 2 })]));
card('317-1', branch([R(may(either(op('botCards', { count: 3, rearrange: true }), draw(null)))), emperor(gain({ authority: 1 })), gain({ mil: 1 })], [R(may(op('removeForeignClaim', { owner: 'austria', count: 1 })), when({ faith: 'catholic' }, op('excommunicate', { realm: 'self' })), when({ not: { faith: 'catholic' } }, gain({ dip: -1 }))), gain({ dip: 1 })]));
card('317-2', branch(R(claim({ kind: 'areas', opponentTown: true }), op('stealAlliance', { price: { dip: 3 } })), R(may(cost({ dip: 2 }), op('removeForeignClaim', { count: 1 })))));
card('314-1', pick('areas', areas('LOMBARDY', 'VENETIA'), 2, { upTo: true, minimum: 1 }), op('illHealth', { areas: '$areas', casualties: true }), R(discard('advisor')), branch(R(gain({ adm: -3 })), R(gain({ stability: -1 }), exhaust(3))));
card('314-2', branch([R(gain({ prestige: 2 })), who('ottomans', may(war('venice'), gain({ mil: 1 }), claim(areas('AEGEAN ARCHIPELAGO', 'DALMATIA')), who('venice', act('recruit', { mercenaryOnly: true, maximum: 5, halfCost: true })))), gain({ mil: 1 })], [R(gain({ prestige: -2, ducats: -10 })), gain({ dip: 1 })]));

card('401-1', branch([R(may(cost({ dip: 2 }), alliance(nprs({ near: 'self' }), 2, { save: 'allies' }), influence(2, { kind: 'areas', realms: '$allies' }))), gain({ adm: 1 })], R(may(removeUnrest(2, towns())), influence(2, { kind: 'areas', ownVassals: true }), succession('austria'))));
card('401-2', branch([R(may(cost({ dip: 1 }), alliance({ kind: 'realms', players: true, christian: true }, 2, { both: { stability: 1 } }))), gain({ dip: 1 })], R(unrest(4), research('Absolute Monarchy'), may(cost({ mil: 1 }), op('removeRevolution', { count: 2 })))));
card('416-1', op('orthodoxProtector'), gain({ mil: 2 }));
card('416-2', pick('adjacent', near('GREECE', { land: true })), op('revolution', { selector: areas('GREECE', '$adjacent'), count: 'all' }), op('halfUnrest', { areas: ['GREECE', '$adjacent'] }), branch(R(gain({ stability: -3 }), reject(), may(research('Revolutionary Regime', {}, { normal: true }))), [rebels(6, areas('GREECE', '$adjacent')), gain({ mil: 2 })]));
card('402-1', branch(R(may(research('Absolute Monarchy'), unrest(4, towns({ areas: ['NAPLES', 'SICILY', 'ARAGON'] })), rebels(4, areas('$affectedAreas'))), when({ allied: 'france' }, gain({ stability: 1 })), when({ not: { allied: 'france' } }, gain({ stability: -1 }))), R(gain({ prestige: -3 }), reject())));
card('402-2', branch(R(gain({ adm: 1, mil: 1 }), unrest('all', towns({ large: true, mainMap: true }))), R(reject(), op('disband', { count: 'all', distant: true, exhaust: true }), may(research('Constitutional Monarchy', { dip: 3 })))));
card('408-1', branch(R(when({ faith: 'protestant' }, may(appoint('advisor', 'discard', { deck: 'adm' })), op('pietism'))), [R(gain({ colonists: 2 })), gain({ dip: 1 })]));
card('408-2', branch(R(may(reject(), appoint('ruler', 'discard', { deck: 'adm', top: 5 })), gain({ mil: -1 }), may(gain({ stability: -1 }), research({ deck: 'adm' }))), [R(gain({ stability: 1 })), gain({ mil: 1 })]));
card('403-1', branch(R(may(op('disband', { count: 1, ships: true, type: 'lightShip', distant: true }), act('explore'), act('explore'), claim({ kind: 'areas', distant: true, opponentClaimOrTown: true }))), [R(claim(ports('CARIBBEAN SEA')), may(war({ kind: 'realms', areas: '$last' }), gain({ mil: 1 }))), gain({ mil: 1 })]));
card('403-2', branch(R(may(either(cost({ dip: 1 }), cost({ mil: 1 })), op('cookVoyage', { spaces: 3, claims: 3 }))), [R(gain({ adm: 1, dip: 1 }), act('explore')), gain({ dip: 1 })]));
card('404-1', branch([R(op('forcedPay', { values: { ducats: { metric: 'income', factor: 0.5 } } })), who({ playersNear: 'france' }, may(op('removeInterest', { count: 1 })))], R(gain({ prestige: -2, stability: -2 }), unrest(3), op('clearColonists'))));
card('404-2', op('revolution', { selector: areas('SEINE'), count: 1 }), branch(R(may(either(research('Revolutionary Regime'), research('Constitutional Monarchy')))), R(gain({ prestige: 2, mil: 2, stability: -1 }), unrest(4))));
card('415-1', branch([unrest(4, realmTowns('mamluks', { vassals: true })), R(may(research('Absolute Monarchy', { adm: 3 }), rebels(5, realmAreas())))], [succession('mamluks'), R(unrest(7), reject()), gain({ mil: 1 })]));
card('415-2', branch(R(gain({ stability: -3 }), may(research('Revolutionary Regime', {}, { normal: true }), may(cost({ mil: 1 }), op('disbandEnemies', { count: 4 })))), R(gain({ adm: -2, mil: -2 }), unrest(4), reject())));
card('405-1', branch([R(gain({ mil: 1 }), may(either(develop(towns({ small: true, seas: ['BALTIC SEA', 'GULF OF BOTHNIA'] })), claim(ports('BALTIC SEA', 'GULF OF BOTHNIA'))))), gain({ mil: 1 })], R(claim(near('ASTRAKHAN', { include: true })), act('convert'))));
card('405-2', branch(R(may(either(research('Serfdom', { mil: 2 }), [cost({ mil: 1 }), refresh()]))), [R(loseIdea('Serfdom'), may(research({ exclude: ['Serfdom'] }))), unrest(3, inAreas('MOSCOW & RYAZAN')), rebels(6, 'MOSCOW & RYAZAN')]));
card('411-1', branch(R(exhaust(2), gain({ adm: 2 }), op('exchangeIdea', { removeDeck: 'mil', idea: 'Tolerance' })), R(op('exchangeIdea', { prefer: 'Tolerance', idea: { deck: 'mil' } }))));
card('411-2', branch(R(may(research('Revolutionary Regime', { mil: 2 })), who('all', when({ idea: 'Revolutionary Regime', notRealm: 'netherlands' }, may(alliance('netherlands', 1, { both: { stability: 1 } }))))), R(unrest(4), reject())));
card('406-1', branch([R(may(cost({ adm: 2, dip: 2 }), either(research({ deck: 'mil' }), [gain({ mil: 2 }), removeUnrest(3)]))), gain({ mil: 1 })], [unrest(4, realmTowns('ottomans')), R(gain({ mil: -2 }), either(gain({ adm: 4 }), research('Scientific Revolution'))), gain({ dip: 1 })]));
card('406-2', branch(R(gain({ mil: -2 }), exhaust(4)), R(op('yanina'))));
card('412-1', branch([R(op('jesuitCardinals')), who('all', when({ faith: 'catholic' }, gain({ ducats: 5 }), unrest(2, towns({ distant: true })), op('rebelDice', { added: true }))), gain({ adm: 1 })], who('all', when({ faith: 'catholic', notRealm: 'papal-states' }, may(cost({ adm: 2 }), either(removeUnrest(2), gain({ cardinal: 1 })))))));
card('412-2', branch(unrest('all', { ...inAreas(), names: ['Napoli', 'Firenze'] }), [R(gain({ stability: -3 }), claim(areas('LOMBARDY', 'VENETIA', 'CENTRAL ITALY', 'NAPLES'), 'all'), may(research('Revolutionary Regime', { mil: 2 }))), unrest('all', { ...inAreas('LOMBARDY', 'VENETIA', 'CENTRAL ITALY', 'NAPLES'), notOwner: 'papal-states', townsOnly: true }), rebels(2, areas('LOMBARDY', 'VENETIA', 'CENTRAL ITALY', 'NAPLES'), { count: 'all' })]));
card('407-1', branch([R(may(research('Absolute Monarchy', { adm: 3 }))), unrest(3, realmTowns('poland')), rebels(5, areas('$affectedAreas')), gain({ mil: 1 })], [R(gain({ dip: 1, mil: -2 }), loseIdea('Absolute Monarchy')), gain({ dip: 1 })]));
card('407-2', branch([R(op('power', { amount: 3 }), may(research('Constitutional Monarchy')), gain({ stability: -1 })), unrest(4, realmTowns('poland')), who({ playersNear: 'poland', except: 'poland' }, claim(realmAreas('poland')))], [R(gain({ mil: -2, prestige: -3, stability: 1 })), gain({ dip: 1 })]));
card('410-1', op('reduceTown', { selector: towns({ owner: 'any', names: ['Lisboa'] }), count: 1 }), op('illHealth', { areas: ['PORTUGAL'] }), branch(R(unrest(2), may(research('Absolute Monarchy', { adm: 3 }))), [R(gain({ mil: 1, stability: -1 }), op('rulerHealth', { amount: 1 })), gain({ mil: 1 })]));
card('410-2', branch(R(gain({ prestige: -2, dip: 2 }), may(cost({ adm: 1 }), develop(towns({ small: true, distant: true })))), [R(either(research('Defensive Mentality', { mil: 3 }), [unrest(1, towns({ names: ['Lisboa'] })), rebels(3, 'PORTUGAL')])), gain({ mil: 1 })]));
card('413-1', branch([R(gain({ stability: -1, mil: 2, manpowerBonus: 1 }), when({ selector: towns({ areas: ['PRUSSIA'] }), count: 2 }, gain({ mil: 2, manpowerBonus: 1 }))), gain({ mil: 1 })], [R(gain({ stability: 1, ducats: 5, mil: 1 })), gain({ dip: 1 })]));
card('413-2', branch([R(unrest(1), may(research('Mass Conscription', { mil: 3 }))), who('all', op('truceToCB', { realm: 'realm' }))], R(unrest(1), gain({ adm: 1, manpowerBonus: 1 }))));
card('409-1', R(may(research('Constitutional Monarchy', { dip: 3 }))), branch(claim(near('SVEALAND')), R(gain({ mil: -1 }), may(alliance({ kind: 'realms', players: true, near: 'self' }, 1, { both: { dip: 1 } })))));
card('409-2', R(may(either(gain({ mil: 2 }), research('Absolute Monarchy', { adm: 3 })))), claim({ kind: 'areas', nearOrSeas: [['SVEALAND'], ['GULF OF BOTHNIA']] }), branch([R(exhaust(3), unrest('all', towns({ areas: ['FINLAND'] }))), gain({ mil: 1 })], R(gain({ mil: -2 }))));
card('417-1', branch(R(claim({ kind: 'areas', near: ['ARAGON', 'FLANDERS & WALLONIA'], include: true }, 2), may(war({ kind: 'realms', areas: '$last' }), gain({ mil: 2 }), draw('mil'))), [R(gain({ adm: 1 }), claim({ kind: 'areas', outsideHre: true })), gain({ dip: 1 })]));
card('417-2', branch(R(gain({ mil: 2 }), may(op('revolution', { selector: { kind: 'areas' }, count: 1 })), research('Revolutionary Regime'), op('claimsForUnrest', { count: 3 })), [R(unrest(3), may(research('Industrial Revolution'))), gain({ adm: 1 })]));
card('414-1', branch([R(may(cost({ dip: 1 }), op('peaceBoard'))), gain({ dip: 1 })], [R(claim(ports('AEGEAN SEA'))), gain({ mil: 1 })]));
card('414-2', branch([R(either(cost({ adm: 2, ducats: 10 }), op('loseMerchant'))), op('truceAllPeace', { realm: 'venice' }), gain({ adm: 1 })], R(may(cost({ dip: 1 }), alliance({ kind: 'realms', players: true }, 1, { both: { mil: 1 }, fromAction: 'activate' })))));

for (const id of ['11A-1', '21A-1', '31A-1']) card(id, branch([all(gain({ stability: -1 })), gain({ adm: 2 }), op('cometReplacement', { count: 3, scientific: id === '31A-1' })], [pick('area', near()), who({ playersIn: '$area' }, gain({ stability: -1 }))]));
for (const id of ['12A-2', '22A-2', '32A-2', '42A-1']) card(id, pick('succession', { kind: 'realms', married: true, independent: true, allowSelf: true }), succession({ kind: 'realms', ids: ['$succession'], allowSelf: true }), branch(act('war', { target: '$succession', adjacentGain: { mil: 2 } }), [gain({ prestige: -2 }), when({ npr: '$succession' }, influence(4, realmAreas('$succession')))]));
for (const id of ['13A-1', '22A-1', '33A-1']) card(id, op('plaguePath', { casualties: true, reduce: true }));
for (const id of ['14A-1', '24A-3', '34A-3']) card(id, branch([gain({ mil: 1 }), pick('area', near()), claim(areas('$area')), discardInfluence(3, near('$area', { include: true }))], [gain({ prestige: -2, dip: 1 }), influence(2, near())]));
for (const id of ['11A-3', '255B']) card(id, gain({ mil: 1 }), emperor(gain({ authority: 1 })), op('imperialIntervention', { rebels: 6, maximumPerArea: 4, unrest: 3 }), when({ hreMember: true }, exhaust(2), gain({ prestige: 2 })));
for (const id of ['257B', '32A-1']) card(id, branch([cost({ mil: 1 }), op('privateerTrade')], [cost({ mil: 1 }), op('movePirate'), gain({ dip: 1 })]));
for (const id of ['24A-4', '357B']) card(id, act('trade', { maritime: true, onlyIncome: true }), op('corsairAfter'));
for (const id of ['258B', '360B']) card(id, gain({ mil: 1 }), unrest(1), op('witchTrials'));
card('11A-2', branch([pick('area', areas('BOHEMIA', 'AUSTRIA', 'ROYAL HUNGARY')), rebels(3, areas('$area')), unrest(2, inAreas('$area')), succession({ kind: 'realms', areas: ['BOHEMIA'] }), op('nprWars', { realms: ['hungary'], ownersIn: '$area' })], [unrest('all', { ...inAreas(), core: 'hungary' }), rebels(4, areas('$affectedAreas'), { distribute: true, count: 4 }), gain({ mil: 1 })]));
card('12A-1', gain({ mil: 1 }), op('revolts'));
card('13A-2', gain({ mil: 1 }), all(when({ any: [{ stabilityBelow: 0 }, { exhaustedAtLeast: 3 }] }, gain({ stability: -1 }), unrest({ metric: 'exhausted', factor: 0.5 }, towns(), { rebelsPer: 1 }), op('rebelDice', { added: true }))));
card('14A-2', op('burgundianSuccession'));
card('14A-3', all(op('disloyalAlly')));
card('154B', op('heretics'), may(research('Tolerance', { adm: 3 })));
card('155B', op('ideaReplacement', { nonBasic: true }), all(may(op('renaissanceChoice'))), may(op('eventAdvisor', { types: ['adm', 'mil'] })));
card('156B', branch([research('Inquisition', { adm: 3 }), may(cost({ adm: 1 }), faith('state', realmAreas('self', { faith: 'diverse' }), 1))], either(research('Deus Vult', { adm: 3 }), when({ faith: 'catholic' }, may(cost({ dip: 1 }), op('crusade', { selector: { kind: 'areas', faith: 'muslim' }, commit: true }))))));
card('157B', who({ playersNear: 'burgundy', except: 'actor' }, gain({ mil: 1 })), branch(when({ influence: 'burgundy' }, marriage('burgundy'), influence(3, realmAreas('burgundy'))), [cost({ dip: 2 }), alliance('burgundy'), influence(2, realmAreas('burgundy'))]));
card('158B', branch(op('naplesSuccession'), [unrest('all', inAreas('NAPLES')), claim('NAPLES')]));
card('160B', gain({ dip: -1, mil: 1 }), branch(may(alliance(nprs({ ids: ['crimea', 'great-horde'], influence: 1 }))), [pick('area', near(['CRIMEA', 'SARATOV'], { land: true })), rebels(3, areas('$area')), unrest(1, inAreas('$area'))]));
card('161B', branch(op('novgorodInfluence'), when({ unitsNear: 'novgorod', count: 4 }, influence(2, 'NOVGOROD'), alliance('novgorod'))));
card('162B', branch(op('crimeanSubmission'), [gain({ dip: 1 }), who('ottomans', discardInfluence('all', areas('CRIMEA')), influence(2, near('CRIMEA')))]));
card('23A-1', op('reformation'));
card('23A-2', all(op('religiousTurmoil')));
card('23A-4', branch(op('religiousMigrations'), op('colonialMigrations')));
card('24A-1', op('lowCountries', { independence: false }));
card('24A-2', op('lowCountries', { independence: true }));
card('251B', op('barbarossa'));
card('252B', op('plaguePath', { america: true }));
card('253B', branch(op('conquistadors'), when({ colonialClaim: true }, gain({ colonists: 3 }))));
for (const id of ['256B', '356B']) card(id, either(gain({ dip: -1 }), gain({ mil: -1 })), branch([emperor(may(op('defendHre'))), rebels(6, 'AUSTRIA'), op('illHealth', { areas: ['AUSTRIA'] }), unrest(1, { ...inAreas(), names: ['Wien'] })], [unrest(4, id === '256B' ? { ...inAreas(), core: 'hungary' } : { ...inAreas(), areasOrNear: [['DALMATIA'], ['HUNGARIAN PLAIN', 'TRANSYLVANIA']] }), rebels(6, areas('$affectedAreas'), { distribute: true, count: 6 })]));
card('259B', branch([cost({ adm: 1, ducats: 4 }), gain({ mil: 1, prestige: 1 }), influence(2, near())], [either(op('woundRuler', { catholic: true, battleDice: true }), succession(nprs({ married: true }))), gain({ dip: 1 })]));
card('260B', op('dnpr', { realm: 'portugal', colour: 'green', selector: province('Pernambuco', 'Bahia', 'Gold Coast', 'Angola', 'Kilwa', 'Hormuz', 'Goa'), count: 3, save: 'portuguese' }), branch([op('pirate', { selector: { kind: 'nodes', names: ['Indian Ocean', 'Alexandria'] }, count: 'all' }), op('exhaustMerchants', { selector: { kind: 'nodes', names: ['Indian Ocean', 'Alexandria'] }, count: 1 })], unrest(2, { ...inAreas(), nearProvinces: '$portuguese', townsOnly: true })));
card('261B', all(when({ distantPresence: 1 }, may(develop()))), branch(may(develop(towns({ small: true, coastal: true }))), [gain({ ducats: 6 }), may(expand())]));
card('262B', branch(op('scandinavia', { realm: 'denmark', colour: 'pink' }), op('scandinavia', { realm: 'sweden', colour: 'blue' })));
card('263B', gain({ dip: -1, mil: 1 }), branch([rebels(4, 'MOSCOW & RYAZAN'), unrest(2, { ...inAreas('MOSCOW & RYAZAN'), townsOnly: true })], [pick('area', near('WESTERN UKRAINE', { include: true, notFaith: 'muslim' })), rebels(4, areas('$area')), unrest(2, inAreas('$area'))]));
card('264B', branch(when({ contestedNear: 'TRANSYLVANIA' }, cost({ dip: 2 }), take('vassal', province('Hunyad', 'Torda'), { replace: true })), when({ unitsIn: 'WALLACHIA & BULGARIA', count: 2 }, cost({ mil: 1 }), either(gain({ ducats: 8 }), take('vassal', province('Tîrgoviste', 'Buzau'), { replace: true })))));
card('31A-2', all(when({ distantPresence: 2 }, may(either(gain({ merchant: 1 }), develop())))), branch(may(develop(towns({ small: true, coastal: true }))), expand()));
card('34A-1', branch(who('all', when({ not: { hreMember: true } }, may(alliance(nprs({ hre: true, faith: 'protestant', influence: 1 }), 2, { save: 'protestantAllies' }), claim(near('$protestantAllies', { hre: true })), emperor(gain({ mil: 1 }))))), [emperor(discardInfluence(4, { kind: 'areas', hre: true, faith: 'protestant' })), gain({ dip: 1 })]));
card('352B', all(when({ shipContinent: ['Дальний Восток', 'Индия и Аравия', 'Африка'] }, op('eastIndiaCompany'))), act('trade'));
card('353B', branch([faith('protestant', 'BOHEMIA'), rebels(3, 'BOHEMIA'), unrest('all', inAreas('BOHEMIA')), emperor(claim({ kind: 'areas', hre: true, faith: 'protestant' }), may(appoint('general'))), gain({ mil: 1 }), alliance(nprs({ hre: true, faith: 'state' }))], emperor(gain({ prestige: -2, authority: -1 }))));
card('355B', branch(op('treacherousGeneral'), [pick('area', { kind: 'areas', opponentTown: true }), op('covert', { area: '$area', rebels: 5, unrest: 2 })]));
card('358B', branch(op('cromwell'), [op('moveRebels'), gain({ mil: 1 })]));
card('359B', branch([cost({ ducats: 5 }), gain({ stability: 1 }), appoint('advisor', 'discard', { top: 5 })], [gain({ stability: -1 }), op('ruler'), unrest(1, towns({ capital: true }))]));
card('361B', branch([research('Mercantilism', { dip: 4 }), act('trade', { onlyIncome: true, activateAll: true, cb: true })], research('Free Trade', { dip: 3 })));
card('362B', branch(op('diplomaticCrisis'), op('influenceCrisis')));
card('363B', branch(when({ selector: towns({ vassalsOnly: true, areas: ['CRIMEA', 'SARATOV', 'ASTRAKHAN'] }), count: 2 }, may(either(cost({ mil: 1 }), cost({ dip: 1 })), units('cavalry', 4, { mercenary: true, selector: { kind: 'areas', nearOwnVassals: ['CRIMEA', 'SARATOV', 'ASTRAKHAN'] } }))), [pick('area', near('CRIMEA', { land: true, notFaith: 'muslim' })), rebels(4, areas('$area')), unrest(2, inAreas('$area')), who('affected', claim('CRIMEA'))]));
card('364B', either(gain({ dip: -1 }), gain({ mil: -1 })), branch([pick('area', near(['KARELIA', 'MOSCOW & RYAZAN', 'ASTRAKHAN'], { land: true })), unrest(3, inAreas('$area')), rebels(9, areas('$area'))], [op('clearDiplomacy', { selector: ports('BALTIC SEA'), count: 1 }), op('clearDiplomacy', { selector: ports('BLACK SEA'), count: 1 })]));
card('41A-1', op('ideaRow'), may(op('ideaReplacement')), all(either([research({}), gain({ adm: 1, stability: -1 })], gain({ stability: 1 }))));
card('41A-2', op('industrialRevolution'));
card('42A-2', op('congress'));
card('43A-2', op('militaryReforms'), either(research('Revolutionary Regime', {}, { discount: 1 }), gain({ stability: -4 })), op('clearRebelsUnrest'), unrest(2), rebels(3, realmAreas()), who({ playersNear: 'actor', except: 'actor' }, when({ withoutIdea: 'Revolutionary Regime' }, gain({ stability: -2 }), unrest(2), claim(realmAreas('actor')))));
// The DD reprints have identical main text; their secondary symbols remain
// attached to each printed card by the Event extraction.
for (const id of ['455B', '370B', '461B']) card(id, gain({ prestige: 3, mil: 4 }), op('coalition'));

card('456B', gain({ mil: 4 }), discard('ruler'), op('setStability', { value: -1 }), op('napoleon'), act('war'));
card('457B', op('americanIndependence'));
card('458B', gain({ mil: 1 }), op('terror'));

card('453B', all(op('desertion')), may(refresh()));
card('44A-2', gain({ prestige: 1 }), all(op('rightsResearch')),
    all(when({ idea: 'Tolerance' }, may(removeUnrest(2))), when({ idea: 'Absolute Monarchy' }, gain({ stability: -1 }), unrest(3))));
card('452B', all(either(cost({ adm: 3, mil: 2 }), [gain({ stability: -1 }), unrest('all', towns({ large: true }))])),
    all(when({ idea: 'Constitutional Monarchy' }, may(draw('dip'))), when({ idea: 'Absolute Monarchy' }, gain({ stability: -1, mil: 1 }))));

// Defying Destiny Realm Events. Recipients and conditional continuations are
// kept in printed order; the Event's historical ruler is handled separately.
card('102-3', branch(
    [R(gain({ stability: 1 }), unrest(2), either(gain({ dip: 3 }), influence(4, 'ARAGON'))), gain({ mil: 1 })],
    R(influence(3, 'PORTUGAL'), gain({ stability: -1 }), discardInfluence(2, 'ARAGON'))),
    R(may(marriage({ kind: 'realms', playersOrInfluenced: true }))));
card('124-1', branch(
    [R(gain({ mil: 1 }), claim(near()), act('recruit', { landOnly: true, maximum: 7, halfCost: true })), gain({ mil: 1 })],
    [R(gain({ adm: 1 }), may(either(develop(), removeUnrest(2)))), gain({ adm: 1 })]));
card('219-2', branch(
    [R(stateFaith('counter-reformed'), may(faith('counter-reformed', realmAreas(), 1)), marriage({ kind: 'realms', faith: 'catholic', hre: true })), gain({ mil: 1 })],
    [R(gain({ stability: -1 }), discard('advisor')), gain({ adm: 2 })]));
card('220-1', branch(
    [faith('catholic', 'BOHEMIA'), unrest(2, realmTowns('bohemia')), R(gain({ cardinal: 1 })), gain({ adm: 1 })],
    [faith('protestant', 'BOHEMIA'), R(influence(4, { kind: 'areas', faith: 'protestant', hre: true }), op('endAlliance', { realm: 'austria' }), discardInfluence(4, { kind: 'areas', faith: 'catholic' })), claim('BOHEMIA')]));

// Deluxe/Defying Destiny A-Events explicitly printed in S3-01 Event Decks.
const growthA = [cost({ ducats: 3 }), develop(towns({ small: true, capital: true })), gain({ adm: 2 })];
const growthB = [cost({ mil: 2 }), unrest(1), research('Serfdom')];
card('11A-4', branch(growthA, [...growthB, who('opponents', may(cost({ adm: 2 }), branch(growthA, growthB)))]));
card('14A-4', branch(
    [pick('hungarianArea', realmAreas('hungary')), influence(2, areas('$hungarianArea')), marriage('hungary'), alliance('hungary')],
    [act('war', { target: 'hungary' }), who('all', when({ any: [{ near: 'hungary' }, { married: 'hungary' }] }, claim(realmAreas('hungary')))), succession('hungary'), gain({ mil: 1 })]
));
card('31A-3', op('patriotismDnpr'));

// Every other PR makes this decision; it is not the active player's A/B choice.
card('367B', gain({ adm: 2 }), op('expand', { selector: { kind: 'nodes' } }),
    who('others', op('choice', { choices: [
        { id: 'A', label: 'Invest in shared infrastructure', steps: [cost({ ducats: 8 }), gain({ adm: 1, dip: 1 }),
            op('choice', { choices: [
                { id: 'merchant', label: 'Refresh a Merchant', condition: { exhaustedMerchant: true }, steps: [op('refreshMerchant')] },
                { id: 'influence', label: 'Gain Influence', steps: [influence(2, near('actor'))] },
            ] }), A(gain({ prestige: 1, ducats: 3 }))] },
        { id: 'B', label: 'Support local markets', steps: [gain({ prestige: -1, ducats: 2 }), removeUnrest(1)] },
    ] })));



// ---------------------------------------------------------------------------
// Scenario Book IV — Defying Destiny. Executable transcriptions of the DD
// Event decks (EU4/transcription/cards/dd-events-age-*.md). Mercenary Leaders
// follow dd-new-rules: option A may crown the Leader (leaderRuler /
// historicalRuler check eligibility); option B appoints the General/Admiral.
const P = (extra = {}) => ({ kind: 'realms', players: true, ...extra });
const ids = (list, extra = {}) => ({ kind: 'realms', ids: Array.isArray(list) ? list : [list], ...extra });
const anyRealm = (extra = {}) => ({ kind: 'realms', ...extra });
const truce = (selector, count = 1, extra = {}) => op('truce', { selector: typeof selector === 'string' ? ids(selector) : selector, count, ...extra });
const removeTruce = (selector, count = 1) => op('removeTruce', { selector: typeof selector === 'string' ? ids(selector) : selector, count });
const endAlliance = (selector, count = 1, extra = {}) => op('endAlliance', { selector: typeof selector === 'string' ? ids(selector) : selector, count, ...extra });
const endMarriage = (selector, count = 1) => op('endAlliance', { type: 'marriage', selector: typeof selector === 'string' ? ids(selector) : selector, count });
const endAllAlliances = (extra = {}) => op('endAllAlliances', extra);
const disputed = (realm = 'self') => op('succession', { selector: { kind: 'realms', ids: [realm], allowSelf: true } });
const leader = (role = 'general', extra = {}) => op('eventLeader', { role, ...extra });
const crowned = () => op('leaderRuler');
const noRuler = () => op('noRuler');
const advisorCard = () => op('eventAdvisorCard');
const ill = (amount = 1) => op('rulerIll', { amount });
const whitePeace = (realm, extra = {}) => op('endWarWhitePeace', { realm, ...extra });
const pirate = (names, count = 1, extra = {}) => op('pirate', { selector: { kind: 'nodes', names }, count, ...extra });
const core = (selector, count = 1) => op('core', { selector, count });
const revolution = (selector = { kind: 'areas', owner: 'self' }, count = 1) => op('revolution', { selector, count });
const removeRevolution = (selector = { kind: 'areas', owner: 'self' }, count = 1) => op('removeRevolution', { selector, count });
const removeClaim = (selector, count = 1) => op('removeClaim', { selector: typeof selector === 'string' ? areas(selector) : selector, count });
const halfRecruit = (maximum, extra = {}) => act('recruit', { halfCost: true, maximum, ...extra });
const galleys = maximum => op('shipPaid', { maximum, type: 'galley', ducats: 2 });
const accepted = key => ({ selector: { kind: 'realms', ids: ['$' + key] } });
const dnpr = (realm, colour, selector, count = 'all', extra = {}) => op('dnpr', { realm, colour, selector, count, ...extra });
const remove = (selector, extra = {}) => op('removeHoldings', { selector, ...extra });
const flag = (name, value = true) => op('flag', { key: name, value });

// --- Age I -----------------------------------------------------------------
card('118-1', branch([R(remove({ kind: 'provinces', core: 'naples', owner: 'self', includeVassals: true }), take('town', province('Navarra'), { replace: true }), alliance('naples'), marriage('naples'),
    either(gain({ cardinal: 1 }), influence(2, 'CENTRAL ITALY'))), gain({ dip: 2 })],
    [R(gain({ cardinal: -1, stability: -1 }), unrest('all', towns({ vassals: true, areas: ['NAPLES'] }))), gain({ mil: 2 })]));
card('118-2', branch([unrest(2, inAreas('LEON')), rebels(3, 'LEON'), R(gain({ prestige: 1 }), either(gain({ dip: 2 }), influence(3, 'CASTILE')), marriage('castile'), alliance('castile'))],
    [R(gain({ prestige: -1 }), either(removeClaim('CASTILE'), discardInfluence(2, areas('CASTILE'))), gain({ stability: 1 }), pick('a', areas('NAPLES', 'CENTRAL ITALY')), influence(2, areas('$a'))), gain({ dip: 1 })]));
card('119-1', branch([gain({ mil: 2 }), claim(near('bavaria')), who({ playersNear: '$last', except: ['actor'] }, claim(areas('$last')), gain({ mil: 1 }))],
    R(op('removeOpponentTokens', { selector: near('self'), count: 2, upTo: true }), A(gain({ dip: '$claimsRemoved' })))));
card('119-2', branch(either(develop(towns({ small: true, areas: ['BAVARIA & SWABIA'] })), [unrest(1, inAreas('BAVARIA & SWABIA')), rebels(2, 'BAVARIA & SWABIA'), gain({ mil: 1 })]),
    [R(marriage('austria'), claim(areas('BAVARIA & SWABIA', 'RHINELAND'))), who('austria', op('cb', { target: { realmOwning: 'München' } })), gain({ dip: 1 })]));
card('120-1', branch([R(may(research('Tolerance'), who('pope', may(op('excommunicate', { realm: 'bohemia' }))))), gain({ adm: 1 })],
    [R(unrest(2), gain({ cardinal: 1 }), pick('n', nprs({ faith: 'catholic', outsideHre: true, influence: 1 })), marriage(ids('$n')), alliance(ids('$n'))), gain({ dip: 1 })]));
card('120-2', branch([R(marriage('hungary')), pick('r', ids(['bohemia', 'hungary'], { allowSelf: true })), op('succession', { selector: { kind: 'realms', ids: ['$r'], allowSelf: true } }),
    either(alliance(ids('$r')), claim({ kind: 'areas', owner: '$r', near: 'self' }))], [R(marriage('poland'), may(alliance('poland'))), gain({ dip: 1 })]));
card('121-1', branch([R(gain({ prestige: 2, mil: 1 }), claim(near('RHINELAND', { include: true })), pick('n', nprs({ areas: '$last' })), op('nprWars', { realms: '$n', target: 'self' }),
    who({ playersNear: '$last' }, claim(areas('$last'))))], may(cost({ ducats: 5 }), pick('a', areas('RHINELAND', 'SEINE', 'FLANDERS & WALLONIA')), unrest(2, inAreas('$a')), rebels(3, areas('$a')))));
card('121-2', R(pick('p', P()), marriage(ids('$p')), alliance(ids('$p')), disputed('self')), gain({ mil: 1 }), claim('SEINE'),
    branch(R(gain({ prestige: 2 }), unrest(2, towns({ vassalsOnly: true }))), R(gain({ prestige: -2, ducats: -6 }))));
card('122-1', branch([R(pick('a', areas('NAPLES', 'LOMBARDY', 'VENETIA')), influence(4, areas('$a')), truce({ kind: 'realms', areas: ['NAPLES', 'LOMBARDY', 'VENETIA'], peaceful: true, notAtWarWith: 'self' }, 3, { upTo: true })), gain({ dip: 1 })],
    [who({ playersNear: 'CENTRAL ITALY', land: true, include: true }, gain({ stability: -1 }), either(gain({ mil: 1 }), claim('CENTRAL ITALY'))),
        who('pope', either([cost({ dip: 1 }), op('excommunicate', { realm: 'florence' })], gain({ prestige: -2 })))]));
card('122-2', faith('diverse', near('CENTRAL ITALY', { land: true, include: true }), 1),
    branch([who('pope', either(op('excommunicate', { realm: 'actor' }), gain({ prestige: -2 }))), gain({ stability: -1 }), may(removeUnrest(1)), gain({ adm: 2 }), crowned()],
        [either(gain({ cardinal: 1 }), alliance(ids(['papal-states', 'florence']))), noRuler()]));
card('123-1', gain({ mil: 1 }), who({ playersNear: 'realm', range: 2 }, op('choice', { main: true, choices: [
    { id: 'A', steps: [R(claim(realmAreas('self'))), claim(realmAreas('realm')), gain({ mil: 1 }), R(gain({ mil: 1 }))] },
    { id: 'B', steps: [op('transferDucats', { amount: 5, target: 'realm' }), when({ not: { atWar: true } }, either(truce('realm'), [cost({ ducats: 5 }), alliance('realm')]))] }] })));
card('123-2', branch(R(may(cost({ mil: 2 }), exhaust(2), pick('a', areas('KAZAN', 'CRIMEA', 'CAUCASUS')), influence(3, areas('$a')), alliance(nprs({ areas: ['KAZAN', 'CRIMEA', 'CAUCASUS'] })), alliance('nogai'))),
    [R(alliance(P({ near: 'self' }))), alliance(nprs({ near: 'great-horde' }))]));
card('124-2', branch(R(marriage('bohemia'), alliance('bohemia')),
    [R(reject(), gain({ adm: 1 }), disputed('self'), op('disband', { count: 4 })), gain({ mil: 2 }), claim({ kind: 'areas', owner: 'hungary', near: 'self' })]));
card('12A-3', when({ cardinals: 1 }, may(cost({ dip: 1 }), claim({ kind: 'areas', distant: true, nearClaimTownOrShip: true }, 2), op('clearClaimsOf', { areas: '$last', dipPerClaim: 1 }))),
    who('others', when({ cardinals: 1 }, may(cost({ dip: 1 }), claim({ kind: 'areas', distant: true, nearClaimTownOrShip: true, noCatholicToken: true })))));
card('13A-3', branch([gain({ adm: 1, ducats: { metric: 'cardDucats' } })], op('harvestDraw')));
card('163B', who({ realmOwning: 'Granada' }, may(cost({ adm: 1 }), gain({ cardinal: 1 }), faith('catholic', 'ANDALUCIA'))),
    who({ playersWith: { selector: { kind: 'areas', owner: 'self', daggerSea: true } }, exceptOwnerOf: 'Granada' }, op('choice', { main: true, choices: [
        { id: 'A', steps: [removeUnrest(1)] },
        { id: 'B', steps: [gain({ stability: -1, cardinal: -1 }), research({}), appoint('advisor', 'discard', { top: 5 })] }] })));
card('164B', pick('t', P({ allowSelf: true, troubled: true })), who('$t', op('choice', { main: true, choices: [
    { id: 'A', steps: [op('ruler', { event: '164B' }), op('setStability', { value: -1 }), disputed('self')] },
    { id: 'B', steps: [gain({ mil: 2 }), rebels(3, realmAreas('self'))] }] })));
card('165B', who({ playersWith: { cardinals: 1 } }, op('choice', { main: true, choices: [
    { id: 'A', steps: [gain({ cardinal: -1 })] },
    { id: 'B', steps: [cost({ ducats: 5, dip: 1 }), gain({ cardinal: 1 }), when({ faith: 'catholic' }, either(gain({ adm: 1 }), [cost({ dip: 1, ducats: 2 }), gain({ cardinal: 1 }), may(cost({ dip: 1, ducats: 2 }), gain({ cardinal: 1 }))]))] }] })));
card('166B', branch([remove(province('Albania'), { dnpr: true }), who('$removedOwners', claim('SERBIA & ALBANIA')), gain({ mil: 1 }), crowned()],
    [cost({ ducats: 5 }), influence(2, 'SERBIA & ALBANIA'), units('infantry', 2, { mercenary: true, where: 'SERBIA & ALBANIA', selector: areas('SERBIA & ALBANIA') }), leader('general', { where: 'SERBIA & ALBANIA' }), alliance('albania'), noRuler()]));
card('167B', branch([unrest(3, { ...inAreas(), faith: 'catholic' }, { upTo: true, minimum: 1 }), who('$affected', gain({ ducats: { metric: 'ownUnrestAdded', factor: 5 } })), who('pope', gain({ ducats: { metric: 'added', factor: 3 } })), faith('diverse', areas('$affectedAreas'), 1)],
    [cost({ adm: 1 }), gain({ ducats: 12, interest: 1 }), may(advisorCard())]));
card('168B', branch([unrest(2, { ...inAreas(), nearProvinces: ['Tirgoviste'] }), op('rebelDice', { areas: '$affectedAreas' }), gain({ mil: 1 }), crowned()],
    [when({ near: 'wallachia' }, influence(2, 'WALLACHIA & BULGARIA'), alliance('wallachia'), may(cost({ mil: 1 }), units('infantry', 2, { mercenary: true }), leader('general'))), noRuler()]));
card('169B', branch([disputed('self'), op('ruler', { event: '169B' }), endMarriage(nprs({ marriedTo: 'self' }), 2), who('$flippedMarriages', gain({ mil: 1 }))],
    [pick('t', P()), who('$t', either(ill(1), op('succession', { selector: nprs({ marriedTo: 'self' }), count: 1 }))), gain({ mil: 1 })]));
card('170B', branch([cost({ dip: 3 }), pick('n', nprs({ areas: ['CENTRAL ITALY', 'LOMBARDY'] })), influence(2, realmAreas('$n')), alliance(ids('$n')), claim(near('$n', { land: true })),
    who('others', may(cost({ dip: 1 }), claim(realmAreas('$n')))), crowned()],
    [cost({ ducats: 8 }), units('infantry', 3, { mercenary: true }), leader('general'), noRuler()]));
card('106-3', branch(R(galleys(8), gain({ mil: { metric: 'spentQuarter' } })),
    [R(pirate(['Genoa', 'Adriatic Sea']), unrest(1, { kind: 'towns', owner: 'any', nearNode: '$last' }), appoint('admiral', 'discard', { decks: ['dip', 'mil'] })), gain({ mil: 1 })]));
card('125-1', branch([R(gain({ prestige: 2, stability: 1 }), alliance('poland'), marriage('poland'), influence(3, realmAreas('poland'))), either(gain({ dip: 1 }), claim({ kind: 'areas', owner: 'lithuania', near: 'self' }))],
    [R(gain({ prestige: -1, stability: -1 }), endAlliance('poland'), gain({ mil: 1 }), claim(realmAreas('poland')), disputed('poland')), gain({ mil: 1 })]));
card('125-2', who({ playersNear: 'EASTERN UKRAINE' }, claim(near('EASTERN UKRAINE', { include: true }), 1, { save: 'placed' })),
    branch([gain({ mil: 2 }), alliance(ids(['livonian-order', 'crimea'])), act('war', { mandatory: true, selector: { kind: 'realms', near: 'EASTERN UKRAINE' }, repeat: 2 })],
        [rebels(3, near('$placed')), gain({ mil: 1 })]));
card('126-1', branch([who('others', when({ nearArea: 'actorCapital' }, claim(areas('$actorCapital')))), claim('LOMBARDY'), R(gain({ mil: 1 })), crowned()],
    [cost({ ducats: 5 }), leader('general'), either(gain({ stability: -1 }), act('war', { target: 'milan', mandatory: true, free: true })), R(op('govForm', { form: 'republic' })), noRuler()]));
card('126-2', branch([R(gain({ stability: 1 }), alliance('france')), who({ playersNear: 'LOMBARDY', except: ['realm'] }, gain({ mil: 1 }), claim('LOMBARDY')), gain({ mil: 1 })],
    [R(gain({ stability: -1 }), endAlliance(P()), alliance(P({ notIds: ['$lastRealm'] }))), act('war')]));
card('127-1', branch([R(gain({ stability: -1 }), discard('advisor'), unrest(2, inAreas('SOUTHERN MOROCCO')), rebels(2, 'SOUTHERN MOROCCO')),
    who({ playersNear: 'morocco', land: true }, may(either(alliance('morocco'), removeTruce('morocco')))), gain({ mil: 1 })],
    [R(reject(), unrest(2), gain({ stability: -2 }), discard('advisor')), gain({ adm: 1 })]));
card('127-2', branch(R(may(cost({ adm: 2 }), research({ deck: 'adm' }), appoint('advisor', 'discard', { top: 5 })), unrest(2, inAreas('SOUTHERN MOROCCO')), rebels(1, 'SOUTHERN MOROCCO')),
    R(when({ playersOwnAll: 'ANDALUCIA' }, claim('ANDALUCIA'), gain({ manpowerBonus: 1 }), may(develop())))));
card('128-1', branch([R(gain({ adm: 2 }), unrest(1), discardInfluence(2, areas('SVEALAND')), removeTruce('sweden')), gain({ dip: 1 })],
    [R(gain({ mil: 1 }), unrest(2), alliance('sweden')), who('denmark', war('norway', { breakTruce: true, breakAlliance: true, mandatory: true })), gain({ mil: 1 })]));
card('128-2', branch([who('denmark', war('norway', { breakTruce: true, breakAlliance: true, mandatory: true })), R(gain({ stability: -1 }), unrest(2), gain({ prestige: 2, mil: 2 }), influence(2, 'SVEALAND')), gain({ mil: 1 })],
    [R(unrest(1), alliance('denmark'), reject({ keep: true })), gain({ dip: 1 })]));
card('129-1', branch([gain({ mil: 1 }), R(may(cost({ mil: 1 }), unrest(2, inAreas('MOSCOW & RYAZAN')), rebels(3, 'MOSCOW & RYAZAN'), A(may(cost({ mil: 1 }), pick('a', realmAreas('novgorod')), unrest(2, inAreas('$a')), rebels(3, areas('$a'))))))],
    [R(gain({ prestige: -2 }), truce('muscovy')), gain({ dip: 1 })]));
card('129-2', branch([R(alliance('lithuania'), marriage('lithuania'), unrest(2), endAlliance('muscovy'), removeTruce('muscovy')), gain({ mil: 1 }), crowned()],
    [R(gain({ prestige: -2, stability: -1 }), discard('advisor'), endAlliance(ids(['lithuania', 'poland']), 2), alliance('muscovy'), marriage('muscovy')), noRuler()]));
card('130-1', branch([R(exhaust(3), unrest(2), gain({ stability: -1 }), take('town', province('Urfa', 'Mush', 'Erzurum'), { replace: true }), claim(areas('CAUCASUS', 'ISFAHAN'), 2), alliance(ids(['georgia', 'trebizond']))), gain({ mil: 1 })],
    R(reject({ keep: true }))));
card('130-2', branch([pick('a', areas('TRANSCAUCASIA', 'CAUCASUS', 'KURDISTAN'), 3, { distribute: true }), unrest(3, inAreas('TRANSCAUCASIA', 'CAUCASUS', 'KURDISTAN')), op('setAreaFaith', { areas: ['TRANSCAUCASIA', 'CAUCASUS', 'KURDISTAN'], faith: 'shia' }),
    R(gain({ stability: -1, manpowerBonus: 2 }), may(claim(near('self', { continents: ['Индия и Аравия'] }), 2)))],
    R(reject(), may(cost({ mil: 3 }), research('Noble Knights')))));
card('131-1', branch(R(marriage('france'), alliance('france'), influence(3, realmAreas('france')), discardInfluence(2, { kind: 'areas', hre: true })),
    [R(marriage('emperor'), alliance('emperor'), influence(2, near('self', { hre: true })), gain({ stability: -1 }), discardInfluence(2, realmAreas('france'))), gain({ dip: 2 })]));
card('131-2', branch([R(truce(P({ near: 'self', notAtWarWith: 'self' }), 'all'), who('$last', when({ unitsNear: 'LOMBARDY' }, claim('LOMBARDY'), gain({ mil: 1 }), may(act('activate', { landOnly: true, toAreasOf: 'savoy' }))))), gain({ dip: 2 })],
    [R(gain({ stability: -1 })), either(gain({ mil: 2 }), claim('LOMBARDY'))]));
card('132-1', unrest(2, inAreas('SAXONY')), branch([R(may(pick('t', towns({ areas: ['SAXONY'] })), op('townToDnpr', { town: '$t', marriage: true }), removeUnrest('all'), gain({ stability: 1 }))), gain({ adm: 1 })],
    [R(gain({ stability: -1 }), rebels(2, 'SAXONY'), claim('BOHEMIA')), gain({ mil: 1 })]));
card('132-2', branch([gain({ dip: 1 }), R(may(cost({ adm: 2, ducats: 5 }), either(research({ deck: 'adm' }), [draw('adm', 3), op('discardHand', { count: 1, deck: 'adm' })])))],
    [R(influence(2, near('self')), marriage('bohemia')), who({ playersNear: 'BOHEMIA', except: ['realm'] }, claim('BOHEMIA'))]));
card('133-1', unrest(1, inAreas('SCOTLAND')), rebels(2, 'SCOTLAND'), branch([R(may(cost({ adm: 2 }), gain({ stability: 1 }), op('removeRebels', { area: 'SCOTLAND', count: 2 }))), marriage(ids(['denmark', 'norway', 'england']))],
    [R(gain({ mil: 1 })), either(gain({ mil: 1 }), claim('SCOTLAND'))]));
card('133-2', unrest(1, inAreas('SCOTLAND')), rebels(2, 'SCOTLAND'), branch(R(may(either(cost({ dip: 1 }), cost({ mil: 1 })), either([removeUnrest('all', inAreas('SCOTLAND')), op('removeRebels', { area: 'SCOTLAND', count: 'all' })], claim('NORTHUMBRIA')))),
    R(gain({ mil: 1 }), reject({ keep: true }))));
card('134-1', branch([R(op('blockade', { selector: towns({ port: true }) })), who('poland', war('teutonic-order', { mandatory: true })), R(gain({ mil: 1 }), may(halfRecruit(5, { mercenaryOnly: true }))), gain({ mil: 1 }), claim('PRUSSIA')],
    [R(gain({ prestige: -2, stability: -2 }), may(act('trade'))), gain({ dip: 1 })]));
card('134-2', branch([R(alliance(anyRealm({ near: 'poland' }), 1, { save: 'ally' }), when({ npr: '$ally' }, influence(2, realmAreas('$ally')))), act('war')],
    [R(gain({ prestige: -2, mil: -2, adm: 2 }), alliance('poland')), gain({ dip: 1 })]));
card('135-1', branch([R(may(influence(2, { kind: 'areas', daggerSea: true })), either(develop(), op('expand', { selector: { kind: 'nodes', names: ['Genoa'] } }))), act('trade')],
    [R(gain({ mil: 1 }), claim(areas('ALGERIA', 'NORTH SAHARA'))), act('recruit')]));
card('135-2', branch([pirate(['Genoa', 'Adriatic Sea', 'Sevilla', 'Alexandria'], 3, { distribute: true }), R(unrest(1), may(act('trade', { ignorePirates: true })))],
    [R(cost({ mil: 2 }), gain({ prestige: 1 }), influence(2, { kind: 'areas', faith: 'catholic' })), gain({ dip: 1 })]));

// --- Age II ----------------------------------------------------------------
card('21A-3', pick('n', nprs({ near: P({ allowSelf: true }), peaceful: true, mainMap: true })), op('nprToDnpr', { realm: '$n', extraProvinces: 3 }),
    pick('a', near('$n')), rebels(3, areas('$a')), unrest(2, inAreas('$a')));
card('22A-3', faith('protestant', areas('ROYAL HUNGARY', 'TRANSYLVANIA'), 1),
    who({ playersWith: { any: [{ married: 'hungary' }, { truceWith: 'hungary' }] } }, claim({ kind: 'areas', realms: ['hungary', 'croatia'] }, 2, { upTo: true })),
    may(either(cost({ dip: 3 }), cost({ mil: 3 })), op('claimedTowns', { realms: ['hungary', 'croatia'] })));
card('23A-3', dnpr('mughals', 'pink', province('Delhi', 'Doab'), 'all', { replace: true, overrideCore: true }), dnpr('bukhara', 'green', province('Samarkand'), 'all', { replace: true, overrideCore: true }), dnpr('kazakh', 'blue', province('Kazakhstan'), 'all', { replace: true, overrideCore: true }),
    branch(either(alliance(ids(['dnpr-pink', 'dnpr-green', 'dnpr-blue'])), act('trade', { draw: 5 })),
        [gain({ mil: 1 }), claim({ kind: 'areas', near: ['dnpr-pink', 'dnpr-green', 'dnpr-blue'], nearOwnTownOrShip: true })]));
card('22A-4', gain({ mil: 1 }), who({ playersWith: { any: [{ stabilityBelow: 0 }, { exhaustedAtLeast: 3 }, { dissent: true }] } }, op('choice', { main: true, choices: [
    { id: 'A', steps: [cost({ adm: 3, ducats: 8 }), gain({ prestige: -3 })] },
    { id: 'B', steps: [gain({ stability: -1 }), unrest(2, towns({ vassals: true }), { rebelsPer: 1 }), op('unrestPerNegativeStability', { unrest: 2, mil: 1 })] }] })));
card('218-1', branch(R(reject(), when({ allied: 'castile' }, gain({ mil: 2 }), who('castile', gain({ mil: 2 }))), alliance('castile'), marriage('castile')),
    [op('marriageToClaim', { a: 'aragon', b: 'castile' }), R(marriage('france')), gain({ mil: 1 })]));
card('218-2', branch([R(alliance(ids(['papal-states', 'venice', 'florence', 'genoa']), 2, { save: 'league' }), influence(3, realmAreas('$league'))),
    who({ playersWith: { faith: 'muslim' } }, either(gain({ mil: 1 }), [cost({ dip: 1 }), claim({ kind: 'areas', areasOrNear: [['SICILY'], ['SICILY']], hasHoldingOf: 'aragon', orNames: ['SICILY'] })]))],
    [pirate(['Genoa']), units('galley', 3)]));
card('265B', branch([who({ playersWith: { distantTowns: true } }, unrest(2, towns({ core: 'self' }))), gain({ dip: 2 })],
    [unrest(2, towns({ distant: true })), research('Tolerance'), who({ playersWith: { distantTowns: true }, except: ['actor'] }, unrest(1, towns({ distant: true })))]));
card('266B', branch([galleys(8), crowned()], [op('navalAllies'), either(act('naval'), act('war')), when({ cardinals: 1, selector: { kind: 'fleets', galley: true } }, may(leader('admiral'))), noRuler()]));
card('267B', branch(may(cost({ ducats: 4 }), act('explore', { ignoreSkull: true, onTerritory: [gain({ colonists: 2 })], onDistantNpr: [either(gain({ dip: 1 }), gain({ mil: 1 }))] })),
    may(cost({ dip: 2 }), research('Quest for the New World', {}, { noPrestige: true }))));
card('269B', branch(op('personalUnion'), [marriage(nprs({ near: 'self' }), 1, { save: 'bride' }), influence(3, realmAreas('$bride'))]));
card('271B', dnpr('moldavia', 'blue', { kind: 'provinces', names: ['Hunyad', 'Torda', 'Tirgoviste', 'Buzau', 'Suceava', 'Basarabia'] }, 5, { upTo: true, replace: true, overrideCore: true }),
    who({ playersNear: '$affectedAreas' }, claim(areas('$affectedAreas'))),
    branch([pick('a', { kind: 'areas', names: '$affectedAreas', near: 'self' }), influence(2, areas('$a')), take('vassal', { kind: 'provinces', names: ['Hunyad', 'Torda', 'Tirgoviste', 'Buzau', 'Suceava', 'Basarabia'], areas: ['$a'] }, { count: 2, replace: true })],
        unrest(2, inAreas('MOLDAVIA'), { near: true })));
card('272B', influence(2, 'ESTONIA & LIVONIA'), who({ playersWith: { influenceIn: 'ESTONIA & LIVONIA' } }, claim('ESTONIA & LIVONIA')),
    branch(when({ nearAreas: ['ESTONIA & LIVONIA'] }, take('vassal', { kind: 'provinces', npr: true, areas: ['ESTONIA & LIVONIA'] }, { count: { metric: 'influenceIn', area: 'ESTONIA & LIVONIA' }, replace: true })),
        [gain({ mil: 1 }), op('dnprOfAdjacent', { owner: 'livonian-order' })]));
card('273B', branch([either(act('war'), [cost({ mil: 3 }), research({ deck: 'mil' })]), crowned()],
    [cost({ mil: 1 }), leader('general'), act('activate', { landOnly: true, siegeReward: { mil: 1, ducats: 10, cardinal: -1, illHealthToken: true } }), noRuler()]));
card('274B', op('ideaRow'), branch(may(faith('diverse', realmAreas('self'), 1), advisorCard()), may(cost({ dip: 3 }), research({ deck: 'dip' }))));
card('221-1', branch([pirate(['North Sea']), R(op('shipPaid', { maximum: 4, type: 'lightShip', ducats: 1, vassalPorts: true })), gain({ mil: 1 })],
    [R(either(cost({ dip: 2 }), cost({ ducats: 6 })), either(marriage({ kind: 'realms', ownsProvince: 'Lothian' }), influence(2, 'SCOTLAND'))), gain({ dip: 1 })]));
card('221-2', branch([pick('a', realmAreas('burgundy')), either(faith('counter-reformed', areas('$a')), faith('protestant', areas('$a'))), unrest(2, inAreas('$a')), rebels(4, areas('$a')), R(gain({ mil: 1 })), gain({ mil: 1 })],
    R(truce(P({ near: 'self', peaceful: true })), may(cost({ adm: 3 }), research('Tolerance'), removeUnrest(1), op('moveCapital', { optional: true })))));
card('222-1', branch([R(gain({ prestige: 1 }), claim(areas('LOMBARDY', 'CENTRAL ITALY')), may(alliance(ids(['castile', 'emperor']), 1, { both: { mil: 1 } }))), gain({ mil: 1 })],
    [gain({ adm: 1 }), R(may(either(halfRecruit(4, { mercenaryOnly: true }), [cost({ mil: 2 }), research('Defensive Mentality')])))]));
card('222-2', branch(R(endAlliance(P()), alliance(P({ notIds: ['$lastRealm'] })), may(either([cost({ adm: 2 }), research('Bureaucracy')], [cost({ dip: 2 }), research('Shrewd Trade Practices')]))),
    [gain({ adm: 1 }), R(may(cost({ adm: 3 }), either(gain({ stability: 1 }), research('Tolerance'))))]));
card('223-1', branch([R(may(either(cost({ dip: 3 }), cost({ mil: 3 })), op('annexAllies', { maxTax: 4, count: 2, adjacent: true }))), gain({ mil: 1 })],
    [R(gain({ mil: -1 }), reject(), may(op('expand', { selector: { kind: 'nodes' } }))), act('trade')]));
card('223-2', branch([R(alliance('ottomans', 1, { both: { mil: 1 } }), claim({ kind: 'areas', near: 'self', alsoNear: 'ottomans' })), gain({ mil: 1 })],
    [R(pick('d', near('self', { distant: true }), 2), who('self', either(claim(areas('$d')), alliance(nprs({ areas: '$d' }))), either(claim(areas('$d')), alliance(nprs({ areas: '$d' }))))), gain({ dip: 1 })]));
card('224-1', branch([R(may(alliance(ids(['ottomans', 'poland'])))), who('austria', gain({ mil: 2 }))],
    [R(reject(), marriage('austria'), alliance('austria')), unrest(2, inAreas('TRANSYLVANIA')), gain({ dip: 1 }), disputed('hungary')]));
card('224-2', faith('protestant', 'TRANSYLVANIA'), branch(R(may(cost({ adm: 2 }), research('Tolerance'), removeUnrest(1), stateFaith('protestant')), who({ playersNear: 'hungary', land: true }, may(cost({ adm: 3 }), research('Tolerance')))),
    R(may(cost({ adm: 3 }), research('Inquisition')))));
card('225-1', branch([R(either(influence(4, realmAreas('poland')), [cost({ ducats: 6 }), gain({ stability: -1 }), op('vassalsToTowns', { core: ['poland', 'mazovia'] })])), gain({ dip: 1 })],
    [R(reject(), discardInfluence(3, realmAreas('poland')), may(removeUnrest(2, towns()))), gain({ mil: 1 })]));
card('225-2', branch([R(may(cost({ adm: 3 }), research({ deck: 'adm' }), faith('counter-reformed', near('LITHUANIA', { include: true }), 1))), gain({ adm: 2 }), crowned()],
    [R(may(either(leader('general'), appoint('general', 'discard')), act('activate', { landOnly: true }))), gain({ mil: 1 }), noRuler()]));
card('226-1', branch([R(endAlliance(P()), alliance(P({ notIds: ['$lastRealm'] }), 1, { save: 'ally' }), when(accepted('ally'), when({ nearRealm: '$ally' }, gain({ dip: 1 }), who('$ally', gain({ dip: 1 }))))), gain({ mil: 1 })],
    [R(gain({ prestige: -2 }), marriage('castile'), alliance('castile'), op('rulerHealth', { amount: 1 })), claim('LOMBARDY')]));
card('226-2', branch([R(alliance(P({ near: 'self' }), 1, { save: 'ally' }), marriage(ids('$ally')), when(accepted('ally'), gain({ stability: 1 }), removeClaim({ kind: 'areas' }, 'all'))), may(develop()), crowned()],
    [cost({ mil: 1 }), leader('any'), act('activate'), noRuler()]));
card('227-1', branch([unrest(1, inAreas('NORTHERN MOROCCO')), rebels(2, 'NORTHERN MOROCCO'), removeUnrest('all', inAreas('SOUTHERN MOROCCO')), op('removeRebels', { area: 'SOUTHERN MOROCCO', count: 'all' }),
    who({ playersNear: 'NORTHERN MOROCCO' }, may(cost({ dip: 1 }), claim('NORTHERN MOROCCO'))), R(gain({ mil: 3, stability: -1 }), endAllAlliances())],
    [R(gain({ stability: 1, ducats: -7 }), reject()), gain({ dip: 1 })]));
card('227-2', branch([R(may(either(claim(near('self', { continents: ['Африка'] })), alliance(ids(['timbuktu', 'mali', 'songhai']))))), either(gain({ mil: 1 }), gain({ colonists: 2 }))],
    [R(may(either(develop(towns({ small: true, names: ['Marrakech', 'Sus', 'Tafilalt'] })), act('trade')))), gain({ dip: 1 })]));
card('228-1', branch([R(gain({ cardinal: 1 }), may(op('removeFaithToken', { faith: 'protestant', selector: realmAreas('self') }))), either(claim('ØSTLANDET'), gain({ dip: 2 }))],
    [faith('protestant', 'ØSTLANDET'), R(reject(), may(either([stateFaith('protestant'), gain({ ducats: 8 })], [gain({ mil: 1 }), claim('SVEALAND')])))]));
card('228-2', branch([R(may(develop()), either(marriage('scotland'), op('expand', { selector: { kind: 'nodes', names: ['North Sea'] } }))), act('trade')],
    [gain({ dip: 1 }), R(may(either(act('explore'), [cost({ dip: 3 }), research('Mercantilism')])))]));
card('229-1', branch([pick('a', near('NOVGOROD')), unrest(2, inAreas('$a')), rebels(2, areas('$a')), may(cost({ mil: 1 }), claim({ kind: 'areas', hasUnrest: true }), alliance(anyRealm({ near: 'muscovy' }))), crowned()],
    [may(cost({ dip: 1 }), leader('general'), either(claim('ESTONIA & LIVONIA'), influence(2, 'ESTONIA & LIVONIA'), op('removeCoreToken', { area: 'ESTONIA & LIVONIA' }))), noRuler()]));
card('229-2', branch(R(when({ ownsAllIn: ['MOSCOW & RYAZAN'] }, gain({ mil: 3 }), may(reject({ keep: true }), op('changeRealm', { realm: 'muscovy' })))),
    R(op('reduceTown', { selector: towns({ names: ['Novgorod'] }), count: 1 }), gain({ prestige: -2 }), alliance('lithuania'), when({ ownsAllIn: ['LITHUANIA'] }, may(op('changeRealm', { realm: 'lithuania' }))))));
card('230-1', branch([unrest(2, inAreas('TRANSCAUCASIA')), rebels(3, 'TRANSCAUCASIA'), R(gain({ adm: 2 })), gain({ mil: 1 })],
    [who({ playersNear: 'persia' }, may(cost({ dip: 1, ducats: 3 }), unrest(1, realmTowns('persia', { vassals: true })), either(claim(areas('$affectedAreas')), rebels(2, areas('$affectedAreas'))))),
        R(may(either(gain({ mil: '$claimsPlacedHere' }), alliance('venice'))))]));
card('230-2', branch([R(may(either([cost({ mil: 3 }), research('Tercios/Janissaries')], core({ kind: 'areas', owner: 'self', distant: true })))), gain({ adm: 1 })],
    [R(may(either([cost({ mil: 3 }), research('Cannons')], [cost({ mil: 1 }), op('playDiscardCard', { deck: 'mil' })]))), gain({ dip: 1 })]));
card('231-1', branch([who({ realmOwning: 'Piemonte' }, may(develop(towns({ names: ['Piemonte'] }))), may(op('moveCapital', { selector: towns({ names: ['Piemonte'] }) })), removeClaim('LOMBARDY', 'all')), crowned()],
    [when({ not: { atWarWith: 'savoy' } }, cost({ ducats: 5 }), leader('general'), alliance('savoy'), war({ kind: 'realms', enemyOf: 'savoy' }, { count: 'all', breakTruce: true })), R(gain({ mil: 1 })), noRuler()]));
card('231-2', branch([R(unrest(1, towns({ names: ['Genève'] })), either(gain({ mil: 1 }), claim(near('self'))), act('war', { mandatory: true, selector: nprs({ validCb: true }) })), gain({ mil: 1 })],
    [R(endAlliance(P()), alliance(P({ notIds: ['$lastRealm'] }))), act('war')]));
card('233-1', unrest(1, inAreas('SCOTLAND')), either(faith('protestant', 'SCOTLAND'), rebels(2, 'SCOTLAND')), gain({ mil: 2 }),
    branch([R(marriage('france')), who('england', war('scotland', { mandatory: true, breakTruce: true, breakAlliance: true }))], R(marriage('england'), gain({ prestige: -2 }), endAlliance('france'))));
card('233-2', R(marriage('england'), alliance('england'), may(stateFaith('protestant'))),
    branch(R(when({ faith: 'protestant' }, gain({ stability: 1, ducats: 8, dip: -2 }), influence(3, near('self')))), [R(reject(), gain({ stability: -1 }), either(gain({ mil: 2 }), claim('IRELAND'))), gain({ mil: 1 })]));
card('234-1', branch([R(may(cost({ adm: 1, dip: 2 }), take('town', { kind: 'provinces', owner: 'livonian-order', includeVassals: true }, { replace: true }))), who({ playersNear: 'ESTONIA & LIVONIA' }, claim('ESTONIA & LIVONIA')), gain({ stability: -1 }), crowned()],
    [R(gain({ stability: -1 }), op('govForm', { lose: true, form: 'theocracy' }), stateFaith('protestant'), marriage('poland'), alliance('poland')), noRuler()]));
card('234-2', branch([marriage('poland'), alliance(anyRealm({ near: 'poland' }), 1, { save: 'ally' }), influence(2, realmAreas('$ally')), disputed('poland'), act('war'), faith('counter-reformed', near('WIELKOPOLSKA'), 1), crowned()],
    [R(alliance('poland'), gain({ adm: 1, dip: 1 })), noRuler()]));
card('235-1', branch(R(gain({ prestige: -1 }), may(op('removePirate')), alliance(anyRealm({ near: 'self' }))),
    [may(cost({ mil: 1, ducats: 3 }), op('movePirate'), op('movePirate')), gain({ mil: 1 }), claim(realmAreas('tunis')), R(gain({ stability: { metric: 'piratesIn', nodes: ['Adriatic Sea', 'Genoa'], factor: -1 } }))]));
card('235-2', R(endAllAlliances(), alliance(P({ near: 'self' }))), branch([R(galleys(6)), gain({ mil: 1 }), op('pirate', { selector: { kind: 'nodes' }, count: 1 })], R(may(appoint('advisor', 'discard', { top: 5 })))));

// --- Age III ---------------------------------------------------------------
card('32A-3', gain({ adm: 2 }), who({ playersWith: { any: [{ stabilityAtLeast: 2 }, { idea: 'Absolute Monarchy' }] } }, draw(undefined, 2), op('choice', { main: true, choices: [
    { id: 'A', steps: [op('powerForUnrest', { max: 5 })] },
    { id: 'B', steps: [pick('c', { kind: 'areas', onlyOwnProvinces: true }, 2, { upTo: true, minimum: 1 }), core(areas('$c'), 'all'), unrest(2, towns({ areas: ['$c'] }), { perArea: 2 })] }] })));
card('33A-3', pirate(['North America', 'South America', 'Indian Ocean'], 3, { distribute: true, exact: true }),
    branch(act('naval', { piratesOnly: true }), [unrest(3, { kind: 'towns', owner: 'any', port: true, nearPirates: true }), when({ count: 2, selector: towns({ port: true, nearPirates: true }) }, gain({ ducats: 5 }))]));
card('34A-4', cost({ adm: 1 }), who('others', op('choice', { main: true, choices: [
    { id: 'A', steps: [gain({ prestige: -1 }), exhaust(2), flag('iceHelp')] },
    { id: 'B', steps: [unrest(2), exhaust({ metric: 'count', selector: { kind: 'areas', owner: 'self', mainMap: true } }), gain({ ducats: { metric: 'count', selector: { kind: 'areas', owner: 'self', mainMap: true }, factor: -2 } })] }] })),
    op('iceAgeAid'));
card('318-1', gain({ mil: 1 }), claim(areas('AQUITAINE', 'LANGUEDOC', 'ARAGON', 'NAPLES')),
    branch(R(gain({ mil: 1 }), may(op('takeGeneral', { from: 'france' }))), [pick('a', areas('AQUITAINE', 'LANGUEDOC', 'ARAGON', 'NAPLES')), unrest(3, inAreas('$a')), rebels(4, areas('$a'))]));
card('318-2', disputed('castile'), branch([R(alliance('castile')), unrest(3, inAreas('LOMBARDY', 'CENTRAL ITALY', 'NAPLES')), gain({ mil: 1 }), claim(areas('LOMBARDY', 'CENTRAL ITALY', 'NAPLES'))],
    [pick('a', areas('ARAGON', 'CASTILE')), unrest(2, inAreas('$a')), rebels(5, areas('$a'))]));
card('365B', branch([who({ playersWith: { distantTowns: true } }, unrest(2, towns({ core: 'self' }))), either([cost({ adm: 2 }), research('Tolerance')], gain({ dip: 2 }))],
    [who({ highestTax: true, chooser: 'actor' }, unrest(3, towns({ nonCore: true }))), may(either(claim(areas('$affectedAreas')), influence(2, areas('$affectedAreas'))))]));
card('366B', who({ playersWith: { atWarWithPlayers: true }, actorLast: true }, op('choice', { main: true, choices: [
    { id: 'A', steps: [op('offerWhitePeace', { toAll: true, reward: { dip: 1 }, prestigePerTax: 1 })] },
    { id: 'B', steps: [gain({ mil: 1 }), who({ playersNear: 'self', except: ['self'] }, gain({ mil: 1 }))] }] })));
card('368B', branch([gain({ adm: 1 }), either(claim({ anyOf: [near('TRANSCAUCASIA', { include: true }), { kind: 'areas', continents: ['Индия и Аравия'] }] }), alliance(nprs({ anyOf: [{ kind: 'realms', npr: true, near: 'TRANSCAUCASIA', include: true }, { kind: 'realms', npr: true, continents: ['Индия и Аравия'] }] })))],
    [op('refreshMerchant'), act('trade', { draw: 5, bonusNodes: ['Astrakhan', 'Black Sea', 'Indian Ocean'], bonusPower: 2 })]));
card('369B', branch([gain({ mil: 4 }), act('recruit'), gain({ stability: -2 }), crowned()],
    [cost({ ducats: 5 }), leader('general'), pick('a', { kind: 'areas', ownPresence: true }), unrest(2, { kind: 'towns', owner: 'any', vassals: true, areas: ['$a'] }), halfRecruit(6, { mercenaryOnly: true, where: '$a' }), act('activate', { landOnly: true }), noRuler()]));
card('371B', remove(province('Mantova'), { dnpr: true }), op('succession', { selector: { kind: 'realms', capitals: ['LOMBARDY'], allowSelf: true }, count: 'all' }), gain({ mil: 1 }),
    branch([gain({ prestige: -2 }), may(removeUnrest(2)), crowned()], [may(cost({ ducats: 6 }), leader('general'), claim('LOMBARDY')), noRuler()]));
card('372B', branch([pick('e', { kind: 'realms', players: true, enemyOf: 'self' }), who('$e', remove({ kind: 'provinces', owner: 'self', deJureOfAlliesOf: 'actor' }, { count: 2, upTo: true }), op('relocateUnits', { from: 'actor' })), crowned()],
    [when({ notRealm: 'france' }, may(cost({ mil: 1 }), leader('general'), act('activate', { landOnly: true }))), noRuler()]));
card('373B', branch([gain({ mil: 1 }), when({ nearAreas: ['EASTERN UKRAINE'] }, may(halfRecruit(6, { types: ['cavalry'] })))],
    [claim(near('self', { continents: ['Северная и Центральная Азия'] })), may(unrest(1, { kind: 'towns', owner: 'any', near: '$last' }), claim(near('$last')))]));
card('374B', branch([develop(towns({ names: ['Neva'] })), act('recruit'), crowned()], [either(leader('any'), act('activate', { landOnly: true, seaBridges: ['SKAGERRAK', 'GULF OF BOTHNIA'] })), noRuler()]));
card('321-1', branch([R(may(cost({ ducats: 4 }), act('trade'), pirate(['English Channel', 'North Sea']))), gain({ dip: 1 })],
    [R(alliance(ids(['castile', 'austria']), 1, { save: 'ally' }), endAllAlliances({ except: ['$ally'] })), gain({ mil: 1 })]));
card('321-2', branch([gain({ mil: 1 }), alliance('bavaria'), R(alliance(ids(['castile', 'france', 'austria']), 1, { save: 'ally' }), endAlliance(ids(['castile', 'france', 'austria'], { notIds: ['$ally'] }), 2)), crowned()],
    [leader('general'), R(may(cost({ mil: 3 }), research({ deck: 'mil' }))), noRuler()]));
card('322-1', branch([R(gain({ prestige: 2, interest: 2, cardinal: -1 }), may(research('Scientific Revolution'))), gain({ adm: 1 })],
    may(cost({ ducats: 6 }), claim('CENTRAL ITALY'), act('war', { selector: anyRealm({ areas: ['CENTRAL ITALY'] }), mandatory: true, save: 'target' }), who({ playersNear: '$target', land: true, except: ['actor'] }, gain({ mil: 1 })))));
card('322-2', branch([R(op('swapIdea', { lose: ['Tolerance', 'Scientific Revolution'], gain: 'Church Attendance Duty' })), gain({ adm: 1 })],
    [R(gain({ ducats: -10 }), removeClaim({ kind: 'areas' }, 'all'), truce(P({ near: 'self', notAtWarWith: 'self' }), 'all')), gain({ dip: 2 })]));
card('324-1', branch([R(endAlliance('austria'), gain({ adm: 1 }), either(alliance('ottomans'), claim({ kind: 'areas', owner: 'austria', near: 'self' }))), faith('protestant', 'HUNGARIAN PLAIN')],
    [R(may(cost({ adm: 3 }), research({ deck: 'adm' }))), faith('counter-reformed', 'ROYAL HUNGARY')]));
card('324-2', branch([unrest('all', { kind: 'towns', owner: 'any', notOwner: 'hungary', core: 'hungary', townsOnly: true }), R(endAlliance('austria'), alliance(P({ notIds: ['austria'] })), gain({ mil: 1 })), gain({ mil: 1 })],
    [R(reject(), unrest(2), gain({ prestige: -2, adm: 3 }), alliance('austria'), marriage('austria')), gain({ dip: 1 })]));
card('325-1', branch([R(remove({ kind: 'provinces', owner: 'self', enemyControlled: true, coreAny: ['poland', 'brandenburg-prussia', 'teutonic-order'] }, { count: 4, upTo: true }), endAlliance('poland'),
    may(pick('e', { kind: 'realms', enemyOf: 'self' }), whitePeace('$e'), alliance(ids('$e')))), crowned()],
    [may(leader('general')), who({ realmOwning: 'Warszawa' }, gain({ mil: 3 })), noRuler()]));
card('325-2', branch([gain({ dip: 1 }), R(op('replaceAdvisors'))], [R(gain({ stability: -1 }), unrest(3), exhaust(4)), claim({ kind: 'areas', owner: 'lithuania', near: 'self' }), gain({ mil: 2 })]));
card('330-1', R(claim({ anyOf: [areas('CAUCASUS'), near('self', { distant: true })] })),
    branch([R(when({ atPeace: true }, may(removeUnrest(2)), may(cost({ adm: 2 }), gain({ stability: 1 })))), gain({ adm: 1 })], [R(gain({ interest: 3 }), discard('advisor', { onlyDeck: 'adm' })), gain({ dip: 1 })]));
card('330-2', branch([R(unrest(3, towns({ vassals: true, anyOf: [{ kind: 'towns', owner: 'persia', vassals: true, nearProvinces: ['Nogai', 'Samarkand'] }, { kind: 'towns', owner: 'persia', vassals: true, names: ['Nogai', 'Samarkand'] }] })), rebels(2, areas('$affectedAreas'), { count: 'all' })),
    either(gain({ mil: 2 }), claim(near('$affectedAreas', { include: true }), 2))],
    [R(gain({ stability: -1 }), op('upkeepNow')), gain({ dip: 1 })]));
card('331-1', branch(R(discardInfluence(3, areas('LOMBARDY', 'CENTRAL ITALY')), disputed('self'), alliance('france')),
    [R(gain({ cardinal: 1 }), unrest(2), op('reduceTown', { selector: towns({ large: true }), count: 1 })), gain({ mil: 1 })]));
card('331-2', branch([R(endAlliance({ kind: 'realms', alliedWith: 'self', highestTaxOnly: true }), claim(areas('LOMBARDY', 'SARDINIA & CORSICA', 'SICILY')), alliance(anyRealm({ near: 'self', notIds: ['$lastRealm'] }))), gain({ mil: 2 })],
    R(may(cost({ adm: 2 }), research({})))));
card('334-1', branch([R(alliance(anyRealm({ near: 'PRUSSIA' })), may(halfRecruit(6, { shipsOnly: true }))), gain({ dip: 1 }), crowned()],
    [R(alliance(anyRealm({ hre: true })), act('war', { mandatory: true, selector: { anyOf: [anyRealm({ hre: true, notIds: ['$lastRealm'] }), anyRealm({ enemyOf: 'emperor' })] } })), gain({ mil: 1 }), noRuler()]));
card('334-2', branch(R(when({ ownsAllIn: ['BRANDENBURG'] }, may(flag('king'), op('changeRealm', { realm: 'brandenburg-prussia' }), unrest({ metric: 'count', selector: towns({ outsideAreas: ['PRUSSIA'], outsideHre: true }), factor: 0.5 }, towns({ outsideAreas: ['PRUSSIA'], outsideHre: true })))),
    when({ not: { flag: 'king' } }, alliance('brandenburg'), marriage('brandenburg'))), R(reject(), gain({ dip: 3 }))));

// --- Age IV ----------------------------------------------------------------
card('41A-3', who({ playersWith: { hasAlliances: true } }, op('choice', { main: true, choices: [
    { id: 'A', steps: [endAllAlliances(), gain({ dip: 2 })] },
    { id: 'B', steps: [gain({ dip: -1 }), may(alliance(P({ notAtWarWith: 'self', notAlliedBefore: true }), 1, { both: { mil: 1 } }))] }] })));
card('42A-3', act('trade', { draw: 4, distantOnly: true, redrawIfNone: true, save: 'node' }),
    branch(unrest(2, { kind: 'towns', owner: 'any', vassals: true, nearNode: '$node' }, { doubleIncome: true }), when({ mostTradePower: '$node' }, op('exhaustMerchants', { selector: { kind: 'nodes', names: ['$node'] }, count: 1, opponentsOnly: true }))));
card('43A-3', branch([pick('a', { kind: 'areas', hasOwnTown: true, noOwnCore: true }), op('liberateArea', { area: '$a' }), influence(2, areas('$a')), alliance(nprs({ areas: ['$a'] }), 1, { save: 'ally' }),
    unrest('all', { kind: 'towns', owner: 'any', near: '$a', notOwner: 'self' }), when({ atWar: true }, op('freeCta', { ally: '$ally' }))],
    [gain({ mil: 2 }), unrest(2, towns({ nonCore: true }))]));
card('44A-3', pick('n', nprs({ mainMap: true, nearPlayers: 2 })), who({ playersNear: '$n' }, op('choice', { main: true, choices: [
    { id: 'A', steps: [cost({ dip: 1, mil: 1 }), take('town', { kind: 'provinces', owner: '$n' }, { count: 3, upTo: true, replace: true, provisional: 'partition' }), flag('partitionA')] },
    { id: 'B', steps: [either(gain({ dip: 1 }), gain({ prestige: 1 }))] }] })), op('partitionSettle'));
card('418-1', branch([R(may(cost({ dip: 3 }), research(['Shrewd Trade Practices', 'Mercantilism']), develop())), gain({ adm: 1 })],
    [R(reject(), pick('n', nprs({ near: 'CENTRAL ITALY', land: true, include: true })), marriage(ids('$n')), alliance(ids('$n'))), gain({ dip: 2 })]));
card('418-2', branch([revolution(areas('ARAGON')), R(may(research(['Revolutionary Regime', 'Constitutional Monarchy'])))],
    [gain({ mil: 1 }), may(removeRevolution()), R(unrest(2), claim({ kind: 'areas', near: 'self', revolutionary: true }))]));
card('459B', pick('t', P()), claim({ kind: 'areas', distant: true, near: 'self', hasHoldingOf: '$t' }, 3, { upTo: true, save: 'mine' }), who('$t', claim({ kind: 'areas', distant: true, near: 'self', hasHoldingOf: 'actor' }, 2, { upTo: true })),
    unrest(1, { kind: 'towns', owner: 'any', vassals: true, areas: ['$mine'] }), act('war', { target: '$t', onDeclared: [gain({ mil: 1, prestige: 2 })] }));
card('460B', branch([gain({ mil: 4, adm: -1, dip: -1 }), all(may(cost({ dip: 1 }), claim(near('self'))))], [leader('any'), op('jointActivation')]));
card('462B', branch(may(cost({ dip: 1 }), pick('w', { kind: 'realms', enemyOf: 'self' }), whitePeace('$w', { keepBoard: true, noTruce: true })),
    [pick('n', nprs({ enemyOf: 'self', capitalOccupiedBy: 'self' })), whitePeace('$n'), alliance(ids('$n')), influence(2, { kind: 'areas', capitalOf: '$n' }), may(op('callToArms', { ally: '$n', cost: { dip: 1 } }))]));
card('466B', branch([may(cost({ dip: 2 }), research('Constitutional Monarchy')), when({ capitalIn: ['LOMBARDY', 'VENETIA', 'CENTRAL ITALY'] }, core(areas('LOMBARDY', 'VENETIA', 'CENTRAL ITALY'), 'all', { force: true })), crowned()],
    [either(research('Revolutionary Regime', {}, { discount: 3 }), when({ idea: 'Revolutionary Regime' }, gain({ mil: 2 }), claim('LOMBARDY'))), noRuler()]));
card('467B', branch([pick('t', P({ allianceWithPlayers: true })), who('$t', either(gain({ stability: -2 }), [endAlliance(P()), who('$lastRealm', op('cb', { target: '$t' }))])), gain({ mil: 1 })],
    [pick('t', P()), who('others', when({ notRealm: '$t' }, may(cost({ dip: 1 }), claim({ kind: 'areas', owner: '$t', near: 'self' }), gain({ mil: 1 }))))]));
card('468B', branch([may(gain({ stability: -1 }), pick('w', { kind: 'realms', enemyOf: 'self', controlsAtMostDeJure: 2 }), whitePeace('$w')), alliance(P()), crowned()],
    [leader('general'), draw('mil', 3), noRuler()]));
card('421-1', R(endAllAlliances()), claim(areas('FLANDERS & WALLONIA', 'RHINELAND')),
    branch([R(alliance('austria'), marriage('austria')), crowned()], [R(alliance(ids(['france', 'england']))), leader('general'), noRuler()]));
card('421-2', branch([R(unrest(3), may(research('Constitutional Monarchy')), may(removeRevolution())), gain({ dip: 1 })],
    [R(reject(), may(research('Revolutionary Regime')), revolution()), pick('a', realmAreas('burgundy')), unrest(2, inAreas('$a')), rebels(4, areas('$a'))]));
card('424-1', branch(R(gain({ stability: -1 }), endAlliance('austria'), reject(), gain({ adm: 2 }), may(research({ deck: 'mil' }))),
    [faith('protestant', 'TRANSYLVANIA'), R(alliance('austria'), marriage('austria'), unrest(2), may(op('drawKeep', { count: 2, keep: 1 })))]));
card('424-2', R(unrest(3, towns({ vassals: true, areas: ['TRANSYLVANIA', 'MOLDAVIA', 'WALLACHIA & BULGARIA'] }))),
    branch([rebels(4, areas('$affectedAreas')), either(gain({ mil: 1 }), claim(areas('TRANSYLVANIA', 'MOLDAVIA', 'WALLACHIA & BULGARIA')))],
        [faith('orthodox', 'TRANSYLVANIA'), R(gain({ prestige: -2, stability: -1 }), may(removeUnrest(3)))]));
card('425-1', branch([gain({ stability: -1 }), alliance(P(), 1, { save: 'ally', both: { mil: 1 } }), when(accepted('ally'), op('saveCapital', { key: 'cap' }), who({ playersNear: ['self', '$ally'], except: ['self', '$ally'] }, claim(near('$cap')))), R(gain({ mil: 1 })), crowned()],
    [R(may(unrest(3), research('Absolute Monarchy'))), gain({ mil: 1 }), noRuler()]));
card('425-2', branch([R(loseIdea('Absolute Monarchy'), may(op('playDiscardCard', { deck: 'adm' }))), gain({ adm: 1 })],
    [act('war', { mandatory: true, selector: anyRealm({ near: 'LITHUANIA' }) }), may(research('Revolutionary Regime', {}, { discount: 2 }))]));
card('430-1', branch([unrest(2, { ...inAreas('CAUCASUS', 'RUM', 'KURDISTAN', 'IRAQ', 'Balkh', 'Samarkand') }, { rebelsPer: 2 }), R(claim(near('Balkh'))), gain({ mil: 1 }), claim({ kind: 'areas', hasHoldingOf: 'persia', townsOnly: true })],
    [R(gain({ stability: -1 }), unrest(3), op('rulerHealth', { amount: 1 })), gain({ dip: 2 })]));
card('430-2', R(unrest(2, { kind: 'towns', owner: 'any', vassals: true, near: 'Balkh' })), may(endAlliance('persia')),
    branch(R(may(cost({ adm: 2 }), research('Tolerance'))), [R(may(removeUnrest('all', towns({ vassals: true, areas: ['TRANSCAUCASIA', 'Isfahan'] }))), may(cost({ adm: 3 }), gain({ stability: 1 }))), gain({ dip: 1 })]));

// --- Defying Destiny cards outside the main S4 decks: optional Ages II–III
// (S4-05), Book IV variants of S1–S3 and the Flavor Packs.
const hreMember = (extra = {}) => anyRealm({ hre: true, ...extra });
card('219-1', branch([R(may(op('removeFaithToken', { faith: ['protestant', 'diverse'], selector: realmAreas('self'), count: 1 })), gain({ cardinal: 1 }),
    either(gain({ ducats: { metric: 'cardinals', factor: 6 } }), gain({ dip: { metric: 'cardinals' } }))), unrest(1, inAreas('BAVARIA & SWABIA')), rebels(2, 'BAVARIA & SWABIA'), gain({ adm: 1 })],
    [faith('protestant', 'BAVARIA & SWABIA'), R(gain({ stability: -1 })), gain({ dip: 1 })]));
card('220-2', branch([R(may(cost({ adm: 3, ducats: 3 }), research('Scientific Revolution'), appoint('advisor', 'discard', { deck: 'adm' }))), gain({ adm: 1 })],
    who(['actor', 'realm'], when({ powerAtLeast: 4 }, may(op('payPower', { amount: 4 }), either(research('Quest for the New World'), research({ deck: 'mil' })))))));
card('268B', pick('x', areas('CENTRAL ITALY', 'LOMBARDY', 'SWITZERLAND'), 3, { upTo: true, minimum: 1 }), op('leaveAreas', { areas: '$x' }), gain({ authority: -1 }),
    branch([claim(areas('$x')), alliance(nprs({ areas: ['$x'] }))], [alliance('emperor'), influence(2, { kind: 'areas', hre: true })]));
card('270B', who('castile', marriage('austria'), alliance('austria'), may(influence(4, { anyOf: [realmAreas('austria'), { kind: 'areas', hre: true }] }))),
    who('austria', may(influence(4, { anyOf: [realmAreas('castile'), { kind: 'areas', hre: true }] }))), gain({ mil: 2 }),
    branch([alliance('emperor'), gain({ authority: 1 })], [alliance('france'), may(influence(2, near('actor')))]));
card('202-3', branch([R(marriage('england')), either(gain({ dip: 2 }), gain({ mil: 2 }))],
    [R(when({ realmFaith: { realm: 'england', faith: 'protestant' } }, may(claim('EAST ANGLIA'), unrest(1, inAreas('EAST ANGLIA'))), may(cost({ adm: 2 }), stateFaith('counter-reformed'))),
        when({ realmFaith: { realm: 'england', faith: 'catholic' } }, who('england', alliance('castile'))))]));
card('232-1', R(stateFaith('protestant'), pick('fa', realmAreas('self')), either(faith('protestant', areas('$fa')), faith('counter-reformed', areas('$fa'))), gain({ ducats: 15 })),
    branch(R(alliance(nprs({ faith: 'protestant' }), 2), act('war', { mandatory: true, target: 'emperor' })),
        [R(alliance('emperor')), rebels(2, 'SAXONY'), pick('rt', realmTowns('saxony')), op('rebelTown', { name: '$rt' })]));
card('232-2', branch(R(may(either([cost({ adm: 2 }), research('Church Attendance Duty')], [faith('diverse', 'SAXONY'), research('Tolerance')]))),
    [R(gain({ stability: -1, mil: 2 })), may(discardInfluence(2, { kind: 'areas', hre: true }), R(reject()), gain({ mil: 1 }))]));
card('319-1', branch([R(when({ faith: 'catholic' }, alliance(hreMember({ faith: 'catholic' }), 2),
    when({ realmFaith: { realm: 'emperor', faith: 'catholic' } }, may(alliance('emperor', 1, { save: 'emp', both: { mil: 1 } }), when(accepted('emp'), op('electorArea', { area: 'BAVARIA' })))))), gain({ mil: 1 })],
    R(truce(anyRealm({ near: 'self', peaceful: true }), 2))));
card('319-2', branch([R(marriage(ids(['austria', 'castile', 'france', 'poland']), 2, { save: 'brides' }), influence(3, realmAreas('$brides')), pick('d', ids('$brides')), succession(ids('$d'))), crowned()],
    [cost({ dip: 1 }), leader('general'), gain({ mil: 1 }), noRuler()]));
card('320-1', branch([R(endAlliance('austria'), alliance(hreMember({ notIds: ['austria'] }), 1, { save: 'friend' }), marriage(ids('$friend')), disputed('self')), faith('protestant', 'BOHEMIA'), who('austria', claim('BOHEMIA')), gain({ mil: 2 })],
    R(reject(), unrest(3), alliance('austria'), marriage('austria'), gain({ prestige: -2 }))));
card('320-2', branch([R(stateFaith('counter-reformed'), may(faith('counter-reformed', realmAreas('self'), 1)), gain({ prestige: -2 }), alliance('austria')), gain({ adm: 1 })],
    [R(reject(), act('war', { mandatory: true, target: 'austria' })), gain({ mil: 1 })]));
card('323-1', branch([develop(towns({ owner: 'any', names: ['Astrakhan'] })), unrest(1, towns({ owner: 'any', vassals: true, names: ['Astrakhan'] })),
    who({ realmOwning: 'Astrakhan' }, claim('KHIVA'), gain({ interest: 1 })), gain({ mil: 1 })],
    [unrest(1, { kind: 'towns', owner: 'any', vassals: true, nearProvinceName: 'Tyumen' }), rebels(4, areas('$affectedAreas')),
        R(reject(), pick('n', nprs({ near: '$affectedAreas' })), op('cb', { target: '$n' })), gain({ mil: 1 })]));
card('323-2', dnpr('dnpr-dzungar', 'pink', province('Oirat'), 'all', { capital: 'Oirat' }), pick('dz', province('Chagatai', 'Mongolia'), 2, { upTo: true, minimum: 1 }), dnpr('dnpr-dzungar', 'pink', { kind: 'provinces', names: '$dz' }),
    branch([R(gain({ mil: 1 }), claim(near('Oirat', { include: true }))), gain({ mil: 1 })], [R(may(either(alliance('dnpr-dzungar'), act('trade')))), gain({ dip: 1 })]));
card('327-1', branch([R(act('trade', { save: 'node' }), op('borrowMerchant', { node: '$node', save: 'lender' }), when({ selector: ids('$lender') }, who('$lender', claim('NORTHERN MOROCCO')))),
    pirate(['Sevilla']), gain({ mil: 1 })], [R(gain({ manpowerBonus: 1 }), unrest(1)), gain({ dip: 1 })]));
card('327-2', branch([R(claim({ kind: 'areas', owner: 'self', otherChristianTown: true }), act('war', { mandatory: true, selector: anyRealm({ christian: true, areas: ['$last'] }) })), gain({ mil: 1 })],
    [R(may(cost({ mil: 1 }), either(removeUnrest(3, towns({ vassals: true }), { upTo: true }), core({ kind: 'areas', owner: 'self' })))), gain({ adm: 1 })]));
card('328-1', branch([R(may(cost({ adm: 2, ducats: 4 }), develop(), expand('North Sea'), appoint('advisor', 'discard', { deck: 'adm' }))), gain({ adm: 1 })],
    [R(gain({ ducats: 8 })), act('trade')]));
card('328-2', branch(R(act('naval', { firstRoundDice: 4, laterDicePenalty: 2 })), [R(may(op('stealDucats', { amount: 8 }))), gain({ mil: 1 })]));
card('332-1', branch([R(alliance(anyRealm({ faith: 'state' })), act('war', { mandatory: true, selector: hreMember({ notFaith: 'state' }) })), gain({ mil: 1 })],
    R(gain({ dip: 1 }), alliance('emperor'), act('war', { mandatory: true, selector: anyRealm({ otherFaithThan: 'emperor' }) }))));
card('332-2', branch([R(alliance('poland'), marriage('poland')), influence(3, 'MAZOVIA & MALOPOLSKA'), may(op('succession', { selector: { kind: 'realms', capitals: ['MAZOVIA & MALOPOLSKA'], allowSelf: true }, count: 'all' }))],
    R(may(either(gain({ adm: 2 }), [cost({ adm: 4 }), research({ deck: 'adm' }), draw('adm', 2)])))));
card('333-1', pick('w', areas('IRELAND', 'SCOTLAND', 'WALES & WESSEX')), unrest(5, inAreas('$w')), claim(areas('$w')), rebels(2, { kind: 'areas', names: ['IRELAND', 'SCOTLAND', 'WALES & WESSEX'], hasUnrest: true }, { count: 'all' }),
    branch([R(reject(), gain({ mil: 1 })), gain({ mil: 1 })], [pick('r', areas('IRELAND', 'SCOTLAND', 'WALES & WESSEX')), either(rebels(2, areas('$r')), op('removeRebels', { area: '$r', count: 2 }))]));
card('333-2', branch(R(either(gain({ adm: 2 }), gain({ colonists: 3 })), may(faith('protestant', realmAreas('self'), 1)), discard('advisor'), endAlliance({ kind: 'realms', alliedWith: 'self', faith: 'catholic' }, 'all')),
    R(gain({ stability: -1 }), unrest(2), may(cost({ adm: 2 }), research('Tolerance')), influence(2, { kind: 'areas', faith: 'catholic' }))));
card('335-1', branch([R(act('trade', { ignorePirates: true })), may(develop()), crowned()],
    [R(gain({ mil: 1 }), alliance('ottomans')), either(op('removePirate'), [cost({ dip: 1 }), leader('admiral')]), noRuler()]));
card('335-2', branch([R(unrest(5, towns({ outsideAreas: ['TUNISIA'], townsOnly: true })), rebels(2, areas('$affectedAreas'), { count: 'all' })), gain({ mil: 1 }), may(cost({ dip: 1 }), claim(areas('$affectedAreas')))],
    [R(gain({ prestige: -2 }), reject(), alliance('ottomans')), unrest(3, inAreas('TUNISIA')), rebels(5, 'TUNISIA')]));
card('419-1', branch(R(influence(3, { kind: 'areas', electors: true }), op('seizeEmperorship')),
    [R(either([gain({ mil: 1 }), claim('BOHEMIA')], [alliance('bohemia'), marriage('bohemia')])), who('austria', claim({ anyOf: [areas('BOHEMIA'), realmAreas('bavaria')] }))]));
card('419-2', branch([R(alliance(anyRealm({ revolutionaryOrIds: ['france'] }))), emperor(claim('BAVARIA & SWABIA')), gain({ authority: -1 }), revolution()],
    [R(alliance('emperor')), removeRevolution()]));
card('420-1', branch([R(alliance('bavaria'), marriage('bavaria'), alliance(ids(['saxony', 'brandenburg-prussia']))), who('austria', claim('BOHEMIA')), gain({ authority: -1 })],
    [R(reject(), alliance('austria'), marriage('austria')), gain({ authority: 1 }), either(claim('BOHEMIA'), gain({ mil: 1 }))]));
card('420-2', branch(R(may(either(gain({ adm: 2 }), [cost({ adm: 2 }), research({ deck: 'adm' }), appoint('advisor', 'discard', { deck: 'adm' })])), reject()),
    R(influence(2, { kind: 'areas', hre: true }), alliance(hreMember()), gain({ prestige: -2 }), gain({ authority: 1 }))));
card('463B', dnpr('dnpr-rhine', 'free', { kind: 'provinces', npr: true, areas: ['BAVARIA & SWABIA', 'RHINELAND', 'WESTPHALIA'] }, 5), revolution(areas('$affectedAreas'), 2),
    branch([alliance('dnpr-rhine'), influence(3, realmAreas('dnpr-rhine'))], [gain({ mil: 1 }), claim(areas('BAVARIA & SWABIA', 'RHINELAND', 'WESTPHALIA'))]));
card('464B', dnpr('dnpr-qing', 'orange', { anyOf: [province('Beijing'), { kind: 'provinces', owner: 'ming' }, { kind: 'provinces', owner: 'manchu' }] }, 'all', { capital: 'Beijing', overrideCore: true }),
    unrest('all', { kind: 'towns', owner: 'any', vassals: true, areas: '$affectedAreas' }),
    branch([pick('q', province('Mongolia', 'Oirat')), dnpr('dnpr-qing', 'orange', { kind: 'provinces', names: '$q' }, 'all', { overrideCore: true }), unrest(1, { kind: 'towns', owner: 'any', vassals: true, names: '$q' }), rebels(5, { kind: 'areas', names: '$q' }), gain({ mil: 1 })],
        [dnpr('dnpr-qing', 'orange', province('Burma'), 'all', { overrideCore: true }), unrest(1, { kind: 'towns', owner: 'any', vassals: true, names: ['Burma'] }), rebels(5, { kind: 'areas', names: ['Burma'] }), act('trade')]));
card('465B', branch([when({ capitalInOrNearLand: ['LOMBARDY'] }, gain({ mil: 2 }), alliance('austria')), when({ not: { capitalInOrNearLand: ['LOMBARDY'] } }, who('austria', alliance(nprs({ areas: ['LOMBARDY'] })))), crowned()],
    [alliance(ids(['france', 'castile']), 1, { save: 'house' }), marriage(ids('$house')), may(cost({ dip: 1 }), claim(areas('LOMBARDY', 'CENTRAL ITALY'))), noRuler()]));
card('422-1', branch(R(op('swapIdea', { lose: ['Church Attendance Duty', 'Inquisition'], gain: 'Tolerance' }), may(cost({ dip: 1, ducats: 8 }), research('Free Trade'))),
    [R(marriage('florence'), alliance('florence')), claim('CENTRAL ITALY')]));
card('422-2', branch([R(alliance(ids(['france', 'castile']), 1, { save: 'house' }), marriage(ids('$house')), may(research(['Constitutional Monarchy', 'Revolutionary Regime'], {}, { discount: 2 }))), revolution({ kind: 'areas' }), crowned()],
    [R(alliance('emperor'), marriage('emperor')), gain({ authority: 1 }), noRuler()]));
card('423-1', branch(R(may(cost({ mil: 3 }), research(['Superior Firepower', 'Line Infantry']))),
    [faith('orthodox', 'SARATOV'), R(may(stateFaith('orthodox'), gain({ adm: 2 }), alliance(P({ christian: true })), op('govForm', { lose: true, form: 'horde' }))), act('trade')]));
card('423-2', branch([R(op('townToVassal', { selector: towns({ nonCore: true, mainMap: true }), count: 5 }),
    who({ playersNear: '$affectedAreas', except: ['realm'] }, claim(areas('$affectedAreas'))),
    R(op('repeat', { times: { metric: 'replaced' }, steps: [either(gain({ dip: 1 }), claim(near('self', { distant: true })))] })))],
    R(gain({ mil: 3 }), op('losePower', { fields: ['adm', 'dip'] }))));
card('427-1', op('reduceTown', { selector: { kind: 'towns', owner: 'any', large: true, port: true, areas: ['NORTHERN MOROCCO'] }, count: 1 }),
    branch(R(may(appoint('advisor', 'discard', { top: 5 }))), [R(either(cost({ adm: 1 }), reject())), claim('NORTHERN MOROCCO')]));
card('427-2', branch(when({ heavyShipsNear: ['NORTHERN MOROCCO'] }, may(cost({ dip: 1 }), either([claim('NORTHERN MOROCCO'), unrest(1, inAreas('NORTHERN MOROCCO'))], develop(towns({ small: true, areas: ['NORTHERN MOROCCO'] }))))),
    R(may(either([pick('tw', towns()), op('townToDnpr', { town: '$tw', colour: 'pink' })], alliance(nprs({ seas: ['NORTHWESTERN ATLANTIC'] })))))));
card('428-1', branch([R(may(either(appoint('advisor', 'discard', { deck: 'adm', anyDepth: true }), [cost({ adm: 3 }), research(['Tolerance', 'Scientific Revolution'])]))), gain({ adm: 1 })],
    [R(either(gain({ colonists: 2 }), gain({ adm: 1 }))), gain({ dip: 1 })]));
card('428-2', branch([R(may(cost({ dip: 2 }), research('Constitutional Monarchy'))), gain({ dip: 1 }), may(cost({ adm: 3 }), research('Cabinet'))],
    [R(reject(), either([cost({ mil: 3 }), research('Revolutionary Regime')], gain({ stability: -2 }))), may(cost({ mil: 3 }), research('Line Infantry'))]));
card('431-1', branch([R(gain({ mil: 1 }), alliance('austria')), act('recruit')],
    [R(may(cost({ dip: 1 }), alliance({ anyOf: [ids(['france', 'castile']), ids('emperor')] }), claim(areas('LOMBARDY', 'CENTRAL ITALY')))),
        act('war', { mandatory: true, selector: { anyOf: [ids(['france', 'castile', 'austria', 'savoy']), ids('emperor')] } })]));
card('431-2', unrest(2), rebels(3, realmAreas('self')),
    branch([alliance('france'), either(gain({ stability: -1 }), [research('Revolutionary Regime', {}, { discount: 3 }), removeUnrest(1)]), crowned()],
        [alliance(anyRealm({ near: 'self', notRevolutionary: true })), gain({ mil: 2 }), noRuler()]));
card('432-1', branch([R(alliance(ids(['poland', 'austria', 'france', 'muscovy']), 2), act('war', { mandatory: true, selector: anyRealm({ areas: ['BRANDENBURG', 'POMERANIA', 'PRUSSIA'] }) })), gain({ mil: 1 })],
    [disputed('poland'), either(alliance('poland'), gain({ mil: 1 }))]));
card('432-2', branch([R(alliance(anyRealm({ revolutionaryOrIds: ['france'] }))), who('brandenburg-prussia', claim('SAXONY')), gain({ authority: -1 }), revolution()],
    [R(alliance('brandenburg-prussia')), removeRevolution()]));
card('433-1', branch(R(may(cost({ adm: 2 }), research('Absolute Monarchy')), alliance('france'), endAlliance('england'),
    unrest({ metric: 'count', selector: towns({ core: 'england', townsOnly: true }), factor: 0.5 }, towns({ core: 'england', townsOnly: true })), rebels(6, areas('$affectedAreas'))),
    [R(reject()), gain({ dip: 2 })]));
card('433-2', branch([gain({ adm: 1 }), R(may(loseIdea('Mercantilism'), research(['Free Trade', 'Constitutional Monarchy', 'Industrial Revolution', 'National Bank'], {}, { discount: 2 }), may(research(['Free Trade', 'Constitutional Monarchy', 'Industrial Revolution', 'National Bank'], {}, { discount: 2 })))), crowned()],
    [R(may(either(gain({ colonists: 2 }), develop()))), gain({ colonists: 2 }), noRuler()]));
card('435-1', branch([R(may(cost({ ducats: 6 }), alliance(anyRealm({ near: 'self', faith: 'muslim' })))), unrest(2, inAreas('ALGIERS')), rebels(2, 'ALGIERS'), op('pirate', { selector: { kind: 'nodes' }, count: 3, distribute: true })],
    [R(reject(), unrest(1, inAreas('TUNISIA'))), pick('ta', realmAreas('tunis')), claim(areas('$ta')), may(rebels(5, areas('$ta')))]));
card('435-2', op('daggerFleet', { key: 'dagger' }),
    branch([unrest(1, { kind: 'towns', owner: 'any', otherStateFaith: true, areas: ['$daggerAreas'] }),
        who({ unrestOwners: true }, op('payPower', { amount: 2, forced: true })), op('power', { amount: 2 })],
        gain({ mil: { metric: 'piratesIn', nodes: '$daggerNodes' } })));


// ---------------------------------------------------------------------------
// Flavor Pack 1: Britannia and Flavor Pack 2: Holy Roman Empire — the cards the
// Scenario variants swap in (EU4/transcription/cards/fp1-events-britannia.md,
// fp2-events-hre.md). Where a printed effect has no primitive of its own
// (Ravage markers, "most adjacent Ships"), the nearest board-legal effect is
// used and named in the comment, so every option resolves at the table.
const england = (...steps) => who('england', steps);
const austria = (...steps) => who('austria', steps);
const hreAreas = (extra = {}) => ({ kind: 'areas', hre: true, ...extra });

// --- Flavor Pack 1: Britannia ---------------------------------------------
// 180B: at War with ›England → 2 Unrest; ›England 1 Unrest + Claim in IRELAND.
card('180B', when({ atWarWith: 'england' }, unrest(2)), england(unrest(1), claim('IRELAND')),
    branch(when({ not: { selector: { kind: 'areas', names: ['IRELAND'], tokensOf: 'england' }, count: 1 } },
        remove({ ...province('Mhumhain'), owner: 'england' }), alliance('desmond')),
        may(cost({ ducats: 4 }), unrest(1), unrest(1, inAreas('WALES & WESSEX')), rebels(3, 'WALES & WESSEX'))));
card('103-3', unrest(3, inAreas('NORTHUMBRIA')), rebels(3, 'NORTHUMBRIA'),
    branch([R(gain({ prestige: 2 }), marriage('burgundy'), may(cost({ dip: 3 }), alliance('burgundy'), op('freeCta', { ally: 'burgundy' }))), unrest(1)],
        R(gain({ prestige: -2, stability: 1 }), removeUnrest(2))));
card('103-4', branch(R(gain({ adm: 2 }), may(unrest(1, towns({ townsOnly: true })), gain({ ducats: 8 }))),
    [R(may(cost({ dip: 1, ducats: 3 }), pick('area', areas('LOIRE', 'BRITTANY & NORMANDY')), unrest(2, inAreas('$area')), rebels(2, areas('$area')), influence(2, 'BRITTANY & NORMANDY'))), unrest(1)]));
card('203-4', R(marriage('scotland'), alliance('scotland'), influence(3, 'SCOTLAND')),
    branch(R(when({ faith: 'protestant' }, gain({ stability: 1 }), removeUnrest(1), discardInfluence(2, { kind: 'areas', faith: 'catholic' }))),
        [R(gain({ stability: -1 }), unrest(2)), may(cost({ dip: 1 }), reject())]));
// 280B: "1–3 Unrest in IRELAND" — the actor places up to 3; Aodh is the card's Leader.
card('280B', unrest(3, inAreas('IRELAND'), { upTo: true }), unrest(1),
    branch([unrest(1), units('infantry', 2, { mercenary: true, selector: areas('IRELAND') }),
        when({ faith: 'catholic' }, alliance(nprs({ areas: ['IRELAND'] })), leader('general'))],
        [faith('catholic', 'IRELAND'), when({ capitalIn: ['IRELAND'] }, crowned())]));
card('303-3', unrest(5, realmTowns('england')), rebels(7, realmAreas('england')),
    branch([R(gain({ stability: -2 }), op('endAllMarriages'), may(unrest(1), removeUnrest(3), op('removeRebels', { count: 5 }), research({ deck: 'mil' }))), unrest(1)],
        [R(reject(), gain({ stability: 1, dip: 3 })), gain({ dip: 1 })]));
// 380B B: the Unrest goes to Realms whose Capital is outside IRELAND; 2 Rebels per Unrest added.
card('380B', branch(when({ faith: 'catholic' }, unrest(1), units('infantry', 3, { mercenary: true }), may(appoint('general', 'discard', { deck: 'mil' }))),
    [faith('catholic', 'IRELAND'), unrest(3, { ...inAreas('IRELAND'), notCapitalIn: 'IRELAND' }, { upTo: true, rebelsPer: 2 }),
        may(cost({ dip: 1 }), either(claim('IRELAND'), op('removeCoreToken', { area: 'IRELAND' })))]));
card('480B', unrest(2, inAreas('SCOTLAND')), rebels(4, 'SCOTLAND'),
    branch([unrest(1), all(op('rebelDice', { areas: ['SCOTLAND'] })),
        when({ any: [{ selector: inAreas('SCOTLAND'), count: 1 }, { selector: { kind: 'provinces', npr: true, areas: ['SCOTLAND'] }, count: 1 }] }, unrest(1, inAreas('NORTHUMBRIA')), rebels(3, 'NORTHUMBRIA'))],
        [unrest(2), units('infantry', 3, { mercenary: true, selector: near(['SCOTLAND', 'EAST ANGLIA'], { include: true, land: true }) })]));
card('403-4', branch([R(op('exhaustMerchants', { selector: { kind: 'nodes', maritime: true, mostShips: true }, count: 'all', enemiesOnly: true })), gain({ dip: 1 })],
    [R(op('exhaustMerchants', { selector: { kind: 'nodes', enemyPortsExceedShips: true }, count: 'all', ownOnly: true })), unrest(1)]));

// --- Flavor Pack 2: Holy Roman Empire -------------------------------------
card('101-3', unrest(1, inAreas('AUSTRIA')), rebels(2, 'AUSTRIA'),
    branch([R(gain({ prestige: 1 }), unrest(1), reject()), either(unrest(2, inAreas('AUSTRIA')), unrest(1))],
        [R(gain({ stability: -1 }), may(unrest(1), op('removeRebels', { area: 'AUSTRIA', count: 2 }))), gain({ dip: 1 })]));
card('101-4', branch(R(gain({ stability: -1 }), may(appoint('advisor', 'discard', { deck: 'dip' })), may(cost({ dip: 2 }), research({ deck: 'dip' }))),
    [R(gain({ stability: 1 }), may(removeUnrest(1))), gain({ dip: 1 })]));
// 181B A: the League is ›Lübeck as a green DNPR on Lübeck and three of the named ports.
card('181B', branch([dnpr('lubeck', 'green', province('Lübeck'), 1), dnpr('lubeck', 'green', province('Bremen', 'Hamburg', 'Mecklenburg', 'Stralsund', 'Danzig', 'Riga'), 3),
    either(gain({ dip: 1 }), alliance('lubeck'))],
    [act('trade'), when({ nodeNearProvinces: ['Lübeck', 'Bremen', 'Hamburg', 'Mecklenburg', 'Stralsund', 'Danzig', 'Riga'] }, gain({ ducats: 5 }))]));
card('201-3', branch([R(pick('ally', ids(['castile', 'burgundy', 'bohemia'])), marriage(ids('$ally')), alliance(ids('$ally')), influence(4, { anyOf: [realmAreas('$ally'), hreAreas()] })),
    emperor(gain({ authority: 1 })), who({ playersWith: { not: { allied: 'austria' } }, except: 'austria' }, unrest(1))],
    [R(reject(), gain({ prestige: -2 }), unrest(2)), emperor(gain({ authority: -1 }))]));
card('281B', branch([pick('area', hreAreas({ hasOwnTown: true })), either(faith('state', areas('$area')), removeClaim(areas('$area')))],
    [pick('area', hreAreas({ near: 'self', land: true })), faith('diverse', areas('$area'), 1), claim(areas('$area')), unrest(1), who({ playersNear: '$area', except: 'self' }, unrest(1))]));
// 301-3: Ravage markers have no token here — each of the two Areas loses a Large Town to Small, as printed under the marker.
card('301-3', op('reduceTown', { selector: towns({ owner: 'any', large: true, hre: true }), count: 2, upTo: true }),
    branch(R(may(removeUnrest(2))), R(influence(2, hreAreas()))));
// 381B: every PR with Towns in the HRE may pay 1 Dip for A or B; IA moves by who chose what.
card('381B', gain({ dip: 1 }),
    who({ playersWith: { selector: towns({ hre: true }), count: 1 } }, may(cost({ dip: 1 }), op('choice', { choices: [
        { id: 'A', label: 'Pay 10 Ducats: 2 Prestige, remove 1 Unrest', steps: [cost({ ducats: 10 }), gain({ prestige: 2 }), removeUnrest(1), op('tally', { key: 'reichstagA' })] },
        { id: 'B', label: 'Remove a Claim from an HRE Area, gain 1 Influence there', steps: [pick('ra', hreAreas()), op('removeForeignClaim', { count: 1 }), removeClaim(areas('$ra')), influence(1, areas('$ra')), op('tally', { key: 'reichstagB' })] },
    ] }))),
    op('reichstagAuthority'));
card('401-3', branch([emperor(gain({ authority: 1 }), alliance(nprs({ hre: true }))), who({ playersNear: 'emperor' }, claim(hreAreas())), unrest(1)],
    [emperor(gain({ authority: -2 }), op('removeImperialInfluence', { count: 2 }), unrest({ metric: 'authority' }, towns({ hre: true, electors: true })))]));
card('481B', branch(may(cost({ dip: 1 }), act('explore', { onFound: [act('trade')], onNothing: [gain({ colonists: 1 })] })),
    [cost({ ducats: 3 }), op('tally', { key: 'ostendPaid' }), who('others', may(cost({ ducats: 3 }), op('tally', { key: 'ostendPaid' }))), op('ostendShares')]));


export function scriptEvent(card) {
    const script = F[card.id];
    return script ? { version: 2, script } : null;
}
export const BASE_EVENT_SCRIPTS = F;
