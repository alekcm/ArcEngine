import { isMage } from './data/rules-data.mjs';
import { allBoxes, ownBox, phase1Context, promptsOf, foreignPrompt, fightsOf, actingSeats } from './engine/flow.mjs';
import { phase3Blockers } from './engine/turn.mjs';
/** The unfinished poker game the seat plays, or the finished one of its own open turn. */
function ownPoker(state, seat) {
    const tables = allBoxes(state).map(c => c.turn && c.turn.poker).filter(Boolean);
    return tables.find(k => !k.done && (k.seat === seat || k.vsSeat === seat)) || tables.find(k => k.seat === seat) || null;
}
// Per-seat view: hidden information never leaves the server. Hands of other players, draw order,
// the monster's life pool, face-down track-token locations, other seats' prompts and the RNG are
// replaced by counts or removed; player deck composition is public.
export function viewFor(state, seat) {
    // У игрока может быть свой ход в работе: в вид попадают его бой и его запрос, а «Ходит …» —
    // это ход фазы I (чей бы он ни был). Отложенные ходы других не раскрываются.
    const own = ownBox(state, seat);
    const first = phase1Context(state);
    const s = JSON.parse(JSON.stringify(state));
    delete s.rng; delete s.queue; delete s.seed; delete s.pendingMons; delete s.elixirLook; delete s.heldTurn;
    delete s.ctxs;
    s.turn = first && first.turn ? JSON.parse(JSON.stringify(first.turn)) : null;
    if (s.turn) delete s.turn.poker;
    // Parallel poker games: a participant sees the own table, not the one touched last.
    const table = ownPoker(state, seat);
    if (table) s.poker = JSON.parse(JSON.stringify(table));
    // The fight the seat takes part in: its own context first, then any parked fight it is in — a
    // parked prompt of another context (a bet) must not hide the fight the seat is fighting.
    // Only a place without a turn of its own (a parked prompt, e.g. a bet, sits in its own context)
    // falls back to the fight it takes part in; a place with its own turn keeps its own view.
    const myFight = own && own.fight ? own.fight : (own && own.turn ? null : (fightsOf(state).map(x => x.fight).find(f => f && (f.seat === seat || f.att === seat || f.def === seat)) || null));
    s.fight = myFight ? JSON.parse(JSON.stringify(myFight)) : null;
    // Решает всегда сам игрок: запрос другого места (контролёр в битве) ему не показывается.
    const mine = promptsOf(state).find(x => x.seat === seat);
    s.prompt = mine ? JSON.parse(JSON.stringify(mine.prompt)) : null;
    if (s.prompt) { delete s.prompt.rowWatch; delete s.prompt.rowSig; }
    // Кто ещё ждёт решения или дерётся — это видно всем (без содержимого решений).
    s.fights = fightsOf(state).map(f => ({ seat: f.fight.seat, vs: f.fight.vs, att: f.fight.att, def: f.fight.def, kind: f.fight.kind, stage: f.fight.stage, loc: f.fight.loc, slot: f.fight.slot })).sort((a, b) => a.seat - b.seat);
    s.active = actingSeats(state);
    // Своя фаза III ждёт тех, кто передал ход раньше и ещё не отыграл свой третий этап.
    const ownTurn = own && own.turn;
    s.waiting = ownTurn && ownTurn.seat === seat && ownTurn.wait3 ? phase3Blockers(state, ownTurn).map(i => state.players[i].name) : [];
    s.actionDeck = s.actionDeck.length;
    if (s.mactionDeck) s.mactionDeck = s.mactionDeck.length;
    s.elixirDeck = s.elixirDeck.length;
    s.bombDeck = (s.bombDeck || []).length;
    s.mutagenDeck = (s.mutagenDeck || []).length;
    s.attackDeck = s.attackDeck.length;
    // «Уязвимости и особые атаки»: which base cards went to the box / aside is secret.
    if (s.atkSet) s.atkSet = s.atkSet.length;
    if (s.atkBox) s.atkBox = s.atkBox.length;
    if (s.atkAside) s.atkAside = s.atkAside.length;
    // Vulnerability tokens on the board lie face down: the location is known, the number is not.
    if (s.vulnBoard) s.vulnBoard = s.vulnBoard.map(x => ({ terrain: x.terrain, loc: x.loc }));
    if (s.vulnPiles) s.vulnPiles = Object.fromEntries(Object.entries(s.vulnPiles).map(([k, a]) => [k, a.length]));
    for (const k of Object.keys(s.locPiles)) s.locPiles[k] = s.locPiles[k].length;
    // «Легендарная охота»: ruin tokens lie face down (board and supply), the movement deck is secret.
    if (s.legend) {
        s.legend.moveDeck = s.legend.moveDeck.length;
        s.legend.ruinPool = s.legend.ruinPool.length;
        s.legend.ruins = Object.keys(s.legend.ruins).map(Number);
    }
    // «Скеллиге»: the exploration deck and the gifts lie face down.
    if (s.sk) { if (s.sk.mageDeck && isMage(s.players[seat])) s.sk.deck = s.sk.mageDeck; delete s.sk.mageDeck; s.sk.deck = s.sk.deck.length; s.sk.gifts = s.sk.gifts.length; }
    for (const k of Object.keys(s.monsterStacks)) s.monsterStacks[k] = s.monsterStacks[k].length;
    s.extraStack = s.extraStack.length;
    if (s.mageExplore && isMage(s.players[seat])) s.explore = s.mageExplore;
    delete s.mageExplore;
    if (s.explore) for (const k of Object.keys(s.explore)) s.explore[k] = s.explore[k].length;
    for (const p of s.players) {
        p.deckCount = p.deck.length;
        p.handCount = p.hand.length;
        // Public character-sheet composition combines draw pile, hand and discard; no zone or
        // draw order is disclosed. Removed cards are not part of the deck composition.
        p.cardIds = [...p.deck, ...p.hand, ...(p.discard || [])].sort();
        // The deck list goes only to its owner (own-deck viewer; draw order is not disclosed
        // even to them). For everyone else it would, together with the public cardIds union
        // and the face-up discard, arithmetically reveal the exact contents of their hand.
        if (p.seat === seat) p.deckIds = [...p.deck].sort();
        delete p.deck;
        if (p.seat !== seat) delete p.hand;
        // Track tokens lie face down: their location number is secret, only the terrain is known.
        for (const t of Object.keys(p.trackTokens)) p.trackTokens[t] = p.trackTokens[t] != null;
        // Secret event cards («не показывайте её другим игрокам»): only their count is public.
        p.secretCount = (p.secrets || []).length;
        if (p.ruins) { p.ruinCount = p.ruins.length; if (p.seat !== seat) delete p.ruins; }
        if (p.seat !== seat) delete p.secrets;
    }
    // Quest tokens of «Цири и доп. события»: everyone sees where they lie, the event number only
    // their owner knows.
    if (s.traps) s.traps = s.traps.map(t => t.owner === seat ? t : { id: t.id, owner: t.owner, loc: t.loc, on: t.on });
    delete s.trapCtx;
    if (s.tutorial) delete s.tutorial.saved;
    if (s.fight) {
        s.fight.lifeCount = s.fight.life.length;
        delete s.fight.life;
        if (s.fight.cur && s.fight.seat !== seat) delete s.fight.cur.forcedFirst;
    }
    // Another seat's dice poker is not shown at all — neither the bot's nor a human's table:
    // a non-participant keeps only the public summary (who played whom, and the result line
    // the client announces), never the dice faces or which dice were rerolled.
    if (s.poker && seat !== s.poker.seat && seat !== s.poker.vsSeat) {
        const pk = s.poker;
        s.poker = { seat: pk.seat, vs: pk.vs, vsSeat: pk.vsSeat ?? null, opp: pk.opp, done: pk.done, winner: pk.winner, res: pk.res, pot: pk.pot, reward: pk.reward ?? null, stake: pk.stake, foreign: true };
    }
    // Fight-scoped visual events belong to one parallel fight only (concurrent turns): a hit in
    // somebody else's monster fight must not animate on my duel screen (and vice versa). The
    // client re-checks against the fight it actually displays; this keeps other tables' hits
    // out of the view entirely. Global announcements (fightStart/fightEnd…) stay.
    if (Array.isArray(s.events)) {
        const myFights = fightsOf(state).map(x => x.fight).filter(f => f && (f.seat === seat || f.att === seat || f.def === seat));
        s.events = s.events.filter(ev => {
            if (ev.k === 'monsterHit' || ev.k === 'monsterAttack') return myFights.some(f => f.kind !== 'duel' && f.seat === ev.seat);
            if (ev.k === 'witcherHit' || ev.k === 'combo' || ev.k === 'fightTurn') return myFights.some(f => ev.seat === f.seat || ev.seat === f.att || ev.seat === f.def);
            return true;
        });
    }
    if (!s.prompt) {
        // Подсказка о чужом решении — только из хода, в котором место участвует: параллельные
        // ходы не должны показывать чужие запросы.
        const other = foreignPrompt(state, seat);
        if (other) s.prompt = { seat: other.seat, title: other.title, kind: other.kind, ui: other.ui, foreign: true };
    }
    if (s.prompt && s.prompt.seat !== seat) {
        s.prompt = { seat: s.prompt.seat, title: s.prompt.title, kind: s.prompt.kind, ui: s.prompt.ui, foreign: true };
    } else if (s.prompt) {
        delete s.prompt.op;
        delete s.prompt.args;
    }
    s.you = seat;
    return s;
}
