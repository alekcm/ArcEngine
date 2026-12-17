// FSBotBrain.js — the second layer of the bot: the measure of a position and
// the choice among candidates.
//
// The first layer (FSBot.js) lists the legal moves of a seat; this one says
// how good each of them is for THIS character, and picks one of them with a
// controlled randomness. Everything here works on the view of one seat — the
// same object the client gets — so the bot never reads a hidden hand or a
// facedown order of somebody else.
//
// The choice is a weighted roulette with two guards (the design the player
// asked for): the scores go through a softmax with the temperature of the
// level (a novice is almost random among the sensible moves, a veteran almost
// always takes the best), and the tail of improbable moves is cut by a
// cumulative share (top-p): a move of 95 % is never lost to a move of 1 %,
// while two moves of 48 % and 47 % stay a coin toss. The temperature is in
// materiel, not in ranks: a move clearly worse than the best is cut whatever
// the number of candidates, a move almost as good stays in the game.
//
// The numbers of the scores are in «materiel»: one unit of score is worth
// about one materiel of position. An objective token is worth a lot of
// materiel — the game is won by tokens, not by armies. The scoring of the
// moves themselves lives in FSBot.js next to the moves; this file holds the
// yardsticks they share: the worth of a unit, the odds of a battle, the
// distances of the map, the state of the tokens, the worth of a combat card.

/* global FS_RULES, FS_CATALOG, FS_EFFECTS, CombatSides, CombatTurn, CombatCards, Teams */

const FSBotBrain = {
    // --- the roulette --------------------------------------------------------

    /** One point of the temperature is this many materiel of difference. */
    TEMPERATURE_SCALE: 2,

    /**
     * One candidate out of many. `candidates` carry `score` (in materiel); the
     * level gives the temperature (the softness of the roulette) and topP (the
     * share of the probability mass that stays in the game). Returns the
     * candidate. A move that is `temperature × 2` materiel worse than the best
     * one is e times less likely; a move ten materiel worse is never taken.
     */
    choose(rnd, candidates, level) {
        const list = (candidates || []).filter(c => c && Number.isFinite(c.score));
        if (!list.length) return null;
        if (list.length === 1) return list[0];
        const T = Math.max(0.05, level && level.temperature || 0.5) * this.TEMPERATURE_SCALE;
        const topP = Math.min(1, Math.max(0.05, level && level.topP || 0.9));
        let max = -Infinity;
        for (const c of list) if (c.score > max) max = c.score;
        const weighted = list.map(c => ({ c, w: Math.exp((c.score - max) / T) }));
        weighted.sort((a, b) => b.w - a.w);
        const total = weighted.reduce((s, x) => s + x.w, 0);
        // top-p: the smallest head of the list whose mass reaches the share.
        const kept = [];
        let mass = 0;
        for (const x of weighted) {
            kept.push(x);
            mass += x.w / total;
            if (mass >= topP) break;
        }
        const keptTotal = kept.reduce((s, x) => s + x.w, 0);
        let r = rnd() * keptTotal;
        for (const x of kept) {
            r -= x.w;
            if (r <= 0) return x.c;
        }
        return kept[kept.length - 1].c;
    },

    // --- the pieces ----------------------------------------------------------

    /** The worth of a unit in materiel: what it costs, and what it does. */
    unitValue(def) {
        if (!def) return 0;
        return (def.cost || 0) + (def.forge ? 2 : 0) + 0.5 * (def.combat || 0) + 0.25 * (def.health || 0) + 0.25 * (def.morale || 0);
    },

    /** The weight of a unit in a battle: dice, health, morale — in «dice». */
    unitPower(def) {
        if (!def) return 0;
        return (def.combat || 0) + 0.5 * (def.health || 0) + 0.4 * (def.morale || 0);
    },

    /** The battle weight of a side in one area: the unrouted units and the bastions. */
    powerAt(view, seat, system, pos, opts) {
        const R = FS_RULES;
        const teams = Teams.of(view);
        let power = 0;
        for (const u of view.units) {
            if (u.seat !== seat || u.system !== system || u.area !== pos) continue;
            if (u.routed && !(opts && opts.routedCount)) continue;
            power += this.unitPower(R.unitOf(view, u));
        }
        for (const s of view.structures) {
            // A team-owned bastion is assigned to one representative seat for
            // per-seat estimates, so summing the seats never counts it twice.
            if (teams.structureOwnerSeat(s) !== seat || s.system !== system || s.area !== pos || s.type !== 'bastion') continue;
            // A bastion rolls 2 dice, has 3 health and 2 morale.
            power += 2 + 1.5 + 0.8;
        }
        return power;
    },

    /** The battle weight of a list of units (by their definitions). */
    powerOf(view, units) {
        let power = 0;
        for (const u of units) if (!u.routed) power += this.unitPower(FS_RULES.unitOf(view, u));
        return power;
    },

    /**
     * The battle weight of the team of a seat in one area: the allies fight on one side, their dice
     * add up. A free-for-all seat stands alone, so for it this is `powerAt`.
     */
    sidePowerAt(view, seat, system, pos, opts) {
        let power = 0;
        for (const member of Teams.of(view).members(seat)) power += this.powerAt(view, member, system, pos, opts);
        return power;
    },

    /** The battle weight of all the standing units of the team of a seat, wherever they are. */
    sidePower(view, seat) {
        const members = Teams.of(view).members(seat);
        return this.powerOf(view, view.units.filter(u => members.includes(u.seat)));
    },

    /** The armies of a seat in a system: units, structures, power, by area. */
    presence(view, seat, system) {
        const teams = Teams.of(view);
        const units = view.units.filter(u => u.seat === seat && u.system === system);
        // Count a shared structure once in per-seat estimates. Team-level
        // estimates combine the seats; `systemsOf` still sees all team assets.
        const structures = view.structures.filter(s => teams.structureOwnerSeat(s) === seat && s.system === system);
        return { units, structures, power: this.powerOf(view, units) };
    },

    /**
     * The odds of winning a battle: my power against theirs, the defender a
     * little ahead (a tie of the morale goes to him). 0.5 is an even fight.
     */
    odds(myPower, theirPower, iAttack) {
        const edge = iAttack ? -0.8 : 0.8;
        const d = myPower - theirPower + edge;
        return 1 / (1 + Math.exp(-d / 2.5));
    },

    // --- the map -------------------------------------------------------------

    /**
     * The distance between systems in marches (a storm closes a border). A
     * map of system → steps from the start; unreachable systems are absent.
     */
    distances(view, from) {
        const R = FS_RULES;
        const out = new Map([[from, 0]]);
        const queue = [from];
        while (queue.length) {
            const here = queue.shift();
            const d = out.get(here);
            for (const next of R.neighbors(view, here)) {
                if (out.has(next)) continue;
                if (R.stormOn(view, here, next)) continue;
                out.set(next, d + 1);
                queue.push(next);
            }
        }
        return out;
    },

    /** The systems where a seat stands (units or structures). */
    systemsOf(view, seat) {
        const set = new Set();
        for (const u of view.units) if (u.seat === seat) set.add(u.system);
        for (const s of view.structures) if (Teams.of(view).shares(seat, s)) set.add(s.system);
        return set;
    },

    /** The nearest army of a seat to a system: steps and the power that can come. */
    reach(view, seat, system) {
        const R = FS_RULES;
        const dist = this.distances(view, system);
        let steps = Infinity, power = 0, near = 0;
        for (const sys of view.systems) {
            const d = dist.get(sys.id);
            if (d === undefined) continue;
            const p = this.presence(view, seat, sys.id).power;
            if (!p) continue;
            if (d < steps) steps = d;
            if (d <= 1) near += p;
            power += p / (1 + d);
        }
        return { steps, near, power };
    },

    /**
     * The nearest army of the pieces that march under one order to a system: the seat's own and, in
     * the coalition, its teammate's (`reach` summed over the partners). A seat alone: `reach`.
     */
    partnersReach(view, seat, system) {
        const sum = { steps: Infinity, near: 0, power: 0 };
        for (const member of Teams.of(view).partners(seat)) {
            const reach = this.reach(view, member, system);
            sum.steps = Math.min(sum.steps, reach.steps);
            sum.near += reach.near;
            sum.power += reach.power;
        }
        return sum;
    },

    // --- the starting forces -------------------------------------------------

    /** The starting forces of a faction together count for this many conditional units. */
    SETUP_POWER: 100,

    /** What a structure weighs next to a unit, whose weight is its price: every structure of the start counts as one point. */
    SETUP_STRUCTURE_WEIGHT: 1,

    /** The first system takes random warriors until they are worth this many units, then one structure. */
    SETUP_FIRST_SHARE: 30,

    /** The second system does the same up to this worth, when more than `SETUP_SPLIT_RESERVE` is in reserve as it begins. */
    SETUP_SECOND_SHARE: 25,

    /** With this much or less in reserve the second system takes everything that is left, and the third one stays empty. */
    SETUP_SPLIT_RESERVE: 50,

    /** The conditional units of the starting forces: `weight` of the piece out of all the `total` weight, as a share of `SETUP_POWER`. */
    setupShare(weight, total) {
        return total > 0 ? weight * this.SETUP_POWER / total : 0;
    },

    // --- the objectives ------------------------------------------------------

    /**
     * The objective tokens of a seat still on the board, each with the state
     * of its world: who holds it, how strong, how far my nearest army is.
     */
    targets(view, seat) {
        const R = FS_RULES;
        const out = [];
        const teams = Teams.of(view);
        for (const obj of view.objectives || []) {
            // The token's model owner is a team id in the Coalition, not its representative seat.
            if (!teams.ownsObjective(seat, obj)) continue;
            const sys = R.system(view, obj.system);
            if (!sys) continue;
            const area = R.area(sys, obj.area);
            const holders = [...R.warSeatsAt(view, obj.system, obj.area)];
            const enemy = holders.filter(s => teams.isFoe(seat, s));
            let defence = 0;
            for (const s of enemy) defence += this.powerAt(view, s, obj.system, obj.area);
            const mine = this.sidePowerAt(view, seat, obj.system, obj.area);
            // Held by me — or by my teammate: the refresh collects it for the team either way.
            const control = R.objectiveCollector(view, obj) ? 'friendly' : R.control(view, seat, obj.system, obj.area);
            const reach = this.partnersReach(view, seat, obj.system);
            out.push({
                id: obj.id, system: obj.system, pos: obj.area, world: area && area.world ? area.world.name : '',
                defence, mine, enemy, control, steps: reach.steps, near: reach.near,
            });
        }
        return out;
    },

    /** The tokens of the other players that lie on the worlds this seat holds. */
    exposed(view, seat) {
        const R = FS_RULES;
        const out = [];
        const teams = Teams.of(view);
        for (const obj of view.objectives || []) {
            const owner = R.objectiveOwnerSeat(view, obj);
            // Only a token owned by a foe team is exposed to a threat.
            if (!teams.objectiveIsFoe(seat, obj)) continue;
            const control = R.control(view, seat, obj.system, obj.area);
            const theirs = R.objectiveCollector(view, obj) ? 'friendly' : 'none';
            out.push({ id: obj.id, owner, system: obj.system, pos: obj.area, mine: control === 'friendly', theirs: theirs === 'friendly',
                defence: this.sidePowerAt(view, seat, obj.system, obj.area), threat: this.threatOn(view, owner, obj.system) });
        }
        return out;
    },

    /**
     * The army that may take a token of `owner` from a system: his own and, in a
     * team game, his teammate's — the tokens of a team are collected by both.
     */
    threatOn(view, owner, system) {
        const sum = { steps: Infinity, near: 0, power: 0 };
        for (const seat of Teams.of(view).members(owner)) {
            const reach = this.reach(view, seat, system);
            sum.steps = Math.min(sum.steps, reach.steps);
            sum.near += reach.near;
            sum.power += reach.power;
        }
        return sum;
    },

    /**
     * The seats that lead the party: the leader of a free-for-all, or both
     * players of the team that collected the most tokens (the team game counts
     * the tokens of a team together). Empty while nobody leads alone.
     */
    leaders(view) {
        const teams = Teams.of(view);
        if (!teams.active) {
            const one = this.leader(view);
            return one === null ? [] : [one];
        }
        let best = null, tie = false;
        for (const seats of teams.sides()) {
            const alive = seats.some(seat => !view.players[seat].eliminated);
            if (!alive) continue;
            const sum = teams.objectiveCount(teams.teamOf(seats[0]));
            if (!best || sum > best.sum) { best = { seats, sum }; tie = false; }
            else if (sum === best.sum) tie = true;
        }
        return best && !tie && best.sum > 0 ? best.seats.slice() : [];
    },

    /** The seat with the most collected objectives, and whether he leads alone. */
    leader(view) {
        let best = null, tie = false;
        for (const p of view.players) {
            if (p.eliminated) continue;
            if (!best || (p.objectives || 0) > (best.objectives || 0)) { best = p; tie = false; }
            else if ((p.objectives || 0) === (best.objectives || 0)) tie = true;
        }
        return best && !tie && (best.objectives || 0) > 0 ? best.seat : null;
    },

    // --- the team ------------------------------------------------------------

    /**
     * The coalition: a bot that works under the order of its teammate takes at most this share of the deploy
     * limit and of the common pool; the owner of the token has the rest.
     */
    MATE_SHARE: 0.5,

    /** What a face-down deploy or strategize order of a teammate is expected to spend from the common pool, in materiel: the budget of the round counts it. */
    MATE_DEPLOY_SPEND: 4,
    MATE_STRATEGIZE_SPEND: 3,

    /** A command level that a shared city gives to the teammate is worth this share of one given to the bot itself. */
    MATE_CITY_WEIGHT: 0.7,

    /** A unit of the teammate weighs this much more than an equal unit of the bot when the damage is dealt: the hits fall on its own pieces first. */
    ALLY_HIT_WEIGHT: 1.25,

    /** The questions of the cards that destroy or hurt the units they name: the answer is aimed at the foes. */
    HARM_UNIT_OPS: ['destroy', 'destroyDamagedFoe', 'damageFirst'],

    /** The worth of a faction ability by its step: a sure gain beats a purchase, a purchase beats a move. */
    ABILITY_WORTH: { gainAsset: 3, placeUnit: 2.5, placeStructure: 2.5, guardDeploy: 2.5, drawEvents: 1.5, moveStructure: 1, moveUnits: 1 },
    ABILITY_WORTH_OTHER: 1,

    /** An ability that buys needs this much materiel in the pool; without it, it is worth nothing. */
    ABILITY_BUY_MATERIEL: 2,
    ABILITY_BUYS: ['placeUnit', 'placeStructure', 'guardDeploy', 'payMateriel'],

    /**
     * What the ability of a faction is worth now, as the sum of the worth of its steps (the steps
     * are `FS_EFFECTS.abilityFor(faction)`); an ability that buys is worth nothing without the materiel for it.
     * @param {string[]} ops the names of the steps @param {number} materiel what the pool holds
     */
    abilityWorth(ops, materiel) {
        let worth = 0;
        for (const op of ops) worth += this.ABILITY_WORTH[op] === undefined ? this.ABILITY_WORTH_OTHER : this.ABILITY_WORTH[op];
        const buys = ops.some(op => this.ABILITY_BUYS.includes(op));
        return buys && materiel < this.ABILITY_BUY_MATERIEL ? 0 : worth;
    },

    // --- the battle ---------------------------------------------------------

    /** The average icons of a combat deck (the deck is public): what a card of it brings. */
    deckAverage(faction, names) {
        let att = 0, def = 0, morale = 0, n = 0;
        for (const name of names || []) {
            const card = FS_CATALOG.card('combat', faction, name);
            if (!card) continue;
            att += card.icons.att || 0; def += card.icons.def || 0; morale += card.icons.morale || 0; n++;
        }
        return n ? { att: att / n, def: def / n, morale: morale / n } : { att: 0.8, def: 0.8, morale: 0.5 };
    },

    // --- the battle in progress ----------------------------------------------

    /**
     * How sure a lead in morale is: the spread of the final gap between the
     * sides, in morale. The dice and the cards laid are on the table; what is
     * left to chance is the cards to come and the units the damage falls on.
     */
    BATTLE_SPREAD: 2.5,

    /**
     * A battle is lost — and its units may leave it by a retreat or a move away —
     * when the chance to win it is below this. A battle over the token of the
     * bot's own faction is fought to the end: it is given up only when nothing
     * is left to hope for.
     */
    LEAVE_BELOW: 0.3,
    LEAVE_BELOW_TOKEN: 0.1,

    /** A battle over the own token may be fed this many units above the capacity of the world: a couple of warriors for a sure win. */
    TOKEN_SURPLUS: 2,

    /** A group of this size (or more) that attacks without any token at odds below this is not sent: it would die for nothing. */
    WIPE_MIN_GROUP: 2,
    WIPE_BELOW: 0.45,

    /** A system where this many rounds passed without a gain is a dead end: the bot changes its plan there. */
    STALEMATE_ROUNDS: 2,

    /** This many attacks of one round are a dead end even before the rounds pass. */
    STALEMATE_ATTACKS: 2,

    /** One round after the dead end the memory is half as strong; after this many rounds it is gone. */
    STALEMATE_COOLDOWN: 2,
    STALEMATE_WEAKEN: 0.5,

    /** What another battle in a dead-end system costs, in materiel: a token fight is still worth something. */
    STALEMATE_PENALTY: 14,
    STALEMATE_TOKEN_PENALTY: 5,

    /** What a card that leads out of a battle not yet lost costs, in materiel: ten is never taken while the hand holds another card. */
    EXIT_CARD_PENALTY: 10,

    /**
     * A retreat into an area that cannot hold the units destroys the surplus for certain; the friendliness
     * of the area is only a hope. The worth of the units lost counts this many times over.
     */
    RETREAT_LOSS_WEIGHT: 2,

    /**
     * The morale that `damage` takes from the pieces of a side: the owner
     * routes the piece that can swallow the rest of the damage, the cheapest in
     * morale first; with no such piece the cheapest pieces fall one by one. The
     * pieces hit leave the list (`pieces`: `{health, morale}` of the standing ones).
     */
    moraleLost(pieces, damage) {
        let left = Math.max(0, damage), lost = 0;
        while (left > 0 && pieces.length) {
            const cheapest = (a, b) => a.morale - b.morale || b.health - a.health;
            const hit = pieces.filter(p => p.health > left).sort(cheapest)[0] || pieces.slice().sort(cheapest)[0];
            lost += hit.morale;
            left -= Math.min(left, hit.health);
            pieces.splice(pieces.indexOf(hit), 1);
        }
        return lost;
    },

    /**
     * The chance of a seat to win the battle in progress, 0..1: the morale each
     * side holds now, plus the cards it has still to lay (the icons of its hand
     * for the bot, of the known deck for the foe), minus the morale of the units
     * the damage of the rounds left will rout or destroy. The defender wins a tie.
     */
    battleOdds(view, seat) {
        const R = FS_RULES;
        const c = view.combat;
        const mine = c ? CombatSides.sideOf(c, seat) : null;
        if (!mine) return 0.5;
        const turn = CombatTurn.of(c);
        const cards = CombatCards.of(c);
        // The damage steps still to come: this round's is one of them.
        const left = Math.max(1, turn.maxRounds - turn.round + 1);
        const stand = side => {
            const owner = CombatSides.seatOf(c, side);
            const player = view.players[owner];
            const own = side === mine;
            const now = R.combatValues(view, side);
            const laid = cards.played(side).some(x => x && x.round === turn.round);
            // A card a round; the bot cannot lay more than its hand holds.
            const more = Math.min(left - (laid ? 1 : 0), own ? cards.hand(side).length : left);
            return {
                att: now.att, def: now.def, morale: now.morale, more,
                avg: this.deckAverage(player.faction, own ? cards.hand(side) : player.decksCombatKnown),
                pieces: R.damagePieces(view, side).filter(p => !p.routed).map(p => ({ health: p.health, morale: p.morale || 0 })),
            };
        };
        const me = stand(mine), foe = stand(CombatSides.foe(mine));
        for (let round = 0; round < left; round++) {
            for (const s of [me, foe]) {
                if (round < left - s.more) continue;
                s.att += s.avg.att; s.def += s.avg.def; s.morale += s.avg.morale;
            }
            const lostMe = this.moraleLost(me.pieces, foe.att - me.def);
            const lostFoe = this.moraleLost(foe.pieces, me.att - foe.def);
            me.morale -= lostMe; foe.morale -= lostFoe;
        }
        const edge = mine === 'defender' ? 0.5 : -0.5;
        return 1 / (1 + Math.exp(-(me.morale - foe.morale + edge) / this.BATTLE_SPREAD));
    },

    /**
     * Does the step take the units of its owner out of the battle: a retreat, an
     * evacuation, a move to another area? A unit brought INTO the battle (from
     * anywhere on the board, to the world of the battle) does not leave it; a
     * choice leaves only when every option does — the player may take another.
     * `kind` ('attack' | 'defense') drops the steps that are for the other side.
     */
    leavesBattle(step, kind) {
        if (!step || typeof step !== 'object' || step.who === 'foe') return false;
        if (kind && step.cond && step.cond.side && step.cond.side !== kind) return false;
        if (step.op === 'retreat' || step.op === 'evacuate') return true;
        if ((step.op === 'moveUnit' || step.op === 'moveUnits') && !step.allBoard && !/^combat/.test(step.dest || '')) return true;
        if (step.op === 'teleport' && step.to !== 'combatWorld') return true;
        if (step.op === 'choice') return (step.options || []).length > 0 && step.options.every(o => this.leavesBattle(o, kind));
        return (step.then || []).some(s => this.leavesBattle(s, kind));
    },

    /**
     * A card whose ability can take the units of its player out of the battle on
     * this side: a retreat, a move away. The unit text counts only while its unit
     * stands in the battle. A card that merely saves a unit from destruction
     * (`retreatInstead`) is not one: it cuts the losses and is always welcome.
     */
    exitCard(view, seat, side, card) {
        const faction = view.players[seat].faction;
        const kind = side === 'attacker' ? 'attack' : 'defense';
        const texts = [card.general];
        if (card.unit && FS_EFFECTS.meetsRequisite(card, FS_RULES.presentNames(view, seat), { kind: 'combat', faction })) texts.push(card.unit);
        return texts.some(text => text && !/^—/.test(text)
            && FS_EFFECTS.parse(text, { kind: 'combat', faction }).some(step => this.leavesBattle(step, kind)));
    },

    /**
     * The worth of a combat card in the hand now: the icons against the
     * expected card of the enemy, the unit ability when its unit stands in
     * the battle, the morale when the battle is about to be decided.
     */
    cardScore(view, seat, side, card, w) {
        const R = FS_RULES;
        const c = view.combat;
        const foe = CombatSides.foe(side);
        const foeSeat = CombatSides.seatOf(c, foe);
        const me = R.combatValues(view, side);
        const them = R.combatValues(view, foe);
        const turn = CombatTurn.of(c);
        const round = turn.round || 1;
        const theirDeck = this.deckAverage(view.players[foeSeat].faction, view.players[foeSeat].decksCombatKnown);
        const icons = card.icons || {};
        // What the enemy adds this round, on average.
        const themAtt = them.att + theirDeck.att, themDef = them.def + theirDeck.def;
        const myAtt = me.att + (icons.att || 0), myDef = me.def + (icons.def || 0);
        const dealt = Math.max(0, myAtt - themDef) - Math.max(0, me.att - themDef);
        const saved = Math.max(0, themAtt - me.def) - Math.max(0, themAtt - myDef);
        // The last round decides by morale: the icons of morale weigh more then.
        const moraleWeight = round >= 3 ? 1.6 : (round === 2 ? 0.9 : 0.5);
        const moraleGap = (me.morale + (icons.morale || 0)) - (them.morale + theirDeck.morale);
        let score = dealt * 1.5 + saved * 1.2 + (icons.morale || 0) * moraleWeight;
        if (round >= 3 && moraleGap > 0 && moraleGap - (icons.morale || 0) <= 0) score += 3;
        // The unit ability: only with its unit in the battle.
        if (card.unit) {
            const present = R.presentNames(view, seat);
            const faction = view.players[seat].faction;
            if (FS_EFFECTS.meetsRequisite(card, present, { kind: 'combat', faction })) score += 1.5 + this.textWorth(card.unit) * 0.5;
            else score -= 0.3;
        }
        score += this.textWorth(card.general) * 0.5;
        // The tastes of the character: the cards it likes get a little more.
        if (w && w.likesCombat && w.likesCombat.includes(card.name)) score += 1;
        return score;
    },

    /** A rough worth of the text of a card: what it gives and what it costs. */
    textWorth(text) {
        if (!text || /^—/.test(text)) return 0;
        let worth = 0;
        const t = String(text);
        const tokens = /(\d+)\s*`(?:att|def)\. token`/g;
        let m;
        while ((m = tokens.exec(t))) worth += Number(m[1]) * 0.7;
        if (/`any cube`|`att\. cube`|`def\. cube`|`morale cube`/.test(t)) worth += 0.8;
        if (/уничтож/i.test(t) && /противник/i.test(t)) worth += 1.5;
        if (/восстанов/i.test(t)) worth += 0.8;
        if (/подкреплен/i.test(t)) worth += 0.8;
        if (/переброс/i.test(t) && /противник/i.test(t)) worth += 0.6;
        if (/обязаны перебросить все свои/i.test(t) && !/противник/i.test(t)) worth -= 0.6;
        if (/деморализуйте 1 ваш/i.test(t)) worth -= 0.5;
        return worth;
    },

    /**
     * The order in which the hits fall on my pieces: a piece that can swallow
     * the whole damage and only rout is taken first (the cheapest of those),
     * otherwise the cheapest piece dies and the rest goes on. With `spareAllies` a piece of the
     * teammate weighs `ALLY_HIT_WEIGHT` times more: the allies stand in one area and take
     * the hits together, and the one who assigns them spares the pieces that are not his.
     * @param {boolean} [spareAllies]
     */
    damageOrder(view, seat, side, candidates, damage, spareAllies) {
        const R = FS_RULES;
        const worth = x => {
            if (x.kind === 'token') return 1;
            if (x.kind === 'structure') return 2.5;
            const unit = view.units.find(u => u.id === x.id);
            const def = unit ? R.unitOf(view, unit) : null;
            const ally = spareAllies && unit && unit.seat !== seat && Teams.of(view).sameTeam(unit.seat, seat);
            return def ? this.unitValue(def) * (ally ? this.ALLY_HIT_WEIGHT : 1) : 2;
        };
        const standing = candidates.filter(x => !x.routed);
        const routed = candidates.filter(x => x.routed);
        const order = [];
        let left = Math.max(0, damage || 0);
        const pool = standing.slice();
        while (pool.length) {
            let pick;
            if (left > 0) {
                const absorb = pool.filter(x => x.health > left);
                if (absorb.length) pick = absorb.sort((a, b) => worth(a) - worth(b) || a.health - b.health)[0];
                else pick = pool.sort((a, b) => worth(a) - worth(b) || b.health - a.health)[0];
            } else {
                // The rest of the list is a formality: the dearest pieces last.
                pick = pool.sort((a, b) => worth(a) - worth(b))[0];
            }
            order.push(pick);
            left -= Math.min(left, pick.health);
            pool.splice(pool.indexOf(pick), 1);
        }
        return order.concat(routed);
    },
};
