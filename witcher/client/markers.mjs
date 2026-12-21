// Closed taverns and face-down legendary ruins are independent board markers.
export function specialLocationMarkers(view) {
    const markers = ((view.legend && view.legend.ruins) || []).map(loc => ({ key: `r${loc}`, loc, color: '#8c8272', ruin: true }));
    for (const p of view.players || []) if (p.mage && p.home != null) markers.push({ key: `mage-home-${p.seat}-${p.home}`, loc: p.home, color: '#a89a80', school: p.school, mage: p.mage, mageHome: true });
    if (view.closedTavern != null) markers.push({ key: `tavern-${view.closedTavern}`, loc: view.closedTavern, color: '#71372c', tavern: true });
    return markers;
}

export function markerArtwork(marker) {
    return marker.ruin ? 'ruin-city' : marker.tavern ? 'ruin-tavern' : marker.vuln ? 'vuln-' + marker.terrain : marker.quest ? 'quest' : marker.school;
}
