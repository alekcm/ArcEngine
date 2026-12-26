import { specialLocationMarkers } from './markers.mjs';
// Client entry: connection and reconnect, message routing, event feedback (sound, banners,
// camera), hotkeys. Rendering lives in lobby.js, hud.js, prompt.js, fight.js, poker.js; the 3D
// table in board.js.
import { S, $, send, cmd, toast, banner, me, askVisible, askDismiss, fightOnScreen } from './ctx.js';
import { Store } from './store.js';
import { Board } from './board.js';
import { loadArtIndex, esc } from './cards.js';
import { renderLobby, closeLobbyPreview } from './lobby.js';
import { showRuinWindow, renderHud, renderChat, startMove, confirmMove, cancelMove, mapTip, phase2, doLocAction, renderRow, openHelp, openPlayer, openMonsterCard } from './hud.js';
import { renderPrompt, promptKey, initZoom } from './prompt.js';
import { renderFight, fightKey, fightEvents, fightStarted } from './fight.js';
import { renderPoker, pokerKey } from './poker.js';
import { PLAN, renderPlanBar, onPlanState, onPlanDisconnect, onPlanStep, planRealState, replayFailed, stepBack, noteRealState, planFailed } from './plan.js';
import { sfx, unlockAudio } from './sound.js';
import { MONSTER, LOC } from '/shared/engine/util.mjs';
import { SCHOOLS, mutagenName, altOn, isMage } from '/shared/data/rules-data.mjs';
import { EVENTS } from '/shared/data/events-data.mjs';
import { MUTAGEN } from '/shared/data/trail-data.mjs';
import { RUIN } from '/shared/data/legend-data.mjs';
import { renderTutorial } from './tutorial.js';

let board = null;
// WebAudio unlock: the first sound may be server-triggered (your first turn right after
// pressing Start); browsers only allow playback from a context resumed inside a gesture.
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);
// The tab title follows the game: a human keeps this tab in the background and reads the
// title to see whether the table is waiting for them.
const TITLE0 = document.title;
function updateTitle() {
    const v = S.view;
    if (!v) { document.title = TITLE0; return; }
    let t = '';
    if (v.stage === 'over') t = 'Игра окончена';
    else if (v.prompt && v.prompt.seat === S.you) t = 'Ждут вашего решения';
    else if (v.fight && v.fight.stage === 'witcher' && v.fight.seat === S.you) t = 'Ваш ход в битве';
    else if (v.fight) t = 'Битва';
    else if (PLAN.mode) t = 'Заготовка хода';
    else if (S.options && S.options.acting) t = 'Ваш ход';
    else if (v.prompt && v.players[v.prompt.seat]) t = `${v.players[v.prompt.seat].name} сейчас выбирает: ${v.prompt.title || 'решение'}`;
    else if (v.turn && v.players[v.turn.seat]) t = `Ходит ${v.players[v.turn.seat].name}`;
    document.title = t ? `${t} — Ведьмак: Старый мир` : TITLE0;
}
function releaseBoard() {
    if (!board) return;
    board.dispose();
    board = S.board = null;
}
function ensureBoard() {
    if (board) return board;
    board = S.board = new Board($('scene'), {
        onHover: (loc, x, y) => mapTip(loc, x, y),
        onPlayer: (seat) => openPlayer(seat),
        // Clicking a monster miniature opens its detailed card (the same window as the panel).
        onMonster: (kind, slot) => {
            const v = S.view;
            if (!v) return;
            openMonsterCard(kind, slot);
            try {
                if (kind === 'dagon') board.focusDagonTrack(v.sk?.track ?? 0, 7.5);
                else if (kind === 'legend' && v.legend) board.focusCity(v.legend.loc, 7.5);
                else if (kind === 'slot' && v.slots[slot]) board.focusCity(v.slots[slot].token, 7.5);
            } catch { /* the card is already open; the camera is best-effort */ }
        },
        onClick: (loc) => {
            if (!S.view || fightOnScreen()) return;
            const prompt = S.view.prompt;
            if (prompt && prompt.seat === S.you && prompt.kind === 'choice' && prompt.ui === 'map') {
                const option = (prompt.options || []).find(o => Number(o.loc) === Number(loc));
                if (option) cmd({ t: 'answer', choice: option.id }, prompt.title);
                return;
            }
            if (prompt) return;
            if (board.searchTargets.has(loc)) {
                board.focus(loc, 8);
                board.setSearchTargets([]);
                S.ui.locSearch = null;
                toast(`На карте отмечено место действия: ${LOC[loc]?.name || loc}`, 'info');
                return;
            }
            if (!startMove(loc)) { board.focus(loc, 8); }
        },
    });
    if (new URLSearchParams(location.search).has('visualCheck')) window.__visualBoard = board;
    S.ui.searchLocations = (seat, action, locations) => {
        board.setSearchTargets(locations);
        S.ui.locSearch = { seat, action, locations };
        if (locations.length) { board.focus(locations[0], 10); toast(`Бирюзовым отмечены места: ${action}. Карта не перемещает персонажа.`, 'info'); }
        else toast(`Сейчас нет подходящих мест для действия «${action}».`, 'info');
    };
    return board;
}

// ---------------------------------------------------------------------------------------------
// Connection
// ---------------------------------------------------------------------------------------------
let retry = 0;
let reliefNoteShown = false;   // the warning about a hand-edited relief is shown once per page
function connect() {
    const ws = S.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
    ws.onopen = () => { retry = 0; send({ t: 'join', token: S.token, name: S.name }); };
    ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } onMessage(m); };
    ws.onclose = () => {
        onPlanDisconnect();
        S.ws = null;
        toast('Соединение потеряно — переподключаюсь…', 'info');
        setTimeout(connect, Math.min(5000, 500 * ++retry));
    };
}

function onMessage(m) {
    switch (m.t) {
        case 'welcome':
            if (m.build && window.__BUILD && m.build !== window.__BUILD) { location.reload(); return; }
            S.you = m.seat; if (m.token) { S.token = m.token; Store.set('token', m.token); }
            // The relief is the sculpt file of the host's machine: a hand edit that was never
            // committed survives every update, and the table is told once what it is looking at.
            if (m.relief && !reliefNoteShown) { reliefNoteShown = true; toast(m.relief, 'info'); }
            break;
        case 'lobby':
            S.lobby = m;
            if (m.phase === 'lobby') { S.view = null; $('hud').classList.add('hidden'); hideGameLayers(); updateTitle(); }
            renderLobby();
            // Warm up the world while players are in the lobby so the first game state does not
            // have to construct the full 3D board on demand. Every lobby entry also wipes the relief
            // a player may keep on the machine and reloads the sculpt shipped with the game.
            if (m.phase === 'lobby') ensureBoard().refreshRelief().catch(() => {});
            break;
        // Заготовка фазы I: пока идёт репетиция, настоящий стол рисуется только тогда, когда ход
        // уже мой (или ждут моего решения) — до этого на экране приватная копия.
        case 'state':
            // The real table, not the rehearsal copy: it decides whether the plan bar may rehearse.
            noteRealState(m);
            if (PLAN.mode && !planRealState(m)) break;
            onState(m);
            break;
        case 'planState': onPlanState(m); onState({ ...m, host: S.host, undo: S.undo, chat: null }); break;
        case 'planOk': onPlanStep(m); break;
        case 'replayFail': replayFailed(m.err, m.at); break;
        case 'error': planFailed(m.err); toast(m.err); break;
        case 'notice': toast(m.text, 'info'); break;
        case 'chat': S.chat.push(m.msg); renderChat(); if (S.ui.tab !== 'chat') toast(`${m.msg.from}: ${m.msg.text}`, 'info'); break;
        case 'reset': releaseBoard(); S.view = null; hideGameLayers(); updateTitle(); break;
    }
}
function hideGameLayers() {
    for (const id of ['fight', 'fightpeek', 'poker', 'modal', 'pay', 'gameover', 'tutorial']) $(id).classList.add('hidden');
}

function onState(m) {
    const prev = S.view;
    S.view = m.view; S.options = m.options; S.you = m.you; S.host = m.host; S.undo = m.undo;
    updateTitle();
    if (m.chat && !S.chat.length) { S.chat = m.chat; renderChat(); }
    $('lobby').classList.add('hidden'); closeLobbyPreview();
    $('hud').classList.remove('hidden');
    const b = ensureBoard();
    const v = S.view;
    const events = v.events || [];
    // Fight bookkeeping (the engine clears state.fight at the end; keep a result screen).
    if (v.fight && (!prev || !prev.fight)) fightStarted(v);
    // Итоговый экран боя — только участнику: чужой fightEnd приходит всем (объявление), но
    // всплывающая панель результатов у не-участника перекрывала бы его собственную игру.
    for (const e of events) if (e.k === 'fightEnd' && (e.seat === S.you || e.vs === S.you)) S.ui.fightResult = e.vs != null ? { kind: 'duel', result: e.result, seat: e.seat, vs: e.vs, winner: e.winner } : { result: e.result, mon: e.mon, seat: e.seat };
    if (S.ui.pay && (!S.options || !S.options.moves.some(x => x.to === S.ui.pay.to))) S.ui.pay = null;

    b.syncWitchers(v.players, v.fight);
    b.syncMonsters(v.slots, v.fight);
    const markers = [];
    // Личные жетоны целей (выслеживание, квесты, жетоны заданий) на поле показываются
    // только их владельцу — чужие токены другим игрокам не выводятся.
    const mp = v.players[S.you];
    if (mp) {
        mp.hunts.forEach((h, i) => markers.push({ key: `h${mp.seat}-${h.loc}`, loc: h.loc, color: SCHOOLS[mp.school].color, school: mp.school, hunt: true, mon: (v.slots || []).find(s => s.terrain === h.terrain)?.mon, i }));
        (mp.quests || []).forEach((q, i) => { for (const loc of q.locs || [q.loc]) markers.push({ key: `q${mp.seat}-${q.id}-${loc}`, loc, color: SCHOOLS[mp.school].color, school: mp.school, i: i + mp.hunts.length, quest: true }); });
    }
    // Quest tokens that spring on the other players («Цири и доп. события»): только свои (на меня).
    for (const tr of v.traps || []) if (tr.owner === S.you) markers.push({ key: `t${tr.id}`, loc: tr.loc, color: SCHOOLS[v.players[tr.owner].school].color, i: 3 + markers.filter(m => m.loc === tr.loc).length, quest: true });
    // «Уязвимости и особые атаки»: face-down vulnerability tokens (a dark-red hexagon).
    for (const vt of v.vulnBoard || []) markers.push({ key: `v${vt.terrain}-${vt.loc}`, loc: vt.loc, color: '#8a2a22', terrain: vt.terrain, vuln: true });
    markers.push(...specialLocationMarkers(v));
    b.syncMarkers(markers);
    b.syncLegend(v.legend, v.fight);
    b.syncSkellige(v.sk, v.fight);
    const myMoves = S.options && S.options.acting && !fightOnScreen(v) && !v.prompt ? S.options.moves.map(x => x.to) : [];
    b.setMoveTargets(myMoves, v.turn ? v.players[v.turn.seat].loc : null);
    const mapPrompt = v.prompt?.seat === S.you && v.prompt.kind === 'choice' && v.prompt.ui === 'map';
    if (mapPrompt) {
        b.setSearchTargets((v.prompt.options || []).map(o => Number(o.loc)).filter(Number.isFinite));
        S.ui.mapPromptActive = true;
    } else if (S.ui.mapPromptActive) {
        b.setSearchTargets(S.ui.locSearch?.locations || []);
        S.ui.mapPromptActive = false;
    }

    renderHud();
    renderTutorial();
    renderPrompt();
    renderFight();
    renderPoker(events);
    renderGameOver();
    feedback(events, prev);
    renderPlanBar();
}

function feedback(events, prev) {
    const v = S.view;
    for (const e of events) {
        switch (e.k) {
            case 'turn':
                if (e.seat === S.you) { toast(`Ваш ход · раунд ${v.round}`, 'info'); sfx('turn'); }
                // Never steal the camera for a bot: a human keeps their own view of the table.
                // A fight the viewer takes part in keeps the camera where it is (no jump to the other witcher).
                else if (board && prev && !v.players[e.seat].bot && !(v.fight && (v.fight.att === S.you || v.fight.def === S.you))) board.focus(v.players[e.seat].loc, 9);
                break;
            case 'move': sfx('step'); break;
            case 'draw': if (e.seat === S.you) sfx('draw'); break;
            case 'gain': sfx('card'); break;
            case 'skill': sfx('shield'); break;
            case 'level': if (e.seat === S.you) banner('Новый уровень', `Уровень ведьмака ${e.v}`); break;
            case 'fightStart': banner(e.vs != null ? 'Битва ведьмаков' : 'Битва', `${v.players[e.seat].name} против: ${e.vs != null ? v.players[e.vs].name : MONSTER[e.mon].name}`, 1800); sfx(e.vs != null ? 'sword' : 'roar'); break;
            case 'fightEnd': sfx(e.result === 'lose' ? 'lose' : 'win'); break;
            case 'trophy': sfx('trophy'); if (e.seat !== S.you) toast(`${v.players[e.seat].name} получает трофей (${e.track}/4)`, 'info'); break;
            case 'spawn': if (board && prev) setTimeout(() => board.focus(e.loc, 9), 400); break;
            case 'elixir': if (e.seat === S.you) sfx('elixir'); break;
            case 'undo': toast('Действие отменено', 'info'); break;
            case 'win': sfx('win'); break;
            case 'hunt': sfx('coin'); break;
            case 'explore': sfx('card'); break;
            case 'gold': sfx('coin'); break;
            case 'gear': sfx('trophy'); if (e.seat === S.you) banner(EVENTS[e.id] ? EVENTS[e.id].kind + ' — ' + EVENTS[e.id].name : 'Снаряжение', 'Карта остаётся у вас до конца игры', 1800); break;
            case 'keep': sfx('card'); if (e.seat === S.you) banner(e.name, 'Карта лежит перед вами', 1600); break;
            case 'quest': sfx('card'); if (board && prev && !(v.players[e.seat] && v.players[e.seat].bot)) setTimeout(() => board.focus(e.loc, 9), 300); break;
            case 'questDone': sfx('trophy'); break;
            case 'd6': sfx('dice'); break;
            case 'mutagenGain': sfx('elixir'); if (e.seat === S.you && MUTAGEN[e.id]) banner((altOn(v) && isMage(v.players[e.seat]) ? 'Руна — ' : 'Мутаген — ') + mutagenName(v, v.players[e.seat], e.id), 'Срабатывает раз за битву', 1800); break;
            // «Легендарная охота»
            case 'legendCard': sfx('roar', 0.05); toast(`Легендарный монстр: ${e.pts} очк. перемещения`, 'info'); break;
            case 'legendMove': if (board && prev) board.focus(e.to, 9); break;
            case 'ruin': sfx('card'); if (e.seat === S.you) showRuinWindow(e.id); else toast(`${v.players[e.seat].name} получает жетон руин`, 'info'); break;
            case 'lost': sfx('lose'); break;
            case 'mutagen': sfx('elixir'); if (MUTAGEN[e.id]) toast(`${v.players[e.seat].name}: ${mutagenName(v, v.players[e.seat], e.id)}`, 'info'); break;
        }
    }
    fightEvents(events, prev);
}

function renderGameOver() {
    const v = S.view, el = $('gameover');
    if (!v || v.stage !== 'over') { el.classList.add('hidden'); return; }
    if (el.dataset.closed === String(v.round)) return;
    const w = v.winner != null ? v.players[v.winner] : null;
    const rank = v.soloRank ? `<p style="font-size:18px">${esc(v.soloRank)}</p>` : '';
    const leg = v.legend ? MONSTER[v.legend.mon] : null;
    el.innerHTML = `<div class="box"><h1>${w ? (w.seat === S.you ? 'Победа!' : esc(w.name) + ' побеждает') : v.lost ? 'Поражение' : 'Игра окончена'}</h1>
        ${w ? `<p>${leg ? `${esc(SCHOOLS[w.school].school)} побеждает легендарного монстра — ${esc(leg.name)} — за ${w.turns} ход(ов).` : `${esc(SCHOOLS[w.school].school)} собирает ${w.track} трофея за ${w.turns} ход(ов).`}</p>` : ''}
        ${v.lost && leg ? `<p>Карты перемещения закончились: ${esc(leg.name)} ввергает Континент в хаос.</p>` : ''}${rank}
        <div style="display:flex;gap:10px;justify-content:center;margin-top:14px">
        <button class="btn" id="goClose">Посмотреть стол</button>${S.host ? '<button class="btn primary" id="goNew">Новая партия</button>' : ''}</div></div>`;
    el.classList.remove('hidden');
    $('goClose').onclick = () => { el.dataset.closed = String(v.round); el.classList.add('hidden'); };
    const n = $('goNew'); if (n) n.onclick = () => send({ t: 'newGame' });
}

// ---------------------------------------------------------------------------------------------
// Hotkeys
// ---------------------------------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        if (e.key === 'Enter' && e.target.id === 'chatInput') return;
        if (e.key !== 'Escape') return;
    }
    // The save/lobby dialog owns the keyboard while it is open (its box handles Enter/Esc itself).
    if (askVisible()) { if (e.key === 'Escape') askDismiss(); return; }
    if (!S.view) { if (e.key === 'Enter' && $('lStart')) $('lStart').click(); return; }
    // While a viewer/help overlay is open only its own Esc works: a stray Enter must not
    // answer a prompt hidden underneath.
    const overlay = ['viewer', 'help'].find(id => !$(id).classList.contains('hidden'));
    if (overlay) { if (e.key === 'Escape') $(overlay).classList.add('hidden'); return; }
    if (e.key === 'F1') { e.preventDefault(); openHelp(); return; }
    if (pokerKey(e)) { e.preventDefault(); return; }
    if (promptKey(e)) { e.preventDefault(); return; }
    if (fightKey(e)) { e.preventDefault(); return; }
    if (S.ui.pay) {
        if (e.key === 'Enter') { confirmMove(); return; }
        if (e.key === 'Escape') { cancelMove(); return; }
    }
    const k = e.key.toLowerCase();
    if ((k === 'z' || k === 'я') && (e.ctrlKey || !e.altKey)) {
        // В репетиции отмена относится к заготовке, а не к настоящему столу.
        if (PLAN.mode) { if (PLAN.cmds.length) stepBack(); return; }
        send({ t: 'undo' });
        return;
    }
    if (k === 'r' || k === 'к') { S.ui.rowOpen = !S.ui.rowOpen; renderRow(S.view); return; }
    if (e.key === 'Home') { board && board.focus(null); return; }
    if (e.key === ' ') { e.preventDefault(); const p = S.view.turn ? S.view.players[S.view.turn.seat] : me(); if (p && board) board.focus(p.loc, 7.5); return; }
    // Nothing is waiting for a confirmation: Enter opens the chat.
    if (e.key === 'Enter') { const ci = $('chatInput'); if (ci) { $('side').classList.remove('hidden'); document.querySelector('#side [data-tab=chat]').click(); ci.focus(); e.preventDefault(); } return; }
    if (!S.options || !S.options.acting || fightOnScreen() || S.view.prompt) return;
    // Physical keys (any layout). W/A/S/D are reserved for panning the camera (board.js).
    const c = e.code;
    if (c === 'KeyT') doLocAction();
    else if (c === 'KeyF') phase2('fight');
    else if (c === 'KeyM') phase2('meditate');
    else if (c === 'KeyE') phase2(S.options.phase2.some(x => x.id === 'skipPhase2') ? 'skipPhase2' : 'endExplore');
    else if (c === 'KeyQ') { const q = S.options && (S.options.quests || []).find(x => !x.err); if (q) cmd({ t: 'quest', i: q.i }, 'задание'); }
});

// Side tabs and chat
for (const b of document.querySelectorAll('#side .tabs button')) b.onclick = () => {
    S.ui.tab = b.dataset.tab;
    for (const x of document.querySelectorAll('#side .tabs button')) x.classList.toggle('on', x === b);
    $('log').classList.toggle('hidden', S.ui.tab !== 'log');
    $('chat').classList.toggle('hidden', S.ui.tab !== 'chat');
    $('chatForm').classList.toggle('hidden', S.ui.tab !== 'chat');
};
$('chatForm').onsubmit = (e) => { e.preventDefault(); const i = $('chatInput'); if (i.value.trim()) send({ t: 'chat', text: i.value }); i.value = ''; };

// Debug/test hook (headless screenshots): window.__witcher.
initZoom();
window.__witcher = { S, send, startMove, confirmMove, phase2, get board() { return board; } };

loadArtIndex().then(connect);
