import { ORIGINAL_INTRUDER_ACTION_BY_ID } from './data/original-cards.mjs';
import { bagTokenCounts } from './bag-tokens.mjs';
// view.mjs — builds the per-player view of the game state (hidden information removed).
// The server sends only views to clients; the full state never leaves the host process.

import { buildMenu } from './engine/turn.mjs';
import { handSlots, fxSequenceEnd } from './engine/core.mjs';
import { CHARACTERS, FIELD_DATA, ITEMS } from './data/cards.mjs';
import { ORIGINAL_CHARACTERS } from './data/original-characters.mjs';

const PUBLIC_KEYS = ['lastRoll', 'lastShot', 'lastCombatAction', 'fx', 'version', 'rules', 'mode', 'round', 'phase', 'firstPlayer', 'current', 'actionsLeft', 'turnSeq', 'ship', 'roomState',
    'intruders', 'turrets', 'enemySet', 'carnomorphRedux', 'butcherHits', 'butcherDead', 'butcherDeck', 'butcherPlayed', 'chyGermSlots', 'chyQueenSlots', 'chyDeadStinkhorns', 'chyQueenDead', 'chySporesLeft', 'chyMyceliumLeft', 'chyWeaknesses', 'chyAnalyzed', 'chyOverrun', 'voidDespoilerDead', 'voidLairsDestroyed', 'voidWeaknesses', 'voidAnalyzed', 'carnomorphButcherDead', 'carnomorphAdaptations', 'carnomorphRemoved', 'fireLeft', 'malfLeft', 'time', 'selfDestruct', 'destination', 'shipDestroyed', 'podsUnlocked', 'pods',
    'claims', 'surpriseNotice', 'exploreNotice', 'lastComputerAction', 'computerCard', 'queenHits', 'queenDead', 'nestEggs', 'nestDestroyed', 'nestDiscovered', 'analyzed', 'adaptations', 'adaptationsRemoved', 'weaknesses', 'weaknessMode', 'seating', 'feats', 'featsUsed', 'result', 'lastEvent'];

/**
 * @param {object} state full game state
 * @param {number|null} viewer player id (null = spectator)
 * @param {number} logFrom only log entries with seq > logFrom are included
 */
export function viewFor(state, viewer, logFrom = 0) {
    const v = {};
    for (const k of PUBLIC_KEYS) v[k] = state[k];
    v.roomState = Object.fromEntries(Object.entries(state.roomState || {}).map(([id, rs]) => [id, { ...rs, itemsLeft: rs.itemsLeft ?? null }]));
    v.intruders = Object.fromEntries(Object.entries(state.intruders || {}).map(([id, it]) => [id, {
        ...it, displayHits: state.carnomorphRedux && it.type === 'butcher' ? (state.butcherHits || 0) : it.hits,
    }]));
    // Older saves stored draw/contamination/damage counts in `n`, overwriting their event id.
    // The retained feed is a consecutive tail of fxSeq, so reconstruct ids even for those saves.
    const effects = state.fx || [];
    const fxEnd = fxSequenceEnd(state);
    v.fx = effects.map((f, i) => ({ ...f, seq: fxEnd - effects.length + i + 1 }));
    v.bagCount = state.bag.length;
    // Original p. 27 «Игра за Чужого»: who steers the Intruders and how many cards they hold; the
    // hand itself is visible to that player only.
    v.intruderPlayerMode = !!state.intruderPlayerMode;
    if (state.intruderPlayer) {
        const ip = state.intruderPlayer;
        v.intruderPlayer = { id: ip.id, active: ip.active, handCount: ip.hand.length, deckCount: ip.deck.length, discardCount: ip.discard.length,
            hand: viewer === ip.id ? ip.hand.map(id => ({ ...ORIGINAL_INTRUDER_ACTION_BY_ID[id] })) : undefined };
    }
    v.bagKnown = bagTokenCounts(state.bag);
    v.decks = {
        event: state.eventDeck.length, attack: state.attackDeck.length,
        green: state.itemDecks.green.length, red: state.itemDecks.red.length, yellow: state.itemDecks.yellow.length, support: state.itemDecks.support.length,
        queen: state.queenDeck.length,
        computer: (state.computerDeck || []).length,
        ...(state.carnomorphRedux ? { butcher: (state.butcherDeck || []).length } : {}),
        ...(state.enemySet === 'voidseeders' ? { panic: (state.voidPanicDeck || []).length } : {}),
    };
    // Decks the table may look through: the computer's action deck (its cards are public) and the
    // Queen's health deck. Both are shown as a set — the draw order stays on the server.
    v.computerDeck = (state.computerDeck || []).slice();
    v.queenDeck = (state.queenDeck || []).slice();
    // Face-up piles on the table (discard piles are open information in the physical game).
    v.piles = {
        event: (state.eventDiscard || []).slice(),
        attack: (state.attackDiscard || []).slice(),
        queen: (state.queenPlayed || []).slice(),
        ...(state.carnomorphRedux ? { butcher: (state.butcherPlayed || []).slice() } : {}),
        ...(state.enemySet === 'voidseeders' ? { panic: (state.voidPanicDiscard || []).slice() } : {}),
        wound: (state.woundDiscard || []).slice(),
        computer: (state.computerDiscard || []).slice(),
        items: Object.fromEntries(Object.keys(state.itemDecks).map(k => [k, (state.itemDiscard[k] || []).slice()])),
    };
    v.bagLast = state.bagLast || null;
    // Redux Bag Development has two printed faces; the table must see which one is up, because the
    // same token means different things on each (rulebook p. 5–6).
    if (state.carnomorphRedux) v.butcherAwake = !!state.butcherAwake;
    v.ui = { bagClick: !!(state.ui && state.ui.bagClick), eventAck: !!(state.ui && state.ui.eventAck) };
    v.lastEventN = state.lastEventN || 0;
    v.players = state.players.map(p => playerView(state, p, viewer === p.id));
    v.log = state.log.filter(l => l.n > logFrom);
    v.finalDraw = state.finalDraw ? { player: state.finalDraw.player, count: state.finalDraw.count, revealed: state.finalDraw.revealed.map(id => ({ id, contam: id.startsWith('contam#'), ...describeCard(id, state.rules) })) } : null;
    v.prompt = promptView(state, viewer);
    return v;
}

function playerView(state, p, mine) {
    // p. 14: light items in another character's possession are secret. Only the number of cards
    // and their decks are public; armor and heavy objects stay visible on the table.
    const visibleItems = mine ? p.items : p.items.filter(i => ITEMS[i.item].kind === 'heavy' || ITEMS[i.item].kind === 'armor');
    const pub = {
        id: p.id, number: p.number, name: p.name, charId: p.charId, charName: p.charId ? CHARACTERS[p.charId].name : '—', colors: p.colors, parts: p.parts || {},
        room: p.room, status: p.status, health: p.health, maxHealth: p.charId ? CHARACTERS[p.charId].health : 0, wounds: p.wounds, armor: p.armor,
        origWounds: !!p.origWounds, light: p.light || 0, dressed: p.dressed || [],
        items: visibleItems, itemCount: p.items.length, heavy: p.heavy,
        // Quest items are public: a closed card lies next to its owner's sheet from the start.
        quests: (p.quests || []).map(q => ({ uid: q.uid, item: q.item, open: !!q.open, charge: q.charge })),
        // Hand slots name what lies in each hand, so they are only sent to their owner (p. 14).
        handSlots: mine ? handSlots(state, p) : undefined,
        knowledge: p.knowledge, knowledgeActive: p.knowledgeActive, signal: p.signal,
        passed: p.passed, pod: p.pod, larva: p.larva, slime: !!p.slime, chySpore: p.chySpore, laika: p.laika || null,
        madness: p.madness, mutationMarkers: p.mutationMarkers, hasMutation: !!p.mutationCard, mutationCard: (mine || p.mutationRevealed) ? p.mutationCard : undefined,
        mutationRevealed: p.mutationRevealed,
        handCount: p.hand.length, deckCount: p.deck.length, discardCount: p.discard.length,
        contamInDiscard: p.discard.filter(c => c.startsWith('contam#')).length,
        contamTotal: (p.hand.concat(p.deck, p.discard)).filter(c => c.startsWith('contam#')).length,
        contamInHand: p.hand.filter(c => c.startsWith('contam#')).length,
        contamInDeck: p.deck.filter(c => c.startsWith('contam#')).length,
    };
    if (mine) {
        // Your own action deck: you know your cards, so the viewer can show them with pictures.
        // The draw order is irrelevant to the client — `deck` is a set of cards, not a sequence.
        pub.hand = p.hand; pub.discard = p.discard; pub.deck = p.deck.slice();
        pub.objectives = p.objectives; pub.objective = p.objective;
        pub.knownTiles = p.knownTiles || {}; pub.knownEngines = p.knownEngines || {}; pub.knownCoords = p.knownCoords || null;
        pub.analyzedEgg = p.analyzedEgg; pub.analyzed = p.analyzed;
    }
    return pub;
}

function promptView(state, viewer) {
    const pr = state.prompt;
    if (!pr) return null;
    // Table-wide "Ready" prompt: each player answers for themselves; everyone sees who is ready.
    if (pr.kind === 'finalNotice' || pr.kind === 'finalDraw' || pr.kind === 'finalReveal' ||
        pr.kind === 'finalScan' || pr.kind === 'finalScanResult') {
        // The public contamination scan: every seat sees each turned card's result. The full
        // pile's results ride along too (scanAll) — the scan is public step by step, and sending
        // them ahead lets the holder's client show the verdict the instant the hold completes,
        // with no round-trip lag; unturned cards still render face down.
        const sc = state.finalScan && state.finalScan.player === pr.player ? state.finalScan : null;
        // scanAll follows the pile's ORIGINAL order for the whole scan, so a turned card stays
        // in its grid cell (revealed-first ordering rebuilt the row on every flip and the
        // just-checked card jumped to the front). `scanned` keeps flip order for the result.
        const ordered = sc && sc.order && sc.order.length === sc.revealed.length + sc.pile.length
            ? sc.order : (sc ? [...sc.revealed, ...sc.pile] : []);
        const scanAll = ordered.map(id => ({ id, infected: !!state.secret.contamInfected[id], turned: sc.revealed.includes(id) }));
        const byId = new Map(scanAll.map(e => [e.id, e]));
        const scanned = sc ? sc.revealed.map(id => byId.get(id)).filter(Boolean) : [];
        return Object.assign({}, pr, {
            mine: pr.player === viewer,
            waiting: pr.player !== viewer,
            // The parasite/analogue verdict the prompt announces in prose, as structured data the
            // client can stage as a big verdict panel. Same facts the prompt text already shows
            // every seat — nothing new is revealed, it is only lifted out of the sentence.
            parasite: finalParasiteInfo(state, state.players.find(p => p.id === pr.player)),
            scanAll: (pr.kind === 'finalScan' || pr.kind === 'finalScanResult') ? scanAll : undefined,
            revealed: pr.kind === 'finalScan' || pr.kind === 'finalScanResult' ? scanned
                : state.finalDraw ? state.finalDraw.revealed.map(id => ({ id, contam: id.startsWith('contam#'), ...describeCard(id, state.rules) })) : [],
        });
    }
    if (pr.kind === 'ack') {
        const inList = (pr.players || []).includes(viewer);
        const acked = pr.acked || [];
        return Object.assign({}, pr, { mine: inList && !acked.includes(viewer), waiting: inList && acked.includes(viewer) });
    }
    const mine = pr.player === viewer || (pr.player === 'host' && viewer === 0);
    if (mine) return pr;
    if (pr.kind === 'bag') return { id: pr.id, kind: pr.kind, player: pr.player, waiting: true, title: 'тянет жетон', text: pr.text, style: pr.style };
    // Other players see who is thinking and about what, but not secret options, private texts
    // (engine/coordinates/objectives) or payment card lists.
    // `room` rides along so every screen can keep an unexplored room as "???" in the die title.
    const out = { id: pr.id, kind: pr.kind, player: pr.player, waiting: true, die: pr.die, room: pr.room,
        title: (pr.kind === 'info' || pr.secret) ? 'Персонаж изучает скрытую информацию' : pr.title };
    if (!pr.secret && pr.kind !== 'info' && pr.kind !== 'cards') { out.options = pr.options; out.rooms = pr.rooms; }
    return out;
}

/** The final-check verdict for one player, per creature set — the structured form of the
 *  `finalParasiteText` sentence in engine/endgame.mjs. `tone` drives the client's colour:
 *  danger (the thing is present), warn (a track is climbing), clean (absent). */
function finalParasiteInfo(state, p) {
    if (!p) return null;
    if (state.enemySet === 'chytrids') {
        // `icon` names a glyph of the client's own set (client/icons.mjs), not an emoji: a spore is not a mushroom.
        return { label: 'Спора хитрида', value: p.chySpore ? 'есть' : 'нет', tone: p.chySpore ? 'danger' : 'clean', icon: 'spore', extra: '', meter: null };
    }
    if (state.enemySet === 'carnomorphs') {
        const markers = Math.min(4, p.mutationMarkers || 0);
        return {
            label: 'Мутация', value: p.mutationCard ? 'есть' : 'нет', tone: p.mutationCard ? 'danger' : 'clean', icon: '🧬',
            extra: 'Фишки мутации: ' + markers + ' из 4', meter: { filled: markers, total: 4 },
        };
    }
    if (state.enemySet === 'voidseeders') {
        const madness = Math.min(5, p.madness || 0);
        return {
            label: 'Безумие', value: madness + ' из 5', tone: madness >= 5 ? 'danger' : madness > 0 ? 'warn' : 'clean', icon: '🌀',
            extra: madness >= 5 ? 'Потолок безумия достигнут — проверка карт' : '', meter: { filled: madness, total: 5 },
        };
    }
    return { label: 'Личинка', value: p.larva ? 'есть' : 'нет', tone: p.larva ? 'danger' : 'clean', icon: '🪱', extra: '', meter: null };
}

/** Human-readable card description for hand cards (used by the client, but kept here so bots/tests can share it). */
export function describeCard(cardId, rules) {
    if (cardId.startsWith('contam#')) return { name: 'Заражение', text: 'Нельзя разыграть или сбросить для оплаты. Проверяется в Хирургии, Автодоке или картой «Отдых».', contam: true };
    const base = cardId.split('#')[0];
    const [owner, key] = base.split('.');
    if (owner === 'field') return FIELD_DATA[key];
    if (rules === 'original' && ORIGINAL_CHARACTERS[owner] && ORIGINAL_CHARACTERS[owner].cards[key]) return ORIGINAL_CHARACTERS[owner].cards[key];
    const ch = CHARACTERS[owner];
    return ch ? ch.cards[key] : { name: cardId, text: '' };
}
