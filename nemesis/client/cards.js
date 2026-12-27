// cards.js — card / item descriptions and HTML rendering for the client (Russian text + icons).

import { CHARACTERS, FIELD_DATA, ITEMS, WOUNDS, itemNameOf, itemTextOf, woundNameOf, woundTextOf, weaknessNameOf, weaknessTextOf } from '/shared/data/cards.mjs';
import { ORIGINAL_CHARACTERS } from '/shared/data/original-characters.mjs';

/** Ruleset of the table on screen: the original rules show the 2018 crew decks. */
let RULES = 'redux';
export function setCardRules(r) { RULES = r || 'redux'; }
function crewCard(owner, key) {
    if (RULES === 'original' && ORIGINAL_CHARACTERS[owner] && ORIGINAL_CHARACTERS[owner].cards[key]) return ORIGINAL_CHARACTERS[owner].cards[key];
    const ch = CHARACTERS[owner];
    return ch && ch.cards[key] ? ch.cards[key] : null;
}
import { ORIGINAL_ROOM_TEXT, ROOM_TILES } from '/shared/ship.mjs';

export function describeCard(cardId, enemySet = 'redux') {
    // Printed card text (scan 493A…_Contamination.jpg): “Can't be discarded for Actions. You may discard this card when you Pass.”
    if (cardId.startsWith('contam#')) return { name: 'Заражение', text: 'Нельзя разыграть или сбросить для оплаты. Проверяется в Хирургии, Автодоке или картой «Отдых».', contam: true };
    const base = cardId.split('#')[0];
    const [owner, key] = base.split('.');
    if (owner === 'field') return Object.assign({ field: true }, FIELD_DATA[key]);
    const card = crewCard(owner, key) || { name: cardId, text: '' };
    if (key === 'rest' && enemySet === 'voidseeders') return { ...card, text: 'Процедура отдыха кошмаров: заражённые карты увеличивают безумие; можно уменьшить безумие и/или просканировать инфекции в руке.' };
    if (key === 'rest' && enemySet === 'carnomorphs') return { ...card, text: 'Процедура отдыха карноморфов: проверьте заражённые карты в руке; за каждую заражённую получите фишку мутации, чистые карты удаляются из игры.' };
    if (key === 'rest' && enemySet === 'chytrids') return { ...card, text: 'Процедура инфекции при хитридах: проверьте заражённые карты; чистые удаляются из игры, заражённые оставляют инфекцию, а вылупление вместо обычного чужого создаёт отросток хитрида и снимает спору.' };
    return card;
}

export function roomActionText(tile, enemySet = 'redux') {
    const room = ROOM_TILES[tile]; if (!room) return '';
    // Original (2018) base game: the printed room texts of the 2018 rulebook (pp. 24–25).
    if (RULES === 'original' && ORIGINAL_ROOM_TEXT[tile]) return ORIGINAL_ROOM_TEXT[tile].action;
    const overrides = {
        laboratory: {
            voidseeders: 'Проанализируйте объект или безумие персонажа (уровень 3+): получите знания и раскройте уязвимость кошмаров.',
            carnomorphs: 'Проанализируйте объект: получите знания и раскройте/удалите соответствующую адаптацию карноморфов.',
            chytrids: 'Проанализируйте объект: получите знания и раскройте соответствующую слабость хитридов.'
        },
        surgery: {
            voidseeders: 'Сбросьте карты из руки и колоды, удалите заражения из сброса и снизьте безумие до 3. Потеряйте 1 здоровье и спасуйте.',
            carnomorphs: 'Сбросьте карты из руки и колоды; удалите заражения из сброса, личинку и карту мутации. Потеряйте 1 здоровье и спасуйте.',
            chytrids: 'Сбросьте карты из руки и колоды; удалите заражения из сброса, личинку и спору хитрида. Потеряйте 1 здоровье и спасуйте.'
        },
        decon: {
            voidseeders: 'Вместо дезинфекции выполните отдых кошмаров: уменьшите безумие и/или просканируйте заражения в руке.',
            carnomorphs: 'Удалите заражения из руки и личинку; мутация карноморфа не удаляется.',
            chytrids: 'Удалите заражения из руки, личинку и спору хитрида.'
        },
        cafeteria: { voidseeders: 'Восстановите 1 здоровье, затем выполните отдых кошмаров (снижение безумия и/или сканирование заражений).' },
        containment: {
            voidseeders: 'Поместите шепчущего в свободную комнату с входом в технический коридор; положите поломку в Изоляторе.',
            carnomorphs: 'Поместите падальщика в свободную комнату с входом в технический коридор; положите поломку в Изоляторе.',
            chytrids: 'Поместите отросток в свободную комнату с входом в технический коридор; положите поломку в Изоляторе.'
        },
    };
    return (overrides[tile] || {})[enemySet] || room.action;
}

export function itemDescription(inst, enemySet = 'redux') {
    if (!inst) return '';
    const d = ITEMS[inst.item]; if (!d) return '';
    // The 2018 card prints its own wording: several cards of the same name do a different thing
    // (original «Синтетическая еда» draws cards, the Redux one repels an Adult).
    const base = itemTextOf(inst.item, RULES);
    if (inst.item === 'autodoc') {
        const extra = enemySet === 'carnomorphs' ? ' Также удаляет карту мутации.' : enemySet === 'chytrids' ? ' Также удаляет спору хитрида.' : '';
        return base + extra;
    }
    if (inst.item === 'surgeryKit') {
        const extra = enemySet === 'carnomorphs' ? ' При карноморфах также удаляется карта мутации.' : '';
        return base + extra;
    }
    return base;
}

export function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }

/** Hand card element. info = {enabled, reason} from the turn menu (optional). */
/** Characters whose action decks have illustrations in client/art/<charId>/<cardKey>.jpg. */
const ART_DECKS = {
    android: ['alwaysPrepared', 'computerSkills', 'deactivation', 'demolition', 'fastRepairs', 'interruption', 'powerUp', 'protocolOverride', 'search', 'selfRepair'],
    soldier: ['coveringFire', 'demolition', 'forcingFire', 'interruption', 'myLittleFriend', 'nervesOfSteel', 'repairs', 'rest', 'search', 'weakSpot'],
    scout: ['adrenaline', 'demolition', 'distraction', 'interruption', 'reconnaissance', 'repairs', 'rest', 'scavenging', 'search', 'weakSpot'],
    mechanic: ['computerSkills', 'demolition', 'duckAndCover', 'fastRepairs', 'fightFire', 'ingenuity', 'interruption', 'rest', 'search', 'technicalCorridors'],
    pilot: ['computerSkills', 'demolition', 'determination', 'interruption', 'knowledgeOfShip', 'piloting', 'repairs', 'rest', 'search', 'weakSpot'],
    hacker: ['computerSkills', 'demolition', 'interruption', 'masterPlan', 'neuralink', 'override', 'recharge', 'repairs', 'rest', 'search'],
    scientist: ['computerSkills', 'connection', 'demolition', 'duckAndCover', 'interruption', 'intranet', 'repairs', 'rest', 'riskAssessment', 'search'],
    medic: ['computerSkills', 'demolition', 'fieldSurgery', 'firstAid', 'interruption', 'neurotoxicGas', 'repairs', 'rest', 'search', 'synthesizedDrugs'],
    janitor: ['cleanUp', 'demolition', 'duckAndCover', 'emergencyKey', 'interruption', 'itShouldWork', 'maintenancePlan', 'repairs', 'rest', 'search'],
    ceo: ['backupBattery', 'command', 'computerSkills', 'demolition', 'fastRepairs', 'interruption', 'justOneMoreThing', 'protect', 'rest', 'roboticPunch', 'search', 'stopIt'],
    labrat: ['demolition', 'feelOfDark', 'inconspicuous', 'interruption', 'repairs', 'rest', 'search', 'sensitiveHearing', 'shriek', 'weirdMetabolism'],
    sentry: ['defensePlan', 'demolition', 'facilityTour', 'interruption', 'repairs', 'rest', 'search', 'securityControl', 'stun', 'weakSpot'],
    convict: ['bash', 'catchThis', 'demolition', 'duckAndCover', 'interruption', 'intimidate', 'repairs', 'rest', 'search', 'shortTemper'],
    psych: ['computerSkills', 'demolition', 'dontPanic', 'emotionScanner', 'interruption', 'lendAHand', 'repairs', 'rest', 'search', 'wouldYouKindly'],
    bounty: ['demolition', 'determination', 'goGirl', 'interruption', 'repairs', 'rest', 'search', 'sentinel', 'tacticalMove', 'weakSpot'],
    captain: ['authority', 'coveringFire', 'demolition', 'fanning', 'interruption', 'motivation', 'reload', 'repairs', 'rest', 'search'],
    survivor: ['alwaysPrepared', 'demolition', 'desperateAttack', 'distraction', 'interruption', 'obstinate', 'repairs', 'rest', 'search', 'vents'],
    xeno: ['demolition', 'fieldExperience', 'interruption', 'overmind', 'pheromones', 'repairs', 'rest', 'search', 'vivisection', 'workspacePlan'],
};
/** Field Data cards (hand id 'field.<key>') with illustrations in client/art/field/<key>.jpg. */
const ART_FIELD = ['precisionShot', 'evasiveManeuvering', 'restoration', 'criticalAnalysis', 'riskPrevention', 'damageExpertise', 'advanceTactics', 'asymptomatic', 'behavioralInsight', 'circleStrafe',
    'containment', 'hunkerDown', 'predictableMovements', 'quickHands', 'rapidResponse', 'reposition', 'resourceful', 'safetyInNumbers'];
/** Items with illustrations in client/art/items/<itemKey>.jpg. */
const ART_ITEMS = ['synthFood', 'stimulants', 'caffeine', 'autodoc', 'medkit', 'antiseptic', 'stapler', 'adrenaline', 'supportCrate', 'selfDestructKey',
    'armor', 'grenade', 'flashbang', 'energyCharge', 'evacKey', 'taser', 'logCodes', 'detonator', 'cables', 'ductTape',
    'engineKey', 'extinguisher', 'glowstick', 'nemesisPlans', 'reagent', 'techPlan', 'tools', 'plasmaGun', 'flamethrower', 'hardenedArmor',
    'riotgun', 'assaultRifle', 'assaultShotgun', 'autoloaderBelt', 'automaticShotgun', 'bayonet', 'bfGun', 'biohazardArmor', 'drumMagRifle',
    'engineeringEquipment', 'gatlingGun', 'grenadeLauncher', 'handCannon', 'perimeterDevice', 'securityControl', 'smartRifle', 'sniperRifle', 'sonicGun', 'smg', 'tacticalArmor', 'tacticalHatchet', 'utilityVest', 'soldierGun', 'handgun', 'scoutRifle', 'sawedOff', 'smartGun', 'riotShotgun', 'energyPistol', 'bountyRifle',
    'sixShooter', 'probeArm', 'xenoGun', 'survivorFavorite', 'pipe', 'cuffs', 'augmentedBody', 'robot', 'ups', 'laika',
    'oculobe',
    // starting weapons and quest cards drawn for the item sheet (§47)
    'nailGun', 'labRatGun', 'needleGun', 'pilotShotgun', 'scientistPistol', 'wheelchair', 'battleSuit',
    'bloodyCamouflage', 'canineUpgrades', 'intercom', 'shipCodes', 'cheatCodes', 'motionScanner', 'synthetic',
    // starter items with their own illustrations (§47)
    'armGun', 'heavyArmor', 'karcher', 'pilotEvacKey', 'plasmaTorch', 'portableDevice', 'researchEquipment',
    'sentrySmg', 'sixShooterCartridge', 'surgeryKit',
    // printed 2018 Item cards that have no Redux twin: painted for this game in the same style (§47)
    'bandages', 'alcohol', 'decoy', 'reconDrone', 'extendedMag'];
/** Items without their own illustration borrow the art of the same-subject card: starting items
 *  borrow the card they replace; the blue-deck Craftable Items (original rules) borrow the
 *  painted flamethrower / taser and the burning-bottle and injector-gun illustrations. */
const ART_ITEM_ALIAS = { craftFlamethrower: 'flamethrower', craftTaser: 'taser', craftMolotov: 'reagent', craftAntidote: 'needleGun',
    // The printed original Quest Item cards have no separate scans in this repository, so each one
    // borrows the illustration of the Redux card it stands in for.
    // The printed 2018 Item cards use this game's own illustrations: the Redux card of the same
    // subject where one exists (energy weapons for the prototypes, the intercom-style access card
    // for the comm key), and five cards painted for the original deck where the Redux print has no
    // counterpart at all — Бинты, Алкоголь, Приманка, Дрон-разведчик и Увеличенный магазин.
    origBandages: 'bandages', origAlcohol: 'alcohol', origClothing: 'utilityVest', origMilitaryDrugs: 'stimulants',
    origDecoy: 'decoy', origProtoPistol: 'energyPistol', origProtoShotgun: 'assaultShotgun', origProtoRifle: 'plasmaGun',
    origReconDrone: 'reconDrone', origExtendedMag: 'extendedMag', origSmokeGrenade: 'flashbang',
    origCommKey: 'logCodes', origChemicals: 'reagent', origSpaceSuit: 'battleSuit',
    origArmWeapon: 'armGun', powerSource: 'ups', deactivationModule: 'augmentedBody',
    evacCodes: 'shipCodes', navCodes: 'logCodes', spyDrone: 'oculobe', emotionScanner: 'probeArm',
    searchMode: 'canineUpgrades', attackMode: 'canineUpgrades', origPipe: 'pipe', cyberProsthetic: 'synthetic',
    origSurgeonKit: 'surgeryKit', origStimulants: 'stimulants',
    // The crew's printed weapons and Quest Items have a Redux counterpart each: borrow its art.
    origRevolver: 'sixShooter', origSawedOff: 'sawedOff', origPilotShotgun: 'pilotShotgun', origScientistPistol: 'scientistPistol',
    origScoutRifle: 'scoutRifle', origCombatRifle: 'assaultRifle', origBountyRifle: 'bountyRifle',
    origInjector: 'needleGun', origCuffKey: 'cuffs', origLogbook: 'logCodes', origIntercom: 'intercom',
    origFlashlight: 'glowstick', origPlasmaBurner: 'plasmaTorch', origEvacKey: 'evacKey', origOrbitalManeuver: 'securityControl',
    origHoloComputer: 'portableDevice', origLabEquipment: 'engineeringEquipment', origMotionSensor: 'motionScanner',
    origSecurityKey: 'logCodes', origBodyArmor: 'heavyArmor', origAutoloader: 'autoloaderBelt' };
export function itemArt(key) {
    const k = ART_ITEM_ALIAS[key] || key;
    return ART_ITEMS.includes(k) ? 'art/items/' + k + '.jpg' : null;
}
/** Thumbnail + hover preview (art, name, rules text) for an item instance; empty string when the item has no art. */
export function itemArtHtml(inst, enemySet = 'redux') {
    const art = itemArt(inst.item); if (!art) return '';
    const d = ITEMS[inst.item];
    return '<i class="ithumb" style="background-image:url(' + art + ')"></i><span class="ipop"><span class="ipart" style="background-image:url(' + art + ')"></span><b>' + esc(d.name) + '</b><span>' + esc(itemDescription(inst, enemySet)) + '</span></span>';
}
// Chytrid cards with the same name/effect share one illustration, even if their values differ.
const CHY_EVENT_ART_ALIAS = { chyEvent5: 'chyEvent4', chyEvent15: 'chyEvent14' };
const CHY_ATTACK_ART_ALIAS = {
    chyAttack2: 'chyAttack1',
    chyAttack7: 'chyAttack3', chyAttack8: 'chyAttack3', chyAttack9: 'chyAttack3', chyAttack13: 'chyAttack3',
    chyAttack5: 'chyAttack4', chyAttack6: 'chyAttack4',
    chyAttack11: 'chyAttack10', chyAttack16: 'chyAttack12', chyAttack15: 'chyAttack14',
    chyAttack18: 'chyAttack17', chyAttack20: 'chyAttack19',
};
/** Event cards with illustrations in client/art/events/<eventId>.jpg. */
const ART_EVENTS = ['breakingIn', 'bulkheadsOpen', 'damage', 'damagingFire', 'eggProtection', 'podEjection', 'fireWave', 'flammable', 'generatorOverheats', 'hatching',
    'leavingShell', 'lifeSupport', 'lurking', 'malfunction', 'onTheHunt', 'protectAndServe', 'scentOfPrey', 'shortCircuit', 'systemFailure', 'queenAwakens'];
const ORIGINAL_EVENT_ART = [null, 'eggProtection', 'hatching', 'queenAwakens', 'damage', 'lurking', 'onTheHunt', 'onTheHunt', 'scentOfPrey', 'malfunction', 'fireWave', 'leavingShell', 'breakingIn', 'protectAndServe', 'flammable', 'bulkheadsOpen', 'damagingFire', 'generatorOverheats', 'lifeSupport', 'podEjection', 'shortCircuit'];
const ORIGINAL_ATTACK_ART = [null, 'scratch', 'scratch', 'scratch', 'scratch', 'claws', 'bite', 'bite', 'infecting', 'bloodSense', 'infecting', 'claws', 'claws', 'claws', 'bite', 'bite', 'infecting', 'fury', 'fury', 'tail', 'tail'];
export function eventArt(id) {
    const originalNumber = /^origEv(\d+)$/.exec(String(id));
    if (originalNumber && ORIGINAL_EVENT_ART[Number(originalNumber[1])]) return 'art/events/' + ORIGINAL_EVENT_ART[Number(originalNumber[1])] + '.jpg';
    if (/^chyEvent(?:[1-9]|1[0-9]|20)$/.test(id)) return 'art/chytrids/event/' + (CHY_EVENT_ART_ALIAS[id] || id) + '.jpg';
    if (/^voidEvent(?:[1-9]|1[0-9]|20)$/.test(id)) return 'art/voidseeders/event/' + id + '.jpg';
    if (/^carnoEvent(?:[1-9]|1[0-9]|20)$/.test(id)) return 'art/carnomorph/event/' + id + '.jpg';
    if (/^rxEvent(?:[1-9]|1[0-9]|20)$/.test(id)) return 'art/carnomorph/redux/event/' + id + '.jpg';
    return ART_EVENTS.includes(id) ? 'art/events/' + id + '.jpg' : null;
}
/** Attack cards share one illustration per name: claws1..3 -> claws, fury1/2 -> fury, scratch1..4 -> scratch, tail1/2 -> tail. */
const ART_ATTACK = ['bite', 'bloodSense', 'claws', 'fury', 'infecting', 'miss', 'scratch', 'tail'];
/** Redux Carnomorph attack effects reuse the ordinary Carnomorph illustration of the same
 *  printed painting (BASH = Powerful, REGURGITATE = Vomit, SLASH = Scratch, SPAWN = Multiply,
 *  WHIPLASH = Lash; BITE and DEVOUR keep their names): the first ordinary card of each effect
 *  is the shared illustration. MISS has no ordinary counterpart and keeps its Redux artwork. */
const RX_CARNO_ATTACK_ART = { bash: 'carnoAttack3', bite: 'carnoAttack9', devour: 'carnoAttack5', regurgitate: 'carnoAttack1', slash: 'carnoAttack18', spawn: 'carnoAttack7', whiplash: 'carnoAttack13' };
export function attackArt(id) {
    const originalNumber = /^origAtk(\d+)$/.exec(String(id));
    if (originalNumber && ORIGINAL_ATTACK_ART[Number(originalNumber[1])]) return 'art/attack/' + ORIGINAL_ATTACK_ART[Number(originalNumber[1])] + '.jpg';
    if (/^chyAttack(?:[1-9]|1[0-9]|20)$/.test(id)) return 'art/chytrids/attack/' + (CHY_ATTACK_ART_ALIAS[id] || id) + '.jpg';
    if (/^voidAttack(?:[1-9]|1[0-9]|20)$/.test(id)) return 'art/voidseeders/attack/' + id + '.jpg';
    if (/^carnoAttack(?:[1-9]|1[0-9]|20)$/.test(id)) return 'art/carnomorph/attack/' + id + '.jpg';
    const reduxAttack = /^rxAtk-([a-zA-Z]+)-\d+$/.exec(String(id));
    if (reduxAttack) {
        const shared = RX_CARNO_ATTACK_ART[reduxAttack[1]];
        return shared ? 'art/carnomorph/attack/' + shared + '.jpg' : 'art/carnomorph/redux/attack/' + reduxAttack[1] + '.jpg';
    }
    const k = String(id).replace(/\d+$/, ''); return ART_ATTACK.includes(k) ? 'art/attack/' + k + '.jpg' : null;
}
export function panicArt(id) { return /^voidPanic(?:[1-9]|1[0-9]|20)$/.test(id) ? 'art/voidseeders/panic/' + id + '.jpg' : null; }
export function butcherArt() { return 'art/carnomorph/redux/butcher.jpg'; }
/** Shared illustrations: every Queen card uses one art, Computer cards one (Lock-down its red variant), objectives one per kind. */
export function queenArt() { return 'art/misc/queen.jpg'; }
export function computerArt(id) { return id === 'lockdown' ? 'art/misc/lockdown.jpg' : 'art/misc/computer.jpg'; }
export function objectiveArt(kind) { return kind === 'corporate' ? 'art/misc/objectiveCorporate.jpg' : 'art/misc/objectivePersonal.jpg'; }
export function cardArt(cardId) {
    // Contamination cards have no illustration strip — they never did; their face is name and text only.
    const [owner, key] = cardId.split('#')[0].split('.');
    if (owner === 'field') return ART_FIELD.includes(key) ? 'art/field/' + key + '.jpg' : null;
    const list = ART_DECKS[owner]; if (!list) return null;
    // Original-deck cards name the Redux illustration they share (`art`); a second Search uses the first's.
    const d = crewCard(owner, key);
    const alt = { repairs: 'fastRepairs', fastRepairs: 'repairs', basicRepairs: 'repairs' };
    for (const k of [d && d.art, key, alt[(d && d.art) || key]]) if (k && list.includes(k)) return 'art/' + owner + '/' + k + '.jpg';
    return null;
}

export function cardHtml(cardId, info, selected, enemySet = 'redux') {
    const d = describeCard(cardId, enemySet);
    const cls = ['card'];
    if (d.contam) cls.push('contam'); if (d.field) cls.push('field');
    if (info && info.enabled) cls.push('playable'); else if (info) cls.push('disabled');
    if (selected) cls.push('selected');
    const icon = d.contam ? '☣' : d.reaction ? '⚡' : d.field ? '📡' : '';
    const art = cardArt(cardId);
    if (art) cls.push('with-art');
    return '<div class="' + cls.join(' ') + '" data-card="' + esc(cardId) + '" title="' + esc(d.text) + '">' +
        (art ? '<div class="cart" style="background-image:url(' + art + ')"></div>' : '') +
        (d.noCombat ? '<span class="ccombat" title="Нельзя применять в бою, если эффект не отменяет это ограничение">⛔ Не в бою</span>' : '') +
        (d.cost > 1 ? '<div class="ccost" title="Сбросьте ещё ' + (d.cost - 1) + '">' + d.cost + '</div>' : '') +
        '<div class="cname">' + icon + ' ' + esc(d.name) + '</div>' +
        '<div class="ctext">' + esc(d.text) + '</div>' +
        (info && !info.enabled && info.reason ? '<div class="cwhy">' + esc(info.reason) + '</div>' : '') +
        '</div>';
}

export function itemLabel(inst) {
    const d = ITEMS[inst.item];
    const isCuffsFlipped = inst.item === 'cuffs' && (inst.flipped || (inst.charge ?? ITEMS.cuffs.markers) <= 0);
    let s = isCuffsFlipped ? 'Наручники (сняты)' : itemNameOf(inst.item, RULES);
    // «Увеличенный магазин» raises the capacity of the one weapon it is attached to.
    if (d.weapon) s += ' [' + inst.ammo + '/' + (d.weapon.max + (inst.ammoMaxBonus || 0)) + ']';
    if (d.markers !== undefined && !isCuffsFlipped) s += ' [' + (inst.charge ?? d.markers) + ' ⬢]';
    if (inst.broken) s += ' [жетон поломки]';
    return s;
}
export function itemTitle(inst, enemySet = 'redux') {
    if (inst.item === 'cuffs' && (inst.flipped || (inst.charge ?? ITEMS.cuffs.markers) <= 0)) {
        return 'Лёгкий предмет (в рюкзаке). Нельзя передать или сбросить. Наручники сняты с ваших рук.';
    }
    const d = ITEMS[inst.item];
    return itemDescription(inst, enemySet);
}
export function woundName(w) { return woundNameOf(w, RULES); }
/** Full rules text of a Serious Wound card, in the wording of the ruleset on the table. */
export function woundText(w) { const d = WOUNDS[w]; return d ? woundTextOf(w, RULES) : String(w); }
/** An Intruder Weakness card as the table's ruleset prints it. */
export function weaknessCard(k) { return { name: weaknessNameOf(k, RULES), text: weaknessTextOf(k, RULES) }; }
// The health band in the corner gives a wound one narrow slot under its section — enough for a short
// word, not for the printed name ("Кровотечение" would be clipped). The full name and the rules text
// stay one hover away, and the character sheet still prints them in full.
const WOUND_SHORT = {
    arm: 'Рука', leg: 'Нога', hand: 'Кисть', eyes: 'Глаз',
    knee: 'Колено', body: 'Тело', guts: 'Живот', bleeding: 'Кровь',
};
export function woundShort(w) { return WOUND_SHORT[w] || woundName(w); }
