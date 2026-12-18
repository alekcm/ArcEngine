// Monster fight table: monster card and life pool, the last attack, the combo builder with a
// live preview of damage/shield/draw (same comboTotals as the engine), elixirs, specialization,
// trophy abilities, fight log and the result screen.
import { S, $, cmd, me, btn, toast } from './ctx.js';
import { icon } from './icons.js';
import { actionCard, monsterCard, attackCard, mutagenCard, bigMonsterCard, bigMonsterBack, specialCard, esc, trophyLabel, monsterDetails, artCss } from './cards.js';
import { BIG, nextText, ROMAN, vulnText } from '/shared/data/vuln-data.mjs';
import { restrictError } from '/shared/engine/vuln.mjs';
import { MUTAGEN } from '/shared/data/trail-data.mjs';
import { bombOf } from '/shared/data/bombs-data.mjs';
import { CARDS, MONSTER, POTION, ATTACK, skillVal } from '/shared/engine/util.mjs';
import { SCHOOLS, SPEC_TABLE, trailOn, isMage, potionName, mutagenName, elixirCategory, mutagenCategory, altOn, SKILL_VALUE } from '/shared/data/rules-data.mjs';
import { linkIndex, comboTotals, comboError, bloodFx, wlinkIndex } from '/shared/engine/fight.mjs';
import { onceOf } from '/shared/engine/duel.mjs';
import { COLOR_SHORT } from '/shared/data/rules-data.mjs';
import { sfx } from './sound.js';
import { openViewer } from './hud.js';
import { schoolInfoHtml, schoolAbility, specEffectText } from './character-info.js';

let logFrom = 0;
export function fightStarted(v) { logFrom = v.log.length ? v.log[v.log.length - 1].i - 8 : 0; S.ui.combo = []; S.ui.mpay = []; S.ui.blood = null; S.ui.wlink = null; S.ui.mutOff = []; S.ui.mut8 = 'dmg'; S.ui.turnMark = null; }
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

/** Number of the special attack the last monster card triggered (a special card or a legendary «N-я особая атака» side). */
function spN(la) {
    if (!la) return null;
    if (la.n) return la.n;
    const a = ATTACK[la.id], side = a && la.type && a[la.type];
    return side && side.k === 'special' ? side.n : null;
}
/** Preview of the end-of-turn draw (combat skill/level + combo draw + modifiers), as the
 *  engine computes it in comboAfterDamage (simplified: pile/order effects excluded). */
function endDrawPreview(v, p, f, tot) {
    if (!p || !f) return null;
    const r = (f.cur && f.cur.r) || {};
    const combat = f.cur && f.cur.combatZero ? 0
        : altOn(v) ? Math.max(0, p.level - (r.combatLess || 0))
        : r.combatLess ? SKILL_VALUE[Math.max(0, p.skills.combat - r.combatLess)]
        : skillVal(p, 'combat');
    let n = combat + ((f.cur && f.cur.drawMod) || 0) + ((f.vt && f.vt.drawPlus) || 0);
    if (tot) n += tot.draw + (tot.drawE ? tot.drawE * (tot.energyEnd ?? p.shield) : 0);
    if (tot && tot.fixedDraw != null) n = tot.fixedDraw;
    if (r.drawCap != null) n = Math.min(n, r.drawCap);
    if (r.drawFixed != null) n = r.drawFixed;
    return { n: Math.max(0, n), combat };
}
const drawChip = (n) => `<span class="fx draw ${n > 0 ? 'pos' : n < 0 ? 'neg' : ''}" title="Добор в конце хода">${icon('draw')}<b>${Math.abs(n)}</b></span>`;
export function renderFight() {
    const v = S.view, el = $('fight');
    const f = v && v.fight;
    const res = S.ui.fightResult;
    document.body.classList.toggle('fighting', !!(f || res));
    if (!f && !res) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.classList.toggle('vuln', !!(f && f.vuln));
    if (!f && res) { renderResult(el, res); return; }
    S.ui.fightSnap = { mon: f.mon, seat: f.seat };
    const duel = f.kind === 'duel';
    const focus = focusSeat = duel && (S.you === f.att || S.you === f.def) ? S.you : f.seat;
    const fighter = v.players[focus];
    const mine = f.seat === S.you;
    const p = focus === S.you ? me() : null;
    const m = duel ? null : MONSTER[f.mon];
    const oppSeat = duel ? (focus === f.att ? f.def : f.att) : null;
    const opp = duel ? v.players[oppSeat] : null;
    const myStage = mine && f.stage === 'witcher' && !v.prompt;
    const o = S.options && S.options.fight;
    const combo = S.ui.combo = (S.ui.combo || []).filter(id => p && p.hand.includes(id));
    const mage = isMage(fighter);
    const pay = S.ui.mpay = payOf();
    const bOpt = o ? o.blood : undefined;
    if (bOpt !== null && S.ui.blood === 'armed') S.ui.blood = null;
    if (typeof S.ui.blood === 'number' && S.ui.blood >= combo.length) S.ui.blood = null;
    const blood = bloodAt();
    const armed = S.ui.blood === 'armed';
    const wOpt = o ? o.wlink : undefined;
    if (wOpt !== null && S.ui.wlink === 'armed') S.ui.wlink = null;
    if (typeof S.ui.wlink === 'number' && S.ui.wlink >= combo.length) S.ui.wlink = null;
    const wlink = wlinkAt();
    const wArmed = S.ui.wlink === 'armed' && combo.length > 0 && CARDS[combo[combo.length - 1]].links.length > 0;
    const lifePct = duel ? 0 : Math.max(0, Math.min(100, (f.lifeCount / m.life) * 100));
    const freeAt = comboFreeAt(f, combo, blood, wlink);
    const free = freeAt != null;
    const tot = p && mine && combo.length ? comboTotals(v, p, combo, { free, freeAt, blood, wlink, pay, ...mutOpts() }) : null;
    const cErr = p && mine ? comboError(v, p, combo, { free, freeAt, blood, wlink, pay }) : 'Не ваш ход';
    const nd = p && mine ? endDrawPreview(v, p, f, tot) : null;
    const drawWord = mage ? 'энергии' : 'щита';

    // «Уязвимости и особые атаки»: restrictions in force now / next turn, monster's next turn, whole fight.
    const mageWord = (t) => mage ? t.replace(/щит/g, 'энерги').replace(/энергиия/g, 'энергия').replace(/энергииа/g, 'энергия') : t;
    const rulesNow = (f.vuln || f.legend) ? [
        ...nextText(f.cur && f.stage === 'witcher' ? f.cur.r : null).map(t => `<span title="Действует в этом ходу битвы">${esc(mageWord(t))}</span>`),
        ...nextText(f.nextW).map(t => `<span class="next" title="Следующий ход ведьмака">след. ход: ${esc(mageWord(t))}</span>`),
        ...(f.nextM && f.nextM.chooseType ? ['<span class="next">след. ход монстра: тип атаки выбирается после открытия карты</span>'] : []),
        ...(f.nextM && f.nextM.plus ? [`<span class="next">след. атака монстра: +${f.nextM.plus} урона</span>`] : []),
        ...(f.whole && f.whole.shieldCap != null ? [`<span>до конца битвы: ${mage ? 'энергия' : 'щит'} растёт не больше чем на ${f.whole.shieldCap} за ход</span>`] : []),
        ...(f.whole && f.whole.defLess ? [`<span>до конца битвы: навык защиты −${f.whole.defLess}</span>`] : []),
        ...(f.vt && f.vt.ns.length ? [`<span class="vt" title="${esc(f.vt.ns.map(n => ROMAN[n - 1] + ': ' + vulnText(f.mon, n)).join('\n'))}">${icon('skull', 'c-vuln')} уязвимости: ${f.vt.ns.map(n => ROMAN[n - 1]).join(', ')}</span>`] : []),
        ...(f.cur && f.cur.ign && f.stage === 'witcher' && (f.cur.ign.all || f.cur.ign.half) ? [`<span>монстр игнорирует ${f.cur.ign.all ? 'весь урон' : 'половину урона'}</span>`] : []),
    ] : [];

    // Why so few cards can be played right now — spelled out above the hand, not only in tooltips.
    const bannerLines = [];
    if (myStage && p) {
        const cur = f.cur || {};
        if (!combo.length && cur.forcedFirst && p.hand.includes(cur.forcedFirst))
            bannerLines.push(`<b>Только одна карта:</b> первой в комбинации должна быть «${esc(CARDS[cur.forcedFirst].name)}» — её отметил монстр. Щёлкните её; остальные карты станут доступны после неё.`);
        if (cur.onlyOne) bannerLines.push('<b>Комбинация только из 1 карты</b> — ограничение этого хода битвы.');
        const r = cur.r || {};
        if (!combo.length && (r.ban || r.only || r.firstColor || r.firstMin2 || r.maxCombo === 1)) {
            const t = nextText(r).join('; ');
            if (t) bannerLines.push(`<b>Ограничение хода:</b> ${esc(mageWord(t))}.`);
        }
        if (combo.length && cErr) {
            let hint = '';
            if (/Дополнительный эффект/.test(cErr))
                hint = ' Подсказка: дополнительный эффект оплачивается энергией кнопкой под картой. Если он сейчас не действует (например, способность монстра отключает эффекты таких карт), снимите отметку кнопкой под картой — или уберите карту из комбинации.';
            else if (/связк/i.test(cErr))
                hint = ' Подсказка: каждая следующая карта должна соединяться связкой (цвет — в верхней части предыдущей карты). «Старшая Кровь» один раз за битву соединит любые две карты.';
            bannerLines.push(`<b>Комбинацию разыграть нельзя:</b> ${esc(mageWord(cErr))}${hint}`);
        }
    }
    const restrictBanner = bannerLines.length ? `<div class="restrict-banner">${bannerLines.join('<br>')}</div>` : '';

    const oppTurn = duel && !mine;
    const oppCombo = oppTurn && f.cur && f.cur.combo && f.cur.combo.length ? f.cur.combo : null;
    const lastCombo = !oppCombo && f.lastCombo && f.lastCombo.ids.length ? `<div class="lastcombo"><span>Прошлая комбинация:</span> ${f.lastCombo.ids.map(id => esc(CARDS[id].name)).join(' › ')} <span class="fx dmg">${icon('sword')}<b>${f.lastCombo.dmg}</b></span></div>` : '';

    // Top stage: the opponent's live combo, the monster's last attack, or my just-played combo —
    // watched in real time with a staggered deal-in animation.
    let stage = '';
    if (oppCombo) {
        stage = `<div class="stage-label">Комбинация соперника: ${esc(opp.name)}</div><div class="stage-row">${oppCombo.map((id, i) => `<span style="--i:${i}">${actionCard(id, { order: i + 1, small: true })}</span>`).join('')}
            <span class="fx dmg">${icon('sword')}<b>${f.cur.dmgDealt || 0}</b></span>${f.cur.shieldGain ? `<span class="fx shield">${icon(isMage(opp) ? 'wisdom' : 'shield')}<b>+${f.cur.shieldGain}</b></span>` : ''}</div>`;
    } else if (f.lastAttack && !duel) {
        stage = `<div class="stage-label">${f.lastAttack.type === 'special' ? 'Особая атака монстра' : 'Атака монстра'}</div><div class="stage-row"><span style="--i:0">${f.lastAttack.type === 'special' ? specialCard(f.lastAttack.id, f.mon, { small: true }) : attackCard(f.lastAttack.id, f.lastAttack.type, { small: true })}</span></div>`;
    } else if (!duel && f.lastCombo && f.lastCombo.ids.length && f.stage !== 'witcher') {
        stage = `<div class="stage-label">Ваша комбинация ударила монстра</div><div class="stage-row">${f.lastCombo.ids.map((id, i) => `<span style="--i:${i}">${actionCard(id, { order: i + 1, small: true })}</span>`).join('')}<span class="fx dmg">${icon('sword')}<b>${f.lastCombo.dmg}</b></span></div>`;
    }

    const prevAnim = S.ui.comboAnimPrev || 0;
    const comboHtml = oppCombo ? '<span class="empty">Соперник собирает комбинацию — смотрите сверху</span>'
        : combo.length ? combo.map((id, i) => {
        const arrow = !i ? '' : i === wlink ? `<span class="arrow blood" title="Трофей Цири: связь считается ${esc(COLOR_SHORT[CARDS[id].color])}">${icon('trophy')}</span>` : i === blood ? `<span class="arrow blood" title="Старшая Кровь: ${esc(COLOR_SHORT[CARDS[id].color])} связь">${icon('spec')}</span>` : '<span class="arrow">›</span>';
        const card = actionCard(id, { order: i + 1, cls: 'pick huge' + (i >= prevAnim ? ' in' : ''), linkHi: i < combo.length - 1 && i + 1 !== blood ? (i + 1 === wlink ? wlinkIndex(CARDS[id]) : linkIndex(CARDS[id], CARDS[combo[i + 1]])) : null });
        const ex = mage && CARDS[id].extra;
        const payBtn = ex ? `<button class="paytog ${pay.includes(i) ? 'on' : ''}" data-pay="${i}" title="${esc(`Доп. эффект за ${ex.all ? `всю энергию (не меньше ${ex.cost})` : `${ex.cost} энергии`}: ${mageFxText(ex.fx)}. Клик — включить/выключить.`)}">${pay.includes(i) ? '✓' : '+'} ${esc(mageFxText(ex.fx))} · ${ex.all ? `вся энергия (≥${ex.cost})` : `−${ex.cost} эн.`}</button>` : '';
        return arrow + (ex ? `<div class="paycard">${card}${payBtn}</div>` : card);
    }).join('') : oppTurn ? `<span class="empty">${f.stage === 'witcher' ? `${esc(v.players[f.seat].name)} собирает комбинацию…` : 'Ход готовится…'}</span>` : `<span class="empty">${myStage ? (bannerLines.length ? 'Сначала выполните ограничение выше' : 'Кликайте карты руки по порядку: каждая следующая должна совпадать по цвету со связкой предыдущей' + (bOpt === null ? '. «Старшая Кровь» один раз за битву соединит две любые карты' : '')) : mine ? 'Подождите…' : `${esc(fighter.name)} сражается`}</span>`;
    S.ui.comboAnimPrev = combo.length;

    const payHint = mage && myStage && combo.some((id, i) => CARDS[id].extra && !pay.includes(i))
        ? `<div class="payhint">Доп. эффект карты платится энергией: нажмите кнопку под картой карты, чтобы включить его (нужно ${combo.map((id, i) => CARDS[id].extra && !pay.includes(i) ? CARDS[id].extra.cost : 0).reduce((a, b) => a + b, 0)} энергии на все включённые).</div>` : '';

    const fbtns = [];
    let specNote = '';
    if (myStage && o) {
        for (const e of o.elixirs) { const po = POTION[e.id.split('#')[0]]; const up = (p.recipes || []).includes(e.id.split('#')[0]); fbtns.push(btn({ label: `${esc(potionName(v, p, e.id))}`, icon: icon('elixir', 'c-forest'), why: e.err, data: `data-el="${esc(e.id)}"`, small: true }).replace('<button', `<button title="${esc(po.text + (up ? ' (улучшенный рецепт)' : ''))}"`)); }
        for (const e of o.vulnElixir || []) { const po = POTION[e.id.split('#')[0]]; fbtns.push(btn({ label: `${esc(po.name)} → верхняя карта сброса`, icon: icon('skull', 'c-vuln'), why: e.err, data: `data-vel="${esc(e.id)}"`, small: true }).replace('<button', `<button title="Уязвимость: сбросьте неиспользованный эликсир, чтобы взять верхнюю карту своего сброса (считается в лимит алхимии)"`)); }
        for (const b of o.bombs || []) { const bd = bombOf(b.id); fbtns.push(btn({ label: `Бомба: ${esc(bd.name)}`, icon: icon('bomb', 'c-bomb'), why: b.err, data: `data-bomb="${esc(b.id)}"`, small: true }).replace('<button', `<button title="${esc(bd.text)}"`)); }
        const sc = SCHOOLS[p.school];
        for (const a of o.vulnActs || []) fbtns.push(btn({ label: esc(a.label), icon: icon('skull', 'c-vuln'), why: a.err, data: `data-vact="${a.i}"`, small: true }).replace('<button', `<button title="${esc(a.text)}"`));
        const hasSpecBtn = p.school === 'cat' || p.school === 'griffin' || p.school === 'manticore' || isMage(p);
        const specDesc = schoolAbility(p.school, v.balance || 'classic');
        if (hasSpecBtn) {
            const fxLine = specEffectText(p.school, p.skills.spec, v.balance || 'classic');
            fbtns.push(btn({ label: `Специализация: ${esc(sc.spec)} (ур. ${p.skills.spec})`, icon: icon('spec'), why: o.spec, data: 'data-spec="1"', small: true, title: `${specDesc} На вашем уровне: ${fxLine}` }));
            specNote = `<div class="specnote">${icon('spec')} <b>Специализация «${esc(sc.spec)}»</b> (уровень ${p.skills.spec}): ${esc(specDesc)} <b>Сейчас:</b> ${esc(fxLine)}.${o.spec ? `<br><span class="whyline">Недоступна: ${esc(mageWord(o.spec))}</span>` : ''}</div>`;
        } else {
            specNote = `<div class="specnote">${icon('spec')} <b>Специализация «${esc(sc.spec)}»</b>: ${esc(specDesc)}</div>`;
        }
        if (bOpt !== undefined) {
            const bf = bloodFx(p);
            const fxTxt = `${bf.dmg ? `урон ${bf.dmg}, ` : ''}${bf.draw >= 0 ? '+' : ''}${bf.draw} карт(а) в конце хода`;
            const label = blood != null ? 'Старшая Кровь: в комбинации' : armed ? 'Старшая Кровь: выберите карту' : 'Старшая Кровь';
            fbtns.push(btn({ label, icon: icon('spec'), why: blood != null ? null : bOpt, data: 'data-blood="1"', small: true, primary: armed || blood != null })
                .replace('<button', `<button title="${esc(`Раз за битву: следующая карта комбинации соединяется связью любого цвета (${fxTxt}). Повторный клик — отменить.`)}"`));
        }
        if (wOpt !== undefined) {
            const label = wlink != null ? 'Трофей Цири: в комбинации' : S.ui.wlink === 'armed' ? 'Трофей Цири: выберите карту' : 'Трофей Цири: связь любого цвета';
            fbtns.push(btn({ label, icon: icon('trophy'), why: wlink != null ? null : wOpt, data: 'data-wlink="1"', small: true, primary: S.ui.wlink != null })
                .replace('<button', `<button title="${esc('Раз за битву: одна связь последней карты комбинации считается цветом следующей карты (эффект связи — напечатанный). Повторный клик — отменить.')}"`));
        }
        for (const a of o.active) fbtns.push(btn({ label: esc(a.label), icon: icon(a.key.startsWith('CONT') ? 'combat' : 'trophy'), why: a.err, data: `data-act="${esc(a.key)}"`, small: true }).replace('<button', `<button title="${esc(a.text || '')}"`));
    }

    const handN = p ? p.hand.filter(id => !combo.includes(id)).length : 0;
    const handW = window.innerHeight <= 900 || window.innerWidth <= 1300 ? 107 : 125;
    const avail = Math.min(window.innerWidth - 680, 1180) - 24;
    const overlap = handN > 1 ? Math.max(0, (handN * (handW + 8) - avail) / (handN - 1)) : 0;
    const hand = p ? p.hand.map((id, i) => {
        if (combo.includes(id)) return '';
        let ok = myStage;
        let why = '';
        if (ok && combo.length) {
            const lastC = CARDS[combo[combo.length - 1]];
            const blizFreeOk = !!(f.cur && f.cur.blizzard) && freeAt == null;
            if (linkIndex(lastC, CARDS[id]) < 0 && !(mage && mageJoins(lastC, id)) && !blizFreeOk && !armed && !wArmed) { ok = false; why = bOpt === null ? 'Не соединяется с последней картой (можно через «Старшую Кровь»)' : 'Не соединяется с последней картой комбинации'; }
            if (f.cur && f.cur.onlyOne) { ok = false; why = 'Комбинация только из 1 карты'; }
        }
        if (!mine && duel) { ok = false; why = 'Сейчас ход противника'; }
        if (ok) { const re = restrictError(f, p, [...combo, id]); if (re) { ok = false; why = re; } }
        if (ok && !combo.length && f.cur && f.cur.forcedFirst && p.hand.includes(f.cur.forcedFirst) && id !== f.cur.forcedFirst) { ok = false; why = 'Первой должна быть «' + CARDS[f.cur.forcedFirst].name + '» (ограничение монстра)'; }
        const forced = !!(f.cur && f.cur.forcedFirst === id && !combo.length);
        return `<div class="hslot" style="margin-right:${-overlap}px" ${why ? `title="${esc(why)}"` : ''}>${actionCard(id, { cls: (ok ? 'pick can' : 'no') + ' huge' + (forced ? ' sel' : '') })}<kbd>${i + 1}</kbd></div>`;
    }).join('') : `<span style="color:var(--dim)">Рука ${esc(fighter.name)}: ${fighter.handCount} карт</span>`;

    const flog = v.log.filter(l => l.i >= logFrom).slice(-14).map(l => `<div>${esc(l.t)}</div>`).join('');
    const ps = fighter;
    const logOpen = !!S.ui.fightLog;
    el.innerHTML = `
    <div class="ftop panel"><b>${duel ? `Битва ведьмаков: ${esc(v.players[f.att].name)} против ${esc(v.players[f.def].name)}` : `${esc(fighter.name)} против: ${esc(m.name)}`}</b>
        <span class="turnbadge ${f.stage === 'witcher' && (!duel || mine) ? 'me' : ''}">${duel ? `Ходит ${esc(v.players[f.seat].name)} · ход ${Math.max(1, f.wTurns)}` : f.stage === 'witcher' ? `Ход ${isMage(v.players[f.seat]) ? 'чародея' : 'ведьмака'} ${Math.max(1, f.wTurns)}` : 'Ход монстра'}</span>
        ${duel && (f.bets || []).length ? `<span class="turnbadge" title="Ставки игроков, не участвующих в битве">${icon('coin')} ставки: ${f.bets.map(b => `${esc(v.players[b.seat].name)} → ${esc(v.players[b.on === 'att' ? f.att : f.def].name)}`).join(', ')}</span>` : ''}
        ${f.track ? `<span class="turnbadge">${icon('track')} жетон следа: ведьмак ходит первым</span>` : ''}
        ${f.legend ? `<span class="turnbadge" title="Урон за каждый ход битвы игрока снижается на уровень брони (памятка «Легендарной охоты», по шкале трофеев)">${icon('shield')} броня ${f.armorBase}${f.cur && f.turn === 'witcher' && f.cur.armor !== f.armorBase ? ` (в этом ходу ${f.cur.armor})` : ''}</span>` : ''}
        <span class="turnbadge" title="Лимит по навыку алхимии">${(trailOn(v, 'bombs') ? elixirCategory(v, p) + ' и бомбы' : elixirCategory(v, p))}: ${f.elixirsUsed}</span>
        ${f.noAbility ? '<span class="turnbadge">Чёртов гриб: способность монстра не действует</span>' : ''}${f.moonDust ? '<span class="turnbadge">Лунная пыль: тип следующей атаки можно сменить</span>' : ''}</div>
    <div class="flogwrap"><button type="button" class="btn small flogtog" data-flog="1" aria-expanded="${logOpen}">${icon('log')} ${logOpen ? 'Скрыть журнал' : 'Журнал битвы'}</button>
        ${logOpen ? `<div class="flog panel" id="fLog">${flog}</div>` : ''}</div>
    ${stage ? `<div class="fstage">${stage}</div>` : ''}
    ${duel ? oppPanel(v, f, opp) : `<div class="mon">
        <div id="fMonCard" class="fmon-art" role="button" tabindex="0" aria-label="Открыть подробную карту монстра" title="Подробная карта: особые атаки, способность сброса и уязвимости" style="background-image:${artCss(f.mon, '#5a2a2a', 'skull')}"></div>
        <div class="fmon-ab"><b>${esc(m.name)} — особая способность</b>${esc(m.ability)}</div>
        <div class="pool"><div class="stack" id="fPool">${f.lifeCount}</div><div>Запас жизни монстра<div class="lifebar"><i style="width:${lifePct}%"></i></div>${f.legend ? `<small style="color:#8ec4f0">${icon('shield')} броня для ходящего: ${f.stage === 'witcher' && f.cur ? Math.max(0, f.cur.armor - (f.cur.armorUsed || 0)) : f.armorBase}</small>` : ''}</div></div>
    </div>`}
    <div class="fhandwrap">
        ${restrictBanner}
        ${rulesNow.length ? `<div class="rules-now">${rulesNow.join('')}</div>` : ''}
        <div class="center">
            <div class="crow"><div class="combo" id="fCombo">${comboHtml}</div></div>
            <div class="totals">${tot ? `<span class="fx dmg">${icon('sword')}<b>${tot.dmg}</b></span>${mage ? `<span class="fx shield" title="Энергия до и после комбинации"> ${icon('wisdom')}<b>${tot.energyStart}→${tot.energyEnd}</b></span><span class="fx barrier" title="Барьер: снижает урон следующего хода противника">${icon('shield')}<b>${tot.barrier || 0}</b></span>${tot.drawE ? `<span class="fx draw" title="Добор + энергия (на этапе 4)">${icon('draw')}<b>+${tot.drawE}×эн.</b></span>` : ''}` : `<span class="fx shield">${icon('shield')}<b>+${tot.shield}</b></span>`}${drawChip(tot.draw)}${tot.top ? `<span class="fx top">${icon('top')}<b>${tot.top}</b></span>` : ''}${tot.ret.length ? `<span class="fx ret">${icon('ret')}<b>${tot.ret.length}</b></span>` : ''}${tot.dice.length ? `<span class="fx dice" title="Бросок кубика при розыгрыше">${icon('dice')}<b>${tot.dice.length}</b></span>` : ''}${tot.fixedDraw != null ? '<span class="bloodnote">Решающий удар: в конце хода — 0 карт</span>' : ''}${freeAt != null ? `<span style="color:#9ccff0">Пурга: ${f.cur.blizzardAny ? `карта №${freeAt + 1} без связки` : 'последняя карта без связки'}</span>` : ''}${tot.blood ? `<span class="bloodnote">Старшая Кровь: ${esc(COLOR_SHORT[tot.blood.color])} связь${tot.blood.off ? ' (подавлена)' : ''}</span>` : armed ? '<span class="bloodnote">Старшая Кровь: следующая карта — любого цвета</span>' : ''}` : armed ? '<span class="bloodnote">Старшая Кровь: следующая карта после первой — любого цвета</span>' : ''}${nd ? `<span class="fx draw" title="Итого карт в конце хода: навык сражения/уровень ${nd.combat} + эффекты комбинации и ограничения">${icon('draw')}<b>${nd.n}</b><small style="font:11px var(--font);color:var(--dim)"> в конце хода</small></span>` : ''}</div>
            ${payHint}
            ${myStage ? `<div style="display:flex;gap:8px">${btn({ id: 'fPlay', label: combo.length ? `Разыграть (${combo.length})` : (!p.hand.length ? 'Пропустить (рука пуста)' : !cErr ? 'Пропустить (нет разрешённых карт)' : 'Разыграть'), primary: true, why: cErr, key: 'Enter' })}${combo.length ? btn({ id: 'fClear', label: 'Сбросить выбор', key: 'Backspace' }) : ''}</div>` : ''}
            ${lastCombo}
        </div>
        <div class="fhand">${hand}</div>
    </div>
    <div class="me">
        <div class="wit panel" id="fWit" style="border-color:${SCHOOLS[ps.school].color}">
            <div class="fchar-head"><span>${esc(ps.name)} · ${esc(SCHOOLS[ps.school].name)}</span><button type="button" class="pl-info" data-fschool="1" aria-label="Подробности о персонаже ${esc(ps.name)}" title="Способность и развитие персонажа">?</button></div>
            <div class="bigstat">
                ${isMage(ps) ? `<span class="c-shield" id="fShieldChip" title="Энергия: тратится на доп. эффекты карт. Урон монстра энергию НЕ снижает — он идёт в колоду, затем в руку">${icon('wisdom')}${ps.shield}<small>энергия (макс. 4)</small></span><span id="fBarrierChip" title="Барьер: снижает урон следующего хода противника">${icon('shield')}${ps.barrier || 0}<small>барьер</small></span>`
                    : `<span class="c-shield" id="fShieldChip" title="Щит поглощает урон первым">${icon('shield')}${ps.shield}<small>щит (макс. ${ps.skills.defense >= 4 ? 4 : ps.skills.defense})</small></span>${ps.barrier ? `<span id="fBarrierChip" title="Барьер: снижает урон следующего хода противника">${icon('shield')}${ps.barrier}<small>барьер</small></span>` : ''}`}
                <span id="fDeckChip" title="Карты колоды — это и есть здоровье: урон сбрасывает их сверху">${icon('deck')}${ps.deckCount}<small>колода</small></span>
                ${nd ? `<span class="nextdraw" id="fDrawChip" title="Добор в конце хода: навык ${nd.combat} + эффекты комбинации, моды и ограничения"${nd.n === 0 ? ' style="color:#ff8f7a"' : ''}>${icon('draw')}<b>${nd.n}</b><small>добор в конце хода</small></span>` : `<span title="Карты в руке">${icon('hand')}${ps.handCount}<small>рука</small></span>`}
            </div>
            <div style="font-size:12px;color:var(--dim);text-align:center">Жизнь ${isMage(ps) ? 'чародея' : 'ведьмака'} = колода + рука: ${ps.deckCount + ps.handCount}</div>
            ${ps.deckCount === 0 && !duel ? `<div style="font-size:12px;color:#f0a08a;text-align:center">Колода пуста: остаток урона сбрасывается картами из руки по вашему выбору; карты кончатся — потеря сознания.</div>` : ''}
        </div>
        <div class="fbtns">${fbtns.join('')}</div>
        ${specNote}
        ${mutagensHtml(ps, duel ? { ...f, once: onceOf(f, ps.seat) } : f, tot, mine)}
    </div>`;

    const fl = el.querySelector('#fLog'); if (fl) fl.scrollTop = fl.scrollHeight;
    const ft = el.querySelector('[data-flog]'); if (ft) ft.onclick = () => { S.ui.fightLog = !S.ui.fightLog; renderFight(); };
    for (const b of el.querySelectorAll('[data-fschool]')) b.onclick = (e) => {
        e.stopPropagation();
        openViewer(`${ps.name} — ${SCHOOLS[ps.school].school}`, schoolInfoHtml(ps.school, { skills: ps.skills, balance: v.balance || 'classic' }));
    };
    const monCard = el.querySelector('#fMonCard');
    if (monCard && !duel) {
        const showMonster = () => {
            const face = f.legend ? null : monsterDetails(f.mon, { have: (f.vt && f.vt.ns) || [], terrain: f.terrain, hi: f.stage !== 'witcher' ? spN(f.lastAttack) : null });
            openViewer(`${m.name} — подробная карта`, face || legendCard(f.mon, { big: true }));
        };
        monCard.onclick = showMonster;
        monCard.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showMonster(); } };
    }
    for (const c of el.querySelectorAll('.fhand .card.pick')) c.onclick = () => addCard(c.dataset.id);
    for (const c of el.querySelectorAll('.fhand .card.no')) c.onclick = () => { const slot = c.closest('.hslot'); const t = slot && slot.title; if (t) toast(t); };
    if (!oppCombo) for (const c of el.querySelectorAll('#fCombo .card')) c.onclick = () => { const i = S.ui.combo.indexOf(c.dataset.id); S.ui.combo = S.ui.combo.slice(0, i); S.ui.mpay = (S.ui.mpay || []).filter(x => x < i); if (typeof S.ui.blood === 'number' && S.ui.blood >= i) S.ui.blood = null; if (typeof S.ui.wlink === 'number' && S.ui.wlink >= i) S.ui.wlink = null; sfx('card'); renderFight(); };
    for (const b of el.querySelectorAll('[data-blood]')) b.onclick = () => { toggleBlood(); };
    for (const b of el.querySelectorAll('[data-wlink]')) b.onclick = () => { toggleWlink(); };
    for (const b of el.querySelectorAll('[data-el]')) b.onclick = () => { sfx('elixir'); cmd({ t: 'elixir', id: b.dataset.el }, 'эликсир'); };
    for (const b of el.querySelectorAll('[data-vact]')) b.onclick = () => { sfx('card'); cmd({ t: 'vulnAct', i: Number(b.dataset.vact) }, 'уязвимость'); };
    for (const b of el.querySelectorAll('[data-pay]')) b.onclick = (e) => { e.stopPropagation(); const i = Number(b.dataset.pay); const cur = new Set(S.ui.mpay || []); if (cur.has(i)) cur.delete(i); else cur.add(i); S.ui.mpay = [...cur]; sfx('card'); renderFight(); };
    for (const b of el.querySelectorAll('[data-vel]')) b.onclick = () => { sfx('elixir'); cmd({ t: 'vulnElixir', id: b.dataset.vel }, 'уязвимость'); };
    for (const b of el.querySelectorAll('[data-bomb]')) b.onclick = () => { sfx('hit'); cmd({ t: 'bomb', id: b.dataset.bomb }, 'бомба'); };
    for (const c of el.querySelectorAll('.fmuts [data-mut]')) c.onclick = () => toggleMut(c.dataset.mut, tot);
    for (const b of el.querySelectorAll('[data-spec]')) b.onclick = () => { const sc2 = SCHOOLS[me().school]; toast(`Специализация «${sc2.spec}»: разница — в описании под кнопками и в журнале после применения`, 'info'); cmd({ t: 'spec' }, 'специализация'); };
    for (const b of el.querySelectorAll('[data-act]')) b.onclick = () => cmd({ t: 'active', key: b.dataset.act }, 'трофей');
    const play = $('fPlay'); if (play) play.onclick = () => playCombo();
    const clr = $('fClear'); if (clr) clr.onclick = () => { S.ui.combo = []; S.ui.mpay = []; S.ui.blood = null; S.ui.wlink = null; renderFight(); };
}

/** Witcher fight: the opponent panel — school, shield, deck, hand, elixirs and witcher trophies.
 *  On its fight turn a proper turn panel joins it: potions, bombs, specialization, mutagens and
 *  the feed of what it actually did this turn — not just chat lines. */
function oppPanel(v, f, q) {
    const sc = SCHOOLS[q.school];
    const onTurn = f.seat === q.seat;
    const tro = q.trophies.filter(t => t.kind === 'witcher').map(t => `<span class="turnbadge">${esc(trophyLabel(t))}</span>`).join('');
    let turn = '';
    if (onTurn) {
        const chips = [];
        for (const id of f.usedElixirs || []) { const nm = potionName(v, q, id); chips.push(`<span class="turnbadge" title="${esc(nm)}">${icon('elixir', 'c-forest')} ${esc(nm)}</span>`); }
        for (const id of f.usedBombs || []) chips.push(`<span class="turnbadge" title="${esc(bombOf(id).text)}">${icon('bomb', 'c-bomb')} ${esc(bombOf(id).name)}</span>`);
        if (f.once && f.once.spec) chips.push(`<span class="turnbadge">${icon('spec')} Специализация</span>`);
        if (f.once && f.once.wCiri) chips.push(`<span class="turnbadge">${icon('trophy')} Трофей Цири</span>`);
        for (const mid of q.mutagens || []) if (f.once && f.once['m' + mid]) chips.push(`<span class="turnbadge">${icon('elixir')} ${esc(mutagenName(v, q, mid))}</span>`);
        const markIdx = Number.isSafeInteger(S.ui.turnMark) ? (v.log || []).findIndex(l => l.i === S.ui.turnMark) : -1;
        const feed = (v.log || []).slice(markIdx >= 0 ? markIdx + 1 : 0).slice(-8);
        turn = `<div class="oturn panel"><div class="ttl">Ход: ${esc(q.name)}</div>${chips.length ? `<div class="chips">${chips.join('')}</div>` : ''}<div class="feed">${feed.map(l => `<div>${esc(l.t)}</div>`).join('') || '<div>…</div>'}</div></div>`;
    }
    return `<div class="mon duel" style="grid-column:${col};grid-row:2">
        <div id="fMonCard" class="wit panel" style="border-color:${sc.color}">
            <div style="font-family:var(--serif);font-size:17px;color:var(--gold2)">${esc(q.name)} · ${esc(sc.name)}${onTurn ? ' · <span style="color:var(--gold)">ходит</span>' : ''}</div>
            <div class="bigstat">
                <span class="c-shield">${icon(isMage(q) ? 'wisdom' : 'shield')}${q.shield}<small>${isMage(q) ? 'энергия' : 'щит'}</small></span>${q.barrier ? `<span>${icon('shield')}${q.barrier}<small>барьер</small></span>` : ''}
                <span>${icon('deck')}${q.deckCount}<small>колода</small></span>
                <span>${icon('hand')}${q.handCount}<small>рука</small></span>
                <span title="${esc(q.elixirs.length ? q.elixirs.map(id => potionName(v, q, id) + ((q.recipes || []).includes(id.split('#')[0]) ? ' (улучш.)' : '')).join(', ') : 'Эликсиров нет')}">${icon('elixir', 'c-forest')}${q.elixirs.length}<small>${esc(elixirCategory(v, q).toLowerCase())}</small></span>
            </div>
            <div style="font-size:12px;color:var(--dim);text-align:center">Жизнь = колода + рука: ${q.deckCount + q.handCount} · сброс: ${q.discard.length}</div>
            ${tro ? `<div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center">${tro}</div>` : ''}
        </div>
        ${turn}
        <div class="pool"><div style="font-size:13px;color:var(--dim);max-width:260px">Урон по ведьмаку: сначала щит, затем верх колоды, затем карты руки на выбор. Без карт в колоде и руке — потеря сознания.</div></div>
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
    if (!v || !v.fight) { if (S.ui.fightResult && (e.key === 'Enter' || e.key === 'Escape')) { S.ui.fightResult = null; renderFight(); return true; } return false; }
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
        $('fResOk').onclick = () => { S.ui.fightResult = null; renderFight(); };
        return;
    }
    const m = MONSTER[r.mon];
    const who = v.players[r.seat];
    const text = m.legend ? (r.result === 'win' ? `${who.name} побеждает легендарного монстра — ${m.name} — и выигрывает партию!` : `${who.name} не смог победить: ${m.name}. Вместо обычных последствий — жетон руин из запаса и его бонус.`)
        : r.result === 'win' ? `${who.name} побеждает: ${m.name}. +2 золота и трофей.`
        : r.result === 'chase' ? `${m.name} отступает (в колоде атак осталось не больше 1 карты). ${who.name}: +2 золота и базовая карта; монстр заменён.`
        : `${who.name} теряет сознание. Монстр остаётся; ведьмак получает жетон следа и базовую карту.`;
    const why = r.result === 'win' ? `<b>Что дальше:</b> монстр повержен — вы получаете трофей и жетоны следов на карте, а противник уходит. Дальше снова карта.`
        : r.result === 'chase' ? `<b>Что случилось:</b> у монстра в колоде атак осталось не больше одной карты — это не победа и не поражение: он отступает, возвращается в конец колоды и появится позже здоровым. Вы получаете +2 золота и базовую карту.`
        : `<b>Почему «потеря сознания»:</b> жизнь — это колода плюс рука. Урон сначала сбрасывает карты с верха колоды; колода пуста — вы сами выбираете карты из руки к сбросу. Рука и колода пусты — потеря сознания и карта стоимостью 0 вместо обычной компенсации.`;
    el.innerHTML = `<div class="result"><div>${monsterCard(r.mon, { big: true })}</div>
        <b class="${r.result === 'lose' ? 'lose' : ''}">${r.result === 'win' ? 'Победа' : r.result === 'chase' ? 'Монстр изгнан' : 'Поражение'}</b>
        <span class="res-sub">${esc(text)}</span>
        <span class="res-why">${why}</span>${btn({ id: 'fResOk', label: 'Продолжить', primary: true, key: 'Enter' })}</div>`;
    $('fResOk').onclick = () => { S.ui.fightResult = null; renderFight(); };
}

/** Visual feedback for fight events (damage numbers, shakes); `prev` marks where the current
 *  fight turn's log lines start for the opponent-turn action feed. */
export function fightEvents(events, prev) {
    const v = S.view;
    for (const e of events) {
        // Store the monotonic log id rather than an object: every WebSocket view is deserialized
        // into new objects, so object identity cannot locate this entry in the next snapshot.
        if (e.k === 'fightStart' || (e.k === 'fightTurn' && e.who === 'witcher')) S.ui.turnMark = prev && prev.log && prev.log.length ? prev.log[prev.log.length - 1].i : null;
        if (e.k === 'monsterHit') { floatNum('fMonCard', '−' + e.n); const c = $('fMonCard'); if (c) { c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); } sfx('hit'); }
        if (e.k === 'witcherHit') {
            // Damage lands on the deck chip (life = deck + hand): float there, flash the panel edge only.
            const duelOpp = v && v.fight && v.fight.kind === 'duel' && e.seat !== focusSeat;
            floatNum(duelOpp ? 'fMonCard' : e.seat === S.you ? 'fDeckChip' : 'fWit', '−' + e.n);
            const c = $(duelOpp ? 'fMonCard' : 'fWit'); if (c) { c.classList.remove('flash-red'); void c.offsetWidth; c.classList.add('flash-red'); }
            bumpChipNow(e.seat === S.you ? 'fDeckChip' : null);
            sfx('hit', 0.1);
        }
        if (e.k === 'monsterAttack') sfx('roar');
        // My combo just resolved: animate the stat CHIPS that actually changed — shield/energy,
        // then barrier, then the next-turn draw — one after another with floating deltas, so it
        // is visible WHAT was added where (the monster's pool shrinks via monsterHit above).
        if (e.k === 'combo' && e.seat === S.you) {
            sfx('card');
            const pp = prev && prev.players && prev.players[S.you];
            const cp = v && v.players[S.you];
            let t = 60;
            if (pp && cp) {
                const dShield = cp.shield - pp.shield;
                if (dShield) { bumpChip('fShieldChip', `${dShield > 0 ? '+' : '−'}${Math.abs(dShield)} ${isMage(cp) ? 'энергии' : 'щита'}`, dShield > 0 ? 'green' : 'purple', t); t += 260; }
                const dB = (cp.barrier || 0) - (pp.barrier || 0);
                if (dB > 0) { bumpChip('fBarrierChip', `+${dB} барьер`, 'green', t); t += 260; }
            }
            const ndp = cp && v.fight ? endDrawPreview(v, cp, v.fight, null) : null;
            if (ndp) bumpChip('fDrawChip', `добор ${ndp.n}`, 'green', t);
        }
        // The opponent's combo resolving: slam its cards across the top of the screen once.
        if (e.k === 'combo' && e.seat !== S.you && v && v.fight && v.fight.kind === 'duel') {
            replayAttack(e.ids || []);
        }
        if (e.k === 'monsterAttack' && v && v.fight && v.fight.kind !== 'duel' && v.fight.seat === S.you) {
            const host = document.createElement('div');
            host.className = 'atk-replay panel';
            host.innerHTML = `<div class="stage-label">Атака монстра</div>${e.type === 'special' && e.id ? specialCard(e.id, v.fight.mon, { small: true }) : attackCard(e.id, e.type, { small: true })}`;
            document.body.appendChild(host);
            setTimeout(() => host.remove(), 2600);
        }
    }
}
/** Top-of-screen replay of an opponent's just-resolved combo. */
function replayAttack(ids) {
    if (!ids.length) return;
    const host = document.createElement('div');
    host.className = 'atk-replay panel';
    host.innerHTML = `<div class="stage-label">Комбинация соперника ударила вас</div><div class="stage-row" style="display:flex;gap:6px">${ids.map(id => actionCard(id, { small: true })).join('')}</div>`;
    document.body.appendChild(host);
    setTimeout(() => host.remove(), 3000);
}
/** Pulse one stat chip (scale bounce) — targeted, so the eye lands on the number that changed. */
function bumpChipNow(id) {
    if (!id) return;
    const el = $(id); if (!el) return;
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
}
/** Delayed chip pulse with a floating delta label (staged combo resolution). */
function bumpChip(id, text, cls, delay) {
    setTimeout(() => { bumpChipNow(id); if (text) floatNum(id, text, cls); }, delay);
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
