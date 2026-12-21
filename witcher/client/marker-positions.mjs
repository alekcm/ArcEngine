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

// The mage's special-ability tile replaces the fourth (rightmost) symbol printed on the school's
// parchment skill plate. The tile's FRAME is fitted onto the printed symbol: centre = the
// symbol's bbox centre, frame box = the symbol's bbox plus a small even margin. Centres/sizes
// measured on the rendered board (printed glyph ink vs the projected cell point, per school).
export const MAGE_SPEC_CELLS = Object.freeze({
    0: { cx: 3981, cy: 1834, w: 48, h: 50 },    // Becheltnar (flask)
    1: { cx: 1713, cy: 612, w: 49, h: 47 },     // Kaer Seren (diamond)
    3: { cx: 3728, cy: 395, w: 47, h: 48 },     // Kaer Morhen (grid)
    10: { cx: 2485, cy: 1993, w: 46, h: 46 },   // Haern Caduch (armour)
    15: { cx: 3935, cy: 2585, w: 47, h: 47 },   // Gorthur Gwaed (key)
    17: { cx: 3128, cy: 3168, w: 48, h: 49 },   // Stigga (quill)
});
// Frame border of each ability tile sprite (assets/tokens/spec-<mage>.png) as fractions of the
// square tile, measured from the alpha lines (rows/columns carrying the border stroke): the
// frame is the outermost rectangle (the sprite's inner glyph may overflow it — philippa).
export const SPEC_FRAME = Object.freeze({
    alzur: { x0: 0.150, x1: 0.838, y0: 0.169, y1: 0.844 },     // Thunder
    philippa: { x0: 0.163, x1: 0.819, y0: 0.181, y1: 0.838 },  // Polymorph
    ardea: { x0: 0.150, x1: 0.838, y0: 0.169, y1: 0.856 },     // Levitation
    otar: { x0: 0.144, x1: 0.838, y0: 0.163, y1: 0.850 },      // Teleportation
    gehira: { x0: 0.156, x1: 0.819, y0: 0.175, y1: 0.825 },    // Necromancy
    ciri: { x0: 0.144, x1: 0.825, y0: 0.206, y1: 0.850 },      // Elder Blood (Kaer Morhen cell)
});
/** Flat decal (image px) for a mage's ability tile in a school cell: the tile's FRAME is fitted
 *  into the measured symbol box — frame centre on the printed symbol's centre, frame size within
 *  the box — so the tile covers the printed symbol exactly, clear of the slash and plate edge. */
export function specDecal(loc, mage) {
    const cell = MAGE_SPEC_CELLS[loc];
    const fr = SPEC_FRAME[mage];
    if (!cell || !fr) return null;
    const size = Math.min(cell.w / (fr.x1 - fr.x0), cell.h / (fr.y1 - fr.y0));
    return {
        x: cell.cx - ((fr.x0 + fr.x1) / 2 - 0.5) * size,
        y: cell.cy - ((fr.y0 + fr.y1) / 2 - 0.5) * size,
        size,
    };
}
