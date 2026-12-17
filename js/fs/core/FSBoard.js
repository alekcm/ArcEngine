// FSBoard.js — the board as an object: systems, areas, pieces and the geometry.
//
// The rules engine used to answer "who controls this world", "how many units
// fit here" and "is there a path" in several places (the advance order, the
// effects of the cards, the deploy, the retreat, the view, the server). Each
// copy could drift, and then one map behaved differently from another.
//
// Now there is one Board per state. It owns:
//   * the systems and their areas (the grid from TileGeometry);
//   * the pieces that stand in an area and the control it gives;
//   * the capacity of an area (the world banner plus the modifiers of the
//     order that is being resolved);
//   * the neighbours, the sides, the areas that touch and a path through the
//     friendly areas (warp storms included).
//
// The board never changes the state: it is a read-only view of it. A command
// changes `state`, and the same Board then reads the new picture (the state
// object stays the same); a cloned state gets its own Board.

class Board {
    /** @param {any} state the game state (plain JSON) */
    constructor(state) {
        this.state = state;
    }

    /**
     * The board of a state. WeakMap: a state that is thrown away takes its
     * board with it, a temporary cloned state gets its own board.
     * @param {any} state
     */
    static of(state) {
        let board = Board.cache.get(state);
        if (!board) {
            board = new Board(state);
            Board.cache.set(state, board);
        }
        return board;
    }

    // --- systems and areas ----------------------------------------------------

    get systems() {
        return (this.state && this.state.systems) || [];
    }

    /** @param {string} id */
    system(id) {
        return this.systems.find(s => s.id === id) || null;
    }

    /** @param {any} systemOrId @param {string} pos */
    area(systemOrId, pos) {
        const sys = typeof systemOrId === 'string' ? this.system(systemOrId) : systemOrId;
        return sys ? sys.areas.find(a => a.pos === pos) || null : null;
    }

    /** @param {string} pos */
    areaIndex(pos) {
        return TileGeometry.index(pos);
    }

    /** The order tokens of one system, bottom to top. */
    ordersIn(systemId) {
        const sys = this.system(systemId);
        return sys && sys.tokens ? sys.tokens : [];
    }

    /**
     * The token on top of the pile of a system: only this one may resolve, and
     * only its owner has the system for the turn. Null for an empty pile.
     */
    topOrder(systemId) {
        const tokens = this.ordersIn(systemId);
        return tokens.length ? tokens[tokens.length - 1] : null;
    }

    /** @param {string} systemId @param {string} pos */
    unitsAt(systemId, pos) {
        return (this.state.units || []).filter(u => u.system === systemId && u.area === pos);
    }

    /** All units of one system (both players), in any area. */
    unitsIn(systemId) {
        return (this.state.units || []).filter(u => u.system === systemId);
    }

    /** @param {string} systemId @param {string} pos */
    structuresAt(systemId, pos) {
        return (this.state.structures || []).filter(s => s.system === systemId && s.area === pos);
    }

    /** Is there a structure of anybody on this world? */
    hasStructure(systemId, pos) {
        return (this.state.structures || []).some(s => s.system === systemId && s.area === pos);
    }

    /** @param {string} systemId */
    structuresIn(systemId) {
        return (this.state.structures || []).filter(s => s.system === systemId);
    }

    /** Every player with units or structures here — allies included. */
    warSeatsAt(systemId, pos) {
        const seats = new Set();
        const teams = Teams.of(this.state);
        for (const u of this.unitsAt(systemId, pos)) seats.add(u.seat);
        for (const s of this.structuresAt(systemId, pos)) {
            for (const seat of teams.structureSeats(s)) seats.add(seat);
        }
        return seats;
    }

    /**
     * The sides that stand here: a team of allies is ONE side, so two allies
     * make an area full, never contested. Keys are `Teams.key` values.
     * @returns {Set<string>}
     */
    sidesAt(systemId, pos) {
        const teams = Teams.of(this.state);
        const out = new Set();
        for (const seat of this.warSeatsAt(systemId, pos)) out.add(teams.key(seat));
        return out;
    }

    // --- control --------------------------------------------------------------

    /**
     * Friendly / contested / none, from the point of view of one seat. The
     * allies of a team stand in one area: a foe makes it contested, an ally never
     * does. «none» also covers an area held only by somebody else — callers that
     * need to tell an enemy area from an empty one ask `areaState`.
     */
    control(seat, systemId, pos) {
        const units = this.unitsAt(systemId, pos), structures = this.structuresAt(systemId, pos);
        const teams = Teams.of(this.state);
        const mine = units.some(u => u.seat === seat) || structures.some(s => teams.shares(seat, s));
        if (!mine) return 'none';
        const theirs = units.some(u => teams.isFoe(seat, u.seat)) || structures.some(s => teams.structureIsFoe(seat, s));
        return theirs ? 'contested' : 'friendly';
    }

    /**
     * The state of an area: friendly, enemy, uncontrolled or contested — and, in
     * a team game, allied: held by the allies of the seat without a piece of his
     * own. An allied area is not a foe's (no attack, no strike) and not yet his
     * (no income, no factory): the seat may walk through it, enter it and stand
     * in it beside his ally, and it becomes friendly to him when he does.
     */
    areaState(seat, systemId, pos) {
        const sides = this.sidesAt(systemId, pos);
        if (sides.size > 1) return 'contested';
        if (!sides.size) return 'uncontrolled';
        const teams = Teams.of(this.state);
        const mine = this.unitsAt(systemId, pos).some(u => u.seat === seat)
            || this.structuresAt(systemId, pos).some(x => teams.shares(seat, x));
        if (mine) return 'friendly';
        return sides.has(teams.key(seat)) ? 'allied' : 'enemy';
    }

    /** @param {number} seat @param {string} systemId */
    hasUnitsOrStructures(seat, systemId) {
        // The coalition lays one order for the team: a piece of the teammate counts,
        // including a personal city that stays owned by its builder.
        const teams = Teams.of(this.state);
        const seats = new Set(teams.partners(seat));
        return this.unitsIn(systemId).some(u => seats.has(u.seat))
            || this.structuresIn(systemId).some(s => teams.structureSeats(s).some(owner => seats.has(owner)));
    }


    /** Every area containing pieces of at least two sides (allies are one side). */
    contestedAreas() {
        const out = [];
        for (const sys of this.systems) {
            for (const area of sys.areas) {
                if (this.sidesAt(sys.id, area.pos).size > 1) out.push({ system: sys.id, pos: area.pos });
            }
        }
        return out;
    }

    // --- movement -------------------------------------------------------------

    /**
     * Put a piece into an area. Every way a unit changes its area goes through
     * here — a march, a retreat, a teleport, a unit a card brings into the
     * battle — so the trail of the order (`MarchTrail`) and the troops over the
     * capacity of the new area are never forgotten on one path and remembered
     * on another.
     * @param {any} piece a unit (or a structure) of the state
     * @param {any} dest { system, pos }
     * @param {any} [opts] { seat, note: false }
     * @returns {{ from: any, to: any }} where it stood and where it stands
     */
    moveUnit(piece, dest, opts) {
        if (!piece || !dest) return null;
        const o = opts || {};
        const from = { system: piece.system, pos: piece.area !== undefined ? piece.area : piece.pos };
        const to = {
            system: dest.system !== undefined ? dest.system : from.system,
            pos: dest.pos !== undefined ? dest.pos : (dest.area !== undefined ? dest.area : from.pos),
        };
        if (o.note !== false) {
            MarchTrail.of(this.state).record(o.seat !== undefined ? o.seat : piece.seat, from, to, piece.id);
        }
        piece.system = to.system;
        piece.area = to.pos;
        // A reinforcement token moved out of combat is represented as a board
        // unit until cleanup. If another effect brings it back, its original
        // token slot becomes the sole representation in the contested area.
        const combat = this.state.combat;
        const token = piece.reinforcementCombat;
        if (combat && token && BattleField.of(combat).is(to.system, to.pos)) {
            const tokens = CombatTokens.of(combat);
            if (tokens.returnToBattle(token.side, token.index)) {
                if (piece.routed) tokens.route(token.side, token.index);
                const at = this.state.units.indexOf(piece);
                if (at >= 0) this.state.units.splice(at, 1);
            }
        }
        return { from, to };
    }

    /** Put a piece into an area without remembering the move (setup, undo). */
    placeUnit(piece, dest) {
        return this.moveUnit(piece, dest, { note: false });
    }

    // --- capacity -------------------------------------------------------------

    /**
     * How many more units of ONE side can finish an Advance movement here: the
     * five-unit limit is common to the allies of a team. The movement limit is
     * distinct from the printed area capacity; it does not prohibit deploying or
     * placing free units above five.
     * @param {string} systemId @param {string} pos @param {number} [seat] whose side
     */
    unitLimit(systemId, pos, seat) {
        const area = this.area(systemId, pos);
        if (!area) return 0;
        if (seat === undefined || seat === null) return FS_RULES_CONFIG.AREA_MAX_UNITS;
        const teams = Teams.of(this.state);
        const mine = this.unitsAt(systemId, pos).filter(u => teams.sameTeam(seat, u.seat)).length;
        return Math.max(0, FS_RULES_CONFIG.AREA_MAX_UNITS - mine);
    }

    /** Is there room for `n` more units of `seat` in the area? */
    hasRoom(systemId, pos, seat, n) {
        return this.unitLimit(systemId, pos, seat) >= (n || 1);
    }

    /**
     * The units of a side that will still stand here when the current combat
     * is cleaned up: the temporary pieces of its reinforcement tokens go back
     * to the supply before any battle that follows.
     */
    lastingUnitsAt(systemId, pos, seat) {
        const teams = Teams.of(this.state);
        return this.unitsAt(systemId, pos).filter(u => teams.sameTeam(seat, u.seat) && !u.reinforcementCombat);
    }

    /** Will `n` more lasting units of `seat` fit under the five-unit limit once the combat is cleaned up? */
    hasLastingRoom(systemId, pos, seat, n) {
        if (!this.area(systemId, pos)) return false;
        return FS_RULES_CONFIG.AREA_MAX_UNITS - this.lastingUnitsAt(systemId, pos, seat).length >= (n || 0);
    }

    /**
     * The capacity of an area: the skulls of the world banner, three for a
     * void, never more than five units. The order in play may raise it for the
     * cities (and only for the units it names).
     * @param {string} systemId @param {string} pos @param {any} [def] the unit being placed
     */
    capacity(systemId, pos, def) {
        const area = this.area(systemId, pos);
        if (!area) return 0;
        let cap = area.world ? (area.world.capacity || FS_RULES_CONFIG.AREA_CAP) : FS_RULES_CONFIG.AREA_CAP;
        const order = this.state.order;
        const limits = DeployLimits.of(order);
        if (limits && limits.capacityBonus) {
            const owner = OrderContext.of(order).seat;
            const city = this.structuresAt(systemId, pos).some(s => s.type === 'city' && Teams.of(this.state).shares(owner, s));
            if (city && limits.capacityFits(def)) {
                cap += limits.capacityBonus;
                if (limits.capacityMax) cap = Math.min(cap, limits.capacityMax);
            }
        }
        return Math.min(cap, FS_RULES_CONFIG.AREA_MAX_UNITS);
    }

    // --- geometry: the one implementation -------------------------------------

    /** The systems next to a system (they share a gold border). */
    neighbors(systemId) {
        const sys = this.system(systemId);
        if (!sys) return [];
        return this.systems
            .filter(other => other.id !== sys.id && TileGeometry.cellsTouch(other, sys))
            .map(other => other.id);
    }

    /** The side of system A that faces system B; null if they do not touch. */
    sideBetween(aId, bId) {
        const a = this.system(aId), b = this.system(bId);
        return a && b ? TileGeometry.sideBetween(a, b) : null;
    }

    /** The system across one side of a system; null at the edge of the board. */
    across(systemId, side) {
        const sys = this.system(systemId);
        const cell = sys ? TileGeometry.cellAcross(sys, side) : null;
        if (!cell) return null;
        const other = this.systems.find(s => Number(s.row) === cell.row && Number(s.col) === cell.col);
        return other ? other.id : null;
    }

    /** Is there a warp storm on the border between two systems? */
    stormOn(aId, bId) {
        return typeof FS_WARP_STORMS !== 'undefined' ? FS_WARP_STORMS.stormOn(this.state, aId, bId) : null;
    }

    /**
     * The areas that share a border with an area: the three of its own tile
     * (the printed snake) and the ones across a gold border.
     */
    areasAround(systemId, pos) {
        const out = [];
        for (const next of TileGeometry.adjacentPositions(pos)) {
            if (this.area(systemId, next)) out.push({ system: systemId, pos: next });
        }
        for (const nb of this.neighbors(systemId)) {
            for (const area of this.system(nb).areas) {
                if (this.areasTouch(systemId, pos, nb, area.pos)) out.push({ system: nb, pos: area.pos });
            }
        }
        return out;
    }

    /** Do two areas of two neighbouring systems share a gold border? */
    areasTouch(sysA, posA, sysB, posB) {
        const side = this.sideBetween(sysA, sysB);
        if (!side) return false;
        return TileGeometry.areasTouch(side, posA, posB);
    }

    /** The systems a ground unit may walk through: a chain of friendly areas. */
    pathExists(seat, fromSystem, fromPos, toSystem, toPos, opts) {
        if (fromSystem === toSystem && fromPos === toPos) return true;
        const order = this.state.order;
        // «Крестный ход»: uncontrolled worlds are friendly for the march, but
        // only for the number of units the card allows.
        const plan = order ? MarchPlan.of(order) : null;
        const march = opts && opts.uncontrolled === false ? 0
            : (plan ? plan.uncontrolledLeft : 0);
        // «Орочьи корабли»: ONE empty void is friendly for up to N units of
        // the order. A path walks through at most one such void, and once a
        // passage is paid only the voids consistent with it remain.
        const move = order ? OrderMove.of(order) : null;
        const pass = opts && opts.passVoid === false ? 0 : (move ? move.passVoidLeft : 0);
        const voidOnly = opts && opts.voidOnly ? [opts.voidOnly] : (move ? move.passVoidAreas : null);
        /** @type {Map<string, number>} */
        const seen = new Map([[fromSystem + ':' + fromPos, 0]]);
        const queue = [{ system: fromSystem, pos: fromPos, voids: 0 }];
        while (queue.length) {
            const cur = queue.shift();
            for (const next of this.areasAround(cur.system, cur.pos)) {
                const key = next.system + ':' + next.pos;
                if (this.stormOn(cur.system, next.system) && !(opts && opts.storms)) continue;
                // The destination may be an empty world — the way to it must be friendly.
                if (next.system === toSystem && next.pos === toPos) return true;
                let voids = cur.voids;
                const area = this.area(next.system, next.pos);
                const control = this.control(seat, next.system, next.pos);
                const byMarch = control !== 'friendly' && march > 0 && area && area.world
                    && !this.unitsAt(next.system, next.pos).length
                    && !this.structuresAt(next.system, next.pos).length;
                // The team game: an ally is a bridge — the way leads through the
                // world he holds and through the void where his fleet stands.
                const byMate = control !== 'friendly' && !!area
                    && this.areaState(seat, next.system, next.pos) === 'allied';
                if (control !== 'friendly' && !byMarch && !byMate) {
                    // The one empty void the card opens — once per path.
                    if (!pass || !area || area.world || voids >= 1
                        || (voidOnly && !voidOnly.includes(key))
                        || this.unitsAt(next.system, next.pos).length
                        || this.structuresAt(next.system, next.pos).length) continue;
                    voids++;
                }
                if (seen.has(key) && seen.get(key) <= voids) continue;
                seen.set(key, voids);
                queue.push({ system: next.system, pos: next.pos, voids });
            }
        }
        return false;
    }

    // --- economy helpers ------------------------------------------------------

    /**
     * The materiel a player gains in the refresh phase from his friendly worlds.
     * A world where both allies stand is shared: each gets half, and the odd
     * point goes to the one who is earlier in the turn circle.
     */
    materielIncome(seat) {
        let sum = 0;
        for (const sys of this.systems) {
            for (const area of sys.areas) {
                if (!area.world) continue;
                if (this.control(seat, sys.id, area.pos) !== 'friendly') continue;
                sum += this.shareOf(seat, sys.id, area.pos, area.world.materiel || 0);
            }
        }
        return sum;
    }

    /**
     * The part of a world's value that one of the players standing in it takes:
     * all of it for a lone holder, an equal part for each of the allies who share
     * the world, the odd point for the first of them in the turn circle.
     * @param {number} seat @param {string} systemId @param {string} pos @param {number} value
     */
    shareOf(seat, systemId, pos, value) {
        const holders = [...this.warSeatsAt(systemId, pos)];
        if (holders.length < 2) return value;
        const circle = GamePhase.of(this.state).circle();
        const rank = s => { const at = circle.indexOf(s); return at < 0 ? s + circle.length : at; };
        holders.sort((a, b) => rank(a) - rank(b));
        const part = Math.floor(value / holders.length);
        const extra = value - part * holders.length;
        return part + (holders.indexOf(seat) < extra ? 1 : 0);
    }

    /**
     * The worlds a team holds: friendly to at least one of its players, each world once. A
     * coalition gathers the assets of all of them with one dominate order; anywhere else the
     * team is the seat alone, and these are his own friendly worlds.
     * @param {number} seat
     */
    teamWorlds(seat) {
        const seats = Teams.of(this.state).partners(seat);
        const out = [];
        for (const sys of this.systems) {
            for (const area of sys.areas) {
                if (!area.world) continue;
                if (!seats.some(s => this.control(s, sys.id, area.pos) === 'friendly')) continue;
                out.push({ system: sys.id, pos: area.pos, world: area.world });
            }
        }
        return out;
    }

    /** The worlds a player holds alone, with their printed values. */
    friendlyWorlds(seat) {
        const out = [];
        for (const sys of this.systems) {
            for (const area of sys.areas) {
                if (!area.world) continue;
                if (this.control(seat, sys.id, area.pos) !== 'friendly') continue;
                out.push({ system: sys.id, pos: area.pos, world: area.world });
            }
        }
        return out;
    }
}

/** @type {WeakMap<any, Board>} */
Board.cache = new WeakMap();
