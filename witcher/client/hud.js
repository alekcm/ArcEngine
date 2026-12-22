// Table HUD: participants, phase bar, monsters, card row, actions with reasons, hand, own
// tableau, log/chat, move payment and the map tooltip.
import { S, $, cmd, send, me, btn, toast, askText, askConfirm } from './ctx.js';
import { PLAN, stepBack } from './plan.js';
import { bombOf } from '/shared/data/bombs-data.mjs';
import { icon, TERRAIN_COLOR, SKILL_ICON } from './icons.js';
import { actionCard, monsterCard, elixirCard, bombCard, eventCard, mutagenCard, trophyLabel, trophyCard, artCss, esc, fxText, monsterText, bigMonsterCard, bigMonsterBack, monsterDetails, legendCard, legendDetails } from './cards.js';
import { BIG, ROMAN as VROMAN, vulnText } from '/shared/data/vuln-data.mjs';
import { MUTAGEN } from '/shared/data/trail-data.mjs';
import { ARMOR, LEG_MOVE } from '/shared/data/legend-data.mjs';
import { GIFT, GIFT_SECOND, TRACK_TOP, calmRange, dangerRange } from '/shared/data/skellige-data.mjs';
import { EVENTS, questLabel } from '/shared/data/events-data.mjs';
import { SCHOOLS, SKILLS, SKILL_NAME, skillName, isMage, TERRAIN_NAME, COLOR_NAME, ROW_MODS, LOC_ACTION_TEXT, LOC_ACTIONS, TROPHIES_TO_WIN, GAME_MODES, HOUSE_RULES, trailOn, potionName, mutagenName, elixirCategory, mutagenCategory, altOn, normalizeBalance } from '/shared/data/rules-data.mjs';
import { CARDS, LOC, MONSTER, POTION } from '/shared/engine/util.mjs';
import { movePaymentError } from '/shared/engine/turn.mjs';
import { isMuted, setMuted, sfx } from './sound.js';
import { schoolInfoHtml } from './character-info.js';
import { pokerHintHtml } from './poker.js';
import { renderPrompt } from './prompt.js';

const WIN = TROPHIES_TO_WIN || 4;
const skillIc = { combat: 'combat', defense: 'defense', alchemy: 'alchemy', spec: 'spec' };

/** Which option of a quest card gave the quest (the other one was never read). */
function questPick(id) {
    const ev = EVENTS[id];
    if (!ev || !ev.a) return '';
    return JSON.stringify(ev.a.fx || []).includes('"quest"') ? 'a' : 'b';
}
export function renderHud() {
    const v = S.view;
    if (!v) return;
    renderPlayers(v);
    renderTop(v);
    renderTools();
    renderMonsters(v);
    renderRow(v);
    renderActions(v);
    renderHand(v);
    renderLog(v);
    renderPay(v);
}

// ---------------------------------------------------------------------------------------------
function renderPlayers(v) {
    const box = $('players');
    const st = box.scrollTop;   // a re-render must not lose the scroll of a long table
    const act = v.turn ? v.turn.seat : -1;
    box.innerHTML = v.players.map(p => {
        const sc = SCHOOLS[p.school];
        const tr = Array.from({ length: WIN }, (_, i) => `<i class="${i < p.track ? 'on' : ''}"></i>`).join('');
        const tracks = ['forest', 'mountain', 'water'].map(t => `<span class="c-${t}" title="Жетон следа: ${TERRAIN_NAME[t]}"><img class="terrain-token ${p.trackTokens[t] ? 'on' : ''}" src="assets/tokens/${t}.png" alt=""></span>`).join('');
        return `<div class="pl panel ${p.seat === act ? 'active' : ''} ${p.seat === S.you ? 'me' : ''}" style="--sc:${sc.color}" data-seat="${p.seat}" title="Нажмите, чтобы посмотреть информацию о персонаже">
            <div class="hd">${p.bot ? icon('bot', '', 'Бот') : ''}<span class="nm">${esc(p.name)}</span><small style="color:var(--dim)">${esc(sc.name)} · ур. ${p.level}</small><button type="button" class="pl-info" data-player-info="${p.seat}" aria-label="Информация о персонаже ${esc(p.name)}" title="Способность и уровни специализации">?</button></div>
            <div class="stats">
                <span class="c-gold" title="Золото">${icon('coin')}${p.gold}</span>
                <span title="Карты в руке">${icon('hand')}${p.handCount}</span>
                <span title="Колода">${icon('deck')}${p.deckCount}</span>
                ${isMage(p) ? `<span class="c-shield" title="Энергия (вне битвы — до уровня мудрости)">${icon('wisdom')}${p.shield}</span>` : `<span class="c-shield" title="Щит">${icon('shield')}${p.shield}</span>`}
                <span title="${esc(elixirCategory(v, p) + (p.elixirs.length ? ': ' + p.elixirs.map(id => potionName(v, p, id) + ((p.recipes || []).includes(id.split('#')[0]) ? ' (улучш.)' : '')).join(', ') : ''))}" style="color:#7fd0b4">${icon('elixir')}${p.elixirs.length}</span>
                ${(p.bombs || []).length ? `<span title="Бомбы: ${esc(p.bombs.map(b => bombOf(b).name).join(', '))}" class="c-bomb">${icon('bomb')}${p.bombs.length}</span>` : ''}
                ${(p.mutagens || []).length ? `<span title="${esc(mutagenCategory(v, p))}: ${esc(p.mutagens.map(m => mutagenName(v, p, m)).join(', '))}" style="color:#9fd6e6">${icon('alchemy')}${p.mutagens.length}</span>` : ''}
                ${(p.vulns || []).length ? `<span class="c-vuln" title="Жетоны уязвимостей (лицом вверх): ${esc(p.vulns.map(x => TERRAIN_NAME[x.terrain] + ' ' + VROMAN[x.n - 1]).join(', '))}">${icon('skull')}${p.vulns.length}</span>` : ''}
                ${v.legend ? `<span title="Жетоны руин: каждый сбрасывает карту из запаса жизни легендарного монстра" style="color:#c8b898">${icon('skull')}${p.ruinCount != null ? p.ruinCount : (p.ruins || []).length}</span>` : ''}
                ${(p.gifts || []).length ? `<span title="Дары Дагона:\n${esc(p.gifts.map(g => '• ' + GIFT[g].text).join('\n') + '\n' + GIFT_SECOND)}" style="color:#6fc7cf">${icon('elixir')}${p.gifts.length}</span>` : ''}
                ${p.skToken ? `<span title="Жетон следа Дагона: в битве с Дагоном вы ходите первым" style="color:#6fc7cf"><img class="hud-token" src="assets/tokens/dagon.png" alt="">Д</span>` : ''}
                ${p.secretCount ? `<span title="Тайные события (зачитает другому игроку)">${icon('card')}${p.secretCount}</span>` : ''}
                <span class="tracks">${tracks}</span>
            </div>
            <div class="skills">${SKILLS.map(s => `<span title="${skillName(p, s)}">${icon(isMage(p) && s === 'defense' ? 'wisdom' : skillIc[s])}${p.skills[s]}</span>`).join('')}</div>
            <div class="troph" title="${esc(p.trophies.map(trophyLabel).join(', ') || 'Трофеев нет')}">${tr}<small>${p.track}/${WIN} трофеев${v.legend ? ` · броня ${ARMOR[v.legend.side][Math.min(4, p.track)]}` : ''}</small></div>
        </div>`;
    }).join('');
    box.scrollTop = st;
    for (const el of box.querySelectorAll('.pl')) el.onclick = () => openPlayer(Number(el.dataset.seat));
    for (const b of box.querySelectorAll('[data-player-info]')) b.onclick = (e) => { e.stopPropagation(); openPlayer(Number(b.dataset.playerInfo)); };
}

function renderTop(v) {
    const t = v.turn;
    const p = t ? v.players[t.seat] : null;
    const ph = !t ? 0 : v.fight ? 2 : t.phase;
    const step = (n, label, tip) => `<span class="${ph === n ? 'on' : ph > n ? 'done' : ''}"${tip ? ` title="${esc(tip)}"` : ''}>${label}</span>`;
    $('topbar').innerHTML = `<span class="round">Раунд ${v.round}</span>
        ${p ? `<span class="who" style="--sc:${SCHOOLS[p.school].color}"><i></i><span class="nm">${esc(p.name)}</span></span>` : ''}
        <div class="phases">${step(1, 'I. Путь', 'Перемещение и действие локации')}${step(2, v.fight ? 'II. Битва' : 'II. Действие', 'II: битва, медитация или исследование')}${step(3, 'III. Развитие', 'Добор до 3 карт и покупка карты из ряда')}</div>
        ${S.you != null && v.players[S.you] ? btn({ id: 'topDeck', label: 'Моя колода', icon: icon('deck'), small: true, title: 'Все карты колоды, вместе с рукой и сбросом' }) : ''}
        ${v.solo ? '<span class="solotag" style="color:var(--dim)">Одиночная игра</span>' : ''}${modeTag(v)}`;
    const deck = $('topDeck'); if (deck) deck.onclick = () => openMyDeck();
}
/** Mode badge with the active house rules in its tooltip; the alt balance gets its own mark. */
function modeTag(v) {
    if (!v.mode) return '';
    const on = HOUSE_RULES.filter(r => v.rules && v.rules[r.id]).map(r => '• ' + r.name).join('\n');
    const bal = normalizeBalance(v.balance) === 'alt' ? `<span class="modetag" title="${esc('Альтернативный баланс: Сражение и Алхимия по новым правилам, добор по уровню, трофей Дагона считается')}">Альт-баланс</span>` : '';
    return `<span class="modetag" title="${esc(GAME_MODES[v.mode].name + (on ? '\nПравила стола:\n' + on : '\nБез правил стола'))}">${v.mode === 'mmr' ? 'MMR' : 'Кастомная'}</span>${bal}`;
}

function renderTools() {
    const u = S.undo || {};
    const canUndo = u.depth > 0 && (u.self || S.host);
    $('tools').innerHTML = [
        btn({ id: 'tSide', label: '', icon: icon('chat'), small: true, title: 'Открыть или закрыть журнал и чат' }),
        btn({ id: 'tRow', label: '', icon: icon('card'), small: true, key: 'R', title: 'Ряд карт' }),
        btn({ id: 'tUndo', label: '', icon: icon('undo'), small: true, key: 'Z', title: PLAN.mode ? 'Отменить шаг заготовки' : `Отменить: ${u.label || ''}`, why: PLAN.mode ? (PLAN.cmds.length ? null : 'В заготовке нет шагов') : canUndo ? null : (u.depth ? 'Отменить чужое или открывшее скрытое действие может только хозяин стола' : 'Нечего отменять') }),
        S.host ? btn({ id: 'tSave', label: '', icon: icon('save'), small: true, title: 'Сохранить партию' }) : '',
        S.host ? btn({ id: 'tLobby', label: 'Лобби', small: true, title: 'Завершить партию и вернуться в лобби (сохраните её перед этим)' }) : '',
        btn({ id: 'tSound', label: '', icon: icon(isMuted() ? 'mute' : 'sound'), small: true, title: 'Звук' }),
        btn({ id: 'tHelp', label: '', icon: icon('help'), small: true, key: 'F1', title: 'Справка и горячие клавиши' }),
    ].join('');
    const on = (id, f) => { const e = $(id); if (e) e.onclick = f; };
    on('tSide', () => { const side = $('side'); side.classList.toggle('hidden'); $('tSide').setAttribute('aria-expanded', String(!side.classList.contains('hidden'))); });
    $('tSide').setAttribute('aria-expanded', String(!$('side').classList.contains('hidden')));
    on('tRow', () => { S.ui.rowOpen = !S.ui.rowOpen; renderRow(S.view); });
    // In rehearsal the undo button steps the draft back (like Z) — a real undo here would
    // restore a snapshot on the shared table for everyone.
    on('tUndo', () => { if (PLAN.mode) { if (PLAN.cmds.length) stepBack(); } else send({ t: 'undo' }); });
    on('tSave', () => { askText('Название сохранения', '', 'Сохранить').then(n => { if (n !== null) send({ t: 'save', name: n }); }); });
    on('tLobby', () => { askConfirm('Вернуться в лобби?', 'Несохранённая партия будет потеряна (автосохранение — в списке сохранений).', 'В лобби').then(ok => { if (ok) send({ t: 'newGame' }); }); });
    on('tSound', () => { setMuted(!isMuted()); renderTools(); });
    on('tHelp', () => openHelp());
}

/** Numbers of my vulnerability tokens of a terrain. */
const myVulns = (v, terrain) => ((me() || {}).vulns || []).filter(x => x.terrain === terrain).map(x => x.n);

function monsterPanel({ kind, id, name, level = '', loc, terrain, slotIndex = null, description = '', traceCount = null, side = '', cityLabel = null, dagonTrack = null, practice = false }) {
    const place = cityLabel || LOC[loc]?.name || 'место неизвестно';
    const levelBadge = level ? `<span class="lvb">${esc(level)}</span>` : '';
    const sideBadge = side ? `<span class="lvb">${esc(side)}</span>` : '';
    // The legendary monster's panel shows no terrain icon (its location button already names the place).
    const terrainMark = terrain && kind !== 'legend' ? `<span class="terrain-glyph" title="${esc(TERRAIN_NAME[terrain] || '')}">${icon(terrain, 'c-' + terrain)}</span>` : '';
    const traces = traceCount == null ? '' : `<span class="monster-traces" title="Жетоны следа игроков">${icon('track')} ${traceCount}</span>`;
    const locButton = dagonTrack == null
        ? `<button class="monster-city" type="button" data-focus-city="${loc}" title="Переместить камеру к городу: ${esc(place)}">${esc(place)}</button>`
        : `<button class="monster-city" type="button" data-focus-dagon="${dagonTrack}" title="Переместить камеру к текущему участку пути Дагона">${esc(place)}</button>`;
    return `<div class="mslot panel monster-panel ${kind === 'legend' ? 'legend' : ''}" data-monster-card="${kind}" data-monster-id="${esc(id)}" data-monster-loc="${loc}" ${kind === 'regular' ? `data-slot="${slotIndex}"` : ''} ${practice ? 'data-practice' : ''} style="--tc:${kind === 'legend' ? '#b07a2a' : kind === 'dagon' ? '#2a7f86' : TERRAIN_COLOR[terrain] || '#8a7a6a'}" role="button" tabindex="0" aria-label="Открыть подробности: ${esc(name)}">
        <div class="mini" style="background-image:${artCss(id, kind === 'dagon' ? '#1d3a44' : '#5a2a2a', 'skull')}"></div>
        <div class="inf"><div class="monster-head"><b>${esc(name)}</b>${levelBadge}${sideBadge}${terrainMark}${traces}${locButton}</div>
        ${description ? `<small class="monster-description">${description}</small>` : ''}</div></div>`;
}

function renderMonsters(v) {
    const p = me();
    const L = v.legend;
    const legend = L ? (() => {
        const mon = MONSTER[L.mon];
        const arm = ARMOR[L.side] || ARMOR.B;
        const armor = p ? arm[Math.max(0, Math.min(4, p.track))] : null;
        const ruins = p ? (p.ruins || []).length : 0;
        const move = L.lastMove && LEG_MOVE[L.lastMove];
        const note = `${icon('shield')} Броня ${armor == null ? '—' : armor} · ${move ? `маршрут: ${esc(LOC[move.main]?.name || '')} → ${esc(LOC[move.second]?.name || '')}` : `до перемещения: ${L.moveDeck} карт`}${ruins ? ` · руин: ${ruins}` : ''}`;
        return monsterPanel({ kind: 'legend', id: L.mon, name: mon?.name || 'Легендарный монстр', level: 'Легенда', side: L.side, loc: L.loc, terrain: LOC[L.loc]?.terrain,
            description: `${note}<br>${esc(monsterText(mon?.ability || '', isMage(p)))}` });
    })() : '';
    const sk = v.sk;
    const dagon = sk ? monsterPanel({ kind: 'dagon', id: 'DAGON', name: 'Дагон', level: `${Math.min(sk.track + 1, 4)}/4`, loc: 30, terrain: LOC[30]?.terrain,
        cityLabel: `Трек Дагона · участок ${Math.min(sk.track + 1, 4)}`,
        dagonTrack: sk.track,
        description: `${sk.track >= TRACK_TOP ? 'Активен' : 'Неактивен'} · ${sk.track >= TRACK_TOP ? 'В океане всегда опасно' : `Спокойно ${calmRange(sk.track)}, опасно ${dangerRange(sk.track)}`}` }) : '';
    const regular = v.slots.map((slot, i) => {
        if (!slot.mon) return `<div class="mslot panel"><div class="mini" style="background:#0005"></div><div class="inf"><div class="monster-head"><b style="color:var(--dim)">Нет монстра</b><span class="terrain-glyph">${icon(slot.terrain, 'c-' + slot.terrain)}</span></div></div></div>`;
        const mon = MONSTER[slot.mon];
        const hunters = (v.players || []).reduce((n, player) => n + (player.trackTokens?.[slot.terrain] || 0), 0);
        const vuln = !slot.practice && (v.vulnBoard || []).find(x => x.terrain === slot.terrain);
        const vulnNote = vuln ? ` · <button class="monster-trace-location" type="button" data-focus-trace-token="${vuln.loc}" title="Показать локацию жетона выслеживания">Жетон выслеживания — ${esc(LOC[vuln.loc]?.name || '')}</button>` : '';
        return monsterPanel({ kind: 'regular', practice: slot.practice, id: slot.mon, name: mon.name, level: ['', 'I', 'II', 'III'][mon.level], loc: slot.token, terrain: slot.terrain,
            traceCount: hunters, slotIndex: i, description: `${esc(monsterText(mon.ability, isMage(p)))}${vulnNote}` });
    }).join('');
    $('monsters').innerHTML = legend + dagon + regular;

    // One interaction path for ordinary monsters, Dagon and the legendary monster.
    const panel = $('monsters');
    panel.onclick = (event) => {
        const city = event.target.closest('[data-focus-city]');
        if (city) {
            event.stopPropagation();
            S.board?.focusCity(Number(city.dataset.focusCity), 7.5);
            return;
        }
        const traceToken = event.target.closest('[data-focus-trace-token]');
        if (traceToken) {
            event.stopPropagation();
            S.board?.focusCity(Number(traceToken.dataset.focusTraceToken), 7.5);
            return;
        }
        const dagonTrack = event.target.closest('[data-focus-dagon]');
        if (dagonTrack) {
            event.stopPropagation();
            S.board?.focusDagonTrack(Number(dagonTrack.dataset.focusDagon), 7.5);
            return;
        }
        const card = event.target.closest('[data-monster-card]');
        if (!card) return;
        const loc = Number(card.dataset.monsterLoc);
        const kind = card.dataset.monsterCard;
        // Open the card first: a camera failure must never swallow the click (the panel called
        // non-existent focusCity/focusDagonTrack before, throwing before the card could open).
        openMonsterCard(kind, Number(card.dataset.slot));
        try {
            if (kind === 'dagon') S.board?.focusDagonTrack(v.sk?.track ?? 0, 7.5);
            else S.board?.focusCity(loc, 7.5);
        } catch { /* the card is already open; the camera is best-effort */ }
    };
    panel.onkeydown = (event) => {
        if ((event.key === 'Enter' || event.key === ' ') && !event.target.closest('[data-focus-city], [data-focus-trace-token]') && event.target.closest('[data-monster-card]')) {
            event.preventDefault();
            event.target.closest('[data-monster-card]').click();
        }
    };
}

export function renderRow(v) {
    const el = $('row');
    el.classList.toggle('open', !!S.ui.rowOpen);
    if (!S.ui.rowOpen) return;
    const cells = (row) => row.map((id, i) => id ? actionCard(id, { small: true, cost: Math.max(0, CARDS[id].cost + ROW_MODS[i]), mod: ROW_MODS[i], hideMod: true }) : '<div class="card small blank" style="opacity:.2"></div>').join('');
    // «Чародеи» (mixed game): the mage row lies above the normal one; taking a card removes the
    // card of the same position from the other row.
    el.innerHTML = (v.mrow ? `<div class="ttl"><span>Ряд чародеев · карта той же позиции в другом ряду уходит из игры</span><span>${icon('deck')} ${v.mactionDeck}</span></div>
        <div class="cards">${cells(v.mrow)}</div>` : '') + `<div class="ttl"><span>${v.mrow ? 'Ряд ведьмаков' : 'Ряд карт'} · модификаторы стоимости слева направо</span><span>${icon('deck')} ${v.actionDeck}</span></div>
        <div class="cards">${cells(v.row)}</div>`;
}

// ---------------------------------------------------------------------------------------------
function renderActions(v) {
    const o = S.options;
    const p = me();
    const box = $('actions');
    const hint = $('hint');
    if (!p || !o || v.fight || v.prompt || v.stage === 'over') {
        box.classList.add('hidden');
        const act = v.turn ? v.players[v.turn.seat] : null;
        hint.textContent = v.stage === 'over' ? ''
            : v.prompt && v.prompt.seat !== S.you ? `Ждём: ${v.players[v.prompt.seat].name} — ${v.prompt.title || 'решение'}`
            : v.waiting && v.waiting.length ? `Фаза III начнётся, когда доиграют: ${v.waiting.join(', ')}`
            : act && act.seat !== S.you && !v.fight ? `Ходит ${act.name}` : '';
        return;
    }
    box.classList.remove('hidden');
    if (S.ui.pay) { box.classList.add('hidden'); hint.textContent = ''; return; }
    if (!o.acting) { box.classList.add('hidden'); hint.textContent = v.turn ? `Ходит ${v.players[v.turn.seat].name}` : ''; return; }
    const t = v.turn;
    const parts = [];
    // Location action
    const L = o.loc;
    if (L && L.kind) {
        if (L.kind === 'school' && !L.err) {
            for (const c of L.choices) parts.push(btn({ label: `${esc(c.label)} · ${c.cost}`, icon: icon(isMage(p) && c.id === 'defense' ? 'wisdom' : skillIc[c.id]), why: c.err, data: `data-loc-skill="${c.id}"` }));
        } else if (L.kind === 'hunt' && !L.err) {
            for (const c of L.choices) parts.push(btn({ label: `Выследить: ${esc(c.label)}`, icon: icon('track'), why: c.err, data: `data-loc-slot="${c.id}"` }));
            parts.push(btn({ label: 'Только +1 золото', icon: icon('coin'), data: 'data-loc-slot=""' }));
        } else {
            parts.push(btn({ label: esc(locLabel(L, p)), icon: icon(locIcon(L.kind)), why: L.err, data: 'data-loc="1"', key: 'T' }));
        }
        parts.push('<span class="sep"></span>');
    }
    // Quests (База.md p. 17): optional, in phase I, before or after the location action.
    for (const q of o.quests || []) parts.push(btn({ label: `Задание: ${esc(q.label)}`, icon: icon('explore'), why: q.err, data: `data-quest="${q.i}"`, primary: !q.err, key: q.err ? '' : 'Q' }));
    if ((o.quests || []).length) parts.push('<span class="sep"></span>');
    // Kept cards that move the witcher (Лошадь, гильдия купцов): once per turn, in phase I.
    for (const g of o.gearMoves || []) parts.push(btn({ label: esc(g.label), icon: icon('move'), why: g.err, data: `data-gmove="${esc(g.key)}"` }));
    if ((o.gearMoves || []).length) parts.push('<span class="sep"></span>');
    // «Легендарная охота»: «Прогнать» (phase I, only where the legend stands).
    // «Скеллиге», gift 02: water travel along the Continent.
    if (o.gift02 && !/водной локации|Уже/.test(o.gift02.err || '')) parts.push(btn({ label: 'Дар Дагона: в другую водную локацию', icon: icon('move'), why: o.gift02.err, data: 'data-g02="1"' }), '<span class="sep"></span>');
    if (o.chase && o.chase.here) parts.push(btn({ label: 'Прогнать монстра (сбросить 1 карту)', icon: icon('move'), why: o.chase.err, data: 'data-chase="1"' }), '<span class="sep"></span>');
    // Poker with witchers met here (pp. 13–14): phase I, after moving in.
    for (const k of o.pokers || []) parts.push(btn({ label: esc(k.label), icon: icon('poker'), why: k.err, data: `data-wpoker="${k.seat}"` }));
    if ((o.pokers || []).length) parts.push('<span class="sep"></span>');
    // Репетиция заготовки касается только фазы I: кнопок фазы II в ней нет.
    for (const a of PLAN.mode ? [] : o.phase2) {
        if (a.id === 'meditate' && a.err) continue;
        if (a.id === 'legend' && a.err && !(v.legend && v.legend.loc === p.loc)) continue;
        const ic = a.id === 'fight' || a.id === 'legend' || a.id === 'skFight' || a.id.startsWith('duel-') ? 'sword' : a.id === 'meditate' ? 'meditate' : a.id === 'endExplore' || a.id === 'skipPhase2' ? 'card' : 'explore';
        const key = a.id === 'fight' ? 'F' : a.id === 'meditate' ? 'M' : a.id === 'endExplore' || a.id === 'skipPhase2' ? 'E' : '';   // exploring: mouse only
        let why = a.err;
        if (!why && a.id !== 'fight' && !t.moved && o.moves.length) why = null;
        parts.push(btn({ label: esc(a.label), icon: icon(ic), why, primary: (a.id === 'fight' || a.id === 'legend' || a.id === 'skFight') && !a.err, data: `data-p2="${a.id}"`, key }));
    }
    box.innerHTML = parts.join('');
    hint.textContent = PLAN.mode ? (t.moved ? 'Заготовка: можно выполнить действие локации — каждый шаг запишется, фаза II начнётся уже в свой ход' : 'Заготовка фазы I: кликните подсвеченную локацию на карте — шаг запишется в заготовку')
        : t.afterExplore ? 'Событие переместило вас: можно выполнить действие этой локации, затем — фаза III'
        : !t.moved ? 'Фаза I: переместитесь — кликните подсвеченную локацию на карте (или сразу выберите действие фазы II)'
        : L && L.kind && !L.err ? 'Можно выполнить действие локации, затем выберите действие фазы II' : 'Выберите действие фазы II: битва, медитация или исследование';
    for (const b of box.querySelectorAll('[data-loc]')) b.onclick = () => cmd({ t: 'loc' }, 'действие локации');
    for (const b of box.querySelectorAll('[data-loc-skill]')) b.onclick = () => cmd({ t: 'loc', skill: b.dataset.locSkill }, 'тренировка');
    for (const b of box.querySelectorAll('[data-loc-slot]')) b.onclick = () => cmd({ t: 'loc', slot: b.dataset.locSlot === '' ? undefined : Number(b.dataset.locSlot) }, 'выслеживание');
    for (const b of box.querySelectorAll('[data-p2]')) b.onclick = () => phase2(b.dataset.p2);
    for (const b of box.querySelectorAll('[data-wpoker]')) b.onclick = () => cmd({ t: 'wpoker', seat: Number(b.dataset.wpoker) }, 'покер');
    for (const b of box.querySelectorAll('[data-gmove]')) b.onclick = () => cmd({ t: 'gearMove', key: b.dataset.gmove }, 'перемещение');
    for (const b of box.querySelectorAll('[data-g02]')) b.onclick = () => cmd({ t: 'skGift02' }, 'дар Дагона');
    for (const b of box.querySelectorAll('[data-chase]')) b.onclick = () => cmd({ t: 'chase' }, 'прогнать');
    for (const b of box.querySelectorAll('[data-quest]')) b.onclick = () => cmd({ t: 'quest', i: Number(b.dataset.quest) }, 'задание');
}
export function phase2(id) {
    const o = S.options; if (!o) return;
    const a = o.phase2.find(x => x.id === id);
    if (!a) return;
    if (a.err) { toast(a.err); return; }
    if (id === 'fight') cmd({ t: 'fight' }, 'битва');
    else if (id === 'legend') cmd({ t: 'legend' }, 'битва с легендарным монстром');
    else if (id === 'skFight') cmd({ t: 'skFight' }, 'битва в локации Дагона');
    else if (id.startsWith('duel-')) cmd({ t: 'duel', seat: a.seat }, 'битва ведьмаков');
    else if (id === 'endExplore') cmd({ t: 'endExplore' }, 'фаза III');
    else if (id === 'skipPhase2') cmd({ t: 'skipPhase2' }, 'фаза III');
    else if (id === 'meditate') {
        if (a.trophies.length === 1) cmd({ t: 'meditate', trophy: a.trophies[0] }, 'медитация');
        else openChoice('Медитация', 'Какой трофей навыка взять?', a.trophies.map(tid => ({ id: tid, label: trophyLabel({ kind: 'skill', id: tid }, !!SCHOOLS[S.view.players[S.you]?.school]?.mage) })), (c) => cmd({ t: 'meditate', trophy: c }, 'медитация'));
    } else cmd({ t: 'explore', deck: id === 'explore-city' ? 'city' : 'wild' }, 'исследование');
}
function locLabel(L, p) {
    switch (L.kind) {
        case 'raise': return `${LOC[p.loc].name}: ${skillName(p, L.skill)} +1`;
        case 'poker': return `${LOC[p.loc].name}: покер с горожанами`;
        case 'elixir': return `${LOC[p.loc].name}: взять ${altOn(S.view) && isMage(p) ? 'алхимический состав' : 'эликсир'}`;
        case 'poor': return `${LOC[p.loc].name}: нищие кварталы`;
        case 'swap': return `${LOC[p.loc].name}: обмен карты`;
        case 'school': return `${LOC[p.loc].name}: тренировка`;
        case 'hunt': return `${LOC[p.loc].name}: выслеживание`;
    }
    return L.text || 'Действие локации';
}
const locIcon = (k) => ({ raise: 'level', poker: 'poker', elixir: 'elixir', poor: 'coin', swap: 'card', school: 'school', hunt: 'track' }[k] || 'spec');
export function doLocAction() { const L = S.options && S.options.loc; if (L && L.kind && !L.err && !['school', 'hunt'].includes(L.kind)) cmd({ t: 'loc' }, 'действие локации'); else if (L && L.err) toast(L.err); }

// ---------------------------------------------------------------------------------------------
function inspectHandCard(id) {
    const c = CARDS[id];
    if (!c) return;
    const links = (c.links || []).map((l) => `<li><b>${esc(COLOR_NAME[l.color] || l.color)}</b> — ${esc(fxText(l.fx))}${l.cond ? ` <span class="char-note">(${esc(fxText(l.cond.fx))})</span>` : ''}</li>`).join('');
    const extra = c.extra ? `<p><b>Дополнительный эффект:</b> ${esc(fxText(c.extra.fx))} · ${c.extra.all ? 'вся энергия' : `${c.extra.cost} энергии`}</p>` : '';
    const text = `<div class="handcard-view">${actionCard(id, { cls: 'buy' })}<div class="handcard-rules">
        <p><b>${esc(COLOR_NAME[c.color] || 'Карта')}</b>${TERRAIN_NAME[c.terrain] ? ` · ${esc(TERRAIN_NAME[c.terrain])} местность` : ''} · ${c.burn ? 'убрать карту из руки из игры' : `стоимость ${c.cost}`}</p>
        <p>${esc(fxText(c.fx))}</p>${extra}${c.text ? `<p>${esc(c.text)}</p>` : ''}
        ${links ? `<h3>Связки</h3><ul>${links}</ul>` : ''}
    </div></div>`;
    openViewer(c.name, text);
}

function renderHand(v) {
    const p = me();
    const el = $('hand');
    if (!p || !p.hand || v.fight) { el.innerHTML = ''; return; }
    // Fit the row between the side panels: the wider the hand, the smaller the printed cards.
    const bw = $('bottom').clientWidth || 900;
    const hcw = Math.max(76, Math.min(128, Math.floor((bw - 24) / Math.max(1, p.hand.length)) + 6));
    el.style.setProperty('--hcw', hcw + 'px');
    el.style.setProperty('--hch', Math.round(hcw * 199 / 128) + 'px');
    el.style.setProperty('--hk', (hcw / 579).toFixed(4));
    const pay = S.ui.pay;
    // A cards prompt paid from my hand (phase III buy/discard, …): pick right here.
    const pr = v.prompt;
    const hp = !pay && pr && pr.kind === 'cards' && !pr.foreign && !pr.recipe && !pr.ordered && pr.ui !== 'combo'
        && (v.players[pr.seat] && v.players[pr.seat].hand || []).length && pr.ids.every(id => p.hand.includes(id)) ? pr : null;
    el.innerHTML = p.hand.map(id => {
        let cls = '';
        if (pay) {
            cls = 'pick';
            if (pay.route ? CARDS[id]?.special === 'portal' : !movePaymentError(v, p, pay.to, [id], 0, pay.via, null)) cls += ' can';
        } else if (hp) cls = hp.ids.includes(id) ? 'pick' : 'dim';
        return actionCard(id, { sel: (pay && pay.cards.includes(id)) || (hp && S.ui.sel.includes(id)), cls });
    }).join('');
    for (const c of el.querySelectorAll('.card')) c.onclick = () => {
        const id = c.dataset.id;
        if (hp && hp.ids.includes(id)) {
            const sel = S.ui.sel;
            if (sel.includes(id)) sel.splice(sel.indexOf(id), 1); else { sel.push(id); if (sel.length > hp.max) sel.shift(); }
            sfx('card');
            renderHand(S.view); renderPrompt();
            return;
        }
        if (!S.ui.pay) { inspectHandCard(id); return; }
        if (S.ui.pay.route && CARDS[id]?.special !== 'portal') return; // a portal route is paid by Portal only
        const pc = S.ui.pay.cards;
        if (pc.includes(id)) pc.splice(pc.indexOf(id), 1); else { pc.push(id); if (pc.length > 2) pc.shift(); }
        sfx('card');
        // A single matching card pays at once on double click.
        renderHand(S.view); renderPay(S.view);
    };
    for (const c of el.querySelectorAll('.card')) c.ondblclick = () => {
        if (!S.ui.pay) return;
        if (!movePaymentError(v, p, S.ui.pay.to, [c.dataset.id], 0, S.ui.pay.via, S.ui.pay.route)) doMove(S.ui.pay.to, [c.dataset.id], 0, S.ui.pay.route);
    };
}

function renderMine(v) {
    const p = me();
    const el = $('mine');
    if (!p) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const sc = SCHOOLS[p.school];
    const locationName = LOC[p.loc]?.name || 'выбирает начальную локацию';
    el.innerHTML = `<div class="r" style="font-family:var(--serif);font-size:15px;color:${sc.color}"><b style="color:var(--gold2)">${esc(sc.school)}</b> · ${esc(locationName)}</div>
        <div class="r" style="margin-top:4px;color:var(--dim)">Специализация: ${esc(sc.spec)} (${p.skills.spec})</div>
        <div class="elixirs">${p.elixirs.map(e => { const po = POTION[e.split('#')[0]]; const nm = potionName(v, p, e); const up = (p.recipes || []).includes(e.split('#')[0]); return `<span class="el" title="${esc(nm + ': ' + po.text + (up ? ' (улучшенный рецепт)' : ''))}">${icon('elixir', 'c-forest')}${esc(nm)}</span>`; }).join('') || `<span style="color:var(--dim);font-size:12px">${altOn(v) && isMage(p) ? 'Алхимических составов нет' : 'Эликсиров нет'}</span>`}${(p.bombs || []).map(b => { const bd = bombOf(b); return `<span class="el bomb" data-bombcard="${esc(b)}" title="${esc(bd.name + ': ' + bd.text)}">${icon('bomb', 'c-bomb')}${esc(bd.name)}</span>`; }).join('')}</div>
        ${(p.mutagens || []).length ? `<div class="gear muts">${p.mutagens.map(id => `<span class="el" data-mutcard="${esc(id)}" title="${esc(MUTAGEN[id].cond + ' ' + fxText(MUTAGEN[id].fx) + (MUTAGEN[id].alt ? ' или ' + fxText(MUTAGEN[id].alt) : ''))}">${icon('alchemy')}${esc(mutagenName(v, p, id))}</span>`).join('')}</div>` : ''}
        ${(p.vulns || []).length ? `<div class="gear vulns">${p.vulns.map(x => { const sl = v.slots.find(s2 => s2.terrain === x.terrain && s2.mon); return `<span class="el" data-vterrain="${x.terrain}" title="${esc(sl && BIG[sl.mon] ? MONSTER[sl.mon].name + ': ' + vulnText(sl.mon, x.n) : '')}">${icon('skull', 'c-vuln')}${TERRAIN_NAME[x.terrain]} ${VROMAN[x.n - 1]}</span>`; }).join('')}</div>` : ''}
        ${p.gear.length ? `<div class="gear">${p.gear.map(id => `<span class="el" data-gear="${esc(id)}" title="${esc(EVENTS[id].kind + ': ' + EVENTS[id].text)}">${icon(EVENTS[id].kind === 'Спутник' ? 'meditate' : 'combat')}${esc(EVENTS[id].name)}</span>`).join('')}</div>` : ''}
        ${(p.keeps || []).length ? `<div class="gear keeps">${p.keeps.map(k => `<span class="el" data-keep="${esc(k.card)}" data-pick="${k.id.slice(-1) === 'A' ? 'a' : 'b'}" title="${esc(k.text)}">${icon('card')}${esc(k.name)}</span>`).join('')}</div>` : ''}
        ${p.seat === S.you && p.quests.length ? `<div class="gear quests">${p.quests.map(q => `<span class="el" data-qcard="${esc(q.id)}" data-pick="${questPick(q.id)}" title="Задание — ${esc((q.locs || [q.loc]).map(n => LOC[n].name).join(' / '))}">${icon('explore')}${esc(questLabel(q))} → ${esc((q.locs || [q.loc]).map(n => LOC[n].name).join(' / '))}</span>`).join('')}</div>` : ''}
        ${(p.secrets || []).length ? `<div class="gear secrets">${p.secrets.map(id => `<span class="el" data-secret="${esc(id)}" title="${esc(EVENTS[id].trigger ? EVENTS[id].trigger.text : '')}">${icon('card')}Тайное событие ${EVENTS[id].num}</span>`).join('')}</div>` : ''}
        ${p.seat === S.you && (v.traps || []).filter(t => t.owner === p.seat).length ? `<div class="gear traps">${v.traps.filter(t => t.owner === p.seat).map(t => `<span class="el" data-secret="${esc(t.event)}" title="Событие ${EVENTS[t.event].num} для того, кто ${t.on === 'move' ? 'придёт туда' : 'закончит там ход'}">${icon('explore')}Жетон → ${esc(LOC[t.loc].name)}</span>`).join('')}</div>` : ''}
        ${p.seat === S.you && p.hunts.length ? `<div class="r" style="margin-top:6px;font-size:12px;color:var(--dim)">Задания: ${p.hunts.map(h => `${TERRAIN_NAME[h.terrain]} → ${esc(LOC[h.loc].name)} (${h.gold} зол.)`).join(', ')}</div>` : ''}
        <div class="zones">
            ${btn({ id: 'zDeck', label: `Колода ${p.deckCount}`, small: true, icon: icon('deck') })}
            ${btn({ id: 'zDiscard', label: `Сброс ${p.discard.length}`, small: true, icon: icon('card') })}
            ${btn({ id: 'zTroph', label: `Трофеи ${p.trophies.length}`, small: true, icon: icon('trophy') })}
            ${btn({ id: 'zRemoved', label: `Убраны ${p.removed.length}`, small: true })}
        </div>`;
    $('zDeck').onclick = () => openMyDeck();
    $('zDiscard').onclick = () => openViewer('Ваш сброс — сверху первая', p.discard.slice().reverse().map(id => actionCard(id, { small: true })).join('') || 'Пусто');
    $('zRemoved').onclick = () => openViewer('Убраны из игры', p.removed.map(id => actionCard(id, { small: true })).join('') || 'Пусто');
    $('zTroph').onclick = () => openPlayer(p.seat);
    for (const g of el.querySelectorAll('[data-vterrain]')) g.onclick = () => { const sl = v.slots.find(s2 => s2.terrain === g.dataset.vterrain && s2.mon); if (sl && BIG[sl.mon]) openViewer(`${MONSTER[sl.mon].name} — уязвимости`, monsterDetails(sl.mon, { have: myVulns(v, sl.terrain), owner: p })); };
    for (const g of el.querySelectorAll('[data-secret]')) g.onclick = () => openViewer(`Событие ${EVENTS[g.dataset.secret].num} — зачитаете другому игроку`, `<div style="display:flex;gap:14px;justify-content:center">${eventCard(g.dataset.secret, { stage: 'full' })}</div>`);
    for (const g of el.querySelectorAll('[data-mutcard]')) g.onclick = () => openViewer(mutagenCategory(S.view, p), `<div style="display:flex;gap:14px;justify-content:center">${mutagenCard(g.dataset.mutcard, { cls: 'big', owner: p })}</div>`);
    for (const g of el.querySelectorAll('[data-bombcard]')) g.onclick = () => openViewer('Бомба', `<div style="display:flex;gap:14px;justify-content:center">${bombCard(g.dataset.bombcard, { cls: 'big' })}</div>`);
    for (const g of el.querySelectorAll('[data-gear],[data-qcard],[data-keep]')) g.onclick = () => openViewer(g.dataset.gear ? EVENTS[g.dataset.gear].kind : g.dataset.keep ? 'Карта перед вами' : 'Задание', `<div style="display:flex;gap:14px;justify-content:center">${eventCard(g.dataset.gear || g.dataset.qcard || g.dataset.keep, g.dataset.pick ? { stage: 'outcome', pick: g.dataset.pick, mage: isMage(p) } : { stage: 'full', mage: isMage(p) })}</div>`);
}

let logLen = 0, logLastId = null;
function renderLog(v) {
    const el = $('log');
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 30;
    el.innerHTML = v.log.slice(-250).map(l => `<div class="${l.kind || ''}">${esc(l.t)}</div>`).join('');
    const lastId = v.log.length ? v.log[v.log.length - 1].i : null;
    if (atBottom || v.log.length !== logLen || lastId !== logLastId) el.scrollTop = el.scrollHeight;
    logLen = v.log.length;
    logLastId = lastId;
}
export function renderChat() {
    const el = $('chat');
    el.innerHTML = S.chat.map(m => `<div><b style="color:var(--gold2)">${esc(m.from)}:</b> ${esc(m.text)}</div>`).join('');
    el.scrollTop = el.scrollHeight;
}

// ---------------------------------------------------------------------------------------------
// Movement
// ---------------------------------------------------------------------------------------------
export function startMove(to) {
    const o = S.options, v = S.view, p = me();
    if (!o || !p || !o.moves.some(m => m.to === to)) return false;
    // A single matching card in hand: suggest it, but let the player choose.
    const mv = o.moves.find(m => m.to === to);
    S.ui.pay = { to, cards: [], gold: 0, via: mv.via, route: mv.portalPath || null };
    if (mv.portalPath) {
        // Portal route: only the Portal card pays — preselect it when it's the only one.
        const portals = p.hand.filter(id => CARDS[id]?.special === 'portal');
        if (portals.length === 1) S.ui.pay.cards = [portals[0]];
    } else {
        const singles = p.hand.filter(id => !movePaymentError(v, p, to, [id], 0, mv.via, null));
        if (singles.length === 1 && p.hand.length >= 1) S.ui.pay.cards = [singles[0]];
    }
    renderHand(v); renderPay(v); renderActions(v);
    return true;
}
function doMove(to, cards, gold, route = null) {
    const via = S.ui.pay ? S.ui.pay.via : undefined;
    S.ui.pay = null;
    cmd({ t: 'move', to, cards, gold, ...(via != null ? { via } : {}), ...(route ? { route } : {}) }, 'перемещение в ' + LOC[to].name);
}
function renderPay(v) {
    const el = $('pay');
    const pay = S.ui.pay;
    const p = me();
    if (!pay || !p || !S.options || !S.options.moves.some(m => m.to === pay.to)) { el.classList.add('hidden'); S.ui.pay = null; return; }
    el.classList.remove('hidden');
    const dest = LOC[pay.to];
    const mv = S.options.moves.find(m => m.to === pay.to) || {};
    const err = mv.free && !pay.cards.length && !pay.gold ? null : movePaymentError(v, p, pay.to, pay.cards, pay.gold, pay.via, pay.route);
    const goldOk = p.gold >= 1;
    // «Скеллиге»: a sea route (the cost is the usual one by the destination's terrain).
    const sea = mv.sail === 'island' ? `На корабле на остров (1 раз за ход): бросок кубика и карта исследования Скеллиге. ${mv.terrain === 'joker' ? 'Оплата: 1 карта любой местности, 2 любые карты или 1 карта + 1 золото.' : `Оплата: карта «${TERRAIN_NAME[mv.terrain].toLowerCase()}» или джокер, 2 любые карты или 1 карта + 1 золото.`}`
        : mv.sail === 'dagon' ? 'На корабле в локацию Дагона: 1 карта любой местности (или 2 любые / карта + золото). Битва начнётся сразу.'
        : mv.sail === 'return' ? (mv.free ? 'Обратно на Континент — бесплатно (событие); можно и не платить.' : `Обратно на Континент, без карты исследования. Оплата: карта «${TERRAIN_NAME[mv.terrain].toLowerCase()}» или джокер, 2 любые карты или 1 карта + 1 золото.`)
        : pay.route ? `Переместиться в «${LOC[pay.to].name}» с помощью карты «Портал»? Маршрут: ${pay.route.map(n => LOC[n].name).join(' → ')}.` : null;
    el.innerHTML = `<span class="t">${icon('move')} ${esc(dest.name)} <span class="c-${dest.terrain}">${icon(dest.terrain)}</span></span>
        <span style="color:var(--dim);font-size:12.5px;max-width:330px">${sea ? esc(sea) : pay.via != null ? `Два перемещения через ${esc(LOC[pay.via].name)} (её действие пропускается): оплата — карта «Выносливость».` : `Оплата: карта «${TERRAIN_NAME[dest.terrain].toLowerCase()}» или джокер (подсвечены), 2 любые карты, или 1 карта + 1 золото. Выберите карты в руке.`}</span>
        ${pay.via != null || pay.route ? '' : `<label class="check" ${goldOk ? '' : 'style="opacity:.4"'}><input type="checkbox" id="payGold" ${pay.gold ? 'checked' : ''} ${goldOk ? '' : 'disabled'}> +1 золото</label>`}
        ${btn({ id: 'payGo', label: 'Идти', primary: true, why: err, key: 'Enter' })}
        ${btn({ id: 'payCancel', label: 'Отмена', key: 'Esc' })}`;
    if ($('payGold')) $('payGold').onchange = (e) => { pay.gold = e.target.checked ? 1 : 0; if (pay.gold && pay.cards.length > 1) pay.cards.splice(1); renderPay(v); renderHand(v); };
    const go = $('payGo'); if (go) go.onclick = () => doMove(pay.to, pay.cards.slice(), pay.gold, pay.route);
    $('payCancel').onclick = () => cancelMove();
}
export function confirmMove() { const pay = S.ui.pay; if (pay && !movePaymentError(S.view, me(), pay.to, pay.cards, pay.gold, pay.via, pay.route)) doMove(pay.to, pay.cards.slice(), pay.gold, pay.route); }
export function cancelMove() { S.ui.pay = null; renderHand(S.view); renderPay(S.view); renderActions(S.view); }

// ---------------------------------------------------------------------------------------------
// Map tooltip
// ---------------------------------------------------------------------------------------------
export function mapTip(loc, x, y) {
    const el = $('maptip');
    if (loc == null || !S.view) { el.classList.add('hidden'); return; }
    const v = S.view, L = LOC[loc];
    const act = LOC_ACTIONS[loc];
    const here = v.players.filter(p => p.loc === loc).map(p => esc(p.name)).join(', ');
    const slot = v.slots.find(s => s.mon && s.token === loc);
    const can = S.options && S.options.moves.some(m => m.to === loc);
    const p = me();
    let why = '';
    if (!can && p && S.options && S.options.acting && !v.fight) {
        why = v.turn && v.turn.phase !== 1 ? '' : p.loc === loc ? 'Вы здесь' : 'Нет прямой дороги отсюда';
    }
    el.innerHTML = `<b>${loc}. ${esc(L.name)}</b> <span class="c-${L.terrain}">${icon(L.terrain)}</span> ${esc(TERRAIN_NAME[L.terrain])}${L.island ? ' · остров' : L.port ? ` · ${icon('port')} порт` : ''}
        ${L.school ? `<div>${icon('school')} ${esc(SCHOOLS[L.school] ? SCHOOLS[L.school].school : 'Школа')}</div>` : ''}
        ${act ? `<div style="color:#d8ccb7">${esc(LOC_ACTION_TEXT[act.kind])}</div>` : ''}
        ${slot ? `<div class="c-red">${icon('skull')} ${esc(MONSTER[slot.mon].name)} (ур. ${MONSTER[slot.mon].level})</div>` : ''}
        ${here ? `<div>${icon('meditate')} ${here}</div>` : ''}
        ${can ? '<div class="ok">Клик — переместиться сюда</div>' : why ? `<div class="why">${why}</div>` : ''}`;
    el.classList.remove('hidden');
    el.style.left = Math.min(window.innerWidth - 310, x + 16) + 'px';
    el.style.top = Math.min(window.innerHeight - 140, y + 12) + 'px';
}

// ---------------------------------------------------------------------------------------------
// Viewers
// ---------------------------------------------------------------------------------------------
/** Public composition of the player's deck: draw pile, hand and discard are shown together,
 *  without revealing their zones or draw order. Cards removed from the game are omitted. */
export function openMyDeck() {
    const p = me();
    if (!p) return;
    const byCard = (a, b) =>
        ((CARDS[a] && CARDS[a].cost) || 0) - ((CARDS[b] && CARDS[b].cost) || 0)
        || String((CARDS[a] && CARDS[a].name) || a).localeCompare(String((CARDS[b] && CARDS[b].name) || b), 'ru');
    const cards = (p.cardIds || [...(p.deckIds || []), ...(p.hand || []), ...(p.discard || [])]).slice().sort(byCard);
    const html = `<h3 style="width:100%;margin:10px 0 4px;color:var(--gold)">Карты в колоде (${cards.length})</h3>`
        + (cards.length ? cards.map(id => actionCard(id, { small: true })).join('') : '<span style="color:var(--dim)">Пусто</span>');
    openViewer(`Карты в колоде (${cards.length})`, html, 'deck-viewer');
}
export function openViewer(title, html, viewClass = '') {
    const el = $('viewer');
    el.classList.remove('deck-viewer', 'player-viewer', 'legend-viewer', 'monster-viewer');
    if (viewClass) el.classList.add(viewClass);
    el.innerHTML = `<div class="box"><h2>${esc(title)} ${btn({ id: 'vClose', label: '', icon: icon('close'), small: true, key: 'Esc' })}</h2><div class="cards">${html}</div></div>`;
    el.classList.remove('hidden');
    $('vClose').onclick = () => el.classList.add('hidden');
    el.onclick = (e) => { if (e.target === el) el.classList.add('hidden'); };
}
/** «Скеллиге»: a gift of Dagon, typeset (the scan of one gift repeats another's text). */
const giftCard = (id) => `<div class="evcard small" style="display:flex;flex-direction:column;gap:6px;padding:10px;background:#d8c8a4;color:#2a2018;width:180px;border-radius:8px">
    <b style="font-family:var(--serif);text-align:center">Дар Дагона</b><span style="font-size:12px">${esc(GIFT[id].text)}</span>
    <span style="font-size:11px;border-top:1px solid #8a7a5a;padding-top:5px">${esc(GIFT_SECOND)}</span></div>`;
function locationsForSearch(p, action) {
    const v = S.view;
    const ids = Object.keys(LOC_ACTIONS).map(Number).filter(n => LOC[n] && (n < 19 || (v.sk && n >= 19 && n <= 21) || (v.sk && (v.sk.islands || []).includes(n))));
    if (action === 'quest') return [...new Set((p.quests || []).flatMap(q => q.locs || [q.loc]).filter(n => n != null))];
    if (action === 'elixir') return ids.filter(n => ['elixir', 'skElixir4'].includes(LOC_ACTIONS[n].kind));
    if (action === 'hunt') {
        const eligible = (v.slots || []).some(s => s.mon && (!v.locPiles || v.locPiles[s.terrain] > 0) && !p.trackTokens?.[s.terrain] && !(p.hunts || []).some(h => h.terrain === s.terrain));
        const out = eligible ? ids.filter(n => LOC_ACTIONS[n].kind === 'hunt') : [];
        if (v.sk && (v.sk.islands || []).includes(34) && Object.values(p.trackTokens || {}).some(x => !x)) out.push(34);
        return out;
    }
    const skill = action;
    if (!SKILLS.includes(skill) || p.skills[skill] >= 5) return [];
    const direct = p.skills[skill] <= p.level ? ids.filter(n => LOC_ACTIONS[n].kind === 'raise' && LOC_ACTIONS[n].skill === skill) : [];
    const school = p.gold >= p.skills[skill] + 1
        ? ids.filter(n => LOC_ACTIONS[n].kind === 'school' && (skill !== 'spec' || n === SCHOOLS[p.school].home)) : [];
    const island = v.sk && (v.sk.islands || []).includes(19) && LOC_ACTIONS[19]?.kind === 'skAnySkill' ? [19] : [];
    return [...new Set([...direct, ...school, ...island])];
}
export function openPlayer(seat) {
    const p = S.view.players[seat];
    const sc = SCHOOLS[p.school];
    const trophies = p.trophies.map(t => `<div style="display:flex;flex-direction:column;gap:4px;align-items:center">${t.kind === 'monster' ? monsterCard(t.id, { trophy: true, cls: 'trophy-card' }) : trophyCard(t, p)}</div>`).join('');
    const locationName = LOC[p.loc]?.name || 'выбирает начальную локацию';
    const school = schoolInfoHtml(p.school, { skills: p.skills, balance: S.view.balance || 'classic' });
    const own = seat === S.you;
    const tracks = Object.entries(p.trackTokens || {}).map(([terrain, has]) => `${TERRAIN_NAME[terrain] || terrain}: ${has ? 'жетон получен' : 'нет жетона'}`).join(' · ');
    const quests = (p.quests || []).map(q => `<div style="display:flex;flex-direction:column;align-items:center;gap:4px">${eventCard(q.id, { small: true, stage: 'outcome', pick: questPick(q.id), mage: isMage(p) })}<span style="color:#d8ccb7;font-size:12px">→ ${esc((q.locs || [q.loc]).map(n => LOC[n]?.name || n).join(' / '))}</span></div>`).join('');
    const huntInfo = (p.hunts || []).map(h => `${TERRAIN_NAME[h.terrain] || h.terrain}: ${esc(LOC[h.loc]?.name || 'локация скрыта')}`).join(' · ');
    const allCards = (p.cardIds || [...(p.deckIds || []), ...(p.hand || []), ...(p.discard || [])]).slice().sort((a, b) => ((CARDS[a]?.cost || 0) - (CARDS[b]?.cost || 0)) || String(CARDS[a]?.name || a).localeCompare(String(CARDS[b]?.name || b), 'ru'));
    const allCardsHtml = allCards.map(id => actionCard(id, { small: true })).join('') || '<span style="color:var(--dim)">Пусто</span>';
    const metrics = `<div class="player-metrics">
        <span title="Уровень ${p.level}">${icon('level')}<b>${p.level}</b></span>
        ${SKILLS.map(skill => `<span title="${esc(skillName(p, skill))} ${p.skills[skill]}">${icon(isMage(p) && skill === 'defense' ? 'wisdom' : SKILL_ICON[skill])}<b>${p.skills[skill]}</b></span>`).join('')}
        <span title="Золото">${icon('coin')}<b>${p.gold}</b></span>
        <span title="Трофеи ведьмака">${icon('trophy')}<b>${p.witcherTrophies}</b></span>
        <span title="Побеждено монстров">${icon('skull')}<b>${p.monstersDefeated}</b></span>
    </div><div class="player-location">${icon('explore')} ${esc(locationName)}</div>`;
    const actions = own ? `<div class="player-actions"><b>Найти место действия на карте</b><div>${[['elixir','Получить зелье'],['combat','Повысить бой'],['defense','Повысить защиту'],['alchemy','Повысить алхимию'],['spec','Повысить специализацию'],['hunt','Найти место для следа'],['quest','Мои квесты']].map(([id,label]) => `<button class="btn small" data-loc-search="${id}">${label}</button>`).join('')}</div><small>Отмеченные локации подходят для действия; карта не перемещает ведьмака.</small></div>` : '';
    openViewer(`${p.name} — ${sc.school}`, `<div class="player-sheet">
        ${metrics}
        ${school}
        <section class="player-cards"><h3>Карты в колоде (${allCards.length})</h3><div class="player-card-list">${allCardsHtml}</div></section>
        <section class="player-summary"><h3>Следы и задания</h3><div>${tracks || 'Нет жетонов следа'}${own && huntInfo ? `<br>Выслеживание: ${huntInfo}` : ''}${own && (S.view.traps || []).some(t => t.owner === seat) ? `<br>Квестовые жетоны: ${(S.view.traps || []).filter(t => t.owner === seat).map(t => esc(LOC[t.loc]?.name || 'локация скрыта')).join(', ')}` : ''}${p.secretCount ? `<br>Секретные события: ${p.secretCount}` : ''}</div>
        ${own && quests ? `<h4>Задания / квесты (${p.quests.length})</h4><div class="player-inline-cards">${quests}</div>` : ''}</section>
        <section class="player-trophies"><h3>Трофеи (${p.track}/${WIN})</h3><div class="player-inline-cards">${trophies || '<span style="color:var(--dim)">Пока нет</span>'}</div></section>
        ${(p.mutagens || []).length ? `<section><h3>${esc(mutagenCategory(S.view, p))} (${p.mutagens.length})</h3><div class="player-inline-cards">${p.mutagens.map(id => mutagenCard(id, { owner: p })).join('')}</div></section>` : ''}
        ${(p.elixirs || []).length || (p.bombs || []).length ? `<section><h3>${esc(elixirCategory(S.view, p))} (${p.elixirs.length})${(p.bombs || []).length ? ` · бомбы (${p.bombs.length})` : ''}</h3><div>${p.elixirs.map(id => esc(potionName(S.view, p, id)) + ((p.recipes || []).includes(id.split('#')[0]) ? ' (улучш.)' : '')).join(', ') || 'нет'}${(p.bombs || []).length ? ` · ${p.bombs.map(b => esc(bombOf(b).name)).join(', ')}` : ''}</div></section>` : ''}
        ${p.gear.length || (p.keeps || []).length ? `<section><h3>Снаряжение и спутники</h3><div class="player-inline-cards">${p.gear.map(id => eventCard(id, { small: true, mage: isMage(p) })).join('')}${(p.keeps || []).map(k => `<div style="display:flex;flex-direction:column;align-items:center;gap:4px">${eventCard(k.card, { small: true, stage: 'outcome', pick: k.id.slice(-1) === 'A' ? 'a' : 'b', mage: isMage(p) })}<span style="color:#d8ccb7;font-size:12px">${esc(k.name)}</span></div>`).join('')}</div></section>` : ''}
        ${(p.gifts || []).length ? `<section><h3>Дары Дагона (${p.gifts.length})</h3><div class="player-inline-cards">${p.gifts.map(g => giftCard(g)).join('')}</div></section>` : ''}
        ${own && (p.secrets || []).length ? `<section><h3>Тайные события</h3><div class="player-inline-cards">${p.secrets.map(id => eventCard(id, { small: true, stage: 'full', mage: isMage(p) })).join('')}</div></section>` : ''}
        ${own && (S.view.traps || []).some(t => t.owner === seat && t.event) ? `<section><h3>События жетонов заданий</h3><div class="player-inline-cards">${S.view.traps.filter(t => t.owner === seat && t.event).map(t => eventCard(t.event, { small: true, stage: 'full', mage: isMage(p) })).join('')}</div></section>` : ''}
        ${own && (p.vulns || []).length ? `<section><h3>Жетоны уязвимости</h3><div>${p.vulns.map(x => { const sl = S.view.slots.find(s2 => s2.terrain === x.terrain && s2.mon); return `<p>${esc(TERRAIN_NAME[x.terrain])} · ${VROMAN[x.n - 1]}: ${esc(sl && BIG[sl.mon] ? vulnText(sl.mon, x.n) : '')}</p>`; }).join('')}</div></section>` : ''}
        ${own && (p.discard || []).length ? `<section><h3>Сброс</h3><div class="player-inline-cards">${p.discard.slice().reverse().map(id => actionCard(id, { small: true })).join('')}</div></section>` : ''}
        ${own && (p.removed || []).length ? `<section><h3>Убраны из игры</h3><div class="player-inline-cards">${p.removed.map(id => actionCard(id, { small: true })).join('')}</div></section>` : ''}
        ${actions}
    </div>`, 'player-viewer');
    for (const b of $('viewer').querySelectorAll('[data-loc-search]')) b.onclick = (e) => {
        e.stopPropagation();
        const action = b.dataset.locSearch;
        const locations = locationsForSearch(p, action);
        const label = action === 'elixir' ? 'получение эликсира' : action === 'hunt' ? 'получение задания или жетона следа' : action === 'quest' ? 'место текущего квеста' : `повышение навыка «${skillName(p, action)}»`;
        if (S.ui.searchLocations) S.ui.searchLocations(seat, label, locations);
        $('viewer').classList.add('hidden');
    };
}
export function openChoice(title, text, options, onPick) {
    const el = $('modal');
    el.className = '';
    el.innerHTML = `<div class="box"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="opts">${options.map(o => btn({ label: esc(o.label), data: `data-c="${esc(o.id)}"` })).join('')}</div><div class="foot">${btn({ id: 'mCancel', label: 'Отмена' })}</div></div>`;
    for (const b of el.querySelectorAll('[data-c]')) b.onclick = () => { el.classList.add('hidden'); onPick(b.dataset.c); };
    $('mCancel').onclick = () => el.classList.add('hidden');
}
export function openHelp() {
    const el = $('help');
    el.innerHTML = `<div class="box"><h2>Справка ${btn({ id: 'hClose', label: '', icon: icon('close'), small: true, key: 'Esc' })}</h2>
    <p>Цель — первым собрать <b>${WIN} трофея</b>; последний должен быть получен в битве. Ход: <b>I.</b> переместиться (оплата картой местности, двумя любыми картами или картой + золото) и выполнить действие локации; <b>II.</b> битва, медитация или исследование; <b>III.</b> добор до 3 карт и покупка карты из ряда.</p>
    <p>Битва: жизнь ведьмака — его колода и рука, жизнь монстра — его колода атаки. В свой ход разыграйте комбинацию: каждая следующая карта должна совпадать по цвету с одной из связок предыдущей.</p>
    <h3 style="margin:12px 0 4px;color:var(--gold2)">Покер на костях — комбинации от слабейшей к сильнейшей</h3>
    <p style="color:var(--dim);font-size:12.5px;margin:0 0 6px">Каждая комбинация показана примером броска из пяти костей; в покере с ведьмаком первым перебрасывает соперник, при полной ничьей побеждает активный игрок.</p>
    ${pokerHintHtml()}
    <table>
    <tr><td><kbd>ЛКМ</kbd> по локации</td><td>переместиться (подсвечены доступные)</td></tr>
    <tr><td><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></td><td>сдвигать камеру по столу</td></tr>
    <tr><td><kbd>ПКМ</kbd> + тащить / колесо</td><td>сдвиг / масштаб карты; <kbd>Home</kbd> — общий вид, <kbd>Space</kbd> — к активному ведьмаку</td></tr>
    <tr><td><kbd>T</kbd></td><td>действие локации</td></tr>
    <tr><td><kbd>F</kbd> / <kbd>M</kbd></td><td>битва / медитация (исследование — только мышью)</td></tr>
    <tr><td><kbd>Q</kbd> / <kbd>E</kbd></td><td>выполнить задание / после события — к фазе III</td></tr>
    <tr><td><kbd>R</kbd></td><td>показать ряд карт</td></tr>
    <tr><td><kbd>Enter</kbd></td><td>подтвердить (оплата, комбинация, выбор); когда ничего не ждёт — открыть чат</td></tr>
    <tr><td><kbd>Esc</kbd></td><td>отмена / закрыть окно</td></tr>
    <tr><td>Колода / Свернуть</td><td>в окне выбора: посмотреть колоду или стол; <kbd>Enter</kbd>/<kbd>Esc</kbd> вернут окно</td></tr>
    <tr><td><kbd>Z</kbd></td><td>отменить своё последнее действие (если оно ничего не открыло)</td></tr>
    <tr><td><kbd>1</kbd>–<kbd>9</kbd></td><td>в битве — добавить карту руки в комбинацию; в событиях — выбрать вариант</td></tr>
    <tr><td><kbd>Alt</kbd> + наведение</td><td>увеличить карту (ряд, рука, битва)</td></tr>
    <tr><td>Покупка карты (фаза III)</td><td>только мышью: щёлкните карту ряда</td></tr>
    </table>
    <p style="color:var(--dim);font-size:12px">Арт карт — заглушки. Чтобы поставить свой, положите файл <code>witcher/client/art/&lt;ID карты&gt;.jpg</code> (или .png/.webp) — ID видны в подсказках к картам в режиме разработчика (Ctrl+Shift+I → data-id).</p></div>`;
    el.classList.remove('hidden');
    $('hClose').onclick = () => el.classList.add('hidden');
    el.onclick = (e) => { if (e.target === el) el.classList.add('hidden'); };
}
// The hand is fitted to the space between the side panels — re-measure on a window resize.
let handResize = 0;
window.addEventListener('resize', () => {
    if (handResize || !S.view) return;
    handResize = requestAnimationFrame(() => {
        handResize = 0;
        if (S.view && !$('hud').classList.contains('hidden')) renderHand(S.view);
    });
});
export { fxText };

/** Monster detail window: from the side panel cards and from clicking the miniature on the board. */
export function openMonsterCard(kind, slotIndex) {
    const v = S.view;
    if (!v) return;
    const p = me();
    let title, html;
    if (kind === 'legend') {
        const monster = v.legend;
        if (!monster) return;
        const armor = ARMOR[monster.side] || ARMOR.B;
        const myArmor = p ? armor[Math.max(0, Math.min(4, p.track))] : null;
        const ruins = p ? (p.ruins || []) : [];
        title = `${MONSTER[monster.mon]?.name || 'Легендарный монстр'} — подробная карта`;
        html = legendDetails(monster.mon, { side: monster.side, loc: monster.loc, armor: myArmor, move: monster.lastMove, life: Math.max(0, 20 - (v.solo ? Math.floor(ruins.length / 2) : ruins.length)), owner: p })
            || `<div class="legview">${legendCard(monster.mon, { big: true })}<p>Победив этого монстра, вы побеждаете в игре.</p></div>`;
    } else if (kind === 'dagon') {
        title = 'Дагон — подробная карта';
        html = monsterDetails('DAGON', { owner: p, players: v.players, exp: v.exp });
    } else {
        const slot = v.slots[slotIndex];
        if (!slot?.mon) return;
        title = `${MONSTER[slot.mon].name} — подробная карта`;
        html = BIG[slot.mon] ? monsterDetails(slot.mon, { have: myVulns(v, slot.terrain), owner: p }) : monsterCard(slot.mon, { big: true, trophy: true, owner: p });
    }
    openViewer(title, html, 'monster-viewer');
}
