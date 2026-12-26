// paint.mjs — detailed paint for single body parts of a workshop character.
// The server, the table and the workshop share this vocabulary.
//
// A character's paint zones (CHARACTERS[*].zones, e.g. "armor") still colour whole layers. Inside a
// zone, each mesh also belongs to a body region at rest (head, torso, arms, legs, feet), so the
// player can paint the sleeves apart from the chest. A detailed part is keyed by its zone and region
// and lives in the same colours object as the zone keys:
//   "armor/arms"      primary colour, #rrggbb
//   "armor/arms~p"    pattern id (PAINT_PATTERNS)
//   "armor/arms~2"    second colour, used by every pattern except "solid"

export const PAINT_REGIONS = [
    { id: 'head', label: 'Голова' },
    { id: 'torso', label: 'Туловище' },
    { id: 'arms', label: 'Рукава и руки' },
    { id: 'legs', label: 'Ноги' },
    { id: 'feet', label: 'Ступни' },
];

export const PAINT_PATTERNS = [
    { id: 'solid', label: 'Сплошной' },
    { id: 'gradient', label: 'Градиент' },
    { id: 'stripes', label: 'Полосы' },
    { id: 'diagonal', label: 'Диагональ' },
    { id: 'checker', label: 'Клетка' },
    { id: 'dots', label: 'Горох' },
];

const HEX = /^#[0-9a-fA-F]{6}$/;
const KEY = /^([A-Za-z0-9_]+)\/([a-z]+)(?:~(p|2))?$/;

/** Body region of a mesh at rest, from its height (y) and its distance from the middle line (|x|).
 *  Heights are in the built model's units: feet < 0.25, legs < 0.95, torso < 1.45, head above.
 *  Anything at least 0.3 out to the side and above the knee is an arm (sleeve, glove, shoulder). */
export function regionOf(x, y) {
    if (y < 0.25) return 'feet';
    if (Math.abs(x) >= 0.3 && y >= 0.6) return 'arms';
    if (y < 0.95) return 'legs';
    if (y < 1.45) return 'torso';
    return 'head';
}

/** The key of one detailed part. `field` is '' (colour), 'p' (pattern) or '2' (second colour). */
export function detailKey(zone, region, field = '') {
    return zone + '/' + region + (field ? '~' + field : '');
}

/** Split a detailed key back into its parts, or null for anything that is not one. */
export function parseDetailKey(key) {
    const m = KEY.exec(String(key));
    return m ? { zone: m[1], region: m[2], field: m[3] || '' } : null;
}

/** Keep only well-formed detailed entries that belong to one of the character's zones.
 *  Used by the server on every colour message, so nothing malformed is ever broadcast. */
export function sanitizePaint(colors, zoneIds) {
    const out = {};
    if (!colors || typeof colors !== 'object') return out;
    const regions = new Set(PAINT_REGIONS.map(r => r.id));
    const patterns = new Set(PAINT_PATTERNS.map(p => p.id));
    for (const [key, value] of Object.entries(colors)) {
        const p = parseDetailKey(key);
        if (!p || !zoneIds.includes(p.zone) || !regions.has(p.region)) continue;
        if (p.field === 'p') { if (patterns.has(value)) out[key] = value; }
        else if (typeof value === 'string' && HEX.test(value)) out[key] = value.toLowerCase();
    }
    return out;
}
