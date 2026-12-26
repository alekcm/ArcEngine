// ============================================================================
//  ArcEngine — Forbidden Stars: the LAN server
// ----------------------------------------------------------------------------
//  Serves the game over the local network: the static files of the project and
//  the game itself over a WebSocket. No dependencies — the WebSocket protocol
//  (RFC 6455) is implemented here, Node's http server does the rest.
//
//      node tools/fs-server.mjs [--port=8090]
//
//  The server owns the game: the clients send commands (FSRules.apply) and get
//  the new state back. Two to four players play in a room. A client that opens
//  the plain address lands in the default room (the one printed at startup);
//  anybody with a link ?room=CODE joins that room explicitly:
//      http://<this computer>:8090/?room=ABCD
//  Everybody chooses a faction and presses «Готов»; the host of the room (the
//  first player who is online) starts the party with «Начать игру».
// ============================================================================
import http from 'node:http';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import url from 'node:url';
import vm from 'node:vm';
import { execFile } from 'node:child_process';
import { createEngineContext } from './fs-engine.mjs';
import { lanAddresses, inviteLink } from './fs-net-address.mjs';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const NO_OPEN = process.argv.includes('--no-open');
const STRICT_PORT = process.argv.includes('--strict-port');
const argPort = process.argv.find(a => /^--port=\d+$/.test(a));
const PORT_BASE = argPort ? Number(argPort.split('=')[1]) : (Number(process.env.PORT) || 8090);
// The port the server actually bound to (it may differ from PORT_BASE when the
// port is taken and the next one is tried) — the invite links are built from it.
let boundPort = PORT_BASE;

// The build stamp: the short hash of the commit the server runs from, printed
// into the page — so it is always visible which build is actually served.
let GIT_COMMIT = 'unknown';
try {
    GIT_COMMIT = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
} catch { /* not a git checkout — the stamp stays 'unknown' */ }

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
    '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
    '.glb': 'model/gltf-binary', '.unity3d': 'application/octet-stream',
    '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
    '.ico': 'image/x-icon', '.obj': 'text/plain; charset=utf-8',
};

const C = { r: '\x1b[0m', b: '\x1b[1m', dim: '\x1b[2m', red: '\x1b[31m', grn: '\x1b[32m', ylw: '\x1b[33m', cyn: '\x1b[36m' };

// ---------------------------------------------------------------------------
//  The game rules in the server: the same classic scripts the browser loads.
// ---------------------------------------------------------------------------
const context = createEngineContext();
const FS_DATA = context.FS_DATA;
const FS_RULES = context.FS_RULES;
const FS_BOT = context.FS_BOT;
const GameOutcome = context.GameOutcome;
const CombatSides = context.CombatSides;
const GameLog = context.GameLog;
const Teams = context.Teams;

// The tempo of the bots, in milliseconds: a human has to see what happened.
// FS_BOT_DELAY=0 (the checks) makes the bots answer at once.
const BOT_TEMPO = process.env.FS_BOT_DELAY === undefined ? 1 : Math.max(0, Number(process.env.FS_BOT_DELAY) || 0);
// `mate`: a bot that owns an order of the coalition waits this long after the last move of its human teammate before it closes a step.
const BOT_DELAYS = { setup: 250, placeOrder: 900, moveUnits: 500, playCard: 900, effect: 400, combat: 600, other: 350, botsOnly: 120, mate: 10000 };
const RANDOM_FACTION_ID = '__fs_random_faction__';
const RANDOM_PERSONA_ID = '__fs_random_persona__';

function randomFactionId(pool) {
    const factions = pool && pool.length ? pool : FS_DATA.factions;
    return factions[crypto.randomInt(factions.length)].id;
}

function randomPersonaId(factionId) {
    const personas = FS_BOT.personasFor(factionId);
    return personas.length ? personas[crypto.randomInt(personas.length)].id : FS_BOT.defaults(factionId).persona;
}

// ---------------------------------------------------------------------------
//  Rooms
// ---------------------------------------------------------------------------
/** @type {Map<string, Room>} */
const rooms = new Map();

class Room {
    constructor(code) {
        this.code = code;
        /** @type {Player[]} */
        this.players = [];
        this.state = null;
        this.started = false;
        this.nextId = 1;
        this.log = [];
        // 'game' — the ordinary party; 'map' and 'battle' — the test modes of the lobby.
        this.mode = 'game';
        // «Отменить ход»: a snapshot of the state before every successful command,
        // newest last. One step back restores whatever the last command changed —
        // whose command it was does not matter.
        /** @type {any[]} */
        this.undoStack = [];
        // A test party is played by one person: both seats belong to him, so the
        // server sends the view of the seat that has to act right now.
        this.solo = false;
        // The length of the party the host chose: eight rounds by default, five
        // for a «блиц». It goes into newGame, and the state carries it from there.
        this.rounds = FS_RULES.ROUNDS;
        // The bots of the party: seat → FSBot, created at the start. The test
        // opponent of a solo party is not here — the human plays that seat.
        /** @type {Map<number, any>} */
        this.bots = new Map();
        this.botTimer = null;
        this.botRefusals = 0;
        this.nextBot = 1;
        // Grows with every change of the state: a bot's move planned for an
        // older state is dropped instead of being applied to the new one.
        this.version = 0;
        // «2×2» and «Коалиция»: the host switched a team game on — ONE mode per party:
        // free-for-all, 2×2 or the coalition. Every seat then carries the team its player
        // picked (`team`: 0 — α, 1 — β, and in the coalition 2 — γ, 3 — ε); the table is
        // seated by the picks at the start (FSTeams.js: α, β, α, β — or α, β, γ, α, β, γ).
        this.teams = false;
        // The coalition (docs/forbidden-stars/19-coalition.md): two to four teams of two,
        // and the map the host chose: 1 — three systems a team, 2 — four systems a team.
        this.coalition = false;
        this.map = 1;
    }

    // --- the teams of the lobby ------------------------------------------------

    /** The mode of the party: 'ffa', 'teams' (2×2) or 'coalition'. */
    get modeName() {
        return this.coalition ? 'coalition' : this.teams ? 'teams' : 'ffa';
    }

    /** How many seats the table has in this mode: four, and eight in the coalition. */
    maxSeats() {
        return this.coalition ? FS_RULES.COALITION_TEAMS_MAX * FS_RULES.COALITION_TEAM_SIZE : 4;
    }

    /** How many teams the lobby offers: two in 2×2, up to four in the coalition. */
    teamLimit() {
        return this.coalition ? FS_RULES.COALITION_TEAMS_MAX : 2;
    }

    /** How many teams the party at the table needs: two, and in the coalition one for every two players. */
    teamsNeeded() {
        return this.coalition ? Math.max(FS_RULES.COALITION_TEAMS_MIN, Math.ceil(this.players.length / FS_RULES.COALITION_TEAM_SIZE)) : 2;
    }

    /** How many seats picked each team: [α, β] — [α, β, γ, ε] in the coalition. */
    teamSizes() {
        const sizes = new Array(this.teamLimit()).fill(0);
        for (const p of this.players) if (Number.isInteger(p.team) && p.team >= 0 && p.team < sizes.length) sizes[p.team]++;
        return sizes;
    }

    /**
     * The host chooses the mode of the party. What a player (or the host, for a bot) chose
     * himself is kept for the next time: `pick` remembers it, `team` is what holds in the
     * mode that is on — a pick the mode has no team for waits, and the seat is seated anew.
     * @param {'ffa' | 'teams' | 'coalition'} mode
     */
    setMode(mode) {
        this.teams = mode === 'teams' || mode === 'coalition';
        this.coalition = mode === 'coalition';
        for (const p of this.players) p.team = this.validTeam(p.pick) ? p.pick : undefined;
        this.seedTeams();
    }

    /** Is this a team the mode that is on has? */
    validTeam(team) {
        return Number.isInteger(team) && team >= 0 && team < this.teamLimit();
    }

    /** A player (or the host, for a bot) chooses the team of a seat: the choice is kept across the modes. */
    pickTeam(player, team) {
        player.pick = team;
        player.team = team;
    }

    /** The host turns the team game on or off. */
    setTeams(on) {
        this.setMode(on ? (this.coalition ? 'coalition' : 'teams') : 'ffa');
    }

    /**
     * A seat without a pick joins the lowest team that still has room, so the
     * seats fill the teams in pairs from the start: the first two seats to α,
     * the next two to β, and so on — never one seat to every team first.
     * Every player can still change his team; the coalition seeds the teams
     * the party needs (two to four).
     */
    seedTeams() {
        if (!this.teams) return;
        for (const p of this.players) {
            if (this.validTeam(p.team)) continue;
            const sizes = this.teamSizes().slice(0, this.teamsNeeded());
            let team = sizes.findIndex(n => n < FS_RULES.COALITION_TEAM_SIZE);
            if (team < 0) team = sizes.indexOf(Math.min(...sizes));
            p.team = team;
        }
    }

    // «Добавить бота»: a seat with a faction, a character and a level; the host
    // may change all three or remove it. A bot is always ready.
    addBot(opts) {
        opts = opts || {};
        const taken = new Set(this.players.map(p => p.faction).filter(Boolean));
        const free = FS_DATA.factions.filter(f => !taken.has(f.id));
        const validFaction = FS_DATA.factions.some(f => f.id === opts.faction);
        const randomFaction = opts.faction === RANDOM_FACTION_ID || opts.randomFaction === true;
        const pool = randomFaction ? FS_DATA.factions : (free.length ? free : FS_DATA.factions);
        const factionId = !randomFaction && validFaction ? opts.faction : randomFactionId(pool);
        const randomPersona = randomFaction || opts.persona === RANDOM_PERSONA_ID;
        const defaults = FS_BOT.defaults(factionId);
        const bot = {
            id: null,
            publicId: 'bot' + this.nextBot++,
            name: randomFaction ? 'Бот' : defaults.name,
            faction: factionId,
            randomFaction,
            randomPersona,
            persona: randomPersona ? null
                : FS_BOT.persona(opts.persona) && FS_BOT.fits(opts.persona, factionId) ? opts.persona : defaults.persona,
            level: FS_BOT.level(opts.level).id,
            palette: null,
            seat: this.players.length,
            ready: true,
            ws: null,
            bot: true,
        };
        this.players.push(bot);
        this.seedTeams();
        return bot;
    }

    // The host changes a bot: the faction renames it, the character and the
    // level are kept as given.
    setBot(bot, patch) {
        if (patch.faction === RANDOM_FACTION_ID && patch.persona !== undefined) {
            return 'При случайной фракции характер тоже выбирается случайно.';
        }
        if (patch.faction !== undefined) {
            if (patch.faction === RANDOM_FACTION_ID) {
                bot.faction = randomFactionId(FS_DATA.factions);
                bot.randomFaction = true;
                bot.randomPersona = true;
                bot.name = 'Бот';
                bot.persona = null;
            } else {
                if (!FS_DATA.factions.some(f => f.id === patch.faction)) return 'Нет такой фракции.';
                if (bot.randomFaction || bot.faction !== patch.faction) {
                    bot.faction = patch.faction;
                    bot.randomFaction = false;
                    bot.randomPersona = false;
                    const defaults = FS_BOT.defaults(patch.faction);
                    bot.name = defaults.name;
                    bot.persona = defaults.persona;
                }
            }
        }
        if (patch.persona !== undefined) {
            if (bot.randomFaction) return 'При случайной фракции характер тоже выбирается случайно.';
            if (patch.persona === RANDOM_PERSONA_ID) {
                bot.randomPersona = true;
                bot.persona = null;
            } else {
                if (!FS_BOT.persona(patch.persona)) return 'Нет такого характера.';
                if (!FS_BOT.fits(patch.persona, bot.faction)) return 'Этот характер не подходит фракции бота.';
                bot.randomPersona = false;
                bot.persona = patch.persona;
            }
        }
        if (patch.level !== undefined) {
            if (!FS_BOT.LEVELS.some(l => l.id === patch.level)) return 'Нет такого уровня.';
            bot.level = patch.level;
        }
        if (patch.team !== undefined) {
            if (!this.teams) return 'Командная игра не включена.';
            if (!Number.isInteger(patch.team) || patch.team < 0 || patch.team >= this.teamLimit()) {
                return this.coalition ? 'Команд не больше четырёх: α, β, γ и ε.' : 'Команды две: α и β.';
            }
            this.pickTeam(bot, patch.team);
        }
        return '';
    }

    add(name, faction, id, palette) {
        let player = id ? this.players.find(p => !p.bot && p.id === id) : null;
        if (player) {
            if (name) player.name = name;
            if (faction) player.faction = faction;
            if (palette) player.palette = palette;
            return player;
        }
        player = {
            // The reconnect id is a secret, never a client-chosen or public id.
            // A room list is visible to every player, including an opponent.
            id: crypto.randomBytes(24).toString('base64url'),
            publicId: 'p' + this.nextId++,
            name: name || ('Игрок ' + (this.players.length + 1)),
            faction: faction || '',
            palette: palette || null,
            seat: this.players.length,
            // «Готов»: the player has locked his faction and waits for the start.
            // The flag survives a reconnect — it belongs to the seat, not the socket.
            ready: false,
            ws: null,
        };
        this.players.push(player);
        this.seedTeams();
        return player;
    }

    // The host of the room: the first player who is online. The role is not
    // sticky — when the first player drops out of the lobby, the next one can
    // start the party (or remove the offline seat), so nobody is ever locked out.
    host() {
        return this.players.find(p => !p.bot && p.ws && p.ws.open) || null;
    }

    remove(player) {
        const i = this.players.indexOf(player);
        if (i < 0) return;
        this.players.splice(i, 1);
        // This is called only in the lobby, before seats become fixed.
        this.players.forEach((p, seat) => { p.seat = seat; });
    }

    // Why the party cannot start yet — or { ok: true }. The host presses «Начать
    // игру»; everybody else has to be ready. Nothing starts by itself: the
    // third friend may still be opening the link while two have chosen.
    startStatus() {
        if (this.started) return { ok: false, msg: 'Игра уже идёт.' };
        if (this.players.length < 2) return { ok: false, msg: 'Нужен хотя бы ещё один игрок — отправьте друзьям ссылку.' };
        if (this.players.length > this.maxSeats()) {
            return { ok: false, msg: this.coalition ? 'В Коалиции не больше восьми игроков.' : 'В партии не больше четырёх игроков. Уберите лишних или включите «Коалицию».' };
        }
        // The coalition: two to four teams of two — the host cannot start a party
        // whose teams are not complete.
        if (this.coalition) {
            const n = this.players.length;
            if (n < FS_RULES.COALITION_TEAMS_MIN * FS_RULES.COALITION_TEAM_SIZE || n % FS_RULES.COALITION_TEAM_SIZE) {
                return { ok: false, msg: 'Коалиция: нужно от 4 до 8 игроков, по двое в команде — сейчас ' + n + '.' };
            }
            const picks = this.players.map(p => p.team);
            if (!Teams.valid(picks, n, true)) {
                const sizes = this.teamSizes();
                const shown = sizes.map((size, team) => ({ size, team })).filter(x => x.size || x.team < n / FS_RULES.COALITION_TEAM_SIZE);
                return { ok: false, msg: 'В каждой команде должно быть по два игрока: сейчас ' + shown.map(x => 'в «' + Teams.letter(x.team) + '» — ' + x.size).join(', ') + '.' };
            }
        }
        // 2×2: exactly four seats, two in each team — the host cannot start
        // a party that the rules of the team game do not know.
        else if (this.teams) {
            const need = FS_RULES.TEAM_PLAYERS;
            if (this.players.length !== need) {
                return { ok: false, msg: 'Командная игра 2×2: нужно ровно ' + need + ' игрока — не хватает ' + (need - this.players.length) + '. Добавьте ботов или выключите «2×2».' };
            }
            if (!Teams.valid(this.players.map(p => p.team), this.players.length)) {
                const sizes = this.teamSizes();
                return { ok: false, msg: 'В каждой команде должно быть по два игрока: сейчас в «' + Teams.letter(0) + '» — ' + sizes[0] + ', в «' + Teams.letter(1) + '» — ' + sizes[1] + '.' };
            }
        }
        const host = this.host();
        const noFaction = this.players.filter(p => !p.faction);
        if (noFaction.length) return { ok: false, msg: 'Ждём выбор фракции: ' + noFaction.map(p => p.name).join(', ') + '.' };
        // Two players may take one faction: the engine keeps the objective
        // tokens by the owner's seat and paints the second army differently.
        const notReady = this.players.filter(p => p !== host && !p.ready);
        if (notReady.length) return { ok: false, msg: 'Ждём готовность: ' + notReady.map(p => p.name).join(', ') + '.' };
        return { ok: true, msg: '' };
    }

    // The party itself: the galaxy is built together (interactiveSetup).
    start() {
        const status = this.startStatus();
        if (!status.ok) return status;
        // Random factions stay masked while the room is open. A random persona
        // is chosen by the server only when the game starts, and its identity
        // remains private for the entire game.
        const seed = (Date.now() % 100000) + 1;
        // The team game seats the table α, β, α, β: the turn passes from one
        // team to the other. Everything below counts the seats from here.
        if (this.teams) {
            this.players = Teams.seatOrder(this.players.map(p => p.team), this.coalition).map(index => this.players[index]);
            for (let place = 0; place < this.players.length; place++) this.players[place].seat = place;
        }
        const gamePlayers = this.players.map(p => ({
            name: p.bot && p.randomFaction ? FS_BOT.defaults(p.faction).name : p.name,
            faction: p.faction,
            palette: p.palette,
        }));
        this.state = FS_RULES.newGame({ seed, rounds: this.rounds, players: gamePlayers, interactiveSetup: true,
            teams: this.teams ? Teams.tableTeams(this.players.length, this.coalition) : undefined,
            coalition: this.coalition ? { map: this.map } : undefined });
        for (const p of this.players) if (p.bot) {
            if (p.randomFaction) {
                p.name = FS_BOT.defaults(p.faction).name;
                p.randomFaction = false;
            }
            if (p.randomPersona || !FS_BOT.fits(p.persona, p.faction)) {
                p.persona = randomPersonaId(p.faction);
            }
        }
        this.started = true;
        this.undoStack = [];
        this.version++;
        // The bots of the party: the seed of the party and the seat repeat a
        // bot's game exactly (node tools/fs-play.mjs --seed=… --vs=…).
        this.bots = new Map();
        for (const p of this.players) {
            if (p.bot) this.bots.set(p.seat, FS_BOT.create({ seat: p.seat, seed, level: p.level, persona: p.persona }));
        }
        if (this.bots.size) console.log(C.dim + '  [бот] партия «' + this.code + '», сид ' + seed + ': '
            + [...this.bots.keys()].map(seat => this.players[seat].name + ' (' + this.players[seat].faction + ', ' + this.players[seat].level + ')').join(', ') + C.r);
        return { ok: true, msg: '' };
    }
}

// ---------------------------------------------------------------------------
//  The bots play: after every change of the state the server looks whose
//  decision the game waits for; a bot's seat gets its move after a short pause
//  (a human has to see what happened). The move is applied by the same
//  FS_RULES.apply as a human's command, with the same checks.
// ---------------------------------------------------------------------------
function botDelay(room, step, state, hold) {
    if (!BOT_TEMPO) return 0;
    // A human teammate works under the order of this bot: the step is not closed over his head.
    if (hold) return BOT_DELAYS.mate * BOT_TEMPO;
    // Bots among themselves wait for nobody: a war of two bots goes fast.
    // Every seat of both sides counts: a human ally stands in the battle too.
    const humansIn = state.combat && ['attacker', 'defender']
        .some(side => CombatSides.seatsOf(state.combat, side).some(seat => !room.bots.has(seat)));
    if (state.combat && !humansIn) return BOT_DELAYS.botsOnly * BOT_TEMPO;
    const label = step && step.label || 'other';
    const ms = state.phase === 'setup' ? BOT_DELAYS.setup
        : BOT_DELAYS[label] !== undefined ? BOT_DELAYS[label]
        : state.combat ? BOT_DELAYS.combat : BOT_DELAYS.other;
    return ms * BOT_TEMPO;
}

function driveBots(room) {
    if (!room.state || !room.bots.size || room.botTimer) return;
    const state = room.state;
    if (state.over || GameOutcome.of(state).over) return;
    // While the cards are chosen both players act at once: a bot lays its card down even
    // when a human is still choosing his.
    // Two allies on one side of a battle agree who fights between themselves: a
    // bot takes the choice only when no human stands on that side.
    // A bot that works under the order of its human teammate (the coalition) moves too: it is asked first.
    const turn = FS_BOT.turn(state, s => room.bots.has(s), s => room.bots.get(s), (seat, e) => {
        console.error(C.red + '  [бот] ' + room.players[seat].name + ' упал: ' + (e && e.stack || e) + C.r);
        botFailure(room, seat, e);
    });
    if (!turn) return;
    const seat = turn.seat;
    const version = room.version;
    let step = turn.step;
    if (!step) {
        // Nothing to do at its own turn is a bug of the bot, not of the party:
        // the mandatory ending commands of the phase are tried instead.
        step = { tries: botFallbacks(state), label: 'fallback' };
    }
    room.botTimer = setTimeout(() => {
        room.botTimer = null;
        // A human changed the state (a command, «Отменить ход») while the bot
        // was thinking: the move belongs to the old state — think again.
        if (room.version !== version || room.state !== state) { driveBots(room); return; }
        botApply(room, seat, step);
    }, botDelay(room, step, state, turn.hold));
}

function botApply(room, seat, step) {
    const state = room.state;
    if (step.advance) {
        FS_RULES.advanceCombatSteps(state);
        room.version++;
        sendState(room);
        driveBots(room);
        return;
    }
    const tries = step.tries || [step.cmd];
    let ok = false, lastError = '';
    for (const cmd of tries) {
        let res;
        try { res = FS_RULES.apply(state, seat, cmd); }
        catch (e) { res = { ok: false, error: String(e && e.message || e) }; botFailure(room, seat, e, cmd); }
        if (res && res.ok !== false) { ok = true; break; }
        lastError = res && res.error || '';
    }
    if (!ok) {
        room.botRefusals++;
        if (process.env.FS_DEBUG) console.log('  [бот] отказ «' + step.label + '»: ' + lastError);
        // The bot remembers what was refused and offers something else; the
        // ending commands come last. A bot that is refused again and again
        // leaves the party to the humans («Отменить ход» is theirs) and says so.
        if (room.botRefusals > 40) {
            console.error(C.red + '  [бот] ' + room.players[seat].name + ' не нашёл законного хода: ' + lastError + C.r);
            botFailure(room, seat, new Error('нет законного хода: ' + lastError), tries[0]);
            return;
        }
        room.botTimer = setTimeout(() => { room.botTimer = null; driveBots(room); }, 0);
        return;
    }
    room.botRefusals = 0;
    // The line of the character goes to the log after the move it belongs to.
    if (step.say) GameLog.of(state).add(seat, step.say);
    room.version++;
    sendState(room);
    driveBots(room);
}

// The commands that end the current step of the game: when the bot has no
// move, the party still goes on.
function botFallbacks(state) {
    if (state.pending) return [{ type: 'effect', answer: { no: true } }, { type: 'effect', answer: {} }, { type: 'effect', answer: { yes: true } }, { type: 'effect', answer: { choice: 0 } }];
    if (state.combat) return [{ type: 'combat', action: 'reinforce', count: 0 }, { type: 'combat', action: 'playCard', index: 0 }];
    if (state.phase === 'operations' && state.order) {
        return [{ type: 'finishAdvance' }, { type: 'endAdvance' }, { type: 'deployStructures' }, { type: 'finishDeploy' }, { type: 'finishGuardDeploy' },
            { type: 'finishStrategize' }, { type: 'finishDominate' }];
    }
    if (state.phase === 'refresh') return [{ type: 'resolveEvent' }, { type: 'nextPhase' }];
    if (state.phase === 'setup') return [{ type: 'finishSetupForces' }];
    return [{ type: 'nextPhase' }];
}

// A failure of a bot is written next to the server, with the state: the party
// is reproducible from it (seed, seat, the state before the move).
function botFailure(room, seat, error, cmd) {
    try {
        const file = path.join(os.tmpdir(), 'fs-bot-failure-' + room.code + '-' + Date.now() + '.json');
        fs.writeFileSync(file, JSON.stringify({ room: room.code, seat, cmd: cmd || null, error: String(error && error.stack || error), state: room.state }, null, 1));
        console.error(C.red + '  [бот] состояние сохранено: ' + file + C.r);
    } catch (e) { /* the diagnosis must not take the server down */ }
}

// The default room: everybody who opens the plain address the server prints
// lands in one common room — the friends do not have to exchange a code at all.
// Rooms with an explicit ?room=CODE still work for separate games.
const defaultRoom = new Room(roomCode());
rooms.set(defaultRoom.code, defaultRoom);

// The seat a solo player has to act for right now: the question of an effect,
// the step of a combat, the placement of a tile or the ordinary turn.
function activeSeat(state) {
    return FS_RULES.activeSeat(state);
}

// The two seats of a test party: the host and the opponent he also plays.
function testSeats(host) {
    const hostFaction = host.faction || FS_DATA.factions[0].id;
    const foe = FS_DATA.factions.find(f => f.id !== hostFaction) || FS_DATA.factions[1];
    // The opponent has a public lobby id, but no reconnect credential or socket.
    // Prepare it without changing the room: construction of the test may fail.
    const foePlayer = { id: null, publicId: 'bot', name: 'Противник', faction: foe.id, seat: 1, ws: null, bot: true };
    return {
        foePlayer,
        players: [
            { name: host.name, faction: hostFaction, palette: host.palette || null },
            { name: foePlayer.name, faction: foe.id, palette: foePlayer.palette || null },
        ],
    };
}

// The two test modes of the lobby. 'map' opens the same 1×1 party with the board
// already assembled; 'battle' puts the chosen troops and decks on one field.
function startTest(room, host, msg) {
    if (room.started) return { ok: false, error: 'Партия уже идёт: обновите страницу, чтобы начать тест.' };
    // Validate before touching the room or inserting the test opponent. A solo
    // party must not overwrite other players (including temporarily offline ones).
    if (msg.mode !== 'map' && msg.mode !== 'battle') return { ok: false, error: 'Неизвестный режим теста.' };
    if (room.players.length !== 1 || room.players[0] !== host) {
        return { ok: false, error: 'Тест доступен одному игроку: откройте отдельную комнату через ?room=КОД.' };
    }
    const { players, foePlayer } = testSeats(host);
    const seed = (Date.now() % 100000) + 1;
    let state;
    if (msg.mode === 'map') {
        state = FS_RULES.newReadyGame({ seed, players });
    } else {
        const battle = msg.battle || {};
        state = FS_RULES.newBattleTest({
            seed, players,
            kind: battle.kind === 'space' ? 'space' : 'ground',
            units: battle.units || {},
            foeUnits: battle.foeUnits || {},
            cards: battle.cards || [],
            foeCards: battle.foeCards || [],
        });
    }
    // Commit the room only after the engine successfully constructed the game.
    host.seat = 0;
    room.players.push(foePlayer);
    room.state = state;
    room.mode = msg.mode;
    room.solo = true;
    room.started = true;
    room.undoStack = [];
    return { ok: true };
}

function roomCode() {
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code;
    do {
        code = '';
        for (let i = 0; i < 4; i++) code += letters[crypto.randomInt(letters.length)];
    } while (rooms.has(code));
    return code;
}

// ---------------------------------------------------------------------------
//  WebSocket (RFC 6455) — the server side
// ---------------------------------------------------------------------------
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

class WS {
    constructor(socket) {
        this.socket = socket;
        this.buffer = Buffer.alloc(0);
        this.fragments = [];
        this.fragmentOpcode = 0;
        this.open = true;
        socket.on('data', chunk => this.onData(chunk));
        socket.on('close', () => {
            this.open = false;
            if (this.onClose) this.onClose();
        });
        socket.on('error', () => { this.open = false; });
    }

    onData(chunk) {
        this.buffer = Buffer.concat([this.buffer, chunk]);
        for (;;) {
            const frame = this.readFrame();
            if (!frame) break;
            this.onFrame(frame);
        }
    }

    // One frame from the buffer (null — the data is not complete yet).
    readFrame() {
        const buf = this.buffer;
        if (buf.length < 2) return null;
        const fin = (buf[0] & 0x80) !== 0;
        const opcode = buf[0] & 0x0f;
        const masked = (buf[1] & 0x80) !== 0;
        let len = buf[1] & 0x7f;
        let offset = 2;
        if (len === 126) {
            if (buf.length < offset + 2) return null;
            len = buf.readUInt16BE(offset);
            offset += 2;
        } else if (len === 127) {
            if (buf.length < offset + 8) return null;
            len = Number(buf.readBigUInt64BE(offset));
            offset += 8;
        }
        let mask = null;
        if (masked) {
            if (buf.length < offset + 4) return null;
            mask = buf.subarray(offset, offset + 4);
            offset += 4;
        }
        if (buf.length < offset + len) return null;
        const payload = Buffer.from(buf.subarray(offset, offset + len));
        if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
        this.buffer = buf.subarray(offset + len);
        return { fin, opcode, payload };
    }

    onFrame(frame) {
        if (frame.opcode === 0x8) { this.close(); return; }         // close
        if (frame.opcode === 0x9) { if (this.open) this.sendFrame(0xA, frame.payload); return; }   // ping -> pong
        if (frame.opcode === 0xA) return;                            // pong
        if (frame.opcode === 0x0) {                                  // a fragment
            this.fragments.push(frame.payload);
            if (frame.fin) {
                const data = Buffer.concat(this.fragments);
                this.fragments = [];
                this.onMessage(data.toString('utf8'));
            }
            return;
        }
        // The first piece of a fragmented message: the rest follows in opcode 0 frames.
        if (!frame.fin) { this.fragments = [frame.payload]; return; }
        this.onMessage(frame.payload.toString('utf8'));
    }

    onMessage(text) {
        let msg;
        try { msg = JSON.parse(text); } catch { return; }
        try {
            this.handler(msg);
        } catch (e) {
            this.send({ t: 'err', msg: String(e && e.message ? e.message : e) });
        }
    }

    // A text frame (the server does not mask).
    send(obj) {
        if (!this.open) return;
        const data = Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj), 'utf8');
        this.sendFrame(0x1, data);
    }

    sendFrame(opcode, data) {
        const len = data.length;
        let header;
        if (len < 126) {
            header = Buffer.alloc(2);
            header[1] = len;
        } else if (len < 65536) {
            header = Buffer.alloc(4);
            header[1] = 126;
            header.writeUInt16BE(len, 2);
        } else {
            header = Buffer.alloc(10);
            header[1] = 127;
            header.writeBigUInt64BE(BigInt(len), 2);
        }
        header[0] = 0x80 | opcode;
        try {
            this.socket.write(Buffer.concat([header, data]));
        } catch (e) {
            this.open = false;
        }
    }

    close() {
        this.open = false;
        try { this.sendFrame(0x8, Buffer.alloc(0)); } catch { /* the socket is gone */ }
        this.socket.end();
    }
}

// ---------------------------------------------------------------------------
//  The game protocol
// ---------------------------------------------------------------------------
function broadcast(room, message, except) {
    for (const p of room.players) {
        if (!p.ws || p.ws === except) continue;
        p.ws.send(message);
    }
}

function sendState(room) {
    if (!room.state) return;
    const soloSeat = room.solo ? activeSeat(room.state) : null;
    for (const p of room.players) {
        if (!p.ws) continue;
        const view = FS_RULES.view(room.state, room.solo ? soloSeat : p.seat);
        // How many steps «Отменить ход» can go back.
        view.undo = room.undoStack.length;
        if (room.solo) {
            // The client shows the same chair to the player and tells him whom he plays.
            view.solo = true;
            view.mode = room.mode;
        }
        p.ws.send({ t: 'state', view, solo: room.solo || undefined, mode: room.mode });
    }
}

// Only well-formed #rrggbb colors survive; anything else is dropped so the
// clients can fall back to faction-color shades.
function cleanPalette(pal) {
    if (!pal || typeof pal !== 'object') return null;
    const hex = c => /^#[0-9a-fA-F]{6}$/.test(String(c || '')) ? String(c).toLowerCase() : null;
    const out = { primary: hex(pal.primary), secondary1: hex(pal.secondary1), secondary2: hex(pal.secondary2) };
    return out.primary || out.secondary1 || out.secondary2 ? out : null;
}

function sendRoomInfo(room) {
    const host = room.host();
    broadcast(room, {
        t: 'room',
        code: room.code,
        started: room.started,
        // Who may press «Начать игру» and why the button is still grey — the
        // server decides both, the client only shows them.
        host: host ? host.publicId : '',
        start: room.started ? { ok: false, msg: '' } : room.startStatus(),
        rounds: room.rounds,
        // «2×2» and «Коалиция»: the team game is on; each player carries his team (0 — А, 1 — Б,
        // in the coalition also 2 — В, 3 — Г). One mode per party: `party` names it.
        teams: room.teams,
        coalition: room.coalition,
        party: room.modeName,
        map: room.map,
        maxSeats: room.maxSeats(),
        players: room.players.map(p => {
            const concealRandomFaction = !!(p.bot && p.randomFaction && !room.started);
            const concealRandomPersona = !!(p.bot && p.randomPersona);
            const concealCharacter = concealRandomFaction || concealRandomPersona;
            return {
                id: p.publicId || 'bot', name: concealRandomFaction ? 'Бот' : p.name,
                faction: concealRandomFaction ? '' : p.faction, palette: p.palette || null, seat: p.seat,
                ready: !!p.ready, online: !!(p.ws && p.ws.open), bot: !!p.bot,
                team: room.teams && room.validTeam(p.team) ? p.team : undefined,
                randomFaction: concealRandomFaction || undefined,
                randomPersona: concealRandomPersona || undefined,
                persona: p.bot && !concealCharacter ? p.persona : undefined,
                level: p.bot ? p.level : undefined,
                line: p.bot && !concealCharacter ? FS_BOT.line(p.faction, p.persona) : undefined,
            };
        }),
        // What the lobby offers for a bot: faction-specific doctrines only,
        // plus the difficulty levels. The client filters doctrines by faction.
        bots: { personas: FS_BOT.PERSONAS.map(x => ({ id: x.id, name: x.name, text: x.text, faction: x.faction || null })), levels: FS_BOT.LEVELS.map(x => ({ id: x.id, name: x.name })) },
    });
}

function handle(ws, msg) {
    if (!msg || typeof msg !== 'object') return;
    // Never log a reconnect secret, even in diagnostic mode.
    if (process.env.FS_DEBUG) {
        const debug = msg.t === 'hello' ? { ...msg, id: msg.id ? '[private]' : '' } : msg;
        console.log('  [fs] ' + msg.t + ' ' + JSON.stringify(debug).slice(0, 120));
    }
    // A newer connection may have rejoined this seat. Its predecessor must not
    // issue commands or reclaim it over the superseded socket.
    if (ws.player && ws.player.ws !== ws) {
        ws.send({ t: 'err', msg: 'Это соединение заменено новым подключением.' });
        return;
    }
    if (msg.t === 'hello') {
        const code = String(msg.room || '').trim().toUpperCase();
        let room = code ? rooms.get(code) : defaultRoom;
        if (!room) {
            room = new Room(code || roomCode());
            rooms.set(room.code, room);
        }
        // A party that has already started cannot take a new player: the seats are
        // fixed. The player who was in the room rejoins by his id; anybody else is
        // told so honestly instead of being handed a seat that does not exist.
        // Accept only string credentials and use the same value for lookup and
        // joining; coercing an array here could create a new seat in a live game.
        const requestedId = typeof msg.id === 'string' ? msg.id : '';
        const known = requestedId ? room.players.find(p => !p.bot && p.id === requestedId) : null;
        if (ws.player && (ws.room !== room || ws.player !== known)) {
            ws.send({ t: 'err', msg: 'Это соединение уже принадлежит игроку.' });
            return;
        }
        if (room.started && !known) {
            ws.send({ t: 'joined', id: '', room: room.code, seat: 0, palette: null, started: true, factions: FS_DATA.factions.map(f => ({ id: f.id, name: f.name, color: f.color })), invites: [] });
            ws.send({ t: 'err', msg: 'Игра в этой комнате уже идёт. Дождитесь конца партии.' });
            return;
        }
        // The party is for two to four: a fifth guest is told so at the door
        // instead of being given a seat that would only block the start.
        if (!known && room.players.length >= room.maxSeats()) {
            ws.send({ t: 'joined', id: '', room: room.code, seat: 0, palette: null, started: false, factions: FS_DATA.factions.map(f => ({ id: f.id, name: f.name, color: f.color })), invites: [] });
            ws.send({ t: 'err', msg: room.players.some(p => p.bot)
                ? 'В комнате уже ' + (room.coalition ? 'восемь мест' : 'четыре места') + ' заняты (есть боты) — хозяин может убрать бота. Или откройте другую комнату: ?room=КОД.'
                : 'В комнате уже ' + (room.coalition ? 'восемь игроков' : 'четыре игрока') + ' — это предел партии'
                    + (room.coalition ? '' : ' (хозяин может включить «Коалицию»: в ней до восьми)')
                    + '. Откройте другую комнату: ?room=КОД.' });
            return;
        }
        // The name and the faction come from the network: a name is a short line, a
        // faction is one the game knows, and neither changes the party that runs.
        const name = typeof msg.name === 'string' ? msg.name.trim().slice(0, 24) : '';
        const faction = !room.started && FS_DATA.factions.some(f => f.id === msg.faction) ? msg.faction : '';
        const player = room.add(name, faction, requestedId, cleanPalette(msg.palette));
        player.ws = ws;
        ws.room = room;
        ws.player = player;
        ws.send({ t: 'joined', id: player.id, publicId: player.publicId, room: room.code, seat: player.seat, palette: player.palette || null, started: room.started, factions: FS_DATA.factions.map(f => ({ id: f.id, name: f.name, color: f.color })), invites: roomInvites(room) });
        sendRoomInfo(room);
        if (room.state) sendState(room);
        return;
    }
    if (msg.t === 'cmd') {
        const room = ws.room, player = ws.player;
        if (!room || !player) return;
        if (!room.state) { ws.send({ t: 'err', msg: 'Игра ещё не началась.' }); return; }
        // In a test party the player acts for the seat whose turn it is.
        const seat = room.solo ? activeSeat(room.state) : player.seat;
        // The state before the command — the step the undo button will restore.
        const pre = JSON.parse(JSON.stringify(room.state));
        const res = FS_RULES.apply(room.state, seat, msg.cmd);
        if (process.env.FS_DEBUG) console.log('  [fs] apply -> ' + JSON.stringify(res).slice(0, 120));
        if (!res.ok) { ws.send({ t: 'err', msg: res.error || 'Нельзя.' }); return; }
        room.undoStack.push(pre);
        if (room.undoStack.length > 200) room.undoStack.shift();
        room.version++;
        sendState(room);
        driveBots(room);
        return;
    }
    if (msg.t === 'undo') {
        const room = ws.room;
        if (!room) return;
        if (!room.state) { ws.send({ t: 'err', msg: 'Игра ещё не началась.' }); return; }
        const pre = room.undoStack.pop();
        if (!pre) { ws.send({ t: 'err', msg: 'Нечего отменять.' }); return; }
        // The snapshots are taken before the commands of humans only: one step
        // back lands before the last human move, and the bots replay their
        // moves from there — the same moves for the same state.
        room.state = pre;
        room.version++;
        room.botRefusals = 0;
        sendState(room);
        driveBots(room);
        return;
    }
    if (msg.t === 'test') {
        const room = ws.room, player = ws.player;
        if (!room || !player) return;
        const res = startTest(room, player, msg);
        if (!res.ok) { ws.send({ t: 'err', msg: res.error }); return; }
        room.version++;
        sendRoomInfo(room);
        sendState(room);
        return;
    }
    if (msg.t === 'faction') {
        const room = ws.room, player = ws.player;
        if (!room || !player) return;
        if (room.started) { ws.send({ t: 'err', msg: 'Игра уже идёт.' }); return; }
        // The choice may be changed any number of times before the start; an
        // empty value takes the choice back. A changed faction drops the
        // readiness — the others see that this player is choosing again.
        const faction = typeof msg.faction === 'string' ? msg.faction : '';
        if (faction && !FS_DATA.factions.some(f => f.id === faction)) { ws.send({ t: 'err', msg: 'Нет такой фракции.' }); return; }
        if (player.faction !== faction) player.ready = false;
        player.faction = faction;
        sendRoomInfo(room);
        return;
    }
    if (msg.t === 'team') {
        // «2×2»: a player picks his own team; the host sets the teams of the bots
        // with the `bot` message. A pick is free to change until the start.
        const room = ws.room, player = ws.player;
        if (!room || !player) return;
        if (room.started) { ws.send({ t: 'err', msg: 'Игра уже идёт.' }); return; }
        if (!room.teams) { ws.send({ t: 'err', msg: room.coalition ? 'Коалиция не включена.' : 'Командная игра не включена.' }); return; }
        if (!Number.isInteger(msg.team) || msg.team < 0 || msg.team >= room.teamLimit()) {
            ws.send({ t: 'err', msg: room.coalition ? 'Команд не больше четырёх: α, β, γ и ε.' : 'Команды две: α и β.' });
            return;
        }
        room.pickTeam(player, msg.team);
        sendRoomInfo(room);
        return;
    }
    if (msg.t === 'ready') {
        const room = ws.room, player = ws.player;
        if (!room || !player) return;
        if (room.started) { ws.send({ t: 'err', msg: 'Игра уже идёт.' }); return; }
        const ready = msg.ready !== false;
        if (ready && !player.faction) { ws.send({ t: 'err', msg: 'Сначала выберите фракцию.' }); return; }
        player.ready = ready;
        sendRoomInfo(room);
        return;
    }
    if (msg.t === 'start') {
        const room = ws.room, player = ws.player;
        if (!room || !player) return;
        if (room.started) { ws.send({ t: 'err', msg: 'Игра уже идёт.' }); return; }
        if (room.host() !== player) { ws.send({ t: 'err', msg: 'Начать игру может только хозяин комнаты.' }); return; }
        const res = room.start();
        if (!res.ok) { ws.send({ t: 'err', msg: res.msg }); sendRoomInfo(room); return; }
        sendRoomInfo(room);
        sendState(room);
        driveBots(room);
        return;
    }
    if (msg.t === 'addBot') {
        const room = ws.room, player = ws.player;
        if (!room || !player) return;
        if (room.started) { ws.send({ t: 'err', msg: 'Игра уже идёт.' }); return; }
        if (room.host() !== player) { ws.send({ t: 'err', msg: 'Добавить бота может только хозяин комнаты.' }); return; }
        if (room.players.length >= room.maxSeats()) {
            ws.send({ t: 'err', msg: room.coalition ? 'В Коалиции не больше восьми мест — все заняты.' : 'В партии не больше четырёх мест — все заняты.' });
            return;
        }
        room.addBot({ faction: msg.faction, persona: msg.persona, level: msg.level });
        sendRoomInfo(room);
        return;
    }
    if (msg.t === 'bot') {
        // The host sets a bot: the faction, the character, the level.
        const room = ws.room, player = ws.player;
        if (!room || !player) return;
        if (room.started) { ws.send({ t: 'err', msg: 'Игра уже идёт.' }); return; }
        if (room.host() !== player) { ws.send({ t: 'err', msg: 'Настраивать ботов может только хозяин комнаты.' }); return; }
        const bot = room.players.find(p => p.bot && p.publicId === msg.id);
        if (!bot) { ws.send({ t: 'err', msg: 'Такого бота в комнате нет.' }); return; }
        const error = room.setBot(bot, { faction: msg.faction, persona: msg.persona, level: msg.level, team: msg.team });
        if (error) { ws.send({ t: 'err', msg: error }); return; }
        sendRoomInfo(room);
        return;
    }
    if (msg.t === 'options') {
        // The settings of the party — for now the length. Only the host, only
        // in the lobby; a value the engine does not know is refused, not rounded.
        const room = ws.room, player = ws.player;
        if (!room || !player) return;
        if (room.started) { ws.send({ t: 'err', msg: 'Игра уже идёт.' }); return; }
        if (room.host() !== player) { ws.send({ t: 'err', msg: 'Длину партии и режим выбирает хозяин комнаты.' }); return; }
        // Both settings are checked before either is applied: a refused length
        // must not leave the mode switched without telling the room.
        let rounds;
        if (msg.rounds !== undefined) {
            const n = Number(msg.rounds);
            const choices = FS_RULES.ROUND_CHOICES;
            if (!Number.isInteger(n) || !choices.includes(n)) {
                ws.send({ t: 'err', msg: 'Доступны только 8 раундов (классика) или 5 (блиц).' });
                return;
            }
            rounds = n;
        }
        // ONE mode per party: free-for-all, 2×2 or the coalition (`mode`); the older form of
        // the message names the team game by the flags `teams` and `coalition`.
        let mode;
        if (msg.mode !== undefined) {
            if (!['ffa', 'teams', 'coalition'].includes(msg.mode)) {
                ws.send({ t: 'err', msg: 'Режимов три: каждый сам за себя, 2×2 и «Коалиция».' });
                return;
            }
            mode = msg.mode;
        } else if (msg.coalition === true) mode = 'coalition';
        else if (msg.teams !== undefined) mode = msg.teams === true ? 'teams' : 'ffa';
        let map;
        if (msg.map !== undefined) {
            if (msg.map !== 1 && msg.map !== 2) {
                ws.send({ t: 'err', msg: 'Карт две: «Три системы на команду» и «Коалиция (4 тайла на команду)».' });
                return;
            }
            map = msg.map;
        }
        if (mode !== undefined) room.setMode(mode);
        if (map !== undefined) room.map = map;
        if (rounds !== undefined) room.rounds = rounds;
        sendRoomInfo(room);
        return;
    }
    if (msg.t === 'kick') {
        // The host removes a seat whose player has gone (closed the tab without
        // leaving): otherwise that silent seat would keep the party from starting.
        // A player who is online is never removed — he can leave by himself.
        const room = ws.room, player = ws.player;
        if (!room || !player) return;
        if (room.started) { ws.send({ t: 'err', msg: 'Игра уже идёт.' }); return; }
        if (room.host() !== player) { ws.send({ t: 'err', msg: 'Убрать игрока может только хозяин комнаты.' }); return; }
        const target = room.players.find(p => p.publicId === msg.id);
        if (!target) { ws.send({ t: 'err', msg: 'Такого игрока в комнате нет.' }); return; }
        if (!target.bot && target.ws && target.ws.open) { ws.send({ t: 'err', msg: target.name + ' на связи — убрать можно только отключившегося.' }); return; }
        room.remove(target);
        sendRoomInfo(room);
        return;
    }
    if (msg.t === 'palette') {
        const room = ws.room, player = ws.player;
        if (!room || !player) return;
        if (room.started) { ws.send({ t: 'err', msg: 'Игра уже идёт.' }); return; }
        player.palette = cleanPalette(msg.palette);
        sendRoomInfo(room);
        return;
    }
    if (msg.t === 'leave') {
        const room = ws.room, player = ws.player;
        if (!room || !player) return;
        // During a game the seat stays reserved for reconnect; in the lobby it
        // is removed. In both cases this socket no longer has that authority.
        if (!room.started) {
            room.remove(player);
            if (!room.players.length && room !== defaultRoom) rooms.delete(room.code);
        }
        player.ws = null;
        ws.player = null;
        ws.room = null;
        sendRoomInfo(room);
        return;
    }
    if (msg.t === 'ping') { ws.send({ t: 'pong' }); return; }
}

// ---------------------------------------------------------------------------
//  The static server
// ---------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
    // The lobby model tuner saves its corrections into the repo through the
    // local dev server: POST /js/fs/FSModelTuning.json with the merged JSON.
    // Only from this very machine — a remote preview must not rewrite sources.
    if (req.method === 'POST' && req.url && req.url.split('?')[0] === '/js/fs/FSModelTuning.json') {
        const ip = String(req.socket.remoteAddress || '');
        const local = /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ip);
        const fail = (code, msg) => {
            res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: false, error: msg }));
        };
        if (!local) return fail(403, 'Запись настроек доступна только локально');
        try {
            let body = '';
            for await (const chunk of req) {
                body += chunk;
                if (body.length > 65536) return fail(413, 'too large');
            }
            const data = JSON.parse(body);
            if (!data || typeof data !== 'object' || Array.isArray(data)) return fail(400, 'Ожидается объект настроек');
            fs.writeFileSync(path.join(ROOT, 'js/fs/FSModelTuning.json'), JSON.stringify(data, null, 1) + '\n');
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            return res.end(JSON.stringify({ ok: true, keys: Object.keys(data).length }));
        } catch (e) {
            return fail(400, String(e && e.message || e));
        }
    }
    let pathname;
    try {
        pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
        res.writeHead(400); return res.end('Bad URL');
    }
    if (pathname === '/') pathname = '/index.html';
    // Never serve the repository wholesale. Nemesis uses an allow-list for the
    // same reason: a game server exposes its files to the LOCAL NETWORK, and this
    // checkout carries .git (gigabytes of history and any remote URLs in it), the
    // editor's saves, and the build scripts. A friend's browser could fetch them.
    // Dot-segments cover .git, .env, .netrc and friends; /api is not a file root.
    if (pathname.split('/').some(seg => seg.startsWith('.')) || pathname.startsWith('/api/')) {
        res.writeHead(403); return res.end('Forbidden');
    }
    const filePath = path.join(ROOT, pathname);
    // On Windows an encoded backslash is a separator too: the dot-segments are looked
    // for once more in the path the file system will really open.
    if (!filePath.startsWith(ROOT + path.sep)
        || path.relative(ROOT, filePath).split(path.sep).some(seg => seg.startsWith('.'))) {
        res.writeHead(403); return res.end('Forbidden');
    }
    let st;
    try {
        st = await fsp.stat(filePath);
    } catch {
        if (pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Not found: ' + pathname);
    }
    if (st.isDirectory()) { res.writeHead(403); return res.end('No listing'); }
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    // The page knows the default room before sending any reconnect secret.
    // The code is public; player credentials are never included in the HTML.
    if (pathname === '/index.html') {
        let html = fs.readFileSync(filePath, 'utf8');
        html = html.split('__GIT_COMMIT__').join(GIT_COMMIT);
        html = html.split('__FS_DEFAULT_ROOM__').join(defaultRoom.code);
        const body = Buffer.from(html, 'utf8');
        res.writeHead(200, {
            'Content-Type': type,
            'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
            'Content-Length': body.length,
        });
        if (req.method === 'HEAD') return res.end();
        return res.end(body);
    }
    res.writeHead(200, {
        'Content-Type': type,
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        'Accept-Ranges': 'bytes',
        'Content-Length': st.size,
    });
    if (req.method === 'HEAD') return res.end();
    // A file that cannot be read ends this answer, not the server.
    fs.createReadStream(filePath).on('error', () => res.destroy()).pipe(res);
});

// The WebSocket upgrade.
server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    if (!key || !/websocket/i.test(req.headers.upgrade || '')) {
        socket.destroy();
        return;
    }
    const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\n'
        + 'Upgrade: websocket\r\n'
        + 'Connection: Upgrade\r\n'
        + 'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    socket.setNoDelay(true);
    const ws = new WS(socket);
    ws.handler = msg => handle(ws, msg);
    ws.onClose = () => {
        const room = ws.room, player = ws.player;
        if (!room || !player || player.ws !== ws) return;
        // An older socket can close after its replacement has already joined.
        // It must not disconnect the new socket from broadcasts.
        player.ws = null;
        sendRoomInfo(room);
    };
});

// The close handler of the socket (the room must know that the player is gone).
server.on('connection', () => { /* the upgrade handler sets everything up */ });

// ---------------------------------------------------------------------------
//  Start
// ---------------------------------------------------------------------------
// Ctrl+C does NOT stop the server: in the Windows console it is also the copy
// shortcut, and copying the room link must not kill the party. The server
// stops when the user types «q» (or «стоп») and presses Enter.
let stopping = false;
function shutdown() {
    if (stopping) return;
    stopping = true;
    console.log(`\n${C.dim}  Останавливаю сервер…${C.r}`);
    for (const room of rooms.values()) for (const p of room.players) if (p.ws && p.ws.open) p.ws.close();
    try { server.close(); } catch { /* the sockets are already gone */ }
    const t1 = setTimeout(() => process.exit(0), 300);
    const t2 = setTimeout(() => process.exit(0), 1500);
    t1.unref(); t2.unref();
}

process.on('SIGINT', () => {
    console.log(`${C.dim}  Ctrl+C свободен для копирования. Чтобы остановить сервер, наберите q и нажмите Enter.${C.r}`);
});

try {
    process.stdin.setEncoding('utf8');
    let buf = '';
    process.stdin.on('data', chunk => {
        buf += chunk;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, i).trim().toLowerCase();
            buf = buf.slice(i + 1);
            if (line === 'q' || line === 'quit' || line === 'exit' || line === 'stop' || line === 'стоп') shutdown();
        }
    });
    process.stdin.resume();
} catch { /* no stdin — the window close stops the server */ }

// The invite links of a room: one per LAN address of this machine. The clients
// use them to build the link they show in the lobby — that way the link works
// even when the host opened the game through localhost.
//
// Which addresses are usable (and in what order) is decided in one place —
// tools/fs-net-address.mjs: it knows that `family` is a string on Node 18.4+
// but a number on 18.0–18.3, and that Windows adds VirtualBox/WSL/Hyper-V
// adapters whose addresses no friend can reach.
function localAddresses() {
    return lanAddresses().map(i => i.address);
}

function roomInvites(room) {
    return localAddresses().map(ip => inviteLink(ip, boundPort, room.code));
}

function listen(port, attempt = 0) {
    server.once('error', err => {
        // --strict-port: the caller already chose a free port and opened exactly
        // that one in the firewall. Silently moving to the next port would leave
        // the rule on the old one and the friends knocking on a closed door.
        if (err.code === 'EADDRINUSE' && STRICT_PORT) {
            console.error(`${C.red}Порт ${port} занят, а запуск с --strict-port: не подменяю его.${C.r}`);
            console.error(`${C.dim}  Закройте программу, занявшую порт, или укажите другой: fs.bat 9000${C.r}`);
            process.exit(1);
        }
        if (err.code === 'EADDRINUSE' && attempt < 20) {
            console.log(`${C.dim}  порт ${port} занят, пробую ${port + 1}${C.r}`);
            // The callback of the failed listen() stays registered as a
            // 'listening' listener: without this the banner of the busy port
            // was printed too, with a link that led nowhere.
            server.removeAllListeners('listening');
            return listen(port + 1, attempt + 1);
        }
        console.error(`${C.red}Не удалось поднять сервер: ${err.message}${C.r}`);
        process.exit(1);
    });
    server.listen(port, '0.0.0.0', () => {
        boundPort = port;
        const addr = `http://localhost:${port}/`;
        const ips = localAddresses();
        // Which address belongs to whom. The host's report was exact: a friend on
        // Radmin VPN got in immediately through the VPN address, while the home
        // one (192.168.0.122) never answered — different networks, different
        // link. Printing two bare URLs made that look like a bug instead of a
        // choice, so each line now says who it is for.
        console.log(`\n${C.cyn}${C.b}  Forbidden Stars${C.r} ${C.dim}— сервер для локальной сети${C.r}`);
        console.log(`${C.dim}  ${'-'.repeat(46)}${C.r}`);
        console.log(`  этот компьютер: ${C.grn}${C.b}${addr}${C.r}`);
        console.log(`  ${C.grn}${C.b}комната «${defaultRoom.code}»${C.r} ${C.dim}— ссылка для друзей (отправьте её в чат):${C.r}`);
        for (const item of lanAddresses()) {
            const forWhom = item.kind === 'vpn'
                ? `${C.dim}— для друзей из другой сети, через VPN (${item.iface})${C.r}`
                : `${C.dim}— для друзей в вашей домашней сети${C.r}`;
            console.log(`    ${C.grn}${C.b}http://${item.address}:${port}/?room=${defaultRoom.code}${C.r} ${forWhom}`);
        }
        if (!ips.length) {
            // No usable network address: friends have nothing to open. Say why
            // instead of printing a localhost-only banner that looks fine — this
            // is exactly the state a host cannot diagnose on his own.
            console.log(`${C.ylw}  Не нашёл ни одного сетевого адреса, по которому друзья могли бы войти.${C.r}`);
            console.log(`${C.dim}  Проверьте, что компьютер подключён к сети (Wi-Fi или кабель) и что адрес получен:${C.r}`);
            console.log(`${C.dim}    Windows: ipconfig  ·  macOS/Linux: ifconfig${C.r}`);
            console.log(`${C.dim}  Адрес вида 169.254.x.x значит «сеть есть, но DHCP не ответил».${C.r}`);
        }
        console.log(`${C.dim}  q + Enter — остановить (Ctrl+C свободен для копирования)${C.r}\n`);
        if (!NO_OPEN) {
            const cmd = process.platform === 'win32' ? 'cmd' : (process.platform === 'darwin' ? 'open' : 'xdg-open');
            const args = process.platform === 'win32' ? ['/c', 'start', '', addr] : [addr];
            // fs.bat elevates itself once to open the firewall port. The original
            // window may already have opened a browser, so the elevated copy
            // (FS_ELEVATED=1) opens none: one invitation, not two tabs.
            if (!process.env.FS_ELEVATED) execFile(cmd, args, () => { });
        }
    });
}

listen(PORT_BASE);
