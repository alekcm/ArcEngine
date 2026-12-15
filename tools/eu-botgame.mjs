#!/usr/bin/env node
// EU4 — a whole game of bots, through the engine's own commands only.
// Usage: node tools/eu-botgame.mjs [--scenario=S2-01] [--seed=7] [--seeds=1,2]
// The host seats a bot in every place of the Scenario, starts the game, then
// steps the Turns (botTurn), the Phases (nextPhase) and the Round's Collect for
// the bots, until the table reports phase 'over'. Nothing here reads the rules:
// a refusal stops the run and is printed with its reason.
import vm from 'node:vm';
import { loadScripts } from '../tests/browser-scripts.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';


// The classic scripts in the order the page loads them (index.html, without the screen).
const FILES = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EUIcons.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js',
    'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUColonies.js', 'js/eu/EUState.js', 'js/eu/EUBotTarget.js', 'js/eu/EUBotDiplo.js', 'js/eu/EUBotCuria.js', 'js/eu/EUBotNaval.js', 'js/eu/EUBotAdmin.js',
    'js/eu/EUBot.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

/** Realms of the Scenario, as its own page prints them (data/scenarios.json). */
function realmsOf(env, id) {
    const all = env.get('EU_DATA').scenarios.scenarios.find(s => s.id === id);
    if (!all) throw new Error('нет сценария ' + id);
    return all.playerRealms || all.realms || [];
}

/**
 * One game of bots from the Scenario's own seats. `limit` caps the steps (a test
 * takes the first few Rounds; the tool takes the whole game).
 * @returns {{seed:number, ok:boolean, why?:string, phase?:string, steps:number, ms?:number,
 *   round?:string, reason?:string|null, winners?:number[]|null, standing?:any[]}}
 */
export function playOne(seed, { scenario = 'S2-01', limit = 20000, realms: given, commandTimeout = 15000, maxMs = 240000, onStep = null } = {}) {
    const env = loadScripts(FILES);
    const R = env.get('EURules'), State = env.get('EUState'), B = env.get('EUBot');
    const realms = (given && given.length ? given : null) || realmsOf(env, scenario);
    if (!realms.length) {
        // A Scenario this build has no card set for (S3-08, S2-04: their Realm
        // tables name powers of the 1618 side this build does not seat) still has
        // a table: the caller names the Realms, and the harness never seats none.
        throw new Error('у сценария ' + scenario + ' нет списка держав — назови их через realms');
    }
    const state = State.create({ seed, scenario });
    // node:test's timeout cannot interrupt a synchronous rules loop. Run each
    // host command with a VM watchdog so a regression fails with its own step
    // instead of hanging the entire suite indefinitely.
    env.ctx.botGameState = state;
    const host = cmd => {
        env.ctx.botGameCommand = cmd;
        try { return vm.runInContext('EURules.apply(botGameState, botGameCommand, { seat: 0 })', env.ctx, { timeout: commandTimeout }); }
        catch (e) { return { ok: false, reason: cmd.t + ': ' + e.message }; }
    };
    for (let i = 0; i < realms.length; i++) {
        state.seats.push({ seat: i, name: 'Бот ' + (i + 1), realm: null, ready: false, host: i === 0, connected: true });
    }
    for (let i = 0; i < realms.length; i++) {
        const r = host({ t: 'botSeat', seat: i, realm: realms[i], level: 'Hard' });
        if (!r.ok) throw new Error('botSeat ' + realms[i] + ': ' + r.reason);
    }
    for (let i = 0; i < realms.length; i++) {
        const c = R.missionChoiceOf(state, i);
        if (!c) continue;
        const r = R.apply(state, { t: 'pickMissions', ids: c.options.slice(0, c.picks).map(o => o.id) }, { seat: i });
        if (!r.ok) throw new Error('missions ' + realms[i] + ': ' + r.reason);
    }
    // A Realm whose setup card prints alternative pairs of Provinces (the Dutch in
    // S1-02) starts from the pair its player chose in the lobby (DEBT-SETUP-1).
    // A bot picks the first printed pair, as it picks the first Missions.
    for (let i = 0; i < realms.length; i++) {
        const pair = R.provinceChoiceOf(state, i);
        if (!pair) continue;
        const r = R.apply(state, { t: 'pickProvinces', index: 0 }, { seat: i });
        if (!r.ok) throw new Error('provinces ' + realms[i] + ': ' + r.reason);
    }
    const started = host({ t: 'start' });
    if (!started.ok) throw new Error('start: ' + started.reason);

    const t0 = Date.now();
    let steps = 0;
    while (state.phase === 'play' && steps < limit) {
        if (Date.now() - t0 >= maxMs) return { seed, ok: false, steps, why: `game watchdog: ${maxMs} ms at ${state.turn.age}.${state.turn.round}/${state.turn.phase}/${state.turn.seat}` };
        steps++;
        if (onStep) onStep(steps, state);
        const battle=state.battles.find(b=>b.open);
        if(battle){
            const result=R.apply(state,{t:'fight',where:battle.where},{seat:battle.attacker});
            if(!result.ok)return {seed,ok:false,why:'battle: '+result.reason,steps};
            continue;
        }

        if (state.turn.phase === 'action') {
            const seat = state.turn.seat;
            const mat = seat == null ? null : state.mats[seat];
            if (mat && mat.bot) {
                const r = host({ t: 'botTurn' });
                if (!r.ok) return { seed, ok: false, why: 'ход бота, место ' + seat + ': ' + r.reason, steps };
                continue;
            }
        }
        const command = state.turn.phase === 'peace' ? env.get('EUView').build(state, 0).peace.phaseCommand : 'nextPhase';
        const next = host({ t: command });
        if (!next.ok && state.turn.phase === 'income') {
            // The Collect of each bot seat, through the same command a player uses.
            for (const seat of realms.keys()) {
                if (state.mats[seat] && state.mats[seat].bot) R.apply(state, { t: 'collect' }, { seat });
            }
            const again = host({ t: 'nextPhase' });
            if (!again.ok) return { seed, ok: false, why: 'доход: ' + again.reason, steps };
            continue;
        }
        if (!next.ok) return { seed, ok: false, why: state.turn.phase + ': ' + next.reason, steps };
    }
    const standing = R.standings(state).map(r => ({ realm: r.realm, prestige: r.prestige }));
    return { seed, ok: state.phase === 'over', phase: state.phase, steps, ms: Date.now() - t0,
        round: state.turn.age + '.' + state.turn.round, reason: R.endReason(state) || (state.final && state.final.reason),
        winners: state.final ? state.final.winners : null, standing };
}

/** The command line: one line of JSON per seed, exit 1 when a game did not finish. */
function main() {
    const args = Object.fromEntries(process.argv.slice(2).map(a => {
        const m = a.match(/^--([^=]+)(?:=(.*))?$/);
        return m ? [m[1], m[2] === undefined ? true : m[2]] : [a, true];
    }));
    const scenario = String(args.scenario || 'S2-01');
    const seeds = String(args.seeds || args.seed || '7').split(',').map(Number);
    const limit = Number(args.limit || 20000);
    let bad = 0;
    for (const seed of seeds) {
        const out = playOne(seed, { scenario, limit });
        if (!out.ok) bad++;
        console.log(JSON.stringify(out));
    }
    process.exitCode = bad ? 1 : 0;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main();
