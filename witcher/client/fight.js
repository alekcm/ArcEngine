// Monster fight table: monster card and life pool, the last attack, the combo builder with a
// live preview of damage/shield/draw (same comboTotals as the engine), elixirs, specialization,
// trophy abilities, fight log and the result screen.
import { S, $, cmd, me, btn, toast } from './ctx.js';
import { icon, traceToken } from './icons.js';
import { actionCard, monsterCard, monsterDetails, attackCard, mutagenCard, fightMonsterPortrait, specialCard, esc, trophyLabel, monsterText, artCss, elixirCard, bombCard, potionTip } from './cards.js';
import { restrictError } from '/shared/engine/vuln.mjs';
import { MUTAGEN } from '/shared/data/trail-data.mjs';
import { bombOf } from '/shared/data/bombs-data.mjs';
import { CARDS, MONSTER, POTION } from '/shared/engine/util.mjs';
import { SCHOOLS, SPEC_TABLE, SKILL_VALUE, trailOn, isMage, potionName, mutagenName, elixirCategory, mutagenCategory, altOn } from '/shared/data/rules-data.mjs';
import { linkIndex, comboTotals, comboError, bloodFx, wlinkIndex } from '/shared/engine/fight.mjs';
import { onceOf } from '/shared/engine/duel.mjs';
import { COLOR_SHORT } from '/shared/data/rules-data.mjs';
import { sfx } from './sound.js';
import { openViewer, undoButton, undoClick, openMonsterCard } from './hud.js';
import { renderPrompt } from './prompt.js';
import { schoolInfoHtml } from './character-info.js';
import { fbar, fartHtml, lifeMaxOf, armMax } from './fightbars.js';

export function fightStarted() { S.ui.combo = []; S.ui.mpay = []; S.ui.blood = null; S.ui.wlink = null; S.ui.mutOff = []; S.ui.mut8 = 'dmg'; S.ui.turnMark = null; S.ui.watchFight = false; }
/** «Чародеи»: indices of the combo cards whose additional effect is paid with energy. */
const payOf = () => (S.ui.mpay || []).filter(i => i < (S.ui.combo || []).length && CARDS[S.ui.combo[i]] && CARDS[S.ui.combo[i]].extra);
/** The index of the free «Пурга» card in the chosen combo (null — none): the printed effect
 *  only lets the last card break the chain; the enhanced recipe (the alternative balance,
 *  `blizzardAny`) lets any one card do it — the first non-linking transition that is not
 *  covered by «Старшая Кровь» or the Цири trophy. */
function comboFreeAt(f, combo, blood, wlink) {
    if (!f || !f.cur || !f.cur.blizzard || combo.length < 2) return null;
    if (f.cur.blizzardAny) {
        for (let i = combo.length - 1; i >= 1; i--) {
            if (i === blood || i === wlink) continue;
            if (linkIndex(CARDS[combo[i - 1]], CARDS[combo[i]]) < 0) return i;
        }
        return null;
    }
    const n = combo.length;
    return linkIndex(CARDS[combo[n - 2]], CARDS[combo[n - 1]]) < 0 ? n - 1 : null;
}
/** Can `id` follow `prev` in a mage's combo: a printed link, or a link of any colour (printed or bought). */
const mageJoins = (prev, id, i) => linkIndex(prev, CARDS[id]) >= 0 || !!prev.fx.anyLink || !!(prev.extra && prev.extra.fx.anyLink)
    || (prev.special === 'philLink' && ['cat', 'owl'].includes(S.view.fight && S.view.fight.once && S.view.fight.once.philForm));   // «Трансформация»
/** Short text of a mage effect (fx of a card, its extra or a link). */
export function mageFxText(f) {
    const p = [];
    if (f.dmg) p.push(`урон ${f.dmg}`);
    if (f.dmgE) p.push('урон = энергия');
    if (f.barrier) p.push(`барьер ${f.barrier}`);
    if (f.barrierE) p.push('барьер = энергия');
    if (f.energy) p.push(`энергия +${f.energy}`);
    if (f.draw) p.push(`добор ${f.draw > 0 ? '+' : ''}${f.draw}`);
    if (f.drawE) p.push('добор + энергия');
    if (f.top) p.push('верхняя карта сброса');
    if (f.anyDiscard) p.push('любая карта из сброса');
    if (f.ret) p.push('эта карта вернётся в руку');
    if (f.anyLink) p.push('связь любого цвета');
    return p.join(', ') || 'нет эффекта';
}
/** Witcher fight: the seat shown in the bottom panel (you, when you take part) — set by renderFight. */
let focusSeat = null;
/** Трофей Цири in the combo builder: null, 'armed' or the index of the card it joins. */
const wlinkAt = () => (typeof S.ui.wlink === 'number' && S.ui.wlink < (S.ui.combo || []).length) ? S.ui.wlink : null;
/** Mutagen choices of the combo builder: switched-off mutagens and the MUT-08 effect. */
const mutOpts = () => ({ mutOff: S.ui.mutOff || [], mut8: S.ui.mut8 || 'dmg' });
/** Цири's «Старшая Кровь» in the combo builder: null (off), 'armed' (the next card joins with any
 *  colour) or the index of the card joined by the blood link. */
const bloodAt = () => (typeof S.ui.blood === 'number' && S.ui.blood < (S.ui.combo || []).length) ? S.ui.blood : null;

/** My result window is on the screen: the fight is decided (its consequences — the exhaustion after a
 *  trophy — are asked while `view.fight` is still there), and no newer fight has started. */
export function fightResultOpen(v) { return !!S.ui.fightResult && !(v && v.fight && !v.fight.over); }
/** «Продолжить»: the choices that waited behind the result window come up at once. */
function closeResult() {
    S.ui.fightResult = null;
    renderFight();
    renderPrompt();
}

/** Мой ли это бой: я в нём дерусь (в дуэли — любой из двоих), а не смотрю со стороны. */
export function fightMine(f) { return !!f && (f.seat === S.you || f.att === S.you || f.def === S.you); }

/** Строка плашки о чужом бое: кто дерётся, сколько жизней у монстра, чей ход. */
function peekRow(v, f) {
    const duel = f.kind === 'duel';
    const slot = f.slot != null ? (v.slots || [])[f.slot] : null;
    const monId = f.mon || (slot && slot.mon);
    const mon = !duel && monId ? MONSTER[monId] : null;
    const name = (seat) => (v.players[seat] ? v.players[seat].name : '?');
    const fighter = f.seat != null ? name(f.seat) : '';
    const who = duel ? `${name(f.att)} против ${name(f.def)}` : mon ? `${mon.name}${fighter ? ' — ' + fighter : ''}` : 'Монстр';
    const turn = f.stage === 'witcher' ? `Ходит ${fighter || 'ведьмак'}` : f.stage === 'monster' ? 'Ходит монстр' : 'Ход готовится';
    const hp = mon && f.lifeCount != null ? `Здоровье ${f.lifeCount} из ${Math.max(f.monLifeMax || mon.life, f.lifeCount)}` : '';
    return { who, turn, hp, art: mon ? artCss(monId, '#5a2a2a', 'skull') : '' };
}

/**
 * Чужой бой не закрывает стол: о нём говорит маленькая плашка сверху — кто дерётся, сколько у
 * монстра жизней и чей ход. Если сервер отдал мне состояние этого боя, плашку можно нажать и
 * посмотреть бой целиком (в нём есть «К столу»); сводку чужого боя без состояния не открыть.
 */
function renderFightPeek(v, full) {
    const el = $('fightpeek');
    if (!el) return;
    const others = v ? (v.fights || []).filter(x => !(x.seat === S.you || x.att === S.you || x.def === S.you)) : [];
    if (!v || (!full && !others.length)) {
        el.classList.add('hidden'); el.innerHTML = '';
        el.onclick = null; el.removeAttribute('data-tip'); el.style.cursor = '';
        return;
    }
    const one = full || others[0];
    const row = peekRow(v, one);
    const more = !full && others.length > 1 ? `<span class="pk-more">ещё ${others.length - 1}</span>` : '';
    const open = full ? `<span class="pk-open">${btn({ label: 'Смотреть бой', small: true, data: 'data-watch="1"' })}</span>` : '';
    el.innerHTML = `<span class="pk-badge">Идёт бой</span>${row.art ? `<span class="pk-art" style="background-image:${row.art}"></span>` : ''}<span class="pk-who">${esc(row.who)}</span>${row.hp ? `<span class="pk-hp">${row.hp}</span>` : ''}<span class="pk-turn">${esc(row.turn)}</span>${more}${open}`;
    el.classList.remove('hidden');
    if (!full) { el.onclick = null; el.style.cursor = 'default'; return; }
    el.style.cursor = 'pointer';
    el.setAttribute('data-tip', 'Открыть бой другого игрока — стол при этом остаётся');
    const go = () => { S.ui.watchFight = true; renderFight(); };
    el.onclick = go;
    const b = el.querySelector('[data-watch]');
    if (b) b.onclick = (e) => { e.stopPropagation(); go(); };
}

export function renderFight() {
    const v = S.view, el = $('fight');
    const f = v && v.fight;
    if (S.ui.fightResult && !fightResultOpen(v)) S.ui.fightResult = null; // a new fight took the table
    const res = S.ui.fightResult;
    // A fight of another player is their business: it must not take the whole screen away from my own
    // turn. The table stays as it is, the fight waits behind a small bar at the top.
    const foreign = !!f && !fightMine(f);
    if (!foreign) S.ui.watchFight = false;
    if (!f && !res) {
        el.classList.add('hidden'); document.body.classList.remove('in-fight');
        renderFightPeek(v, null);
        S.ui.watchFight = false;
        return;
    }
    if (foreign && !S.ui.watchFight) {
        el.classList.add('hidden'); document.body.classList.remove('in-fight');
        el.innerHTML = '';
        renderFightPeek(v, f);
        return;
    }
    el.classList.remove('hidden');
    renderFightPeek(null, null);
    document.body.classList.toggle('in-fight', !!f && !res);
    el.classList.toggle('mon-attack', !!f && f.turn === 'monster' && f.kind !== 'duel');
    el.classList.toggle('vuln', !!(f && f.vuln));
    el.classList.toggle('my-stage', !!(f && f.stage === 'witcher' && f.seat === S.you && !v.prompt));
    if (res) { renderResult(el, res); return; }
    S.ui.fightSnap = { mon: f.mon, seat: f.seat };
    const duel = f.kind === 'duel';
    // Witcher fight: a participant always renders itself; the panels are laid out by role —
    // attacker on the left, defender/monster on the right (see the grid columns below).
    const focus = focusSeat = duel && (S.you === f.att || S.you === f.def) ? S.you : f.seat;
    const fighter = v.players[focus];
    const mine = f.seat === S.you;
    const p = focus === S.you ? me() : null;
    // My live combo draft goes to the table (the other players see it being built).
    syncDraft(p && f.stage === 'witcher' && f.seat === S.you && !f.over ? (S.ui.combo || []) : []);
    const m = duel ? null : MONSTER[f.mon];
    const opp = duel ? v.players[focus === f.att ? f.def : f.att] : null;
    const myStage = mine && f.stage === 'witcher' && !v.prompt;
    const o = S.options && S.options.fight;
    const combo = S.ui.combo = (S.ui.combo || []).filter(id => p && p.hand.includes(id));
    const mage = isMage(fighter);
    const pay = S.ui.mpay = payOf();
    const bOpt = o ? o.blood : undefined;               // undefined: not Цири; null: available; string: why not
    if (bOpt !== null && S.ui.blood === 'armed') S.ui.blood = null;
    if (typeof S.ui.blood === 'number' && S.ui.blood >= combo.length) S.ui.blood = null;
    const blood = bloodAt();
    const armed = S.ui.blood === 'armed';
    const wOpt = o ? o.wlink : undefined;               // трофей Цири: undefined — нет, null — доступен
    if (wOpt !== null && S.ui.wlink === 'armed') S.ui.wlink = null;
    if (typeof S.ui.wlink === 'number' && S.ui.wlink >= combo.length) S.ui.wlink = null;
    const wlink = wlinkAt();
    const wArmed = S.ui.wlink === 'armed' && combo.length > 0 && CARDS[combo[combo.length - 1]].links.length > 0;
    const freeAt = comboFreeAt(f, combo, blood, wlink);
    const free = freeAt != null;
    const tot = p && mine && combo.length ? comboTotals(v, p, combo, { free, freeAt, blood, wlink, pay, ...mutOpts() }) : null;
    const drawBase = p ? (f.cur && f.cur.combatZero ? 0 : v.balance === 'alt' ? p.level : SKILL_VALUE[Math.max(0, p.skills.combat || 0)]) : 0;
    const drawRules = (f.cur && f.cur.r) || {};
    let nextDraw = Math.max(0, drawBase + (tot ? tot.draw : 0) + ((f.cur && f.cur.drawMod) || 0));
    if (tot && tot.fixedDraw != null) nextDraw = tot.fixedDraw;
    if (drawRules.drawFixed != null) nextDraw = drawRules.drawFixed;
    if (drawRules.drawCap != null) nextDraw = Math.min(nextDraw, drawRules.drawCap);
    const cErr = p && mine ? comboError(v, p, combo, { free, freeAt, blood, wlink, pay }) : 'Не ваш ход';

    const last = f.lastAttack ? `<div class="lastatk"><span>${f.lastAttack.type === 'special' ? 'Особая атака' : 'Последняя атака'}</span>${f.lastAttack.type === 'special' ? specialCard(f.lastAttack.id, f.mon) : attackCard(f.lastAttack.id, f.lastAttack.type)}</div>` : '';
    // The other witcher's fight turn (or a spectator watching it): its live combo takes the
    // center — cards, damage, shield — instead of a bare "сражается" caption.
    const oppTurn = duel && !mine;
    const oppCombo = oppTurn && f.cur && f.cur.combo && f.cur.combo.length ? f.cur.combo : null;
    const oppDraft = oppTurn && !oppCombo && f.draft && f.draft.length ? f.draft : null;
    // The previous combo as one compact line (the cards themselves are in the log and discard).

    const comboHtml = (oppCombo || oppDraft) ? (oppCombo || oppDraft).map((id, i) => (i ? '<span class="arrow">›</span>' : '') + actionCard(id, { order: i + 1 })).join('')
        + (oppCombo ? `<span class="fx dmg">${icon('sword')}<b>${f.cur.dmgDealt || 0}</b></span>` : '')
        + (oppCombo && f.cur.shieldGain ? `<span class="fx shield">${icon('shield')}<b>+${f.cur.shieldGain}</b></span>` : '')
        : combo.length ? combo.map((id, i) => {
        const prev = i > 0 ? CARDS[combo[i - 1]] : null;
        const arrow = !i ? '' : i === wlink ? `<span class="arrow blood" data-tip="Трофей Цири: связь считается ${esc(COLOR_SHORT[CARDS[id].color])}">${icon('trophy')}</span>` : i === blood ? `<span class="arrow blood" data-tip="Старшая Кровь: ${esc(COLOR_SHORT[CARDS[id].color])} связь">${icon('spec')}</span>` : '<span class="arrow">›</span>';
        const card = actionCard(id, { order: i + 1, cls: 'pick', linkHi: i < combo.length - 1 && i + 1 !== blood ? (i + 1 === wlink ? wlinkIndex(CARDS[id]) : linkIndex(CARDS[id], CARDS[combo[i + 1]])) : null });
        // «Чародеи»: the additional effect of the card — paid with energy when switched on.
        const ex = mage && CARDS[id].extra;
        const payBtn = ex ? `<button class="paytog ${pay.includes(i) ? 'on' : ''}" data-pay="${i}" data-tip="${esc(`Доп. эффект за ${ex.all ? `всю энергию (не меньше ${ex.cost})` : `${ex.cost} энергии`}: ${mageFxText(ex.fx)}. Клик — включить/выключить.`)}">${pay.includes(i) ? '✓ Оплачено' : 'Включить эффект'}: ${esc(mageFxText(ex.fx))} · ${ex.all ? `вся энергия (≥${ex.cost})` : `−${ex.cost} эн.`}</button>` : '';
        return arrow + (ex ? `<div class="paycard">${card}${payBtn}</div>` : card);
    }).join('') : oppTurn ? `<span class="empty">${f.stage === 'witcher' ? `${esc(v.players[f.seat].name)} собирает комбинацию…` : 'Ход готовится…'}</span>` : (v.prompt && v.prompt.kind === 'cards' && v.prompt.ui === 'hand' && !v.prompt.foreign && v.prompt.seat === S.you ? `<span class="empty">${esc(v.prompt.text || v.prompt.title || '')}</span>` : '');

    const fbtns = [];
    if (myStage && o) {
        for (const e of o.elixirs) fbtns.push(btn({ label: `${esc(potionName(v, p, e.id))}`, icon: icon('elixir', 'c-forest'), why: e.err, data: `data-el="${esc(e.id)}"`, small: true }).replace('<button', `<button data-tip="${esc(potionTip(p, e.id))}"`));
        for (const e of o.vulnElixir || []) { const po = POTION[e.id.split('#')[0]]; fbtns.push(btn({ label: `${esc(po.name)} → верхняя карта сброса`, why: e.err, data: `data-vel="${esc(e.id)}"`, small: true }).replace('<button', `<button data-tip="Уязвимость: сбросьте неиспользованный эликсир, чтобы взять верхнюю карту своего сброса (считается в лимит алхимии)"`)); }
        for (const b of o.bombs || []) { const bd = bombOf(b.id); fbtns.push(btn({ label: `Бомба: ${esc(bd.name)}`, icon: icon('bomb', 'c-bomb'), why: b.err, data: `data-bomb="${esc(b.id)}"`, small: true }).replace('<button', `<button data-tip="${esc(bd.text)}"`)); }
        const sc = SCHOOLS[p.school];
        for (const a of o.vulnActs || []) fbtns.push(btn({ label: esc(a.label), why: a.err, data: `data-vact="${a.i}"`, small: true }).replace('<button', `<button data-tip="${esc(a.text)}"`));
        if ((p.school === 'cat' && !altOn(v)) || p.school === 'griffin' || p.school === 'manticore' || (isMage(p) && p.school !== 'otar')) fbtns.push(btn({ label: `Специализация: ${esc(sc.spec)}`, icon: icon('spec'), why: o.spec, data: 'data-spec="1"', small: true }).replace('<button', `<button data-tip="Нажмите, чтобы использовать особенность ${esc(sc.spec)}. Подробное описание — по кнопке ? рядом с именем персонажа."`));
        if (bOpt !== undefined) {
            const bf = bloodFx(p);
            const fxTxt = `${bf.dmg ? `урон ${bf.dmg}, ` : ''}${bf.draw >= 0 ? '+' : ''}${bf.draw} карт(а) в конце хода`;
            const label = blood != null ? 'Старшая Кровь: в комбинации' : armed ? 'Старшая Кровь: выберите карту' : 'Старшая Кровь';
            fbtns.push(btn({ label, icon: icon('spec'), why: blood != null ? null : bOpt, data: 'data-blood="1"', small: true, primary: armed || blood != null })
                .replace('<button', `<button data-tip="${esc(`Раз за битву: следующая карта комбинации соединяется связью любого цвета (${fxTxt}). Повторный клик — отменить.`)}"`));
        }
        if (wOpt !== undefined) {
            const label = wlink != null ? 'Трофей Цири: в комбинации' : S.ui.wlink === 'armed' ? 'Трофей Цири: выберите карту' : 'Трофей Цири: связь любого цвета';
            fbtns.push(btn({ label, icon: icon('trophy'), why: wlink != null ? null : wOpt, data: 'data-wlink="1"', small: true, primary: S.ui.wlink != null })
                .replace('<button', `<button data-tip="${esc('Раз за битву: одна связь последней карты комбинации считается цветом следующей карты (эффект связи — напечатанный). Повторный клик — отменить.')}"`));
        }
        for (const a of o.active) fbtns.push(btn({ label: esc(a.label), icon: icon(a.key.startsWith('CONT') ? 'combat' : 'trophy'), why: a.err, data: `data-act="${esc(a.key)}"`, small: true }));
    }

    // Hand cards are big (readable without zoom); when they do not fit they overlap like a fan.
    // The card size mirrors .card.action.huge in style.css: @media (max-height: 900px), (max-width: 1300px).
    const handN = p ? p.hand.filter(id => !combo.includes(id)).length : 0;
    const handW = window.innerWidth <= 900 ? 82 : 110;
    const overlap = handN > 1 ? Math.max(0, (handN * (handW + 8) - handRoom()) / (handN - 1)) : 0;
    // A hand-pick prompt during a fight (e.g. the deck is empty and the monster's attack must
    // remove a card from the hand): the prompt's slim bar confirms, but the cards themselves
    // are picked right here — without this branch every hand card rendered as inactive.
    const handPrompt = v.prompt && v.prompt.kind === 'cards' && v.prompt.ui === 'hand' && !v.prompt.foreign && v.prompt.seat === S.you ? v.prompt : null;
    const hand = p ? p.hand.map((id, i) => {
        if (combo.includes(id)) return '';
        let ok = myStage;
        let why = '';
        if (handPrompt) {
            ok = handPrompt.ids.includes(id);
            why = ok ? '' : 'Карта не подходит для этого выбора';
        }
        // A hand-pick for a discard (damage in a duel) is not a combo: the turn order does not apply.
        if (ok && combo.length && !handPrompt) {
            const lastC = CARDS[combo[combo.length - 1]];
            // «Пурга»: the printed effect frees the last card only; the enhanced recipe frees
            // one slot anywhere — allowed while that slot is still unused.
            const blizFreeOk = !!(f.cur && f.cur.blizzard) && freeAt == null;
            if (linkIndex(lastC, CARDS[id]) < 0 && !(mage && mageJoins(lastC, id)) && !blizFreeOk && !armed && !wArmed) { ok = false; why = bOpt === null ? 'Не соединяется с последней картой (можно через «Старшую Кровь»)' : 'Не соединяется с последней картой'; }
            if (f.cur && f.cur.onlyOne) { ok = false; why = 'Только 1 карта'; }
        }
        if (!mine && duel && !handPrompt) { ok = false; why = 'Сейчас ход противника'; }
        if (ok && !handPrompt) { const re = restrictError(f, p, [...combo, id]); if (re) { ok = false; why = re; } }
        if (ok && !combo.length && f.cur && f.cur.forcedFirst && p.hand.includes(f.cur.forcedFirst) && id !== f.cur.forcedFirst) { ok = false; why = 'Первой должна быть «' + CARDS[f.cur.forcedFirst].name + '»'; }
        return `<div class="hslot" style="margin-right:${-overlap}px" ${why ? `data-tip="${esc(why)}"` : ''}>${actionCard(id, { cls: (ok ? 'pick can' : 'no') + ' huge', sel: handPrompt ? S.ui.sel.includes(id) : false })}<kbd>${i + 1}</kbd></div>`;
    }).join('') : `<span style="color:var(--dim)">Рука ${esc(fighter.name)}: ${fighter.handCount} карт</span>`;

    const ps = fighter;
    // Attacker on the left, the defender/monster on the right (in a duel by the att/def roles,
    // in a monster fight the witcher is the one attacking).
    // Me in the left corner, the opponent or the monster in the right corner.
    const monCol = 3;
    const meCol = 1;
    const topBadges = `
        <span class="turnbadge ${f.stage === 'witcher' && (!duel || mine) ? 'me' : ''}">${duel ? `Ходит ${esc(v.players[f.seat].name)} · ход ${Math.max(1, f.wTurns)}` : f.stage === 'witcher' ? `Ход ${isMage(v.players[f.seat]) ? 'чародея' : 'ведьмака'} ${Math.max(1, f.wTurns)}` : 'Ход монстра'}</span>
        ${duel && (f.bets || []).length ? `<span class="turnbadge" data-tip="Ставки игроков, не участвующих в битве">${icon('coin')} ставки: ${f.bets.map(b => `${esc(v.players[b.seat].name)} → ${esc(v.players[b.on === 'att' ? f.att : f.def].name)}`).join(', ')}</span>` : ''}
        ${f.track ? `<span class="turnbadge" data-tip="У вас есть жетон следа этого монстра (он даёт трофеи и уязвимости, но не первый ход)">${traceToken(f.terrain)} жетон следа</span>` : ''}
        ${!f.wTurns && !(f.vt && f.vt.first) ? `<span class="turnbadge" data-tip="Порядок боя: сначала атака монстра, затем ваша комбинация. Щиты из комбинации работают против следующей атаки">${icon('strike')} монстр бьёт первым</span>` : ''}
        ${!f.wTurns && f.vt && f.vt.first ? `<span class="turnbadge" data-tip="Уязвимость: вы первым делаете ход в битве — комбинация до первой атаки монстра">${icon('shield')} вы ходите первым (уязвимость)</span>` : ''}
        ${f.legend ? `<span class="turnbadge" data-tip="Урон за каждый ход битвы игрока снижается на уровень брони (памятка «Легендарной охоты», по шкале трофеев)">${icon('shield')} броня ${f.armorBase}${f.cur && f.turn === 'witcher' && f.cur.armor !== f.armorBase ? ` (в этом ходу ${f.cur.armor})` : ''}</span>` : ''}
        <span class="turnbadge" data-tip="Лимит по навыку алхимии">${(trailOn(v, 'bombs') ? elixirCategory(v, p) + ' и бомбы' : elixirCategory(v, p))}: ${f.elixirsUsed}</span>
        ${f.noAbility ? '<span class="turnbadge">Чёртов гриб: способность монстра не действует</span>' : ''}${f.moonDust ? '<span class="turnbadge">Лунная пыль: тип следующей атаки можно сменить</span>' : ''}
    `;
    const myLife = ps.deckCount + ps.handCount;
    const gainMe = mine && tot ? (mage ? (tot.energyEnd || 0) - (tot.energyStart || 0) : (tot.shield || 0)) : 0;
    const hitMon = mine && tot && !duel ? tot.dmg : 0;
    const hitOpp = mine && tot && duel && opp ? (isMage(opp) ? tot.dmg : Math.max(0, tot.dmg - (opp.shield || 0))) : 0;
    el.innerHTML = `
    ${foreign ? '<button type="button" class="fback" id="fBack" data-tip="Вернуться к столу — бой не ваш, он продолжится без вас">← К столу</button>' : ''}
    ${duel ? oppPanel(v, f, opp, monCol, hitOpp) : `<div class="mon" style="grid-column:${monCol};grid-row:2">
        <div id="fMonCard" class="fart fart-mon" role="button" tabindex="0" aria-label="Открыть подробную карту монстра" style="background-image:${artCss(f.mon, '#5a2a2a', 'skull')}"><span class="fart-name">${esc(m.name)}</span></div>
        ${fbar({ kind: 'hp', cur: f.lifeCount, max: Math.max(f.monLifeMax || m.life, f.lifeCount), dmg: hitMon, label: 'Здоровье' })}
        ${m.ability ? `<div class="fability${f.noAbility ? ' off' : ''}"><b>Способность</b>${esc(monsterText(m.ability, isMage(fighter)))}</div>` : ''}
    </div>`}
    <div class="center">
        <div class="crow">${last}<div class="combo${oppCombo ? ' opp' : ''}" id="fCombo">${comboHtml}</div></div>
        ${myStage ? `<div style="display:flex;gap:8px">${btn({ id: 'fPlay', label: combo.length ? `Разыграть (${combo.length})` : (!p.hand.length ? 'Пропустить (рука пуста)' : !cErr ? 'Пропустить (нет разрешённых карт)' : 'Разыграть'), primary: true, why: cErr, key: 'Enter' })}${combo.length ? btn({ id: 'fClear', label: 'Сбросить выбор', key: 'Backspace' }) : ''}</div>` : ''}
    </div>
    <div class="me" style="grid-column:${meCol};grid-row:2">
        <div class="fchar-head"><span>${esc(ps.name)} · ${esc(SCHOOLS[ps.school].name)}</span><button type="button" class="pl-info" data-fschool="1" aria-label="Подробности о персонаже ${esc(ps.name)}" data-tip="Способность и развитие персонажа">?</button>${undoButton('fUndo', 'Откатить ход')}</div>
        <div class="fbars">${fbar({ kind: mage ? 'en' : 'arm', cur: ps.shield, max: armMax(v, ps), gain: gainMe, label: mage ? 'Энергия' : 'Броня' })}${fbar({ kind: 'hp', cur: myLife, max: lifeMaxOf(f, ps.seat, myLife), barrier: mage ? ps.barrier || 0 : 0, label: 'Здоровье' })}</div>
        ${fartHtml({ id: 'fWit', cls: 'fart-me', school: ps.school, color: SCHOOLS[ps.school].color, name: ps.name })}
        <div class="fdraw next-draw-stat" data-tip="Сколько карт возьмёте в конце вашего хода битвы: с учётом комбинации, ограничений и уровня">Возьмёте в конце хода: <b>${nextDraw}</b></div>
        <div class="fbadges">${topBadges}</div>
        <div class="fbtns${fbtns.length > 3 ? ' two' : ''}">${fbtns.join('')}</div>
        ${mutagensHtml(ps, duel ? { ...f, once: onceOf(f, ps.seat) } : f, tot, mine)}
    </div>
    <div class="fhand">${hand}</div>`;

    fitFighter(el.querySelector('.me'));
    const undo = $('fUndo'); if (undo) undo.onclick = undoClick;
    const back = $('fBack');
    if (back) back.onclick = () => { S.ui.watchFight = false; renderFight(); };
    for (const b of el.querySelectorAll('[data-fschool]')) b.onclick = (e) => {
        e.stopPropagation();
        openViewer(`${ps.name} — ${SCHOOLS[ps.school].school}`, schoolInfoHtml(ps.school, { skills: ps.skills, level: ps.level, balance: v.balance || 'classic' }));
    };
    const monCard = el.querySelector('#fMonCard');
    if (monCard && !duel) {
        // The global table's monster window (the same viewer), not a fight-only card pair.
        const showMonster = () => {
            if (f.legend) { openMonsterCard('legend'); return; }
            if (f.mon === 'DAGON') { openMonsterCard('dagon'); return; }
            if (f.slot != null && v.slots && v.slots[f.slot] && v.slots[f.slot].mon) { openMonsterCard('regular', f.slot); return; }
            // Memory and Skellige-hunt monsters live outside the continent slots (their
            // fight carries no vulnerability tokens); the same viewer shows them statically.
            // «joker» (the Dagon location) is not a continent terrain.
            const ter = f.terrain && f.terrain !== 'joker' ? f.terrain : null;
            openViewer(`${m.name} — подробная карта`, monsterDetails(f.mon, { owner: p, terrain: ter }) || monsterCard(f.mon, { big: true, trophy: true, owner: p }), 'monster-viewer');
        };
        monCard.onclick = showMonster;
        monCard.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showMonster(); } };
    }
    for (const c of el.querySelectorAll('.fhand .card.pick')) c.onclick = () => {
        // The Cat's mulligan: the card is returned at once on click (no confirm button).
        if (handPrompt && handPrompt.instant && handPrompt.ids.includes(c.dataset.id)) {
            sfx('card');
            cmd({ t: 'answer', ids: [c.dataset.id] }, handPrompt.title);
            return;
        }
        if (handPrompt && handPrompt.ids.includes(c.dataset.id)) {
            const sel = S.ui.sel;
            if (sel.includes(c.dataset.id)) sel.splice(sel.indexOf(c.dataset.id), 1);
            else { sel.push(c.dataset.id); if (sel.length > handPrompt.max) sel.shift(); }
            sfx('card');
            renderFight();
            renderPrompt();
            return;
        }
        addCard(c.dataset.id);
    };
    if (!oppCombo) for (const c of el.querySelectorAll('#fCombo .card')) c.onclick = () => { const i = S.ui.combo.indexOf(c.dataset.id); S.ui.combo = S.ui.combo.slice(0, i); S.ui.mpay = (S.ui.mpay || []).filter(x => x < i); if (typeof S.ui.blood === 'number' && S.ui.blood >= i) S.ui.blood = null; if (typeof S.ui.wlink === 'number' && S.ui.wlink >= i) S.ui.wlink = null; sfx('card'); renderFight(); };
    for (const b of el.querySelectorAll('[data-blood]')) b.onclick = () => { toggleBlood(); };
    for (const b of el.querySelectorAll('[data-wlink]')) b.onclick = () => { toggleWlink(); };
    for (const b of el.querySelectorAll('[data-el]')) b.onclick = () => { sfx('elixir'); cmd({ t: 'elixir', id: b.dataset.el }, 'эликсир'); };
    for (const b of el.querySelectorAll('[data-vact]')) b.onclick = () => { sfx('card'); cmd({ t: 'vulnAct', i: Number(b.dataset.vact) }, 'уязвимость'); };
    for (const b of el.querySelectorAll('[data-pay]')) b.onclick = (e) => { e.stopPropagation(); const i = Number(b.dataset.pay); const cur = new Set(S.ui.mpay || []); if (cur.has(i)) cur.delete(i); else cur.add(i); S.ui.mpay = [...cur]; sfx('card'); renderFight(); };
    for (const b of el.querySelectorAll('[data-vel]')) b.onclick = () => { sfx('elixir'); cmd({ t: 'vulnElixir', id: b.dataset.vel }, 'уязвимость'); };
    for (const b of el.querySelectorAll('[data-bomb]')) b.onclick = () => { sfx('hit'); cmd({ t: 'bomb', id: b.dataset.bomb }, 'бомба'); };
    for (const c of el.querySelectorAll('.fmuts [data-mut]')) c.onclick = () => toggleMut(c.dataset.mut, tot);
    for (const b of el.querySelectorAll('[data-spec]')) b.onclick = () => cmd({ t: 'spec' }, 'специализация');
    for (const b of el.querySelectorAll('[data-act]')) b.onclick = () => cmd({ t: 'active', key: b.dataset.act }, 'трофей');
    const play = $('fPlay'); if (play) play.onclick = () => playCombo();
    const clr = $('fClear'); if (clr) clr.onclick = () => { S.ui.combo = []; S.ui.mpay = []; S.ui.blood = null; S.ui.wlink = null; renderFight(); };
}

/** Width left for the hand between the two fighters (style.css: the columns of #fight). */
function handRoom() {
    const w = window.innerWidth;
    if (w <= 900) return w - 40;
    const side = (min, vw, max) => Math.max(min, Math.min(w * vw, max));
    return w - side(250, .2, 330) - side(270, .24, 460) - 60;
}
/** My column shows everything at once, without scrolling: the portrait gives way first (CSS), and
 *  when even that is not enough — many potions, mutagens, a low window — the column is scaled down. */
function fitFighter(me) {
    if (!me) return;
    me.style.zoom = '';
    for (let z = .95; me.scrollHeight > me.clientHeight + 1 && z >= .5; z -= .05) me.style.zoom = z;
}

/** Witcher fight: the opponent panel — school, shield, deck, hand, elixirs and witcher trophies.
 *  On its fight turn a proper turn panel joins it: potions, bombs, specialization, mutagens and
 *  the feed of what it actually did this turn — not just chat lines. */
function oppPanel(v, f, q, col, dmg = 0) {
    const sc = SCHOOLS[q.school];
    const onTurn = f.seat === q.seat;
    const tro = q.trophies.filter(t => t.kind === 'witcher').map(t => `<span class="turnbadge">${esc(trophyLabel(t))}</span>`).join('');
    let turn = '';
    if (onTurn) {
        const chips = [];
        for (const id of f.usedElixirs || []) { const nm = potionName(v, q, id); chips.push(`<span class="turnbadge" data-tip="${esc(nm)}">${icon('elixir', 'c-forest')} ${esc(nm)}</span>`); }
        for (const id of f.usedBombs || []) chips.push(`<span class="turnbadge" data-tip="${esc(bombOf(id).text)}">${icon('bomb', 'c-bomb')} ${esc(bombOf(id).name)}</span>`);
        if (f.once && f.once.spec) chips.push(`<span class="turnbadge">${icon('spec')} Специализация</span>`);
        if (f.once && f.once.wCiri) chips.push(`<span class="turnbadge">${icon('trophy')} Трофей Цири</span>`);
        for (const mid of q.mutagens || []) if (f.once && f.once['m' + mid]) chips.push(`<span class="turnbadge">${icon('elixir')} ${esc(mutagenName(v, q, mid))}</span>`);
        const markIdx = Number.isSafeInteger(S.ui.turnMark) ? (v.log || []).findIndex(l => l.i === S.ui.turnMark) : -1;
        const feed = (v.log || []).slice(markIdx >= 0 ? markIdx + 1 : 0).slice(-8);
        turn = `<div class="oturn panel"><div class="ttl">Ход: ${esc(q.name)}</div>${chips.length ? `<div class="chips">${chips.join('')}</div>` : ''}<div class="feed">${feed.map(l => `<div>${esc(l.t)}</div>`).join('') || '<div>…</div>'}</div></div>`;
    }
    const cur = q.deckCount + q.handCount;
    // Cards the opponent draws at the end of its next turn: the base of its combat skill.
    const draw = q.skills ? (v.balance === 'alt' ? q.level : SKILL_VALUE[Math.max(0, q.skills.combat || 0)]) : '?';
    return `<div class="mon duel" style="grid-column:${col};grid-row:2">
        <div class="fdraw" data-tip="Сколько карт возьмёт в конце своего следующего хода битвы (по навыку сражения)">Возьмёт в следующем ходу: <b>${draw}</b></div>
        ${fartHtml({ id: 'fMonCard', cls: 'fart-opp', school: q.school, color: sc.color, name: q.name, sub: onTurn ? 'ходит' : '' })}
        ${fbar({ kind: 'hp', cur, max: lifeMaxOf(f, q.seat, cur), dmg, barrier: isMage(q) ? q.barrier || 0 : 0, label: 'Здоровье' })}
        ${fbar({ kind: isMage(q) ? 'en' : 'arm', cur: q.shield, max: armMax(v, q), label: isMage(q) ? 'Энергия' : 'Броня' })}
        <div class="opp-items">${q.elixirs.map(id => elixirCard(id, { owner: q })).join('')}${(q.bombs || []).map(id => bombCard(id)).join('')}</div>
        ${tro ? `<div class="opp-tro">${tro}</div>` : ''}
        ${turn}
    </div>`;
}

/** Mutagens of the fighter: used ones greyed, the ones the current combo triggers glow; a click
 *  switches a triggered mutagen off (or, for MUT-08, between «урон 1» and «+2 карты»). */
function mutagensHtml(ps, f, tot, mine) {
    const list = ps.mutagens || [];
    if (!list.length) return '';
    const st = Object.fromEntries(((tot && tot.muts) || []).map(m => [m.id, m]));
    const cards = list.map(id => {
        const used = !!f.once['m' + id];
        const m = st[id];
        const cls = used ? 'used' : m && m.on ? 'on' : m && m.ok ? 'off' : '';
        const cap = used ? 'использован' : m && m.on ? (id === 'MUT-08' ? (S.ui.mut8 === 'draw' ? 'сработает: +2 карты' : 'сработает: урон 1') : 'сработает') : m && m.ok ? 'выключен' : MUTAGEN[id].when === 'end' ? 'в конце хода' : 'условие не выполнено';
        return `<div class="fmut ${cls}" ${mine && m && m.ok ? `data-mut="${id}"` : ''}>${mutagenCard(id, { cls: 'small', used, owner: ps })}<small>${cap}</small></div>`;
    }).join('');
    return `<div class="fmuts panel"><div class="ttl">${esc(mutagenCategory(S.view, ps))} — раз за битву</div><div class="row2">${cards}</div></div>`;
}
function toggleMut(id, tot) {
    const off = S.ui.mutOff = S.ui.mutOff || [];
    if (id === 'MUT-08' && !off.includes(id)) {
        if ((S.ui.mut8 || 'dmg') === 'dmg') S.ui.mut8 = 'draw'; else { S.ui.mut8 = 'dmg'; off.push(id); }
    } else if (off.includes(id)) off.splice(off.indexOf(id), 1);
    else off.push(id);
    sfx('card');
    renderFight();
}
function toggleBlood() {
    const o = S.options && S.options.fight;
    if (S.ui.blood != null) { S.ui.blood = null; renderFight(); return; }
    if (!o || o.blood !== null) { if (o && o.blood) toast(o.blood); return; }
    S.ui.blood = 'armed';
    sfx('card');
    renderFight();
}
function toggleWlink() {
    const o = S.options && S.options.fight;
    if (S.ui.wlink != null) { S.ui.wlink = null; renderFight(); return; }
    if (!o || o.wlink !== null) { if (o && o.wlink) toast(o.wlink); return; }
    S.ui.wlink = 'armed';
    sfx('card');
    renderFight();
}
let lastDraft = '';
/** Sends the combo being built to the server when it changes (a draft: no rule, no log). */
function syncDraft(ids) {
    const key = JSON.stringify(ids);
    if (key === lastDraft) return;
    lastDraft = key;
    cmd({ t: 'draft', ids: ids.slice() }, 'черновик');
}
function addCard(id) {
    const combo = S.ui.combo;
    if (S.ui.blood === 'armed' && combo.length) S.ui.blood = combo.length;
    // Трофей Цири: spent only where the cards really do not connect.
    else if (S.ui.wlink === 'armed' && combo.length && linkIndex(CARDS[combo[combo.length - 1]], CARDS[id]) < 0) S.ui.wlink = combo.length;
    // «Чародеи»: the previous card reaches this one only through its paid «связь любого цвета».
    const v = S.view, f = v && v.fight;
    if (f && isMage(me()) && combo.length) {
        const prev = CARDS[combo[combo.length - 1]];
        if (linkIndex(prev, CARDS[id]) < 0 && !prev.fx.anyLink && prev.extra && prev.extra.fx.anyLink) S.ui.mpay = [...new Set([...(S.ui.mpay || []), combo.length - 1])];
    }
    combo.push(id);
    sfx('card');
    renderFight();
}
export function playCombo() {
    const v = S.view, p = me(), f = v.fight;
    if (!f || !p) return;
    const combo = S.ui.combo || [];
    const freeAt = comboFreeAt(f, combo, bloodAt(), wlinkAt());
    const blood = bloodAt(), wlink = wlinkAt();
    const pay = payOf();
    const e = comboError(v, p, combo, { free: freeAt != null, freeAt, blood, wlink, pay });
    if (e) { toast(e); return; }
    sfx('sword');
    cmd({ t: 'combo', ids: combo.slice(), ...(freeAt != null ? { freeAt } : {}), ...(blood != null ? { blood } : {}), ...(wlink != null ? { wlink } : {}), ...(pay.length ? { pay } : {}), ...mutOpts() }, 'комбинация');
    S.ui.combo = []; S.ui.mpay = []; S.ui.blood = null; S.ui.wlink = null;
}
export function fightKey(e) {
    const v = S.view;
    if (S.ui.fightResult && fightResultOpen(v)) { if (e.key === 'Enter' || e.key === 'Escape') { closeResult(); return true; } return false; }
    if (!v || !v.fight) return false;
    if (v.fight.seat !== S.you || v.fight.stage !== 'witcher' || v.prompt) return false;
    const p = me();
    if (e.key === 'Enter') { playCombo(); return true; }
    if (e.key === 'Backspace' || e.key === 'Escape') { S.ui.combo = (S.ui.combo || []).slice(0, -1); S.ui.mpay = (S.ui.mpay || []).filter(x => x < S.ui.combo.length); if (typeof S.ui.blood === 'number' && S.ui.blood >= S.ui.combo.length) S.ui.blood = null; if (typeof S.ui.wlink === 'number' && S.ui.wlink >= S.ui.combo.length) S.ui.wlink = null; renderFight(); return true; }
    if (/^[1-9]$/.test(e.key)) {
        const id = p.hand[Number(e.key) - 1];
        if (id && !S.ui.combo.includes(id)) {
            const el = document.querySelector(`#fight .fhand .card.pick[data-id="${id}"]`);
            if (el) addCard(id); else toast('Эта карта не соединяется с комбинацией');
        }
        return true;
    }
    return false;
}

function renderResult(el, r) {
    const v = S.view;
    if (r.kind === 'duel') {
        const w = v.players[r.winner], a = v.players[r.seat], d = v.players[r.vs];
        const lost = r.winner !== S.you && (S.you === r.seat || S.you === r.vs);
        const text = r.result === 'win' ? `${a.name} побеждает ${d.name}: золото по репутации проигравшего и трофей ведьмака (если такого ещё нет). ${d.name} берёт карту стоимостью 0 и 3 карты.`
            : `${d.name} отбивается от ${a.name}: золото по репутации, 4 карты. ${a.name} берёт карту стоимостью 0, в фазу III — на 1 карту меньше.`;
        el.innerHTML = `<div class="result"><b class="${lost ? 'lose' : ''}">Победа: ${esc(w.name)}</b>
            <span>${esc(text)} Корчма в этой локации закрыта для битв ведьмаков.</span>${btn({ id: 'fResOk', label: 'Продолжить', primary: true, key: 'Enter' })}</div>`;
        $('fResOk').onclick = closeResult;
        return;
    }
    const m = MONSTER[r.mon];
    const who = v.players[r.seat];
    const text = v.tutorial && m.memory ? 'Чародейка погибла: монстр уничтожил все карты в её руке и колоде. Это воспоминание, твой ведьмак не пострадал. Продолжи урок, чтобы узнать последствия поражения.'
        : m.legend ? (r.result === 'win' ? `${who.name} побеждает легендарного монстра — ${m.name} — и выигрывает партию!` : `${who.name} не смог победить: ${m.name}. Вместо обычных последствий — жетон руин из запаса и его бонус.`)
        : m.practice ? (`${m.name} ${r.result === 'win' ? 'побеждён' : 'обращён в бегство'}. +2 золота. За обычного монстра дают ещё и трофей.`)
        : r.result === 'win' ? `${who.name} побеждает: ${m.name}. +2 золота и трофей.`
        : r.result === 'chase' ? `${m.name} отступает: в запасе жизни монстра осталась 1 карта или меньше. Награда за изгнание: +2 золота и карта стоимости 0 из ряда; монстр заменён.`
        : `${who.name} терпит поражение и теряет сознание. Монстр остаётся. Последствия: жетон следа, карта стоимости 0 из ряда (компенсация за поражение) и на 1 карту меньше в фазу III.`;
    const face = `<div class="fm-face" style="background-image:${artCss(r.mon, '#5a2a2a', 'skull')}"></div>`;
    el.innerHTML = `<div class="result"><div>${r.result === 'lose' ? face : monsterCard(r.mon, { big: true })}</div>
        <b class="${r.result === 'lose' ? 'lose' : ''}">${r.result === 'win' ? 'Победа' : r.result === 'chase' ? 'Монстр изгнан' : 'Поражение'}</b>
        <span>${esc(text)}</span>${btn({ id: 'fResOk', label: 'Продолжить', primary: true, key: 'Enter' })}</div>`;
    $('fResOk').onclick = closeResult;
}

/** Visual feedback for fight events (damage numbers, shakes); `prev` marks where the current
 *  fight turn's log lines start for the opponent-turn action feed. */
export function fightEvents(events, prev) {
    const oldLogId = prev && prev.log && prev.log.length ? prev.log[prev.log.length - 1].i : -1;
    const ownName = me()?.name;
    const battleFeedback = ownName && S.view?.log ? S.view.log.filter(l => l.i > oldLogId && l.t.startsWith(ownName + ':') && /(Молнии|Полиморфизм|Левитация|Телепортация|Некромантия|Прыть|Магия|энергия −|энергия \+)/i.test(l.t)) : [];
    for (const line of battleFeedback) toast(line.t, 'info');
    // Parallel fights run side by side (concurrent turns) and their visual events arrive in one
    // broadcast: an event may animate only on the screen of the fight it belongs to — a monster
    // hit from a parallel fight must not shake the defender panel of my duel (the server also
    // filters these out per view; this guards the fight actually on screen).
    const f = S.view && S.view.fight;
    const inShownFight = (ev) => !!f && (ev.seat === f.seat || ev.seat === f.att || ev.seat === f.def);
    const currentCombo = f && f.lastCombo;
    const previousCombo = prev && prev.fight && prev.fight.lastCombo;
    const sameFight = !!(f && prev && prev.fight && prev.fight.kind === f.kind && prev.fight.seat === f.seat && prev.fight.mon === f.mon && prev.fight.att === f.att && prev.fight.def === f.def);
    if (f && f.kind !== 'duel' && sameFight && currentCombo && JSON.stringify(currentCombo.ids) !== JSON.stringify(previousCombo && previousCombo.ids)) {
        const wit = $('fWit');
        if (wit) { wit.classList.remove('combo-resolve'); void wit.offsetWidth; wit.classList.add('combo-resolve'); }
        const handDraw = $('fight')?.querySelector('.next-draw-stat');
        if (handDraw) { handDraw.classList.remove('draw-resolve'); void handDraw.offsetWidth; handDraw.classList.add('draw-resolve'); }
        const monster = $('fMonCard');
        if (monster && currentCombo.dmg > 0) { monster.classList.remove('hit-resolve'); void monster.offsetWidth; monster.classList.add('hit-resolve'); }
    }
    for (const e of events) {
        // Store the monotonic log id rather than an object: every WebSocket view is deserialized
        // into new objects, so object identity cannot locate this entry in the next snapshot.
        if (e.k === 'fightStart' || (e.k === 'fightTurn' && e.who === 'witcher')) {
            const mine = e.k === 'fightTurn' ? inShownFight(e) : !!f && (e.seat === f.seat || e.seat === f.att || e.seat === f.def || e.vs === f.att || e.vs === f.def);
            if (mine) S.ui.turnMark = prev && prev.log && prev.log.length ? prev.log[prev.log.length - 1].i : null;
        }
        // Duel combo glow follows the combo's seat (the lastCombo change above is monster-only:
        // in a duel either witcher may have played it, and the panels must not swap roles).
        if (e.k === 'combo' && f && f.kind === 'duel' && inShownFight(e)) {
            const panel = $(e.seat === focusSeat ? 'fWit' : 'fMonCard');
            if (panel) { panel.classList.remove('combo-resolve'); void panel.offsetWidth; panel.classList.add('combo-resolve'); }
            if (e.seat === S.you) { const hd = $('fight')?.querySelector('.next-draw-stat'); if (hd) { hd.classList.remove('draw-resolve'); void hd.offsetWidth; hd.classList.add('draw-resolve'); } }
        }
        if (e.k === 'monsterHit' && f && f.kind !== 'duel' && e.seat === f.seat) { floatNum('fMonCard', '−' + e.n); const c = $('fMonCard'); if (c) { c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); } const wit = $('fWit'); if (wit) { wit.classList.remove('combo-resolve'); void wit.offsetWidth; wit.classList.add('combo-resolve'); } sfx('hit'); }
        if (e.k === 'witcherHit' && inShownFight(e)) { const id = f.kind === 'duel' && e.seat !== focusSeat ? 'fMonCard' : 'fWit'; floatNum(id, '−' + e.n); const c = $(id); if (c) { c.classList.remove('flash-red'); void c.offsetWidth; c.classList.add('flash-red'); } sfx('hit', 0.1); }
        if (e.k === 'monsterAttack' && f && f.kind !== 'duel' && e.seat === f.seat) sfx('roar');
    }
}
function floatNum(id, text, cls = '') {
    const host = $(id);
    if (!host) return;
    const r = host.getBoundingClientRect();
    const d = document.createElement('div');
    d.className = 'dmgnum ' + cls; d.textContent = text;
    d.style.left = (r.left + r.width / 2) + 'px'; d.style.top = (r.top + r.height * 0.3) + 'px'; d.style.position = 'fixed';
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 1200);
}
