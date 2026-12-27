// Dice poker table: flat dice (like the event dice), reroll selection, result. Rolls come from the server RNG; the
// client only animates towards the faces it receives. The dice DOM is built once per round and
// only their transforms are updated in place, so a reroll really spins the cube to the new
// face and picking a die never rebuilds (or collapses) it.
import { S, $, cmd, btn, toast } from './ctx.js';
import { esc } from './cards.js';
import { renderPrompt } from './prompt.js';
import { pokerValue, POKER_NAMES, POKER_EXAMPLES, SOLO_POKER } from '/shared/engine/turn.mjs';
import { sfx } from './sound.js';

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
// The closed result is remembered over a page reload too.
let closedKey = null, sel = [];
try { closedKey = sessionStorage.getItem('witcher.pokerClosed'); } catch { /* private mode */ }
function setClosed(key) {
    closedKey = key;
    try { if (key == null) sessionStorage.removeItem('witcher.pokerClosed'); else sessionStorage.setItem('witcher.pokerClosed', key); } catch { /* private mode */ }
}
let diceKey = null;
let lastDice = { a: null, b: null };
const diceEls = { a: [], b: [] };   // built once per round; only transforms are touched after
// Collapsed window (only while I wait inside my own poker), plus per-round flags: the result
// was already toasted. Keyed off done-transitions, not off the log: the result log line would
// change a log-based key exactly when the round finishes.
let min = false, donePrev = false, annRound = false;

// Short result notice shown instead of the window: somebody else's dice poker — a bot's or a
// human's — is never shown; only the outcome is announced.
const goldText = (n) => (n === 1 ? '1 золото' : `${n} золота`);
/** What *I* took from the hand — never the winner's reward: a lost stake pays the winner, me 0. */
function myGain(v, pk) {
    const mySide = pk.seat === S.you ? 'a' : pk.vsSeat === S.you ? 'b' : null;
    if (!mySide || pk.vs === 'fixed' || pk.winner !== mySide) return 0;
    if (v.solo) return (pk.reward || 0) + (pk.bonus || 0);
    if (pk.vs === 'witcher') return pk.pot || 0;
    return (pk.pot || 0) + (pk.bonus || 0);
}
function announce(v, p, pk) {
    const part = pk.seat === S.you || pk.vsSeat === S.you;
    if (part && pk.vs !== 'fixed') return `Вы получили: ${goldText(myGain(v, pk))}`;
    const pot = pk.pot ? ` — ${pk.pot} золота` : '';
    if (pk.winner === 'a') return `${p.name} выиграл в покер${pot || (pk.res && pk.res.includes('+') ? ` (${pk.res})` : '')}`;
    if (pk.vs === 'witcher') return pk.vsSeat === S.you ? `Вы выиграли в покер${pot}` : `${pk.opp} выиграл в покер${pot}`;
    return `${p.name} проиграл в покер`;
}

function pokerStateKey(v, pk) {
    // The game's own number: rounds and new log lines do not turn a closed result into a new one.
    if (pk.id != null) return `${pk.seat}:${pk.id}`;
    return `${pk.seat}:${v.round}:${v.log.length > 0 ? v.log.filter(l => l.kind === 'poker').length : 0}`;
}
/** My own finished poker result is still on screen (not closed yet): phase III waits for it. */
export function myPokerResultOpen(v) {
    const pk = v && v.poker;
    return !!(pk && pk.done && pk.seat === S.you && closedKey !== pokerStateKey(v, pk));
}
/** A flat die: one square with its pips, drawn like the event dice (no 3D cube). */
function setFace(d, n) {
    d.dataset.v = String(n);
    d.innerHTML = Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[n].includes(i) ? 'on' : ''}"></i>`).join('');
}
function buildDie(side, i, dark) {
    const d = document.createElement('div');
    d.className = 'die' + (dark ? ' dark' : '');
    d.dataset.i = i;
    setFace(d, 1);
    d.addEventListener('click', () => {
        if (!d.classList.contains('pick')) return;
        const idx = Number(d.dataset.i);
        if (sel.includes(idx)) sel.splice(sel.indexOf(idx), 1); else sel.push(idx);
        sfx('click');
        updateDiceSel(side);
        const go = $('pkGo');
        if (go) go.textContent = sel.length ? `Перебросить ${sel.length}` : S.view.prompt?.min ? 'Выберите кубики' : 'Оставить как есть';
    });
    return d;
}
/** Reflect the current pick selection on already-built dice (no re-render: the die must not
 *  be rebuilt or lose its 3D pose when selected). */
function updateDiceSel(side) {
    for (const d of diceEls[side]) if (d) d.classList.toggle('sel', sel.includes(Number(d.dataset.i)));
}
/** Update one side's dice to the given faces: build once, then only spin the cubes whose
 *  face changed (or that a roll event covers). Setting the transform on the existing element
 *  lets the CSS transition tumble the cube to the new face. */
function syncDice(side, values, pickable, events) {
    const host = side === 'b' ? $('pkB') : $('pkA');
    if (!host || !Array.isArray(values)) return;
    const prev = lastDice[side];
    for (let i = 0; i < 5; i++) {
        const val = values[i];
        if (!val || val < 1 || val > 6) continue;
        if (!diceEls[side][i]) diceEls[side][i] = buildDie(side, i, side === 'b');
        const d = diceEls[side][i];
        // The shell is rebuilt on every state, so re-attach the persistent die to the new host.
        if (d.parentNode !== host) host.appendChild(d);
        d.classList.toggle('pick', !!pickable);
        const changed = !prev || prev[i] !== val || events.some(e => e.k === 'pokerRoll' || (e.k === 'pokerReroll' && e.who === side && Array.isArray(e.idx) && e.idx.includes(i)));
        // A new value (or a roll covering this die) shows the new face and replays the roll pop.
        if (changed || Number(d.dataset.v) !== val) {
            setFace(d, val);
            d.classList.remove('roll'); void d.offsetWidth; d.classList.add('roll');
        }
        d.classList.toggle('sel', sel.includes(i));
    }
    lastDice[side] = values.slice();
}
/** One flat die face for the hint examples (the 3D cube faces above are for the table itself). */
function flatFace(n) {
    return `<span class="pk-face" role="img" aria-label="куб ${n}">${Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[n].includes(i) ? 'on' : ''}"></i>`).join('')}</span>`;
}
/** The combination hint: every rank weakest→strongest with a pictured example roll, not just
 *  names. `curRank` (my current hand, -1 when unknown) is highlighted so the hint also shows
 *  where my dice sit in the hierarchy. */
/** Only the dice that form the combination (пара — 2, тройка — 3, каре — 4, …): no extras. */
function comboDice(dice, rank) {
    const cnt = {};
    dice.forEach(d => { cnt[d] = (cnt[d] || 0) + 1; });
    if (rank === 0) return [Math.max(...dice)];
    if (rank === 1 || rank === 2) return dice.filter(d => cnt[d] === 2);
    if (rank === 3) return dice.filter(d => cnt[d] === 3);
    if (rank === 7) return dice.filter(d => cnt[d] === 4);
    return dice.slice();
}
export function pokerHintHtml(curRank = -1, oppRank = -1) {
    return `<div class="poker-hints" aria-label="Комбинации покера на костях">${POKER_EXAMPLES.map((dice, r) => `<div class="ph-item${r === curRank ? ' cur' : ''}${r === oppRank && r !== curRank ? ' opp' : ''}" data-tip="${esc(POKER_NAMES[r])}: ${dice.join('–')}"><span class="ph-name">${esc(POKER_NAMES[r])}</span><span class="ph-dice">${comboDice(dice, r).map(flatFace).join('')}</span></div>`).join('')}</div>`;
}

export function renderPoker(events = []) {
    const v = S.view, el = $('poker');
    const pk = v && v.poker;
    if (!pk) { el.classList.add('hidden'); el.classList.remove('folded'); min = false; donePrev = annRound = false; diceKey = null; return; }
    const key = pokerStateKey(v, pk);
    if (!pk.done && closedKey === key) setClosed(null); // the same game played again (undo, another table)
    if (pk.done && closedKey === key) { el.classList.add('hidden'); return; }
    const p = v.players[pk.seat];
    const mine = pk.seat === S.you;
    const iAmOpp = pk.vs === 'witcher' && pk.vsSeat === S.you;
    // Only the two seats at this table ever see it — a bot's or another human's poker is never
    // shown (the server sends non-participants a dice-less summary, announced on completion).
    const participant = mine || iAmOpp;
    const myPrompt = participant && v.prompt && !v.prompt.foreign && v.prompt.kind === 'dice';
    const wasDone = donePrev;
    donePrev = pk.done;
    if (!pk.done && wasDone) { min = false; annRound = false; } // a fresh round starts unfolded
    if (myPrompt || (pk.done && mine)) min = false; // my own decision and my own result stay on screen
    if (!participant) {
        if (pk.done && !annRound) { annRound = true; toast(announce(v, p, pk)); }
        el.classList.add('hidden'); el.classList.remove('folded');
        return;
    }
    if (min && pk.done && !annRound) { annRound = true; toast(announce(v, p, pk)); }
    if (min) { // collapsed watcher: a pill instead of the table, Enter/Esc or click brings it back
        el.classList.remove('hidden');
        el.classList.add('folded');
        el.innerHTML = `<div class="foldpill panel">${btn({ id: 'pkUnfold', label: `Покер: ${p.name}`, primary: true, key: 'Enter' })}</div>`;
        $('pkUnfold').onclick = () => { min = false; renderPoker(); };
        return;
    }
    if (diceKey !== key) { // a new round: rebuild the dice from scratch
        diceKey = key;
        lastDice = { a: null, b: null };
        diceEls.a = []; diceEls.b = [];
        sel = [];
    }
    if (!myPrompt) sel = [];
    if (events.some(e => e.k === 'pokerRoll' || e.k === 'pokerReroll')) sfx('dice');
    // Poker with a witcher: the opponent rerolls first — its dice are the top row.
    const side = myPrompt && v.prompt.side === 'b' ? 'b' : 'a';
    const waitName = v.prompt && v.prompt.foreign && v.players[v.prompt.seat] ? v.players[v.prompt.seat].name : p.name;
    const va = pokerValue(pk.a)[0];
    const vb = pk.b ? pokerValue(pk.b)[0] : null;
    // The result names the winner's hand; the gold is always my own sum, never the winner's reward.
    const oppName = pk.vs === 'witcher' ? (v.players[pk.vsSeat]?.name || pk.opp) : (pk.opp || 'Горожане');
    const winLine = !pk.done ? '' : pk.winner === 'a' ? `Вы победили: ${POKER_NAMES[va]}`
        : pk.vs === 'witcher' ? `Победил ${oppName}: ${POKER_NAMES[vb]}`
        : v.solo ? `${POKER_NAMES[va]}` : `Победили горожане: ${POKER_NAMES[vb]}`;
    const result = pk.done
        ? (winLine || pk.res || '')
        : myPrompt ? 'Выберите кубики для переброса' : `${waitName} думает…`;
    // The winner's reward is not my money: my own result always shows what *I* got.
    const gain = pk.done && pk.vs !== 'fixed' ? `Вы получили: ${goldText(myGain(v, pk))}` : '';
    el.classList.remove('hidden');
    el.innerHTML = `<div class="tbl"><h2>Покер на костях</h2>
        ${pk.b ? `<div class="side"><div class="who">${esc(pk.opp || 'Горожане')}<small>${POKER_NAMES[vb]}</small></div><div class="dice" id="pkB"></div></div>` : ''}
        <div class="side"><div class="who">${esc(p.name)}<small>${POKER_NAMES[va]}</small></div><div class="dice" id="pkA"></div></div>
        <div class="res">${esc(result)}</div>
        ${gain ? `<div class="res gain">${esc(gain)}</div>` : ''}
        <div class="foot">${myPrompt ? btn({ id: 'pkGo', label: sel.length ? `Перебросить ${sel.length}` : S.view.prompt?.min ? 'Выберите кубики' : 'Оставить как есть', primary: true, key: 'Enter' }) : ''}
            ${!myPrompt && !pk.done ? btn({ id: 'pkMin', label: 'Свернуть', key: 'Esc' }) : ''}
            ${pk.done ? btn({ id: 'pkClose', label: 'Закрыть', primary: true, key: 'Enter' }) : ''}</div>
        <div class="ranks"><div class="ranks-head">Комбинации — от слабейшей к сильнейшей (ваша — золотом, соперника — красным):</div>${pokerHintHtml(iAmOpp ? vb : va, iAmOpp ? va : vb)}<div class="ranks-rule">${pk.vs === 'fixed' ? 'Нужна комбинация строго лучше.' : pk.vs === 'witcher' ? 'Банк: по 1 золоту от игроков и 1 из запаса. Первым перебрасывает соперник; при полной ничьей побеждает активный игрок.' : v.solo ? 'Одиночная игра: выплата по комбинации.' : 'Ничья — в пользу игрока.'}</div></div></div>`;
    if (pk.b) syncDice('b', pk.b, side === 'b', events);
    syncDice('a', pk.a, myPrompt && side === 'a', events);
    if (myPrompt) updateDiceSel(side);
    const go = $('pkGo'); if (go) go.onclick = () => { cmd({ t: 'answer', ids: sel.slice().sort() }, 'переброс'); sel = []; };
    const cl = $('pkClose'); if (cl) cl.onclick = () => { setClosed(key); el.classList.add('hidden'); renderPrompt(); };
    const mn = $('pkMin'); if (mn) mn.onclick = () => { min = true; renderPoker(); };
    if (pk.done && !mine && !annRound) { annRound = true; toast(announce(v, p, pk)); }
    if (pk.done && !mine) setTimeout(() => {
        const live = S.view, livePoker = live && live.poker;
        if (livePoker && pokerStateKey(live, livePoker) === key && closedKey !== key) {
            setClosed(key);
            el.classList.add('hidden');
        }
    }, 5000);
    if (pk.done && events.some(e => e.k === 'pokerEnd')) sfx(pk.winner === 'a' ? 'coin' : 'lose', 0.9);
}
export function pokerKey(e) {
    const el = $('poker');
    if (el.classList.contains('hidden')) return false;
    if (el.classList.contains('folded')) { // collapsed: Enter/Esc (or the pill) brings it back
        if (e.key === 'Enter' || e.key === 'Escape') { min = false; renderPoker(); }
        return true;
    }
    if (e.key === 'Enter' || e.key === 'Escape') {
        const b = $('pkGo') || $('pkClose');
        if (b && (e.key === 'Enter' || b.id === 'pkClose')) b.click();
        else if (!b) { min = true; renderPoker(); } // waiting on another player: collapse
        return true;
    }
    if (/^[1-5]$/.test(e.key) && $('pkGo')) { const i = Number(e.key) - 1; if (sel.includes(i)) sel.splice(sel.indexOf(i), 1); else sel.push(i); updateDiceSel(S.view.prompt?.side === 'b' ? 'b' : 'a'); const go = $('pkGo'); if (go) go.textContent = sel.length ? `Перебросить ${sel.length}` : S.view.prompt?.min ? 'Выберите кубики' : 'Оставить как есть'; return true; }
    return false;
}
