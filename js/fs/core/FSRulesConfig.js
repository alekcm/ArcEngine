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
    // The paint of a team game (both team modes): every team has two close, muted shades —
    // the first player of the team takes the first, his teammate the second. No glow: the
    // pieces of a team game are drawn matte (orange-red and orange-yellow, blue and light blue,
    // white and grey, dark and light green).
    TEAM_PAINTS: [
        ['#c0572b', '#d4a034'],
        ['#2a5fb0', '#6ba5d6'],
        ['#d8d2c4', '#8a8e93'],
        ['#2f5f3b', '#88b774'],
    ],
    // One canonical colour for marks owned by a whole team (including Coalition
    // objective tokens); chosen from the two muted player paints above.
    TEAM_COLORS: ['#d4a034', '#6ba5d6', '#d8d2c4', '#88b774'],
    // The coalition (docs/forbidden-stars/19-coalition.md): two to four teams of
    // two. The pair shares one stock — twice the materiel dial, the printed asset
    // limits — and each player lays two order tokens a round (four a team) from
    // a supply of two tokens of each kind that belongs to the TEAM.
    // Map 1 («Три системы на команду»): three systems a team; a team gives each
    // foe team two tokens (one of each faction) and wins with as many tokens as
    // there are teams. Map 2 («Коалиция (4 тайла на команду)»): four systems a
    // team; two teams add a neutral centre tile on a three-by-three board, four
    // tokens each, three win; three or four teams have no neutral tile — the board
    // is three by four or four by four — and the tokens of map 1.
    COALITION_TEAM_SIZE: 2,
    COALITION_TEAMS_MIN: 2,
    COALITION_TEAMS_MAX: 4,
    COALITION_ORDER_TOKENS: 2,
    COALITION_MATERIEL_MAX: 28,
    COALITION_TOKENS_PER_FOE: 2,
    COALITION_TILES: { 1: 3, 2: 4 },
    COALITION_NEUTRAL_TILES: 1,
    COALITION_CENTRE_TOKENS: 4,
    COALITION_CENTRE_NEEDED: 3,
    // A shared city (a city that belongs to the team and gives its command level to both
    // players) costs this many times the price of a city: 6 materiel instead of 3.
    COALITION_SHARED_CITY_FACTOR: 2,
    // Map 2: the board [short side, long side] in systems, by the number of teams.
    COALITION_BOX: { 2: [3, 3], 3: [3, 4], 4: [4, 4] },
};

/** The printed name of an order; `cap` starts it with a capital letter (a panel title). */
function fsOrderName(order, cap) {
    const name = FS_RULES_CONFIG.ORDER_NAMES[order] || String(order || '');
    return cap && name ? name.charAt(0).toUpperCase() + name.slice(1) : name;
}
