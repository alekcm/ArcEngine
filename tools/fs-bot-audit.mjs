#!/usr/bin/env node
// The audit of the bots: how often they fight for nothing, how many units they
// lose to their own overflow, how the dead ends of the map change their play.
//
//   node tools/fs-bot-audit.mjs --games=40 --rounds=8 --level=veteran
//
// It plays complete games with the engine and prints one JSON record. The same
// numbers are read by the arena and the personae check, but this one looks at
// what the bots remember: the battles that took nothing, the areas whose
// capacity was exceeded, the dead ends of the systems.
import { createEngineContext } from './fs-engine.mjs';

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
    const hit = argv.find(x => x.startsWith('--' + name + '='));
    return hit ? hit.slice(name.length + 3) : fallback;
};
const GAMES = Math.max(1, Number(arg('games', 40)) || 40);
const ROUNDS = Math.max(1, Number(arg('rounds', 8)) || 8);
const LEVEL = arg('level', 'veteran');
const PLAYERS = Math.max(2, Math.min(4, Number(arg('players', 2)) || 2));

const ctx = createEngineContext();
const { FS_RULES: R, FS_BOT, FSBotBrain: B, GameOutcome, GamePhase, FS_CATALOG, Teams,
    BattleField, CombatOutcome, CombatSides } = ctx;
const FACTIONS = FS_CATALOG.factions.map(f => f.id);

// The same rotation the arena uses: a seed names the factions of the table.
const rotation = seed => {
    const list = FACTIONS.slice();
    const out = [];
    let x = (seed * 2654435761) % 4294967296;
    while (out.length < PLAYERS && list.length) {
        x = (x ^ (x >>> 13)) >>> 0;
        x = Math.imul(x, 1597334677) >>> 0;
        x = (x ^ (x >>> 16)) >>> 0;
        out.push(list.splice(x % list.length, 1)[0]);
    }
    return out;
};

const audit = {
    games: 0, rounds: 0, battles: 0, attacks: 0, attackToken: 0, attackNoToken: 0,
    attackerWins: 0, attackerLosses: 0, retreats: 0, trims: 0, trimUnits: 0,
    noGain: 0, attackLossesNoToken: 0, attackerWiped: 0, attackerWipedNoToken: 0, bigWipesNoToken: 0,
    staleDeadEnds: 0, staleRounds: 0,
    objectives: new Array(PLAYERS).fill(0), units: new Array(PLAYERS).fill(0),
    plans: {}, refusals: 0,
};

for (let g = 0; g < GAMES; g++) {
    const seed = g + 1;
    const players = rotation(seed).map((faction, i) => ({ faction, name: 'P' + i }));
    const state = R.newGame({ seed, rounds: ROUNDS, players, interactiveSetup: seed % 2 === 1 });
    const bots = state.players.map(p => FS_BOT.create({ seat: p.seat, seed: 'audit|' + seed, level: LEVEL, persona: null }));
    audit.games++;
    let combat = null;
    let safety = 0;
    while (safety++ < 40000 && !GameOutcome.of(state).over) {
        const turn = FS_BOT.turn(state, () => true, seat => bots[seat]);
        if (!turn || !turn.step) break;
        const seat = turn.seat;
        const step = turn.step;
        if (step.advance) { R.advanceCombatSteps(state); continue; }
        // A combat object is the whole battle: its field, its sides and the
        // units that stood in it at the first step.
        if (state.combat && !combat) {
            const field = BattleField.of(state.combat);
            const attacker = CombatSides.seatOf(state.combat, 'attacker');
            const defender = CombatSides.seatOf(state.combat, 'defender');
            const token = (state.objectives || []).find(o => o.system === field.system && o.area === field.pos);
            const standing = state.units.filter(u => u.system === field.system && u.area === field.pos);
            combat = {
                field, attacker, defender, ownToken: !!token && token.seat === attacker,
                attackerIds: standing.filter(u => u.seat === attacker).map(u => u.id),
                defenderIds: standing.filter(u => u.seat === defender).map(u => u.id),
            };
            audit.battles++;
            audit.attacks++;
            if (combat.ownToken) audit.attackToken++; else audit.attackNoToken++;
        }
        const wasCombat = state.combat;
        let ok = false;
        for (const cmd of (step.tries || [step.cmd])) {
            const res = R.apply(state, seat, cmd);
            if (res && res.ok !== false) {
                ok = true;
                if (step.label === 'trimUnit') { audit.trims++; audit.trimUnits++; }
                if (step.label === 'retreat' && combat && seat === combat.attacker) audit.retreats++;
                break;
            }
        }
        if (!ok) {
            audit.refusals++;
            if (step.must) break;
        }
        if (combat && wasCombat && !state.combat) {
            const outcome = CombatOutcome.of(wasCombat);
            const winner = outcome && outcome.winnerSeat;
            const alive = new Set(state.units.map(u => u.id));
            const lost = combat.attackerIds.filter(id => !alive.has(id)).length;
            if (winner === combat.attacker) audit.attackerWins++; else audit.attackerLosses++;
            if (combat.attackerIds.length && lost === combat.attackerIds.length) {
                audit.attackerWiped++;
                if (!combat.ownToken) audit.attackerWipedNoToken++;
                if (combat.attackerIds.length >= 2 && !combat.ownToken) audit.bigWipesNoToken++;
            }
            if (!combat.ownToken) {
                audit.attackLossesNoToken += lost;
                if (winner !== combat.attacker) audit.noGain++;
            }
            combat = null;
        }
    }
    // What each bot learned: a dead end is a system where two rounds of its
    // attacks took nothing (or two attacks in one round).
    for (const bot of bots) {
        for (const rec of bot.memory.fights.values()) {
            if (!rec.futile) continue;
            audit.staleDeadEnds++;
            audit.staleRounds += rec.rounds.size;
        }
        const plan = bot.memory.plan;
        if (plan) audit.plans[plan.kind] = (audit.plans[plan.kind] || 0) + 1;
    }
    audit.rounds += Math.min(ROUNDS, GamePhase.of(state).round || ROUNDS);
    state.players.forEach(p => {
        audit.objectives[p.seat] += p.objectives || 0;
        audit.units[p.seat] += state.units.filter(u => u.seat === p.seat).length;
    });
}

audit.avgObjectives = audit.objectives.map(x => +(x / audit.games).toFixed(2));
audit.avgUnits = audit.units.map(x => +(x / audit.games).toFixed(1));
audit.avgRound = +(audit.rounds / audit.games).toFixed(2);
console.log(JSON.stringify(audit, null, 2));
