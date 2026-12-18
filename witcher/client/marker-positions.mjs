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
    1: [-170, 20], 5: [-170, 25], 6: [-180, -120], 9: [-170, 25],
    12: [-170, 25], 13: [-170, 25], 19: [165, 20], 20: [165, 20], 21: [165, 20],
    30: [230, 20], 31: [275, 20], 32: [275, 20], 33: [275, 20], 34: [275, 20], 35: [275, 20],
});
export function shipOffset(loc) { return SHIP_OFFSETS[loc] || [-170, 25]; }
