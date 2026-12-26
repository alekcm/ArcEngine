// What the table knows about one monster's tokens, and what only its owner knows about them.
// A vulnerability token and a hunt token both lie on the map and everyone sees where; a track token
// (жетон следа) is kept face down by the witcher who took it, so the panel shows only the seat's own
// one — another player's hunt must not light up my monster.

/** Hunt tokens of a terrain that lie on the table: their location is printed on the map. */
export function huntTokens(view, terrain) {
    const out = [];
    for (const p of view.players || []) {
        for (const h of p.hunts || []) if (h.terrain === terrain) out.push({ seat: p.seat, name: p.name, loc: h.loc, gold: h.gold });
    }
    return out;
}

/**
 * The tokens of one monster as `seat` sees them:
 *   vuln — the face-down vulnerability token on the table (public) and its location;
 *   hunts — hunt tokens at a location (public, may belong to anyone);
 *   trail — my own track token next to this monster (it decides who strikes first in a fight);
 *   vulnCount — how many vulnerability tokens of this terrain I have collected.
 */
export function monsterTokens(view, terrain, seat = null) {
    const players = view.players || [];
    const mine = seat != null && seat >= 0 ? players[seat] || null : null;
    const vuln = (view.vulnBoard || []).find((x) => x.terrain === terrain) || null;
    const hunts = huntTokens(view, terrain).map((h) => ({ ...h, own: h.seat === seat }));
    return {
        vuln: vuln ? { loc: vuln.loc } : null,
        hunts,
        trail: !!(mine && mine.trackTokens && mine.trackTokens[terrain]),
        vulnCount: mine ? (mine.vulns || []).filter((x) => x.terrain === terrain).length : 0,
    };
}
