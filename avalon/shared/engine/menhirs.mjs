import { LOCATION_COORDS, areLocationsAdjacent } from './locations.mjs';

/**
 * Initializes starting menhir at Cuanacht (location 101).
 */
export function initMenhirs(playerCount = 1) {
  const startingDial = Math.max(3, 8 - playerCount);
  return [
    {
      id: 'menhir_101',
      locationId: 101,
      dial: startingDial,
      hasCounter: true,
      model: '/data/3d/models/menhir1.obj'
    }
  ];
}

/**
 * Checks if a given location is within safe reach of ANY active menhir.
 * A location is safe if Chebyshev distance <= 1 from an active menhir.
 */
export function isLocationProtectedByMenhir(locationId, menhirs) {
  const targetCoord = LOCATION_COORDS[locationId];
  if (!targetCoord) return true;

  for (const m of menhirs) {
    const mCoord = LOCATION_COORDS[m.locationId];
    if (!mCoord) continue;
    const dx = Math.abs(targetCoord.x - mCoord.x);
    const dy = Math.abs(targetCoord.y - mCoord.y);
    if (dx <= 1 && dy <= 1) {
      return true;
    }
  }
  return false;
}

/**
 * Executes morning menhir decay (Фаза рассвета).
 * Returns { menhirs, extinguished, lostLocations }
 */
export function decayMenhirsAtDawn(menhirs, locations, players) {
  const extinguished = [];
  const updatedMenhirs = [];

  for (const m of menhirs) {
    if (m.dial > 1) {
      updatedMenhirs.push({ ...m, dial: m.dial - 1 });
    } else if (m.dial === 1 && m.hasCounter) {
      // Remove dial counter; stays for one last day
      updatedMenhirs.push({ ...m, dial: 0, hasCounter: false });
    } else {
      // Menhir was already at 0 without counter -> extinguished!
      extinguished.push(m.locationId);
    }
  }

  // Remove locations that are no longer protected
  const lostLocations = [];
  const updatedLocations = { ...locations };

  for (const [idStr, loc] of Object.entries(updatedLocations)) {
    const locId = parseInt(idStr, 10);
    if (!isLocationProtectedByMenhir(locId, updatedMenhirs)) {
      lostLocations.push(locId);
      delete updatedLocations[locId];
    }
  }

  // If players were on lost locations, move them to nearest protected location and apply horror
  const updatedPlayers = players.map(p => {
    if (lostLocations.includes(p.locationId)) {
      // Find nearest active location
      const fallback = updatedMenhirs[0] ? updatedMenhirs[0].locationId : 101;
      return {
        ...p,
        locationId: fallback,
        terror: Math.min(p.maxTerror, p.terror + 2),
        health: Math.max(1, p.health - 2)
      };
    }
    return p;
  });

  return {
    menhirs: updatedMenhirs,
    extinguished,
    lostLocations,
    locations: updatedLocations,
    players: updatedPlayers
  };
}

/**
 * Activates a Menhir at a given location.
 */
export function activateMenhir(state, locationId, activatingPlayerIndex) {
  const player = state.players[activatingPlayerIndex];
  const loc = state.locations[locationId];
  if (!loc) throw new Error('Локация не найдена');

  // Menhir costs
  const playerCount = state.players.length;
  const dial = Math.max(3, 8 - playerCount);

  // Check if already active
  const existingIndex = state.menhirs.findIndex(m => m.locationId === locationId);
  if (existingIndex >= 0) {
    // Recharge existing menhir
    state.menhirs[existingIndex].dial = dial;
    state.menhirs[existingIndex].hasCounter = true;
    return { recharged: true, dial };
  }

  // Add new menhir figurine
  const modelIndex = (state.menhirs.length % 3) + 1;
  state.menhirs.push({
    id: `menhir_${locationId}`,
    locationId,
    dial,
    hasCounter: true,
    model: `/data/3d/models/menhir${modelIndex}.obj`
  });

  return { recharged: false, dial };
}
