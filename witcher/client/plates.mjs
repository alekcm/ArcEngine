// The printed city plates (name, ability panel, price strip, location badge) and the school
// medallions must read as printed: the ground under them is dead level, whatever the painted
// height field or the hand sculpt says, and no castle plinth may spread over them.
// Image pixels of continent.jpg (4096 × 3370).

import { PLAIN } from './relief-height.mjs';

/** Plain land (the plain's height above the board, see PLAIN), and the flat board itself
 *  (plates that lie mostly on water). */
const LAND = PLAIN, SEA = 0;
/** Width of the slope from a level plate back to the surrounding terrain. */
const FADE = 30;

const plate = (kind, level, rect, badge) => ({ kind, level, rect, badge });
/** rect: [left, top of the name banner, right, bottom]; badge: [x, y, radius]. */
export const PLATES = [
    plate('becheltNar', LAND, [3634, 1733, 4024, 1935], [3696, 1730, 66]),
    plate('kaerSeren', SEA, [1363, 513, 1768, 713], [1429, 507, 70]),
    plate('hengfors', LAND, [2320, 459, 2700, 641], [2639, 465, 65]),
    plate('kaerMorhen', LAND, [3466, 294, 3851, 500], [3786, 323, 66]),
    plate('banArd', LAND, [3569, 662, 3964, 855], [3899, 666, 69]),
    plate('cidaris', SEA, [1204, 1194, 1629, 1390], [1265, 1195, 65]),
    plate('novigrad', LAND, [1632, 938, 2052, 1146], [1696, 938, 68]),
    plate('vizima', LAND, [2170, 995, 2560, 1195], [2492, 995, 68]),
    plate('vengerberg', LAND, [3331, 1132, 3721, 1329], [3655, 1126, 68]),
    plate('cintra', SEA, [1361, 1697, 1753, 1900], [1424, 1692, 67]),
    plate('haernCaduch', LAND, [2218, 1892, 2608, 2096], [2544, 1894, 65]),
    plate('beauclair', LAND, [3209, 1950, 3594, 2145], [3528, 1945, 67]),
    plate('glenmore', SEA, [1514, 2268, 1926, 2474], [1580, 2276, 70]),
    plate('doldet', LAND, [1629, 2783, 2042, 2991], [1693, 2791, 68]),
    plate('lokIhor', LAND, [2499, 2629, 2886, 2829], [2820, 2630, 68]),
    plate('gorthurGvaed', LAND, [3674, 2482, 4061, 2688], [3995, 2486, 68]),
    plate('duvod', LAND, [1912, 3128, 2307, 3320], [2240, 3130, 67]),
    plate('stygga', LAND, [2867, 3063, 3254, 3267], [3188, 3060, 67]),
    plate('ardModron', LAND, [3632, 3139, 4017, 3336], [3953, 3141, 67]),
];
/** School medallions: [x, y, radius, level]. */
export const MEDALLIONS = [
    [3762, 141, 72, LAND], [2533, 1747, 70, LAND], [3716, 1576, 70, LAND],
    [1447, 345, 68, SEA], [3944, 2312, 58, LAND], [3162, 2930, 64, LAND],
];

const smooth = (t) => t * t * (3 - 2 * t);
const rectDist = (x, y, [x0, y0, x1, y1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));

/** The height h at image pixel (x, y), levelled under the plates and medallions. */
export function levelPlates(x, y, h) {
    // the zone that claims the point most strongly wins; neighbours never add up
    let best = 0, level = 0;
    const claim = (d, l) => {
        if (d >= FADE) return;
        const w = d <= 0 ? 1 : smooth(1 - d / FADE);
        if (w > best) { best = w; level = l; }
    };
    for (const p of PLATES) claim(Math.min(rectDist(x, y, p.rect), Math.hypot(x - p.badge[0], y - p.badge[1]) - p.badge[2]), p.level);
    for (const [mx, my, r, l] of MEDALLIONS) claim(Math.hypot(x - mx, y - my) - r, l);
    return best ? h + (level - h) * best : h;
}

/** Is (x, y) on a printed plate or medallion (with a margin)? Nothing is planted there. */
export function onPlate(x, y, margin = 10) {
    return PLATES.some(p => rectDist(x, y, p.rect) <= margin || Math.hypot(x - p.badge[0], y - p.badge[1]) <= p.badge[2] + margin)
        || MEDALLIONS.some(([mx, my, r]) => Math.hypot(x - mx, y - my) <= r + margin);
}
