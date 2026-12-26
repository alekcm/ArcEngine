// Prompt window: card picks and choices asked by the engine. Only the owner sees the content;
// everyone else sees who is deciding.
import { S, $, cmd, btn, fightOnScreen } from './ctx.js';
import { icon } from './icons.js';
import { actionCard, elixirCard, bombCard, attackCard, monsterCard, eventCard, mutagenCard, specialCard, esc } from './cards.js';
import { SPECIAL } from '/shared/data/vuln-data.mjs';
import { MUTAGEN } from '/shared/data/trail-data.mjs';
import { CARDS, ATTACK, MONSTER } from '/shared/engine/util.mjs';
import { ROW_MODS, POTION_UP_TEXT, isMage, SCHOOLS } from '/shared/data/rules-data.mjs';
import { fartHtml } from './fightbars.js';
import { openMyDeck } from './hud.js';
import { myPokerResultOpen } from './poker.js';
import { fightResultOpen } from './fight.js';
import { sfx } from './sound.js';
import { comboTotals } from '/shared/engine/fight.mjs';
import { eventComboError } from '/shared/engine/explore.mjs';

// Pip layout of a rolled die face (3×3 grid), for the Skellige / combo roll display.
const EV_PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
let lastKey = '';
// The bet window: its countdown starts when the bet is first shown (the server skips it at the end).
let betKey = null, betAt = 0, betTick = null;
/** «Ставка на битву ведьмаков»: the two fighters' big arts with names above; a click on an art bets on it. */
function renderBet(el, pr) {
    const v = S.view;
    const a = v.players[pr.att], d = v.players[pr.def];
    const key = [pr.title, pr.att, pr.def, pr.seat].join('|');
    if (key !== betKey) { betKey = key; betAt = Date.now(); }
    const left = () => Math.max(0, Math.ceil((pr.timer || 0) - (Date.now() - betAt) / 1000));
    const tile = (p, id) => `<div class="bet-side"><div class="bet-name">${esc(p.name)}</div><button type="button" class="bet-tile" data-bet="${id}" data-tip="Поставить 1 золото на ${esc(p.name)}">${fartHtml({ cls: 'bet-art', school: p.school, color: SCHOOLS[p.school].color, name: '', sub: '' })}</button></div>`;
    el.className = 'passive';
    el.innerHTML = `<div class="box bigbet"><h2>Ставка на битву ведьмаков</h2>
        <div class="bet-timer">Осталось <b id="betTimer">${left()}</b> с</div>
        <div class="bet-row">${tile(a, 'att')}<span class="bet-vs">против</span>${tile(d, 'def')}</div>
        <div class="bet-foot">${btn({ id: 'betSkip', label: 'Ни за кого' })}</div>
        <p class="bet-note">Ставка 1 золото. Если ваш ведьмак победит — золото вернётся и вы получите столько же.</p></div>`;
    el.querySelectorAll('[data-bet]').forEach(b => b.onclick = () => cmd({ t: 'answer', choice: b.dataset.bet }, pr.title));
    const skip = $('betSkip'); if (skip) skip.onclick = () => cmd({ t: 'answer', choice: 'skip' }, pr.title);
    clearInterval(betTick);
    betTick = setInterval(() => { const t = $('betTimer'); if (!t) { clearInterval(betTick); return; } t.textContent = left(); }, 250);
}
export function renderPrompt() {
    const v = S.view, el = $('modal');
    const pr = v && v.prompt;
    if (!pr || pr.kind === 'dice') { el.classList.add('hidden'); lastKey = ''; S.ui.folded = false; return; }
    if (pr.foreign) {
        // Someone else decides: a small passive notice (the HUD hint also says it).
        el.className = 'passive';
        el.innerHTML = `<div class="box" style="min-width:0;position:fixed;top:120px;left:50%;transform:translateX(-50%);padding:10px 16px"><div class="wait"><div class="spinner"></div>${esc(v.players[pr.seat].name)}: ${esc(pr.title || 'принимает решение')}</div></div>`;
        if (fightOnScreen(v)) el.classList.add('hidden');
        lastKey = '';
        return;
    }
    // My finished poker result is still on screen: phase III prompts wait until I close it.
    if (pr.kind !== 'dice' && myPokerResultOpen(v)) { el.classList.add('hidden'); return; }
    // The same for the fight's result window: phase III waits until it is closed.
    if (fightResultOpen(v)) { el.classList.add('hidden'); return; }
    const key = JSON.stringify([pr.title, pr.ids, pr.options, pr.text, pr.card, pr.stage]);
    if (key !== lastKey) {
        S.ui.sel = []; S.ui.folded = false; lastKey = key; sfx('card');
        // A timed choice (the duel bet): after its time the seat answers «не ставить» by itself.
        if (pr.timer && pr.seat === S.you) {
            const askedKey = key;
            setTimeout(() => {
                const cur = S.view && S.view.prompt;
                if (cur && lastKey === askedKey && cur.seat === S.you && cur.timer) cmd({ t: 'answer', choice: 'skip' }, cur.title);
            }, pr.timer * 1000);
        }
    }
    // Folded: only a small bar — the board underneath stays visible and clickable (the server
    // still refuses any command until the choice is answered).
    if (S.ui.folded) {
        el.className = 'folded';
        el.innerHTML = `<div class="foldpill panel">${btn({ id: 'pUnfold', label: `Выбор: ${esc(pr.title || 'карт')}`, primary: true })}</div>`;
        $('pUnfold').onclick = () => { S.ui.folded = false; renderPrompt(); };
        return;
    }
    el.className = 'passive';
    if (pr.kind === 'choice' && pr.ui === 'bet') { renderBet(el, pr); return; }
    if (pr.kind === 'choice' && pr.ui === 'map') {
        el.className = 'passive map-pick';
        el.innerHTML = `<div class="box"><h2>${esc(pr.title || 'Выбор на карте')}</h2><p>${esc(pr.text || 'Выберите локацию на карте.')}</p></div>`;
        return;
    }
    if (pr.kind === 'choice' && pr.ui === 'event') { renderEvent(el, pr); return; }
    if (pr.kind === 'choice' && pr.ui === 'row') { renderRow(el, pr); return; }
    if (pr.kind === 'choice') {
        const opts = pr.options.map((o, i) => {
            let extra = '';
            if (pr.ui === 'row' && v.row[Number(o.id)]) extra = actionCard(v.row[Number(o.id)], { small: true, cost: Math.max(0, CARDS[v.row[Number(o.id)]].cost + ROW_MODS[Number(o.id)]), rowTip: true });
            if (pr.ui === 'bombType') extra = bombCard(o.id, { cls: 'big' });
            const ic = o.id === 'strike' ? icon('strike') : o.id === 'bite' ? icon('bite') : '';
            // A bomb is picked by clicking the card itself (no name button under it).
            if (pr.ui === 'bombType') return `<div class="bomb-pick ${o.disabled ? 'dis' : ''}" data-c="${esc(o.id)}" data-tip="${esc(o.disabled ? (o.hint || 'Недоступно') : o.label)}">${extra}</div>`;
            return pr.ui === 'row'
                ? `<div style="display:flex;flex-direction:column;gap:6px;align-items:center">${extra}${btn({ label: esc(o.label), why: o.disabled ? (o.hint || 'Недоступно') : null, data: `data-c="${esc(o.id)}"`, small: true, key: String(i + 1) })}</div>`
                : btn({ label: esc(o.label), icon: ic, why: o.disabled ? (o.hint || 'Недоступно') : null, data: `data-c="${esc(o.id)}"`, key: String(i + 1) });
        }).join('');
        // "Эликсир или бомба": below the choice, the player's current elixirs and bombs as full cards.
        const owner = pr.ui === 'bombOffer' && pr.seat === S.you ? v.players?.find(p => p.seat === pr.seat) : null;
        const ownStock = owner && ((owner.elixirs || []).length || (owner.bombs || []).length)
            ? `<h3 style="margin:10px 0 4px;font-size:14px">Сейчас у вас</h3><div class="cards">${(owner.elixirs || []).map(id => elixirCard(id, { owner, cls: 'big' })).join('')}${(owner.bombs || []).map(id => bombCard(id, { cls: 'big' })).join('')}</div>` : '';
        const revealed = v.fight && v.fight.lastAttack && v.fight.lastAttack.type === null ? attackCard(v.fight.lastAttack.id) : '';
        const fightMon = v.fight && pr.ui === 'attack' ? `<div style="display:flex;justify-content:center;gap:14px;margin-bottom:10px">${monsterCard(v.fight.mon, {})}${revealed}</div>`
            : pr.ui === 'bomb' && pr.card ? `<div style="display:flex;justify-content:center;gap:14px;margin-bottom:10px">${bombCard(pr.card, { cls: 'big' })}${v.fight ? monsterCard(v.fight.mon, {}) : ''}</div>` : '';
        el.innerHTML = `<div class="box"><h2>${esc(pr.title || 'Выбор')}</h2>${pr.text ? `<p>${esc(pr.text)}</p>` : ''}${fightMon}
            <div class="${pr.ui === 'row' || pr.ui === 'bombType' ? 'cards' : 'opts'}">${opts}</div>${ownStock}
            <div class="foot">${S.view?.fight ? btn({ id: 'pDeck', label: 'Колода', small: true, icon: icon('deck') }) : ''}${btn({ id: 'pFold', label: 'Свернуть', small: true })}</div></div>`;
        const deckB = $('pDeck'); if (deckB) deckB.onclick = () => openMyDeck();
        const foldB = $('pFold'); if (foldB) foldB.onclick = () => { S.ui.folded = true; renderPrompt(); };
        for (const b of el.querySelectorAll('[data-c]')) b.onclick = () => cmd({ t: 'answer', choice: b.dataset.c }, pr.title);
        return;
    }
    // cards
    const sel = S.ui.sel;
    const cardsHtml = pr.ids.map(id => {
        const s = sel.includes(id);
        // Phase III discard: the hand as big as the purchase row (nearly touching).
        const big = pr.from === 'row' || pr.big;
        const o = { sel: s, cls: 'pick' + (big ? ' buy' : ''), small: !big && pr.ids.length > 8 };
        if (String(id).startsWith('POTION')) return elixirCard(id, o);
        if (String(id).startsWith('BOMB')) return bombCard(id, { ...o, cls: o.cls });
        if (SPECIAL[id]) return `<div class="pick ${s ? 'sel' : ''}" data-id="${esc(id)}" style="border-radius:9px">${specialCard(id, v.fight && v.fight.mon)}</div>`;
        if (ATTACK[id]) return `<div class="pick ${s ? 'sel' : ''}" data-id="${esc(id)}" style="border-radius:9px">${attackCard(id)}</div>`;
        if (MONSTER[id]) return monsterCard(id, {});
        if (MUTAGEN[id]) return mutagenCard(id, { sel: s, cls: 'pick big' });
        if (CARDS[id]) {
            if (pr.from === 'row' && !CARDS[id].burn) { const i = v.row.indexOf(id); if (i >= 0) o.cost = Math.max(0, CARDS[id].cost + ROW_MODS[i]); }
            return actionCard(id, o);
        }
        return `<div class="card pick ${s ? 'sel' : ''}" data-id="${esc(id)}"><div class="name">${esc(id)}</div></div>`;
    }).join('');
    const n = sel.length;
    // Event combo (outside a fight): click order is the chain order; totals and link check live.
    const combo = pr.ui === 'combo';
    const chainErr = combo ? eventComboError(sel) : null;
    const okCount = n >= pr.min && n <= pr.max && !chainErr;
    const need = chainErr || (pr.min === pr.max ? `Выберите ${pr.min}` : `Выберите от ${pr.min} до ${pr.max}`);
    const tot = combo && n ? comboTotals(v, v.players[S.you], sel) : null;
    const comboInfo = combo ? `<div class="combosum">${n ? `${sel.map((id, i) => `<b>${i + 1}</b> ${esc(CARDS[id].name)}`).join(' → ')} · урон <b>${tot.dmg}</b> · щит <b>+${tot.shield}</b>` : 'Щёлкайте карты по порядку цепочки'}</div>` : '';
    // Payment/discard from my own hand: no duplicate card window — pick right in the hand
    // panel below (renderHand wires the clicks); this slim bar only confirms.
    const myHand = (v.players[pr.seat] && v.players[pr.seat].hand) || [];
    const handPick = !combo && !pr.recipe && !pr.ordered && myHand.length > 0 && pr.ids.every(id => myHand.includes(id));
    if (handPick) {
        el.innerHTML = `<div class="box slim"><h2>${esc(pr.title || 'Выбор карт')}</h2>${pr.text ? `<p>${esc(pr.text)}</p>` : ''}
            <div class="foot"><span class="cnt">${need}. Выбрано: ${n}</span>
            ${btn({ id: 'pFold', label: 'Свернуть', small: true })}
            ${pr.min === 0 && n === 0 ? btn({ id: 'pSkip', label: pr.skipLabel || 'Пропустить', key: 'Esc' }) : ''}
            ${btn({ id: 'pOk', label: 'Готово', primary: true, why: okCount ? null : need, key: 'Enter' })}</div></div>`;
        const ok2 = $('pOk'); if (ok2) ok2.onclick = () => cmd({ t: 'answer', ids: sel.slice() }, pr.title);
        const skip2 = $('pSkip'); if (skip2) skip2.onclick = () => cmd({ t: 'answer', ids: [] }, pr.title);
        const fold2 = $('pFold'); if (fold2) fold2.onclick = () => { S.ui.folded = true; renderPrompt(); };
        return;
    }
    el.innerHTML = `<div class="box${pr.big ? ' rowbox' : ''}"><h2>${esc(pr.title || 'Выбор карт')}</h2>${pr.text ? `<p>${esc(pr.text)}</p>` : ''}
        <div class="${combo ? 'comborow' : ''}">${pr.card && combo ? `<div class="combocard">${eventCard(pr.card, { stage: 'full', mage: isMage(v.players[pr.seat]) })}</div>` : ''}
        <div class="${combo ? 'combopick' : ''}"><div class="cards${pr.big ? ' bigrow' : ''}">${cardsHtml || '<span style="color:var(--dim)">Нет подходящих карт</span>'}</div>${comboInfo}</div></div>
        <div class="foot"><span class="cnt">${need}. Выбрано: ${n}</span>
        ${S.view?.fight ? btn({ id: 'pDeck', label: 'Колода', small: true, icon: icon('deck') }) : ''}
        ${btn({ id: 'pFold', label: 'Свернуть', small: true })}
        ${pr.min === 0 && n === 0 ? btn({ id: 'pSkip', label: pr.skipLabel || 'Пропустить', key: 'Esc' }) : ''}
        ${btn({ id: 'pOk', label: combo ? 'Разыграть' : 'Готово', primary: true, why: okCount ? null : need, key: 'Enter' })}</div></div>`;
    if (combo) sel.forEach((id, i) => { const c = el.querySelector(`.cards [data-id="${CSS.escape(id)}"]`); if (c) c.setAttribute('data-ord', i + 1); });
    // «Положите в любом порядке»: the click order is the order on top of the deck (1 = topmost).
    if (pr.ordered) sel.forEach((id, i) => { const c = el.querySelector(`.cards [data-id="${CSS.escape(id)}"]`); if (c) { c.classList.add('ordered-pick'); c.insertAdjacentHTML('beforeend', `<span class="order-n">${i + 1}</span>`); } });
    for (const c of el.querySelectorAll('.pick')) c.onclick = () => {
        const id = c.dataset.id;
        if (sel.includes(id)) sel.splice(sel.indexOf(id), 1);
        else { sel.push(id); if (sel.length > pr.max) sel.shift(); }
        sfx('card');
        renderPrompt();
    };
    const ok = $('pOk'); if (ok) ok.onclick = () => cmd({ t: 'answer', ids: sel.slice() }, pr.title);
    const skip = $('pSkip'); if (skip) skip.onclick = () => cmd({ t: 'answer', ids: [] }, pr.title);
    const deckB = $('pDeck'); if (deckB) deckB.onclick = () => openMyDeck();
    const foldB = $('pFold'); if (foldB) foldB.onclick = () => { S.ui.folded = true; renderPrompt(); };
    // The recipe choice: the printed potion by default; hovering shows the improved version
    // with the changed parts in green — only this preview ever carries the highlight.
    if (pr.recipe) {
        for (const c of el.querySelectorAll('.cards .card.elixir[data-id]')) {
            const owner = S.view?.players?.find(p => p.seat === pr.seat);
            const mageAlt = !!(S.view?.balance === 'alt' && owner?.mage);
            const up = POTION_UP_TEXT[c.dataset.id.split('#')[0]];
            const mageUp = mageAlt && c.dataset.id.startsWith('POTION-01')
                ? 'Получите <span class="upg">3</span> барьера. В конце этого хода битвы возьмите на 1 карту меньше.'
                : mageAlt && c.dataset.id.startsWith('POTION-04')
                    ? 'Возьмите 2 карты из своей колоды <span class="upg">без потери энергии</span>.' : null;
            const shownUp = mageUp || up;
            if (!shownUp) continue;
            const txt = c.querySelector('.txt');
            if (!txt) continue;
            const base = txt.innerHTML;
            const t0 = c.getAttribute('title') || '';
            c.addEventListener('mouseenter', () => { txt.innerHTML = shownUp; c.title = `${t0} → улучшенный: ${shownUp.replace(/<[^>]+>/g, '')}`; });
            c.addEventListener('mouseleave', () => { txt.innerHTML = base; c.title = t0; });
        }
    }
}

// Phase III purchase: the row itself, big cards nearly touching; a card is bought by clicking
// it (mouse only — no number keys). Unaffordable cards are dimmed with the reason under them.
// Alt + hover enlarges any card (see initZoom).
function renderRow(el, pr) {
    // Phase III purchase hangs at the top (where the R row viewer sits) instead of a centre
    // modal: the world map stays visible in the middle, the hand stays at the bottom, and the
    // own deck opens from the top panel's deck button (see #modal.rowpick in style.css).
    el.className = 'rowpick';
    const v = S.view;
    // «Чародеи»: a mage in a mixed game buys from the mage row (prompt.row = 'mrow').
    const row = pr.row === 'mrow' && v.mrow ? v.mrow : v.row;
    const cards = pr.options.map(o => {
        const slot = Number(o.id), id = row[slot];
        if (!id) return '';
        const cost = o.cost != null ? o.cost : Math.max(0, CARDS[id].cost + ROW_MODS[slot]);
        return `<div class="buyslot ${o.disabled ? 'dis' : ''}" data-c="${esc(o.id)}" ${o.disabled ? `data-tip="${esc(o.hint || 'Недоступно')}"` : ''}>
            ${actionCard(id, { cls: 'buy ' + (o.disabled ? 'no' : 'pick'), cost, rowTip: true })}
            <div class="buycap">${o.disabled ? esc(o.hint || 'Недоступно') : o.burn ? 'убрать из игры 1 карту' : ''}</div></div>`;
    }).join('');
    el.innerHTML = `<div class="box rowbox"><h2>${esc(pr.title || 'Выбор')}</h2>${pr.text ? `<p>${esc(pr.text)}</p>` : ''}
        <div class="buyrow">${cards}</div>
        <div class="foot">${btn({ id: 'pFold', label: 'Свернуть', small: true })}</div></div>`;
    for (const b of el.querySelectorAll('.buyslot:not(.dis)')) b.onclick = () => cmd({ t: 'answer', choice: b.dataset.c }, pr.title);
    const foldB = $('pFold'); if (foldB) foldB.onclick = () => { S.ui.folded = true; renderPrompt(); };
}

/**
 * Alt + hover: the card under the cursor itself grows in place (buy row, hand, fight) — no
 * second copy. It is scaled by a transform, kept inside the window; ancestors that clip their
 * content (scrolling boxes) let it out while it is enlarged.
 */
export function initZoom() {
    let over = null, cur = null, hosts = [], pointer = null;
    const TARGET_H = 560;
    const reset = () => {
        if (cur) { cur.classList.remove('altzoom'); cur.style.removeProperty('--zt'); }
        for (const h of hosts) h.classList.remove('zoomhost');
        cur = null; hosts = [];
    };
    const show = (on) => {
        const c = on && over && over.closest ? over.closest('.card, .evcard, .ruin') : null;
        if (c === cur) return;
        reset();
        if (!c) return;
        // Neutralize the hover lift BEFORE measuring: `.altzoom` without `--zt` replaces the
        // `:hover` transform with none, but its transition would still report the inflated rect
        // mid-flight — the zoom used to be computed from the hover-scaled card, so Alt on an
        // already-hovered hand card barely grew it at all.
        c.style.transition = 'none';
        c.classList.add('altzoom');
        const r = c.getBoundingClientRect();
        const s = Math.min(TARGET_H / r.height, (innerHeight - 16) / r.height, (innerWidth - 16) / r.width);
        if (s < 1.08) { c.classList.remove('altzoom'); c.style.removeProperty('transition'); return; }
        const w = r.width * s, h = r.height * s;
        const L = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
        const T = Math.max(8, Math.min(innerHeight - h - 8, r.top + r.height / 2 - h / 2));
        // The origin is the card's own top-left corner: translate by the offset of the new box.
        c.style.setProperty('--zt', `translate(${(L - r.left).toFixed(1)}px, ${(T - r.top).toFixed(1)}px) scale(${s.toFixed(3)})`);
        c.style.removeProperty('transition');   // the zoom itself eases in through .altzoom's transition
        for (let e = c.parentElement; e && e !== document.body; e = e.parentElement) {
            const st = getComputedStyle(e);
            if (st.overflow !== 'visible' || st.overflowX !== 'visible' || st.overflowY !== 'visible') { e.classList.add('zoomhost'); hosts.push(e); }
        }
        cur = c;
    };
    document.addEventListener('pointermove', (e) => { pointer = [e.clientX, e.clientY]; over = e.target; if (e.altKey) show(true); });
    document.addEventListener('mouseover', (e) => { if (cur && cur.contains(e.target)) return; over = e.target; show(e.altKey); });
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Alt') return;
        e.preventDefault();
        // Alt pressed while already hovering: trust the hit only when it is a card — a stray
        // overlay under the pointer must not cancel the card the pointer is really over.
        if (pointer && !cur) {
            const hit = document.elementFromPoint(...pointer);
            if (hit && hit.closest?.('.card, .evcard, .ruin')) over = hit;
        }
        show(true);
    });
    document.addEventListener('keyup', (e) => { if (e.key === 'Alt') { e.preventDefault(); show(false); } });
    window.addEventListener('blur', () => show(false));
    // Suppress native browser tooltips on card faces; the card remains clickable for its full view.
    const stripCardTitles = (root) => {
        if (root.matches?.('.card, .evcard, .ruin')) root.removeAttribute('title');
        root.querySelectorAll?.('.card[title], .evcard[title], .ruin[title]').forEach(node => node.removeAttribute('title'));
    };
    stripCardTitles(document.body);
    // A re-render replaces the card element: drop the stale state and strip titles from new cards.
    new MutationObserver((records) => {
        if (cur && !cur.isConnected) reset();
        for (const record of records) for (const node of record.addedNodes) if (node.nodeType === 1) stripCardTitles(node);
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['title'] });
}

// Exploration / event card: the card itself on the left (options are clickable on it, like
// pointing at the printed line), buttons with the reasons for disabled options on the right.
function renderEvent(el, pr) {
    const choose = pr.stage === 'choose';
    // House rule «Открытые последствия»: both outcomes are printed before the choice.
    // Only the bold effects are opened; flavour text stays covered until it is picked.
    const open = !!(S.view.rules && S.view.rules.openEvents);
    // Skellige voyage before the roll: no card is drawn yet, the window shows the two sea outcomes.
    const seaFirst = pr.stage === 'searoll';
    const card = seaFirst
        ? '<div class="evcard small" style="display:flex;align-items:center;justify-content:center;width:200px;min-height:280px;border-radius:10px;background:#1d2a33;color:#d8ccb7;text-align:center;padding:14px;font-family:var(--serif)">Карта исследования Скеллиге ещё не открыта</div>'
        : eventCard(pr.card, { stage: choose ? (open ? 'open' : 'choose') : pr.stage === 'outcome' ? 'outcome' : 'full', pick: pr.pick, dice: pr.sum != null ? pr.sum : pr.dice, choose, open, mage: isMage(S.view.players[pr.seat]) });
    const opts = pr.options.map((o, i) => btn({ label: esc(o.label), why: o.disabled ? (o.hint || 'Недоступно') : null, data: `data-c="${esc(o.id)}"`, key: String(i + 1), primary: !choose && i === 0 })).join('');
    const dieLine = pr.rollKind === 'sea' && pr.dice != null
        ? `<div style="display:flex;align-items:center;gap:12px"><span class="evdie" role="img" aria-label="куб ${pr.dice}">${Array.from({ length: 9 }, (_, i) => `<i class="${EV_PIPS[pr.dice]?.includes(i) ? 'on' : ''}"></i>`).join('')}</span><span style="color:var(--dim)">Скеллиге: результат сравнивается с делением Дагона на шкале</span></div>`
        : '';
    const sub = seaFirst ? `<p style="white-space:pre-line">${esc(pr.text || '')}</p>`
        : pr.stage === 'outcome' ? `<p class="eff" style="color:var(--gold2)">${esc(pr.effect || '')}</p>`
        : dieLine ? dieLine
        : pr.stage === 'roll' ? `<div style="display:flex;align-items:center;gap:12px"><span class="evdie" role="img" aria-label="куб ${pr.dice}">${Array.from({ length: 9 }, (_, i) => `<i class="${EV_PIPS[pr.dice]?.includes(i) ? 'on' : ''}"></i>`).join('')}</span>${pr.rollKind === 'sea' ? '<span style="color:var(--dim)">Скеллиге: результат сравнивается с делением Дагона на шкале</span>' : ''}</div>`
        : choose ? `<p style="color:var(--dim)">Выберите вариант: щёлкните строку на карте или кнопку.${open ? ' Эффекты последствий открыты (правило стола), описание — после выбора.' : ''}</p>` : '';
    // «Продолжение истории» по квесту: предыдущая карта цепочки (та, что выдала квест)
    // — слева, поменьше и приглушённая, под краем главной карты.
    const prevCard = pr.prev && pr.prev !== pr.card ? `<div class="evprev" data-tip="Предыдущая карта цепочки">${eventCard(pr.prev, { stage: 'full', mage: isMage(S.view.players[pr.seat]) })}</div>` : '';
    el.innerHTML = `<div class="box evbox-wrap">${prevCard}${card}<div class="evside"><h2>${esc(pr.title || 'Событие')}</h2>${sub}<div class="opts">${opts}</div><div class="foot">${S.view?.fight ? btn({ id: 'pDeck', label: 'Колода', small: true, icon: icon('deck') }) : ''}${btn({ id: 'pFold', label: 'Свернуть', small: true })}</div></div></div>`;
    const deckB = $('pDeck'); if (deckB) deckB.onclick = () => openMyDeck();
    $('pFold').onclick = () => { S.ui.folded = true; renderPrompt(); };
    for (const o of pr.options) if (o.disabled) { const line = el.querySelector(`.evopt[data-c="${o.id}"]`); if (line) { line.classList.add('dis'); line.title = o.hint || ''; } }
    for (const b of el.querySelectorAll('[data-c]')) b.onclick = () => {
        const o = pr.options.find(x => x.id === b.dataset.c);
        if (o && !o.disabled) cmd({ t: 'answer', choice: o.id }, pr.title);
    };
}

export function promptKey(e) {
    const v = S.view, pr = v && v.prompt;
    if (!pr || pr.foreign || pr.kind === 'dice') return false;
    // Folded: any decision key first restores the window instead of answering blind.
    if (S.ui.folded) {
        if (e.key === 'Enter' || e.key === 'Escape') { S.ui.folded = false; renderPrompt(); }
        return true;
    }
    if (pr.kind === 'choice' && pr.ui !== 'row' && /^[1-9]$/.test(e.key)) {
        const o = pr.options[Number(e.key) - 1];
        if (o && !o.disabled) cmd({ t: 'answer', choice: o.id }, pr.title);
        return true;
    }
    if (pr.kind === 'cards' && e.key === 'Enter') { const b = $('pOk'); if (b && !b.disabled) b.click(); return true; }
    if (pr.kind === 'cards' && e.key === 'Escape') { const b = $('pSkip'); if (b) b.click(); return true; }
    return false;
}
