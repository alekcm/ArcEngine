// Where the monster illustration ends on the small monster card: the row where the printed parchment
// panel with the ability text begins. Kept out of the cutter (tools/art.mjs) so the numbers can be
// checked without `sharp`.
//
// The cards of «Упрощённые карты монстров.jpg» are photographed in sleeves, and the panel's top edge
// wanders by up to 115 px from cell to cell: one shared cut is wrong in both directions. At 600 a
// strip of the panel's text showed up under Кащей (MON-29, panel at 523); at 538 the illustration of
// Волколак (MON-12, panel at 678) was cut 140 px short, losing its legs. Measured once by finding the
// step where the picture turns into parchment across the whole card width; cut 4 px above the edge.
// New card on the sheet → add its edge here (assets.test.mjs fails until it is there).
export const MON_PANEL = {
    'MON-01': 646, 'MON-02': 618, 'MON-03': 571, 'MON-04': 578, 'MON-05': 577, 'MON-06': 642,
    'MON-07': 645, 'MON-08': 645, 'MON-09': 645, 'MON-10': 644, 'MON-11': 620, 'MON-12': 678,
    'MON-13': 630, 'MON-14': 617, 'MON-15': 617, 'MON-16': 611, 'MON-17': 613, 'MON-18': 625,
    'MON-19': 636, 'MON-20': 637, 'MON-21': 606, 'MON-22': 607, 'MON-23': 561, 'MON-24': 575,
    'MON-25': 570, 'MON-26': 625, 'MON-27': 641, 'MON-28': 616, 'MON-29': 523, 'MON-30': 604,
};

/** The cut rectangle of a monster inside its 579 × 899 cell: everything above the printed panel. */
export function monsterBox(id) {
    // −26, not −4: under the illustration come the card's own dark frame line and then the panel's
    // tan border, and a 4 px margin still left both of them at the bottom of the frame.
    return { x: 0, y: 0, w: 579, h: (MON_PANEL[id] || 640) - 26 };
}
