// Lobby: name, school (with a rotating miniature preview), seats with bots, host settings,
// expansions, saved games, LAN addresses.
import { S, $, send, btn } from './ctx.js';
import { Store } from './store.js';
import { icon } from './icons.js';
import { esc } from './cards.js';
import { SCHOOLS, SCHOOL_ORDER, GAME_MODES, HOUSE_RULES, EXPANSIONS_READY, BALANCES, normalizeMageName } from '/shared/data/rules-data.mjs';
import { TRAIL_PARTS } from '/shared/data/trail-data.mjs';
import { LEGENDS } from '/shared/data/gen-data.mjs';
import { ARMOR, SOLO_MOVES, SOLO_NAME, legendOpts } from '/shared/data/legend-data.mjs';
import { openViewer } from './hud.js';
import { Preview } from './board.js';
import { schoolInfoHtml } from './character-info.js';

let preview = null;
/**
 * Обучающая миссия готова, но до вывода игры в релиз её кнопки в лобби нет: игра выходит
 * постепенно, и первым делом игроку показывается обычная партия. Включить обратно — поставить true.
 */
const TUTORIAL_IN_LOBBY = false;
const SCHOOL_NEEDS = { ciri: '«Цири и доп. события»', 'trail:manticore': '«По следу монстра» → Школа Мантикоры', mages: '«Чародеи»' };
const EXPANSIONS = [
    ['legendary', 'Легендарная охота', 'вместо гонки за трофеями — общий враг: легендарный монстр бродит по Континенту и оставляет руины; кто победит его, тот и выиграл (8 монстров, включая Кейрана)'],
    ['skellige', 'Скеллиге', 'острова 19–21, корабли и 50 карт исследования Скеллиге; Дагон поднимается из пучины — прогнавший его получает дар'],
    ['mages', 'Чародеи', 'пять играбельных чародеев: энергия вместо щита, барьер, доп. эффекты карт за энергию и свой ряд карт'],
    ['ciri', 'Цири и доп. события', 'Цири, новые события исследования, тайные карты и жетоны заданий'],
    ['trail', 'По следу монстра', 'мини-дополнения можно включать по отдельности — уязвимости и особые атаки монстров подключаются следующими'],
];

export function renderLobby() {
    const L = S.lobby, el = $('lobby');
    if (!L || L.phase !== 'lobby') { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const mySeat = L.seats[S.you];
    // Solo is always the custom game: the MMR choice does not exist for one player (the server
    // starts solo rooms in custom mode too).
    const solo = L.seats.length === 1;
    const mode = solo ? 'custom' : (L.settings.mode || 'custom');
    const isHost = mySeat && mySeat.host;
    const mySchool = mySeat ? mySeat.school : 'wolf';
    const taken = new Set(L.seats.filter((s, i) => i !== S.you).map(s => s.school));
    const schoolKeys = [...SCHOOL_ORDER, 'manticore', 'ciri', ...Object.keys(SCHOOLS).filter(k => !SCHOOL_ORDER.includes(k) && !['manticore', 'ciri'].includes(k))];
    const schools = schoolKeys.map(k => {
        const sc = SCHOOLS[k];
        const open = sc.base || (L.settings.exp || []).includes(sc.exp);
        const cls = k === mySchool ? 'sel' : (taken.has(k) || !open) ? 'taken' : '';
        const why = !open ? `Включите дополнение ${SCHOOL_NEEDS[sc.exp] || ''}` : taken.has(k) ? 'Уже выбрано другим игроком' : '';
        return `<div class="school ${cls}" data-school="${k}" style="--sc:${sc.color}" ${why ? `title="${esc(why)}"` : ''}><div class="school-head"><img class="school-token" src="assets/tokens/${k}.png" alt=""><b>${esc(sc.mage ? `${sc.hero} · ${sc.school.toLowerCase()}` : sc.school)}</b><button class="school-info" type="button" data-school-info="${k}" aria-label="Подробнее о ${esc(sc.hero)}" data-tip="Способность и эффекты уровней специализации">?</button></div>${!open ? '<small class="school-locked">Нужно дополнение</small>' : ''}</div>`;
    }).join('');
    // Хозяин выбирает школу бота (`botSchool` на сервере): занятые другими
    // местами и закрытые расширениями школы в списке выключены.
    const botSchoolSel = (s) => {
        const held = new Set(L.seats.filter(o => o.id !== s.id).map(o => o.school));
        const opts = schoolKeys.map(k => {
            const sc = SCHOOLS[k];
            const open = sc.base || (L.settings.exp || []).includes(sc.exp);
            const label = sc.mage ? `${sc.hero} · ${sc.school.toLowerCase()}` : sc.name;
            const blocked = !open || held.has(k);
            return `<option value="${k}"${k === s.school ? ' selected' : ''}${blocked ? ' disabled' : ''}>${esc(label)}</option>`;
        }).join('');
        return `<select class="bsel" data-botschool="${s.id}" aria-label="Школа бота">${opts}</select>`;
    };
    const seats = L.seats.map(s => `<div class="seat" style="--sc:${SCHOOLS[s.school].color}"><span class="dot"></span><span class="nm">${s.bot ? icon('bot') + ' ' : ''}${esc(s.name)}</span><span class="tag ${s.host ? 'host' : ''}">${s.host ? 'хозяин' : s.bot ? 'бот' : s.online ? 'в сети' : 'не в сети'} · ${esc(SCHOOLS[s.school].name)}</span>${isHost && s.bot ? botSchoolSel(s) : ''}${isHost && s.id !== S.you ? btn({ label: '', icon: icon('close'), small: true, data: `data-kick="${s.id}"` }) : ''}</div>`).join('');
    const prevActive = document.activeElement && document.activeElement.id;
    const scrollTop = el.querySelector('.lobby-box')?.scrollTop || 0;
    el.innerHTML = `<div class="lobby-box">
        <h1>Ведьмак: Старый мир<small>Компьютерная версия настольной игры · до 5 игроков по сети, боты, одиночная игра</small></h1>
        <div class="lobby-cols"><div>
            <div class="row"><label>Ваше имя</label><input id="lName" maxlength="20" value="${esc(mySeat ? mySeat.name : S.name)}"></div>
            <div class="row"><label>Школа ведьмаков</label><div class="schools">${schools}</div></div>
            <div id="lPrevSlot"></div>
        </div><div>
            <h3>Игроки (${L.seats.length}/5)</h3>
            <div class="seat-list">${seats}</div>
            ${isHost ? `<div style="margin-top:8px">${btn({ id: 'lBot', label: 'Добавить бота', icon: icon('bot'), small: true, why: L.seats.length >= 5 ? 'Мест больше нет' : null })}</div>` : ''}
            <h3>Партия</h3>
            <div style="color:var(--dim);font-size:13px;margin-bottom:8px">${legendOpts(L.settings.exp) ? (solo ? 'Одиночная «Легендарная охота»: победите легендарного монстра, пока не кончились карты его перемещения.' : `${L.seats.length} игрока(ов): цель — победить легендарного монстра.`) : solo ? 'Одиночная игра (по правилам соло: 3 монстра I–III, победа — убить всех и получить трофей навыка).' : `${L.seats.length} игрока(ов): цель — 4 трофея.`}</div>
            ${balanceHtml(L, isHost)}
            ${modeHtml(L, isHost, solo)}
            ${isHost ? `<label class="check ${mode === 'mmr' ? 'locked' : ''}" data-tip="${mode === 'mmr' ? 'Первый игрок определяется случайно в MMR' : ''}"><input type="checkbox" id="lRandom" ${mode === 'mmr' || L.settings.randomFirst ? 'checked' : ''} ${mode === 'mmr' ? 'disabled' : ''}> Случайный первый игрок</label>
` : '<div style="color:var(--dim)">Настройки выбирает хозяин стола.</div>'}
            <h3>Дополнения</h3>
            <div class="exp">${EXPANSIONS.filter(([id]) => id === 'legendary').map(([id, n, d]) => {
                const ready = EXPANSIONS_READY.includes(id);
                const why = !ready ? 'Подключается на следующем этапе' : !isHost ? 'Дополнения выбирает хозяин стола' : '';
                const mmrLock = mode === 'mmr' && id === 'legendary';
                const disabled = !ready || !isHost || mmrLock;
                const title = mmrLock ? 'Легендарная охота обязательна в игре на MMR' : why;
                return `<label class="check ${mmrLock ? 'locked' : ''}" style="${ready ? '' : 'opacity:.5'}" data-tip="${esc(title)}"><input type="checkbox" data-exp="${id}" ${(L.settings.exp || []).includes(id) ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span><b>${n}</b> — ${d}</span></label>${legendParts(L, isHost, solo)}`;
            }).join('')}
            <div style="margin-top:4px">«По следу монстра», «Цири и доп. события», «Чародеи» и «Скеллиге» всегда включены.</div></div>
            ${isHost && L.saves && L.saves.length ? `<h3>Сохранённые партии</h3><div class="saves">${L.saves.slice(0, 16).map(n => btn({ label: esc(n), small: true, data: `data-load="${esc(n)}"`, icon: icon('save') })).join('')}</div>` : ''}
            <div class="lobby-actions">${isHost ? btn({ id: 'lStart', label: 'Начать партию', primary: true, key: 'Enter' }) : '<span style="color:var(--dim)">Ждём, пока хозяин начнёт партию…</span>'}${isHost && solo && TUTORIAL_IN_LOBBY ? btn({ id: 'lTutorial', label: 'Обучающая миссия', icon: icon('book'), small: true }) : ''}</div>
            <div class="lan">Друзья в той же сети подключаются по адресу: ${(L.addresses || []).map(a => `<code>http://${a}:${L.port}/</code>`).join(' ') || '<code>' + location.host + '</code>'}</div>
        </div></div></div>`;
    el.querySelector('.lobby-box').scrollTop = scrollTop;
    const nameIn = $('lName');
    nameIn.onchange = () => { S.name = nameIn.value; Store.set('name', S.name); send({ t: 'lobby', name: nameIn.value }); };
    if (prevActive === 'lName') { nameIn.focus(); nameIn.setSelectionRange(nameIn.value.length, nameIn.value.length); }
    for (const b of el.querySelectorAll('[data-school-info]')) b.onclick = (e) => {
        e.stopPropagation();
        openSchoolInfo(b.dataset.schoolInfo);
    };
    // The school sheet shows balance-dependent hints: while it is open, every lobby update
    // (the balance switch above all) re-typesets it with the current settings.
    const viewer = $('viewer');
    if (!viewer.classList.contains('hidden') && viewer.classList.contains('school-viewer') && viewer.dataset.school) openSchoolInfo(viewer.dataset.school);
    for (const c of el.querySelectorAll('.school')) c.onclick = () => {
        if (c.classList.contains('taken')) return;
        const previousName = S.name;
        const name = normalizeMageName(previousName, c.dataset.school);
        if (name !== previousName) { S.name = name; Store.set('name', name); }
        send({ t: 'lobby', ...(name !== previousName ? { name } : {}), school: c.dataset.school });
    };
    for (const b of el.querySelectorAll('[data-kick]')) b.onclick = () => send({ t: 'lobby', kick: Number(b.dataset.kick) });
    for (const c of el.querySelectorAll('[data-botschool]')) c.onchange = () => send({ t: 'lobby', botSchool: { id: Number(c.dataset.botschool), school: c.value } });
    for (const b of el.querySelectorAll('[data-load]')) b.onclick = () => send({ t: 'load', name: b.dataset.load });
    const on = (id, ev, f) => { const e = $(id); if (e) e[ev] = f; };
    on('lBot', 'onclick', () => send({ t: 'lobby', addBot: true }));
    on('lRandom', 'onchange', (e) => send({ t: 'lobby', settings: { randomFirst: e.target.checked } }));
    on('lStart', 'onclick', () => send({ t: 'start' }));
    on('lTutorial', 'onclick', () => send({ t: 'tutorialStart' }));
    for (const b of el.querySelectorAll('[data-mode]')) b.onclick = () => { if (isHost) send({ t: 'lobby', settings: { mode: b.dataset.mode } }); };
    for (const b of el.querySelectorAll('[data-balance]')) b.onclick = () => { if (isHost) send({ t: 'lobby', settings: { balance: b.dataset.balance } }); };
    for (const b of el.querySelectorAll('[data-balance-help]')) b.onclick = openBalanceHelp;
    for (const c of el.querySelectorAll('[data-exp]')) c.onchange = () => {
        let exp = [...el.querySelectorAll('[data-exp]:checked')].map(x => x.dataset.exp);
        // «Легендарная охота»: the monster / difficulty selects stay while the expansion is on.
        exp = exp.includes('legendary') ? [...exp, ...(L.settings.exp || []).filter(x => /^legendary:(mon|solo):/.test(x))] : exp.filter(x => !x.startsWith('legendary:'));
        if (!exp.includes('skellige')) exp = exp.filter(x => !x.startsWith('skellige:'));
        if (!exp.includes('mages')) exp = exp.filter(x => !x.startsWith('mages:'));
        // Switching «По следу монстра» on turns every mini-expansion on; switching all of them off turns it off.
        if (c.dataset.exp === 'trail' && c.checked) exp = [...exp.filter(x => !x.startsWith('trail:')), ...TRAIL_PARTS.map(t => 'trail:' + t.id)];
        if (c.dataset.exp.startsWith('trail:') && !exp.some(x => x.startsWith('trail:'))) exp = exp.filter(x => x !== 'trail');
        send({ t: 'lobby', settings: { exp } });
    };
    for (const c of el.querySelectorAll('[data-legsel]')) c.onchange = () => {
        const kind = c.dataset.legsel;
        const exp = (L.settings.exp || []).filter(x => !x.startsWith(`legendary:${kind}:`));
        if (c.value) exp.push(`legendary:${kind}:${c.value}`);
        send({ t: 'lobby', settings: { exp } });
    };
    for (const c of el.querySelectorAll('[data-rule]')) c.onchange = () => send({ t: 'lobby', settings: { rules: { [c.dataset.rule]: c.checked } } });
    // One persistent preview canvas (WebGL contexts are limited), moved into the fresh markup.
    if (!previewBox) {
        previewBox = document.createElement('div');
        previewBox.className = 'preview';
        previewBox.innerHTML = '<canvas></canvas><div class="cap"><b></b><span></span></div>';
        try { preview = new Preview(previewBox.querySelector('canvas')); } catch (e) { console.warn('preview', e); }
    }
    $('lPrevSlot').replaceWith(previewBox);
    previewBox.querySelector('.cap b').textContent = SCHOOLS[mySchool].hero;
    previewBox.querySelector('.cap span').textContent = `${SCHOOLS[mySchool].school} · специализация «${SCHOOLS[mySchool].spec}»`;
    if (preview) { preview.show(mySchool); preview.engine.stopRenderLoop(); preview.engine.runRenderLoop(() => preview.scene.render()); setTimeout(() => preview.engine.resize(), 0); }
}
let previewBox = null;

/** «По следу монстра» mini-expansions, each on its own (Книги правил/По следу монстра.md p. 3). */
function trailParts(L, isHost) {
    const exp = L.settings.exp || [];
    const on = exp.includes('trail');
    return `<div class="subexp ${on ? '' : 'off'}">${TRAIL_PARTS.map(t => {
        const id = 'trail:' + t.id;
        const why = !on ? 'Сначала включите «По следу монстра»' : !isHost ? 'Дополнения выбирает хозяин стола' : '';
        return `<label class="check" data-tip="${esc(why)}"><input type="checkbox" data-exp="${id}" ${on && exp.includes(id) ? 'checked' : ''} ${on && isHost ? '' : 'disabled'}><span><b>${esc(t.name)}</b> — ${esc(t.text)}</span></label>`;
    }).join('')}</div>`;
}

/** «Легендарная охота»: memo side A/B, the monster (or random), the solo difficulty (rules pp. 3, 7). */
function legendParts(L, isHost, solo) {
    const o = legendOpts(L.settings.exp);
    const on = !!o, mmr = (L.settings.mode || 'custom') === 'mmr';
    const dis = on && isHost ? '' : 'disabled';
    const quickDis = on && isHost && !mmr ? '' : 'disabled';
    const exp = L.settings.exp || [];
    const why = !on ? 'Сначала включите «Легендарную охоту»' : !isHost ? 'Дополнения выбирает хозяин стола' : '';
    const opt = (v, t, sel) => `<option value="${v}" ${sel ? 'selected' : ''}>${esc(t)}</option>`;
    return `<div class="subexp ${on ? '' : 'off'}" data-tip="${esc(mmr ? 'Легендарная охота обязательна в игре на MMR' : why)}">
        <label class="check ${mmr ? 'locked' : ''}" data-tip="${esc(mmr ? 'В MMR используется стандартный вариант охоты' : '')}"><input type="checkbox" data-exp="legendary:A" ${on && exp.includes('legendary:A') ? 'checked' : ''} ${quickDis}><span><b>Быстрая игра</b> — заменяет соотношение брони к трофеям у Легендарного монстра с ${ARMOR.B.join('/')} на ${ARMOR.A.join('/')}</span></label>
        <div class="legsel"><label>Легендарный монстр</label><select data-legsel="mon" ${dis}>${opt('', 'Случайный', !o || !o.mon)}${LEGENDS.map(l => opt(l.key, `${l.name} · старт в локации ${l.start}`, o && o.mon === l.key)).join('')}</select></div>
        ${solo ? `<div class="legsel"><label>Сложность одиночной игры</label><select data-legsel="solo" ${dis}>${Object.keys(SOLO_MOVES).map(k => opt(k, `${SOLO_NAME[k]} — ${SOLO_MOVES[k]} карт перемещения`, (o ? o.solo : 'normal') === k)).join('')}</select></div>` : ''}
    </div>`;
}

/** «Чародеи»: Кащей (Доп монстра.md p. 2) — a level III monster added to the stack and decks. */
function magesParts(L, isHost) {
    const exp = L.settings.exp || [];
    const on = exp.includes('mages'), dis = on && isHost ? '' : 'disabled';
    return `<div class="subexp ${on ? '' : 'off'}" data-tip="${on ? '' : 'Сначала включите «Чародеи»'}">
        <label class="check"><input type="checkbox" data-exp="mages:koshchei" ${on && exp.includes('mages:koshchei') ? 'checked' : ''} ${dis}><span><b>Кащей</b> — монстр III уровня: фиолетовые эффекты не действуют; с уязвимостями — своя большая карта</span></label>
    </div>`;
}

/** The school sheet, opened from a school's «?»: the current balance decides its hints. */
function openSchoolInfo(k) {
    const L = S.lobby;
    const sc = SCHOOLS[k];
    openViewer(`${sc.hero} — ${sc.school}`, schoolInfoHtml(k, { balance: (L && L.settings.balance) || 'classic' }), 'school-viewer');
    $('viewer').dataset.school = k;
}

/** Balance choice: the printed rules or the alternative balance (a separate setting, not a house rule).
 *  The huge description lives behind the «?» window — the row itself stays compact. */
function balanceHtml(L, isHost) {
    const active = L.settings.balance || 'classic';
    // The "?" sits in the top-right corner of the alternative-balance tab itself.
    const tabs = Object.entries(BALANCES).map(([id, b]) => {
        const tab = `<button class="mode ${active === id ? 'on' : ''}" data-balance="${id}" ${isHost ? '' : 'disabled'}><b>${esc(b.name)}</b></button>`;
        if (id !== 'alt') return tab;
        return `<span class="bal-tab">${tab}<button class="bal-q" data-balance-help type="button" ${isHost ? '' : 'disabled'} aria-label="Что меняет альтернативный баланс" data-tip="Что меняет альтернативный баланс">?</button></span>`;
    }).join('');
    return `<h3>Баланс</h3><div class="modes">${tabs}</div>`;
}

/** What the alternative balance changes: skills and levels, potions through alchemy, Dagon. */
function openBalanceHelp() {
    openViewer('Что меняет альтернативный баланс', `<div class="balance-help">
        <h4>Навыки и уровни</h4>
        <ul>
            <li><b>Сражение:</b> в начале битвы рука добирается до 0/0/1/2/3/3 карт по уровню навыка (I–V).</li>
            <li>Вместо карт при получении уровня — добор в конце хода битвы по уровню персонажа.</li>
            <li><b>Защита:</b> рост даёт карту в сброс.</li>
            <li><b>Алхимия:</b> рост даёт рецепт зелья и 2 мутагена из 5.</li>
        </ul>
        <h4>Зелья через алхимию</h4>
        <ul>
            <li>В городах со зельем — выбор зелья из 3 случайных.</li>
            <li>После битвы использованные эликсиры возвращает «Алхимия»:
                <ul>
                    <li>I уровень — 1 эликсир за 2 золота;</li>
                    <li>II — 1 эликсир за 1 золото;</li>
                    <li>III — до 2, каждый за 1 золото;</li>
                    <li>IV — до 2: первый бесплатно, второй за 1 золото;</li>
                    <li>трофей навыка — до 4 бесплатно.</li>
                </ul>
            </li>
            <li>Взятие бомбы — выбор из 3 случайных.</li>
        </ul>
        <h4>Легендарная охота</h4>
        <ul><li>Трофей Дагона считается за 2 трофея.</li></ul>
    </div>`, 'balance-viewer');
}

/** Game creation mode: «Кастомная игра» (house rules toggled freely) or «Игра на MMR» (all on).
 *  Solo hides the choice entirely — one player is always the custom game. */
function modeHtml(L, isHost, solo = false) {
    const mode = solo ? 'custom' : (L.settings.mode || 'custom');
    const rules = L.settings.rules || {};
    const tabs = solo ? '' : Object.entries(GAME_MODES).map(([id, m]) => `<button class="mode ${mode === id ? 'on' : ''}" data-mode="${id}" ${isHost ? '' : 'disabled'} data-tip="${esc(m.text)}"><b>${esc(m.name)}</b><small>${esc(m.text)}</small></button>`).join('');
    const alt = (L.settings.balance || 'classic') === 'alt';
    const list = HOUSE_RULES.map(r => {
        const locked = !isHost || mode === 'mmr' || false;
        const why = mode === 'mmr' ? 'В игре на MMR все правила стола включены' : !isHost ? 'Настройки выбирает хозяин стола' : '';
        const on = !!rules[r.id] && !false;
        return `<label class="check rule ${locked ? 'locked' : ''}" data-tip="${esc(why)}"><input type="checkbox" data-rule="${r.id}" ${on ? 'checked' : ''} ${locked ? 'disabled' : ''}><span><b>${esc(r.name)}</b> — ${esc(r.text)}${r.needsText ? `<em>${esc(r.needsText)}</em>` : ''}</span></label>`;
    }).join('');
    return `${tabs ? `<div class="modes">${tabs}</div>` : '<div style="color:var(--dim);font-size:12px;margin-bottom:6px">Одиночная игра идёт в кастомном режиме.</div>'}<div class="rules">${list}</div>`;
}
export function closeLobbyPreview() { if (preview) { preview.engine.stopRenderLoop(); } }
