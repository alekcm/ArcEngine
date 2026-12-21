// Offsets in continent.jpg pixels from each printed location number to the centres of the
// terrain medallion and the port/duel shield. Measured separately: the scan is not perfectly
// aligned, and the last row of badges is noticeably higher than its number pins.
export const BADGE_OFFSETS = Object.freeze([
    [8, -68], [4, -60], [0, -56], [-2, -70], [12, -70], [-8, -66],
    [-6, -68], [2, -70], [4, -70], [4, -76], [4, -78], [-2, -74],
    [4, -84], [0, -72], [12, -70], [-2, -72], [-4, -84], [4, -72],
    [16, -92], [0, -62], [-4, -76], [2, -92],
]);
// These are the crossed-swords shields, not the separate anchor symbols at ports.
export const SHIELD_OFFSETS = Object.freeze({
    2: [0, 94], 4: [12, 78], 5: [315, 86], 6: [308, 84],
    7: [2, 84], 8: [4, 84], 9: [315, 76], 11: [-2, 78], 12: [315, 70],
    13: [315, 78], 14: [12, 78], 16: [-4, 70], 18: [16, 60],
});

export function markerOffset(loc, shield = false) {
    return (shield ? SHIELD_OFFSETS[loc] : BADGE_OFFSETS[loc]) || (shield ? (loc >= 30 ? [-200, 0] : [90, 80]) : [0, -74]);
}

// Port ships sit in the painted water beside the location, never over the action banner. The
// island-event tiles are off the board and use the same right-hand offset as Skellige ports.
export const SHIP_OFFSETS = Object.freeze({
    1: [-122, 20], 5: [-122, 25], 6: [-140, -84], 9: [-122, 25],
    12: [-122, 25], 13: [-122, 25], 19: [119, 20], 20: [119, 20], 21: [119, 20],
    30: [166, 20], 31: [198, 20], 32: [198, 20], 33: [198, 20], 34: [198, 20], 35: [198, 20],
});
export function shipOffset(loc) { return SHIP_OFFSETS[loc] || [-122, 25]; }

// The mage's special-ability icon replaces the fourth (rightmost) symbol printed on the school's
// parchment skill plate. Geometry measured on continent.jpg per school location: the slash before
// the fourth symbol, the plate's right edge, the symbols row's middle and the plate height (px).
export const MAGE_SPEC_CELLS = Object.freeze({
    0: { slash: 3959, right: 4052, midY: 1850, plateH: 99 },    // Becheltnar
    1: { slash: 1687, right: 1762, midY: 622, plateH: 101 },    // Kaer Seren
    3: { slash: 3713, right: 3811, midY: 418, plateH: 106 },    // Kaer Morhen
    10: { slash: 2454, right: 2551, midY: 2022, plateH: 109 },  // Haern Caduch
    15: { slash: 3913, right: 4028, midY: 2610, plateH: 109 },  // Gorthur Gwaed
    17: { slash: 3100, right: 3204, midY: 3178, plateH: 100 },  // Stigga
});
// Ink bounding box of each processed ability icon (assets/tokens/spec-<mage>.png) as fractions
// of the square tile: size {fw, fh} and ink-centre {cx, cy} (0.5 = tile centre).
export const SPEC_INK = Object.freeze({
    alzur: { fw: 0.719, fh: 0.838, cx: 0.497, cy: 0.488 },     // Thunder
    philippa: { fw: 0.919, fh: 0.906, cx: 0.472, cy: 0.534 },  // Polymorph
    ardea: { fw: 0.85, fh: 0.85, cx: 0.563, cy: 0.45 },        // Levitation
    otar: { fw: 0.725, fh: 0.744, cx: 0.494, cy: 0.497 },      // Teleportation
    gehira: { fw: 0.831, fh: 0.819, cx: 0.422, cy: 0.572 },    // Necromancy
    ciri: { fw: 0.713, fh: 0.719, cx: 0.494, cy: 0.509 },       // Elder Blood (Kaer Morhen cell)
});
/** Flat decal (image px) for a mage's ability icon in a school cell: the ink must stay inside the
 *  cell — clear of the slash on the left and the plate edge on the right — and within the plate. */
export function specDecal(loc, mage) {
    const cell = MAGE_SPEC_CELLS[loc];
    const ink = SPEC_INK[mage];
    if (!cell || !ink) return null;
    const availW = Math.min(58, cell.right - cell.slash - 18);
    const size = Math.min(availW / ink.fw, (cell.plateH * 0.82) / ink.fh);
    const inkCx = cell.slash + 9 + size * ink.fw / 2;
    return {
        x: inkCx - (ink.cx - 0.5) * size,
        y: cell.midY - (ink.cy - 0.5) * size,
        size,
    };
}
