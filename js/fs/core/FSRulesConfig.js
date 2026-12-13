// FSRulesConfig.js — the numbers of the game in one place.
//
// The rules engine, the board and the interface read these values. They are
// plain constants of the printed rules (or of the box), not settings of a
// particular party: a party may change them only by a card or an order, which
// the engine handles through the modifiers of the current order.

const FS_RULES_CONFIG = {
    // The board: the rows of the system tiles, top to bottom. Every player has
    // three tiles (their home tile and two base ones), so the board is
    // 3 x players tiles, on an aligned square grid.
    LAYOUTS: { 2: [2, 2, 2], 3: [3, 3, 3], 4: [4, 4, 4] },
    TILE: 100,             // px of one system tile
    MATERIEL_MAX: 14,      // the materiel dial stops at 14
    DICE_MAX: 8,           // no more than eight dice in a combat
    COMBAT_HAND: 5,        // the cards a battle deals to each side
    ORDER_TOKENS: 4,       // four order tokens per round
    ROUNDS: 8,             // the printed game ends after the eighth round — the default length
    // The lobby offers exactly two formats: Standard (8) and Blitz (5).
    ROUND_CHOICES: [8, 5],
    ROUNDS_RANGE: [5, 8],
    ORDER_SUPPLY: 2,       // two tokens of every kind in the hand of a player
    AREA_CAP: 3,           // the unit capacity of a void
    AREA_MAX_UNITS: 5,     // no more than five units in one area
    // The structures are shared plastic: 35 in the box (15 cities, 10 factories,
    // 10 bastions), and every player has 9 structure control tokens. There is no
    // "three of each" rule — that number was invented by the engine.
    STRUCTURE_POOL: { city: 15, factory: 10, bastion: 10 },
    STRUCTURE_TOKENS: 9,
    // A cache token pays two materiel of one purchase («потратить жетон запасов»):
    // one number for the units and for the structures, read by the purchase and by
    // the panel that shows the price.
    CACHE_VALUE: 2,
    // The four orders as the log and the panels name them. One spelling for the
    // rules («выложил приказ «наступление»») and the panel («Наступление»).
    ORDER_NAMES: {
        advance: 'наступление',
        deploy: 'развёртывание',
        strategize: 'стратегия',
        dominate: 'доминирование',
    },
    // The team game, 2 against 2 (docs/forbidden-stars/18-team-play.md): exactly
    // four players; every player hands out three tokens of each foe (instead of
    // two of everybody), so each faction still has six tokens on the board; the
    // tokens of both teammates are common, and a team wins with eight of them
    // (a free-for-all of four needs four of its six).
    TEAM_PLAYERS: 4,
    TEAM_OBJECTIVES_PER_FOE: 3,
    TEAM_OBJECTIVES_NEEDED: 8,
};

/** The printed name of an order; `cap` starts it with a capital letter (a panel title). */
function fsOrderName(order, cap) {
    const name = FS_RULES_CONFIG.ORDER_NAMES[order] || String(order || '');
    return cap && name ? name.charAt(0).toUpperCase() + name.slice(1) : name;
}
