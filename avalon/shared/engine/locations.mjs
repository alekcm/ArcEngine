import { LOCATIONS } from '../data/cards-catalog.mjs';

// Coordinates on the 3D table grid (x, y)
export const LOCATION_COORDS = {
  101: { x: 0, y: 0 },
  102: { x: 0, y: 1 },
  103: { x: -1, y: 0 },
  104: { x: 1, y: 0 },
  105: { x: 0, y: -1 },
  106: { x: 1, y: 1 },
  107: { x: -1, y: -1 },
  108: { x: -1, y: -2 },
  109: { x: 0, y: -2 },
  110: { x: 1, y: -2 },
  117: { x: -2, y: 1 },
  120: { x: -2, y: 0 },
  121: { x: 0, y: 0 },
  122: { x: 0, y: 1 },
  123: { x: 1, y: 0 },
  131: { x: -2, y: 2 },
  134: { x: -2, y: -1 },
  137: { x: -2, y: 2 },
  142: { x: 2, y: 0 },
  147: { x: -1, y: 2 },
  152: { x: 0, y: 2 },
  175: { x: -1, y: 3 },
  180: { x: 2, y: 2 },
  190: { x: 2, y: 3 },
  195: { x: 2, y: 3 },
  199: { x: 3, y: 3 }
};

/**
 * Checks if two location numbers are directly adjacent (orthogonally).
 */
export function areLocationsAdjacent(fromId, toId) {
  const from = LOCATIONS[fromId];
  if (!from) return false;
  if (from.n === toId || from.s === toId || from.w === toId || from.e === toId) return true;

  // Coordinate check fallback
  const c1 = LOCATION_COORDS[fromId];
  const c2 = LOCATION_COORDS[toId];
  if (!c1 || !c2) return false;
  const dx = Math.abs(c1.x - c2.x);
  const dy = Math.abs(c1.y - c2.y);
  return (dx === 1 && dy === 0) || (dx === 0 && dy === 1);
}

/**
 * Initializes the locations map on game start.
 * Starts with location 101 and its 4 adjacent locations revealed.
 */
export function initLocations() {
  const revealed = {};
  const activeIds = [101, 102, 103, 104, 105];

  for (const id of activeIds) {
    const def = LOCATIONS[id];
    revealed[id] = {
      id,
      name: def ? def.name : `Локация ${id}`,
      action: def ? def.action : null,
      hasMenhir: !!(def && def.hasMenhir),
      hasDream: !!(def && def.hasDream),
      cardId: def ? def.cardId : null,
      image: def ? def.image : `/images/loc_${id}.jpg`,
      coords: LOCATION_COORDS[id] || { x: 0, y: 0 },
      isRevealed: true,
      timeCounters: 0
    };
  }
  return revealed;
}

/**
 * Reveals adjacent locations around an activated menhir.
 */
export function revealAroundMenhir(locations, centerId) {
  const centerCoord = LOCATION_COORDS[centerId] || { x: 0, y: 0 };
  const newlyRevealed = [];

  for (const [idStr, coord] of Object.entries(LOCATION_COORDS)) {
    const id = parseInt(idStr, 10);
    const dx = Math.abs(coord.x - centerCoord.x);
    const dy = Math.abs(coord.y - centerCoord.y);
    // Chebyshev distance <= 1 (includes diagonals as per rulebook p. 8: "граничит по горизонтали, вертикали или диагонали")
    if (dx <= 1 && dy <= 1) {
      if (!locations[id]) {
        const def = LOCATIONS[id];
        locations[id] = {
          id,
          name: def ? def.name : `Локация ${id}`,
          action: def ? def.action : null,
          hasMenhir: !!(def && def.hasMenhir),
          hasDream: !!(def && def.hasDream),
          cardId: def ? def.cardId : null,
          image: def ? def.image : `/images/loc_${id}.jpg`,
          coords: coord,
          isRevealed: true,
          timeCounters: 0
        };
        newlyRevealed.push(id);
      }
    }
  }
  return newlyRevealed;
}
