// FSRulesSetup.js — the setup phase: a new party, the galaxy of tiles, the
// initial forces, the objective tokens and the warp storms.
//
// The test modes of the lobby ('map' and 'battle') build their state with the
// same code as the ordinary party: a test mode is a state, not a second game.

class SetupRules {
    /** @param {any} engine the rules facade (FSRules.js) */
    constructor(engine) {
        this.engine = engine;
    }

    newGame(opts) {
        const players = opts.players || [];
        const count = players.length;
        const requestedRounds = opts.rounds === undefined && opts.variant === 'blitz' ? 5 : opts.rounds;
        const rounds = GamePhase.length(requestedRounds);
        const variant = rounds === 5 ? 'blitz' : 'standard';
        const state = {
            rng: (opts.seed || 1) | 0,
            uid: 0,
            round: 1,
            // The lobby has exactly two formats: Standard (8) and Blitz (5).
            rounds,
            variant,
            phase: opts.interactiveSetup ? 'setup' : 'planning',
            firstPlayer: 0,
            turn: 0,
            players: [],
            systems: [],
            units: [],
            structures: [],
            objectives: [],
            storms: [],
            combat: null,
            order: null,          // the order being resolved
            log: [],
            winner: null,
            over: false,
            eventsLeft: 0,
            setup: null,
        };

        // --- the players
        // Several players may take one faction. The second one without a paint
        // of his own gets the faction colour turned around the hue circle, and
        // the colour of a player is his primary paint — the flags, the order
        // tokens and the panels tell the two apart.
        const factionOf = (p, seat) => this.engine.factionById(p.faction) || FS_CATALOG.factions[seat];
        // A team game paints the table by teams (two close muted shades each, see TEAM_PAINTS).
        const teamPaint = Teams.valid(opts.teams, count, !!opts.coalition) ? opts.teams : undefined;
        const primaries = FS_CATALOG.autoPrimaries(players.map((p, seat) => ({ seat, faction: factionOf(p, seat).id, palette: p.palette })), teamPaint);
        players.forEach((p, seat) => {
            const faction = factionOf(p, seat);
            const palette = this.engine.normalizePalette(p.palette, primaries.get(seat) || faction.color);
            state.players.push({
                seat,
                id: p.id || ('p' + seat),
                name: p.name || faction.name,
                faction: faction.id,
                color: palette.primary,
                palette,
                materiel: 6,
                assets: { forge: 0, cache: 0, reinforcement: 0, prosperity: 0 },
                objectives: 0,
                supply: { units: {}, structures: { city: 0, factory: 0, bastion: 0 } },
                initialForces: { units: {}, structures: {} },
                orderTokens: this.engine.ORDER_TOKENS,
                eventTokens: 0,
                decks: { combat: [], upgradeCombat: [], event: [], upgradeOrder: [] },
                eventDiscard: [],
                hand: [],
                schemes: [],
                upgrades: [],
                upgradeCards: [],
                requisitions: [],
                placed: 0,
            });
            // The initial forces: the units of the sheet and the structures and
            // tokens of the "Initial Forces" box.
            for (const u of faction.units) {
                state.players[seat].supply.units[u.id] = Math.max(0, (u.max || 0) - (u.start || 0));
                if (u.start > 0) state.players[seat].initialForces.units[u.id] = u.start;
            }
            const st = faction.start;
            // The structures are not counted per player: the plastic is shared and
            // the player is limited by his control tokens (see canTakeStructure).
            for (const type of ['city', 'factory', 'bastion']) {
                state.players[seat].supply.structures[type] = this.engine.STRUCTURE_POOL[type] || 0;
                state.players[seat].initialForces.structures[type] = st[type] || 0;
            }
            /** @type {any} */
            const player0 = this.engine.player(state, seat);
            player0.setAsset('forge', st.forge || 0);
            player0.setAsset('cache', st.cache || 0);
            player0.setAsset('reinforcement', st.reinforcement || 0);
            player0.setAsset('prosperity', st.prosperity || 0);
            // "2 жетона материалов (ассетов)": the sheet of the Inquisition
            // does not name them, the player takes any assets he likes
            // (07-tokens.md: prosperity = one asset of the player's choice).
            state.players[seat].startChoice = st.choice || 0;
            // The combat deck: five cards, two copies of every card.
            const base = FS_CATALOG.baseCombatCards(faction.id).map(c => c.name);
            const deck = this.engine.player(state, seat).combatDeck;
            for (const name of base) deck.add(name, 2);
            deck.shuffle();
            // The cards the player may buy: the upgrade cards of his faction
            // lie in their own piles next to the board («Combat Cards And
            // Combat Upgrade Cards», «Order Upgrade Cards»).
            this.engine.player(state, seat).combatDeck.resetPile(
                FS_CATALOG.upgradeCombatCards(faction.id).map(c => c.name));
            state.players[seat].decks.upgradeOrder = FS_CATALOG.orderCards(faction.id).map(c => c.name);
            // The shuffled event deck is created on its first draw. The flag
            // distinguishes an uncreated deck from one genuinely exhausted.
            state.players[seat].eventDeckInitialized = false;
        });

        // The team game seats four players as two teams of two, the coalition two to four teams
        // of two. A split that is not legal leaves the party a free-for-all.
        const teams = Teams.of(state);
        if (opts.teams) teams.assign(opts.teams, opts.coalition);
        if (teams.coalition) {
            state.teamObjectives = Array(teams.count).fill(0);
            state.teamObjectivePools = Array.from({ length: teams.count }, () => []);
            this.pourStocks(state);
        }

        // --- the tiles: every player gets their home tile and two base tiles
        // A and B are the two faces of one physical tile, not separate tiles.
        const base = this.engine.shuffle(state, FS_CATALOG.tiles.filter(t => !t.home && /A$/.test(t.id)));
        const tiles = [];
        let neutral = null;
        if (teams.coalition) {
            // The coalition lays the tiles of a TEAM: the home tiles of both players and the
            // random ones (one on map 1, two on map 2); the neutral tile of two teams on
            // map 2 lies apart. The owner of a tile is the player whose turn of laying it is.
            let drawn = 0;
            for (const side of teams.sides()) {
                const list = [];
                for (const seat of side) {
                    const home = FS_CATALOG.tiles.find(t => t.home === state.players[seat].faction);
                    if (home) list.push(home);
                }
                for (let i = 0; i < teams.tilesPerTeam - 2; i++) if (base[drawn]) list.push(base[drawn++]);
                const first = teams.firstOf(side[0]);
                const pair = [first, side.find(s => s !== first)];
                list.forEach((tile, i) => tiles.push({ tile, seat: pair[i % 2] }));
            }
            if (teams.neutralTiles) neutral = base[drawn++] || null;
        } else {
            for (let seat = 0; seat < count; seat++) {
                const home = FS_CATALOG.tiles.find(t => t.home === state.players[seat].faction);
                const mine = [];
                if (home) mine.push(home);
                mine.push(base[seat * 2], base[seat * 2 + 1]);
                for (const t of mine) if (t) tiles.push({ tile: t, seat });
            }
        }

        // --- the board. Online games use the actual placement phase: players take turns,
        // choosing one of their three tiles and an adjacent empty cell. The old automatic
        // composition remains available to deterministic simulations and the rules audit.
        const rows = teams.layoutRows();
        const cells = [];
        rows.forEach((n, r) => { for (let c = 0; c < n; c++) cells.push({ row: r, col: c }); });
        const seatOrder = [];
        for (const seat of GamePhase.of(state).circle()) seatOrder.push(seat);
        // Outside the coalition, setup still tracks whose faction medallion is being
        // placed. In the coalition the pool itself belongs to Team X: tokens keep a
        // faction only as their printed face, never as an individual owner.
        for (const p of state.players) {
            if (teams.coalition) {
                delete p.objectivePool;
                continue;
            }
            p.objectivePool = [];
            for (const opponent of state.players) {
                if (opponent.seat === p.seat) continue;
                if (!teams.active) p.objectivePool.push(opponent.seat, opponent.seat);
                else if (teams.isFoe(p.seat, opponent.seat)) {
                    for (let i = 0; i < this.engine.TEAM_OBJECTIVES_PER_FOE; i++) p.objectivePool.push(opponent.seat);
                }
            }
        }
        if (teams.coalition) {
            for (const ownSide of teams.sides()) {
                const team = teams.teamOf(ownSide[0]);
                const pool = state.teamObjectivePools[team];
                for (const foeSide of teams.sides()) {
                    const foeTeam = teams.teamOf(foeSide[0]);
                    if (foeTeam === team) continue;
                    for (const member of foeSide) {
                        for (let i = 0; i < teams.tokensPerMember(); i++) {
                            pool.push({ team: foeTeam, faction: state.players[member].faction });
                        }
                    }
                }
            }
        }

        if (opts.interactiveSetup) {
            const hands = Array.from({ length: count }, () => []);
            for (const entry of tiles) hands[teams.holder(entry.seat)].push(entry.tile.id);
            const center = { row: 0, col: 0 };
            state.setup = {
                hands,
                stage: variant === 'blitz' ? BoardSetup.DRAFT_SUIT : BoardSetup.TILES,
                currentSystem: null,
                placedBySeat: Array(count).fill(0),
                placedTotal: 0,
                totalTiles: tiles.length,
                turnOrder: seatOrder,
                turnIndex: 0,
                turn: seatOrder[0],
                center,
            };
            if (teams.coalition) {
                // The coalition lays its systems in its own order, and the neutral tile of
                // map 2 with two teams already lies in the middle of the galaxy.
                state.setup.pickSeq = teams.pickOrder();
                state.setup.pickIndex = 0;
                state.setup.turn = state.setup.pickSeq[0];
                state.setup.stormSeq = teams.stormOrder();
                if (neutral) {
                    const middle = { row: rows.length >> 1, col: rows[0] >> 1 };
                    state.systems.push(this.createSystemFromTile(state, neutral, null, middle.row, middle.col));
                    state.setup.centre = middle;
                }
            }
            if (variant === 'blitz') {
                state.setup.blitzDraft = {
                    availableSuits: FS_REQUISITIONS.suits.map(suit => suit.id),
                    selectedSuits: [],
                    suitRound: 0,
                    suitChooser: seatOrder[0],
                    currentSuit: null,
                    cardHand: [],
                    cardPicks: 0,
                    cardChooser: seatOrder[0],
                };
                this.engine.log(state, -1, 'Блиц: скрытый драфт реквизиций перед расстановкой системных тайлов.');
            } else {
                this.engine.log(state, -1, 'Сборка галактической карты: игроки по очереди выкладывают системные тайлы.');
            }
        } else {
            let ti = 0;
            const middle = neutral ? { row: rows.length >> 1, col: rows[0] >> 1 } : null;
            for (const cell of cells) {
                // The neutral tile of map 2 lies in the middle and has no forces and no tokens.
                if (middle && cell.row === middle.row && cell.col === middle.col) {
                    state.systems.push(this.createSystemFromTile(state, neutral, null, cell.row, cell.col));
                    continue;
                }
                const entry = tiles[ti++];
                if (!entry) continue;
                const sys = this.createSystemFromTile(state, entry.tile, entry.seat, cell.row, cell.col);
                state.systems.push(sys);
                // Both players of a coalition team place their forces on every system of the team.
                for (const seat of [entry.seat].concat(teams.mates(entry.seat))) this.placeInitialForces(state, seat, sys);
                state.players[entry.seat].placed++;
                this.placeSetupObjectives(state, sys);
            }
            this.finishBoardSetup(state);
        }

        return state;
    }

    newReadyGame(opts) {
        const state = this.newGame(Object.assign({}, opts, { interactiveSetup: false }));
        BattleTest.of(state).setMode(BattleTest.MAP);
        this.engine.log(state, -1, 'Тестовая партия: карта собрана автоматически, ход сразу за планированием.');
        return state;
    }

    buildTestDeck(state, seat, names) {
        const p = state.players[seat];
        if (!p) return [];
        const base = FS_CATALOG.baseCombatCards(p.faction).map(c => c.name);
        const chosen = (names || []).filter(n => base.includes(n));
        const cards = chosen.length ? chosen : base;
        // Two copies of every card — and enough cards to deal the hand of a combat.
        let deck = cards.concat(cards);
        while (deck.length < 10) deck = deck.concat(cards);
        const combatDeck = this.engine.player(state, seat).combatDeck;
        combatDeck.reset(deck);
        combatDeck.shuffle();
        return cards;
    }

    newBattleTest(opts) {
        const o = opts || {};
        const kind = o.kind === 'space' ? 'space' : 'ground';
        const state = this.newGame({ seed: o.seed, players: o.players || [], interactiveSetup: false });
        // An empty board: only the battlefield matters here.
        state.units = [];
        state.structures = [];
        state.objectives = [];
        state.storms = [];
        for (const sys of state.systems) sys.tokens = [];
        const attacker = 0, defender = 1;
        const sys = state.systems[Math.floor(state.systems.length / 2)] || state.systems[0];
        const wanted = a => (kind === 'space' ? !a.world : !!a.world);
        const area = sys.areas.find(wanted) || sys.areas[0];
        GamePhase.of(state).start(GamePhase.OPERATIONS);
        GamePhase.of(state).turn = attacker;
        // The troops of the two sides, the host first.
        const roster = [];
        const place = (seat, units) => {
            const faction = state.players[seat].faction;
            const defs = ((FS_CATALOG.faction(faction) || {}).units || []);
            for (const [unitId, count] of Object.entries(units || {})) {
                const def = defs.find(u => u.id === unitId);
                if (!def) continue;
                if ((def.type === 'ship') !== (kind === 'space')) continue;
                const n = Math.max(0, Math.min(5, Number(count) || 0));
                for (let i = 0; i < n; i++) {
                    this.addUnit(state, seat, unitId, sys.id, area.pos);
                    roster.push({ seat, unit: unitId });
                }
            }
        };
        place(attacker, o.units);
        place(defender, o.foeUnits && Object.keys(o.foeUnits).length ? o.foeUnits : this.defaultFoeUnits(state, defender, kind));
        // The decks of the battle: the chosen cards only.
        const attCards = this.buildTestDeck(state, attacker, o.cards);
        const defCards = this.buildTestDeck(state, defender, o.foeCards);
        for (const seat of [attacker, defender]) this.engine.player(state, seat).setAsset('reinforcement', 2);
        BattleTest.of(state).begin({
            kind, attacker, defender, system: sys.id, pos: area.pos,
            roster,
            decks: { attacker: attCards, defender: defCards },
            reinforcement: 2,
        });
        GamePhase.of(state).start(GamePhase.OPERATIONS);
        GamePhase.of(state).turn = attacker;
        state.order = { seat: attacker, order: 'advance', system: sys.id, pos: area.pos, phase: 'combat' };
        this.engine.log(state, -1, (kind === 'space' ? 'Космический' : 'Наземный')
            + ' бой: ' + state.players[attacker].name + ' против ' + state.players[defender].name + '.');
        this.engine.startCombat(state, attacker, defender, sys.id, area.pos);
        return state;
    }

    defaultFoeUnits(state, seat, kind) {
        const faction = FS_CATALOG.faction(state.players[seat].faction);
        const units = ((faction && faction.units) || []).filter(u => (u.type === 'ship') === (kind === 'space'));
        const out = {};
        for (const u of units.slice(0, 2)) out[u.id] = 2;
        return out;
    }

    cmdRematchBattle(state, seat) {
        const test = BattleTest.of(state);
        if (!test.replayable) return { ok: false, error: 'Сейчас не тестовый бой.' };
        if (state.combat) return { ok: false, error: 'Бой ещё идёт.' };
        const p = state.players[seat];
        if (!p || !test.participant(seat)) return { ok: false, error: 'Вы не участник боя.' };
        const battle = test.battle;
        state.units = state.units.filter(u => !(u.system === test.system && u.area === test.pos
            && test.participant(u.seat)));
        for (const entry of test.roster) this.addUnit(state, entry.seat, entry.unit, test.system, test.pos);
        for (const side of ['attacker', 'defender']) {
            this.buildTestDeck(state, battle[side], test.decks(side));
            this.engine.player(state, battle[side]).setAsset('reinforcement', test.reinforcement);
        }
        state.combat = null;
        GamePhase.of(state).start(GamePhase.OPERATIONS);
        GamePhase.of(state).turn = battle.attacker;
        state.order = { seat: battle.attacker, order: 'advance', system: test.system, pos: test.pos, phase: 'combat' };
        this.engine.log(state, -1, 'Тот же бой начинается снова.');
        this.engine.startCombat(state, battle.attacker, battle.defender, test.system, test.pos);
        return { ok: true };
    }

    createSystemFromTile(state, tile, seat, row, col, rotation = 0) {
        return {
            id: 'sys' + (state.systems.length + 1),
            tile: tile.id,
            owner: seat,
            row,
            col,
            rotation,
            areas: tile.areas.map(a => ({
                pos: this.engine.rotateArea(a.pos, rotation),
                sourcePos: a.pos,
                world: a.world ? {
                    name: a.world.name,
                    materiel: a.world.materiel,
                    capacity: a.world.capacity,
                    assets: a.world.assets.slice(),
                    objective: !!a.world.objective,
                } : null,
            })),
            tokens: [],
        };
    }

    placeSetupObjectives(state, sys) {
        const owner = sys.owner, used = new Set();
        const teams = Teams.of(state);
        for (const area of sys.areas) {
            if (!area.world || !area.world.objective) continue;
            const tokenOwner = this.pickObjectiveToken(state, owner, used);
            if (tokenOwner == null) continue;
            used.add(teams.coalition ? teams.teamTokenSlot(tokenOwner.team) : teams.tokenSlot(tokenOwner));
            state.objectives.push(this.objectiveToken(state, tokenOwner, sys.id, area.pos));
        }
    }

    // Coalition tokens belong to a team. The faction is retained only as the
    // token's printed face for rules that name a faction; it is not ownership.
    objectiveToken(state, owner, systemId, pos) {
        if (Teams.of(state).coalition && owner && typeof owner === 'object') {
            return { id: this.engine.uid(state, 'obj'), team: owner.team, faction: owner.faction, system: systemId, area: pos };
        }
        return { id: this.engine.uid(state, 'obj'), seat: owner, faction: state.players[owner].faction, system: systemId, area: pos };
    }

    setupLegalCells(state) {
        if (!BoardSetup.of(state).active) return [];
        if (!state.systems.length) return [{ row: 0, col: 0 }];
        const occupied = new Set(state.systems.map(s => s.row + ':' + s.col));
        const candidates = new Map();
        for (const sys of state.systems) {
            for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
                const cell = { row: sys.row + dr, col: sys.col + dc };
                const key = cell.row + ':' + cell.col;
                if (occupied.has(key)) continue;
                const all = state.systems.concat([cell]);
                const height = Math.max(...all.map(s => s.row)) - Math.min(...all.map(s => s.row)) + 1;
                const width = Math.max(...all.map(s => s.col)) - Math.min(...all.map(s => s.col)) + 1;
                const [short, long] = Teams.of(state).boardBox();
                // The coalition with two teams on map 2 builds around the neutral tile: the
                // galaxy is the three by three squares of it.
                const centre = state.setup && state.setup.centre;
                if (centre && (Math.abs(cell.row - centre.row) > 1 || Math.abs(cell.col - centre.col) > 1)) continue;
                if ((height <= short && width <= long) || (height <= long && width <= short)) candidates.set(key, cell);
            }
        }
        return [...candidates.values()];
    }

    cmdPlaceSystemTile(state, seat, cmd) {
        const board = BoardSetup.of(state);
        if (!GamePhase.of(state).is(GamePhase.SETUP) || !board.active) return { ok: false, error: 'Сейчас не этап сборки карты.' };
        if (board.turn !== seat) return { ok: false, error: 'Сейчас очередь другого игрока выкладывать тайл.' };
        if (!board.is(BoardSetup.TILES)) return { ok: false, error: 'Сначала завершите текущий этап размещения.' };
        const hand = board.hand(seat);
        const tileIndex = hand.findIndex(id => this.engine.tileFaces(id).some(t => t.id === cmd.tile));
        if (tileIndex < 0) return { ok: false, error: 'Этого системного тайла нет у вас в руке.' };
        const cell = { row: Number(cmd.row), col: Number(cmd.col) };
        if (!this.setupLegalCells(state).some(c => c.row === cell.row && c.col === cell.col)) {
            return { ok: false, error: 'Выберите пустое место рядом с уже выложенной системой.' };
        }
        const tile = FS_CATALOG.tile(cmd.tile);
        if (!tile) return { ok: false, error: 'Неизвестный системный тайл.' };
        const rotation = cmd.rotation == null ? 0 : cmd.rotation;
        if (!Number.isInteger(rotation) || rotation < 0 || rotation > 3) return { ok: false, error: 'Недопустимый поворот тайла.' };
        if (!this.setupForcesFit(state, seat, tile, tileIndex)) return { ok: false, error: 'На этой стороне и оставшихся тайлах не поместятся начальные силы. Выберите другую сторону или тайл.' };
        const sys = this.createSystemFromTile(state, tile, seat, cell.row, cell.col, rotation);
        state.systems.push(sys);
        board.placeTile(seat, sys.id, tileIndex);
        // The notice of the previous reveal belongs to the previous tile.
        board.record.lastRequisition = null;
        this.engine.log(state, seat, state.players[seat].name + ' разместил систему ' + tile.id + '.');
        // In Blitz each tile placement opens a public requisition choice before
        // the owner places his initial forces on this system.
        if (state.variant === 'blitz' && (state.players[seat].requisitions || []).length) {
            board.setStage(BoardSetup.REQUISITION);
        }
        return { ok: true };
    }

    setupGuard(state, seat, stage) {
        const board = BoardSetup.of(state);
        if (!GamePhase.of(state).is(GamePhase.SETUP) || !board.is(stage)) return { ok: false, error: 'Сейчас это действие недоступно.' };
        if (board.turn !== seat) return { ok: false, error: 'Сейчас ход другого игрока.' };
        return null;
    }

    cmdSetupForce(state, seat, cmd, kind) {
        const error = this.setupGuard(state, seat, 'forces');
        if (error) return error;
        const sys = this.engine.system(state, BoardSetup.of(state).currentSystem);
        const area = this.engine.area(sys, cmd.pos);
        if (!area) return { ok: false, error: 'Выберите область только что размещённой системы.' };
        const initial = state.players[seat].initialForces;
        if (kind === 'unit') {
            const def = this.engine.unitDef(state, seat, cmd.unit);
            if (!def || !(initial.units[cmd.unit] > 0)) return { ok: false, error: 'Такого начального отряда больше нет.' };
            if ((def.type === 'ground') !== !!area.world) return { ok: false, error: 'Наземные отряды размещаются на мирах, корабли — в пустоте.' };
            if (this.engine.unitsAt(state, sys.id, area.pos).length >= this.engine.capacity(state, sys.id, area.pos)) return { ok: false, error: 'Вместимость области исчерпана.' };
            initial.units[cmd.unit]--;
            this.addUnit(state, seat, cmd.unit, sys.id, area.pos);
        } else {
            if (!['city', 'factory', 'bastion'].includes(cmd.structure) || !(initial.structures[cmd.structure] > 0)) return { ok: false, error: 'Такой начальной постройки больше нет.' };
            if (!area.world) return { ok: false, error: 'Постройка размещается на мире без постройки.' };
            if (!this.engine.canPlaceStructure(state, seat, sys.id, area.pos, { ignoreControl: true }).ok) {
                return { ok: false, error: 'Постройка размещается на мире без постройки.' };
            }
            initial.structures[cmd.structure]--;
            this.addStructure(state, seat, cmd.structure, sys.id, area.pos, { placedBy: seat });
        }
        return { ok: true };
    }

    cmdRemoveSetupForce(state, seat, cmd) {
        const error = this.setupGuard(state, seat, 'forces');
        if (error) return error;
        const items = cmd.kind === 'unit' ? state.units : cmd.kind === 'structure' ? state.structures : null;
        const item = items && items.find(x => x.id === cmd.id
            && (cmd.kind === 'unit' ? x.seat === seat : (x.placedBy === seat || (x.placedBy === undefined && x.seat === seat)))
            && x.system === BoardSetup.of(state).currentSystem);
        if (!item) return { ok: false, error: 'Можно убрать только свою начальную фигуру с текущего тайла.' };
        items.splice(items.indexOf(item), 1);
        const pool = state.players[seat].initialForces[cmd.kind === 'unit' ? 'units' : 'structures'];
        const id = cmd.kind === 'unit' ? item.unit : item.type;
        pool[id] = (pool[id] || 0) + 1;
        return { ok: true };
    }

    setupForcesFit(state, seat, chosenTile = null, chosenIndex = -1, handIds = null, scope = null) {
        // The two players of a coalition team place their forces on the same systems and
        // their capacity is common: what is left of both must fit on the tiles that remain.
        // `scope.alone` counts the player's own leftovers only; `scope.here` adds the room left
        // on the system being filled (his teammate will still place his forces on it).
        const mates = scope && scope.alone ? [seat] : Teams.of(state).partners(seat);
        // The bot sees the same physical hand under `view.setup.hand`, while
        // the server state stores it as `setup.hands[seat]`. Accept that view
        // explicitly so bot scoring uses the very same fit rule as the command.
        const hand = Array.isArray(handIds) ? handIds : BoardSetup.of(state).hand(seat);
        const future = hand.filter((_, i) => i !== chosenIndex).map(id => this.engine.tileFaces(id));
        if (chosenTile) future.push([chosenTile]);
        if (scope && scope.here) future.push([this.roomOf(state, scope.here)]);
        let needGround = 0, needShips = 0, structures = 0;
        for (const mate of mates) {
            const initial = state.players[mate].initialForces;
            for (const [id, n] of Object.entries(initial.units)) {
                const def = this.engine.unitDef(state, mate, id);
                if (def && def.type === 'ship') needShips += n;
                else needGround += n;
            }
            structures += Object.values(initial.structures).reduce((sum, n) => sum + n, 0);
        }
        // A face is one indivisible choice: do not combine the best capacity of
        // one side with the best ship/structure capacity of the other side.
        const fits = (index, ground, ships, worlds) => {
            if (index === future.length) return needGround <= ground && needShips <= ships && structures <= worlds;
            return future[index].some(tile => {
                let g = 0, s = 0, w = 0;
                for (const area of tile.areas) {
                    if (area.world) {
                        const capacity = area.world.capacity == null ? this.engine.AREA_CAP : area.world.capacity;
                        g += Math.min(capacity, this.engine.AREA_MAX_UNITS);
                        if (area.structureAvailable !== false) w++;
                    } else {
                        const capacity = area.capacity == null ? this.engine.AREA_CAP : area.capacity;
                        s += Math.min(capacity, this.engine.AREA_MAX_UNITS);
                    }
                }
                return fits(index + 1, ground + g, ships + s, worlds + w);
            });
        };
        return fits(0, 0, 0, 0);
    }

    /**
     * What is left of a system being filled, as a one-sided tile: the free capacity of each of
     * its areas and the worlds that carry no structure yet.
     * @param {any} state @param {string} systemId
     */
    roomOf(state, systemId) {
        const sys = this.engine.system(state, systemId);
        const areas = (sys ? sys.areas : []).map(area => {
            const free = Math.max(0, this.engine.capacity(state, systemId, area.pos) - this.engine.unitsAt(state, systemId, area.pos).length);
            if (!area.world) return { world: null, capacity: free };
            return { world: { capacity: free }, structureAvailable: !this.engine.hasStructure(state, systemId, area.pos) };
        });
        return { areas };
    }

    cmdFinishSetupForces(state, seat) {
        const error = this.setupGuard(state, seat, 'forces');
        if (error) return error;
        const board0 = BoardSetup.of(state);
        // The coalition: the teammate of the player who laid the system places his forces on it
        // next; the rest of the forces is checked when both are done.
        if (!board0.lastForces) {
            // What the layer leaves must fit on the tiles still to come (he will not place again),
            // and what the two of them leave on those and on the rest of this system.
            if (!this.setupForcesFit(state, seat, null, -1, null, { alone: true })
                || !this.setupForcesFit(state, seat, null, -1, null, { here: board0.currentSystem })) {
                return { ok: false, error: 'Оставшиеся начальные силы команды не поместятся на этом и следующих тайлах. Разместите больше фигур здесь или уберите и переставьте их.' };
            }
            board0.passForces();
            return { ok: true };
        }
        board0.backToLayer();
        if (!this.setupForcesFit(state, seat)) return { ok: false, error: 'Оставшиеся начальные силы не поместятся на следующих тайлах. Разместите больше фигур здесь или уберите и переставьте их.' };
        BoardSetup.of(state).setStage(BoardSetup.OBJECTIVES);
        if (!this.setupObjectiveOptions(state).length) this.advanceSetupTurn(state);
        return { ok: true };
    }

    /**
     * The tokens the current player may put on the current tile: one option per
     * owner — `{ seat, faction, name, areas }`. «A player cannot place two
     * tokens from the same faction on the same system tile» and «cannot place
     * a token of one faction if he has more tokens of another» — both counted
     * by the owner, so two players of one faction are two different owners.
     */
    /**
     * Coalition tokens carry a team and ordinary tokens a seat. The absent key
     * is present as an optional `undefined` in the other variant so consumers
     * can inspect either command shape without unsafe property access.
     * @typedef {{ team: number, seat?: undefined, faction: any, name: string, areas: any[] } |
     *   { team?: undefined, seat: number, faction: any, name: string, areas: any[] }} SetupObjectiveOption
     * @returns {SetupObjectiveOption[]}
     */
    setupObjectiveOptions(state) {
        const board = BoardSetup.of(state);
        if (!board.is(BoardSetup.OBJECTIVES)) return [];
        const sys = this.engine.system(state, board.currentSystem);
        const teams = Teams.of(state);
        const pool = teams.objectivePool(board.turn);
        const here = state.objectives.filter(o => o.system === sys.id);
        const used = new Set(here.map(o => teams.objectiveSlot(o)));
        const occupied = new Set(here.map(o => o.area));
        const areas = sys.areas.filter(a => a.world && a.world.objective && !occupied.has(a.pos)).map(a => a.pos);
        if (!areas.length || !pool.length) return [];
        if (teams.coalition) {
            const counts = new Map();
            for (const token of pool) counts.set(token.team, (counts.get(token.team) || 0) + 1);
            const max = Math.max(...counts.values());
            return [...counts.keys()].filter(team => counts.get(team) === max && !used.has(teams.teamTokenSlot(team)))
                .sort((a, b) => a - b)
                .map(team => {
                    const token = pool.find(entry => entry.team === team);
                    return { team, faction: token.faction, name: Teams.label(team), areas };
                });
        }
        const counts = new Map();
        for (const owner of pool) counts.set(owner, (counts.get(owner) || 0) + 1);
        const max = Math.max(...counts.values());
        return [...counts.keys()].filter(owner => counts.get(owner) === max && !used.has(teams.tokenSlot(owner)))
            .sort((a, b) => a - b)
            .map(owner => ({ seat: owner, faction: state.players[owner].faction, name: state.players[owner].name, areas }));
    }

    // Coalition commands name a team, never an allied player's seat. The seat/faction
    // forms remain accepted for older clients and non-coalition setup.
    setupObjectiveOptionFor(state, cmd) {
        const options = this.setupObjectiveOptions(state);
        const teams = Teams.of(state);
        if (teams.coalition) {
            if (Number.isInteger(cmd.team)) return { option: options.find(x => x.team === cmd.team) || null };
            if (Number.isInteger(cmd.seat)) {
                const team = teams.teamOf(cmd.seat);
                return { option: options.find(x => x.team === team) || null };
            }
            const byFaction = options.filter(x => x.faction === cmd.faction);
            return { option: byFaction[0] || null };
        }
        if (Number.isInteger(cmd.seat)) return { option: options.find(x => x.seat === cmd.seat) || null };
        const byFaction = options.filter(x => x.faction === cmd.faction);
        if (byFaction.length > 1) return { option: null, error: 'Эту фракцию играют несколько игроков — укажите, чей это жетон.' };
        return { option: byFaction[0] || null };
    }

    cmdSetupObjective(state, seat, cmd) {
        const error = this.setupGuard(state, seat, 'objectives');
        if (error) return error;
        const found = this.setupObjectiveOptionFor(state, cmd);
        const option = found.option && found.option.areas.includes(cmd.pos) ? found.option : null;
        if (!option) return { ok: false, error: found.error || 'Выберите допустимый жетон и свободное место цели на текущем тайле.' };
        const teams = Teams.of(state);
        const pool = teams.objectivePool(seat);
        let tokenOwner;
        if (teams.coalition) {
            const at = pool.findIndex(token => token.team === option.team);
            if (at < 0) return { ok: false, error: 'У команды больше нет жетонов этой цели.' };
            tokenOwner = pool.splice(at, 1)[0];
        } else {
            const at = pool.indexOf(option.seat);
            if (at < 0) return { ok: false, error: 'У игрока больше нет этого жетона цели.' };
            pool.splice(at, 1);
            tokenOwner = option.seat;
        }
        state.objectives.push(this.objectiveToken(state, tokenOwner, BoardSetup.of(state).currentSystem, cmd.pos));
        if (!this.setupObjectiveOptions(state).length) this.advanceSetupTurn(state);
        return { ok: true };
    }

    advanceSetupTurn(state) {
        const board = BoardSetup.of(state);
        if (board.tilesDone) {
            board.startStorms();
            this.engine.log(state, -1, 'Расстановка варп-штормов: начиная с последнего игрока против часовой стрелки.');
            return;
        }
        board.nextPlayer();
    }

    setupStormEdges(state) {
        return FS_WARP_STORMS.freeEdges(state);
    }

    /** The sides of a system where a storm may still be placed (the panel asks this). */
    setupStormSides(state, systemId) {
        const sys = this.engine.system(state, systemId);
        if (!sys) return [];
        const free = new Set(this.setupStormEdges(state).map(e => e.key));
        const out = [];
        for (const side of ['N', 'E', 'S', 'W']) {
            const edge = FS_WARP_STORMS.edgeOf(state, { system: sys.id, side });
            if (edge && edge.exists(state) && free.has(edge.key())) out.push(side);
        }
        return out;
    }

    cmdSetupStorm(state, seat, cmd) {
        const error = this.setupGuard(state, seat, 'storms');
        if (error) return error;
        const sys = this.engine.system(state, cmd.system);
        if (!sys || !['N', 'E', 'S', 'W'].includes(cmd.side)) return { ok: false, error: 'Выберите сторону системы.' };
        // The click names a side of a tile; the state stores the BORDER, with
        // the two system ids it separates (one may be null on an outer edge).
        const edge = FS_WARP_STORMS.edgeOf(state, cmd);
        if (!edge || !edge.exists(state)) return { ok: false, error: 'Выберите сторону системы.' };
        if (!this.setupStormEdges(state).some(e => e.key === edge.key())) {
            return { ok: false, error: 'На этой границе уже есть варп-шторм.' };
        }
        const storm = FS_WARP_STORMS.create(state, this.engine.uid(state, 'storm'), edge);
        if (!storm) return { ok: false, error: 'Эту границу нельзя занять.' };
        state.storms.push(storm);
        const board = BoardSetup.of(state);
        this.engine.log(state, seat, state.players[seat].name + ' разместил варп-шторм в системе ' + sys.tile + '.');
        if (board.nextStorm() === null) this.finishBoardSetup(state, false);
        return { ok: true };
    }

    takeStartChoiceLeft(state) {
        for (const p of state.players) {
            while ((p.startChoice || 0) > 0) {
                const player = this.engine.player(state, p.seat);
                const free = player.freeAssetKinds();
                if (!free.length) break;
                player.addAsset(free[0], 1);
                p.startChoice--;
                this.engine.log(state, p.seat, p.name + ' берёт стартовый ресурс: ' + this.engine.assetName(free[0]) + '.');
            }
            p.startChoice = 0;
        }
    }

    cmdStartAsset(state, seat, cmd) {
        const p = state.players[seat];
        const board = BoardSetup.of(state);
        if (GamePhase.of(state).is(GamePhase.SETUP) && board.active && board.turn !== seat)
            return { ok: false, error: 'Сейчас ход другого игрока.' };
        if (!p.startChoice) return { ok: false, error: 'Нет стартовых ресурсов на выбор.' };
        const asset = cmd.asset;
        if (!['forge', 'cache', 'reinforcement'].includes(asset)) return { ok: false, error: 'Неизвестный ресурс.' };
        const player = this.engine.player(state, seat);
        if (!player.hasRoomFor(asset)) return { ok: false, error: 'У вас уже максимум таких жетонов.' };
        player.addAsset(asset, 1);
        p.startChoice--;
        this.engine.log(state, seat, p.name + ' берёт стартовый ресурс: ' + this.engine.assetName(asset) + '.');
        return { ok: true };
    }

    /**
     * The two players of a coalition team start with one stock: the materiel and the tokens
     * each was dealt, added up (a token over the limit of a kind is lost). Called once, as the
     * teams are seated.
     * @param {any} state
     */
    pourStocks(state) {
        const teams = Teams.of(state);
        for (const side of teams.sides()) {
            const records = side.map(seat => state.players[seat]);
            const sum = pick => records.reduce((n, r) => n + (pick(r) || 0), 0);
            const materiel = sum(r => r.materiel);
            const tokens = FS_ASSET_KINDS.map(kind => [kind, sum(r => (r.assets || {})[kind])]);
            const keeper = this.engine.player(state, teams.holder(side[0]));
            keeper.setMateriel(materiel);
            for (const [kind, n] of tokens) keeper.setAsset(kind, Math.min(n, keeper.assetLimit(kind)));
        }
    }

    finishBoardSetup(state, automatic = true) {
        const count = Teams.of(state).stormCount();
        const shuffled = automatic ? this.engine.shuffle(state, this.engine.allEdges(state)) : [];
        for (let i = 0; automatic && i < count && i < shuffled.length; i++) {
            const storm = FS_WARP_STORMS.create(state, this.engine.uid(state, 'storm'), shuffled[i]);
            if (storm) state.storms.push(storm);
        }
        this.takeStartChoiceLeft(state);
        for (const structure of state.structures) delete structure.placedBy;
        BoardSetup.of(state).finish();
        GamePhase.of(state).start(GamePhase.PLANNING);
        GamePhase.of(state).turn = GamePhase.of(state).firstPlayer;
        this.engine.log(state, -1, 'Игра началась: раунд 1, фаза планирования.');
    }

    placeInitialForces(state, seat, sys) {
        const initial = state.players[seat].initialForces;
        for (const [unitId, amount] of Object.entries(initial.units)) {
            const def = this.engine.unitDef(state, seat, unitId);
            let left = amount;
            for (const area of sys.areas) {
                if ((def.type === 'ground') !== !!area.world) continue;
                while (left > 0 && this.engine.unitsAt(state, sys.id, area.pos).length < this.engine.capacity(state, sys.id, area.pos)) {
                    this.addUnit(state, seat, unitId, sys.id, area.pos); left--;
                }
            }
            initial.units[unitId] = left;
        }
        for (const type of ['factory', 'bastion', 'city']) {
            let left = initial.structures[type] || 0;
            for (const area of sys.areas) {
                if (!left) break;
                if (!area.world) continue;
                if (!this.engine.canPlaceStructure(state, seat, sys.id, area.pos, { ignoreControl: true }).ok) continue;
                this.addStructure(state, seat, type, sys.id, area.pos, { placedBy: seat }); left--;
            }
            initial.structures[type] = left;
        }
    }

    // The automatic composition puts one token of a team on a tile at most;
    // Coalition pools and token owners are team entities, not member seats.
    pickObjectiveToken(state, seat, used) {
        const teams = Teams.of(state);
        const pool = teams.objectivePool(seat);
        const counts = new Map();
        if (teams.coalition) {
            for (const token of pool) counts.set(token.team, (counts.get(token.team) || 0) + 1);
            const candidates = [...counts.keys()].filter(team => !used.has(teams.teamTokenSlot(team)) && counts.get(team) > 0);
            if (!candidates.length) return null;
            candidates.sort((a, b) => (counts.get(b) - counts.get(a)) || (a - b));
            const team = candidates[0], at = pool.findIndex(token => token.team === team);
            return at < 0 ? null : pool.splice(at, 1)[0];
        }
        for (const owner of pool) counts.set(owner, (counts.get(owner) || 0) + 1);
        const candidates = [...counts.keys()].filter(owner => !used.has(teams.tokenSlot(owner)) && counts.get(owner) > 0);
        if (!candidates.length) return null;
        candidates.sort((a, b) => (counts.get(b) - counts.get(a)) || (a - b));
        const pick = candidates[0];
        pool.splice(pool.indexOf(pick), 1);
        return pick;
    }

    /**
     * Put a unit of this seat's faction on the board. A unit the faction does
     * not have is refused: an id of another faction (or of no faction at all)
     * made a unit whose stats nobody could read — the damage step then saw no
     * health and the card checks of one faction quietly played the units of
     * another.
     */
    addUnit(state, seat, unitId, systemId, pos) {
        const faction = state.players[seat].faction;
        if (!FS_CATALOG.unit(faction, unitId)) {
            throw new Error('у фракции «' + faction + '» нет отряда «' + unitId + '»');
        }
        const unit = {
            id: this.engine.uid(state, 'u'),
            seat,
            faction,
            unit: unitId,
            system: systemId,
            area: pos,
            routed: false,
        };
        state.units.push(unit);
        return unit;
    }

    addStructure(state, seat, type, systemId, pos, opts = null) {
        const s = { id: this.engine.uid(state, 's'), type, system: systemId, area: pos };
        if (opts && opts.shared) s.shared = true;
        if (opts && Number.isInteger(opts.placedBy)) s.placedBy = opts.placedBy;
        Teams.of(state).setStructureOwner(s, seat);
        state.structures.push(s);
        return s;
    }

    destroyUnit(state, unit) {
        const i = state.units.indexOf(unit);
        if (i >= 0) state.units.splice(i, 1);
        const p = state.players[unit.seat];
        // A reinforcement moved outside its battle is a unit, but never a
        // plastic model: destroying it must not create a miniature in supply.
        if (!unit.reinforcementCombat) p.supply.units[unit.unit] = (p.supply.units[unit.unit] || 0) + 1;
        // «получите по 1 материалу за каждый уничтоженный отряд» («Рой
        // потрошителей»): the step of the damage counts its own losses.
        if (state.combat) CombatPlans.of(state.combat).addDestroyed(1);
    }

    destroyStructure(state, s) {
        const i = state.structures.indexOf(s);
        if (i >= 0) state.structures.splice(i, 1);
        // The plastic and the control token are free again: the counters are
        // computed from the board (structurePoolLeft, structureTokensLeft).
    }

    structurePoolLeft(state, type) {
        const used = state.structures.filter(st => st.type === type).length;
        return Math.max(0, (this.engine.STRUCTURE_POOL[type] || 0) - used);
    }

    structureTokensLeft(state, seat) {
        // One place counts them: the player object (a card may raise the number).
        return this.engine.player(state, seat).structureTokensLeft();
    }

    canTakeStructure(state, seat, type) {
        if (!this.engine.STRUCTURE_POOL[type]) return { ok: false, error: 'Неизвестная постройка.' };
        if (this.structureTokensLeft(state, seat) <= 0) return { ok: false, error: 'Не осталось жетонов контроля построек.' };
        if (this.structurePoolLeft(state, type) <= 0) return { ok: false, error: 'Такие постройки закончились в коробке.' };
        return { ok: true };
    }

}
