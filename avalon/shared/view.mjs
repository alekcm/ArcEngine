/**
 * Creates client view tailored for a particular player seat.
 */
export function viewFor(state, seatIndex = 0) {
  if (!state) return null;

  return {
    day: state.day,
    phase: state.phase,
    activePlayerIndex: state.activePlayerIndex,
    isMyTurn: state.activePlayerIndex === seatIndex,
    currentChapter: state.currentChapter,
    currentMission: state.currentMission,
    currentEvent: state.currentEvent,
    achievements: Array.from(state.achievements || []),
    secrets: Array.from(state.secrets || []),
    locations: state.locations,
    menhirs: state.menhirs,
    players: state.players.map((p, idx) => ({
      seatIndex: p.seatIndex,
      id: p.id,
      name: p.name,
      title: p.title,
      color: p.color,
      colorCode: p.colorCode,
      model: p.model,
      texture: p.texture,
      health: p.health,
      maxHealth: p.maxHealth,
      energy: p.energy,
      maxEnergy: p.maxEnergy,
      terror: p.terror,
      maxTerror: p.maxTerror,
      traits: p.traits,
      resources: p.resources,
      action: p.action,
      flaw: p.flaw,
      locationId: p.locationId,
      passed: p.passed,
      items: p.items,
      equipped: p.equipped,
      // Only reveal hand to owner or all in co-op
      combatHand: p.combatHand,
      diplomacyHand: p.diplomacyHand,
      combatDeckCount: p.combatDeck.length,
      diplomacyDeckCount: p.diplomacyDeck.length
    })),
    activeCombat: state.activeCombat,
    activeDiplomacy: state.activeDiplomacy,
    activeJournal: state.activeJournal,
    log: state.log.slice(-50)
  };
}
