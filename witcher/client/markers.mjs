// Closed taverns and face-down legendary ruins are independent board markers.
// A mage player carries school=<mageId> and mage=true in the game state. Two different things
// hang off the marker: the medallion decal at the chosen home is the MAGE's own token
// (alzur.png — blue sun, ardea.png — moon, ...; sized to sit inside the printed rim, see
// SCHOOL_CREST in board.js), and the ability decal in the fourth cell needs the mage id for its
// ink geometry. Passing p.mage (the boolean true) through left specDecal(loc, true) with no
// ink — the ability icon was never created at all.
export function specialLocationMarkers(view) {
    const markers = ((view.legend && view.legend.ruins) || []).map(loc => ({ key: `r${loc}`, loc, color: '#8c8272', ruin: true }));
    for (const p of view.players || []) if (p.mage && p.home != null) markers.push({ key: `mage-home-${p.seat}-${p.home}`, loc: p.home, color: '#a89a80', school: p.school, mage: p.school, mageHome: true });
    if (view.closedTavern != null) markers.push({ key: `tavern-${view.closedTavern}`, loc: view.closedTavern, color: '#71372c', tavern: true });
    // Ciri starts in Kaer Morhen: her Elder Blood icon replaces the wolf school's fourth symbol there.
    for (const p of view.players || []) if (p.school === 'ciri' && p.home != null) markers.push({ key: 'ciri-spec', loc: p.home, color: '#d9dde6', ciriSpec: true });
    return markers;
}

export function markerArtwork(marker) {
    // A hunt token shows the hunted monster's face with the gold coin as a small corner badge
    // (tokens/hunt-MON-*.png); a track token whose monster is not known keeps the plain coin.
    if (marker.hunt) return marker.mon ? `hunt-${marker.mon}` : 'hunt';
    return marker.ruin ? 'ruin-city' : marker.tavern ? 'ruin-tavern' : marker.vuln ? 'vuln-' + marker.terrain : marker.quest ? 'quest' : marker.school;
}
