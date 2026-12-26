// The icons and the card faces of the game, drawn by hand.
//
// Built-in emoji are never used: every symbol is a vector shape described once in a
// 32×32 box and painted either on a canvas (the textures of the 3D world) or as inline
// SVG (the panels). The cubes, the tokens and the dice faces of the original game are
// drawn here as well, so a card can ask for two cubes of attack without a character from a
// font: the text is real text, the symbols are real shapes.
const FS_ICON_COLOR = {
    att: '#c85a3f',
    def: '#4173ba',
    morale: '#c3a03c',
    any: '#8f86a8',
    ink: '#171310',
    paper: '#f1e8d4',
    steel: '#2b3542',
};

// A glyph of a die face, a cube or a token: coordinates in the unit circle.
// The three combat symbols of the Warhammer setting: the bolter (attack),
// the shield (defence) and the imperial eagle (morale).
const FS_GLYPH = {
    // A bolter, pointing right: barrel, body, magazine and stock.
    att: {
        polys: [
            [[-0.3, -0.44], [1.0, -0.44], [1.0, -0.2], [-0.3, -0.2]],
            [[-0.55, -0.52], [0.35, -0.52], [0.35, 0.2], [-0.55, 0.2]],
            [[0.0, 0.2], [0.3, 0.2], [0.2, 0.85], [-0.1, 0.85]],
            [[-0.55, -0.35], [-1.0, 0.1], [-1.0, 0.5], [-0.55, 0.2]],
        ],
    },
    // A heater shield with a boss in the middle.
    def: {
        polys: [[[0, -1], [0.82, -0.55], [0.82, 0.2], [0, 1], [-0.82, 0.2], [-0.82, -0.55]]],
        dots: [[0, 0.05, 0.24, 'paper']],
    },
    // The imperial eagle: body with a head and two spread wings.
    morale: {
        polys: [
            [[0, -0.95], [0.3, -0.5], [0.2, 0.25], [0, 0.95], [-0.2, 0.25], [-0.3, -0.5]],
            [[-0.25, -0.35], [-1.0, -0.8], [-0.75, -0.4], [-1.0, -0.05], [-0.55, 0.1], [-0.2, 0.15]],
            [[0.25, -0.35], [1.0, -0.8], [0.75, -0.4], [1.0, -0.05], [0.55, 0.1], [0.2, 0.15]],
        ],
    },
    any: { polys: [[[0, -1], [0.82, 0], [0, 1], [-0.82, 0]]], dots: [[0, 0, 0.3]] },
};

function starPoints(count, outer, inner) {
    const pts = [];
    for (let i = 0; i < count * 2; i++) {
        const a = -Math.PI / 2 + i * Math.PI / count;
        const r = i % 2 ? inner : outer;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return pts;
}

function iconMap(pts, cx, cy, r) {
    return pts.map(p => [cx + p[0] * r, cy + p[1] * r]);
}

// Points along an arc, in the 32×32 box. Angles are radians, 0 = east.
function fsArcPoints(cx, cy, r, start, end, steps) {
    const pts = [], n = steps || 18;
    for (let i = 0; i <= n; i++) {
        const a = start + (end - start) * i / n;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
}

// A thick arc — the body of a crescent, a claw or a coiled serpent.
function fsArcBand(cx, cy, outer, inner, start, end, steps) {
    const pts = fsArcPoints(cx, cy, outer, start, end, steps);
    const back = fsArcPoints(cx, cy, inner, end, start, steps);
    return pts.concat(back);
}

// Half a disc, used for the split skull of the Mechanicus cog.
function fsSemiDisc(cx, cy, r, start, end, steps) {
    return fsArcPoints(cx, cy, r, start, end, steps);
}

// The shapes of the interface: every entry is a list of parts in the 32×32 box.
// t: 'p' — filled polygon, 'l' — a stroked line, 'c' — a filled circle.
// A small bone skull for the crests whose planchet shows one at the centre.
// Kept as plain parts so every faction can compose its own field around it.
function fsCrestSkull(cx, cy, s, bone, dark) {
    const p = (x, y) => [cx + x * s, cy + y * s];
    return [
        { t: 'p', fill: bone, pts: [p(-.66, -.54), p(.66, -.54), p(.86, -.14), p(.66, .22),
            p(.36, .52), p(.28, .92), p(-.28, .92), p(-.36, .52), p(-.66, .22), p(-.86, -.14)] },
        { t: 'c', x: cx - .34 * s, y: cy - .10 * s, r: .27 * s, fill: dark },
        { t: 'c', x: cx + .34 * s, y: cy - .10 * s, r: .27 * s, fill: dark },
        { t: 'p', fill: dark, pts: [p(-.10, .20), p(.10, .20), p(0, .38)] },
        { t: 'p', fill: dark, pts: [p(-.34, .52), p(.34, .52), p(.28, .68), p(-.28, .68)] },
        { t: 'l', fill: dark, width: .07 * s, pts: [p(-.14, .68), p(-.14, .88)] },
        { t: 'l', fill: dark, width: .07 * s, pts: [p(.14, .68), p(.14, .88)] },
    ];
}

const FS_SHAPES = {
    // --- the combat symbols ---------------------------------------------------
    // icon.* — the bare blazon as it is printed on a card's own column;
    // cube.* — the same blazon on a combat die, inside a square frame;
    // token.* — the same blazon on a combat token, inside a circle.
    // The three wrappers must never be confused: a card's printed contribution
    // is a bare icon, a cube is framed squarely and a token is round.
    'icon.att': () => cubeShape('att'),
    'icon.def': () => cubeShape('def'),
    'icon.morale': () => cubeShape('morale'),
    'icon.any': () => cubeShape('any'),
    'cube.att': () => framedCubeShape('att'),
    'cube.def': () => framedCubeShape('def'),
    'cube.morale': () => framedCubeShape('morale'),
    'cube.any': () => framedCubeShape('any'),
    'token.att': () => tokenShape('att'),
    'token.def': () => tokenShape('def'),
    'token.morale': () => tokenShape('morale'),
    'token.any': () => tokenShape('any'),
    // --- the faces of a die ---------------------------------------------------
    'die.att': () => ({ color: FS_ICON_COLOR.paper, parts: glyphParts('att', 16, 16, 11.5, 'main') }),
    'die.def': () => ({ color: FS_ICON_COLOR.paper, parts: glyphParts('def', 16, 16, 11.5, 'main') }),
    'die.morale': () => ({ color: FS_ICON_COLOR.paper, parts: glyphParts('morale', 16, 16, 11.5, 'main') }),
    'die.blank': () => ({ color: FS_ICON_COLOR.paper, parts: [{ t: 'c', x: 16, y: 16, r: 4, fill: 'dark' }] }),
    // --- the orders -----------------------------------------------------------
    'order.advance': () => ({
        color: '#e4d5b0',
        parts: [
            { t: 'l', pts: [[9, 7], [18, 16], [9, 25]], width: 4.4 },
            { t: 'l', pts: [[17, 7], [26, 16], [17, 25]], width: 4.4, alpha: 0.66 },
        ],
    }),
    'order.strategize': () => ({
        // Two tilted cards of a hand: the strategy order is the cards.
        color: '#e4d5b0',
        parts: [
            { t: 'p', pts: [[22.1, 21.5], [17.5, 3.1], [3.9, 6.5], [8.5, 24.9]], alpha: 0.72 },
            { t: 'p', pts: [[24.2, 28.1], [27.5, 9.4], [13.8, 6.9], [10.5, 25.6]] },
            { t: 'p', pts: [[24.2, 28.1], [27.5, 9.4], [13.8, 6.9], [10.5, 25.6]], fill: 'none', stroke: 1.4 },
            { t: 'p', pts: [[19, 13.4], [21.3, 17.6], [19, 21.8], [16.7, 17.6]], fill: 'dark' },
        ],
    }),
    'order.deploy': () => ({
        // The deploy order is the plus of fresh troops.
        color: '#e4d5b0',
        parts: [
            { t: 'l', pts: [[16, 5], [16, 27]], width: 5.2 },
            { t: 'l', pts: [[5, 16], [27, 16]], width: 5.2 },
        ],
    }),
    // The double-headed eagle of dominion, drawn symmetric around x = 16.
    'order.dominate': () => ({
        color: '#e4d5b0',
        parts: [
            { t: 'p', pts: [[2, 10], [11, 13.4], [9.6, 19], [2, 18]], alpha: .92 },
            { t: 'p', pts: [[30, 10], [21, 13.4], [22.4, 19], [30, 18]], alpha: .92 },
            { t: 'p', pts: [[12.6, 5.6], [13.7, 2.4], [15.4, 4.7], [16, 1.5], [16.6, 4.7], [18.3, 2.4], [19.4, 5.6]], alpha: .9 },
            { t: 'p', pts: [[9.4, 6.8], [14.2, 9], [12.2, 14], [8.6, 10.4]], alpha: .96 },
            { t: 'p', pts: [[22.6, 6.8], [17.8, 9], [19.8, 14], [23.4, 10.4]], alpha: .96 },
            { t: 'p', pts: [[12.4, 22.8], [19.6, 22.8], [22.2, 29.2], [16, 26.4], [9.8, 29.2]], alpha: .94 },
            { t: 'p', pts: [[11.4, 11.8], [20.6, 11.8], [21.8, 22.6], [16, 25.4], [10.2, 22.6]] },
            { t: 'c', x: 8.3, y: 5.3, r: 2.9 },
            { t: 'c', x: 23.7, y: 5.3, r: 2.9 },
            { t: 'p', pts: [[6.1, 4.5], [3.1, 6.2], [6.2, 7.4]] },
            { t: 'p', pts: [[25.9, 4.5], [28.9, 6.2], [25.8, 7.4]] },
            { t: 'c', x: 7.6, y: 5.1, r: .78, fill: 'dark' },
            { t: 'c', x: 24.4, y: 5.1, r: .78, fill: 'dark' },
        ],
    }),
    'order.event': () => ({
        color: '#e4d5b0',
        parts: [
            { t: 'l', pts: [[9, 4], [9, 28]], width: 3 },
            { t: 'p', pts: [[10, 5], [26, 9], [10, 15]] },
        ],
    }),
    // --- the assets of a player -----------------------------------------------
    'asset.materiel': () => ({
        // The materiel a world yields: a green gear.
        color: '#7fce6a',
        parts: [
            { t: 'p', pts: ringPolygon(16, 16, 13.5, 9.5, 8), fill: 'main' },
            { t: 'c', x: 16, y: 16, r: 4.6, fill: 'dark' },
        ],
    }),
    'asset.cache': () => ({
        color: '#c9a86a',
        parts: [
            { t: 'p', pts: [[16, 4], [26, 9], [26, 21], [16, 26], [6, 21], [6, 9]], fill: 'none', stroke: 2.6 },
            { t: 'p', pts: [[16, 10], [21, 13], [21, 19], [16, 22], [11, 19], [11, 13]], fill: 'main' },
        ],
    }),
    // The forge: a blue war hammer.
    'asset.forge': () => ({
        color: '#58a6ff',
        parts: [
            { t: 'p', pts: [[5, 4], [27, 4], [27, 13], [5, 13]] },
            { t: 'p', pts: [[5, 4], [11, 4], [11, 13], [5, 13]], fill: 'dark', alpha: .5 },
            { t: 'p', pts: [[21, 4], [27, 4], [27, 13], [21, 13]], fill: 'dark', alpha: .5 },
            { t: 'p', pts: [[13.3, 7], [18.7, 7], [18.7, 10], [13.3, 10]], fill: 'dark', alpha: .75 },
            { t: 'p', pts: [[14.1, 13], [17.9, 13], [17.3, 28.4], [14.7, 28.4]] },
            { t: 'p', pts: [[13.3, 25], [18.7, 25], [18.7, 29], [13.3, 29]], fill: 'dark', alpha: .85 },
        ],
    }),
    'asset.prosperity': () => ({
        color: '#9ed4a6',
        parts: [
            { t: 'p', pts: [[16, 27], [7, 17], [11, 7], [16, 12], [21, 7], [25, 17]] },
            { t: 'c', x: 16, y: 17, r: 3, fill: 'dark' },
        ],
    }),
    'mark.health': () => ({
        color: '#c9563f',
        parts: [{ t: 'p', pts: [[16, 27], [4, 14], [8, 6], [16, 11], [24, 6], [28, 14]] }],
    }),
    // A skull: the unit capacity printed on a world.
    'mark.skull': () => ({
        color: '#e8e2d2',
        parts: [
            { t: 'c', x: 16, y: 13.5, r: 8, fill: 'main' },
            { t: 'p', pts: [[9.5, 17.5], [22.5, 17.5], [21, 26.5], [11, 26.5]], fill: 'main' },
            { t: 'c', x: 12.4, y: 13.5, r: 2.5, fill: 'dark' },
            { t: 'c', x: 19.6, y: 13.5, r: 2.5, fill: 'dark' },
            { t: 'p', pts: [[16, 17], [14.5, 20.2], [17.5, 20.2]], fill: 'dark' },
            { t: 'l', pts: [[13, 22.5], [13, 26]], width: 1.3 },
            { t: 'l', pts: [[16, 22.5], [16, 26.5]], width: 1.3 },
            { t: 'l', pts: [[19, 22.5], [19, 26]], width: 1.3 },
        ],
    }),

    // --- the marks of the board ------------------------------------------------
    'mark.objective': () => ({
        color: '#d9c48a',
        parts: [
            { t: 'p', pts: ringPolygon(16, 16, 12, 8, 24) },
            { t: 'c', x: 16, y: 16, r: 4.2, fill: 'main' },
        ],
    }),
    'mark.city': () => ({
        color: '#cfd6de',
        parts: [
            { t: 'p', pts: [[6, 26], [6, 10], [10, 10], [10, 6], [14, 6], [14, 10], [18, 10], [18, 6], [22, 6], [22, 10], [26, 10], [26, 26]] },
            { t: 'c', x: 16, y: 19, r: 3, fill: 'dark' },
        ],
    }),
    'mark.bastion': () => ({
        color: '#cfd6de',
        parts: [
            { t: 'p', pts: [[6, 27], [6, 12], [10, 8], [16, 4], [22, 8], [26, 12], [26, 27]] },
            { t: 'p', pts: [[12, 27], [12, 16], [20, 16], [20, 27]], fill: 'dark' },
        ],
    }),
    'mark.ship': () => ({
        color: '#cfd6de',
        parts: [
            { t: 'p', pts: [[16, 3], [24, 20], [16, 16], [8, 20]] },
            { t: 'p', pts: [[12, 24], [20, 24], [16, 29]], alpha: 0.7 },
        ],
    }),
    // A world and a void: the two kinds of an area of a system tile.
    'mark.world': () => ({
        color: '#9fd0a0', parts: [
            { t: 'c', x: 16, y: 16, r: 9, fill: 'none', ring: 2.6 },
            { t: 'l', pts: [[5, 12], [27, 20]], width: 2.2, alpha: 0.85 },
            { t: 'c', x: 12, y: 19, r: 2.4, fill: 'main', alpha: 0.9 },
        ],
    }),
    'mark.void': () => ({
        color: '#8fbfe0', parts: [
            { t: 'c', x: 16, y: 16, r: 8, fill: 'none', ring: 1.8, alpha: 0.75 },
            { t: 'c', x: 12, y: 13, r: 1.7, fill: 'main' },
            { t: 'c', x: 20, y: 19, r: 2.2, fill: 'main' },
        ],
    }),
    'mark.ground': () => ({
        color: '#cfd6de',
        parts: [
            { t: 'c', x: 16, y: 9, r: 4.4 },
            { t: 'p', pts: [[8, 27], [10, 15], [22, 15], [24, 27]] },
        ],
    }),
    'mark.damage': () => ({
        color: '#c8442d',
        parts: [
            { t: 'l', pts: [[8, 8], [24, 24]], width: 4 },
            { t: 'l', pts: [[24, 8], [8, 24]], width: 4 },
            { t: 'c', x: 16, y: 16, r: 6.4, fill: 'none', ring: 2.6 },
        ],
    }),
    // --- the small things of the interface -------------------------------------
    'ui.center': () => ({ color: '#cbd3dc', parts: [{ t: 'c', x: 16, y: 16, r: 6, fill: 'none', ring: 2.6 }, { t: 'l', pts: [[16, 3], [16, 8]], width: 2.6 }, { t: 'l', pts: [[16, 24], [16, 29]], width: 2.6 }, { t: 'l', pts: [[3, 16], [8, 16]], width: 2.6 }, { t: 'l', pts: [[24, 16], [29, 16]], width: 2.6 }] }),
    'ui.full': () => ({
        color: '#cbd3dc',
        parts: [
            { t: 'p', pts: [[5, 5], [13, 5], [13, 8], [8, 8], [8, 13], [5, 13]] },
            { t: 'p', pts: [[27, 5], [27, 13], [24, 13], [24, 8], [19, 8], [19, 5]] },
            { t: 'p', pts: [[5, 27], [5, 19], [8, 19], [8, 24], [13, 24], [13, 27]] },
            { t: 'p', pts: [[27, 27], [19, 27], [19, 24], [24, 24], [24, 19], [27, 19]] },
        ],
    }),
    'ui.close': () => ({ color: '#cbd3dc', parts: [{ t: 'l', pts: [[9, 9], [23, 23]], width: 3.4 }, { t: 'l', pts: [[23, 9], [9, 23]], width: 3.4 }] }),
    'ui.search': () => ({ color: '#cbd3dc', parts: [{ t: 'c', x: 13.5, y: 13.5, r: 7, fill: 'none', ring: 3, stroke: 'main' }, { t: 'l', pts: [[18.5, 18.5], [26, 26]], width: 3.6 }] }),
    'ui.undo': () => ({ color: '#cbd3dc', parts: [{ t: 'l', pts: [[10, 18], [18, 10], [26, 18]], width: 3.4 }, { t: 'l', pts: [[18, 10], [18, 26]], width: 3.4, alpha: 0.6 }] }),
    'ui.next': () => ({ color: '#cbd3dc', parts: [{ t: 'l', pts: [[10, 8], [20, 16], [10, 24]], width: 4 }] }),
    'ui.die': () => ({
        color: '#e6ddc8',
        parts: [
            { t: 'p', pts: [[6, 6], [26, 6], [26, 26], [6, 26]], fill: 'none', stroke: 3 },
            { t: 'c', x: 11.5, y: 11.5, r: 2.2, fill: 'main' },
            { t: 'c', x: 20.5, y: 11.5, r: 2.2, fill: 'main' },
            { t: 'c', x: 11.5, y: 20.5, r: 2.2, fill: 'main' },
            { t: 'c', x: 20.5, y: 20.5, r: 2.2, fill: 'main' },
        ],
    }),
    'ui.card': () => ({
        color: '#e6ddc8',
        parts: [
            { t: 'p', pts: [[7, 4], [25, 4], [25, 28], [7, 28]], fill: 'none', stroke: 2.6 },
            { t: 'l', pts: [[10, 10], [22, 10]], width: 2.2 },
            { t: 'l', pts: [[10, 15], [22, 15]], width: 2.2, alpha: 0.7 },
            { t: 'l', pts: [[10, 20], [17, 20]], width: 2.2, alpha: 0.5 },
        ],
    }),
    'ui.reinforce': () => ({
        color: '#8fc79a',
        parts: [
            { t: 'p', pts: [[14, 5], [18, 5], [18, 14], [27, 14], [27, 18], [18, 18], [18, 27], [14, 27], [14, 18], [5, 18], [5, 14], [14, 14]] },
        ],
    }),
    'ui.check': () => ({ color: '#a9e0b6', parts: [{ t: 'l', pts: [[7, 17], [13, 23], [25, 9]], width: 4 }] }),
    'ui.redo': () => ({ color: '#cbd3dc', parts: [{ t: 'l', pts: [[26, 18], [18, 10], [10, 18]], width: 3.4 }, { t: 'l', pts: [[18, 10], [18, 26]], width: 3.4, alpha: 0.6 }] }),
    'ui.menu': () => ({ color: '#cbd3dc', parts: [{ t: 'l', pts: [[8, 11], [24, 11]], width: 3 }, { t: 'l', pts: [[8, 16], [24, 16]], width: 3, alpha: .8 }, { t: 'l', pts: [[8, 21], [24, 21]], width: 3, alpha: .6 }] }),
    'ui.up': () => ({ color: '#cbd3dc', parts: [{ t: 'l', pts: [[8, 19], [16, 10], [24, 19]], width: 3.6 }] }),
    'ui.down': () => ({ color: '#cbd3dc', parts: [{ t: 'l', pts: [[8, 13], [16, 22], [24, 13]], width: 3.6 }] }),
    'ui.left': () => ({ color: '#cbd3dc', parts: [{ t: 'l', pts: [[19, 8], [10, 16], [19, 24]], width: 3.6 }] }),
    'ui.right': () => ({ color: '#cbd3dc', parts: [{ t: 'l', pts: [[13, 8], [22, 16], [13, 24]], width: 3.6 }] }),
    'ui.storm': () => ({
        color: '#eb6dc6',
        parts: [
            { t: 'p', pts: starPoints(8, 13, 5).map(q => [16 + q[0] * 1.0, 16 + q[1] * 1.0]), alpha: .9 },
            { t: 'c', x: 16, y: 16, r: 4, fill: 'ink' },
        ],
    }),
    // The warthe gate arrows of an event card: the eight directions a card may
    // drag its storm. Printed on the card before it moves anything.
    'ui.storm-n': () => ({ color: '#eb6dc6', parts: [{ t: 'p', pts: [[16.0, 2.0], [27.0, 17.0], [21.0, 17.0], [21.0, 30.0], [11.0, 30.0], [11.0, 17.0], [5.0, 17.0]] }] }),
    'ui.storm-ne': () => ({ color: '#eb6dc6', parts: [{ t: 'p', pts: [[25.9, 6.1], [23.1, 24.5], [18.8, 20.2], [9.6, 29.4], [2.6, 22.4], [11.8, 13.2], [7.5, 8.9]] }] }),
    'ui.storm-e': () => ({ color: '#eb6dc6', parts: [{ t: 'p', pts: [[30.0, 16.0], [15.0, 27.0], [15.0, 21.0], [2.0, 21.0], [2.0, 11.0], [15.0, 11.0], [15.0, 5.0]] }] }),
    'ui.storm-se': () => ({ color: '#eb6dc6', parts: [{ t: 'p', pts: [[25.9, 25.9], [7.5, 23.1], [11.8, 18.8], [2.6, 9.6], [9.6, 2.6], [18.8, 11.8], [23.1, 7.5]] }] }),
    'ui.storm-s': () => ({ color: '#eb6dc6', parts: [{ t: 'p', pts: [[16.0, 30.0], [5.0, 15.0], [11.0, 15.0], [11.0, 2.0], [21.0, 2.0], [21.0, 15.0], [27.0, 15.0]] }] }),
    'ui.storm-sw': () => ({ color: '#eb6dc6', parts: [{ t: 'p', pts: [[6.1, 25.9], [8.9, 7.5], [13.2, 11.8], [22.4, 2.6], [29.4, 9.6], [20.2, 18.8], [24.5, 23.1]] }] }),
    'ui.storm-w': () => ({ color: '#eb6dc6', parts: [{ t: 'p', pts: [[2.0, 16.0], [17.0, 5.0], [17.0, 11.0], [30.0, 11.0], [30.0, 21.0], [17.0, 21.0], [17.0, 27.0]] }] }),
    'ui.storm-nw': () => ({ color: '#eb6dc6', parts: [{ t: 'p', pts: [[6.1, 6.1], [24.5, 8.9], [20.2, 13.2], [29.4, 22.4], [22.4, 29.4], [13.2, 20.2], [8.9, 24.5]] }] }),
    // The printed S-curves of the diagonal pairs: the storm bar with the two
    // pivot arcs. NW/SE («Гнев дракона пустоты»): the top head points left,
    // the bottom head points right. NE/SW is its mirror.
    'ui.storm-nw-se': () => ({ color: '#eb6dc6', parts: [
        { t: 'p', pts: [[4, 14], [28, 14], [28, 18], [4, 18]] },
        { t: 'l', pts: [[10, 14], [10, 8], [8, 5], [5, 5]], width: 2.6 },
        { t: 'p', pts: [[2.5, 5], [9, 2], [9, 8]] },
        { t: 'l', pts: [[22, 18], [22, 24], [24, 27], [27, 27]], width: 2.6 },
        { t: 'p', pts: [[29.5, 27], [23, 24], [23, 30]] },
    ] }),
    'ui.storm-ne-sw': () => ({ color: '#eb6dc6', parts: [
        { t: 'p', pts: [[4, 14], [28, 14], [28, 18], [4, 18]] },
        { t: 'l', pts: [[22, 14], [22, 8], [24, 5], [27, 5]], width: 2.6 },
        { t: 'p', pts: [[29.5, 5], [23, 2], [23, 8]] },
        { t: 'l', pts: [[10, 18], [10, 24], [8, 27], [5, 27]], width: 2.6 },
        { t: 'p', pts: [[2.5, 27], [9, 24], [9, 30]] },
    ] }),
    // «Теософия»: any of the eight directions — eight heads around the centre.
    'ui.storm-any': () => ({ color: '#eb6dc6', parts: [
        { t: 'p', pts: [[16, 3], [13, 9], [19, 9]] },
        { t: 'p', pts: [[16, 29], [13, 23], [19, 23]] },
        { t: 'p', pts: [[29, 16], [23, 13], [23, 19]] },
        { t: 'p', pts: [[3, 16], [9, 13], [9, 19]] },
        { t: 'p', pts: [[25, 7], [19, 9], [23, 13]] },
        { t: 'p', pts: [[7, 25], [9, 19], [13, 23]] },
        { t: 'p', pts: [[7, 7], [9, 13], [13, 9]] },
        { t: 'p', pts: [[25, 25], [19, 23], [23, 19]] },
    ] }),
    'ui.retreat': () => ({
        color: '#cbd3dc',
        parts: [{ t: 'l', pts: [[24, 6], [10, 16], [24, 26]], width: 4 }, { t: 'l', pts: [[17, 6], [3, 16], [17, 26]], width: 4, alpha: 0.6 }],
    }),

    // --- the factions ---------------------------------------------------------
    // Every blazon below is a redraw of the crest printed on that faction's
    // planchet or its order cards — the eagle with the halo, the necron ankh,
    // the coiled hive-beast, the eldar rune, the eightfold star, the ork face,
    // the omega, the tau sept, the winged Inquisitorial I, the dark-eldar blades,
    // the fleur with the skull and the half-skull cog. These are fixed-colour
    // printed crests, not recoloured silhouettes: the tabletop token is the
    // source, so no invented shape or "vibe" substitute is allowed here.
    'faction.guard': () => ({
        color: '#e8dfc8',
        parts: [
            // The spiked halo of the Astra Militarum crest.
            { t: 'p', pts: starPoints(16, 8.4, 5.9).map(p => [16 + p[0], 8.0 + p[1]]), fill: '#b9964c', alpha: .98 },
            // A broad aquila wing on each side, with three feather steps.
            { t: 'p', pts: [[13.8, 10.4], [3.0, 6.2], [4.2, 9.2], [0.8, 10.8], [4.8, 13.4], [2.4, 15.4], [7.2, 16.4], [12.8, 17.0]], fill: '#8e9aa0' },
            { t: 'p', pts: [[18.2, 10.4], [29.0, 6.2], [27.8, 9.2], [31.2, 10.8], [27.2, 13.4], [29.6, 15.4], [24.8, 16.4], [19.2, 17.0]], fill: '#8e9aa0' },
            { t: 'l', pts: [[12.2, 11.0], [4.0, 8.4], [12.0, 14.0]], fill: '#394349', width: .9 },
            { t: 'l', pts: [[12.4, 13.0], [3.6, 12.2], [11.6, 16.0]], fill: '#394349', width: .9 },
            { t: 'l', pts: [[19.8, 11.0], [28.0, 8.4], [20.0, 14.0]], fill: '#394349', width: .9 },
            { t: 'l', pts: [[19.6, 13.0], [28.4, 12.2], [20.4, 16.0]], fill: '#394349', width: .9 },
            // The skull over the wing roots.
            { t: 'p', pts: [[13.2, 7.6], [18.8, 7.6], [20.0, 10.2], [19.0, 12.8], [17.7, 14.6], [17.0, 17.2], [15.0, 17.2], [14.3, 14.6], [13.0, 12.8], [12.0, 10.2]], fill: '#efe6d0' },
            { t: 'c', x: 14.0, y: 10.4, r: 1.5, fill: '#20262a' },
            { t: 'c', x: 18.0, y: 10.4, r: 1.5, fill: '#20262a' },
            { t: 'p', pts: [[15.4, 12.2], [16.6, 12.2], [16.0, 13.6]], fill: '#20262a' },
            { t: 'p', pts: [[14.3, 14.8], [17.7, 14.8], [17.1, 16.2], [14.9, 16.2]], fill: '#20262a' },
            // The lasgun under the skull.
            { t: 'p', pts: [[6.2, 20.8], [24.2, 20.8], [24.2, 22.9], [6.2, 22.9]], fill: '#394349' },
            { t: 'p', pts: [[23.8, 21.2], [28.6, 21.2], [28.6, 22.5], [23.8, 22.5]], fill: '#8e9aa0' },
            { t: 'p', pts: [[3.8, 20.4], [7.8, 20.4], [7.8, 24.0], [3.8, 24.0]], fill: '#6c5a3e' },
            { t: 'p', pts: [[13.0, 22.7], [17.0, 22.7], [16.2, 27.6], [13.8, 27.6]], fill: '#394349' },
            // Laurel arcs framing the crest.
            { t: 'l', pts: [[9.0, 18.2], [6.2, 21.0], [6.6, 25.0]], fill: '#9d8a5e', width: .8, alpha: .85 },
            { t: 'l', pts: [[23.0, 18.2], [25.8, 21.0], [25.4, 25.0]], fill: '#9d8a5e', width: .8, alpha: .85 },
        ],
    }),
    'faction.necron': () => ({
        color: '#9fe8c9',
        parts: [
            // The crown-crescent above the ring, with its curled ends.
            { t: 'p', pts: fsArcBand(16, 12.2, 7.4, 4.9, Math.PI * 1.06, Math.PI * 1.94, 22), fill: '#9fe8c9' },
            { t: 'c', x: 9.6, y: 9.8, r: 1.7, fill: '#9fe8c9' },
            { t: 'c', x: 22.4, y: 9.8, r: 1.7, fill: '#9fe8c9' },
            // The ring is an open circle on the planchet, not a solid disc.
            { t: 'c', x: 16, y: 14.6, r: 4.6, fill: 'none', ring: 2.3, stroke: '#9fe8c9' },
            { t: 'p', pts: [[6.8, 13.4], [25.2, 13.4], [25.2, 15.8], [6.8, 15.8]], fill: '#9fe8c9' },
            // The spine, the two splayed legs and the foot.
            { t: 'p', pts: [[14.8, 15.6], [17.2, 15.6], [17.2, 28.8], [14.8, 28.8]], fill: '#9fe8c9' },
            { t: 'p', pts: [[14.8, 19.4], [16.4, 19.4], [10.8, 28.6], [8.6, 28.6]], fill: '#9fe8c9' },
            { t: 'p', pts: [[15.6, 19.4], [17.2, 19.4], [23.4, 28.6], [21.2, 28.6]], fill: '#9fe8c9' },
        ],
    }),
    'faction.tyranid': () => ({
        color: '#efe6d0',
        parts: [
            // The purple hive-disc of the order card.
            { t: 'c', x: 16, y: 16, r: 14.6, fill: '#3a1a63', ring: 1.3, stroke: '#160b2b' },
            { t: 'c', x: 16, y: 16, r: 13.2, fill: 'none', ring: 1.0, stroke: '#6b46a0' },
            // The planchet's coiled serpent: a smooth bone C open at the top,
            // not a spiked star. The head sits at the upper left, the tail
            // curls in at the upper right.
            { t: 'p', pts: fsArcBand(16, 16.6, 10.6, 5.9, Math.PI * .62, Math.PI * 2.18, 28), fill: '#efe6d0' },
            { t: 'c', x: 13.4, y: 7.1, r: 5.2, fill: '#efe6d0' },
            { t: 'p', pts: [[11.8, 6.6], [4.4, 5.8], [6.8, 9.2], [3.6, 10.4], [10.4, 12.6], [12.2, 10.2]], fill: '#efe6d0' },
            { t: 'p', pts: [[5.4, 8.0], [10.2, 9.0], [6.6, 10.6]], fill: '#3a1a63' },
            { t: 'p', pts: [[5.2, 7.9], [6.4, 8.2], [5.9, 8.8]], fill: '#efe6d0' },
            { t: 'p', pts: [[6.9, 8.3], [8.1, 8.6], [7.6, 9.2]], fill: '#efe6d0' },
            { t: 'c', x: 9.9, y: 8.0, r: 1.05, fill: '#3a1a63' },
            // Square bites cut into the outer coil, as printed on the sheet.
            { t: 'c', x: 20.1, y: 23.8, r: 1.25, fill: '#3a1a63' },
            { t: 'c', x: 24.1, y: 21.0, r: 1.25, fill: '#3a1a63' },
            { t: 'c', x: 26.2, y: 16.9, r: 1.25, fill: '#3a1a63' },
            { t: 'c', x: 26.1, y: 12.7, r: 1.25, fill: '#3a1a63' },
            // The tail tip curling back into the disc.
            { t: 'c', x: 22.0, y: 8.4, r: 1.9, fill: '#efe6d0' },
            { t: 'c', x: 21.6, y: 8.4, r: .8, fill: '#3a1a63' },
        ],
    }),
    'faction.eldar': () => ({
        color: '#d9b45c',
        parts: [
            // The planchet's field: a blue disc with a gold rune. The rune is
            // the Aeldari glyph from the sheet — a broad top bar, two long legs
            // and the vertical spirit-stone diamond at its heart.
            { t: 'c', x: 16, y: 16, r: 14.6, fill: '#1b5d86', ring: 1.2, stroke: '#6e5a30' },
            // The crescent notch at the top of the blue field.
            { t: 'c', x: 16, y: 4.8, r: 3.3, fill: '#d9b45c' },
            { t: 'c', x: 16, y: 3.4, r: 3.3, fill: '#1b5d86' },
            { t: 'p', pts: [[7.2, 7.6], [24.8, 7.6], [24.8, 10.4], [7.2, 10.4]], fill: '#d9b45c' },
            { t: 'p', pts: [[11.4, 9.6], [14.8, 9.6], [10.0, 26.2], [6.6, 26.2]], fill: '#d9b45c' },
            { t: 'p', pts: [[17.2, 9.6], [20.6, 9.6], [25.4, 26.2], [22.0, 26.2]], fill: '#d9b45c' },
            { t: 'p', pts: [[8.8, 13.4], [23.2, 13.4], [23.2, 15.3], [8.8, 15.3]], fill: '#d9b45c' },
            // The upright diamond and its blue stone.
            { t: 'p', pts: [[16, 10.6], [18.8, 16.4], [16, 25.4], [13.2, 16.4]], fill: '#d9b45c' },
            { t: 'p', pts: [[16, 12.6], [17.5, 16.4], [16, 22.9], [14.5, 16.4]], fill: '#2a8fbf' },
            { t: 'p', pts: [[16, 14.0], [16.9, 16.4], [16, 20.2], [15.1, 16.4]], fill: '#8fd4e6' },
        ],
    }),
    'faction.chaos': () => {
        /** @type {any[]} */
        const parts = [
            // The eightfold star of Chaos on the iron ring from the planchet.
            { t: 'c', x: 16, y: 16, r: 15.1, fill: '#1b1714' },
            { t: 'c', x: 16, y: 16, r: 13.4, fill: '#c9a24a' },
            { t: 'c', x: 16, y: 16, r: 11.7, fill: '#c9a24a' },
        ];
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4 - Math.PI / 2, half = .23;
            const at = (r, off) => [16 + Math.cos(a + off) * r, 16 + Math.sin(a + off) * r];
            parts.push({ t: 'p', fill: '#1b1714', pts: [at(2.4, -.34), at(5.4, -.48), at(11.4, 0), at(5.4, .48), at(2.4, .34)] });
            parts.push({ t: 'c', x: 16 + Math.cos(a) * 13.9, y: 16 + Math.sin(a) * 13.9, r: .65, fill: '#7b1b20' });
        }
        parts.push(...fsCrestSkull(16, 16.4, 3.9, '#efe6d0', '#2a1210'));
        return { color: '#c9a24a', parts };
    },
    'faction.ork': () => ({
        color: '#b23a2c',
        parts: [
            // The black spiked sun.
            { t: 'p', pts: starPoints(14, 15.4, 10.6).map(p => [16 + p[0], 16 + p[1]]), fill: '#171310' },
            { t: 'c', x: 16, y: 16, r: 10.4, fill: '#a53226' },
            // The ork face.
            { t: 'p', pts: [[9.6, 11.0], [14.0, 10.2], [13.4, 12.8], [10.2, 13.4]], fill: '#2a1210' },
            { t: 'p', pts: [[22.4, 11.0], [18.0, 10.2], [18.6, 12.8], [21.8, 13.4]], fill: '#2a1210' },
            { t: 'p', pts: [[15.0, 12.2], [17.0, 12.2], [16.0, 15.4]], fill: '#2a1210' },
            { t: 'p', pts: [[11.2, 17.4], [20.8, 17.4], [19.4, 20.4], [12.6, 20.4]], fill: '#2a1210' },
            { t: 'p', pts: [[10.2, 16.2], [7.6, 21.0], [12.0, 19.8]], fill: '#efe6d0' },
            { t: 'p', pts: [[21.8, 16.2], [24.4, 21.0], [20.0, 19.8]], fill: '#efe6d0' },
            { t: 'p', pts: [[12.6, 17.8], [13.6, 17.8], [13.4, 19.4], [12.6, 19.4]], fill: '#efe6d0' },
            { t: 'p', pts: [[15.0, 17.8], [16.0, 17.8], [15.8, 19.4], [15.0, 19.4]], fill: '#efe6d0' },
            { t: 'p', pts: [[17.4, 17.8], [18.4, 17.8], [18.2, 19.4], [17.4, 19.4]], fill: '#efe6d0' },
            { t: 'p', pts: [[20.0, 6.4], [21.4, 8.0], [19.2, 8.4]], fill: '#2a1210' },
        ],
    }),
    'faction.space-marine': () => ({
        color: '#efe6d0',
        parts: [
            { t: 'c', x: 16, y: 16, r: 14.6, fill: '#1f5f92', ring: 1.2, stroke: '#6e5a30' },
            // The omega: a thick ring with the top opening closed by two square feet.
            { t: 'c', x: 16, y: 16, r: 10.3, fill: '#efe6d0' },
            { t: 'c', x: 16, y: 16, r: 6.7, fill: '#1f5f92' },
            { t: 'p', pts: [[13.3, 3.6], [18.7, 3.6], [18.7, 9.2], [13.3, 9.2]], fill: '#1f5f92' },
            { t: 'p', pts: [[7.8, 4.4], [12.4, 4.4], [12.4, 9.2], [7.8, 9.2]], fill: '#efe6d0' },
            { t: 'p', pts: [[19.6, 4.4], [24.2, 4.4], [24.2, 9.2], [19.6, 9.2]], fill: '#efe6d0' },
            { t: 'l', pts: [[18.7, 4.0], [18.7, 9.0]], fill: '#1f5f92', width: .7 },
            { t: 'l', pts: [[13.3, 4.0], [13.3, 9.0]], fill: '#1f5f92', width: .7 },
        ],
    }),
    'faction.tau': () => ({
        color: '#efe6d0',
        parts: [
            // The T'au sept mark is black on the planchet's bone disc: a ring
            // on a stem, not a white glyph on a black token.
            { t: 'c', x: 16, y: 16, r: 14.8, fill: '#efe6d0' },
            { t: 'c', x: 16, y: 16, r: 14.3, fill: 'none', ring: 1.2, stroke: '#171310' },
            { t: 'c', x: 16, y: 11.7, r: 8.5, fill: '#171310' },
            { t: 'c', x: 16, y: 11.7, r: 5.7, fill: '#efe6d0' },
            { t: 'p', pts: [[14.2, 11.7], [17.8, 11.7], [17.8, 28.6], [14.2, 28.6]], fill: '#171310' },
        ],
    }),
    'faction.inquisition': () => ({
        color: '#efe6d0',
        parts: [
            // The planchet crest: a green Inquisitorial "I" on bone wings and
            // a skull, not the red cross and scrolls of the earlier drawing.
            { t: 'c', x: 16, y: 16, r: 14.8, fill: '#1b2a22', ring: 1.3, stroke: '#8a7448' },
            { t: 'p', fill: '#efe6d0', pts: [[13.8, 12.0], [3.0, 7.8], [4.4, 10.8], [1.4, 12.2],
                [5.0, 14.8], [3.4, 17.0], [12.4, 17.6], [14.0, 14.2]] },
            { t: 'p', fill: '#efe6d0', pts: [[18.2, 12.0], [29.0, 7.8], [27.6, 10.8], [30.6, 12.2],
                [27.0, 14.8], [28.6, 17.0], [19.6, 17.6], [18.0, 14.2]] },
            { t: 'p', fill: '#1d6b3a', pts: [[14.1, 4.4], [17.9, 4.4], [17.9, 27.8], [14.1, 27.8]] },
            { t: 'p', fill: '#b9964c', pts: [[13.2, 3.4], [18.8, 3.4], [18.8, 6.2], [13.2, 6.2]] },
            { t: 'p', fill: '#b9964c', pts: [[13.2, 26.0], [18.8, 26.0], [18.8, 28.8], [13.2, 28.8]] },
            ...fsCrestSkull(16, 11.8, 3.1, '#efe6d0', '#1b2a22'),
        ],
    }),
    'faction.dark-eldar': () => ({
        color: '#7b1b20',
        parts: [
            { t: 'c', x: 16, y: 16, r: 14.6, fill: '#7b1b20', ring: 1.4, stroke: '#2a0d0e' },
            // The black four-bladed sigil of the planchet: an upright spike
            // between two long upper and two hooked lower blades.
            { t: 'p', fill: '#171310', pts: [[16, 2.6], [18.4, 13.4], [16, 18.8], [13.6, 13.4]] },
            { t: 'p', fill: '#171310', pts: [[14.6, 9.4], [2.4, 2.6], [5.8, 9.0], [10.6, 14.6]] },
            { t: 'p', fill: '#171310', pts: [[17.4, 9.4], [29.6, 2.6], [26.2, 9.0], [21.4, 14.6]] },
            { t: 'p', fill: '#171310', pts: [[12.2, 19.4], [3.0, 28.4], [8.0, 23.0], [14.2, 20.8]] },
            { t: 'p', fill: '#171310', pts: [[19.8, 19.4], [29.0, 28.4], [24.0, 23.0], [17.8, 20.8]] },
            { t: 'c', x: 16, y: 13.2, r: 1.5, fill: '#7b1b20' },
        ],
    }),
    'faction.sisters': () => ({
        color: '#d9b45c',
        parts: [
            { t: 'c', x: 16, y: 16, r: 14.6, fill: '#2a2320', ring: 1.3, stroke: '#6e5a30' },
            // The fleur-de-lis.
            { t: 'p', pts: [[16, 2.2], [19.2, 10.2], [16, 15.4], [12.8, 10.2]], fill: '#d9b45c' },
            { t: 'p', pts: [[12.6, 11.6], [5.4, 6.6], [2.8, 12.6], [9.8, 17.0]], fill: '#d9b45c' },
            { t: 'p', pts: [[19.4, 11.6], [26.6, 6.6], [29.2, 12.6], [22.2, 17.0]], fill: '#d9b45c' },
            { t: 'p', pts: [[9.2, 16.8], [22.8, 16.8], [21.2, 19.4], [10.8, 19.4]], fill: '#d9b45c' },
            // The skull at the heart of the fleur.
            { t: 'p', pts: [[13.4, 20.2], [18.6, 20.2], [19.4, 23.4], [18.0, 24.6], [17.6, 26.8], [16.0, 28.2], [14.4, 26.8], [14.0, 24.6], [12.6, 23.4]], fill: '#efe6d0' },
            { t: 'c', x: 14.5, y: 22.6, r: 1.05, fill: '#2a2320' },
            { t: 'c', x: 17.5, y: 22.6, r: 1.05, fill: '#2a2320' },
            { t: 'p', pts: [[15.6, 23.8], [16.4, 23.8], [16.0, 24.8]], fill: '#2a2320' },
            { t: 'l', pts: [[14.7, 25.6], [14.7, 27.0]], fill: '#2a2320', width: .6 },
            { t: 'l', pts: [[16.0, 25.6], [16.0, 27.2]], fill: '#2a2320', width: .6 },
            { t: 'l', pts: [[17.3, 25.6], [17.3, 27.0]], fill: '#2a2320', width: .6 },
        ],
    }),
    'faction.mechanicus': () => {
        /** @type {any[]} */
        const parts = [
            { t: 'c', x: 16, y: 16, r: 15.2, fill: '#2b3438' },
            { t: 'c', x: 16, y: 16, r: 11.6, fill: '#20262a' },
        ];
        // The cog ring alternates bone and steel teeth, as on the planchet.
        for (let i = 0; i < 10; i++) {
            const a = i * Math.PI / 5, half = .20;
            const r0 = 11.2, r1 = 15.2;
            parts.push({ t: 'p', fill: i % 2 ? '#d8cbb2' : '#5b6a72', pts: [
                [16 + Math.cos(a - half) * r0, 16 + Math.sin(a - half) * r0],
                [16 + Math.cos(a - half) * r1, 16 + Math.sin(a - half) * r1],
                [16 + Math.cos(a + half) * r1, 16 + Math.sin(a + half) * r1],
                [16 + Math.cos(a + half) * r0, 16 + Math.sin(a + half) * r0],
            ] });
        }
        parts.push({ t: 'p', pts: ringPolygon(16, 16, 11.6, 10.5, 20), fill: '#20262a' });
        // The skull: bone on the right, cybernetic on the left.
        parts.push({ t: 'c', x: 16, y: 16, r: 10.7, fill: '#d8cbb2' });
        parts.push({ t: 'p', pts: fsSemiDisc(16, 16, 10.7, Math.PI * .5, Math.PI * 1.5, 18).concat([[16, 16]]), fill: '#242a2e' });
        parts.push({ t: 'l', pts: [[10.8, 12.2], [16, 12.2]], fill: '#8d9aa0', width: .8 });
        parts.push({ t: 'l', pts: [[10.6, 14.6], [16, 14.6]], fill: '#8d9aa0', width: .8 });
        parts.push({ t: 'l', pts: [[10.8, 17.0], [16, 17.0]], fill: '#8d9aa0', width: .8 });
        parts.push({ t: 'l', pts: [[11.2, 19.4], [16, 19.4]], fill: '#8d9aa0', width: .8 });
        parts.push({ t: 'c', x: 13.2, y: 11.0, r: .9, fill: '#c0442f' });
        parts.push({ t: 'c', x: 20.0, y: 13.2, r: 2.1, fill: '#20262a' });
        parts.push({ t: 'p', pts: [[17.9, 16.2], [19.5, 16.2], [18.7, 18.4]], fill: '#20262a' });
        parts.push({ t: 'l', pts: [[18.1, 20.4], [18.1, 23.8]], fill: '#20262a', width: .8 });
        parts.push({ t: 'l', pts: [[19.7, 20.4], [19.7, 23.8]], fill: '#20262a', width: .8 });
        parts.push({ t: 'l', pts: [[21.3, 20.2], [21.3, 23.4]], fill: '#20262a', width: .8 });
        return { color: '#d8cbb2', parts };
    },
};

// --- the printed silhouettes of the units ---------------------------------
// A unit is not just a ground/ship marker in the interface. Every sheet has its
// own little badge: the faction blazon is a faint printed background, while the
// foreground silhouette names the kind of army (infantry, vehicle, Titan,
// monster, ship and so on). The badges are vectors too, so the same drawing is
// used by the DOM panels, the chips and canvas textures.
const FS_UNIT_ICON_GLYPHS = {
    'имперская-гвардия': {
        'гвардейцы': 'infantry', 'крейсеры': 'ship', 'огрины': 'brute',
        'танки-леман-русс': 'tank', 'линкоры': 'battleship', 'титаны': 'titan',
    },
    'некроны': {
        'воины': 'skeleton', 'крейсеры-жнец': 'reaper', 'бессмертные': 'skeleton-elite',
        'монолиты': 'monolith', 'корабли-гробницы': 'tomb', 'ктан': 'entity',
    },
    'тираниды': {
        'гаунты': 'swarm', 'пожиратели': 'monster-ship', 'воины': 'monster-warrior',
        'карнифексы': 'monster-carnifex', 'корабли-ульи': 'hive', 'био-титаны': 'monster-titan',
    },
    'эльдары': {
        'аспектные-воины': 'infantry', 'фрегаты-класса-хелебор': 'ship',
        'призрачные-стражи': 'wraith', 'гравитанки-сокол': 'falcon',
        'исследователи-пустоты': 'scanner', 'боевые-титаны-класса-варлок': 'titan',
    },
    'космодесант-хаоса': {
        'культисты': 'infantry', 'эсминцы-класса-иконоборец': 'ship',
        'космодесант-хаоса': 'elite', 'хелбруты': 'brute',
        'отвратительные-тяжелые-крейсеры': 'battleship', 'титаны-хаоса-класса-налетчик': 'titan',
    },
    'орки': {
        'бойзы': 'ork-infantry', 'атакующие-корабли-класса-натиск': 'ship',
        'нобзы': 'ork-brute', 'батлвагоны': 'tank', 'килл-круизеры': 'battleship',
        'гарганты': 'monster-titan',
    },
    'космодесант': {
        'скауты': 'infantry', 'ударные-крейсера': 'ship', 'космодесант': 'elite',
        'ленд-рейдеры': 'vehicle', 'боевые-баржи': 'battleship', 'титаны-класса-варлорд': 'titan',
    },
    'империя-тау': {
        'воины-огня': 'infantry', 'крейсеры-защитник': 'ship', 'бронекостюмы': 'elite',
        'танки-рыба-молот': 'tank', 'линкоры-хранитель': 'battleship',
        'бронекостюмы-превосходство': 'elite2',
    },
    'инквизиция': {
        'инквизиторские-штурмовики': 'infantry', 'инквизиторские-крейсеры': 'ship',
        'караул-смерти': 'elite', 'вилькирии': 'vehicle', 'черные-корабли': 'battleship',
        'рыцари-немезиды': 'titan',
    },
    'темные-эльдары': {
        'каббалиты-воины': 'infantry', 'крейсеры-пыток': 'ship', 'ведьмы': 'wraith',
        'опустошители': 'vehicle', 'гаснущие-солнца': 'battleship',
    },
    'сестры-битвы': {
        'сестры-ренетентии': 'infantry', 'легкие-крейсеры-непокорный': 'ship',
        'сестры-битвы': 'elite', 'танки-экзорцист': 'tank',
        'гранд-крейсеры-месть': 'battleship', 'живая-святая': 'entity',
    },
    'адептус-механикус': {
        'скитарии': 'infantry', 'крепкие-крейсеры': 'ship', 'катафроны': 'cog-titan',
        'онагры': 'vehicle', 'боевые-ковчеги': 'battleship', 'тяжелые-титаны': 'titan',
    },
};

// A definition can be supplied by a caller before FS_CATALOG is available (the
// icon file is deliberately loaded first). Keep that small registry as a
// fallback; normal calls resolve the printed definition from the catalogue.
const FS_UNIT_ICON_DEFS = new Map();

function fsUnitIconSpec(name) {
    const key = String(name || '').replace(/^unit\./, '');
    const registered = FS_UNIT_ICON_DEFS.get(name);
    if (registered) return registered;
    if (typeof FS_CATALOG === 'undefined' || !FS_CATALOG) return null;
    for (const faction of FS_CATALOG.factions) {
        const prefix = faction.id + '.';
        if (!key.startsWith(prefix)) continue;
        const unitId = key.slice(prefix.length);
        const def = FS_CATALOG.unit(faction.id, unitId);
        if (def) return { factionId: faction.id, unitId, def };
    }
    return null;
}

// Put a faint copy of the faction's printed blazon behind the unit silhouette.
// It is transformed as data, not embedded as another SVG: canvas and DOM use
// exactly the same parts and the icon remains sharp at every size.
function fsUnitCrestParts(factionId) {
    const key = FS_FACTION_SIGILS[factionId];
    const make = key && FS_SHAPES[key];
    if (!make) return [];
    const source = make();
    const k = 0.88;
    return (source.parts || []).map(part => {
        const out = Object.assign({}, part);
        if (part.pts) out.pts = part.pts.map(p => [16 + (p[0] - 16) * k, 16 + (p[1] - 16) * k]);
        if (part.x != null) out.x = 16 + (part.x - 16) * k;
        if (part.y != null) out.y = 16 + (part.y - 16) * k;
        if (part.r != null) out.r = part.r * k;
        if (part.width != null) out.width = part.width * k;
        if (part.ring != null) out.ring = part.ring * k;
        if (part.stroke != null) out.stroke = part.stroke * k;
        out.alpha = (part.alpha == null ? 1 : part.alpha) * 0.30;
        return out;
    });
}

// The foreground is intentionally a small set of readable tabletop silhouettes,
// not a collection of font glyphs or emoji. Aliases keep related units distinct
// without turning every badge into a different arbitrary drawing.
function fsUnitGlyphParts(kind) {
    const p = (pts, fill, alpha) => ({ t: 'p', pts, fill: fill || 'paper', alpha });
    const l = (pts, width, fill, alpha) => ({ t: 'l', pts, width: width || 2, fill: fill || 'paper', alpha });
    const c = (x, y, r, fill, alpha) => ({ t: 'c', x, y, r, fill: fill || 'paper', alpha });
    const ring = (x, y, r, width, fill) => ({ t: 'c', x, y, r, fill: 'none', ring: width || 1.5, stroke: fill || 'main', alpha: 1 });
    const infantry = elite => [
        c(16, 7.8, 3.1),
        p([[11.2, 12], [20.8, 12], [22.8, 20.5], [19.2, 24], [12.8, 24], [9.2, 20.5]]),
        l([[13.2, 23], [11.2, 28]], 2.4), l([[18.8, 23], [20.8, 28]], 2.4),
        l([[20, 14], [28, 11]], 2.2, 'main'),
        ...(elite ? [
            p([[8.8, 12.5], [12.2, 11.5], [13.2, 16], [9.4, 17]], 'main'),
            p([[23.2, 12.5], [19.8, 11.5], [18.8, 16], [22.6, 17]], 'main'),
            p([[16, 14], [17.2, 16.2], [19.4, 16.5], [17.8, 18.2], [18.2, 20.4], [16, 19.3], [13.8, 20.4], [14.2, 18.2], [12.6, 16.5], [14.8, 16.2]], 'main'),
        ] : []),
    ];
    const ship = heavy => [
        p([[16, 3.8], [22.8, 15.8], [28.2, 22.8], [16, 19.8], [3.8, 22.8], [9.2, 15.8]]),
        p([[9.2, 15.8], [3.8, 22.8], [12.8, 20.8]], 'main'),
        p([[22.8, 15.8], [28.2, 22.8], [19.2, 20.8]], 'main'),
        c(12.2, 21.8, 1.7, 'dark'), c(19.8, 21.8, 1.7, 'dark'),
        ...(heavy ? [
            p([[10, 11], [22, 11], [24, 16], [8, 16]], 'main'),
            c(11.2, 13.2, 1.5, 'paper'), c(20.8, 13.2, 1.5, 'paper'),
            l([[16, 8], [16, 18]], 1.4, 'dark'),
        ] : [p([[12.8, 12], [19.2, 12], [21, 17], [11, 17]], 'main')]),
    ];
    const titan = cog => [
        p([[11.2, 13], [14.2, 13], [13.2, 27], [9.2, 27]], 'paper'),
        p([[17.8, 13], [20.8, 13], [22.8, 27], [18.8, 27]], 'paper'),
        p([[10.2, 8], [21.8, 8], [24, 18], [20, 22], [12, 22], [8, 18]], 'paper'),
        c(16, 5.8, 2.8, 'paper'),
        l([[9.2, 11], [4.8, 20]], 3, 'main'), l([[22.8, 11], [27.2, 20]], 3, 'main'),
        l([[20, 13], [28, 9]], 2.2, 'main'),
        ...(cog ? [ring(16, 15.5, 5.2, 1.3, 'main'), c(16, 15.5, 2, 'dark')] : []),
    ];
    const monster = () => [
        p([[10, 12], [20, 10], [25, 16], [21, 23], [12, 24], [7, 18]]),
        c(20.8, 9.2, 3.2),
        l([[8, 15], [3, 11]], 2.4, 'main'), l([[8, 19], [3, 23]], 2.4, 'main'),
        l([[22, 20], [28, 25]], 2.4, 'main'), l([[18, 23], [20, 29]], 2.2, 'main'),
        p([[12, 11], [10, 5], [14, 9]], 'main'), p([[19, 10], [23, 4], [23, 11]], 'main'),
        c(21.5, 8.5, .8, 'dark'),
    ];
    const skeleton = elite => [
        c(16, 8, 4.2), p([[12.2, 11], [19.8, 11], [18.8, 15], [13.2, 15]], 'paper'),
        c(14.4, 7.8, 1, 'dark'), c(17.6, 7.8, 1, 'dark'),
        p([[14.8, 10], [17.2, 10], [16, 12]], 'dark'),
        l([[13, 15], [10, 23]], 2.2), l([[19, 15], [22, 23]], 2.2),
        l([[11, 17], [21, 17]], 1.4, 'main'), l([[10, 20], [22, 20]], 1.4, 'main'),
        l([[13, 22], [10, 28]], 2.2), l([[19, 22], [22, 28]], 2.2),
        ...(elite ? [p([[8, 13], [12, 11], [13, 16], [9, 17]], 'main'), p([[24, 13], [20, 11], [19, 16], [23, 17]], 'main')] : []),
    ];
    switch (kind) {
        case 'infantry': return infantry(false);
        case 'elite': return infantry(true);
        case 'elite2': return infantry(true).concat([ring(16, 16, 5.5, 1, 'main')]);
        case 'ork-infantry': return infantry(false).concat([
            p([[12.8, 9], [10.8, 12], [14, 11]], 'main'), p([[19.2, 9], [21.2, 12], [18, 11]], 'main'),
        ]);
        case 'brute': return [
            c(16, 7.5, 4), p([[9, 12], [23, 12], [26, 22], [20, 25], [12, 25], [6, 22]]),
            l([[9, 14], [3, 21]], 3.4, 'main'), l([[23, 14], [29, 21]], 3.4, 'main'),
            l([[12, 24], [10, 29]], 3), l([[20, 24], [22, 29]], 3),
            p([[12.5, 6], [10, 2], [15, 5]], 'main'), p([[19.5, 6], [22, 2], [17, 5]], 'main'),
            c(14.2, 7.2, .8, 'dark'), c(17.8, 7.2, .8, 'dark'),
        ];
        case 'ork-brute': return [
            c(16, 8, 4.4), p([[8, 13], [24, 13], [27, 23], [20, 26], [12, 26], [5, 23]]),
            l([[8, 15], [2, 20]], 4, 'main'), l([[24, 15], [30, 20]], 4, 'main'),
            l([[12, 25], [9, 30]], 3.2), l([[20, 25], [23, 30]], 3.2),
            p([[12, 7], [9, 2], [15, 5]], 'main'), p([[20, 7], [23, 2], [17, 5]], 'main'),
            c(14, 8, .9, 'dark'), c(18, 8, .9, 'dark'),
        ];
        case 'tank': return [
            p([[5, 19], [27, 19], [27, 27], [5, 27]], 'main'),
            p([[7, 13], [25, 13], [28, 20], [4, 20]]),
            p([[11, 9], [21, 9], [23, 15], [9, 15]], 'paper'),
            l([[20, 11], [29, 11]], 2.5, 'main'),
            c(10, 23, 2, 'dark'), c(16, 23, 2, 'dark'), c(22, 23, 2, 'dark'),
        ];
        case 'vehicle': return [
            p([[5, 16], [27, 16], [24, 24], [8, 24]]),
            p([[10, 10], [22, 10], [24, 17], [8, 17]], 'main'),
            l([[20, 12], [29, 12]], 2.4, 'paper'),
            c(10, 22, 2.2, 'dark'), c(22, 22, 2.2, 'dark'),
            l([[9, 24], [7, 29]], 2), l([[23, 24], [25, 29]], 2),
        ];
        case 'falcon': return [
            p([[5, 18], [16, 10], [27, 18], [16, 24]]),
            p([[16, 10], [5, 4], [9, 15]], 'main'), p([[16, 10], [27, 4], [23, 15]], 'main'),
            c(16, 17, 3, 'dark'), l([[16, 20], [16, 28]], 2, 'paper'),
        ];
        case 'titan': return titan(false);
        case 'cog-titan': return titan(true);
        case 'ship': return ship(false);
        case 'battleship': return ship(true);
        case 'reaper': return ship(false).concat([
            l([[25, 5], [29, 12], [25, 18]], 1.8, 'main'), l([[25, 5], [21, 11]], 1.8, 'main'),
        ]);
        case 'tomb': return ship(true).concat([
            ring(16, 9, 3.2, 1.2, 'main'), l([[16, 12], [16, 20]], 1.5, 'main'),
            l([[13, 15], [19, 15]], 1.5, 'main'),
        ]);
        case 'monster-ship': return ship(false).concat([
            l([[5, 8], [10, 13]], 2, 'main'), l([[27, 8], [22, 13]], 2, 'main'),
            p([[13, 7], [16, 2], [19, 7]], 'main'),
        ]);
        case 'hive': return ship(true).concat([
            p([[8, 8], [4, 3], [12, 6]], 'main'), p([[24, 8], [28, 3], [20, 6]], 'main'),
            c(16, 8, 2.2, 'dark'),
        ]);
        case 'scanner': return ship(false).concat([
            ring(16, 9, 4.5, 1.2, 'main'), l([[16, 9], [22, 4]], 1.4, 'main'), c(22, 4, 1, 'main'),
        ]);
        case 'monster': return monster();
        case 'monster-warrior': return monster().concat([
            // A warrior is the smaller, many-legged form; Carnifex keeps the
            // heavier claw and armour of its own printed silhouette.
            l([[10, 18], [4, 26]], 1.8, 'main'), l([[21, 19], [27, 27]], 1.8, 'main'),
        ]);
        case 'monster-carnifex': return monster().concat([
            p([[21, 14], [30, 11], [28, 20], [23, 22]], 'main'),
            p([[9, 13], [4, 9], [6, 17]], 'main'),
        ]);
        case 'monster-titan': return monster().concat([
            p([[10, 22], [13, 22], [11, 30], [8, 30]], 'main'), p([[19, 22], [22, 22], [24, 30], [21, 30]], 'main'),
        ]);
        case 'swarm': return [
            c(10, 10, 3), c(21, 9, 3), c(15, 18, 3.4), c(25, 20, 2.6), c(7, 22, 2.6),
            l([[8, 12], [5, 17]], 1.6, 'main'), l([[20, 11], [24, 15]], 1.6, 'main'),
            l([[13, 20], [10, 27]], 1.6, 'main'), l([[17, 20], [21, 27]], 1.6, 'main'),
        ];
        case 'skeleton': return skeleton(false);
        case 'skeleton-elite': return skeleton(true);
        case 'monolith': return [
            p([[11, 28], [13, 5], [19, 3], [22, 28]], 'paper'),
            p([[14, 8], [19, 7], [20, 22], [14, 23]], 'main'),
            ring(16.5, 14, 3.2, 1.1, 'paper'), l([[16.5, 17], [16.5, 23]], 1.4, 'paper'),
        ];
        case 'wraith': return [
            p([[16, 4], [23, 11], [25, 27], [19, 23], [16, 29], [13, 23], [7, 27], [9, 11]]),
            c(16, 10, 3.2, 'dark'), c(14.8, 9.5, .7, 'paper'), c(17.2, 9.5, .7, 'paper'),
            l([[9, 14], [3, 20]], 2.2, 'main'), l([[23, 14], [29, 20]], 2.2, 'main'),
        ];
        case 'entity': return [
            ring(16, 15, 11, 1.4, 'main'), c(16, 8, 3), p([[11, 12], [21, 12], [23, 25], [9, 25]]),
            l([[11, 14], [5, 21]], 2, 'paper'), l([[21, 14], [27, 21]], 2, 'paper'),
            c(14.8, 7.8, .7, 'dark'), c(17.2, 7.8, .7, 'dark'),
        ];
        case 'cog': return [
            p(ringPolygon(16, 16, 14, 10, 8), 'main'), c(16, 16, 8, 'dark'),
            c(16, 14, 4), p([[12, 17], [20, 17], [19, 25], [13, 25]], 'paper'),
            c(14.5, 13.5, .8, 'dark'), c(17.5, 13.5, .8, 'dark'),
        ];
        default: return infantry(false);
    }
}

// The painted portraits of the units, rendered from the models themselves by
// tools/fs-unit-icons.mjs: lit and shaded like the unit icons of strategy
// games, transparent PNGs listed in FSUnitIconData.js. They are loaded once,
// in the background; the DOM shows them through CSS backgrounds and the
// canvas painters draw them the moment they are ready.
const FS_UNIT_PORTRAITS = (() => {
    /** @type {Record<string, {img: any, ready: boolean}>} */
    const reg = {};
    if (typeof Image === 'undefined' || typeof FS_UNIT_ICON_DATA === 'undefined' || !FS_UNIT_ICON_DATA) return reg;
    for (const key of Object.keys(FS_UNIT_ICON_DATA)) {
        const entry = FS_UNIT_ICON_DATA[key];
        if (!entry || !entry.img) continue;
        const img = new Image();
        const rec = { img, ready: false };
        try { img.decoding = 'async'; } catch (e) { /* older canvas */ }
        img.onload = () => { rec.ready = true; };
        img.src = entry.img;
        reg[key] = rec;
    }
    return reg;
})();

// The portrait record of one unit icon name, if the unit has one.
function fsUnitPortrait(name) {
    const spec = fsUnitIconSpec(name);
    if (!spec) return null;
    return FS_UNIT_PORTRAITS[spec.factionId + '/' + spec.unitId] || null;
}

// The image path of one unit's portrait, or '' when it has none.
function fsUnitPortraitPath(name) {
    const spec = fsUnitIconSpec(name);
    if (!spec || typeof FS_UNIT_ICON_DATA === 'undefined' || !FS_UNIT_ICON_DATA) return '';
    const entry = FS_UNIT_ICON_DATA[spec.factionId + '/' + spec.unitId];
    return (entry && entry.img) || '';
}

// The tier frame baked into the unit's portrait. The tuning base is the
// authority (the generator writes the shape it masked with); the tier
// derivation only stands in when the base has no entry.
function fsUnitFrame(name) {
    const spec = fsUnitIconSpec(name);
    if (!spec) return '';
    const key = spec.factionId + '/' + spec.unitId;
    const base = (typeof FS_ICON_TUNING_BASE !== 'undefined' && FS_ICON_TUNING_BASE) || {};
    if (base[key] && base[key].shape) return base[key].shape;
    const faction = typeof FS_CATALOG !== 'undefined' && FS_CATALOG ? FS_CATALOG.faction(spec.factionId) : null;
    const def = spec.def || (faction && faction.units.find(u => u.id === spec.unitId));
    if (!def) return '';
    if (def.type === 'ship') return def.kl >= 3 ? 'tri-down' : def.kl === 2 ? 'pent' : def.kl === 0 ? 'trap' : 'tri-up';
    return def.kl >= 3 ? 'cross' : def.kl === 2 ? 'hexagon' : def.kl === 1 ? 'square' : 'circle';
}

// A structure icon name ('struct.city' and kin): one painted portrait per
// kind, the same model for every faction (FSView.STRUCTURE_MODELS).
function fsStructType(name) {
    const m = /^struct\.([a-z]+)$/.exec(String(name || ''));
    return m && typeof FS_UNIT_ICON_DATA !== 'undefined' && FS_UNIT_ICON_DATA['structure/' + m[1]] ? m[1] : '';
}

function fsStructPortraitPath(name) {
    const type = fsStructType(name);
    if (!type) return '';
    const entry = FS_UNIT_ICON_DATA['structure/' + type];
    return (entry && entry.img) || '';
}

function fsStructShape(name) {
    const type = fsStructType(name);
    if (!type) return null;
    const entry = FS_UNIT_ICON_DATA['structure/' + type];
    return {
        color: '#d8b873',
        parts: [
            { t: 'c', x: 16, y: 16, r: 15.2, fill: '#0b1117', alpha: .94 },
            { t: 'c', x: 16, y: 16, r: 14.7, fill: 'none', ring: 1.25, stroke: 'main' },
        ],
        model: { src: entry.src, img: entry.img, frame: entry.frame || '' },
    };
}

// The dark badge under every unit icon: the plate the portrait lies on, or
// the frame of the hand-drawn glyph for a unit without a readable model.
function fsUnitBadgeParts(spec) {
    return [
        { t: 'c', x: 16, y: 16, r: 15.2, fill: '#0b1117', alpha: .94 },
        ...fsUnitCrestParts(spec.factionId),
        { t: 'c', x: 16, y: 16, r: 11.4, fill: '#0b1117', alpha: .68 },
        { t: 'c', x: 16, y: 16, r: 14.7, fill: 'none', ring: 1.25, stroke: 'main' },
    ];
}

function fsUnitShape(name) {
    const spec = fsUnitIconSpec(name);
    if (!spec) return null;
    const faction = typeof FS_CATALOG !== 'undefined' && FS_CATALOG ? FS_CATALOG.faction(spec.factionId) : null;
    const def = spec.def || (faction && faction.units.find(u => u.id === spec.unitId));
    const color = (faction && faction.color) || '#d8b873';
    const kind = (FS_UNIT_ICON_GLYPHS[spec.factionId] || {})[spec.unitId]
        || (def && def.type === 'ship' ? 'ship' : 'infantry');
    // The vector shape keeps the hand-drawn glyph: it is the fallback for
    // svg(), and what a canvas shows while the portrait image is loading.
    // The portrait itself is shown by url() (CSS backgrounds) and canvas().
    const shape = {
        color,
        parts: fsUnitBadgeParts(spec).concat(fsUnitGlyphParts(kind)),
    };
    const entry = typeof FS_UNIT_ICON_DATA !== 'undefined' && FS_UNIT_ICON_DATA
        ? FS_UNIT_ICON_DATA[spec.factionId + '/' + spec.unitId] : null;
    if (entry) shape.model = { src: entry.src, img: entry.img, frame: fsUnitFrame(name) };
    return shape;
}

// The id of a faction in the data → the key of its blazon.
const FS_FACTION_SIGILS = {
    'имперская-гвардия': 'faction.guard',
    'некроны': 'faction.necron',
    'тираниды': 'faction.tyranid',
    'эльдары': 'faction.eldar',
    'космодесант-хаоса': 'faction.chaos',
    'орки': 'faction.ork',
    'космодесант': 'faction.space-marine',
    'империя-тау': 'faction.tau',
    'инквизиция': 'faction.inquisition',
    'темные-эльдары': 'faction.dark-eldar',
    'сестры-битвы': 'faction.sisters',
    'адептус-механикус': 'faction.mechanicus',
};

function shade(hex, k) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '#888888'));
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * k))));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}

// A flat blazon of the combat kind: the bolter, the shield or the eagle,
// drawn large in the 32×32 box so it stays readable at any icon size.
function cubeShape(kind) {
    const color = FS_ICON_COLOR[kind] || FS_ICON_COLOR.any;
    return { color, parts: glyphParts(kind, 16, 16, 12.5, 'main') };
}

// The same blazon enclosed in a square: the face of a combat die. The frame is
// drawn as four strokes, so it keeps the blazon's colour instead of turning
// into a dark outline; the faint fill inside makes it read as a solid face.
function framedCubeShape(kind) {
    const color = FS_ICON_COLOR[kind] || FS_ICON_COLOR.any;
    return {
        color,
        parts: [
            { t: 'p', pts: [[4.2, 4.2], [27.8, 4.2], [27.8, 27.8], [4.2, 27.8]], fill: 'main', alpha: 0.13 },
            { t: 'l', pts: [[4.2, 4.2], [27.8, 4.2], [27.8, 27.8], [4.2, 27.8], [4.2, 4.2]], width: 2.4 },
            ...glyphParts(kind, 16, 16, 7.4, 'main'),
        ],
    };
}

// The same blazon enclosed in a circle: the combat token of the game.
function tokenShape(kind) {
    const color = FS_ICON_COLOR[kind] || FS_ICON_COLOR.any;
    return {
        color,
        parts: [
            { t: 'c', x: 16, y: 16, r: 13.5, fill: 'none', ring: 3, stroke: 'main' },
            { t: 'c', x: 16, y: 16, r: 10.5, fill: 'main', alpha: 0.16 },
            ...glyphParts(kind, 16, 16, 7.6, 'main'),
        ],
    };
}

function glyphParts(kind, cx, cy, r, fill, alpha) {
    const g = FS_GLYPH[kind] || FS_GLYPH.any;
    const out = [];
    for (const poly of g.polys || []) out.push({ t: 'p', pts: iconMap(poly, cx, cy, r), fill, alpha });
    for (const line of g.lines || []) out.push({ t: 'l', pts: iconMap(line, cx, cy, r), width: r * (g.width || 0.28), fill, alpha });
    for (const dot of g.dots || []) out.push({ t: 'c', x: cx + dot[0] * r, y: cy + dot[1] * r, r: dot[2] * r, fill: dot[3] || 'main', alpha });
    return out;
}

// A ring with square teeth: the objective token of the board.
function ringPolygon(cx, cy, outer, inner, teeth) {
    const pts = [];
    const step = Math.PI * 2 / teeth;
    for (let i = 0; i < teeth; i++) {
        const a = i * step;
        const r = i % 2 ? inner : outer;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
        pts.push([cx + Math.cos(a + step * 0.5) * inner, cy + Math.sin(a + step * 0.5) * inner]);
    }
    return pts;
}

const FSIcons = {
    color: FS_ICON_COLOR,
    shape(name) {
        const make = FS_SHAPES[name] || (/^unit\./.test(String(name || '')) ? () => fsUnitShape(name) : null)
            || (/^struct\./.test(String(name || '')) ? () => fsStructShape(name) : null);
        if (!make) return null;
        const s = make();
        if (!s) return null;
        s.parts = s.parts || [];
        return s;
    },

    /** The blazon of a faction by its data id, with the guard's eagle as fallback. */
    factionSigil(factionId) {
        return FS_FACTION_SIGILS[factionId] || 'faction.guard';
    },

    /** A thematic printed badge for one unit of a faction. */
    unitIcon(factionId, unitId, def) {
        const name = 'unit.' + factionId + '.' + unitId;
        const printed = def || (typeof FS_CATALOG !== 'undefined' && FS_CATALOG
            ? FS_CATALOG.unit(factionId, unitId) : null);
        if (!printed && !FS_UNIT_ICON_DEFS.has(name)) {
            return printed && printed.type === 'ship' ? 'mark.ship' : 'mark.ground';
        }
        FS_UNIT_ICON_DEFS.set(name, { factionId, unitId, def: printed });
        return name;
    },

    resolve(part, base, opts) {
        const fill = part.fill || 'main';
        if (fill === 'none') return 'none';
        if (fill === 'main') return (opts && opts.color) || base;
        if (fill === 'light') return shade((opts && opts.color) || base, 1.28);
        if (fill === 'dark') return shade((opts && opts.color) || base, 0.66);
        if (fill === 'ink') return FS_ICON_COLOR.ink;
        if (fill === 'paper') return FS_ICON_COLOR.paper;
        return fill;
    },

    // Paint a shape in the canvas, centred on (cx, cy).
    // opts.outline — a dark silhouette painted under the colour, in eight small
    // offsets: a thin black rim around the icon, never a repaint of it.
    canvas(ctx, name, cx, cy, size, opts) {
        const shape = this.shape(name);
        if (!shape || !ctx) return false;
        // A unit icon with a painted portrait shows the portrait, not the
        // glyph: the dark badge first, then the lit miniature on top.
        const portrait = /^unit\./.test(String(name || '')) ? fsUnitPortrait(name) : null;
        const k = size / 32;
        ctx.save();
        ctx.translate(cx - size / 2, cy - size / 2);
        ctx.scale(k, k);
        // A faction crest is a printed, multi-colour badge with its own dark
        // rim and disc. The generic mono silhouette would draw a black halo
        // around every little part, so these shapes opt out of it.
        const outline = opts && opts.outline && !/^faction\./.test(String(name || '')) ? opts.outline : null;
        const paint = (shiftX, shiftY, mono) => {
            ctx.save();
            ctx.translate(shiftX, shiftY);
            for (const part of shape.parts) {
                // A stroke-only part keeps its opening: the rim widens the
                // stroke instead of introducing a fill of its own.
                const strokeOnly = part.fill === 'none';
                const color = mono ? (strokeOnly ? 'none' : mono) : this.resolve(part, shape.color, opts);
                ctx.globalAlpha = part.alpha == null ? 1 : part.alpha;
                if (part.t === 'p') {
                    ctx.beginPath();
                    part.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
                    ctx.closePath();
                    if (color !== 'none') { ctx.fillStyle = color; ctx.fill(); }
                    if (mono && part.stroke) {
                        ctx.lineWidth = part.stroke + 2.2;
                        ctx.strokeStyle = mono;
                        ctx.stroke();
                    } else if (!mono && part.stroke) {
                        ctx.lineWidth = part.stroke;
                        ctx.strokeStyle = this.resolve({ fill: 'dark' }, shape.color, opts);
                        ctx.stroke();
                    }
                } else if (part.t === 'l') {
                    ctx.beginPath();
                    part.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
                    ctx.lineWidth = (part.width || 2) + (mono ? 1.6 : 0);
                    ctx.lineCap = 'round';
                    ctx.lineJoin = 'round';
                    ctx.strokeStyle = mono ? mono : (color === 'none' ? FS_ICON_COLOR.ink : color);
                    ctx.stroke();
                } else if (part.t === 'c') {
                    ctx.beginPath();
                    ctx.arc(part.x, part.y, strokeOnly ? part.r : part.r + (mono ? .9 : 0), 0, Math.PI * 2);
                    if (color !== 'none') { ctx.fillStyle = color; ctx.fill(); }
                    if (mono ? part.ring : part.ring) {
                        ctx.lineWidth = mono ? part.ring + 2.2 : part.ring;
                        ctx.strokeStyle = mono ? mono : this.resolve({ fill: part.stroke || 'dark' }, shape.color, opts);
                        ctx.stroke();
                    }
                }
            }
            ctx.restore();
        };
        if (outline) {
            const rim = typeof outline === 'string' ? outline : '#0d0d0d';
            for (const [dx, dy] of [[-1.15, 0], [1.15, 0], [0, -1.15], [0, 1.15], [-.85, -.85], [.85, -.85], [-.85, .85], [.85, .85]]) {
                paint(dx, dy, rim);
            }
        }
        paint(0, 0, null);
        if (portrait && portrait.ready) {
            // The glyph is already on the badge; the painted portrait of the
            // unit lies over it and replaces it whole.
            const k2 = size / 32;
            ctx.save();
            ctx.translate(cx - size / 2, cy - size / 2);
            ctx.scale(k2, k2);
            try { ctx.drawImage(portrait.img, 3.5, 3.5, 25, 25); } catch (e) { /* not ready */ }
            ctx.restore();
        }
        ctx.restore();
        return true;
    },

    // The same shape as inline SVG: the panels never need a canvas for an icon.
    svg(name, opts) {
        const shape = this.shape(name);
        if (!shape) return '';
        const size = (opts && opts.size) || 32;
        const parts = shape.parts.map(part => {
            const color = this.resolve(part, shape.color, opts);
            const alpha = part.alpha == null ? '' : ' opacity="' + part.alpha + '"';
            if (part.t === 'p') {
                const pts = part.pts.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' ');
                const fill = color === 'none' ? 'none' : color;
                const stroke = part.stroke ? ' stroke="' + this.resolve({ fill: 'dark' }, shape.color, opts) + '" stroke-width="' + part.stroke + '"' : '';
                return '<polygon points="' + pts + '" fill="' + fill + '"' + stroke + alpha + '/>';
            }
            if (part.t === 'l') {
                const d = part.pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join(' ');
                return '<path d="' + d + '" fill="none" stroke="' + (color === 'none' ? FS_ICON_COLOR.ink : color)
                    + '" stroke-width="' + (part.width || 2) + '" stroke-linecap="round" stroke-linejoin="round"' + alpha + '/>';
            }
            const stroke = part.ring ? ' stroke="' + this.resolve({ fill: part.stroke || 'dark' }, shape.color, opts) + '" stroke-width="' + part.ring + '"' : '';
            return '<circle cx="' + part.x.toFixed(2) + '" cy="' + part.y.toFixed(2) + '" r="' + part.r.toFixed(2)
                + '" fill="' + (color === 'none' ? 'none' : color) + '"' + stroke + alpha + '/>';
        }).join('');
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="' + size + '" height="' + size + '">'
            + parts + '</svg>';
    },

    // The icon as a CSS background: a span of any size shows it without a font.
    // A unit icon with a painted portrait is that portrait — a real image of
    // the miniature, the way strategy games show their units.
    url(name, opts) {
        const img = /^unit\./.test(String(name || '')) ? fsUnitPortraitPath(name)
            : /^struct\./.test(String(name || '')) ? fsStructPortraitPath(name) : '';
        if (img) return 'url("' + img + '")';
        const svg = this.svg(name, opts);
        if (!svg) return 'none';
        return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
    },

    // Does this icon show a painted portrait (and want the dark badge under it)?
    hasPortrait(name) {
        return !!(/^unit\./.test(String(name || '')) && fsUnitPortraitPath(name))
            || !!(/^struct\./.test(String(name || '')) && fsStructPortraitPath(name));
    },

    // The icon name of a structure kind (city/factory/bastion), or the
    // generic damage mark when the kind has no painted portrait.
    structureIcon(type) {
        return fsStructType('struct.' + type) ? 'struct.' + type : 'mark.damage';
    },

    // The tier frame baked into the portrait — what the DOM clip must keep,
    // or every portrait rounds back into a disc whatever its tier.
    portraitShape(name) {
        if (/^unit\./.test(String(name || ''))) return fsUnitFrame(name);
        if (/^struct\./.test(String(name || ''))) {
            const type = fsStructType(name);
            const entry = type && FS_UNIT_ICON_DATA['structure/' + type];
            return (entry && entry.frame) || '';
        }
        return '';
    },

    // The icons a hand of cards may need: the cubes, the tokens and the dice.
    fromCardWord(word) {
        const w = String(word || '').toLowerCase().replace(/\s+/g, ' ').trim();
        if (!w) return null;
        if (w === '?') return 'cube.any';
        const kind = /^att/.test(w) ? 'att' : /^def/.test(w) ? 'def' : /^morale/.test(w) ? 'morale' : 'any';
        const token = /token/.test(w);
        if (token) return 'token.' + kind;
        // A word without a wrapper («att. icon») is the bare sign; «att. cube»
        // is the square-framed die face and «att. token» the round token.
        return (/cube/.test(w) ? 'cube.' : 'icon.') + kind;
    },

    // --- the rich text of the cards -------------------------------------------
    // «*курсив*», «**жирный**», «`att. cube`» — the markup is turned into runs, and
    // the run of an icon is drawn as a cube, never as a word.
    runs(text) {
        const src = String(text == null ? '' : text);
        const blocks = [];
        let line = [];
        let buf = '';
        const flush = () => { if (buf) { line.push({ t: 'text', v: buf }); buf = ''; } };
        const endLine = () => { flush(); blocks.push(line); line = []; };
        let i = 0;
        while (i < src.length) {
            const ch = src[i];
            if (ch === '`') {
                const j = src.indexOf('`', i + 1);
                if (j > i) { flush(); line.push({ t: 'icon', name: src.slice(i + 1, j).trim() }); i = j + 1; continue; }
            }
            if (ch === '*' && src[i + 1] === '*') {
                const j = src.indexOf('**', i + 2);
                if (j > i) { flush(); line.push({ t: 'text', v: src.slice(i + 2, j), bold: true }); i = j + 2; continue; }
            }
            if (ch === '*') {
                const j = src.indexOf('*', i + 1);
                // One asterisk pair on a card is the required-units prefix —
                // it is always printed bold italic («Гвардеец/Крейсер:»).
                if (j > i) { flush(); line.push({ t: 'text', v: src.slice(i + 1, j), bold: true, italic: true }); i = j + 1; continue; }
            }
            if (ch === '\n') { endLine(); i++; continue; }
            buf += ch; i++;
        }
        endLine();
        // Empty lines of the end are dropped: the card has no blank tail.
        while (blocks.length && !blocks[blocks.length - 1].length) blocks.pop();
        return blocks;
    },

    font(size, run) {
        const italic = run && run.italic ? 'italic ' : '';
        const weight = run && run.bold ? '700' : '400';
        return italic + weight + ' ' + Math.round(size) + 'px "PT Serif", "PT Sans", "Segoe UI", Georgia, serif';
    },

    // Draw the rich text into a box. Icons are drawn inside the text flow, so the
    // words «2 куба морали» never appear on a card — two cubes do.
    drawRich(ctx, text, x, y, width, opts) {
        const o = opts || {};
        const size = o.size || 20;
        const color = o.color || '#2a241d';
        const lineH = Math.round(size * (o.line || 1.3));
        const box = Math.round(size * 1.16);
        const blocks = o.blocks || this.runs(text);
        let cy = y;
        for (const block of blocks) {
            const items = [];
            for (const run of block) {
                if (run.t === 'icon') {
                    items.push({ icon: FSIcons.fromCardWord(run.name) || 'cube.any', w: box + Math.round(size * 0.16), box });
                    continue;
                }
                ctx.font = this.font(size, run);
                for (const word of String(run.v).split(/(\s+)/)) {
                    if (!word) continue;
                    items.push({ text: word, w: ctx.measureText(word).width, bold: run.bold, italic: run.italic });
                }
            }
            let cx = x;
            for (const it of items) {
                const w = it.icon ? it.w : it.w;
                if (cx + w > x + width && cx > x + 0.5 && !/^\s*$/.test(it.text || '')) { cx = x; cy += lineH; }
                if (it.icon) {
                    this.canvas(ctx, it.icon, cx + it.box / 2, cy + lineH * 0.52, it.box, o.iconColor ? { color: o.iconColor } : null);
                } else {
                    ctx.font = this.font(size, it);
                    ctx.fillStyle = it.bold ? (o.boldColor || '#120f0b') : color;
                    ctx.textBaseline = 'alphabetic';
                    ctx.fillText(it.text, cx, cy + size * 0.98);
                }
                cx += w;
            }
            cy += lineH;
        }
        return cy;
    },

    roundRect(ctx, x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.lineTo(x + w - rr, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
        ctx.lineTo(x + w, y + h - rr);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        ctx.lineTo(x + rr, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
        ctx.lineTo(x, y + rr);
        ctx.quadraticCurveTo(x, y, x + rr, y);
        ctx.closePath();
    },

    // --- the face of a combat card --------------------------------------------
    // Everything the card says is on the card: its name, its cubes, its text — with
    // real italics and real bold, and the cubes drawn as cubes.
    cardFace(ctx, W, H, card, opts) {
        const o = opts || {};
        const accent = o.color || '#8a6a3a';
        const pad = Math.round(W * 0.075);
        ctx.clearRect(0, 0, W, H);
        // The parchment of the card.
        const bg = ctx.createLinearGradient(0, 0, W, H);
        bg.addColorStop(0, '#efe4c8');
        bg.addColorStop(0.55, '#e6d9b9');
        bg.addColorStop(1, '#cdbf9d');
        ctx.fillStyle = bg;
        this.roundRect(ctx, 0, 0, W, H, Math.round(W * 0.045));
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = Math.max(2, Math.round(W * 0.014));
        this.roundRect(ctx, W * 0.022, H * 0.016, W * 0.956, H * 0.968, Math.round(W * 0.035));
        ctx.stroke();
        // The bar of the name.
        ctx.fillStyle = accent;
        this.roundRect(ctx, W * 0.022, H * 0.016, W * 0.956, H * 0.135, Math.round(W * 0.035));
        ctx.fill();
        ctx.fillStyle = '#f7efd9';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const nameSize = Math.round(W * (String(card.name || '').length > 16 ? 0.098 : 0.122));
        ctx.font = '700 ' + nameSize + 'px "PT Serif", "PT Sans", "Segoe UI", Georgia, serif';
        ctx.fillText(String(card.name || ''), W / 2, H * 0.016 + H * 0.0675);
        ctx.textAlign = 'left';
        // The cubes of the card: one icon per point, a small number when there are many.
        const icons = card.icons || {};
        const cy = H * 0.205;
        let cx = pad;
        const cube = Math.round(W * 0.105);
        for (const kind of ['att', 'def', 'morale']) {
            const n = Number(icons[kind] || 0);
            if (!n) continue;
            for (let i = 0; i < Math.min(n, 3); i++) {
                this.canvas(ctx, 'cube.' + kind, cx + cube / 2, cy, cube);
                cx += cube * 0.86;
            }
            if (n > 3) {
                ctx.fillStyle = '#2a241d';
                ctx.font = '700 ' + Math.round(W * 0.062) + 'px "PT Sans", "Segoe UI", sans-serif';
                ctx.textBaseline = 'middle';
                ctx.fillText(String(n), cx, cy);
                cx += W * 0.06;
            }
            cx += W * 0.03;
        }
        // The text of the card, in two parts: the general rule and the unit rule.
        const size = Math.round(W * 0.072);
        let y = H * 0.255;
        y = this.drawRich(ctx, card.general || '', pad, y, W - pad * 2, { size, color: '#241f18', boldColor: '#120f0b' });
        if (card.unit) {
            ctx.strokeStyle = 'rgba(60, 48, 30, .45)';
            ctx.lineWidth = Math.max(1, Math.round(W * 0.006));
            ctx.beginPath();
            ctx.moveTo(pad, y + size * 0.25);
            ctx.lineTo(W - pad, y + size * 0.25);
            ctx.stroke();
            y = this.drawRich(ctx, card.unit, pad, y + size * 0.65, W - pad * 2, { size, color: '#33291d', boldColor: '#120f0b' });
        }
        // The bottom line: the file of the card, not a paragraph of rules.
        ctx.fillStyle = 'rgba(40, 32, 20, .62)';
        ctx.font = '400 ' + Math.round(W * 0.052) + 'px "PT Sans", "Segoe UI", sans-serif';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(card.upgrade ? 'Улучшение' : 'Боевая карта', pad, H - pad * 0.72);
        if (o.faction) {
            ctx.textAlign = 'right';
            ctx.fillText(o.faction, W - pad, H - pad * 0.72);
            ctx.textAlign = 'left';
        }
        return ctx;
    },

    // The closed back of a card: the blazon of the faction on a dark field.
    cardBack(ctx, W, H, color) {
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = '#191b22';
        this.roundRect(ctx, 0, 0, W, H, Math.round(W * 0.045));
        ctx.fill();
        ctx.strokeStyle = color || '#8a6a3a';
        ctx.lineWidth = Math.max(2, Math.round(W * 0.014));
        this.roundRect(ctx, W * 0.03, H * 0.022, W * 0.94, H * 0.956, Math.round(W * 0.032));
        ctx.stroke();
        const size = Math.round(W * 0.42);
        this.canvas(ctx, 'mark.objective', W / 2, H / 2, size, { color: color || '#c8a24a' });
        return ctx;
    },
};
