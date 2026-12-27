// EUIcons.js — every game symbol drawn as a vector, never an emoji and never a letter.
//
// The transcription writes symbols as words in square brackets ("[Ducats]",
// "[Unrest]"); data/icons.json maps each printed name to a canonical id, and this
// file is the only place that knows what an id LOOKS like. One drawing per id
// paints the map, the card face and the panel, so a coin is the same coin
// everywhere and stays sharp at any zoom.
//
// Shape: a 24x24 box; parts are filled paths ('p'), stroked lines ('l') or dots
// ('c'). Colors come from ICON_COLOR unless a part names its own ('fill'/'line').
/** @satisfies {Record<string, any>} */
const EUIcons = {
    BOX: 24,
    COLOR: {
        ink: '#2a2118', paper: '#efe4c8', gold: '#c9a227', steel: '#4a5a6a',
        blood: '#b5452f', moss: '#4a7a5a', plum: '#7a5a8a', sky: '#4a7a9a',
        rust: '#a86b3c',
    },

    /** Canonical ids in the order of data/icons.json (filled by EUIcons.setIds). */
    ids: [],

    /**
     * Ids that have a drawing here. Anything else still gets a readable glyph:
     * a paper chip with the icon's initial — a gap is visible, not silent.
     */
    SHAPES: {
        // --- money, power, the tracks -------------------------------------
        ducats: () => ({ color: 'gold', parts: [
            { t: 'c', x: 12, y: 12, r: 8.2, fill: 'gold' },
            { t: 'c', x: 12, y: 12, r: 6.2, fill: 'paper' },
            { t: 'l', x1: 9.4, y1: 9.4, x2: 14.6, y2: 14.6, w: 1.6, line: 'gold' },
            { t: 'l', x1: 14.6, y1: 9.4, x2: 9.4, y2: 14.6, w: 1.6, line: 'gold' },
        ] }),
        'monarch-power': () => ({ color: 'steel', parts: [{ t: 'c', x: 12, y: 12, r: 7.6, fill: 'steel' },
            { t: 'c', x: 12, y: 12, r: 3.4, fill: 'paper' }] }),
        'admin-power': () => cube('plum'),
        'dip-power': () => cube('moss'),
        'mil-power': () => cube('blood'),
        cube: () => cube('steel'),
        prestige: () => ({ color: 'gold', parts: [star(12, 12, 8.6, 3.8, 'gold')] }),
        stability: () => ({ color: 'moss', parts: [
            { t: 'p', pts: [[12, 2.6], [21, 19.4], [3, 19.4]], fill: 'moss' },
            { t: 'c', x: 12, y: 14.6, r: 2.2, fill: 'paper' },
        ] }),
        manpower: () => ({ color: 'rust', parts: [
            { t: 'c', x: 12, y: 7.4, r: 3.4, fill: 'rust' },
            { t: 'p', pts: [[5, 21], [7.4, 12.6], [16.6, 12.6], [19, 21]], fill: 'rust' },
        ] }),
        unrest: () => ({ color: 'blood', parts: [
            { t: 'p', pts: [[12, 2.4], [20.4, 8.4], [17.2, 21], [6.8, 21], [3.6, 8.4]], fill: 'blood' },
            { t: 'p', pts: [[12, 6.4], [11, 13.4], [13, 13.4]], fill: 'paper' },
            { t: 'c', x: 12, y: 16.6, r: 1.5, fill: 'paper' },
        ] }),
        interest: () => ({ color: 'gold', parts: [
            { t: 'c', x: 12, y: 12, r: 8, fill: 'paper' },
            { t: 'l', x1: 12, y1: 5.6, x2: 12, y2: 12, w: 1.8, line: 'gold' },
            { t: 'l', x1: 12, y1: 12, x2: 16.4, y2: 14.4, w: 1.8, line: 'gold' },
        ] }),

        // --- trade goods: one glyph per printed good on the Trade Cards -------
        // Tokens: P = polygon, C = circle, L = line. Palette per family: food
        // gold/moss, textiles plum, metals steel/gold, luxuries sky/blood.
        'good-grain': () => ({ color: 'gold', parts: [
            L(12, 21, 12, 7, 1.6, 'moss'), L(7, 21, 9, 9, 1.4, 'moss'), L(17, 21, 15, 9, 1.4, 'moss'),
            C(12, 5, 2.2, 'gold'), C(12, 9.4, 2.2, 'gold'), C(9, 7.6, 1.9, 'gold'), C(15, 7.6, 1.9, 'gold'), C(9, 12, 1.9, 'gold'), C(15, 12, 1.9, 'gold'),
        ] }),
        'good-cloth': () => ({ color: 'plum', parts: [
            P([[3, 7], [17, 7], [21, 11], [7, 11]], 'plum'), P([[3, 7], [7, 11], [7, 19], [3, 15]], '#5a3f6a'), P([[7, 11], [21, 11], [21, 19], [7, 19]], '#9a7aaa'),
        ] }),
        'good-wool': () => ({ color: 'paper', parts: [
            C(8, 13, 4.2, 'paper', 'ink'), C(16, 13, 4.2, 'paper', 'ink'), C(12, 9, 4.2, 'paper', 'ink'), C(12, 15.5, 4.2, 'paper', 'ink'), C(18.5, 9.5, 1.4, 'ink'),
        ] }),
        'good-livestock': () => ({ color: 'rust', parts: [
            P([[6, 10], [18, 10], [19, 20], [5, 20]], 'rust'), P([[4, 4], [8, 10], [6, 11]], 'rust'), P([[20, 4], [16, 10], [18, 11]], 'rust'),
            C(9.5, 14, 1.2, 'paper'), C(14.5, 14, 1.2, 'paper'), P([[9, 18], [15, 18], [14, 20.5], [10, 20.5]], 'paper'),
        ] }),
        'good-iron': () => ({ color: 'steel', parts: [
            P([[3, 8], [21, 8], [19, 12], [14, 13], [14, 17], [17, 20], [7, 20], [10, 17], [10, 13], [5, 12]], 'steel'),
        ] }),
        'good-gold': () => ({ color: 'gold', parts: [
            P([[6, 9], [18, 9], [21, 15], [3, 15]], 'gold', 'ink'), P([[9, 3], [15, 3], [17.5, 8.5], [6.5, 8.5]], 'gold', 'ink'), P([[6, 16], [18, 16], [20, 21], [4, 21]], 'gold', 'ink'),
        ] }),
        'good-fish': () => ({ color: 'sky', parts: [
            P([[3, 12], [8, 7], [15, 7], [19, 12], [15, 17], [8, 17]], 'sky'), P([[18, 12], [22, 8], [22, 16]], 'sky'), C(7.5, 11, 1.2, 'paper'),
        ] }),
        'good-wine': () => ({ color: 'blood', parts: [
            P([[6, 3], [18, 3], [17, 12], [13, 15], [11, 15], [7, 12]], 'paper', 'ink'), P([[7, 8], [17, 8], [16.4, 12], [13, 15], [11, 15], [7.6, 12]], 'blood'),
            L(12, 15, 12, 20, 1.6, 'ink'), L(8, 21, 16, 21, 1.6, 'ink'),
        ] }),
        'good-spices': () => ({ color: 'rust', parts: [
            P([[3, 20], [12, 6], [21, 20]], 'rust'), C(9, 16, 1.3, 'blood'), C(13, 13, 1.3, 'gold'), C(15, 18, 1.3, 'blood'), C(11, 19, 1.1, 'gold'),
        ] }),
        'good-silk': () => ({ color: 'plum', parts: [
            P([[3, 6], [9, 9], [15, 5], [21, 8], [21, 12], [15, 9], [9, 13], [3, 10]], 'plum'), P([[3, 13], [9, 16], [15, 12], [21, 15], [21, 19], [15, 16], [9, 20], [3, 17]], '#9a7aaa'),
        ] }),
        'good-salt': () => ({ color: 'paper', parts: [
            P([[12, 3], [19, 7], [19, 15], [12, 19], [5, 15], [5, 7]], 'paper', 'steel'), P([[12, 9], [16, 11], [16, 16], [12, 18], [8, 16], [8, 11]], '#d8dde0', 'steel'),
        ] }),
        'good-naval-supplies': () => ({ color: 'steel', parts: [
            P([[6, 5], [18, 5], [19, 12], [18, 19], [6, 19], [5, 12]], 'rust'), L(5.4, 9, 18.6, 9, 1.4, 'ink'), L(5.2, 15, 18.8, 15, 1.4, 'ink'), L(12, 3, 12, 21, 1.6, 'steel'),
        ] }),
        'good-tobacco': () => ({ color: 'moss', parts: [
            P([[12, 2], [20, 8], [18, 17], [12, 22], [6, 17], [4, 8]], 'moss'), L(12, 4, 12, 20, 1.2, 'paper'), L(12, 10, 8, 8, 1, 'paper'), L(12, 14, 16, 12, 1, 'paper'),
        ] }),
        'good-tea': () => ({ color: 'moss', parts: [
            P([[4, 9], [17, 9], [16, 18], [5, 18]], 'paper', 'ink'), P([[17, 11], [21, 11], [21, 15], [16.5, 15]], 'paper', 'ink'), P([[5, 11], [16, 11], [15.5, 16], [5.5, 16]], 'moss'), L(4, 20, 18, 20, 1.4, 'ink'),
        ] }),
        'good-sugar': () => ({ color: 'paper', parts: [
            P([[4, 12], [11, 12], [11, 19], [4, 19]], 'paper', 'ink'), P([[13, 12], [20, 12], [20, 19], [13, 19]], 'paper', 'ink'), P([[8.5, 5], [15.5, 5], [15.5, 11], [8.5, 11]], 'paper', 'ink'),
        ] }),
        'good-slaves': () => ({ color: 'ink', parts: [
            C(7, 14, 4, 'none', 'ink'), C(17, 14, 4, 'none', 'ink'), L(7, 10, 7, 5, 2, 'ink'), L(17, 10, 17, 5, 2, 'ink'), L(7, 5, 17, 5, 2, 'ink'),
        ] }),
        'good-paper': () => ({ color: 'paper', parts: [
            P([[5, 3], [16, 3], [19, 6], [19, 21], [5, 21]], 'paper', 'ink'), L(8, 9, 16, 9, 1.2, 'ink'), L(8, 13, 16, 13, 1.2, 'ink'), L(8, 17, 13, 17, 1.2, 'ink'),
        ] }),
        'good-ivory': () => ({ color: 'paper', parts: [
            P([[4, 20], [5, 14], [8, 8], [13, 4], [18, 3], [20, 5], [15, 7], [11, 11], [9, 16], [8, 21]], 'paper', 'ink'),
        ] }),
        'good-glass': () => ({ color: 'sky', parts: [
            P([[9, 3], [15, 3], [15, 8], [18, 12], [18, 21], [6, 21], [6, 12], [9, 8]], '#9fd0e4', 'sky'), L(9, 13, 9, 19, 1.2, 'paper'),
        ] }),
        'good-gems': () => ({ color: 'sky', parts: [
            P([[7, 4], [17, 4], [22, 10], [12, 21], [2, 10]], 'sky', 'ink'), P([[7, 4], [12, 10], [2, 10]], '#9fd0e4'), P([[17, 4], [22, 10], [12, 10]], '#9fd0e4'),
        ] }),
        'good-chinaware': () => ({ color: 'sky', parts: [
            P([[9, 3], [15, 3], [14, 7], [19, 11], [18, 19], [15, 21], [9, 21], [6, 19], [5, 11], [10, 7]], 'paper', 'sky'), L(7, 13, 17, 13, 1.4, 'sky'), C(12, 16.5, 1.4, 'sky'),
        ] }),
        'good-cocoa': () => ({ color: 'rust', parts: [
            P([[12, 2], [17, 5], [19, 12], [16, 20], [12, 22], [8, 20], [5, 12], [7, 5]], 'rust'), L(12, 4, 12, 20, 1.2, 'gold'), L(8, 8, 8, 17, 1, 'gold'), L(16, 8, 16, 17, 1, 'gold'),
        ] }),
        'good-coffee': () => ({ color: 'rust', parts: [
            P([[8, 5], [16, 5], [19, 12], [16, 19], [8, 19], [5, 12]], '#5a3a26'), P([[11, 7], [13, 7], [13.5, 12], [12, 17], [10.5, 12]], 'paper'),
        ] }),
        'good-copper': () => ({ color: 'rust', parts: [
            P([[6, 9], [18, 9], [21, 15], [3, 15]], 'rust', 'ink'), P([[9, 3], [15, 3], [17.5, 8.5], [6.5, 8.5]], 'rust', 'ink'), P([[6, 16], [18, 16], [20, 21], [4, 21]], 'rust', 'ink'),
        ] }),
        'good-cotton': () => ({ color: 'paper', parts: [
            L(12, 21, 12, 12, 1.6, 'moss'), C(8.5, 10, 3.4, 'paper', 'ink'), C(15.5, 10, 3.4, 'paper', 'ink'), C(12, 6, 3.4, 'paper', 'ink'), C(12, 12.5, 3, 'paper', 'ink'),
        ] }),
        'good-dyes': () => ({ color: 'plum', parts: [
            P([[12, 2], [18, 11], [18, 16], [15, 21], [9, 21], [6, 16], [6, 11]], 'plum'), C(9.5, 15, 1.6, '#c9a8d8'),
        ] }),
        'good-fur': () => ({ color: 'rust', parts: [
            P([[4, 5], [8, 3], [12, 7], [16, 3], [20, 5], [19, 14], [21, 21], [16, 18], [12, 21], [8, 18], [3, 21], [5, 14]], '#8a5a3a'), P([[9, 8], [15, 8], [14, 16], [10, 16]], 'rust'),
        ] }),
        age: () => ({ color: 'steel', parts: [
            { t: 'c', x: 12, y: 13, r: 8, fill: 'paper' },
            { t: 'l', x1: 6.6, y1: 9.4, x2: 17.4, y2: 9.4, w: 1.6, line: 'ink' },
            { t: 'l', x1: 8.2, y1: 13, x2: 15.8, y2: 13, w: 1.6, line: 'ink' },
            { t: 'l', x1: 10, y1: 16.4, x2: 14, y2: 16.4, w: 1.6, line: 'ink' },
        ] }),

        // --- pieces on the board -------------------------------------------
        town: () => ({ color: 'rust', parts: [
            { t: 'p', pts: [[4, 20], [4, 11], [8, 7.4], [12, 11], [12, 20]], fill: 'rust' },
            { t: 'p', pts: [[12, 20], [12, 9.6], [16, 6], [20, 9.6], [20, 20]], fill: 'gold' },
            { t: 'p', pts: [[14.6, 20], [14.6, 15.6], [17.4, 15.6], [17.4, 20]], fill: 'ink' },
        ] }),
        'vassal-token': () => mark('moss', [[4, 8], [12, 4], [20, 8], [20, 16], [12, 20], [4, 16]]),
        alliance: () => mark('moss', [[3.4, 12], [12, 6.4], [20.6, 12], [12, 17.6]]),
        'active-ally-token': () => ({ color: 'moss', parts: [
            { t: 'p', pts: [[3.4, 12], [12, 6.4], [20.6, 12], [12, 17.6]], fill: 'moss' },
            { t: 'c', x: 12, y: 12, r: 2.4, fill: 'gold' },
        ] }),
        'bot-power': () => ({ color: 'plum', parts: [
            { t: 'p', pts: [[12, 2.6], [19.4, 6.4], [19.4, 15.4], [12, 21.4], [4.6, 15.4], [4.6, 6.4]], fill: 'none', line: 'plum' },
            { t: 'c', x: 9, y: 11, r: 1.6, fill: 'plum' },
            { t: 'c', x: 15, y: 11, r: 1.6, fill: 'plum' },
            { t: 'l', x1: 9, y1: 15, x2: 15, y2: 15, w: 1.6, line: 'plum' },
        ] }),
        'active-ally': () => ({ color: 'moss', parts: [
            { t: 'p', pts: [[3.4, 12], [12, 6.4], [20.6, 12], [12, 17.6]], fill: 'moss' },
            { t: 'p', pts: [[7.4, 12], [12, 9.2], [16.6, 12], [12, 14.8]], fill: 'paper' },
        ] }),
        'royal-marriage': () => ({ color: 'gold', parts: [
            { t: 'c', x: 8.6, y: 12, r: 5.6, fill: 'none', line: 'gold' },
            { t: 'c', x: 15.4, y: 12, r: 5.6, fill: 'none', line: 'gold' },
        ] }),
        'disputed-succession': () => ({ color: 'blood', parts: [
            { t: 'c', x: 8.6, y: 12, r: 5.6, fill: 'blood' },
            { t: 'c', x: 15.4, y: 12, r: 5.6, fill: 'none', line: 'blood' },
            { t: 'l', x1: 4, y1: 19.4, x2: 20, y2: 4.6, w: 1.6, line: 'ink' },
        ] }),
        // The token lies tilted: its face is an ellipse and the metal rim shows
        // beneath — the face-on circle read as a plain coin (user sketch).
        influence: () => {
            const cx = 12, cy = 9.9, rx = 8.3, ry = 4.5, rim = 3.0;
            const arc = (n, to = Math.PI, dy = 0, k = 1) => Array.from({ length: n + 1 }, (_, i) => {
                const a = to * i / n;
                return [+(cx + rx * k * Math.cos(a)).toFixed(2), +(cy + ry * k * Math.sin(a) + dy).toFixed(2)];
            });
            const lower = arc(14);
            const band = [...lower, ...lower.slice().reverse().map(([x, y]) => [x, +(y + rim).toFixed(2)])];
            const face = arc(24, Math.PI * 2);
            const ring = arc(24, Math.PI * 2, 0, 0.7);
            const emblem = [[9.4, 7.9], [14.6, 7.9], [14.6, 10.2], [12, 11.7], [9.4, 10.2]];
            return { color: 'plum', parts: [
                { t: 'p', pts: band, fill: 'ink' },
                { t: 'p', pts: face, fill: 'plum' },
                { t: 'p', pts: ring, fill: 'none', line: 'paper' },
                { t: 'p', pts: emblem, fill: 'paper' },
            ] };
        },
        claim: () => ({ color: 'blood', parts: [
            { t: 'p', pts: [[7, 3], [19, 3], [19, 14], [13, 10.4], [7, 14]], fill: 'blood' },
            { t: 'l', x1: 7, y1: 3, x2: 7, y2: 21, w: 2, line: 'ink' },
        ] }),
        'core-token': () => ({ color: 'gold', parts: [
            { t: 'p', pts: [[12, 2.6], [20.6, 7], [20.6, 17], [12, 21.4], [3.4, 17], [3.4, 7]], fill: 'gold' },
            { t: 'p', pts: [[12, 7], [16.4, 9.2], [16.4, 14.8], [12, 17], [7.6, 14.8], [7.6, 9.2]], fill: 'paper' },
        ] }),
        colonist: () => ({ color: 'moss', parts: [
            { t: 'c', x: 12, y: 12, r: 8, fill: 'none', line: 'moss' },
            { t: 'l', x1: 12, y1: 4.6, x2: 12, y2: 19.4, w: 1.4, line: 'moss' },
            { t: 'l', x1: 4.6, y1: 12, x2: 19.4, y2: 12, w: 1.4, line: 'moss' },
            { t: 'c', x: 12, y: 12, r: 3, fill: 'moss' },
        ] }),
        cardinal: () => ({ color: 'blood', parts: [
            { t: 'p', pts: [[12, 2], [15, 8], [22, 9], [17, 14], [18.4, 21], [12, 17.6], [5.6, 21], [7, 14], [2, 9], [9, 8]], fill: 'blood' },
        ] }),
        'ill-health': () => ({ color: 'blood', parts: [
            { t: 'p', pts: [[12, 3], [20, 9], [18, 20], [6, 20], [4, 9]], fill: 'paper', line: 'ink' },
            { t: 'c', x: 9.4, y: 11, r: 1.7, fill: 'ink' },
            { t: 'c', x: 14.6, y: 11, r: 1.7, fill: 'ink' },
            { t: 'l', x1: 8.6, y1: 16.4, x2: 15.4, y2: 16.4, w: 1.6, line: 'ink' },
        ] }),
        'dnpr-token': () => mark('sky', [[12, 3], [20, 7.4], [20, 16.6], [12, 21], [4, 16.6], [4, 7.4]]),
        'revolutionary-token': () => ({ color: 'blood', parts: [
            { t: 'p', pts: [[12, 2.4], [14, 9], [21, 9], [15.4, 13.4], [17.6, 21], [12, 16.4], [6.4, 21], [8.6, 13.4], [3, 9], [10, 9]], fill: 'blood' },
        ] }),
        'protestant-counter-reformed-token': () => ({ color: 'sky', parts: [
            { t: 'p', pts: [[12, 22], [4, 12], [7.4, 4], [16.6, 4], [20, 12]], fill: 'sky' },
            { t: 'c', x: 12, y: 12, r: 3, fill: 'paper' },
        ] }),
        'imperial-authority': () => ({ color: 'gold', parts: [
            { t: 'p', pts: [[3, 18], [3, 8], [7.4, 12.6], [12, 5], [16.6, 12.6], [21, 8], [21, 18]], fill: 'gold' },
        ] }),
        'imperial-favor': () => ({ color: 'gold', parts: [
            { t: 'p', pts: [[3, 18], [3, 8], [7.4, 12.6], [12, 5], [16.6, 12.6], [21, 8], [21, 18]], fill: 'none', line: 'gold' },
        ] }),
        elector: () => ({ color: 'gold', parts: [
            { t: 'c', x: 12, y: 12, r: 8.4, fill: 'none', line: 'gold' },
            { t: 'c', x: 12, y: 12, r: 3.4, fill: 'gold' },
            { t: 'l', x1: 12, y1: 3.6, x2: 12, y2: 8.6, w: 1.4, line: 'gold' },
            { t: 'l', x1: 3.6, y1: 12, x2: 8.6, y2: 12, w: 1.4, line: 'gold' },
            { t: 'l', x1: 20.4, y1: 12, x2: 15.4, y2: 12, w: 1.4, line: 'gold' },
        ] }),
        'not-hre': () => ({ color: 'blood', parts: [
            { t: 'c', x: 12, y: 12, r: 8.4, fill: 'none', line: 'blood' },
            { t: 'l', x1: 6, y1: 18, x2: 18, y2: 6, w: 2, line: 'blood' },
        ] }),
        battleground: () => ({ color: 'blood', parts: [
            { t: 'l', x1: 4.6, y1: 4.6, x2: 19.4, y2: 19.4, w: 2.6, line: 'blood' },
            { t: 'l', x1: 19.4, y1: 4.6, x2: 4.6, y2: 19.4, w: 2.6, line: 'blood' },
            { t: 'c', x: 12, y: 12, r: 3, fill: 'gold' },
        ] }),
        'rebel-unit': () => ({ color: 'rust', parts: [
            { t: 'p', pts: [[12, 2.6], [19, 10.6], [16.4, 21.4], [7.6, 21.4], [5, 10.6]], fill: 'rust' },
            { t: 'c', x: 12, y: 10.4, r: 2.4, fill: 'paper' },
        ] }),
        'rebel-town': () => ({ color: 'rust', parts: [
            { t: 'p', pts: [[4, 21], [4, 12], [9, 7.4], [14, 12], [14, 21]], fill: 'rust' },
            { t: 'p', pts: [[14, 21], [14, 13.4], [18, 9.6], [22, 13.4], [22, 21]], fill: 'ink' },
        ] }),
        'native-uprising': () => ({ color: 'rust', parts: [
            { t: 'p', pts: [[12, 3], [4, 21], [20, 21]], fill: 'rust' },
            { t: 'l', x1: 12, y1: 9, x2: 12, y2: 17.4, w: 1.8, line: 'paper' },
        ] }),
        blockade: () => ({ color: 'steel', parts: [
            { t: 'l', x1: 3, y1: 8, x2: 21, y2: 8, w: 2.2, line: 'steel' },
            { t: 'l', x1: 3, y1: 16, x2: 21, y2: 16, w: 2.2, line: 'steel' },
            { t: 'l', x1: 7, y1: 8, x2: 7, y2: 16, w: 1.6, line: 'steel' },
            { t: 'l', x1: 17, y1: 8, x2: 17, y2: 16, w: 1.6, line: 'steel' },
        ] }),
        fortress: () => ({ color: 'steel', parts: [
            { t: 'p', pts: [[3, 21], [3, 9], [6, 9], [6, 6], [10, 6], [10, 9], [14, 9], [14, 6], [18, 6], [18, 9], [21, 9], [21, 21]], fill: 'steel' },
        ] }),

        // --- actions, cards, rules -----------------------------------------
        'trade-node': () => ({ color: 'sky', parts: [
            { t: 'c', x: 12, y: 12, r: 8.6, fill: 'none', line: 'sky' },
            { t: 'c', x: 12, y: 12, r: 4.6, fill: 'none', line: 'sky' },
            { t: 'c', x: 12, y: 12, r: 1.6, fill: 'sky' },
        ] }),
        'trade-power': () => ({ color: 'sky', parts: [
            { t: 'p', pts: [[12, 2.4], [19.6, 7], [19.6, 17], [12, 21.6], [4.4, 17], [4.4, 7]], fill: 'none', line: 'sky' },
            { t: 'l', x1: 8, y1: 12, x2: 16, y2: 12, w: 1.8, line: 'sky' },
            { t: 'l', x1: 12, y1: 8, x2: 12, y2: 16, w: 1.8, line: 'sky' },
        ] }),
        merchant: () => ({ color: 'rust', parts: [
            { t: 'p', pts: [[12, 2.4], [20, 9.4], [4, 9.4]], fill: 'rust' },
            { t: 'p', pts: [[5.4, 10.6], [18.6, 10.6], [16.6, 21.6], [7.4, 21.6]], fill: 'gold' },
        ] }),
        'card-adm': () => card('plum'),
        'card-dip': () => card('moss'),
        'card-mil': () => card('blood'),
        'action-card': () => card('paper'),
        'display-card': () => card('gold'),
        'covert-action': () => ({ color: 'ink', parts: [
            { t: 'p', pts: [[2.6, 12], [12, 5], [21.4, 12], [12, 19]], fill: 'none', line: 'ink' },
            { t: 'c', x: 12, y: 12, r: 3.4, fill: 'ink' },
        ] }),
        reaction: () => ({ color: 'sky', parts: [
            { t: 'p', pts: [[3, 12], [12, 4], [21, 12], [12, 20]], fill: 'none', line: 'sky' },
            { t: 'p', pts: [[9, 12], [12, 9], [15, 12], [12, 15]], fill: 'sky' },
        ] }),
        'battle-action': () => ({ color: 'blood', parts: [
            { t: 'l', x1: 4, y1: 20, x2: 20, y2: 4, w: 2.4, line: 'blood' },
            { t: 'l', x1: 8, y1: 4, x2: 20, y2: 16, w: 2.4, line: 'gold' },
        ] }),
        'die-infantry': () => ({ color: 'steel', parts: [
            { t: 'p', pts: [[12, 2.4], [20, 7], [20, 17], [12, 21.6], [4, 17], [4, 7]], fill: 'paper', line: 'steel' },
            { t: 'p', pts: [[12, 6.6], [14.4, 11], [9.6, 11]], fill: 'steel' },
            { t: 'p', pts: [[12, 11.6], [15.4, 17.6], [8.6, 17.6]], fill: 'steel' },
        ] }),
        'die-infantry-double': () => ({ color: 'steel', parts: [
            { t: 'p', pts: [[12, 2.4], [20, 7], [20, 17], [12, 21.6], [4, 17], [4, 7]], fill: 'paper', line: 'steel' },
            { t: 'p', pts: [[12, 6.6], [14.4, 11], [9.6, 11]], fill: 'steel' },
            { t: 'p', pts: [[12, 11.6], [15.4, 17.6], [8.6, 17.6]], fill: 'none', line: 'steel' },
        ] }),
        'die-cavalry': () => ({ color: 'steel', parts: [
            { t: 'p', pts: [[12, 2.4], [20, 7], [20, 17], [12, 21.6], [4, 17], [4, 7]], fill: 'paper', line: 'steel' },
            { t: 'p', pts: [[7, 16.4], [8.6, 9], [14, 7.4], [17.4, 11], [15.4, 16.4]], fill: 'steel' },
        ] }),
        'die-artillery': () => ({ color: 'steel', parts: [
            { t: 'p', pts: [[12, 2.4], [20, 7], [20, 17], [12, 21.6], [4, 17], [4, 7]], fill: 'paper', line: 'steel' },
            { t: 'p', pts: [[7, 9], [17.6, 12.2], [17.6, 14], [7, 13.4]], fill: 'steel' },
            { t: 'c', x: 8, y: 16.4, r: 2.4, fill: 'steel' },
        ] }),
        'character-mortality': () => ({ color: 'ink', parts: [
            { t: 'c', x: 12, y: 12, r: 8.2, fill: 'paper' },
            { t: 'c', x: 12, y: 10.4, r: 3, fill: 'ink' },
            { t: 'l', x1: 6.6, y1: 15.6, x2: 17.4, y2: 15.6, w: 1.6, line: 'ink' },
        ] }),
        religion: () => ({ color: 'sky', parts: [
            { t: 'l', x1: 12, y1: 2.6, x2: 12, y2: 21.4, w: 2, line: 'sky' },
            { t: 'l', x1: 6.4, y1: 8.4, x2: 17.6, y2: 8.4, w: 2, line: 'sky' },
        ] }),
        'realm-marker': () => ({ color: 'gold', parts: [
            { t: 'p', pts: [[12, 2.6], [21.4, 8], [21.4, 18], [12, 21.4], [2.6, 18], [2.6, 8]], fill: 'gold' },
            { t: 'p', pts: [[12, 7], [17, 10], [12, 13], [7, 10]], fill: 'paper' },
        ] }),
        'port-dot': () => ({ color: 'steel', parts: [
            { t: 'c', x: 12, y: 12, r: 5.4, fill: 'paper', line: 'steel' },
            { t: 'c', x: 12, y: 12, r: 2, fill: 'steel' },
        ] }),
        'trade-good': () => ({ color: 'rust', parts: [
            { t: 'p', pts: [[4, 20], [4, 8], [12, 3], [20, 8], [20, 20]], fill: 'none', line: 'rust' },
            { t: 'p', pts: [[9, 20], [9, 12], [15, 12], [15, 20]], fill: 'gold' },
        ] }),
        province: () => mark('ink', [[3, 7], [12, 3], [21, 7], [21, 17], [12, 21], [3, 17]]),
        area: () => ({ color: 'ink', parts: [
            { t: 'p', pts: [[2.6, 2.6], [21.4, 2.6], [21.4, 21.4], [2.6, 21.4]], fill: 'none', line: 'ink' },
            { t: 'p', pts: [[8, 8], [16, 8], [16, 16], [8, 16]], fill: 'none', line: 'ink' },
        ] }),
        action: () => ({ color: 'ink', parts: [
            { t: 'p', pts: [[12, 3], [20, 12], [12, 21], [4, 12]], fill: 'none', line: 'ink' },
            { t: 'p', pts: [[12, 8], [16, 12], [12, 16], [8, 12]], fill: 'ink' },
        ] }),
    },

    /** Dependencies: EU_DATA.icons.canonical is the authoritative list. */
    setIds(ids) {
        this.ids = Array.isArray(ids) ? ids.slice() : [];
        return this;
    },

    /** Icon id of a printed Trade Good ("Naval Supplies" -> good-naval-supplies). */
    goodId(name) { return 'good-' + String(name || '').trim().toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, ''); },

    /** The parts of one icon, or a readable fallback for an unknown id. */
    shape(id) {
        const make = this.SHAPES[id];
        if (make) return make();
        const letter = String(id || '?').replace(/^[^a-z0-9а-я]+/i, '').charAt(0).toUpperCase() || '?';
        return { color: 'ink', fallback: letter, parts: [
            { t: 'p', pts: [[4, 3], [20, 3], [20, 21], [4, 21]], fill: 'paper', line: 'ink' },
        ] };
    },

    /**
     * Paint one icon into a ctx in the box (x, y, size).
     * @param {CanvasRenderingContext2D} ctx
     */
    paint(ctx, id, x, y, size) {
        const shape = this.shape(id);
        const s = size / this.BOX;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(s, s);
        for (const part of shape.parts) {
            const fill = part.fill && part.fill !== 'none' ? (this.COLOR[part.fill] || part.fill) : null;
            const line = part.line ? (this.COLOR[part.line] || part.line) : null;
            ctx.beginPath();
            if (part.t === 'c') {
                ctx.arc(part.x, part.y, part.r, 0, Math.PI * 2);
            } else if (part.t === 'p') {
                part.pts.forEach((pt, i) => (i ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1])));
                ctx.closePath();
            } else if (part.t === 'l') {
                ctx.moveTo(part.x1, part.y1);
                ctx.lineTo(part.x2, part.y2);
                ctx.lineWidth = part.w || 1.6;
                ctx.strokeStyle = line || this.COLOR.ink;
                ctx.lineCap = 'round';
                ctx.stroke();
                continue;
            }
            if (fill) { ctx.fillStyle = fill; ctx.fill(); }
            if (line) { ctx.lineWidth = part.w || 1.4; ctx.strokeStyle = line; ctx.stroke(); }
        }
        if (shape.fallback) {
            ctx.fillStyle = this.COLOR.ink;
            ctx.font = '700 13px "PT Serif", Georgia, serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(shape.fallback, 12, 12.6);
        }
        ctx.restore();
    },

    /** Inline SVG markup of one icon — panels and lists use this. */
    svg(id, size = 24, extraClass = '') {
        const shape = this.shape(id);
        const parts = [];
        for (const part of shape.parts) {
            const fill = part.fill && part.fill !== 'none' ? (this.COLOR[part.fill] || part.fill) : 'none';
            const stroke = part.line ? (this.COLOR[part.line] || part.line) : (fill === 'none' ? this.COLOR.ink : 'none');
            const w = part.w || 1.4;
            if (part.t === 'c') {
                parts.push(`<circle cx="${part.x}" cy="${part.y}" r="${part.r}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`);
            } else if (part.t === 'p') {
                parts.push(`<polygon points="${part.pts.map(p => p.join(',')).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`);
            } else if (part.t === 'l') {
                parts.push(`<line x1="${part.x1}" y1="${part.y1}" x2="${part.x2}" y2="${part.y2}" stroke="${part.line ? (this.COLOR[part.line] || part.line) : this.COLOR.ink}" stroke-width="${part.w || 1.6}" stroke-linecap="round"/>`);
            }
        }
        const letter = shape.fallback
            ? `<text x="12" y="17" text-anchor="middle" font-size="13" font-weight="700" fill="${this.COLOR.ink}">${shape.fallback}</text>`
            : '';
        return `<svg class="eu-ico ${extraClass}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${parts.join('')}${letter}</svg>`;
    },

    /** `<span class="eu-ico-wrap">svg<span class="eu-ico-n">3</span></span>` — an icon with a count. */
    count(id, n, label) {
        const num = Number(n) || 0;
        return `<span class="eu-ico-count" title="${label || id}">${this.svg(id, 18)}` +
            (num ? `<b>${num}</b>` : '') + '</span>';
    },
};


/** Trade-good glyph shorthands. */
function P(pts, fill, line) { return line ? { t: 'p', pts, fill, line } : { t: 'p', pts, fill }; }
function C(x, y, r, fill, line) { return line ? { t: 'c', x, y, r, fill, line } : { t: 'c', x, y, r, fill }; }
function L(x1, y1, x2, y2, w, line) { return { t: 'l', x1, y1, x2, y2, w, line }; }

/** A cube token in one of the three Monarch Power colors. */
function cube(color) {
    return { color, parts: [
        { t: 'p', pts: [[12, 2.6], [21, 7.6], [21, 16.4], [12, 21.4], [3, 16.4], [3, 7.6]], fill: color },
        { t: 'p', pts: [[12, 2.6], [21, 7.6], [12, 12.4], [3, 7.6]], fill: 'paper' },
    ] };
}

/** A card: a rectangle with a title bar. */
function card(color) {
    return { color, parts: [
        { t: 'p', pts: [[4.6, 2.6], [19.4, 2.6], [19.4, 21.4], [4.6, 21.4]], fill: 'paper', line: 'ink' },
        { t: 'p', pts: [[4.6, 2.6], [19.4, 2.6], [19.4, 7.4], [4.6, 7.4]], fill: color },
        { t: 'l', x1: 7.4, y1: 11.4, x2: 16.6, y2: 11.4, w: 1.4, line: 'ink' },
        { t: 'l', x1: 7.4, y1: 14.6, x2: 16.6, y2: 14.6, w: 1.4, line: 'ink' },
        { t: 'l', x1: 7.4, y1: 17.8, x2: 13.4, y2: 17.8, w: 1.4, line: 'ink' },
    ] };
}

/** A hexagon-ish token in one color. */
function mark(color, pts) {
    return { color, parts: [{ t: 'p', pts, fill: color }, { t: 'p', pts: pts.map(p => [12 + (p[0] - 12) * 0.45, 12 + (p[1] - 12) * 0.45]), fill: 'paper' }] };
}

/** An N-pointed star. */
function star(cx, cy, outer, inner, color) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const r = i % 2 ? inner : outer;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return { t: 'p', pts, fill: color };
}
