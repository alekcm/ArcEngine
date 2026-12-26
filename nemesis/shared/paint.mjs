// paint.mjs — detailed paint for single geometric parts of a workshop character.
// The server, the table and the workshop share this vocabulary.
//
// A character's paint zones (CHARACTERS[*].zones, e.g. "armor") still colour whole layers. Inside a zone,
// every mesh is its own paint part. A part is named by where it sits on the figure at rest, so the left
// and right sleeve, and the upper and lower arm, are separate parts:
//   "armor/-0.38,1.84,0.00"        primary colour, #rrggbb
//   "armor/-0.38,1.84,0.00~p"      pattern id (PAINT_PATTERNS)
//   "armor/-0.38,1.84,0.00~2"      second colour, used by every pattern except "solid"
//   "armor/-0.38,1.84,0.00~s"      pattern scale (PAINT_SCALES): how many repeats on the part
//   "armor/-0.38,1.84,0.00~h"      1 = the part is hidden
//   "armor/-0.38,1.84,0.00~g"      1 = the part glows, 0 = it does not (no key: the built default)
// Every mesh of a figure that is not in one of its paint zones belongs to the zone "trim" (masks, weapon
// parts, straps, cables). Its colours are the built ones until it is painted.
// Two meshes that sit on exactly the same spot share one part; the second one gets a "#2" suffix.

export const PAINT_PATTERNS = [
    { id: 'solid', label: 'Сплошной' },
    { id: 'gradient', label: 'Градиент' },
    { id: 'stripes', label: 'Полосы' },
    { id: 'diagonal', label: 'Диагональ' },
    { id: 'checker', label: 'Клетка' },
    { id: 'dots', label: 'Горох' },
];

/** Colours offered for "trim" parts, which have no zone palette of their own. */
export const TRIM_PRESETS = ['#1a1d21', '#3a424b', '#8c96a0', '#e6e9ec', '#b5372c', '#c9a227', '#3f7fbf', '#3bff7a', '#ffffff'];

/** The paint zone of every mesh that is not in one of the character's zones. */
export const TRIM_ZONE = 'trim';

/** How many repeats of the pattern fit on one part. 1 is the default. */
export const PAINT_SCALES = [0.5, 1, 2, 4];

const HEX = /^#[0-9a-fA-F]{6}$/;
const PART = '-?\\d+\\.\\d{2},-?\\d+\\.\\d{2},-?\\d+\\.\\d{2}(?:#\\d+)?';
const KEY = new RegExp('^([A-Za-z0-9_]+)\\/(' + PART + ')(?:~(p|2|s|h|g))?$');

/** The id of a mesh part from its centre at rest (world units of the built model). */
export function partId(x, y, z) {
    const f = v => (Math.round(v * 100) / 100 + 0).toFixed(2);   // +0 turns -0 into 0
    return f(x) + ',' + f(y) + ',' + f(z);
}

/** The key of one detailed part. `field` is '' (colour), 'p', '2', 's' or 'h'. */
export function detailKey(zone, id, field = '') {
    return zone + '/' + id + (field ? '~' + field : '');
}

/** Split a detailed key back into its parts, or null for anything that is not one. */
export function parseDetailKey(key) {
    const m = KEY.exec(String(key));
    return m ? { zone: m[1], id: m[2], field: m[3] || '' } : null;
}

/** Keep only well-formed detailed entries that belong to one of the character's zones.
 *  Used by the server on every colour message, so nothing malformed is ever broadcast. */
export function sanitizePaint(colors, zoneIds) {
    const out = {};
    if (!colors || typeof colors !== 'object') return out;
    const patterns = new Set(PAINT_PATTERNS.map(p => p.id));
    for (const [key, value] of Object.entries(colors)) {
        const p = parseDetailKey(key);
        if (!p || !zoneIds.includes(p.zone)) continue;
        if (p.field === 'p') { if (patterns.has(value)) out[key] = value; }
        else if (p.field === 's') { if (PAINT_SCALES.includes(Number(value))) out[key] = Number(value); }
        else if (p.field === 'h') { if (value === 1 || value === true || value === '1') out[key] = 1; }
        else if (p.field === 'g') { if (value === 0 || value === 1) out[key] = value; }
        else if (typeof value === 'string' && HEX.test(value)) out[key] = value.toLowerCase();
    }
    return out;
}
