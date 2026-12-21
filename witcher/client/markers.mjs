// Closed taverns and face-down legendary ruins are independent board markers.
// A mage player carries school=<mageId> and mage=true in the game state. The board marker needs
// both identities split: the printed medallion at the chosen home shows that SCHOOL's crest
// (wolf at Kaer Morhen, cat at Stigga, ...), while the ability decal in the fourth cell needs
// the mage id. (Passing school through as-is drew the mage's own token over the medallion and
// left specDecal(loc, true) with no ink — no ability icon at all.) Homes per rules-data SCHOOLS
// (checked by test): manticore 0, griffin 1, wolf 3, bear 10, viper 15, cat 17.
const CREST_BY_HOME = { 0: 'manticore', 1: 'griffin', 3: 'wolf', 10: 'bear', 15: 'viper', 17: 'cat' };

export function specialLocationMarkers(view) {
    const markers = ((view.legend && view.legend.ruins) || []).map(loc => ({ key: `r${loc}`, loc, color: '#8c8272', ruin: true }));
    for (const p of view.players || []) if (p.mage && p.home != null) markers.push({ key: `mage-home-${p.seat}-${p.home}`, loc: p.home, color: '#a89a80', school: CREST_BY_HOME[p.home] || p.school, mage: p.school, mageHome: true });
    if (view.closedTavern != null) markers.push({ key: `tavern-${view.closedTavern}`, loc: view.closedTavern, color: '#71372c', tavern: true });
    // Ciri starts in Kaer Morhen: her Elder Blood icon replaces the wolf school's fourth symbol there.
    for (const p of view.players || []) if (p.school === 'ciri' && p.home != null) markers.push({ key: 'ciri-spec', loc: p.home, color: '#d9dde6', ciriSpec: true });
    return markers;
}

export function markerArtwork(marker) {
    return marker.ruin ? 'ruin-city' : marker.tavern ? 'ruin-tavern' : marker.vuln ? 'vuln-' + marker.terrain : marker.quest ? 'quest' : marker.hunt ? (marker.mon ? 'hunt-' + marker.mon : 'hunt') : marker.school;
}
