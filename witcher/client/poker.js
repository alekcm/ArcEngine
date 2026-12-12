// Dice poker table: 3D CSS dice, reroll selection, result. Rolls come from the server RNG; the
// client only animates towards the faces it receives.
import { S, $, cmd, btn, toast } from './ctx.js';
import { esc } from './cards.js';
import { pokerValue, POKER_NAMES, SOLO_POKER } from '/shared/engine/turn.mjs';
import { sfx } from './sound.js';

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const FACE_ROT = { 1: [0, 0], 6: [0, 180], 2: [0, -90], 5: [0, 90], 3: [90, 0], 4: [-90, 0] };
const spins = { a: [0, 0, 0, 0, 0], b: [0, 0, 0, 0, 0] };
let closedKey = null, sel = [];
let lastDice = { a: null, b: null };
// Collapsed watcher's window, plus per-round flags: the round was already shown, its result
// was already toasted. Keyed off done-transitions, not off the log: the result log line would
// change a log-based key exactly when the round finishes.
let min = false, donePrev = false, shownRound = false, annRound = false;

// Short result notice shown instead of the window: a bot's dice poker must not take the screen.
function announce(v, p, pk) {
    const pot = pk.pot ? ` — ${pk.pot} золота` : '';
    if (pk.winner === 'a') return `${p.name} выиграл в покер${pot || (pk.res && pk.res.includes('+') ? ` (${pk.res})` : '')}`;
    if (pk.vs === 'witcher') return pk.vsSeat === S.you ? `Вы выиграли в покер${pot}` : `${pk.opp} выиграл в покер${pot}`;
    return `${p.name} проиграл в покер`;
}

function pokerStateKey(v, pk) { return `${pk.seat}:${v.round}:${v.log.length > 0 ? v.log.filter(l => l.kind === 'poker').length : 0}`; }
function face(n) { return `<div class="f f${n}">${Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[n].includes(i) ? 'on' : ''}"></i>`).join('')}</div>`; }
function die(side, i, val, pickable, isSel, dark) {
    const [rx, ry] = FACE_ROT[val];
    const s = spins[side][i];
    return `<div class="die ${pickable ? 'pick' : ''} ${isSel ? 'sel' : ''} ${dark ? 'dark' : ''}" data-i="${i}" style="transform:rotateX(${rx + s * 360}deg) rotateY(${ry + s * 720}deg)">${[1, 2, 3, 4, 5, 6].map(face).join('')}</div>`;
}

export function renderPoker(events = []) {
    const v = S.view, el = $('poker');
    const pk = v && v.poker;
    if (!pk) { el.classList.add('hidden'); el.classList.remove('folded'); min = false; donePrev = shownRound = annRound = false; return; }
    const key = pokerStateKey(v, pk);
    const startKey = pk.seat + ':' + JSON.stringify(pk.rerolledB) + (pk.done ? '' : JSON.stringify(pk.a));
    if (pk.done && closedKey === key) { el.classList.add('hidden'); return; }
    const p = v.players[pk.seat];
    const mine = pk.seat === S.you;
    const myPrompt = v.prompt && !v.prompt.foreign && v.prompt.kind === 'dice';
    const wasDone = donePrev;
    donePrev = pk.done;
    if (!pk.done && wasDone) { min = false; shownRound = false; annRound = false; } // a fresh round starts unfolded
    if (myPrompt || (pk.done && mine)) min = false; // my own decision and my own result stay on screen
    const iAmOpp = pk.vs === 'witcher' && pk.vsSeat === S.you;
    // A bot's table that does not concern me never takes the screen; a round that was already
    // shown (I had to act or had a stake) stays until it finishes.
    const show = mine || !p.bot || iAmOpp || shownRound;
    if (show) shownRound = true;
    if ((!show || min) && pk.done && !annRound) { annRound = true; toast(announce(v, p, pk)); }
    if (!show) { el.classList.add('hidden'); el.classList.remove('folded'); return; }
    if (min) { // collapsed watcher: a pill instead of the table, Enter/Esc or click brings it back
        el.classList.remove('hidden');
        el.classList.add('folded');
        el.innerHTML = `<div class="foldpill panel">${btn({ id: 'pkUnfold', label: `Покер: ${p.name}`, primary: true, key: 'Enter' })}</div>`;
        $('pkUnfold').onclick = () => { min = false; renderPoker(); };
        return;
    }
    el.classList.remove('folded');
    // Spin dice that changed (or were just rolled).
    for (const side of ['a', 'b']) {
        const d = pk[side];
        if (!d) continue;
        const prev = lastDice[side];
        for (let i = 0; i < 5; i++) if (!prev || prev[i] !== d[i] || events.some(e => (e.k === 'pokerRoll') || (e.k === 'pokerReroll' && e.who === side && e.idx.includes(i)))) spins[side][i] += 1;
        lastDice[side] = d.slice();
    }
    if (events.some(e => e.k === 'pokerRoll' || e.k === 'pokerReroll')) sfx('dice');
    // Poker with a witcher: the opponent rerolls first — its dice are the top row.
    const side = myPrompt && v.prompt.side === 'b' ? 'b' : 'a';
    if (!myPrompt) sel = [];
    const waitName = v.prompt && v.prompt.foreign && v.players[v.prompt.seat] ? v.players[v.prompt.seat].name : p.name;
    const va = pokerValue(pk.a)[0];
    const vb = pk.b ? pokerValue(pk.b)[0] : null;
    const result = pk.done
        ? pk.res ? pk.res : (v.solo ? `${POKER_NAMES[va]}: +${pk.reward ?? SOLO_POKER[va]} золота` : pk.winner === 'a' ? `${p.name} выигрывает ${pk.pot} золота` : 'Горожане забирают ставку')
        : myPrompt ? 'Выберите кубики для переброса' : `${waitName} думает…`;
    el.classList.remove('hidden');
    el.innerHTML = `<div class="tbl"><h2>Покер на костях</h2>
        ${pk.b ? `<div class="side"><div class="who">${esc(pk.opp || 'Горожане')}<small>${POKER_NAMES[vb]}</small></div><div class="dice" id="pkB">${pk.b.map((d, i) => die('b', i, d, side === 'b', side === 'b' && sel.includes(i), true)).join('')}</div></div>` : ''}
        <div class="side"><div class="who">${esc(p.name)}<small>${POKER_NAMES[va]}</small></div><div class="dice" id="pkA">${pk.a.map((d, i) => die('a', i, d, myPrompt && side === 'a', side === 'a' && sel.includes(i), false)).join('')}</div></div>
        <div class="res">${esc(result)}</div>
        <div class="foot">${myPrompt ? btn({ id: 'pkGo', label: sel.length ? `Перебросить ${sel.length}` : 'Оставить как есть', primary: true, key: 'Enter' }) : ''}
            ${!myPrompt && !pk.done ? btn({ id: 'pkMin', label: 'Свернуть', key: 'Esc' }) : ''}
            ${pk.done ? btn({ id: 'pkClose', label: 'Закрыть', primary: true, key: 'Enter' }) : ''}</div>
        <div class="ranks">Пара &lt; две пары &lt; тройка &lt; малый стрит 1–5 &lt; большой стрит 2–6 &lt; фул-хаус &lt; каре &lt; покер. ${pk.vs === 'fixed' ? 'Нужна комбинация строго лучше.' : pk.vs === 'witcher' ? 'Банк: по 1 золоту от игроков и 1 из запаса. Первым перебрасывает соперник; при полной ничьей побеждает активный игрок.' : v.solo ? 'Одиночная игра: выплата по комбинации.' : 'Ничья — в пользу игрока.'}</div></div>`;
    if (myPrompt) for (const d of el.querySelectorAll(side === 'b' ? '#pkB .die' : '#pkA .die')) d.onclick = () => {
        const i = Number(d.dataset.i);
        if (sel.includes(i)) sel.splice(sel.indexOf(i), 1); else sel.push(i);
        sfx('click');
        renderPoker();
    };
    const go = $('pkGo'); if (go) go.onclick = () => { cmd({ t: 'answer', ids: sel.slice().sort() }, 'переброс'); sel = []; };
    const cl = $('pkClose'); if (cl) cl.onclick = () => { closedKey = key; el.classList.add('hidden'); };
    const mn = $('pkMin'); if (mn) mn.onclick = () => { min = true; renderPoker(); };
    if (pk.done && !mine) setTimeout(() => {
        const live = S.view, livePoker = live && live.poker;
        if (livePoker && pokerStateKey(live, livePoker) === key && closedKey !== key) {
            closedKey = key;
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
    if (/^[1-5]$/.test(e.key) && $('pkGo')) { const i = Number(e.key) - 1; if (sel.includes(i)) sel.splice(sel.indexOf(i), 1); else sel.push(i); renderPoker(); return true; }
    return false;
}
