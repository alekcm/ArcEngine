// Authored display geography of the Continent (the EU atlas approach: the board is built, not
// printed). Everything here is data reviewed against the board-game materials —
// Witcher/Прочее/Игровой стол.md (locations, terrain, the 43 road/sea edges), docs/witcher/03-cities.md
// (what each city looks like) and the Witcher lore of the Old World — never a scan: no pixel of
// continent.jpg is read. Coordinates are design pixels of the 4096 x 3307 board frame (the same
// frame the location pins use); relief.js maps them to world units. Display only: no rule reads
// anything from here (movement still comes from BOARD.adj in the shared data).
//
// ATLAS_REGIONS carries the authored placements of the 3D cities and props (buildings, bridges,
// huts, fields, ruins) and the sea/land outlines, laid out from the board art. The legacy
// image-region fields (px, step, open, noCopy, holes) are kept on each entry for reference only:
// the procedural terrain ignores them. PEAKS, FORESTS, RIVERS, SNOW and LAKES are the new
// from-scratch landscape: mountain massifs, woods, river beds and snowfields that the height
// field and the painted surface are generated from.

export const ATLAS_REGIONS = [{
    // ---- the north-east: Kaer Morhen (3), Ban Ard (4) and the valley between them -----------
    // Regions tile the board: their x0/y0 are aligned to the mesh step (3) so neighbours share their
    // edge vertices (Relief.stitch), and a side that another region continues has no falloff.
    id: 'kaer-morhen',
    px: [2901, 0, 1195, 901],              // x, y, width, height in image pixels
    step: 3,                               // pixels per grid cell of the terrain mesh
    maxH: 0.3,                             // the highest peak, world units (a miniature is 0.95)
    open: { top: true, right: true },      // sides that are the edge of the board
    noCopy: [{ x: 3762, y: 141, rx: 66, ry: 66 }],   // the Wolf school medallion: not a texture source
    holes: [{ x: 3668, y: 616, rx: 28, ry: 11, angle: -0.5 }],   // Ban Ard's painted causeway (built in 3D)
    buildings: [
        // foot — the radius of the building's plinth in its own units: the terrace is levelled under
        // all of it (r = foot · scale in pixels), on a spur falling by `mound` per pixel. Kaer
        // Morhen keeps clear of its name banner (y ≥ 296) and of the school medallion to the east.
        { kind: 'kaerMorhen', x: 3610, y: 215, foot: 0.46, footY: 0.44, h: 0.1, mound: 0.004, scale: 0.72, rot: 0, hole: { x: 3612, y: 207, rx: 94, ry: 88 } },
        { kind: 'banArd', x: 3742, y: 590, foot: 0.24, h: 0.12, scale: 1, rot: 0, hole: { x: 3740, y: 560, rx: 70, ry: 84 } },
    ],
    props: [
        { kind: 'bridge', stone: true, x: 3257, y: 369, angle: 0, len: 52, width: 24 },
        { kind: 'bridge', x: 3320, y: 477, angle: 1.93, len: 30, width: 16 },
        { kind: 'bridge', stone: true, x: 3372, y: 716, angle: -0.46, len: 52, width: 22 },
        { kind: 'bridge', x: 3127, y: 748, angle: 1.04, len: 32, width: 16 },
        { kind: 'bridge', stone: true, x: 3607, y: 567, angle: 0.98, len: 30, width: 14 },
        // the village in the valley
        { kind: 'hut', x: 3122, y: 668, rot: -0.25, size: 1 }, { kind: 'hut', x: 3148, y: 655, rot: -0.3, size: 0.9 },
        { kind: 'hut', x: 3190, y: 649, rot: 0.1, size: 0.9, round: true }, { kind: 'hut', x: 3177, y: 697, rot: -0.2, size: 1.15 },
        { kind: 'hut', x: 3209, y: 694, rot: -0.35, size: 1 }, { kind: 'hut', x: 3257, y: 677, rot: -0.3, size: 1 },
        { kind: 'hut', x: 3239, y: 690, rot: -0.15, size: 0.85 },
        // a farmstead, the huts under Ban Ard, the hut by the ruins
        { kind: 'house', x: 3447, y: 575, rot: 0.05 },
        { kind: 'hut', x: 3665, y: 596, rot: 0.2, size: 0.9 }, { kind: 'hut', x: 3708, y: 641, rot: -0.2, size: 1 },
        // the farms round Ban Ard: fields with farmhouses
        { kind: 'field', x: 3645, y: 545, w: 34, d: 20, angle: -0.3 }, { kind: 'field', x: 3606, y: 556, w: 26, d: 18, angle: 0.25, crop: 'fieldGreen' },
        { kind: 'field', x: 3586, y: 616, w: 30, d: 18, angle: 0.2 }, { kind: 'field', x: 3556, y: 536, w: 28, d: 18, angle: 0.45, crop: 'fieldGreen' },
        { kind: 'field', x: 3762, y: 655, w: 28, d: 12, angle: 0, crop: 'fieldGreen' }, { kind: 'field', x: 3672, y: 655, w: 22, d: 12, angle: -0.1 },
        { kind: 'hut', x: 3626, y: 566, rot: -0.3, size: 0.85, roof: 'roofBrown' }, { kind: 'hut', x: 3604, y: 600, rot: 0.2, size: 0.8, roof: 'roofBrown' },
        { kind: 'hut', x: 3738, y: 650, rot: 0.1, size: 0.85, roof: 'roofBrown' }, { kind: 'hut', x: 3690, y: 648, rot: -0.3, size: 0.75, roof: 'roofBrown' },
        { kind: 'hut', x: 3099, y: 392, rot: 0.3, size: 0.8 },
        { kind: 'ruin', x: 3121, y: 370 },
        { kind: 'watchtower', x: 3281, y: 872, hole: { x: 3281, y: 852, rx: 17, ry: 38 } },
    ],
}, {
    // ---- the north: Hengfors (2), Vizima (7), Haern Caduch (10) ----------------------------
    id: 'north',
    px: [1950, 0, 952, 2200],
    step: 3, maxH: 0.3,
    open: { top: true },
    noCopy: [{ x: 2533, y: 1747, rx: 64, ry: 64 }],   // the Bear school medallion
    holes: [{ x: 1966, y: 868, rx: 24, ry: 72 }],      // the east edge of Novigrad (built with the west)
    buildings: [
        // the painted road from the south stays visible: it runs under the bridge between the two holes
        { kind: 'hengfors', x: 2490, y: 375, foot: 0.5, footY: 0.44, h: 0.065, scale: 0.75, rot: 0,
            hole: [{ x: 2442, y: 365, rx: 58, ry: 86 }, { x: 2566, y: 375, rx: 46, ry: 62 }, { x: 2512, y: 334, rx: 30, ry: 26 }] },
        // Vizima spreads along its river: an elliptical terrace barely above the plain
        { kind: 'vizima', x: 2338, y: 906, foot: 0.64, footY: 0.39, h: 0.05, scale: 0.8, rot: 0, hole: { x: 2338, y: 904, rx: 136, ry: 78 } },
        { kind: 'haernCaduch', x: 2395, y: 1798, foot: 0.43, footY: 0.4, h: 0.07, mound: 0.003, scale: 0.78, rot: 0, hole: { x: 2397, y: 1793, rx: 85, ry: 101 } },
    ],
    props: [
        { kind: 'bridge', x: 2075, y: 680, angle: 1.04, len: 24, width: 14 },
        { kind: 'bridge', x: 2400, y: 760, angle: -0.86, len: 26, width: 14 },
        { kind: 'bridge', stone: true, x: 2480, y: 810, angle: -0.37, len: 40, width: 14 },
        { kind: 'bridge', x: 2227, y: 1230, angle: 1.35, len: 22, width: 14 },
        { kind: 'bridge', stone: true, x: 2305, y: 1285, angle: 0.62, len: 36, width: 16 },
        { kind: 'bridge', stone: true, x: 2571, y: 1177, angle: 0.36, len: 50, width: 14 },
        { kind: 'rocks', x: 2185, y: 674, size: 1.3 }, { kind: 'rocks', x: 2560, y: 733, size: 1.3 }, { kind: 'rocks', x: 2085, y: 895, size: 1 },
        // the village under the mountains of Haern Caduch, lone huts
        { kind: 'hut', x: 2298, y: 1437, rot: -0.3, size: 1.1, roof: 'roofRed' }, { kind: 'hut', x: 2278, y: 1452, rot: -0.2, size: 1, roof: 'roofRed' },
        { kind: 'hut', x: 2258, y: 1474, rot: -0.35, size: 1.05, roof: 'roofRed' }, { kind: 'hut', x: 2347, y: 1449, rot: 0.1, size: 1.15, roof: 'roofRed' },
        { kind: 'hut', x: 2357, y: 1497, rot: -0.15, size: 1.25, roof: 'roofRed' }, { kind: 'hut', x: 2322, y: 1486, rot: -0.4, size: 1, roof: 'roofRed' },
        { kind: 'hut', x: 2750, y: 1890, rot: 0.1, size: 1 }, { kind: 'hut', x: 2730, y: 1380, rot: -0.1, size: 1.25 },
    ],
}, {
    // ---- the east: Vengerberg (8), Bechelt Nar (0), Beauclair (11) -------------------------
    id: 'east',
    px: [2901, 900, 1195, 1300],
    step: 3, maxH: 0.3,
    open: { right: true },
    noCopy: [{ x: 3716, y: 1576, rx: 64, ry: 64 }],   // the medallion by Bechelt Nar
    buildings: [
        { kind: 'vengerberg', x: 3497, y: 1022, foot: 0.44, h: 0.07, scale: 0.75, rot: 0, hole: { x: 3503, y: 1022, rx: 102, ry: 98 } },
        { kind: 'becheltNar', x: 3890, y: 1548, foot: 0.4, h: 0.09, scale: 0.8, rot: 0, hole: { x: 3888, y: 1548, rx: 95, ry: 100 } },
        { kind: 'beauclair', x: 3378, y: 1820, foot: 0.48, footY: 0.5, h: 0.12, scale: 0.8, rot: 0, hole: { x: 3385, y: 1815, rx: 100, ry: 118 } },
    ],
    props: [
        { kind: 'bridge', x: 3399, y: 1502, angle: 0.56, len: 30, width: 14 },
        { kind: 'hut', x: 3410, y: 1330, rot: -0.1, size: 1 }, { kind: 'hut', x: 3378, y: 1312, rot: 0.15, size: 0.9 },
        { kind: 'house', x: 3862, y: 1304, rot: 0.2 },
        { kind: 'hut', x: 3462, y: 1468, rot: 0, size: 1.1 },
        { kind: 'hall', x: 3789, y: 1649, rot: 0.1 }, { kind: 'hall', x: 3925, y: 1668, rot: -0.15, size: 0.85 },
        { kind: 'watchtower', x: 3000, y: 1592, roof: 'lilac', hole: { x: 3000, y: 1560, rx: 16, ry: 46 } },
    ],
}, {
    // ---- the west: Kaer Seren (1), Novigrad (6), Cidaris (5), Cintra (9) ---------------------
    id: 'west',
    px: [1251, 0, 700, 2200],
    step: 3, maxH: 0.3,
    open: { top: true },
    noCopy: [{ x: 1447, y: 345, rx: 62, ry: 62 }],   // the Griffin school medallion
    // the sea west of the coast (Kaer Seren's bay, Novigrad's and Cidaris's harbours, Cintra's bay)
    sea: [[[1251, 480], [1330, 505], [1400, 515], [1480, 520], [1560, 530], [1650, 545], [1700, 560], [1760, 600], [1760, 690], [1732, 720], [1728, 800], [1730, 880],
        [1740, 960], [1720, 1020], [1640, 1040], [1560, 1042], [1480, 1045], [1400, 1050], [1330, 1075], [1300, 1110], [1290, 1160], [1300, 1180], [1310, 1290],
        [1400, 1345], [1440, 1420], [1440, 1480], [1436, 1560], [1426, 1640], [1405, 1720], [1430, 1800], [1465, 1900], [1500, 2000], [1560, 2080], [1590, 2150], [1596, 2205], [1251, 2205]]],
    buildings: [
        { kind: 'kaerSeren', x: 1580, y: 442, foot: 0.4, footY: 0.3, h: 0.07, scale: 0.8, rot: 0, hole: [{ x: 1592, y: 432, rx: 96, ry: 76 }, { x: 1512, y: 470, rx: 34, ry: 38 }] },
        { kind: 'novigrad', x: 1838, y: 820, foot: 0.58, footY: 0.5, h: 0.055, scale: 0.8, rot: 0, hole: [{ x: 1846, y: 800, rx: 118, ry: 116 }, { x: 1872, y: 914, rx: 92, ry: 24 }] },
        { kind: 'cidaris', x: 1430, y: 1095, foot: 0.52, footY: 0.32, h: 0.05, scale: 0.8, rot: 0, hole: [{ x: 1442, y: 1092, rx: 128, ry: 70 }, { x: 1316, y: 1056, rx: 32, ry: 28 }] },
        { kind: 'glenmore', x: 1755, y: 2170, foot: 0.45, footY: 0.3, h: 0.05, scale: 0.8, rot: 0, hole: { x: 1756, y: 2160, rx: 124, ry: 84 } },
        { kind: 'cintra', x: 1555, y: 1585, foot: 0.62, footY: 0.34, h: 0.05, scale: 0.8, rot: 0, hole: [{ x: 1556, y: 1588, rx: 134, ry: 74 }, { x: 1612, y: 1666, rx: 56, ry: 18 }] },
    ],
    props: [],
}, {
    // ---- the south-west: Doldet (13), Lok Ihor (14), Duvod (16) --------------------------------
    id: 'south-west',
    px: [1251, 2199, 1651, 1108],
    step: 3, maxH: 0.3,
    open: { bottom: true },
    holes: [{ x: 1756, y: 2216, rx: 110, ry: 30 }],   // the foot of Glenmore (built with the west)
    sea: [[[1251, 2195], [1596, 2195], [1586, 2260], [1590, 2380], [1610, 2480], [1600, 2560], [1590, 2640], [1615, 2720], [1630, 2800], [1640, 2880],
        [1660, 2960], [1700, 3040], [1760, 3120], [1830, 3200], [1880, 3307], [1251, 3307]]],
    buildings: [
        { kind: 'doldet', x: 1810, y: 2705, foot: 0.48, footY: 0.3, h: 0.07, mound: 0.003, scale: 0.8, rot: 0, hole: { x: 1810, y: 2690, rx: 110, ry: 90 } },
        { kind: 'lokIhor', x: 2665, y: 2545, foot: 0.5, footY: 0.28, h: 0.05, scale: 0.8, rot: 0, hole: { x: 2662, y: 2535, rx: 118, ry: 82 } },
        { kind: 'duvod', x: 2080, y: 3046, foot: 0.45, footY: 0.32, h: 0.05, scale: 0.8, rot: 0, hole: { x: 2078, y: 3040, rx: 112, ry: 88 } },
    ],
    props: [
        { kind: 'bridge', stone: true, x: 2600, y: 2460, angle: 0.8, len: 34, width: 16 },
        { kind: 'bridge', stone: true, x: 2155, y: 2530, angle: 0, len: 30, width: 16 },
        { kind: 'hut', x: 2190, y: 2350, rot: -0.2, size: 1 }, { kind: 'hut', x: 2216, y: 2340, rot: 0.1, size: 0.9 }, { kind: 'hut', x: 2242, y: 2356, rot: -0.3, size: 1 },
        { kind: 'hut', x: 2206, y: 2376, rot: 0.2, size: 0.9 },
        { kind: 'hut', x: 2160, y: 2770, rot: 0.1, size: 1 }, { kind: 'hut', x: 2186, y: 2760, rot: -0.2, size: 0.9 }, { kind: 'hut', x: 2212, y: 2776, rot: 0.2, size: 1 },
        { kind: 'hut', x: 2236, y: 2764, rot: -0.1, size: 0.85 },
        { kind: 'ruin', x: 2352, y: 2948 },
        { kind: 'house', x: 2466, y: 2892, rot: 0.1 }, { kind: 'house', x: 2740, y: 2372, rot: -0.1 },
    ],
}, {
    // ---- the south-east: Gorthur Gvaed (15), Stygga (17), Ard Modron (18) -----------------------
    id: 'south-east',
    px: [2901, 2199, 1195, 1108],
    step: 3, maxH: 0.3,
    open: { right: true, bottom: true },
    noCopy: [{ x: 3944, y: 2312, rx: 44, ry: 44 }, { x: 3162, y: 2930, rx: 50, ry: 50 }],   // the Viper and Cat school medallions
    sea: [[[3688, 2384], [3736, 2362], [3790, 2368], [3802, 2420], [3792, 2470], [3730, 2476], [3690, 2444]]],   // Gorthur Gvaed's lake
    buildings: [
        { kind: 'gorthurGvaed', x: 3850, y: 2440, foot: 0.5, footY: 0.24, h: 0.05, scale: 0.8, rot: 0, hole: { x: 3852, y: 2430, rx: 108, ry: 72 } },
        { kind: 'stygga', x: 3030, y: 3008, foot: 0.48, footY: 0.26, h: 0.06, scale: 0.8, rot: 0, hole: { x: 3026, y: 2992, rx: 100, ry: 70 } },
        { kind: 'ardModron', x: 3752, y: 3060, foot: 0.5, footY: 0.3, h: 0.07, mound: 0.003, scale: 0.8, rot: 0, hole: { x: 3752, y: 3060, rx: 116, ry: 76 } },
    ],
    props: [
        { kind: 'bridge', x: 3642, y: 2972, angle: -1.0, len: 30, width: 14 },
        { kind: 'bridge', x: 3444, y: 2320, angle: 0.8, len: 28, width: 14 },
        { kind: 'hut', x: 3085, y: 2235, rot: -0.2, size: 1 }, { kind: 'hut', x: 3115, y: 2255, rot: 0.1, size: 0.9 }, { kind: 'hut', x: 3150, y: 2240, rot: -0.3, size: 1 },
        { kind: 'hut', x: 3100, y: 2285, rot: 0.2, size: 0.9 }, { kind: 'hut', x: 3135, y: 2280, rot: -0.1, size: 0.85 },
        { kind: 'hut', x: 3442, y: 2912, rot: 0.1, size: 1 }, { kind: 'hut', x: 3480, y: 2940, rot: -0.2, size: 0.9 }, { kind: 'hut', x: 3512, y: 2930, rot: 0.2, size: 1 },
        { kind: 'hut', x: 3462, y: 2952, rot: -0.1, size: 0.85 },
        { kind: 'watchtower', x: 3008, y: 2405, hole: { x: 3008, y: 2390, rx: 16, ry: 34 } },
    ],
}, {
    // ---- Skellige: Ard Skellig (19), the Isle of Mists (20), Eyna (21) — islands in the sea ----
    id: 'skellige',
    px: [150, 1520, 720, 1460],
    step: 3, maxH: 0.3,
    sea: [[[140, 1510], [880, 1510], [880, 2990], [140, 2990]]],
    land: [
        [[360, 1660], [400, 1615], [440, 1580], [480, 1564], [540, 1570], [600, 1576], [660, 1600], [700, 1640], [725, 1700], [730, 1770], [715, 1840], [680, 1880], [600, 1895], [520, 1895], [450, 1880], [400, 1850], [370, 1800], [355, 1730]],
        [[245, 1580], [280, 1555], [330, 1555], [360, 1580], [340, 1612], [280, 1617], [250, 1605]],
        [[228, 1800], [260, 1772], [310, 1775], [338, 1810], [335, 1860], [300, 1884], [255, 1875], [230, 1840]],
        [[790, 1700], [830, 1690], [865, 1710], [868, 1760], [830, 1780], [795, 1765]],
        [[290, 2120], [320, 2085], [345, 2075], [365, 2100], [370, 2140], [365, 2180], [352, 2210], [372, 2230], [400, 2245], [400, 2262], [370, 2264], [330, 2256], [290, 2240], [275, 2210], [270, 2170], [280, 2140]],
        [[630, 2725], [660, 2710], [700, 2715], [730, 2730], [760, 2770], [775, 2810], [760, 2860], [740, 2900], [700, 2930], [650, 2945], [600, 2950], [560, 2945], [540, 2920], [535, 2870], [545, 2830], [570, 2805], [600, 2790], [620, 2760]],
    ],
    buildings: [],
    props: [
        // Ard Skellig: long houses where the painting has them, in the green valleys between the snowy peaks
        { kind: 'longhouse', x: 525, y: 1631, rot: 0.2, size: 0.8 }, { kind: 'longhouse', x: 531, y: 1649, rot: -0.1, size: 0.75 },
        { kind: 'longhouse', x: 560, y: 1714, rot: 0.4, size: 0.85 }, { kind: 'longhouse', x: 562, y: 1733, rot: -0.2, size: 0.8 },
        { kind: 'longhouse', x: 532, y: 1743, rot: 0.3, size: 0.85 }, { kind: 'longhouse', x: 503, y: 1757, rot: -0.3, size: 0.8 },
        { kind: 'longhouse', x: 422, y: 1763, rot: 0.1, size: 0.8 }, { kind: 'longhouse', x: 672, y: 1752, rot: -0.4, size: 0.75 },
        { kind: 'longhouse', x: 572, y: 1847, rot: 0.3, size: 0.75 }, { kind: 'longhouse', x: 554, y: 1861, rot: -0.2, size: 0.7 },
        { kind: 'ruin', x: 486, y: 1584 },
        // the Isle of Mists: a few huts and pale ruins in the valley
        { kind: 'longhouse', x: 345, y: 2150, rot: 0.2, size: 0.8 }, { kind: 'longhouse', x: 352, y: 2176, rot: -0.3, size: 0.8 }, { kind: 'longhouse', x: 320, y: 2196, rot: 0.5, size: 0.75 },
        { kind: 'ruin', x: 336, y: 2210 },
        // Eyna: the village of pale long houses, the standing stones
        { kind: 'longhouse', x: 690, y: 2790, rot: 0.1, stone: true }, { kind: 'longhouse', x: 718, y: 2804, rot: -0.2, stone: true }, { kind: 'longhouse', x: 650, y: 2816, rot: 0.3, stone: true },
        { kind: 'longhouse', x: 662, y: 2842, rot: -0.1, stone: true }, { kind: 'longhouse', x: 692, y: 2850, rot: 0.2, stone: true }, { kind: 'longhouse', x: 722, y: 2842, rot: -0.3, stone: true },
        { kind: 'longhouse', x: 680, y: 2866, rot: 0.4, stone: true, size: 0.85 },
        { kind: 'menhirs', x: 612, y: 2910, n: 6 },
    ],
}];

/** The western sea: everything west of the continent's coast (x < 1251), with the Skellige
 *  islands cut out of it as land (ATLAS_REGIONS skellige land). The continent's west coast is
 *  the east edge of this rectangle; the board's north/east/south edges are open land. */
export const WEST_SEA = [[0, 0], [1251, 0], [1251, 3307], [0, 3307]];

/** Mountain massifs: [x, y, radius px, height world units]. Peaks are spaced along each ridge
 *  (the Blue Mountains of Kaer Morhen and Hengfors, Haern Caduch, Beauclair, Bechelt Nar, the
 *  Doldet bowl, Ard Modron, the Skellige snowy peaks); the field sums their cones with ridged
 *  noise, so a massif reads as one range, not as spikes. */
export const PEAKS = [
    // the Blue Mountains: Kaer Morhen (3) and Hengfors (2)
    [3600, 200, 250, 0.660], [3500, 350, 200, 0.572], [3700, 300, 180, 0.528], [3400, 250, 150, 0.440],
    [3650, 150, 120, 0.484], [3550, 450, 140, 0.396],
    [2400, 300, 150, 0.484], [2550, 350, 130, 0.440], [2500, 450, 120, 0.396], [2350, 400, 100, 0.352],
    // Ban Ard (4) hill
    [3750, 550, 100, 0.352], [3700, 650, 80, 0.264],
    // Haern Caduch (10)
    [2350, 1750, 140, 0.528], [2450, 1850, 120, 0.440], [2300, 1900, 100, 0.352],
    // Vengerberg (8) hills, Bechelt Nar (0) slope
    [3450, 950, 120, 0.308], [3550, 1100, 100, 0.264],
    [3800, 1500, 140, 0.440], [3950, 1600, 100, 0.308],
    // Beauclair (11) snowy slope
    [3350, 1750, 150, 0.572], [3450, 1900, 120, 0.396],
    // the Doldet (13) bowl: a ring of snowy peaks round the town
    [1700, 2600, 150, 0.528], [1900, 2600, 150, 0.528], [1750, 2800, 130, 0.440], [1900, 2800, 130, 0.440],
    // Ard Modron (18) under its dark rock
    [3700, 3000, 140, 0.572], [3850, 3100, 120, 0.440], [3650, 3150, 100, 0.352],
    // Skellige: Ard Skellig (19) snowy peaks, the Isle of Mists (20) horseshoe, Eyna (21) rocks
    [500, 1700, 120, 0.572], [600, 1650, 100, 0.484], [450, 1800, 90, 0.396],
    [300, 2150, 80, 0.440], [350, 2200, 70, 0.396], [300, 2250, 60, 0.308],
    [700, 2900, 60, 0.220],
    // the board's open edges: the northern Blue Mountains, the east and the south hills
    [2000, 100, 200, 0.440], [3000, 80, 200, 0.484],
    [4050, 1500, 150, 0.396],
    [3000, 3250, 150, 0.352],
    // gentle hills: Cintra (9), the Novigrad (6) temple hill, the Kaer Seren (1) shore, Gorthur (15), Stygga (17)
    [1500, 1650, 100, 0.220], [1788, 764, 80, 0.264], [1550, 450, 100, 0.220], [3800, 2500, 100, 0.176], [3185, 3200, 100, 0.176],
];

/** Woods: irregular polygons where low-poly firs grow and the forest floor is dark. Brokilon
 *  between Novigrad, Vizima and Cintra; the Vengerberg and Haern Caduch woods; the dark Duvod
 *  and Stygga forests; the Kaer Morhen valley; small Skellige valley woods. */
export const FORESTS = [
    [[1500, 900], [1850, 850], [2200, 900], [2500, 950], [2550, 1150], [2450, 1400], [2200, 1550], [1900, 1600], [1650, 1500], [1500, 1300], [1450, 1100]],
    [[3300, 1000], [3550, 950], [3800, 1000], [3850, 1250], [3700, 1450], [3450, 1450], [3300, 1250]],
    [[2200, 1800], [2450, 1750], [2700, 1800], [2750, 2050], [2600, 2250], [2350, 2250], [2200, 2050]],
    [[1900, 2900], [2200, 2850], [2500, 2900], [2550, 3150], [2400, 3300], [2050, 3300], [1900, 3150]],
    [[2950, 2950], [3200, 2900], [3400, 2950], [3450, 3200], [3250, 3300], [3000, 3300], [2950, 3150]],
    [[3050, 250], [3350, 200], [3650, 250], [3700, 450], [3500, 600], [3200, 550], [3050, 400]],
    [[3600, 500], [3800, 500], [3850, 650], [3650, 700], [3550, 600]],
    [[1300, 1650], [1500, 1600], [1600, 1750], [1500, 1900], [1350, 1850]],
    [[450, 1700], [600, 1680], [680, 1750], [650, 1850], [500, 1850], [420, 1780]],
    [[300, 2150], [350, 2130], [370, 2200], [340, 2250], [295, 2220]],
    [[620, 2780], [720, 2760], [760, 2850], [700, 2920], [620, 2900], [590, 2830]],
    [[3600, 2300], [3800, 2300], [3850, 2450], [3650, 2500]],
];

/** Rivers: polylines carved into the field (the Pontar through Vizima and Novigrad to the sea,
 *  the Yaruga through Cintra, the Buina from Haern Caduch, the Doldet and Ard Modron streams,
 *  two Skellige brooks). w is the bed width in design pixels. */
export const RIVERS = [
    { pts: [[4096, 1050], [3800, 1100], [3400, 1080], [3000, 1040], [2490, 1070], [2100, 1040], [1703, 1013], [1400, 990], [1150, 960]], w: 18 },
    { pts: [[1750, 3307], [1680, 2900], [1600, 2400], [1500, 2000], [1424, 1778], [1350, 1500], [1300, 1250], [1250, 1050]], w: 16 },
    { pts: [[2539, 1977], [2500, 1650], [2450, 1350], [2420, 1100]], w: 12 },
    { pts: [[1810, 2705], [1700, 2900], [1620, 3100], [1580, 3307]], w: 10 },
    { pts: [[3936, 3237], [3880, 3000], [3800, 2700], [3720, 2480]], w: 10 },
    { pts: [[550, 1750], [500, 1700], [450, 1650]], w: 8 },
    { pts: [[330, 2180], [320, 2120], [310, 2080]], w: 8 },
];

/** Snowfields: ellipses where snow lies low (the Kaer Seren shore, Kaer Morhen, the Doldet bowl,
 *  Beauclair, the Skellige peaks, Ard Modron, Haern Caduch). Everywhere else snow follows height. */
export const SNOW = [
    { x: 1550, y: 450, rx: 200, ry: 150 }, { x: 3600, y: 200, rx: 300, ry: 250 },
    { x: 1810, y: 2700, rx: 250, ry: 250 }, { x: 3378, y: 1820, rx: 200, ry: 200 },
    { x: 550, y: 1750, rx: 250, ry: 200 }, { x: 330, y: 2180, rx: 150, ry: 150 },
    { x: 3750, y: 3060, rx: 200, ry: 150 }, { x: 2400, y: 1800, rx: 180, ry: 150 },
];

/** Small inland lakes as circles (the Gorthur Gvaed lake is in ATLAS_REGIONS sea). */
const circle = (x, y, r, n = 10) => Array.from({ length: n }, (_, i) => {
    const a = i / n * Math.PI * 2;
    return [Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r)];
});
export const LAKES = [circle(600, 1750, 40), circle(700, 2850, 50), circle(330, 2180, 25)];

/** Water level and the land base, world units (the field's sea sits just under the land). */
export const WATER_Y = 0.033;
export const BASE_Y = 0.062;
export const MAX_H = 0.66;
/** Terrain grid step, design pixels per cell. */
export const STEP = 8;
