import { CHYTRID_ATTACK_CARDS, CHYTRID_EVENT_CARDS, CHYTRID_LIMITS, CHYTRID_WEAKNESSES, chytridEventText } from '/shared/data/chytrids.mjs';
import { eventTextFor } from '/shared/data/event-text.mjs';
import { bagTokenLabel, bagTokenIcon, bagTokenGlyph } from '/shared/bag-tokens.mjs';
import { enemySetsFor, enemySetName, lobbyEnemySetId, RULES_MODES } from '/shared/dlc.mjs';
// app.js — Nemesis client: lobby, HUD, prompts, hand, log, chat, undo. Talks to server.mjs over
// WebSocket and renders the 3D board through scene3d.js.

import { Scene3D, Preview3D, setPreviewCameraPose } from './scene3d.js';
import { TUNE } from './tuning.js';
import { galleryPods } from './gallery.js';
import { characterColors } from './characters.js';
import { characterPartSlots, characterParts } from '../shared/appearance.mjs';
import { PAINT_PATTERNS, PAINT_SCALES, TRIM_PRESETS, TRIM_ZONE, detailKey, parseDetailKey } from '../shared/paint.mjs';
import { DiceUI } from './dice.js';
import { makeBannerQueue } from './banner-queue.mjs';
import { TableFX } from './fx.js';
// One icon on the table is drawn rather than typed: the chytrid spore verdict names a glyph of this
// set (view.mjs sends `icon: 'spore'`), because a mushroom is the wrong picture for a spore.
import { ic } from './icons.mjs';
import { itemDeckBadge, knowledgeTrack, larvaBadge, slimeBadge } from './status-display.mjs';
import * as Snd from './sound.js';
import { cardArt, cardHtml, computerArt, describeCard, esc, setCardRules, butcherArt, itemArtHtml, itemLabel, itemTitle, objectiveArt, roomActionText, woundName, woundShort, woundText, weaknessCard, eventArt, attackArt, panicArt, queenArt, itemArt } from './cards.js';
import { ROOM_TILES, BASIC_TILES, ADDITIONAL_TILES, VISUAL_TILES, ORIGINAL_ROOM_INFO, galleryShip, tileKeyedEdits, tileName, searchDecks } from '/shared/ship.mjs';
import { ORIGINAL_CHARACTERS } from '/shared/data/original-characters.mjs';
import { ITEMS, INTRUDER_NAMES, COMPUTER_CARDS, OBJECTIVES, DESTINATION_NAMES, COORDINATE_CARDS, CHARACTERS, ADAPTATIONS, WEAKNESSES, FEATS, CHARACTER_TRAITS, objectiveTextOf,
    EVENT_CARDS, ATTACK_CARDS, QUEEN_CARDS, WOUNDS, DECK_NAMES } from '/shared/data/cards.mjs';
import { adaptationSlots, toughnessText, attackDisplayText } from './carnomorph-ui.mjs';
import { CARNOMORPH_MUTATIONS, CARNOMORPH_ATTACK_CARDS } from '/shared/data/carnomorphs.mjs';
import { CARNOMORPH_EVENT_CARDS, carnomorphEventText } from '/shared/data/carnomorph-events.mjs';
import { RX_CARNOMORPH_MUTATIONS, RX_MUTATION_ART, RX_CARNOMORPH_ATTACK_CARDS, RX_CARNOMORPH_EVENT_CARDS, RX_CARNOMORPH_BUTCHER_BY_ID } from '/shared/data/carnomorphs-redux.mjs';
import { ORIGINAL_EVENT_CARDS, ORIGINAL_ATTACK_CARDS } from '/shared/data/original-cards.mjs';
import { VOID_ATTACK_CARDS, VOID_EVENT_CARDS, VOID_PANIC_CARDS, VOID_WEAKNESSES } from '/shared/data/voidseeders.mjs';

const $ = id => document.getElementById(id);
const PHASES = { setup: 'Подготовка', draft: 'Выбор персонажей', player: 'Фаза игроков', intruder: 'Фаза чужих', event: 'Фаза событий', cleanup: 'Завершение раунда' };
const WORKSHOP_LABELS = {
    soldier: { title: 'Солдат', button: 'Мастерская Солдата', hint: 'Шлем, броня, оружие и ранец', caption: 'Модель · силовая броня' },
    scout: { title: 'Разведчица', button: 'Мастерская Разведчицы', hint: 'Волосы, броня, наруч и винтовка', caption: 'Модель · разведка' },
    mechanic: { title: 'Механик', button: 'Мастерская Механика', hint: 'Маска, инструменты и ранец', caption: 'Модель · техническая служба' },
    pilot: { title: 'Пилот', button: 'Мастерская Пилота', hint: 'Причёска, монокль, куртка и снаряжение', caption: 'Модель · пилотирование' },
    hacker: { title: 'Хакер', button: 'Мастерская Хакера', hint: 'Капюшон, маска и киберруки', caption: 'Модель · цифровая разведка' },
    scientist: { title: 'Учёный', button: 'Мастерская Учёного', hint: 'Очки, кресло и планшет', caption: 'Модель · исследования' },
    medic: { title: 'Медик', button: 'Мастерская Медика', hint: 'Причёска, маска и аптечка', caption: 'Модель · медицина' },
    janitor: { title: 'Уборщик', button: 'Мастерская Уборщика', hint: 'Борода, кепка и пылесос', caption: 'Модель · обслуживание' },
    ceo: { title: 'Директор', button: 'Мастерская Директора', hint: 'Причёска, пальто и робот', caption: 'Модель · руководство' },
    android: { title: 'Андроид', button: 'Мастерская Андроида', hint: 'Причёска, жилет и брюки', caption: 'Модель · синтетический экипаж' },
    convict: { title: 'Заключённый', button: 'Мастерская Заключённого', hint: 'Намордник, импланты и татуировки', caption: 'Модель · заключение' },
    psych: { title: 'Психолог', button: 'Мастерская Психолога', hint: 'Причёска, гарнитура и дроны', caption: 'Модель · поддержка экипажа' },
    bounty: { title: 'Охотник за головами', button: 'Мастерская Охотника', hint: 'Причёска, броня и снаряжение собаки', caption: 'Модель · охотник и спутник' },
    captain: { title: 'Капитан', button: 'Мастерская Капитана', hint: 'Причёска и броня', caption: 'Модель · командование' },
    survivor: { title: 'Выжившая', button: 'Мастерская Выжившей', hint: 'Причёска, бандана, рация и снаряжение', caption: 'Модель · выживание' },
    xeno: { title: 'Ксенобиолог', button: 'Мастерская Ксенобиолога', hint: 'Кудри, манипулятор и исследовательское снаряжение', caption: 'Модель · ксенобиология' },
    labrat: { title: 'Подопытная', button: 'Мастерская Подопытной', hint: 'Причёска, одежда и другие детали', caption: 'Модель · эксперимент' },
    sentry: { title: 'Охранник', button: 'Мастерская Охранника', hint: 'Оптика, броня и другие детали', caption: 'Модель · служба охраны' },
};

// What a designer changed in the editor's Nemesis tab (editor.bat): the door numbers and the parts
// of the board (moved, turned, recoloured, hidden, deleted). Both files are optional and local.
let BOARD_EDITS = {};
try {
    const r = await fetch('/client/tuning.json', { cache: 'no-store' });
    if (r.ok) TUNE.load((await r.json()).values || {});
} catch { /* no saved tuning next to the client: run on the defaults */ }
// The file is written by the editor next to the client, and a Windows checkout keeps the client in
// "Nemesis/" while a Linux one uses "nemesis/" — the same folder on one machine, two paths in git.
// Either place is tried, so the saved edits load on both.
let rawBoardEdits = {};
for (const url of ['/client/board-edits.json', '/Nemesis/client/board-edits.json']) {
    try {
        const r = await fetch(url, { cache: 'no-store' });
        if (!r.ok) continue;
        const j = await r.json();
        if (j && j.edits && typeof j.edits === 'object' && !Array.isArray(j.edits)) {
            // On a case-sensitive checkout both paths can exist as separate files. Merge both, with
            // the canonical lowercase path (fetched first) winning duplicate ids.
            rawBoardEdits = Object.assign({}, j.edits, rawBoardEdits);
        }
    } catch { /* try the other case */ }
}
BOARD_EDITS = tileKeyedEdits(rawBoardEdits);

// ---------------------------------------------------------------------------------------------
// Network
// ---------------------------------------------------------------------------------------------
let ws = null, wsTimer = null;
const net = {
    send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); },
    connect() {
        const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
        ws = new WebSocket(proto + location.host + '/ws');
        ws.onopen = () => { net.send({ t: 'join', token: localStorage.getItem('nemesis.token'), name: localStorage.getItem('nemesis.name') || '' }); };
        ws.onmessage = e => onMessage(JSON.parse(e.data));
        ws.onclose = () => { app.pendingParts = null; notice('Связь с сервером потеряна. Переподключение…', 'error'); clearTimeout(wsTimer); wsTimer = setTimeout(net.connect, 1500); };
    },
};

// ---------------------------------------------------------------------------------------------
// App state
// ---------------------------------------------------------------------------------------------
const app = {
    me: null, host: false, spectator: false,
    lobby: null, view: null, logEntries: [], selectedCards: new Set(), hoverRoom: null,
    charId: null, colors: {}, parts: {}, pendingParts: null, labWorkshop: false, name: '', ready: false, menuCollapsed: true,
    canUndo: false, canRollBack: false, bagShown: null, bagTimer: null, deckKind: 'event', altHeld: false,
    wp: null, itemPick: null, itemPickMin: false, gallery: false,
    rules: 'redux',     // lobby ruleset the host has picked (mirrors L.settings.rules)
    hoverCard: null,    // card under the pointer: { kind: 'card', id } | { kind: 'item', uid }
    showing: null,      // the card currently shown to the table: { card, from, cid }
    showCid: '',        // id of my own show, so the server echo does not draw it twice
    showTimer: null,
};
const EVENT_BY_ID = Object.fromEntries([...EVENT_CARDS, ...ORIGINAL_EVENT_CARDS, ...CARNOMORPH_EVENT_CARDS, ...RX_CARNOMORPH_EVENT_CARDS, ...VOID_EVENT_CARDS, ...CHYTRID_EVENT_CARDS].map(e => [e.id, e]));
const ATTACK_BY_ID = Object.fromEntries([...ATTACK_CARDS, ...ORIGINAL_ATTACK_CARDS, ...CARNOMORPH_ATTACK_CARDS, ...RX_CARNOMORPH_ATTACK_CARDS, ...VOID_ATTACK_CARDS, ...CHYTRID_ATTACK_CARDS].map(e => [e.id, e]));
const PANIC_BY_ID = Object.fromEntries(VOID_PANIC_CARDS.map(c => [c.id, c]));
let scene = null, preview = null, dice = null, tableFx = null;
// Everything that answers a noise die queues behind it: the token banner (this queue), the room flip
// (scene.setTokenHold) and the follow-up question (dice.onLanded). The gate is the die on the table.
const exploreBanners = makeBannerQueue((text, tone) => showCenterTurnBanner(text, tone));
exploreBanners.setGate(() => !!(dice && dice.isVisible()));
/** Is the noise die still on screen? While it is, nothing may answer it. */
function dieOnTable() { return !!(dice && dice.isVisible()); }
let galleryScene = null;   // lobby room gallery: its own small 3D scene, built on first open
let cursorSent = 0, lastFloor = null;

function onMessage(m) {
    switch (m.t) {
        case 'welcome':
            if (m.token) localStorage.setItem('nemesis.token', m.token);
            app.me = m.seat; app.spectator = m.spectator;
            break;
        case 'lobby': app.lobby = m; renderLobby(); break;
        case 'state':
            // The server stamps every state with the build it is serving. A tab that outlived a
            // restart (the socket reconnects on its own) would otherwise keep running the old scene
            // for ever — it would draw a door that no longer exists in the code. Reload instead.
            if (m.build && window.__BUILD && m.build !== window.__BUILD && !app.reloaded) {
                app.reloaded = true;
                location.reload();
                return;
            }
            if (!m.view) { app.view = null; $('hud').classList.add('hidden'); $('lobby').classList.remove('hidden'); $('endOverlay').classList.add('hidden'); return; }
            if (app.labWorkshop) closeLabWorkshop(false);
            app.me = m.you; app.host = m.host;
            setCardRules(m.view.rules);
            if (m.full) {
                app.logEntries = [];
                // A reconnect, undo or restored game is a new baseline, not new table events.
                if (tableFx) tableFx.reset();
                if (scene) {
                    const effects = m.view.fx || [], last = effects[effects.length - 1];
                    scene.fxSeen = last ? (last.seq ?? last.n) : 0;
                }
            }
            app.logEntries.push(...m.view.log);
            app.view = m.view; app.undoDepth = m.undoDepth; app.history = m.history; app.canUndo = !!m.canUndo; app.canRollBack = !!m.canRollBack;
            if (m.full) {
                app.surpriseNoticeSeen = m.view.surpriseNotice?.n || 0;
                app.exploreNoticeSeen = m.view.exploreNotice?.n || 0;
            } else {
                const sn = m.view.surpriseNotice;
                if (sn && sn.n > (app.surpriseNoticeSeen || 0)) {
                    app.surpriseNoticeSeen = sn.n;
                    const target = m.view.players[sn.player]?.name || 'персонаж';
                    showCenterTurnBanner((sn.attack ? '⚠ ' : '✓ ') + sn.text + ' · ' + target);
                    flashEdges(sn.attack ? 'danger' : 'safe');
                }
                const en = m.view.exploreNotice;
                if (en && en.n > (app.exploreNoticeSeen || 0)) {
                    app.exploreNoticeSeen = en.n;
                    // A «Опасность» token turns the noise of that entry over itself (under the original
                    // rules the die never even leaves the table), which looks like a roll that broke.
                    // The banner is painted the noise yellow, so the table reads a special token.
                    const effect = en.token && typeof en.token === 'object' ? en.token.effect : en.token;
                    const tone = effect === 'danger' ? 'danger' : effect === 'silence' ? 'quiet' : '';
                    // Held while the noise die of this very entry is still on the table.
                    exploreBanners.push('Жетон исследования: ' + explorationTokenLabel(en.token), tone);
                }
            }
            if (app.gallery) closeGallery();       // the table started while the gallery was open
            if (app.wp && (!app.view.prompt || app.view.prompt.id !== app.wp.prId)) closeWorldPop();
            renderGame();
            if (m.poses && scene) for (const [pid, pose] of Object.entries(m.poses)) scene.setPose(Number(pid), pose, true);
            break;
        case 'notice': notice(m.text, m.kind); break;
        case 'chat': addChat(m); break;
        case 'savesList': renderSavesList(m.saves); break;
        case 'saveDownload': downloadJson(m.name + '.json', m.data); break;
        case 'saved':
            notice('Игра сохранена: ' + m.name, 'good');
            if (m.data && app.downloadingSave) {
                app.downloadingSave = false;
                downloadJson(m.name + '.json', m.data);
            }
            net.send({ t: 'listSaves' });
            break;
        case 'show': {
            // A card somebody shows to the table. My own show is already on screen (sent locally),
            // so the echo only confirms it reached the others.
            if (m.pid === app.me && m.cid && m.cid === app.showCid) break;
            presentCard(m.card, m.from || 'Игрок');
            break;
        }
        case 'cursor': if (scene && app.view && m.pid !== app.me) { const p = app.view.players[m.pid]; if (p && CHARACTERS[p.charId]) scene.setCursor(m.pid, m.x, m.z, CHARACTERS[p.charId].color, p.name, m.off); } break;
        case 'pose': if (scene && m.pid !== app.me) scene.setPose(m.pid, m.pose, false); break;
        case 'ping': if (scene && app.view) { const p = app.view.players[m.pid]; if (p && CHARACTERS[p.charId]) { scene.ping(m.x, m.z, CHARACTERS[p.charId].color); Snd.play('ping'); if (m.pid !== app.me) notice('📍 ' + p.name + (m.room ? ' указывает на ' + roomLabel(m.room) : ' указывает на стол'), 'ping'); } } break;
    }
}

/** Big card at the right edge of the screen, then the same card as a chat entry. */
const CARD_SHOW_MS = 5000;
function cardBlock(card, cls) {
    const art = card.art ? '<div class="cb-art" style="background-image:url(' + esc(card.art) + ')"></div>'
        : '<div class="cb-art plain"><span>🂠</span></div>';
    return '<div class="' + cls + '">' + art + (card.tag ? '<span class="tag">' + esc(card.tag) + '</span>' : '') +
        '<b>' + esc(card.name) + '</b><small>' + esc(card.text || '') + '</small></div>';
}
function presentCard(card, from) {
    if (!card || !card.name) return;
    const box = $('cardShow');
    clearTimeout(app.showTimer);
    // A card still on screen goes straight to the chat: nobody should lose a shown card.
    if (app.showing) addChatCard(app.showing.from, app.showing.card);
    app.showing = { card, from };
    box.innerHTML = '<div class="cs-from">' + esc(from || 'Игрок') + ' показывает</div>' + cardBlock(card, 'cs-card');
    box.classList.remove('hidden');
    requestAnimationFrame(() => box.classList.add('on'));
    app.showTimer = setTimeout(() => {
        box.classList.remove('on');
        setTimeout(() => { if (!box.classList.contains('on')) box.classList.add('hidden'); }, 260);
        addChatCard(from, card);
        if (app.showing && app.showing.card === card) app.showing = null;
    }, CARD_SHOW_MS);
}
function addChatCard(from, card) {
    const d = document.createElement('div');
    d.className = 'chat-line';
    d.innerHTML = '<b>' + esc(from || 'Игрок') + ':</b> <span class="chat-show">показывает карту</span>' + cardBlock(card, 'chat-card');
    $('chatLines').appendChild(d);
    $('chatLines').scrollTop = $('chatLines').scrollHeight;
}
/** Card under the pointer, ready to be shown: a hand/action card or an item from the sheet. */
function hoveredCardDesc() {
    const h = app.hoverCard; if (!h || !app.view) return null;
    if (h.kind === 'card') {
        const d = describeCard(h.id);
        return { name: d.name, text: d.text || '', art: cardArt(h.id) || '',
            tag: d.contam ? 'заражение' : d.field ? 'полевые данные' : 'карта действия' };
    }
    const me = app.view.players.find(p => p.id === app.me); if (!me) return null;
    const inst = (me.items || []).find(i => i.uid === h.uid) || (me.armor && me.armor.uid === h.uid ? me.armor : null);
    const d = inst && ITEMS[inst.item]; if (!d) return null;
    return { name: d.name, text: d.text || '', art: itemArt(inst.item) || '', tag: 'предмет' };
}
function showCardToTable(card) {
    const me = app.view && app.view.players.find(p => p.id === app.me);
    const from = me ? me.name : 'Вы';
    const cid = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    app.showCid = cid;
    net.send({ t: 'show', cid, card });
    presentCard(card, from);
    Snd.play('click');
}
// Remember what the pointer is over: a hand/action card or an item anywhere in the UI.
document.addEventListener('pointerover', e => {
    const el = e.target && e.target.closest ? e.target : null;
    if (!el) { app.hoverCard = null; return; }
    const cardEl = el.closest('[data-card]');
    if (cardEl) { app.hoverCard = { kind: 'card', id: cardEl.dataset.card }; return; }
    const itemEl = el.closest('[data-item]');
    app.hoverCard = itemEl ? { kind: 'item', uid: itemEl.dataset.item } : null;
});

/** Emoji stay as typed: the hand-drawn set that used to replace them was rolled back at the table's
 *  request («верни эмоджи, они были лучше»). The call sites are kept so every panel still goes
 *  through one entry point — the day the drawn set is wanted again, only this body changes. */
function drawIcons() { /* no-op: system emoji are shown as authored */ }

function notice(text, kind) {
    const el = document.createElement('div'); el.className = 'notice ' + (kind || ''); el.textContent = text;
    $('notices').appendChild(el);
    setTimeout(() => el.remove(), kind === 'undo' || kind === 'error' ? 7000 : 3500);
}

function explorationTokenLabel(token) {
    if (token && typeof token === 'object') return token.label || ('⚠ жетон ' + (token.value ?? token.effect ?? 'чужих'));
    const labels = { danger: 'Опасность', silence: 'Тишина', slime: 'Слизь', fire: 'Огонь', malfunction: 'Поломка', corpse: 'Труп', turret: 'Турель', door: 'Дверь' };
    return labels[token] || String(token || 'неизвестен');
}
function showCenterTurnBanner(text = 'Ваш ход', tone = '') {
    let el = $('turnCenterBanner');
    if (!el) {
        el = document.createElement('div');
        el.id = 'turnCenterBanner';
        document.body.appendChild(el);
    }
    el.textContent = text;
    el.className = 'turn-center-banner show' + (tone ? ' ' + tone : '');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => {
        el.classList.remove('show');
    }, 2200);
}

// ---------------------------------------------------------------------------------------------
// Lobby
// ---------------------------------------------------------------------------------------------
function renderLobby() {
    drawIcons();   // the lobby's own buttons and tabs use the same hand-drawn set
    const L = app.lobby; if (!L) return;
    const previousCharId = app.charId;
    const activePicker = document.activeElement && document.activeElement.matches
        && document.activeElement.matches('#paintZones input[type="color"]') ? document.activeElement : null;
    const activePickerZone = activePicker && activePicker.dataset.zone;
    const activePickerColor = activePicker && activePicker.value;
    const activeSwatch = document.activeElement && document.activeElement.matches
        && document.activeElement.matches('#paintZones button[data-color]') ? document.activeElement : null;
    const swatchFocus = activeSwatch && { zone: activeSwatch.dataset.zone, color: activeSwatch.dataset.color };
    const inGame = L.phase === 'playing' && app.view;
    $('lobby').classList.toggle('hidden', !!inGame || app.gallery);
    if (inGame) return;
    drawIcons($('lobby'));
    const mySeat = L.seats.find(s => s.id === app.me);
    if (mySeat) {
        // The first lobby of this page load: put back the look the player was building before a crash.
        if (!app.paintRestored) { app.paintRestored = true; restoreAutosave(L, mySeat); }
        if (document.activeElement !== $('nameInput')) $('nameInput').value = mySeat.name;
        app.charId = mySeat.charId; app.colors = mySeat.colors || {}; app.ready = mySeat.ready;
        if (app.charId !== previousCharId) app.pendingParts = null;
        const parts = characterParts(app.charId, mySeat.parts);
        if (!app.pendingParts || JSON.stringify(parts) === app.pendingParts) { app.parts = parts; app.pendingParts = null; }
        if (activePicker && activePickerZone && app.charId === previousCharId) {
            app.colors = Object.assign({}, app.colors, { [activePickerZone]: activePickerColor });
        }
        app.host = mySeat.host;
    }
    const workshop = WORKSHOP_LABELS[app.charId];
    const labAvailable = !!mySeat && !!workshop && characterPartSlots(app.charId).length > 0 && L.phase === 'lobby';
    $('labOpen').classList.toggle('hidden', !labAvailable);
    if (labAvailable) {
        $('labOpenTitle').textContent = workshop.button; $('labOpenHint').textContent = workshop.hint;
        $('labTitle').innerHTML = esc(workshop.title) + ' <span>· мастерская</span>';
        $('labStageName').textContent = workshop.title; $('labStageCaption').textContent = workshop.caption;
        $('labSlotCount').textContent = '/ ' + String(characterPartSlots(app.charId).length).padStart(2, '0');
    }
    if (app.labWorkshop && (!labAvailable || app.charId !== previousCharId)) closeLabWorkshop(false);
    // characters — the original game has its own twelve; the rest of the crew is Redux-only
    const rulesNow = L.settings.rules || 'redux';
    $('charList').innerHTML = Object.entries(L.characters).filter(([, c]) => rulesNow !== 'original' || c.original).map(([id, c]) => {
        const taken = L.seats.some(s => s.charId === id && s.id !== app.me);
        const origGear = rulesNow === 'original' && ORIGINAL_CHARACTERS[id] ? ORIGINAL_CHARACTERS[id].items : null;
        const gear = (origGear && origGear.startItems) || (CHARACTERS[id] ? CHARACTERS[id].startItems : []) || [];
        return '<div class="char-card ' + (id === app.charId ? 'sel' : '') + (taken ? ' taken' : '') + '" data-char="' + id + '" style="border-left:5px solid ' + c.color + '"><b>' + esc(c.name) + '</b><small>' + esc(gear.map(si => (ITEMS[si.item] || {}).name || si.item).join(', ')) + '</small></div>';
    }).join('');
    for (const el of $('charList').querySelectorAll('.char-card')) el.onclick = () => { if (el.classList.contains('taken')) return; net.send({ t: 'lobby', charId: el.dataset.char }); };
    // paint zones
    const ch = L.characters[app.charId];
    if (ch) {
        const keepPicker = activePicker && app.charId === previousCharId;
        if (!keepPicker) {
            $('paintZones').innerHTML = ch.zones.map(z => {
                const cur = characterColors(app.charId, app.colors)[z.id] || z.presets[0];
                const presetSelected = z.presets.some(p => p.toLowerCase() === cur.toLowerCase());
                return '<div class="zone"><span class="zname">' + esc(z.label) + '</span>' +
                    z.presets.map(p => '<button type="button" class="swatch ' + (p.toLowerCase() === cur.toLowerCase() ? 'sel' : '') + '" data-zone="' + z.id + '" data-color="' + p + '" style="background:' + p + '" aria-label="' + esc(z.label) + ': ' + p + '" aria-pressed="' + (p.toLowerCase() === cur.toLowerCase()) + '"></button>').join('') +
                    '<span class="swatch custom ' + (!presetSelected ? 'sel' : '') + '" title="Своя палитра"><input type="color" data-zone="' + z.id + '" value="' + cur + '" aria-label="Свой цвет: ' + esc(z.label) + '"></span></div>';
            }).join('');
            for (const el of $('paintZones').querySelectorAll('.swatch[data-color]')) el.onclick = () => sendColor(el.dataset.zone, el.dataset.color);
            for (const el of $('paintZones').querySelectorAll('input[type=color]')) {
                const zone = el.dataset.zone;
                // A native colour picker emits many `input` events while the user is still choosing.
                // Sending each one causes the lobby broadcast to replace this input mid-selection; keep
                // those changes local for the live preview and send only the committed colour on `change`.
                el.oninput = () => {
                    app.colors = Object.assign({}, app.colors, { [zone]: el.value });
                    updateSwatches(zone, el.value);
                    if (preview) preview.show(app.charId, app.colors, app.parts);
                };
                el.onchange = () => sendColor(zone, el.value);
            }
            // Preset buttons are rebuilt on a lobby broadcast; retain keyboard position afterwards.
            if (swatchFocus && app.charId === previousCharId) {
                const replacement = [...$('paintZones').querySelectorAll('button[data-color]')]
                    .find(el => el.dataset.zone === swatchFocus.zone && el.dataset.color === swatchFocus.color);
                if (replacement) replacement.focus({ preventScroll: true });
            }
        }
        if (!preview) preview = new Preview3D($('previewCanvas'));
        preview.show(app.charId, app.colors, app.parts);
        if (app.labWorkshop) { updateLabSelection(); renderLabPaint(); }
    }
    // seats
    $('seatList').innerHTML = L.seats.map(s => {
        const c = L.characters[s.charId];
        return '<div class="seat ' + (s.online ? '' : 'off') + '"><span class="dot" style="background:' + (c ? c.color : '#888') + '"></span><span class="nm">' + esc(s.name) + (s.host ? ' 👑' : '') + (s.id === app.me ? ' (вы)' : '') + '</span><span class="st">' + (c ? c.name : '') + ' · ' + (s.online ? (s.ready ? 'готов' : 'не готов') : 'оффлайн') + '</span>' +
            (app.host && s.id !== app.me ? '<button class="btn small danger" data-kick="' + s.id + '">✕</button>' : '') + '</div>';
    }).join('') || '<div class="hint">Пока никого…</div>';
    for (const el of $('seatList').querySelectorAll('[data-kick]')) el.onclick = () => net.send({ t: 'lobby', kick: Number(el.dataset.kick) });
    // settings
    $('modeSelect').value = L.settings.mode; $('draftSelect').value = L.settings.draft === false ? '0' : '1'; if (document.activeElement !== $('seedInput')) $('seedInput').value = L.settings.seed || '';
    // The ruleset drives everything below it: which enemy sets exist and what the pack dropdown
    // is allowed to offer. Rebuild the list instead of hiding options, so a stale choice can never
    // survive a switch of rules.
    const rules = L.settings.rules || 'redux';
    app.rules = rules;
    for (const el of document.querySelectorAll('#rulesPick .rules-opt')) {
        const on = el.dataset.rules === rules;
        el.setAttribute('aria-checked', on ? 'true' : 'false');
        el.classList.toggle('locked', !app.host);
        el.disabled = !app.host;
    }
    // Redux-only mechanics (Adaptations, the alternative weakness/evolution switch, the ten-face
    // noise die) are not part of the original game and are taken off the lobby under these rules.
    for (const el of document.querySelectorAll('.redux-only')) el.classList.toggle('hidden', rules !== 'redux');
    // The draft itself is printed in both books with a different number of cards: the 2018 rulebook
    // deals 2 to choose from (p. 8, step 17), Redux deals 3. The label has to say which rule is on.
    if ($('draftSelect') && $('draftSelect').options[0]) {
        $('draftSelect').options[0].textContent = rules === 'original'
            ? 'По правилам: 2 карты → выбрать 1'
            : 'По правилам: 3 карты → выбрать 1';
    }
    const pick = $('enemySetSelect');
    if (pick) {
        const wanted = lobbyEnemySetId(L.settings.enemySet || 'redux', rules);
        pick.innerHTML = enemySetsFor(rules).map(id => '<option value="' + id + '">' + esc(enemySetName(id, rules)) + '</option>').join('');
        pick.value = enemySetsFor(rules).includes(wanted) ? wanted : enemySetsFor(rules)[0];
        pick.disabled = !app.host;
        const es = pick.value;
        // The choice is a row of buttons: each shows the set's own picture from the game and its name.
        if ($('enemySetButtons')) {
            $('enemySetButtons').innerHTML = enemySetsFor(rules).map(id =>
                '<button type="button" class="enemy-btn' + (id === es ? ' on' : '') + '" data-enemy="' + id + '"' +
                (app.host ? '' : ' disabled') + '><span class="enemy-art" style="background-image:url(' + enemySetArt(id, rules) + ')"></span>' +
                '<span class="enemy-name">' + esc(enemySetButtonName(id)) + '</span></button>').join('');
            for (const b of $('enemySetButtons').querySelectorAll('[data-enemy]')) b.onclick = () => {
                if (!app.host || b.dataset.enemy === pick.value) return;
                pick.value = b.dataset.enemy;
                sendSettings();
            };
        }
        $('enemySetHint').textContent = es === 'redux'
            ? (rules === 'original' ? 'Оригинальные чужие: Личинка, Ползун, Трутень, Охотник, Королева.' : 'Чужие Redux: Личинка, Взрослый, Дрон, Королева.')
            : es === 'carnomorphsRedux'
                ? 'Redux-вариант карноморфов: глодатель, падальщик, мясной зверь и мясник. Правила не описаны на картах — берутся из Redux.'
                : 'Дополнение играет по своему печатному правилнику.';
    }
    // Finale-test dials: host-only, like every other lobby setting; applied when «Тест финала» runs.
    if ($('tfContamInput')) {
        const setNum = (id, v, dflt) => {
            const el = $(id);
            if (document.activeElement !== el) el.value = String(v === undefined || v === '' ? dflt : v);
            el.disabled = !app.host;
        };
        setNum('tfContamInput', L.settings.testContam, 3);
        setNum('tfInfectedInput', L.settings.testInfected, 1);
        setNum('tfNormalsInput', L.settings.testNormals, 3);
        setNum('tfMarkersInput', L.settings.testMarkers, 0);
        setNum('tfMadnessInput', L.settings.testMadness, 0);
        $('tfParasiteInput').checked = !!L.settings.testParasite;
        $('tfParasiteInput').disabled = !app.host;
    }
    if ($('adaptSelect')) $('adaptSelect').value = L.settings.adaptations !== undefined ? String(L.settings.adaptations) : '3';
    if ($('alienModeSelect')) $('alienModeSelect').value = L.settings.alienMode === 'weaknesses' ? 'weaknesses' : 'evolutions';
    if ($('undoAnyoneSelect')) { $('undoAnyoneSelect').value = L.settings.undoAnyone ? 'all' : 'host'; $('undoAnyoneSelect').disabled = !app.host; }
    $('modeSelect').disabled = !app.host; $('seedInput').disabled = !app.host;
    if ($('adaptSelect')) $('adaptSelect').disabled = !app.host || L.settings.alienMode === 'weaknesses';
    if ($('alienModeSelect')) $('alienModeSelect').disabled = !app.host;
    $('lanAddr').textContent = L.addresses.length ? L.addresses.map(a => 'http://' + a + ':' + L.port).join('   ') : location.origin;
    $('readyBtn').textContent = app.ready ? 'Не готов' : 'Готов';
    $('readyBtn').disabled = app.spectator;
    const online = L.seats.filter(s => s.online);
    $('startBtn').disabled = !app.host || online.length < 1 || online.some(s => !s.ready);
    $('startBtn').title = app.host ? 'Все подключённые игроки должны нажать «Готов»' : 'Начать может только ведущий';
    if ($('testFinalBtn')) { $('testFinalBtn').disabled = !app.host || online.length < 1; $('testFinalBtn').title = app.host ? 'Тест финальной проверки с текущими правилами и выбранным набором чужих' : 'Запустить тест может только ведущий'; }
}
function updateSwatches(zone, color) {
    let isPreset = false;
    for (const el of $('paintZones').querySelectorAll('.swatch[data-color]')) if (el.dataset.zone === zone) {
        const selected = el.dataset.color.toLowerCase() === color.toLowerCase();
        isPreset ||= selected;
        el.classList.toggle('sel', selected);
        el.setAttribute('aria-pressed', String(selected));
    }
    for (const input of $('paintZones').querySelectorAll('input[type=color]')) if (input.dataset.zone === zone) {
        if (input.value !== color) input.value = color;
        input.parentElement.classList.toggle('sel', !isPreset);
    }
}
function sendColor(zone, color) {
    if (!ws || ws.readyState !== 1) {
        // A picker may have changed the local preview, but it cannot be saved while offline.
        const seat = app.lobby?.seats.find(s => s.id === app.me);
        app.colors = Object.assign({}, seat?.colors);
        const current = characterColors(app.charId, app.colors)[zone]
            || app.lobby?.characters?.[app.charId]?.zones?.find(z => z.id === zone)?.presets?.[0] || '#888888';
        updateSwatches(zone, current);
        if (preview) preview.show(app.charId, app.colors, app.parts);
        notice('Нет связи с сервером — изменения не сохранены.', 'error');
        return;
    }
    app.colors = Object.assign({}, app.colors, { [zone]: color });
    updateSwatches(zone, color);
    if (preview) preview.show(app.charId, app.colors, app.parts);
    rememberPaint();
    net.send({ t: 'lobby', colors: app.colors });
}

// ---------------------------------------------------------------------------------------------
// Character workshop. It reuses the lobby's 3D canvas so switching screens does not
// create another WebGL engine. The server validates the selected ids and shares them with the table.
// ---------------------------------------------------------------------------------------------
let labCameraPose = null;
function setLabPage(page) {
    const details = page === 'parts', colors = page === 'colors', saves = page === 'saves';
    $('labPartsTab').setAttribute('aria-pressed', String(details));
    $('labColorsTab').setAttribute('aria-pressed', String(colors));
    $('labSavesTab').setAttribute('aria-pressed', String(saves));
    $('labOptions').classList.toggle('hidden', !details);
    $('labColorPanel').classList.toggle('hidden', !colors);
    $('labSavesPanel').classList.toggle('hidden', !saves);
    $('labReset').classList.toggle('hidden', !details);
    // A long list of parts may have been scrolled to its end before switching pages.
    $('labOptions').parentElement.scrollTop = 0;
    if (saves) renderLabSaves();
}
function updateLabSelection() {
    for (const button of $('labOptions').querySelectorAll('[data-part][data-value]')) {
        button.setAttribute('aria-pressed', String(app.parts[button.dataset.part] === button.dataset.value));
    }
}
function setLabParts(parts) {
    if (!characterPartSlots(app.charId).length || !app.labWorkshop) return;
    if (!ws || ws.readyState !== 1) { notice('Нет связи с сервером — изменения не сохранены.', 'error'); return; }
    app.parts = characterParts(app.charId, parts);
    app.pendingParts = JSON.stringify(app.parts);
    updateLabSelection();
    if (preview) preview.show(app.charId, app.colors, app.parts);
    rememberPaint();
    net.send({ t: 'lobby', parts: app.parts });
}
function openLabWorkshop() {
    if (!preview || !WORKSHOP_LABELS[app.charId] || !characterPartSlots(app.charId).length || app.spectator || !app.lobby || app.lobby.phase !== 'lobby') return;
    renderLabOptions(app.charId);
    app.labWorkshop = true;
    $('labColorHost').appendChild($('paintZones'));
    setLabPage('parts');
    $('labWorkshop').classList.remove('hidden');
    $('labCanvasHost').appendChild($('previewCanvas'));
    const cam = preview.camera;
    labCameraPose = { alpha: cam.alpha, beta: cam.beta, radius: cam.radius, target: cam.target.clone() };
    // Frame the seated scientist and the wider/taller companion models without cutting them off.
    const framing = {
        scientist: { x: 0, y: 0.7, radius: 2.9 },
        ceo: { x: -0.2, y: 0.95, radius: 3.7 },
        bounty: { x: 0.17, y: 0.95, radius: 3.7 },
        xeno: { x: 0, y: 1.05, radius: 3.6 },
    }[app.charId] || { x: 0, y: 0.95, radius: 3.3 };
    setPreviewCameraPose(cam, {
        target: new (window.BABYLON.Vector3)(framing.x, framing.y, 0),
        alpha: Math.PI / 2 - 0.28, beta: 1.3, radius: framing.radius,
    });
    preview.show(app.charId, app.colors, app.parts);
    updateLabSelection();
    // Painting by picking: clicks on the figure choose a body part while the workshop is open.
    app.selectedParts = [];
    app.copyMode = false;
    preview.onPartPick = (part, shift) => onPaintPick(part, shift);
    preview.setSelectedParts([]);
    preview.setPaintPick(true);
    renderLabPaint();
    preview.engine.resize();
    requestAnimationFrame(() => { if (app.labWorkshop && preview) preview.engine.resize(); });
    $('labClose').focus();
}
function closeLabWorkshop(restoreFocus = true) {
    if (!app.labWorkshop) return;
    app.labWorkshop = false;
    if (preview) { preview.setPaintPick(false); preview.setSelectedParts([]); preview.onPartPick = null; }
    app.selectedParts = []; app.copyMode = false;
    $('charPreview').appendChild($('previewCanvas'));
    $('paintLobbyHost').appendChild($('paintZones'));
    $('labWorkshop').classList.add('hidden');
    if (preview && labCameraPose) {
        setPreviewCameraPose(preview.camera, labCameraPose);
        labCameraPose = null;
        requestAnimationFrame(() => { if (preview) preview.engine.resize(); });
    }
    if (restoreFocus && !$('labOpen').classList.contains('hidden')) $('labOpen').focus({ preventScroll: true });
}
function renderLabOptions(charId) {
    $('labOptions').innerHTML = characterPartSlots(charId).map((slot, i) =>
        '<section class="lab-slot" role="group" aria-labelledby="lab-slot-' + slot.id + '">' +
        '<div class="lab-slot-heading"><h4 id="lab-slot-' + slot.id + '"><span>' + String(i + 1).padStart(2, '0') + '</span>' + esc(slot.label) + '</h4><small>' + esc(slot.hint) + '</small></div>' +
        '<div class="lab-preset-grid">' + slot.options.map(option =>
            '<button type="button" class="lab-preset" data-part="' + slot.id + '" data-value="' + option.id + '" aria-pressed="false"><b>' + esc(option.label) + '</b><small>' + esc(option.detail) + '</small></button>'
        ).join('') + '</div></section>'
    ).join('');
}
$('labOptions').onclick = e => {
    const button = e.target.closest('[data-part][data-value]');
    if (button) setLabParts(Object.assign({}, app.parts, { [button.dataset.part]: button.dataset.value }));
};
$('labOpen').onclick = openLabWorkshop;
$('labClose').onclick = () => closeLabWorkshop();
$('labDone').onclick = () => closeLabWorkshop();
$('labPartsTab').onclick = () => setLabPage('parts');
$('labColorsTab').onclick = () => setLabPage('colors');
$('labReset').onclick = () => setLabParts({});

// ---------------------------------------------------------------------------------------------
// Painting geometric parts. Every mesh of the figure is a part: click one to select it, Shift+click to add
// or remove parts from the selection. The selected parts get one colour, pattern, pattern size, second
// colour, or are hidden; parts can also take the paint of another part. The parts carry no names.
// ---------------------------------------------------------------------------------------------
const PAINT_SAVES_KEY = 'nemesis.paint.saves';
const PAINT_AUTO_KEY = 'nemesis.paint.autosave';
const PAINT_PALETTE_KEY = 'nemesis.paint.palette';
const PAINT_PALETTE_MAX = 24;
const PAINT_FIELDS = ['', 'p', '2', 's', 'h'];

/** The current selection, without parts that the figure no longer has. */
function currentSelection() {
    const parts = preview ? preview.partList() : [];
    if (!parts.length) return [];
    app.selectedParts = (app.selectedParts || []).filter(sel => parts.some(p => p.zone === sel.zone && p.id === sel.id));
    return app.selectedParts;
}
function isSelected(part) {
    return currentSelection().some(p => p.zone === part.zone && p.id === part.id);
}
function setSelection(parts) {
    app.selectedParts = parts.map(p => ({ zone: p.zone, id: p.id }));
    if (preview) preview.setSelectedParts(app.selectedParts);
    renderLabPaint();
}
/** One click on the figure: select this part alone, or with Shift add/remove it. A copy request takes its paint. */
function onPaintPick(part, shift) {
    if (!part) return;
    setLabPage('colors');
    if (app.copyMode) { copyPaintTo(part); return; }
    if (!shift) { setSelection([part]); return; }
    const sel = currentSelection();
    setSelection(isSelected(part) ? sel.filter(p => !(p.zone === part.zone && p.id === part.id)) : [...sel, part]);
}
/** Palette colours the player keeps (saved in this browser). */
function readPalette() {
    try { const list = JSON.parse(localStorage.getItem(PAINT_PALETTE_KEY) || '[]'); return Array.isArray(list) ? list.filter(c => /^#[0-9a-fA-F]{6}$/.test(c)) : []; }
    catch { return []; }
}
function writePalette(list) { try { localStorage.setItem(PAINT_PALETTE_KEY, JSON.stringify(list.slice(0, PAINT_PALETTE_MAX))); } catch { /* storage full */ } }

/** The colour and pattern of one part as the figure shows it (zone colour where the part has none). */
function effectivePaint(part) {
    const resolved = characterColors(app.charId, app.colors);
    const get = field => app.colors[detailKey(part.zone, part.id, field)];
    return {
        colour: get('') || (part.zone === TRIM_ZONE ? part.hex : resolved[part.zone]) || '#888888',
        p: get('p'), '2': get('2'), s: get('s'), g: get('g'),
    };
}
function renderLabPaint() {
    const host = $('labPaintPart'); if (!host) return;
    const ch = app.lobby && app.lobby.characters && app.lobby.characters[app.charId];
    if (!app.labWorkshop || !ch || !preview) { host.innerHTML = ''; return; }
    const sel = currentSelection();
    const hiddenCount = Object.keys(app.colors).filter(k => /~h$/.test(k)).length;
    let html = sel.length ? '<div class="lab-part-bar"><span>Выбрано деталей: ' + sel.length + '</span>' +
        '<button type="button" class="btn small" data-paint-act="clear">Снять выбор</button></div>' : '';
    if (app.copyMode) {
        html += '<p class="lab-part-hint lab-part-copy">Нажмите деталь на модели, с которой нужно скопировать покрас.</p>' +
            '<button type="button" class="btn small" data-paint-act="copy-cancel">Отмена</button>';
    } else if (!sel.length) {
        html += '<p class="lab-part-hint">Нажмите деталь на модели. Shift + клик — добавить деталь к выбору или убрать её.</p>';
    } else {
        const presets = [];
        for (const z of new Set(sel.map(p => p.zone))) for (const c of (z === TRIM_ZONE ? TRIM_PRESETS : (ch.zones.find(x => x.id === z) || { presets: [] }).presets)) if (!presets.includes(c)) presets.push(c);
        const palette = readPalette();
        const first = effectivePaint(sel[0]);
        const pattern = first.p || 'solid';   // the pattern shown is the first selected part's
        const second = app.colors[detailKey(sel[0].zone, sel[0].id, '2')] || '#1b1f25';
        const scale = Number(app.colors[detailKey(sel[0].zone, sel[0].id, 's')] || 1);
        const hiddenAll = sel.every(p => app.colors[detailKey(p.zone, p.id, 'h')] === 1);
        const swatches = (list, attr) => list.map(c => '<button type="button" class="swatch" ' + attr + ' data-color="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>').join('');
        html += '<div class="lab-part-row"><span>Цвет</span><div class="lab-part-swatches">' +
            swatches(presets, 'data-paint-color') +
            '<input type="color" data-paint-picker value="' + first.colour + '" aria-label="Свой цвет"></div></div>' +
            '<div class="lab-part-row"><span>Мои цвета</span><div class="lab-part-swatches">' + swatches(palette, 'data-palette-color') +
            '<button type="button" class="btn small" data-paint-act="palette-add">+ текущий</button></div></div>' +
            '<div class="lab-part-row"><span>Узор</span><div class="lab-pattern-grid">' + PAINT_PATTERNS.map(pt =>
                '<button type="button" class="lab-pattern" data-pattern="' + pt.id + '" aria-pressed="' + (pattern === pt.id) + '">' + esc(pt.label) + '</button>').join('') + '</div></div>';
        if (pattern !== 'solid') {
            html += '<div class="lab-part-row"><span>Второй цвет</span><div class="lab-part-swatches">' + swatches(presets, 'data-paint-color2') +
                '<input type="color" data-paint-picker2 value="' + second + '" aria-label="Второй цвет"></div></div>' +
                '<div class="lab-part-row"><span>Размер узора: ×' + scale + '</span><input type="range" min="0" max="' + (PAINT_SCALES.length - 1) + '" step="1" value="' + PAINT_SCALES.indexOf(scale) + '" data-paint-scale aria-label="Размер узора"></div>';
        }
        const partOf = sel[0], glowOn = app.colors[detailKey(partOf.zone, partOf.id, 'g')] === undefined
            ? !!(preview.partList().find(p => p.zone === partOf.zone && p.id === partOf.id) || {}).glow
            : app.colors[detailKey(partOf.zone, partOf.id, 'g')] === 1;
        html += '<label class="lab-check"><input type="checkbox" data-paint-glow' + (glowOn ? ' checked' : '') + '> Свечение</label>' +
            '<label class="lab-check"><input type="checkbox" data-paint-hide' + (hiddenAll ? ' checked' : '') + '> Скрыть выбранные детали</label>' +
            '<div class="lab-part-actions"><button type="button" data-paint-act="copy-mode">Скопировать покрас с детали</button>' +
            '<button type="button" data-paint-act="reset-selected">Сбросить выбранные</button></div>';
    }
    if (hiddenCount) html += '<div class="lab-part-actions"><button type="button" data-paint-act="show-all">Показать все скрытые детали</button></div>';
    host.innerHTML = html;
}
/** Send a whole new colours object: the server keeps only what the character can show. */
function sendPaint(colors) {
    if (!ws || ws.readyState !== 1) { notice('Нет связи с сервером — изменения не сохранены.', 'error'); return; }
    app.colors = colors;
    if (preview) preview.show(app.charId, app.colors, app.parts);
    rememberPaint();
    net.send({ t: 'lobby', colors: app.colors });
    renderLabPaint();
}
/** Set (or with value null, remove) one field of every selected part. */
function setPaintField(field, value) {
    const next = Object.assign({}, app.colors);
    for (const part of currentSelection()) {
        const key = detailKey(part.zone, part.id, field);
        if (value === null || value === undefined) delete next[key]; else next[key] = value;
    }
    sendPaint(next);
}
function resetPaint(parts) {
    const next = {};
    for (const [key, value] of Object.entries(app.colors)) {
        const p = parseDetailKey(key);
        const hit = p ? parts.some(x => x.zone === p.zone && x.id === p.id) : false;
        if (!hit) next[key] = value;
    }
    sendPaint(next);
}
/** Copy the paint of one part (colour, pattern, second colour, scale) onto the selected parts. */
function copyPaintTo(source) {
    app.copyMode = false;
    const targets = currentSelection().filter(p => !(p.zone === source.zone && p.id === source.id));
    if (!targets.length) { notice('Сначала выберите детали, которые нужно покрасить.', 'error'); renderLabPaint(); return; }
    const from = effectivePaint(source);
    const next = Object.assign({}, app.colors);
    for (const t of targets) {
        for (const f of ['', 'p', '2', 's', 'g']) delete next[detailKey(t.zone, t.id, f)];
        if (from.g !== undefined) next[detailKey(t.zone, t.id, 'g')] = from.g;
        next[detailKey(t.zone, t.id)] = from.colour;
        if (from.p && from.p !== 'solid') next[detailKey(t.zone, t.id, 'p')] = from.p;
        if (from['2']) next[detailKey(t.zone, t.id, '2')] = from['2'];
        if (from.s) next[detailKey(t.zone, t.id, 's')] = from.s;
    }
    sendPaint(next);
    notice('Покрас скопирован на ' + targets.length + ' дет.');
}
$('labPaintPart').onclick = e => {
    const t = e.target;
    const act = t.closest('[data-paint-act]');
    if (act) {
        const a = act.dataset.paintAct;
        if (a === 'clear') setSelection([]);
        else if (a === 'copy-mode') { app.copyMode = true; renderLabPaint(); }
        else if (a === 'copy-cancel') { app.copyMode = false; renderLabPaint(); }
        else if (a === 'reset-selected') resetPaint(currentSelection());
        else if (a === 'show-all') { const next = {}; for (const [k, v] of Object.entries(app.colors)) if (!/~h$/.test(k)) next[k] = v; sendPaint(next); }
        else if (a === 'palette-add') {
            const picker = $('labPaintPart').querySelector('[data-paint-picker]');
            const list = readPalette().filter(c => c !== picker.value);
            list.unshift(picker.value); writePalette(list); renderLabPaint();
        }
        return;
    }
    const pattern = t.closest('[data-pattern]');
    if (pattern) { setPaintField('p', pattern.dataset.pattern === 'solid' ? null : pattern.dataset.pattern); return; }
    const swatch = t.closest('[data-color]');
    if (swatch) setPaintField(swatch.hasAttribute('data-paint-color2') ? '2' : '', swatch.dataset.color);
};
$('labPaintPart').onchange = e => {
    const t = e.target;
    if (t.matches('[data-paint-picker]')) setPaintField('', t.value);
    else if (t.matches('[data-paint-picker2]')) setPaintField('2', t.value);
    else if (t.matches('[data-paint-scale]')) { const v = PAINT_SCALES[Number(t.value)]; setPaintField('s', v === 1 ? null : v); }
    else if (t.matches('[data-paint-hide]')) setPaintField('h', t.checked ? 1 : null);
    else if (t.matches('[data-paint-glow]')) setPaintField('g', t.checked ? 1 : 0);
};
$('labPaintPart').oninput = e => {
    // A native colour picker fires many inputs while the player chooses: preview them locally only.
    const t = e.target;
    if (t.matches('[data-paint-scale]')) {
        const v = PAINT_SCALES[Number(t.value)];
        app.colors = Object.assign({}, app.colors);
        for (const part of currentSelection()) { const k = detailKey(part.zone, part.id, 's'); if (v === 1) delete app.colors[k]; else app.colors[k] = v; }
        if (preview) preview.show(app.charId, app.colors, app.parts);
        return;
    }
    if (!t.matches('[data-paint-picker],[data-paint-picker2]')) return;
    const field = t.matches('[data-paint-picker2]') ? '2' : '';
    app.colors = Object.assign({}, app.colors);
    for (const part of currentSelection()) app.colors[detailKey(part.zone, part.id, field)] = t.value;
    if (preview) preview.show(app.charId, app.colors, app.parts);
};

// --- saves: unlimited named looks in this browser, plus one autosave of the current look -------
function readSaves() {
    try {
        const list = JSON.parse(localStorage.getItem(PAINT_SAVES_KEY) || '[]');
        return Array.isArray(list) ? list.filter(x => x && typeof x.id === 'string' && typeof x.charId === 'string') : [];
    } catch { return []; }
}
function writeSaves(list) {
    try { localStorage.setItem(PAINT_SAVES_KEY, JSON.stringify(list)); return true; }
    catch { notice('В хранилище браузера не осталось места — удалите ненужные образы.', 'error'); return false; }
}
/** Remember the current look and selection for the next page load. Called after every local change. */
function rememberPaint() {
    try { localStorage.setItem(PAINT_AUTO_KEY, JSON.stringify({ charId: app.charId, colors: app.colors, parts: app.parts, selection: app.selectedParts || [], savedAt: Date.now() })); }
    catch { /* storage full or disabled: the look still works, it just is not remembered */ }
}
/** On the first lobby of a page load: bring back the look that was not saved by hand before the crash. */
function restoreAutosave(L, seat) {
    let auto = null;
    try { auto = JSON.parse(localStorage.getItem(PAINT_AUTO_KEY) || 'null'); } catch { auto = null; }
    if (!auto || typeof auto.charId !== 'string' || !L.characters[auto.charId]) return;
    if (L.seats.some(s => s.charId === auto.charId && s.id !== seat.id)) {
        notice('Автосохранение не восстановлено: персонаж «' + L.characters[auto.charId].name + '» уже занят.', 'error');
        return;
    }
    const same = auto.charId === seat.charId && JSON.stringify(auto.colors || {}) === JSON.stringify(seat.colors || {});
    if (same || !ws || ws.readyState !== 1) return;
    app.selectedParts = Array.isArray(auto.selection) ? auto.selection : [];
    net.send({ t: 'lobby', charId: auto.charId, colors: auto.colors || {}, parts: auto.parts || {} });
    notice('Восстановлена автосохранённая покраска.');
}
function saveDate(t) {
    return new Date(t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}
function renderLabSaves() {
    const list = readSaves();
    $('labSaveList').innerHTML = list.length ? list.map(sv => {
        const name = app.lobby && app.lobby.characters && app.lobby.characters[sv.charId] ? app.lobby.characters[sv.charId].name : sv.charId;
        return '<div class="lab-save"><div><b>' + esc(sv.name || 'Образ') + '</b><small>' + esc(name) + ' · ' + esc(saveDate(sv.savedAt || 0)) + '</small></div>' +
            '<div class="lab-save-actions"><button type="button" class="btn small" data-load="' + esc(sv.id) + '">Загрузить</button>' +
            '<button type="button" class="btn small danger" data-delete="' + esc(sv.id) + '" aria-label="Удалить образ «' + esc(sv.name || '') + '»">✕</button></div></div>';
    }).join('') : '<p class="hint">Сохранённых образов пока нет.</p>';
}
function saveLook() {
    const name = ($('labSaveName').value || '').trim().slice(0, 40);
    const ch = app.lobby && app.lobby.characters && app.lobby.characters[app.charId];
    const list = readSaves();
    list.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), name: name || ((ch ? ch.name : 'Образ') + ' · ' + saveDate(Date.now())),
        savedAt: Date.now(), charId: app.charId, colors: app.colors, parts: app.parts, selection: currentSelection().slice() });
    if (!writeSaves(list)) return;
    $('labSaveName').value = '';
    renderLabSaves();
    notice('Образ сохранён.');
}
function loadLook(id) {
    const sv = readSaves().find(x => x.id === id);
    if (!sv) return;
    if (!ws || ws.readyState !== 1) { notice('Нет связи с сервером — образ не загружен.', 'error'); return; }
    const L = app.lobby;
    if (L && L.seats.some(s => s.charId === sv.charId && s.id !== app.me)) {
        notice('Этот персонаж сейчас занят другим игроком — образ не загружен.', 'error');
        return;
    }
    app.selectedParts = Array.isArray(sv.selection) ? sv.selection.slice() : [];
    net.send({ t: 'lobby', charId: sv.charId, colors: sv.colors || {}, parts: sv.parts || {} });
    notice('Образ «' + (sv.name || 'Образ') + '» загружен.');
}
function deleteLook(id) {
    if (!writeSaves(readSaves().filter(x => x.id !== id))) return;
    renderLabSaves();
}
$('labSavesTab').onclick = () => setLabPage('saves');
$('labSaveBtn').onclick = saveLook;
$('labSaveName').onkeydown = e => { if (e.key === 'Enter') saveLook(); };
$('labSaveList').onclick = e => {
    const load = e.target.closest('[data-load]'), del = e.target.closest('[data-delete]');
    if (load) loadLook(load.dataset.load);
    if (del) deleteLook(del.dataset.delete);
};

$('labColorReset').onclick = () => {
    if (!ws || ws.readyState !== 1) { notice('Нет связи с сервером — изменения не сохранены.', 'error'); return; }
    app.colors = {};
    if (preview) preview.show(app.charId, {}, app.parts);
    rememberPaint();
    net.send({ t: 'lobby', colors: {} });
    renderLabPaint();
};

// ---------------------------------------------------------------------------------------------
// Room gallery (test ship). A normal game shuffles only 11 basic + 5 additional tiles onto the
// board, so most rooms never show up. This button on the character-selection screen opens a
// separate scene with *every* room tile of the game (25), already revealed, for looking at the
// models. It is client-side only: nothing is sent to the server and no game state is touched.
// ---------------------------------------------------------------------------------------------
const GALLERY_GROUPS = [
    ['Особые комнаты', ['cockpit', 'hibernatorium', 'engine']],
    ['Базовые тайлы · слот 1', BASIC_TILES],
    ['Дополнительные тайлы · слот 2', ADDITIONAL_TILES],
    ['Печатные комнаты · без слота', VISUAL_TILES],
];

/** A view-shaped object for Scene3D: all rooms known and explored, no players or intruders. */
let galleryRules = 'redux';   // the gallery can show the rooms as the original rules print them

function galleryView(ship) {
    const roomState = {};
    for (const r of Object.values(ship.rooms)) {
        roomState[r.id] = { tile: ship.galleryTiles[r.id], explored: true, fire: false, malfunction: false, objects: [], token: null };
    }
    return {
        ship, roomState, players: [], intruders: {}, fx: [], pods: galleryPods(), podsUnlocked: true, rules: galleryRules,
        nestEggs: 5, time: 15, selfDestruct: 0, destination: 'B', current: null, phase: 'gallery', lastShot: null,
    };
}

function gallerySize() {
    const b = galleryScene.view.ship.bounds;
    return { w: (b.maxX - b.minX) * 0.1, h: (b.maxY - b.minY) * 0.1 };
}

function resetGalleryCam() {
    if (!galleryScene) return;
    const { w, h } = gallerySize();
    galleryScene.markRoom(null);
    galleryScene.flyTo(new (window.BABYLON.Vector3)(0, 0, 0), Math.max(110, Math.max(w, h) * 1.3));
    for (const el of $('galleryList').querySelectorAll('.gal-room')) el.classList.remove('sel');
}

function focusGalleryRoom(id) {
    if (!galleryScene) return;
    if (!id) { resetGalleryCam(); return; }
    galleryScene.markRoom(id);
    galleryScene.focusRoom(id, 30);
    for (const el of $('galleryList').querySelectorAll('.gal-room')) el.classList.toggle('sel', el.dataset.room === id);
}

function renderGalleryList() {
    const ship = galleryScene && galleryScene.view && galleryScene.view.ship; if (!ship) return;
    const byTile = {};
    for (const [id, tile] of Object.entries(ship.galleryTiles)) byTile[tile] = id;
    $('galleryList').innerHTML = '<button class="btn small gal-all" id="galAll">⤢ Весь корабль</button>' +
        GALLERY_GROUPS.map(([title, tiles]) => '<h4>' + esc(title) + '</h4>' + tiles.map(t => {
            const id = byTile[t];
            return '<button class="gal-room" data-room="' + id + '"><b>' + id + '</b>' + esc(ROOM_TILES[t].name) + '</button>';
        }).join('')).join('') +
        '<p class="gal-note">В отсеках A и B стоят все четыре капсулы: A1 открыта, A2 заперта, B1 занята, B2 открыта.</p>';
    for (const el of $('galleryList').querySelectorAll('.gal-room')) el.onclick = () => { closeWorldPop(); focusGalleryRoom(el.dataset.room); Snd.play('click'); };
    $('galAll').onclick = () => { resetGalleryCam(); Snd.play('click'); };
}

function galleryHint(text, bad) {
    const el = $('galleryHint'); if (!el) return;
    el.textContent = text;
    el.style.color = bad ? '#f0b3b3' : '';
}

function openGallery() {
    if (!app.lobby) return;
    if (!galleryScene && !window.BABYLON) { galleryHint('Не удалось открыть тестовый корабль: браузер не загрузил 3D-движок (WebGL).', true); return; }
    $('lobby').classList.add('hidden');
    $('gallery').classList.remove('hidden');
    app.gallery = true;
    try {
        if (!galleryScene) galleryScene = new Scene3D($('galleryCanvas'), {
            onHover: id => { $('galleryCanvas').style.cursor = id ? 'pointer' : ''; },
            onClick: id => focusGalleryRoom(id),
        });
        galleryScene.gallery = true;
        galleryScene.setEdits(BOARD_EDITS);
        galleryScene.setActive(true);
        galleryScene.update(galleryView(galleryShip()), ROOM_TILES, INTRUDER_NAMES, []);
        galleryScene.camera.alpha = -Math.PI / 2;
        galleryScene.camera.beta = 0.85;
        resetGalleryCam();
        renderGalleryList();
        Snd.play('click');
    } catch (err) {
        console.error(err);
        closeGallery();
        galleryHint('Не удалось построить тестовый корабль: ' + ((err && err.message) || err), true);
    }
}

function closeGallery() {
    if (!app.gallery) return;
    app.gallery = false;
    if (galleryScene) galleryScene.setActive(false);
    $('gallery').classList.add('hidden');
    if (app.lobby) renderLobby(); else $('lobby').classList.remove('hidden');
    Snd.play('click');
}

$('nameInput').onchange = () => { localStorage.setItem('nemesis.name', $('nameInput').value); net.send({ t: 'lobby', name: $('nameInput').value }); };
$('readyBtn').onclick = () => net.send({ t: 'lobby', ready: !app.ready });
$('galleryBtn').onclick = () => openGallery();
$('galleryClose').onclick = () => closeGallery();
$('galleryRules').onclick = () => {
    galleryRules = galleryRules === 'redux' ? 'original' : 'redux';
    $('galleryRules').textContent = galleryRules === 'redux' ? 'Правила: Redux' : 'Правила: оригинал';
    if (galleryScene) galleryScene.rebuild(galleryView(galleryShip()), ROOM_TILES, INTRUDER_NAMES, []);
    Snd.play('click');
};
$('startBtn').onclick = () => net.send({ t: 'start' });
$('testFinalBtn').onclick = () => net.send({ t: 'testFinal' });
const sendSettings = () => net.send({ t: 'lobby', settings: {
    rules: app.rules,
    mode: $('modeSelect').value,
    enemySet: $('enemySetSelect') ? $('enemySetSelect').value : 'redux',
    seed: $('seedInput').value,
    draft: $('draftSelect').value === '1',
    adaptations: $('adaptSelect') ? $('adaptSelect').value : '3',
    alienMode: $('alienModeSelect') ? $('alienModeSelect').value : 'evolutions',
    undoAnyone: $('undoAnyoneSelect') ? $('undoAnyoneSelect').value === 'all' : false,
    testContam: $('tfContamInput') ? $('tfContamInput').value : '3',
    testInfected: $('tfInfectedInput') ? $('tfInfectedInput').value : '1',
    testNormals: $('tfNormalsInput') ? $('tfNormalsInput').value : '3',
    testParasite: $('tfParasiteInput') ? $('tfParasiteInput').checked : false,
    testMarkers: $('tfMarkersInput') ? $('tfMarkersInput').value : '0',
    testMadness: $('tfMadnessInput') ? $('tfMadnessInput').value : '0',
} });
for (const el of document.querySelectorAll('#rulesPick .rules-opt')) {
    el.onclick = () => {
        if (!app.host || el.dataset.rules === app.rules) return;
        app.rules = el.dataset.rules;
        // Optimistic: the lobby echoes the host's own choice back, so the picker answers at once.
        net.send({ t: 'lobby', settings: { rules: app.rules, enemySet: enemySetsFor(app.rules)[0] } });
    };
}
if ($('enemySetSelect')) $('enemySetSelect').onchange = sendSettings;
$('modeSelect').onchange = sendSettings;
$('seedInput').onchange = sendSettings;
$('draftSelect').onchange = sendSettings;
if ($('adaptSelect')) $('adaptSelect').onchange = sendSettings;
if ($('alienModeSelect')) $('alienModeSelect').onchange = sendSettings;
if ($('undoAnyoneSelect')) $('undoAnyoneSelect').onchange = sendSettings;
for (const id of ['tfContamInput', 'tfInfectedInput', 'tfNormalsInput', 'tfMarkersInput', 'tfMadnessInput', 'tfParasiteInput']) {
    if ($(id)) $(id).onchange = sendSettings;
}
$('restartBtn').onclick = () => { if (app.host) net.send({ t: 'restart' }); else $('endOverlay').classList.add('hidden'); };

// ---------------------------------------------------------------------------------------------
// Game rendering
// ---------------------------------------------------------------------------------------------
function renderGame() {
    const v = app.view;
    $('lobby').classList.add('hidden'); $('hud').classList.remove('hidden');
    if (!scene) {
        scene = new Scene3D($('scene'), {
            onHover: onRoomHover, onClick: onRoomClick, onIntruder: onIntruderClick, onObject: onObjectClick,
            onComputer: onComputerClick, onPlayer: onPlayerClick,
            onCursor: (x, z, room) => { lastFloor = { x, z, room }; const now = performance.now(); if (now - cursorSent > 50) { cursorSent = now; net.send({ t: 'cursor', x, z }); } },
            onPose: pose => net.send({ t: 'pose', dx: pose.dx, dz: pose.dz, rot: pose.rot }),
        });
        // The pointer left the board (onto the HUD): my table cursor must not stay frozen on the map.
        $('scene').addEventListener('pointerleave', () => { if (app.view) net.send({ t: 'cursor', off: true }); });
    }
    if (!scene.editMode && !scene.boardEditsApplied) { scene.setEdits(BOARD_EDITS); scene.boardEditsApplied = true; }
    scene.setMe(app.me);
    if (!tableFx) {
        tableFx = new TableFX($('table'), $('fxLayer'), pid => document.querySelector('.pcard[data-pid="' + pid + '"]'), INTRUDER_NAMES);
        tableFx.onShake = k => scene && scene.shake(k);
        // a question that was held back while a token/attack card played is asked as soon as the
        // table is quiet again
        tableFx.onIdle = () => { if (app.promptDeferred) { app.promptDeferred = false; renderPrompt(); } };
    }
    if (!dice) {
        dice = new DiceUI($('dice'), () => act('roll'));
        dice.afterHide = () => {
            // The die has left the table: the room it was hiding may now turn its token over, and the
            // banner may say what it was, in that order — the flip first, the words on top of it.
            if (scene) scene.setTokenHold(dieOnTable());
            exploreBanners.flush();
            if (app.view) dice.update(app.view, app.me, playerName);
        };
        dice.onLanded = () => {
            app.rollHold = false; if (!app.view) return;
            const pr = app.view.prompt;
            // The noise die said "something is there": read the result first, then one soft yellow glow
            // around the screen, and only after that the token window — centred where the die was.
            // The prompt must be a bag this very roll opened: a bag left over from an earlier action
            // (or a stale view) used to light the screen up after a roll that found nothing.
            const fromThisRoll = pr && pr.kind === 'bag' && (pr.id || 0) > (app.diceId || 0);
            if (fromThisRoll && pr.player === app.me) {
                flashEdges();
                // the die has been read: clear the middle of the table for the token window
                setTimeout(() => { dice.clearHide(); dice.hide(); if (app.view) renderGame(); }, 560);
            } else renderGame();
        };
    }
    // Effects are fed from EVERY state, including the one that freezes the scene for a die. When a
    // character runs from an intruder, the escape attack card and the noise die of the destination
    // room arrive in the same state; the gate below used to return before the fx queue was even
    // touched, so the card that hit the runner was never shown. Feeding the queue is harmless —
    // while the die is on the table the queue is paused, and it plays the moment the die is read.
    const prPre = v.prompt, dicePre = prPre && prPre.kind === 'dice';
    const freshPre = v.lastRoll && dice.lastSeen !== null && v.lastRoll.n !== dice.lastSeen;
    tableFx.pause();
    tableFx.update(v, app.me);
    if (!dicePre && !freshPre && !app.rollHold) tableFx.resume();   // a die still on the table holds it
    // Dice gate. The engine moves the figure and reveals the room BEFORE asking for the noise roll, so the 3D
    // scene (and the card/bag fx) freeze from the moment a dice prompt appears until the rolled die has landed:
    // the player sees the result first, only then the figure runs and the room token flips.
    const pr = v.prompt;
    const dicePrompt = pr && pr.kind === 'dice';
    // Remember which prompt the die belongs to: a bag prompt with a higher id can only have been
    // opened by this roll (ids grow with every question the engine asks).
    if (dicePrompt) app.diceId = pr.id || 0;
    const freshRoll = v.lastRoll && dice.lastSeen !== null && v.lastRoll.n !== dice.lastSeen;
    if (dicePrompt || freshRoll) {
        app.rollHold = true;
        tableFx.pause();
        // The token that this very move turned over keeps still until the die has left the table:
        // otherwise it lands on top of the noise result the table is still reading.
        if (scene) scene.setTokenHold(true);
        // While the die is being asked for, the scene is frozen: a room revealed by this very move is
        // still lying face down. The die must not name it before the tile has been turned over.
        dice.update(v, app.me, playerName, diceTitleMask(pr));
        renderTopbar(); renderPlayers(); renderLog(); renderHistory(); renderHand(); renderHint(); refreshOverlays(); drawIcons();
        // Nothing that spoils the die result: while the die is on the table the follow-up question
        // (pull an intruder token) stays hidden. It appears once the die has landed — see dice.onLanded.
        $('prompt').classList.add('hidden'); $('menuToggle').classList.add('hidden');
        $('bagStrip').classList.add('hidden');
        // Watchdog: a hold must never outlive the die (a lost result, a reconnect in the middle of a roll).
        setTimeout(() => {
            if (!app.rollHold) return;
            const p = app.view && app.view.prompt;
            if (p && p.kind === 'dice') return;
            app.rollHold = false; renderGame();
        }, 6000);
        return;
    }
    if (app.rollHold) return;   // die tumbling or just landed: keep the frozen scene until it is read
    app.rollHold = false;
    // Release the token and its banner on the same frame: the moment the die is really gone from the
    // table. Only the die answers whether it is gone — the ruleset has nothing to do with it.
    if (scene) scene.setTokenHold(dieOnTable());
    exploreBanners.flush();
    // Rooms the engine is explicitly asking about light up with the orange ring. Neighbouring rooms
    // used to pulse on every turn as a "you can walk there" hint — that blinked non-stop, so it is gone;
    // clicking a neighbouring room still offers to go there.
    const selectable = pr && pr.kind === 'room' && !pr.waiting ? pr.rooms : [];
    scene.update(v, ROOM_TILES, INTRUDER_NAMES, selectable);
    renderTopbar(); renderPlayers(); renderLog(); renderHistory(); renderPrompt(); renderHand();
    renderBagStrip(); renderHint(); refreshOverlays(); drawIcons();
    const meNow2 = v.players.find(x => x.id === app.me);
    if ($('sheetBtn')) $('sheetBtn').classList.toggle('attention', !!(meNow2 && itemPickMap(v.prompt, meNow2).size));
    dice.update(v, app.me, playerName, diceTitleMask(pr));
    tableFx.resume();          // the die is not on the table: whatever the queue holds may play
    renderPilePopups(v); renderComputerAction(v); syncPanes();
    if (v.result) renderEnd();
}

function renderTopbar() {
    const v = app.view;
    renderTrack(v);
    $('tbDest').textContent = v.destination;
    // The bag is a stack with a count; what is inside it opens under the pointer instead of
    // stretching the top bar. Counts are the public ones (`bagKnown`), never the hidden values.
    const bk = v.bagKnown || {};
    const bagRows = Object.entries(bk).filter(([, n]) => n > 0).sort((a, b) => a[0].localeCompare(b[0]));
    // The bar clips everything that sticks out of it, so the content is lifted into #tbPop on hover
    // (the same layer the Computer cell uses): that is what the `itag` class switches on.
    $('tbBag').innerHTML = v.bagCount + '<span class="ipop"><b>Мешок · ' + v.bagCount + '</b>' +
        (bagRows.length ? bagRows.map(([k, n]) => '<span class="tbrow">' + esc(bagTokenLabel(k)) + ' ×' + n + '</span>').join('') : '<span class="tbrow">пусто</span>') + '</span>';
    $('tbBag').classList.toggle('itag', bagRows.length > 0);
    // A pilot who has looked at the coordinates can see them again at any moment: the top bar's
    // destination cell carries the same card text, but only for that character. Everybody also sees what
    // the table has been TOLD — the announcements are never checked, so a claim may be a plain lie.
    const mine = v.players.find(p => p.id === app.me);
    const coord = mine && mine.knownCoords ? COORDINATE_CARDS.find(c => c.id === mine.knownCoords) : null;
    const claim = v.claims && v.claims.destination ? v.claims.destination : null;
    const told = (coord ? '<span class="tbrow">Нажмите, чтобы отметить пункт для остальных</span>' : '') +
        (claim ? '<span class="tbrow">Объявлено: летим в ' + esc(claim.value) + ' · ' + esc(playerName(claim.by) || 'игрок') + '</span>' : '');
    $('tbDest').innerHTML = esc(v.destination) + '<span class="ipop">' + (coord
        ? '<b>Координаты · пункт ' + esc(v.destination) + '</b>' +
          ['A', 'B', 'C', 'D'].map(k => '<span class="tbrow">' + k + ': ' + esc(DESTINATION_NAMES[coord[k]] || coord[k]) + '</span>').join('')
        : '<b>Пункт ' + esc(v.destination) + '</b><span class="tbrow">Вы ещё не проверили эту информацию</span>') + told + '</span>';
    $('tbDest').classList.add('itag');
    $('tbDest').title = coord ? 'Вы уже смотрели координаты — наведите, чтобы увидеть их снова' : 'Вы ещё не проверили эту информацию';

    // Engines: per engine, what I have seen myself and what the table was told. Nothing announced is
    // ever verified, so the two lines may contradict each other — and that is the point.
    const engineNos = [1, 2, 3];
    const known = (mine && mine.knownEngines) || {};
    const announced = (v.claims && v.claims.engines) || {};
    const knownCount = engineNos.filter(n => known[n] !== undefined).length;
    const knownWorking = engineNos.filter(n => known[n] === true).length;
    const engineRows = engineNos.map(n => {
        const seen = known[n] === undefined ? '???' : (known[n] ? 'исправен' : 'повреждён');
        const said = announced[n] ? ' · объявлено: ' + (announced[n].working ? 'исправен' : 'повреждён') + ' (' + (playerName(announced[n].by) || 'игрок') + ')' : '';
        return '<span class="tbrow">№' + n + ': ' + esc(seen) + esc(said) + '</span>';
    }).join('');
    $('tbEngines').innerHTML = (knownCount ? knownWorking + '/3' : '?/3') + '<span class="ipop"><b>Двигатели · исправных ' + knownWorking + ' из 3</b>' +
        engineRows + '<span class="tbrow">??? — вы ещё не проверяли</span></span>';
    $('tbEngines').classList.add('itag');
    $('tbEngines').title = 'Двигатели: что вы видели сами и что было объявлено остальным';
    // Printed on the board there are nine cells for fire and nine for malfunctions, and the NINTH marker
    // burns the ship down. The engine therefore starts with 8 left and drops the counter on every marker,
    // so the number of markers already placed is 8 − left — not 9 − left (that read 1/9 on a clean ship).
    $('tbMarkers').textContent = (8 - v.fireLeft) + '/9 · ' + (8 - v.malfLeft) + '/9';
    const cc = v.computerCard ? COMPUTER_CARDS[v.computerCard] : null;
    const ccText = cc ? (cc.options ? Object.values(cc.options).map(t => '• ' + t).join('\n') : cc.text) : '';
    // The Computer Action deck does not exist in the 2018 game, so the cell itself goes away.
    if (v.rules === 'original') { const box = $('tbComputer') && $('tbComputer').closest('.tb-item'); if (box) box.classList.add('hidden'); }
    $('tbComputer').innerHTML = cc ? esc(cc.name) + '<span class="ipop"><span class="ipart" style="background-image:url(' + computerArt(v.computerCard) + ')"></span><b>' + esc(cc.name) + '</b><span class="pre">' + esc(ccText) + '</span></span>' : '—';
    $('tbComputer').classList.toggle('itag', !!cc);
    // Escape pods are pieces on the table: their number, section and state are public, only the
    // location of the evacuation sections is secret (the tiles are face down until explored).
    const pods = v.pods || [];
    $('tbPods').innerHTML = pods.length
        ? pods.map(p => '<span class="podchip ' + (p.launched || p.removed ? 'gone' : p.occupants.length ? 'busy' : p.locked ? 'locked' : 'open') + '">' +
            '№' + p.num + '<i>' + p.section + '</i>' + (p.launched ? '🚀' : p.removed ? '✕' : p.locked ? '🔒' : '🔓') +
            (p.occupants.length ? '<em>' + p.occupants.length + '/2</em>' : '') + '</span>').join('')
        : '—';
    $('tbPods').classList.toggle('itag', pods.length > 0);
    $('tbPods').title = pods.length
        ? 'Спасательные капсулы (стр. 2, шаг 7): номер · секция A/B · 🔒 заперта / 🔓 открыта / 🚀 улетела. ' +
          'Сколько их — зависит от числа игроков; открываются после первой смерти или на жёлтой зоне самоуничтожения.'
        : '';
    const ad = v.adaptations || [];
    if (v.enemySet === 'carnomorphs') {
        $('tbAdaptLbl').textContent = 'Адаптации карноморфов';
        $('tbAdapt').classList.remove('weak');
        $('tbAdapt').innerHTML = adaptationSlots(v).map(slot => {
            const label = esc(slot.label) + ': ';
            if (slot.status === 'removed') return '<span class="itag">' + label + 'удалена</span>';
            if (slot.status === 'hidden') return '<span class="itag">' + label + '🔒</span>';
            return '<span class="itag adapt">' + label + esc(slot.name) + '<span class="ipop"><b>🧬 ' + esc(slot.name) + '</b><span>' + esc(slot.text) + '</span></span></span>';
        }).join('<span class="sep"> · </span>');
    } else if (v.enemySet === 'voidseeders') {
        $('tbAdaptLbl').textContent = 'Уязвимости кошмаров';
        $('tbAdapt').classList.add('weak');
        const wk = v.voidWeaknesses || [];
        const hidden = [['madness', 'безумие'], ['carcass', 'останки'], ['egg', 'яйцо']].filter(([t]) => !(v.voidAnalyzed && v.voidAnalyzed[t])).map(([, label]) => label);
        $('tbAdapt').innerHTML = (wk.length ? wk.map(k => VOID_WEAKNESSES[k] ? '<span class="itag adapt">' + esc(VOID_WEAKNESSES[k].name) + '<span class="ipop"><b>🔬 ' + esc(VOID_WEAKNESSES[k].name) + '</b><span>' + esc(VOID_WEAKNESSES[k].text) + '</span></span></span>' : '').join('<span class="sep"> · </span>') : 'пока скрыты') + (hidden.length ? ' <span class="sep">·</span> скрыто: ' + hidden.join(', ') : ' <span class="sep">·</span> все открыты') + ' <span class="sep">·</span> логов уничтожено: ' + (v.voidLairsDestroyed || 0) + '/3';
    } else if (v.enemySet === 'chytrids') {
        // The chytrid board, told in words. The cell used to be a strip of coloured squares («наросты:
        // ▫️ 🟩2 🟪1») that said nothing to a new player, so every number now names the thing it counts
        // and carries a popup that says what the number does: the track is read from the left (the next
        // cube is the one that lands on the ship), a growth's level is its toughness, the offshoots left
        // on the Queen's board are the wounds «Опутывание» deals, and an empty mycelium reserve means
        // the ship is taken. Totals come from CHYTRID_LIMITS, so they cannot drift from the engine.
        const L = CHYTRID_LIMITS;
        $('tbAdaptLbl').textContent = 'Хитриды'; $('tbAdapt').classList.add('weak');
        const wk = v.chyWeaknesses || [];
        const hidden = [['corpse', 'труп'], ['carcass', 'туша'], ['egg', 'яйцо']].filter(([t]) => !(v.chyAnalyzed || {})[t]).map(([, label]) => label);
        const chip = (text, pop) => '<span class="itag chytag">' + text + '<span class="ipop">' + pop + '</span></span>';
        const color = c => (c === 'green' ? 'зелёный' : 'фиолетовый');
        const dot = c => '<i class="chydot ' + (c === 'green' ? 'green' : 'purple') + '"></i>';
        const sep = '<span class="sep"> · </span>';
        const cubes = (v.chyGermSlots || []).filter(s => s.cube).map(s => s.cube);
        const next = cubes[0] || null;
        // Only two things are worth a popup: what the number is, and what makes you lose the ship.
        const germ = next
            ? chip('следующий нарост: ' + dot(next.color) + color(next.color) + ', ур. ' + next.level,
                '<b>Нарост — ' + color(next.color) + ', ур. ' + next.level + '</b>' +
                '<span>Стойкость ' + next.level + ': столько попаданий его убивают. Нарост, доросший до 3, становится мицелием.</span>')
            : chip('следующий нарост: трек пуст',
                '<b>Наростов больше не будет</b><span>Следующая спора в отсеке сразу станет мицелием.</span>');
        const queen = (v.chyQueenSlots || []).filter(Boolean).length;
        const spores = ic('spore') + ' споры: ' + (v.chySporesLeft || 0) + '/' + L.spore;
        const mycel = ic('mycelium') + ' мицелий: ' + (v.chyMyceliumLeft || 0) + '/' + L.mycelium;
        const vul = wk.length
            ? wk.map(k => CHYTRID_WEAKNESSES[k] ? '<span class="itag adapt">' + esc(CHYTRID_WEAKNESSES[k].name) + '<span class="ipop"><b>🔬 ' + esc(CHYTRID_WEAKNESSES[k].name) + '</b><span>' + esc(CHYTRID_WEAKNESSES[k].text) + '</span></span></span>' : '').join(sep)
            : chip('уязвимости не раскрыты',
                '<b>Уязвимости не раскрыты</b><span>Открываются анализом трупа, туши и яйца.</span>');
        const rest = hidden.length && wk.length
            ? chip('не раскрыто: ' + hidden.join(', '), '<b>Не раскрыто: ' + hidden.join(', ') + '</b><span>Открывается анализом.</span>')
            : '';
        $('tbAdapt').innerHTML = vul + (rest ? sep + rest : '') + sep + germ + sep +
            chip(ic('outgrowth') + ' отростки: ' + queen + '/' + L.stinkhorn,
                '<b>Отростки — ' + queen + ' из ' + L.stinkhorn + '</b>' +
                '<span>Сколько ещё можно выставить. «Опутывание» — лёгкая рана за каждого отростка на планшете: сейчас ' + queen + '.</span>') + sep +
            chip(spores, '<b>Споры — ' + (v.chySporesLeft || 0) + ' из ' + L.spore + '</b><span>Пустой запас: спора в отсеке сразу станет наростом, а вторая спора на персонаже убьёт его.</span>') + sep +
            chip(mycel, '<b>Мицелий — ' + (v.chyMyceliumLeft || 0) + ' из ' + L.mycelium + '</b><span>Пустой запас — корабль захвачен: все, кто остался на борту, проигрывают.</span>');
    } else if (v.weaknessMode) {
        $('tbAdaptLbl').textContent = 'Слабости чужих';
        $('tbAdapt').classList.add('weak');
        const wk = v.weaknesses || [];
        const hidden = [['corpse', 'труп'], ['carcass', 'туша'], ['egg', 'яйцо']].filter(([t]) => !(v.analyzed && v.analyzed[t])).map(([, n]) => n);
        $('tbAdapt').innerHTML = (wk.length ? wk.map(k => { const c = weaknessCard(k); return '<span class="itag adapt">' + esc(c.name) + '<span class="ipop"><b>🔬 ' + esc(c.name) + '</b><span>' + esc(c.text) + '</span></span></span>'; }).join('<span class="sep"> · </span>') : 'пока скрыты')
            + (hidden.length ? ' <span class="sep">·</span> скрыто: ' + hidden.join(', ') : ' <span class="sep">·</span> все открыты');
    } else {
        $('tbAdaptLbl').textContent = 'Адаптации чужих';
        $('tbAdapt').classList.remove('weak');
        $('tbAdapt').innerHTML = ad.length ? ad.map(k => '<span class="itag adapt">' + esc(ADAPTATIONS[k].name) + '<span class="ipop"><b>🧬 ' + esc(ADAPTATIONS[k].name) + '</b><span>' + esc(ADAPTATIONS[k].text) + '</span></span></span>').join('<span class="sep"> · </span>') : 'нет' + (v.adaptationsRemoved ? ' (удалено ' + v.adaptationsRemoved + ')' : '');
    }
    const cur = v.players[v.current];
    const mineTurn = v.phase === 'player' && v.current === app.me;
    $('tbTurn').textContent = v.phase === 'player' && cur ? (mineTurn ? 'Ваш ход' : cur.name) : (PHASES[v.phase] || '—');
    const badge = $('turnBadge');
    badge.classList.toggle('me', mineTurn);
    if (v.phase === 'player' && v.current !== app.lastBadgeTurn) {
        app.lastBadgeTurn = v.current;
        if (mineTurn) { badge.classList.remove('flash'); void badge.offsetWidth; badge.classList.add('flash'); setTimeout(() => badge.classList.remove('flash'), 1700); }
    }
    $('undoBtn').disabled = !app.canRollBack || !app.undoDepth;
    $('undoBtn').title = app.canRollBack ? 'Откатить последнее действие (' + (app.undoDepth || 0) + ' в стеке)' : 'Откатывать может только ведущий';
    renderSelfHud();
}

// The printed Dashboard: 10 cells in three sections a Heavy Wound can cover — green 10-8, orange 7-5,
// red 4-2 — then the near-death cell (1) standing on its own, then the skull. The last cell is NOT part
// of the third wound: a third Heavy Wound caps Health at 1, but it covers only 4-2, so the slot under
// the red cells is exactly three cells wide and the cell 1 has no box under it.
const HP_SECTIONS = [[10, 9, 8], [7, 6, 5], [4, 3, 2]];
const HP_LAST = 1;
/** The near-death cell: red like the section it closes, but outside every wound box. */
const LAST_CELL = (p) => hpCell(p, 2, HP_LAST);
/** One cell of the track: `on` = that much health is still mine, `here` = the marker stands on it. */
function hpCell(p, si, n) {
    return '<i class="' + (si === 1 ? 'mid ' : si === 2 ? 'heavy ' : '') + (n === 1 ? 'last ' : '') +
        (p.health >= n ? 'on ' : '') + (p.health === n ? 'here' : '') + '" title="' + n + '"></i>';
}
/** The skull closes the track at the right, exactly as on the board: 10 on the left, death on the right. */
function hpSkull(p) { return '<span class="hp-skull' + (p.health <= 1 ? ' near' : '') + '">☠</span>'; }
/** Original (2018) wound panel, drawn as the printed Dashboard: the two-square Light Wound counter
 *  on the LEFT, then the three Serious Wound plates. An untouched place is GREEN (the Character is
 *  fine there), a Light Wound square turns red, a Serious Wound plate turns red with its card name,
 *  and a dressed card stays on the plate but is shown face down / greyed. Two Light Wounds become one
 *  Serious Wound, so the squares only ever fill from the left. */
function origWoundBar(p) {
    const light = [1, 2].map(n => '<i class="ow-light' + (p.light >= n ? ' on' : '') + '" title="Лёгкая травма ' + n + '/2"></i>').join('');
    const cards = [];
    for (const w of p.wounds || []) cards.push('<span class="ow-card" data-wound="' + esc(w) + '" title="' + esc(woundTip(w)) + '">' + esc(woundShort(w)) + '</span>');
    for (const w of p.dressed || []) cards.push('<span class="ow-card dressed" data-wound="' + esc(w) + '" title="Обработана: ' + esc(woundTip(w)) + '">' + esc(woundShort(w)) + ' ✚</span>');
    while (cards.length < 3) cards.push('<span class="ow-card empty" title="Тяжёлой травмы нет"></span>');
    const total = (p.wounds || []).length + (p.dressed || []).length;
    return '<div class="hp ow" title="Лёгкие травмы: ' + (p.light || 0) + '/2 · Тяжёлые: ' + total + '/3">' +
        '<span class="ow-light-pair">' + light + '</span>' + cards.join('') + '<span class="hp-skull' + (total >= 3 ? ' near' : '') + '">☠</span></div>';
}
function woundTip(w) { return WOUNDS[w] ? woundName(w) + ' — ' + woundText(w) : w; }
function hpBar(p) {
    if (p.origWounds) return origWoundBar(p);
    const groups = HP_SECTIONS.map((sec, si) => '<span class="hp-sec">' + sec.map(n => hpCell(p, si, n)).join('') + '</span>').join('');
    return '<div class="hp" title="Здоровье: ' + p.health + ' / 10' + (p.health === 0 ? ' — при смерти' : '') + '">' +
        groups + '<span class="hp-sec hp-last">' + LAST_CELL(p) + '</span>' + hpSkull(p) + '</div>';
}

/** My own health, always in the lower-LEFT corner, drawn like the printed Dashboard: three sections
 *  left to right (10 down to 2), the near-death cell on its own, the skull last, and one narrow slot
 *  under each section for its Heavy Wound. A wound caps Health at 7 / 4 / 1, so the first slot sits
 *  under the green section, the second under the orange one and the third under the red one — three
 *  slots, because a fourth wound kills. The third slot covers 4-2 only: the last cell belongs to no
 *  wound, so it stands beside the slots instead of under the third one. The suit is not a wound, so it
 *  takes its own line instead of a fourth box. Only names live here — the rules text and the art are a
 *  card that appears on hover. An empty slot keeps a grey placeholder, so the row reads "nothing here
 *  yet" without words. */
function renderSelfHud() {
    const v = app.view, el = $('selfHud');
    if (!v || !v.players || !v.players.length) { el.classList.add('hidden'); hideHudPop(); return; }
    const active = v.players.filter(p => p.charId);
    if (!active.length) { el.classList.add('hidden'); hideHudPop(); return; }
    el.classList.remove('hidden');
    el.innerHTML = active.map(me => {
        const isMe = me.id === app.me;
        if (me.origWounds) {
            const total = (me.wounds || []).length + (me.dressed || []).length;
            const ip = v.intruderPlayer && v.intruderPlayer.active && v.intruderPlayer.id === me.id ? v.intruderPlayer : null;
            const st0 = ip ? '👾 играет за Чужих · карт действий Чужих: ' + ip.handCount : me.status && me.status !== 'active' ? statusName(me) : total ? 'ранен' : 'здоров';
            const handC0 = me.handCount ?? (me.hand ? me.hand.length : 0);
            const armor0 = me.armor ? ' · 🛡 ' + esc(itemLabel(me.armor)) : '';
            return '<div class="sh-player' + (isMe ? ' is-me' : '') + (me.status === 'dead' ? ' dead' : '') + '" data-player-id="' + me.id + '" title="' + esc(me.charName || me.name) + ' — нажмите, чтобы открыть планшет">' +
                '<div class="sh-head"><b>' + esc(me.charName || me.name) + (isMe ? ' (Вы)' : '') + '</b>' + larvaBadge(me) + slimeBadge(me, app.view.rules) +
                '<small>' + esc(st0) + ' · 🂠 ' + handC0 + ' в руке' + armor0 + '</small></div>' +
                '<div class="sh-hp">' + origWoundBar(me) + '</div>' +
                '</div>';
        }
        const st = me.status && me.status !== 'active' ? statusName(me) : (me.health >= 8 ? 'здоров' : me.health >= 5 ? 'ранен' : 'тяжело ранен');
        const wounds = me.wounds || [];
        const armorAt = me.armor && wounds.length < HP_SECTIONS.length ? HP_SECTIONS.length - 1 : -1;
        const bar = HP_SECTIONS.map((sec, i) => {
            const w = wounds[i];
            let slot;
            if (w) slot = '<div class="sh-slot wound" data-wound="' + esc(w) + '">' + esc(woundShort(w)) + '</div>';
            else if (i === armorAt) slot = '<div class="sh-slot armor" data-armor="1">🛡 ' + esc(itemLabel(me.armor)) + '</div>';
            else slot = '<div class="sh-slot empty"></div>';
            return '<div class="sh-lvl"><div class="sh-cells">' + sec.map(n => hpCell(me, i, n)).join('') + '</div>' + slot + '</div>';
        }).join('');
        const lastCell = '<div class="sh-cells sh-last">' + LAST_CELL(me) + '</div>';
        const armorBadge = me.armor && armorAt < 0 ? ' · 🛡 ' + esc(itemLabel(me.armor)) : '';
        const handC = me.handCount ?? (me.hand ? me.hand.length : 0);
        return '<div class="sh-player' + (isMe ? ' is-me' : '') + (me.health <= 1 ? ' dead' : '') + '" data-player-id="' + me.id + '" title="' + esc(me.charName || me.name) + ' — нажмите, чтобы открыть планшет">' +
            '<div class="sh-head"><b>' + esc(me.charName || me.name) + (isMe ? ' (Вы)' : '') + '</b>' + larvaBadge(me) + slimeBadge(me, app.view.rules) +
            '<small>' + esc(st) + ' · ❤️ ' + me.health + '/10 · 🂠 ' + handC + ' в руке' + armorBadge + '</small></div>' +
            '<div class="sh-hp">' + bar + lastCell + hpSkull(me) + '</div>' +
            '</div>';
    }).join('');
}

/** The card behind a name in the health HUD: the wound's rules text, or the suit with its art. */
const HUD_POP_PAD = 8;
function hideHudPop() { const el = $('hudPop'); if (el) { el.classList.add('hidden'); el.classList.remove('show', 'armor'); } }
function showHudPop(tag) {
    const el = $('hudPop'); if (!el) return;
    const v = app.view;
    const pid = tag.closest('[data-player-id]')?.dataset.playerId;
    const me = (pid != null && v) ? (v.players.find(p => p.id === Number(pid)) || v.players.find(p => p.id === app.me)) : (v && v.players.find(p => p.id === app.me));
    let html = '', armor = false;
    const w = tag.dataset.wound;
    if (w) {
        html = '<b>🩸 ' + esc(woundName(w)) + '</b><span>' + esc(woundText(w)) + '</span>';
    } else if (tag.dataset.armor && me && me.armor) {
        const art = itemArt(me.armor.item);
        armor = true;
        html = (art ? '<span class="ipart" style="background-image:url(' + art + ')"></span>' : '') +
            '<b>🛡 ' + esc(itemLabel(me.armor)) + '</b><span>' + esc(itemTitle(me.armor)) + '</span>';
    } else return;
    el.innerHTML = html;
    el.classList.remove('hidden'); el.classList.toggle('armor', armor); el.classList.add('show');
    const r = tag.getBoundingClientRect(), w2 = el.offsetWidth, h2 = el.offsetHeight;
    const x = Math.min(window.innerWidth - w2 - HUD_POP_PAD, Math.max(HUD_POP_PAD, r.left));
    let y = r.top - h2 - 6;                                        // the card sits above the name
    if (y < HUD_POP_PAD) y = Math.min(window.innerHeight - h2 - HUD_POP_PAD, r.bottom + 6);
    el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px';
}

function statusName(p) { return ({ active: '', dead: 'ПОГИБ', escaped: 'УЛЕТЕЛ', hibernating: 'ГИБЕРНАЦИЯ' })[p.status] || p.status; }

function renderPlayers() {
    const v = app.view;
    // The left-hand pane with the other characters was removed from the table; the data still
    // lives on the sheet (C) and in the self HUD, so the renderer is a no-op without its pane.
    if (!$('players')) return;
    $('players').innerHTML = v.players.map(p => {
        const me = p.id === app.me;
        const tags = [];
        if (p.pod) tags.push('<span class="tag blue">капсула №' + p.pod + '</span>');
        if (p.passed && v.phase === 'player') tags.push('<span class="tag">пас</span>');
        for (const w of p.wounds) tags.push('<span class="tag red" title="' + esc(woundName(w)) + '">травма: ' + esc(woundName(w)) + '</span>');
        if (v.enemySet === 'chytrids' && p.chySpore) tags.push('<span class="tag green">' + ic('spore') + ' спора</span>');
        if (v.enemySet === 'voidseeders') {
            const typeNames = {
                lurker: 'Луркер',
                whisperer: 'Шепчущий',
                creeper: 'Ползучий',
                despoiler: 'Гнетущий',
                lair: 'Логово'
            };
            let type = '';
            if (Number.isInteger(p.madness) && p.madness >= 1 && p.madness <= 5) {
                const weak = v.voidAnalyzed && v.voidAnalyzed.madness && v.voidWeaknesses && v.voidWeaknesses.includes('blurredVisions');
                const lvlType = [null, 'lurker', 'whisperer', 'whisperer', 'creeper', 'despoiler'][p.madness];
                type = (p.madness === 2 && weak) ? 'lurker' : lvlType;
            }
            const typeLabel = type ? ' · ' + (typeNames[type] || type) : '';
            tags.push('<span class="tag purple" title="С уровня 3 безумие нельзя снизить ниже 3 обычными способами; увеличение выше 5 смертельно">🧠 безумие ' + p.madness + '/5' + typeLabel + '</span>');
        }
        if (p.larva) tags.push('<span class="tag purple">личинка</span>');
        if (v.rules === 'original' && p.slime) tags.push('<span class="tag green" title="Тишина превращается в Опасность">🟢 слизь</span>');
        if (p.armor) tags.push('<span class="tag itag" title="' + esc(itemTitle(p.armor)) + '">' + itemArtHtml(p.armor) + '🛡 ' + esc(itemLabel(p.armor)) + (p.armor.item === 'probeArm' ? ((p.armor.charge ?? ITEMS.probeArm.markers) > 0 ? ' · готов' : ' · жетон поломки') : '') + '</span>');
        if (p.tissue) tags.push('<span class="tag yellow">🧫 ткань ×' + p.tissue + '</span>');
        if (p.laika) tags.push('<span class="tag yellow">🐕 Лайка: ' + (p.laika === 'board' ? 'рядом' : 'в ' + esc(roomLabel(p.laika))) + '</span>');
        if (p.signal) tags.push('<span class="tag green">сигнал</span>');
        // A closed quest card lies face down on the sheet: its name is public, its reward is not.
        for (const q of (p.quests || [])) if (!q.open && ITEMS[q.item]) tags.push('<span class="tag yellow" title="Квестовый предмет закрыт — откроется действием в комнате, напечатанной на карте">🔒 ' + esc(ITEMS[q.item].name) + '</span>');
        tags.push('<span class="tag yellow">знания ' + p.knowledge + (p.knowledgeActive ? ' ✓' : '') + '</span>');
        const cCount = p.contamTotal ?? p.contamInDiscard ?? 0;
        tags.push('<span class="tag" title="Карт в руке / колоде / сбросе (всего заражений)">🂠 ' + p.handCount + ' / ' + p.deckCount + ' / ' + p.discardCount + (cCount ? ' ☣ Заражений: ' + cCount : '') + '</span>');
        const items = p.items.map(i => {
            const isHeavy = ITEMS[i.item].kind === 'heavy' && !(i.item === 'cuffs' && (i.flipped || (i.charge ?? ITEMS.cuffs.markers) <= 0));
            return '<span class="itag" title="' + esc(itemTitle(i)) + '">' + itemArtHtml(i) + (ITEMS[i.item].weapon ? '🔫' : isHeavy ? '📦' : '🔹') + esc(itemLabel(i)) + '</span>';
        }).join('')
            + p.heavy.map(h => '<span>🧳 ' + ({ corpse: 'труп', charCorpse: 'труп персонажа', carcass: 'туша', egg: 'яйцо' })[h.type] + '</span>').join('')
            // p. 14: another character's light items are hidden; show only how many there are.
            + ((p.itemCount || 0) > p.items.length ? '<span class="tag" title="Лёгкие предметы другого персонажа скрыты">🔒 карт предметов: ' + p.itemCount + '</span>' : '');
        let obj = '';
        if (me && p.objectives) obj = '<div class="objs">' + p.objectives.map(o => '<div class="obj ' + o.kind + '" style="background-image:url(' + objectiveArt(o.kind) + ')"><b>🎯 ' + esc(OBJECTIVES[o.kind][o.id].name) + '</b><span>' + esc(objectiveTextOf(OBJECTIVES[o.kind][o.id], v.players, v.enemySet)) + '</span></div>').join('') + '</div>';
        let known = '';
        if (me) {
            const ke = Object.entries(p.knownEngines || {}); if (ke.length) known += '<div class="items">⚙ ' + ke.map(([n, w]) => '№' + n + ': ' + (w ? 'исправен' : 'повреждён')).join(', ') + '</div>';
            if (p.knownCoords) known += '<div class="items">🧭 координаты известны (см. Рубку)</div>';
        }
        return '<div class="pcard ' + (v.current === p.id && v.phase === 'player' ? 'current' : '') + (me ? ' me' : '') + (p.status === 'dead' ? ' dead' : '') + '" data-pid="' + p.id + '"' + (me ? ' title="Нажмите, чтобы открыть планшет персонажа (C)"' : '') + ' style="border-left-color:' + (CHARACTERS[p.charId] ? CHARACTERS[p.charId].color : '#888') + '">' +
            '<div class="pname"><span>' + (p.number ? '<i class="pnum">' + p.number + '</i> ' : '') + esc(p.name) + (me ? ' (вы)' : '') + '</span><small>' + esc(p.charName) + ' ' + statusName(p) + '</small></div>' +
            hpBar(p) + '<div class="tags">' + tags.join('') + '</div><div class="items">' + items + '</div>' + obj + known +
            '<div class="items dim">📍 ' + esc(roomLabel(p.room)) + '</div></div>';
    }).join('');
}

function roomLabel(id) {
    const v = app.view; const r = v.ship.rooms[id]; const rs = v.roomState[id];
    const tile = rs.tile || (r.kind === 'cockpit' ? 'cockpit' : r.kind === 'hibernatorium' ? 'hibernatorium' : r.kind === 'engine' ? 'engine' : null);
    // An unexplored slot room is "???" for everyone until somebody flips its tile.
    return (tile ? tileName(tile, v.rules) + (r.kind === 'engine' ? ' №' + r.engineNo : '') : '???') + ' [' + id + ']';
}

function renderLog() {
    const el = $('log');
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 30;
    el.innerHTML = app.logEntries.slice(-400).map(l => '<div class="l ' + l.kind + '">' + esc(l.text) + '</div>').join('');
    if (atBottom) el.scrollTop = el.scrollHeight;
}
function renderHistory() { $('history').innerHTML = (app.history || []).map(h => '<div>' + esc(h) + '</div>').join('') || '<div class="hint">Пока нет действий</div>'; }

// ---------------------------------------------------------------------------------------------
// Prompt
// ---------------------------------------------------------------------------------------------
/** Title override for the die: keeps an unexplored room hidden until its tile is face up. */
/** Artwork for a lobby enemy button: a picture from the attack cards of that enemy set. The Redux
 *  intruders share an id with the original five, so the ruleset picks the picture. */
// The picture of each enemy set: the game's own artwork, one 16:9 image per set (client/art/enemy-sets/).
function enemySetArt(id) {
    // The Redux Carnomorph pack is a Redux reprint of the same creatures, so its button carries the
    // classic Carnomorph picture rather than the angular Redux one.
    const file = { redux: 'redux', carnomorphs: 'carnomorphs', carnomorphsRedux: 'carnomorphs', voidseeders: 'voidseeders', chytrids: 'chytrids' }[id];
    return file ? "'/client/art/enemy-sets/" + file + ".jpg'" : "''";
}
// Button caption: the enemy name only, without the rules edition.
function enemySetButtonName(id) {
    return { redux: 'Чужие', carnomorphs: 'Карноморфы', carnomorphsRedux: 'Карноморфы', voidseeders: 'Кошмары', chytrids: 'Хитриды' }[id] || id;
}
function diceTitleMask(pr) {
    if (!pr || pr.kind !== 'dice' || !pr.room || !pr.title) return null;
    const node = scene && scene.roomNodes ? scene.roomNodes[pr.room] : null;
    if (node && node.shell) return null;                 // the room is already open on the table
    const masked = pr.title.replace(/[^—–]*\[[^\]]*\]\s*$/, '??? [' + pr.room + ']');
    return masked === pr.title ? null : { title: masked };
}

/** Is this card in the middle of its half-turn right now? (its hold is short and belongs to it) */
function ackHeld(pr) {
    return !!(app.ackHold && pr && pr.kind === 'ack' && pr.id === app.ackHold.id &&
        pr.flipped && app.ackHold.until > Date.now());
}

/** The final-check parasite verdict for the prompt: structured data from the server
 *  (view.mjs), with a fallback that lifts label/value out of the prompt sentence for
 *  a view built before that field existed. */
function finalParasite(pr) {
    if (pr.parasite && pr.parasite.label) return pr.parasite;
    const line = (pr.text || '').split('\n').find(s => s.includes(':')) || '';
    const colon = line.indexOf(':');
    const labelRaw = (colon >= 0 ? line.slice(0, colon) : line).trim();
    const valueRaw = (colon >= 0 ? line.slice(colon + 1) : '').trim();
    const [value, extra] = valueRaw.split(' · ').map(s => s.trim());
    const bad = /^есть/i.test(value || '') || /^5\s/.test(value || '');
    return {
        label: labelRaw || 'Проверка', value: value || '—',
        tone: bad ? 'danger' : (/нет/i.test(value || '') ? 'clean' : 'warn'),
        icon: '☣', extra: extra || '', meter: null,
    };
}

/** Colour of a player's character (the avatar dot on the final-check stage). */
function finalPlayerColor(pl) {
    return (pl.charId && CHARACTERS[pl.charId] && CHARACTERS[pl.charId].color) || '#8a99ab';
}

/** "Who is being checked right now": avatar, player name, character name, whose turn badge. */
function finalPlayerHtml(pr, v, who) {
    const pl = v.players[pr.player] || {};
    const initials = (who || '?').trim().slice(0, 2).toUpperCase();
    return '<div class="final-player">' +
        '<span class="final-avatar" style="background:' + esc(finalPlayerColor(pl)) + '">' + esc(initials) + '</span>' +
        '<div class="final-player-id"><b>' + esc(who) + (pr.mine ? ' <span class="final-you">(вы)</span>' : '') + '</b>' +
        (pl.charName ? '<small>' + esc(pl.charName) + '</small>' : '') + '</div>' +
        '<span class="final-turnbadge">' + (pr.mine ? 'Ваша проверка' : 'Проверяет сейчас') + '</span></div>';
}

/** The parasite verdict as one big panel: icon, label, value, track meter when there is one. */
function finalVerdictHtml(pr) {
    const par = finalParasite(pr);
    const meter = par.meter && par.meter.total
        ? '<div class="final-meter">' + Array.from({ length: par.meter.total }, (_, i) =>
            '<i class="' + (i < par.meter.filled ? 'on' : '') + '"></i>').join('') + '</div>'
        : '';
    return '<div class="final-verdict ' + esc(par.tone || 'warn') + '">' +
        '<div class="final-verdict-ico">' + (ic(par.icon) || esc(par.icon || '☣')) + '</div>' +
        '<div class="final-verdict-main"><span class="final-verdict-label">' + esc(par.label) + '</span>' +
        '<b class="final-verdict-value">' + esc(par.value) + '</b>' +
        (par.extra ? '<small>' + esc(par.extra) + '</small>' : '') + '</div>' + meter + '</div>';
}

/** One turned contamination card from the public scan: the shared card renderer (name and
 * rules text exactly as in hand) under a translucent red / green verdict wash. The mark answers the
 * one question the scan asks — «заражена ли карта?» — so an infected card carries the tick and a clean
 * one the cross; the colours still spell out which is which: red for an infected card, green for a
 * clean one. */
function finalScanTile(c, i, enemySet) {
    return '<article class="final-scan-card' + (c.infected ? ' bad' : ' ok') + '">' +
        '<span class="final-card-num">' + (i + 1) + '</span>' +
        cardHtml(c.id || ('contam#scan' + i), null, false, enemySet) +
        '<span class="final-scan-mark" aria-hidden="true">' + (c.infected ? '✓' : '✗') + '</span></article>';
}

/** Everyone still in the finale, in seat order, with the player being checked lit up. */
function finalQueueHtml(pr, v) {
    const alive = (v.players || []).filter(x => x.status !== 'dead');
    if (alive.length < 2) return '';
    return '<div class="final-queue"><span class="final-queue-label">Финал по очереди</span>' +
        alive.map(x => '<span class="final-qchip' + (x.id === pr.player ? ' cur' : '') + '">' +
            '<i style="background:' + esc(finalPlayerColor(x)) + '"></i>' + esc(x.name || ('#' + x.id)) + '</span>').join('') +
        '</div>';
}

/** The «Свернуть» handle belongs to the action window, not to the corner of the screen: while the
 *  window is open the handle is glued to its right edge, and only a collapsed window (nothing to be
 *  attached to) leaves it standing at the window's own berth in the corner. */
function placeMenuToggle() {
    const tg = $('menuToggle'), el = $('prompt');
    if (!tg) return;
    const open = el && !el.classList.contains('hidden');
    tg.classList.toggle('attached', !!open);
    if (!open) { tg.style.left = ''; tg.style.top = ''; return; }
    const r = el.getBoundingClientRect();
    tg.style.left = Math.round(r.right - 1) + 'px';
    tg.style.top = Math.round(Math.max(8, Math.min(r.bottom - 52, r.top + 10))) + 'px';
}
window.addEventListener('resize', placeMenuToggle);

function renderPrompt() { renderPromptBox(); placeMenuToggle(); }   // the handle follows the window it belongs to
function renderPromptBox() {
    const v = app.view; const pr = v.prompt; const el = $('prompt'); const tg = $('menuToggle');
    app.selectedCards.clear();
    // The token pull and the attack card own the middle of the table while they play: a question that
    // arrives during them (the attack window, the next choice) waits, otherwise it covered the token
    // and the table never saw who came out of the bag.
    if (pr && pr.kind !== 'dice' && tableFx && tableFx.holding) {
        el.classList.add('hidden'); tg.classList.add('hidden'); app.promptDeferred = true; return;
    }
    if (!pr || pr.kind === 'dice') { if ($('scannedCardModal')) $('scannedCardModal').classList.add('hidden'); el.classList.add('hidden'); tg.classList.add('hidden'); el.classList.remove('bagmode', 'eventmode', 'finalmode', 'final-notice', 'final-reveal', 'final-alarm'); closeItemPicker(); return; }   // dice prompts are shown by DiceUI
    // A state update can land in the middle of the half-second the card takes to turn. Rewriting
    // #prompt then rebuilt the card — the turn restarted, or finished in a flash. The card is left
    // alone (with the ready ticks it carries) until the turn is over.
    if (ackHeld(pr) && $('ack3d')) return;   // a card in the middle of its half-turn is left alone
    const who = pr.kind === 'ack' ? 'Вся команда' : pr.player === 'host' ? 'Ведущий' : (v.players[pr.player] || {}).name || '';
    // The action list opens only when the player asks for it: every turn starts folded, then keeps the
    // player's choice until the turn ends. Other prompts open by themselves when a new one arrives.
    if (pr.kind === 'turn') {
        const tk = v.round + ':' + pr.player;
        if (tk !== app.turnKey) { app.turnKey = tk; app.menuCollapsed = true; }
        app.promptCollapsed = app.menuCollapsed;
    } else if (pr.id !== app.lastPromptId) app.promptCollapsed = false;

    // Notification for beginning of player's turn:
    if (v.phase === 'player') {
        const isMyTurn = v.current === app.me && pr.kind === 'turn' && pr.player === app.me && !pr.waiting;
        const turnKey = (v.turnSeq !== undefined ? v.turnSeq : (v.round + ':' + v.current));
        if (isMyTurn && app.lastActiveTurnKey !== turnKey) {
            app.lastActiveTurnKey = turnKey;
            showCenterTurnBanner('Ваш ход');
            notice('Ваш ход.', 'turn');
            Snd.play('turnStart');
        } else if (!isMyTurn && v.current !== app.me) {
            app.lastActiveTurnKey = null;
        }
    } else {
        app.lastActiveTurnKey = null;
    }

    if (pr.id !== app.lastPromptId) {
        app.lastPromptId = pr.id;
        // QoL: a cue when the table needs ME (my turn, my die, my token, my Ready, my reaction).
        const forMe = pr.player === app.me || (pr.kind === 'ack' && pr.mine);
        if (forMe && !pr.waiting) {
            const isReaction = !!pr.reaction || (pr.title && /Предотвратить|Вмешательство|реакци|Полевой опыт|Ещё одну вещь|охранный периметр/i.test(pr.title));
            if (isReaction) {
                notice('⚡ Доступна реакция!', 'reaction');
                Snd.play('reaction');
            } else if (pr.kind === 'dice' || pr.kind === 'bag') {
                Snd.play('click');
            }
        }
    }
    const isAck = pr.kind === 'ack';
    const mine = !pr.waiting;
    // The event card and the token request are windows of the table centre — they appear where the
    // card/die landed, not in the bottom-left corner, and they never start folded.
    const eventMode = isAck && !!pr.event;
    const finalMode = pr.kind === 'finalNotice' || pr.kind === 'finalDraw' || pr.kind === 'finalReveal' ||
        pr.kind === 'finalScan' || pr.kind === 'finalScanResult';
    const bagMode = pr.kind === 'bag';   // bag draws are a visible centre-stage moment for the whole table
    el.classList.toggle('bagmode', bagMode);
    el.classList.toggle('eventmode', eventMode);
    el.classList.toggle('finalmode', finalMode);
    el.classList.toggle('final-notice', pr.kind === 'finalNotice');
    el.classList.toggle('final-reveal', pr.kind === 'finalReveal');
    // All four cards face up with contamination among them: the stage goes red before the resolve.
    // A scan that just found infected cards colours the stage the same way.
    el.classList.toggle('final-alarm', (pr.kind === 'finalReveal' && (pr.revealed || []).some(c => c.contam)) ||
        (pr.kind === 'finalScanResult' && (pr.found || 0) > 0));
    tg.classList.toggle('hidden', bagMode || eventMode || finalMode || (!mine && !pr.waiting));
    tg.textContent = app.promptCollapsed ? '☰ ' + (pr.kind === 'turn' ? 'Действия' : 'Открыть окно') : '✕';
    tg.title = app.promptCollapsed ? 'Открыть окно действий' : 'Свернуть окно действий';
    tg.classList.toggle('attention', mine && app.promptCollapsed);
    el.classList.toggle('hidden', app.promptCollapsed && !bagMode && !eventMode && !finalMode);
    if (pr.waiting && !isAck && !finalMode && pr.kind !== 'bag') {
        el.classList.add('waiting');
        el.innerHTML = '<h4>' + esc(who) + ' <span class="waiting-dots">думает</span></h4><div class="ptext">' + esc(pr.title || '') + '</div>';
        return;
    }
    el.classList.remove('waiting');
    // Choosing an item (search, support crate, a reward…): show it as a big centred window with
    // pictures. It can be minimised and opened again from the floating button.
    if (pr.kind === 'choice' && !pr.waiting && pr.player === app.me && Array.isArray(pr.options)) {
        const itemOpts = pr.options.filter(o => o.item);
        const cardOpts = pr.options.filter(o => o.art);
        // Both kinds of printed choice are made by looking at pictures: an item («Поиск», a crate)
        // and a mutation card. They open in the same big centred window, never in the corner.
        if (cardOpts.length >= 2 && cardOpts.length >= pr.options.length - 1) {
            if (!app.itemPick || app.itemPick.pr !== pr.id) openItemPicker(pr, pr.options);
            el.classList.add('hidden'); tg.classList.add('hidden');
            return;
        }
        if (itemOpts.length >= 2 && itemOpts.length >= pr.options.length - 1) {
            if (!app.itemPick || app.itemPick.pr !== pr.id) openItemPicker(pr, pr.options);
            el.classList.add('hidden'); tg.classList.add('hidden');
            return;
        }
    }
    if (app.itemPick) closeItemPicker();

    let scanModal = $('scannedCardModal');
    if (pr && pr.scannedCard && pr.player === app.me && !pr.waiting) {
        if (!scanModal) {
            scanModal = document.createElement('div');
            scanModal.id = 'scannedCardModal';
            scanModal.className = 'scanned-card-modal';
            document.body.appendChild(scanModal);
        }
        const sc = pr.scannedCard;
        scanModal.innerHTML = '<div class="scanned-card-box">' +
            '<div class="scanned-card-header">Сканер эмоций</div>' +
            '<div class="scanned-card-target">Верхняя карта колоды: <b>' + esc(sc.target) + '</b></div>' +
            '<div class="scanned-card-preview">' +
                '<div class="scanned-card-title">«' + esc(sc.name) + '»</div>' +
                '<div class="scanned-card-text">' + esc(sc.text) + '</div>' +
            '</div>' +
            '<div class="scanned-card-actions">' +
                '<button class="btn" id="scanBtnDiscard">Сбросить в сброс</button>' +
                '<button class="btn primary" id="scanBtnHand">Отдать в руку</button>' +
            '</div>' +
        '</div>';
        scanModal.classList.remove('hidden');
        const bDisc = $('scanBtnDiscard'), bHand = $('scanBtnHand');
        if (bDisc) bDisc.onclick = () => { scanModal.classList.add('hidden'); act('discard'); };
        if (bHand) bHand.onclick = () => { scanModal.classList.add('hidden'); act('hand'); };
    } else if (scanModal) {
        scanModal.classList.add('hidden');
    }
    // The finale stages build their own header: the generic title + text block would print the
    // parasite sentence twice (once here, once inside the stage).
    let html = finalMode ? '' : '<h4>' + esc(pr.title) + '</h4>';
    if (pr.text && !finalMode) html += '<div class="ptext">' + esc(pr.text) + '</div>';
    switch (pr.kind) {
        case 'turn': {
            html += '<div class="menu-cols"><div><h5>Действия</h5><div class="opts">' + pr.actions.map(a =>
                '<button class="opt" data-act="' + a.id + '" ' + (a.enabled ? '' : 'disabled') + '><span>' + esc(a.label) + (a.cost ? ' <small>(' + a.cost + ' 🂠)</small>' : '') + '</span>' + (a.reason ? '<span class="why">' + esc(a.reason) + '</span>' : '') + '</button>').join('') + '</div></div>';
            html += '<div><h5>Предметы</h5><div class="opts">' + (pr.items.length ? pr.items.map(i => {
                const pp = v.players[pr.player]; const inst = pp.items.find(x => x.uid === i.uid) || (pp.armor && pp.armor.uid === i.uid ? pp.armor : null);
                return '<button class="opt" data-item="' + i.uid + '" ' + (i.enabled ? '' : 'disabled') + ' title="' + esc(inst ? itemTitle(inst) : '') + '">' + (inst ? itemArtHtml(inst) : '') + '<span>' + esc(inst ? itemLabel(inst) : i.uid) + (i.cost ? ' <small>(' + i.cost + ' 🂠)</small>' : ' <small>(бесплатно)</small>') + '</span>' + (i.reason ? '<span class="why">' + esc(i.reason) + '</span>' : '') + '</button>';
            }).join('') : '<div class="hint">Нет используемых предметов</div>') + '<div class="hint" style="margin-top:6px">Карты действий — внизу: нажмите на карту, чтобы разыграть.</div></div></div></div>';
            break;
        }
        case 'choice':
            html += '<div class="opts">' + pr.options.map(o => {
                const art = o.item ? itemArt(o.item) : (o.art ? 'art/' + o.art + '.jpg' : null);
                const d = o.item ? ITEMS[o.item] : null;
                const weight = d ? (d.kind === 'heavy' ? ' · 📦 Тяжёлый' : d.kind === 'armor' ? ' · 🛡️ Броня' : ' · 🔹 Лёгкий') : (o.weight ? ' · ' + o.weight : '');
                return '<button class="opt' + (art ? ' opt-art' : '') + '" data-opt="' + esc(o.id) + '" ' + (o.disabled ? 'disabled' : '') + '>' +
                    (art ? '<i class="oart" style="background-image:url(' + esc(art) + ')"></i>' : '') +
                    '<span>' + esc(o.label) + (o.tag ? ' <small>· ' + esc(o.tag) + '</small>' : '') + (weight ? ' <small>' + esc(weight) + '</small>' : '') + '</span>' + (o.desc ? '<small>' + esc(o.desc) + '</small>' : '') + '</button>';
            }).join('') + '</div>';
            {
                // The same choice can be made on the cards of my own backpack (C opens the sheet).
                const picks = itemPickMap(pr, myChar());
                if (picks.size) html += '<div class="prompt-buttons"><button class="btn primary" id="pickInv" title="Открыть планшет персонажа: подсвеченные предметы и слоты рук нажимаются">🎒 Выбрать из инвентаря · C</button></div>';
            }
            if (pr.cancel) html += '<div class="prompt-buttons"><button class="btn" data-opt="cancel">Отмена</button></div>';
            break;
        case 'room':
            html += '<div class="ptext">Нажмите на комнату на карте или выберите из списка:</div><div class="opt-row">' + pr.rooms.map(r => '<button class="opt" data-room="' + r + '">' + esc(roomLabel(r)) + '</button>').join('') + '</div>';
            if (pr.cancel) html += '<div class="prompt-buttons"><button class="btn" data-opt="cancel">Отмена</button></div>';
            break;
        case 'cards':
            // A pass ("discard any number of cards") starts with nothing selected: the button must be
            // pressable right away instead of waiting for a card to be ticked and unticked again.
            const needPick = (pr.min || 0) > 0;
            html += '<div class="ptext">' + (needPick ? 'Выберите карт: ' + (pr.min === pr.max ? pr.min : pr.min + '–' + pr.max) : 'Можно сбросить любые карты — или ни одной') + ' (нажимайте на карты в руке внизу)</div>' +
                '<div class="prompt-buttons">' + (pr.cancel ? '<button class="btn" data-opt="cancel">Отмена</button>' : '') +
                '<button class="btn primary" id="cardsOk"' + (needPick ? ' disabled' : '') + '>Подтвердить</button></div>';
            break;
        case 'info':
            html += '<div class="prompt-buttons"><button class="btn primary" data-opt="ok">Понятно</button></div>';
            break;
        case 'ack': {
            // The event card is dealt face down. Any player at the table may turn it over — the flip
            // is a table state (prompt.flipped), so everyone sees the same card at the same time, and
            // only after that does "Готово" open: nobody confirms a card they have not read.
            const ev = pr.event ? EVENT_BY_ID[pr.event] : null;
            const art = ev ? eventArt(ev.id) : null;
            const flipped = !ev || !!pr.flipped;
            if (ev) {
                // The card is a card: both faces sit in the markup and the wrapper turns over in 3D.
                // The render that first sees prompt.flipped builds the card face DOWN again and adds
                // the class a moment later, so the browser really plays the turn — a card that was
                // simply re-rendered face up looked like an instant swap. Any later render (a seat
                // changing, the ready list filling up) shows it already turned.
                // A new card: forget the previous one entirely. The hold of the last turn used to
                // outlive its card, so every card after the first one was drawn already face up and
                // simply appeared — the turn only ever played once per session.
                if (app.ackId !== pr.id) { app.ackId = pr.id; app.ackDown = false; app.ackFlipSent = false; app.ackHold = null; }
                const turning = flipped && !!app.ackDown && !ackHeld(pr);
                if (turning) app.ackDown = false; else if (!flipped) app.ackDown = true;
                const faceDown = !flipped || turning;
                html = '<h4 id="ackTitle">' + (faceDown ? '📜 Карта события' : '📜 ' + esc(ev.name)) + '</h4>' +
                    '<div class="ack-card ' + (flipped ? 'up' : 'down') + '" id="ackFlip"' +
                    (flipped ? '' : ' title="Перевернуть карту события"') + '>' +
                    '<div class="ack3d' + (flipped && !turning ? ' flipped' : '') + '" id="ack3d">' +
                    '<div class="ack-face aback">?</div>' +
                    '<div class="ack-face afront"' + (art ? ' style="background-image:url(' + art + ')"' : '') + '></div>' +
                    '</div>' +
                    '<div class="atext' + (faceDown ? ' dim' : '') + '" id="ackText">' + (faceDown
                        ? 'Карта лежит лицом вниз. Нажмите на неё, чтобы перевернуть — её увидят все игроки.'
                        : esc(pr.text || ev.text)) + '</div></div>';
                if (turning) {
                    app.ackHold = { id: pr.id, until: Date.now() + 700 };
                    setTimeout(() => { const el = $('ack3d'); if (el) el.classList.add('flipped'); }, 60);
                    // the printed text comes with the printed face, not before it
                    setTimeout(() => {
                        const t = $('ackText'), h = $('ackTitle');
                        if (t) { t.classList.remove('dim'); t.textContent = pr.text || ev.text; }
                        if (h) h.textContent = '📜 ' + ev.name;
                    }, 520);
                }
            }
            html += '<div class="ack-ready">' + (pr.players || []).map(id => {
                const p = v.players[id] || {}; const done = (pr.acked || []).includes(id);
                return '<span class="rd' + (done ? ' on' : '') + '">' + (done ? '✔ ' : '… ') + esc(p.name || ('#' + id)) + '</span>';
            }).join('') + '</div>';
            if (!flipped) {
                if (pr.mine) html += '<div class="prompt-buttons"><button class="btn primary" data-opt="ok" disabled>Готово</button></div>';
                html += '<div class="ptext dim">Сначала переверните карту события.</div>';
            } else if (pr.mine) html += '<div class="prompt-buttons"><button class="btn primary" data-opt="ok">Готово</button></div>';
            else if (pr.waiting) html += '<div class="ptext dim">Вы готовы — ждём остальных…</div>';
            else if (!(pr.players || []).includes(app.me)) html += '<div class="ptext dim">Игроки читают карту события…</div>';
            if (app.host && flipped) html += '<div class="prompt-buttons"><button class="btn small" data-opt="all" title="Если кто-то отошёл">Готово за всех</button></div>';
            break;
        }
        case 'finalScan': {
            // The public contamination scan (printed step A): the whole pile lies in one grid in
            // pile order, every card rendered as a hand card. Any face-down card may be checked,
            // in any order — holding it for 0.3 s turns it over. The pile's verdicts arrived with
            // the prompt (pr.scanAll), so the turn shows in the very frame the hold completes:
            // the hold handler swaps the tile's DOM directly and app.scanTurned keeps it turned
            // until the server's own list catches up.
            const pile = Array.isArray(pr.scanAll) && pr.scanAll.length ? pr.scanAll : null;
            const revealedList = pr.revealed || [];
            const total = pr.count || (pile ? pile.length : revealedList.length);
            const optimistic = app.scanTurned && app.scanTurned.pid === pr.id ? app.scanTurned.idx : {};
            // Normalised grid entries: normally the server's pile (pr.scanAll). If a prompt ever
            // arrives without one (a server build older than scanAll), fall back to the revealed
            // cards plus synthetic face-down tiles up to the stated count — the grid must never
            // render empty while unturned cards remain, or the scan hard-locks with nothing to hold.
            const entries = pile
                ? pile.map((c, i) => ({ id: c.id, infected: c.infected, turned: !!(c.turned || optimistic[i]) }))
                : Array.from({ length: total }, (_, i) => i < revealedList.length
                    ? { id: revealedList[i].id, infected: revealedList[i].infected, turned: true }
                    : { id: 'contam#scan' + i, synthetic: true, turned: false });
            const shownCount = entries.filter(c => c.turned).length;
            const foundSoFar = entries.filter(c => c.turned && c.infected).length;
            // Sound for the whole table: laying the pile out shuffles once; each newly turned
            // card chimes its verdict. The holder's own card already sounded at the hold-complete
            // frame (app.scanSoundPlayedFor) — that one is skipped here, then cleared.
            const turnedNow = entries.filter(c => c.turned);
            if (!turnedNow.length) app.scanPrevTurned = [];
            const scanKey = pr.player + '|' + total;
            if (app.scanPrevKey !== scanKey) { app.scanPrevKey = scanKey; app.scanPrevTurned = []; Snd.play('shuffle'); }
            const freshTurned = turnedNow.filter(c => !(app.scanPrevTurned || []).includes(c.id) && c.id !== app.scanSoundPlayedFor);
            if (freshTurned.length) {
                const c = freshTurned[freshTurned.length - 1];
                Snd.play(c.infected ? 'scanBad' : 'scanOk');
            }
            if (app.scanSoundPlayedFor && turnedNow.some(c => c.id === app.scanSoundPlayedFor)) app.scanSoundPlayedFor = null;
            app.scanPrevTurned = turnedNow.map(c => c.id);
            const tiles = entries.map((c, i) => c.turned
                ? finalScanTile(c, i, v.enemySet)
                : '<article class="final-scan-card facedown' + (pr.mine ? ' actionable' : '') + '"' +
                    ' data-scan-idx="' + i + '"' + (c.synthetic ? ' data-synthetic="1"' : '') +
                    (pr.mine ? ' tabindex="0" role="button" aria-label="Карта заражения — зажмите на 0,3 секунды, чтобы проверить" title="Зажмите на 0,3 секунды, чтобы проверить"' : '') + '>' +
                    '<span class="final-card-num">' + (i + 1) + '</span>' +
                    cardHtml(c.id, null, false, v.enemySet) +
                    '<span class="final-scan-holdfill"></span></article>').join('');
            html = '<div class="final-stage scan-stage">' +
                '<div class="final-eyebrow">☣ Финал игры</div>' +
                '<h3 class="final-title">Проверка заражения</h3>' +
                finalPlayerHtml(pr, v, who) +
                '<div class="final-scan-grid">' + tiles + '</div>' +
                '<p class="final-hint">Проверено <b>' + shownCount + ' из ' + total + '</b>' +
                (foundSoFar ? ' · заражено: <b class="final-contam-n">' + foundSoFar + ' ☣</b>' : '') +
                (pr.mine ? ' · удерживайте карту, чтобы её проверить' : ' · ' + esc(who) + ' проверяет карты…') + '</p>' +
                '</div>';
            break;
        }
        case 'finalScanResult': {
            const scanned = pr.revealed || [];
            const total = pr.count || scanned.length;
            const found = pr.found || 0;
            const carno = v.enemySet === 'carnomorphs';
            const outcome = found
                ? '☣ Заражённых карт: ' + found + ' из ' + total + ' — ' +
                    (carno ? 'выдаётся карта мутации.' : v.enemySet === 'chytrids' ? 'поставлена спора хитрида.' : 'поставлена личинка.')
                : carno ? '✔ Заражённых карт нет — карты мутации не будет.'
                : v.enemySet === 'chytrids' ? '✔ Заражённых карт нет — споры нет.'
                : '✔ Заражённых карт нет — личинки нет, проверка вылупления не грозит.';
            html = '<div class="final-stage scan-stage">' +
                '<div class="final-eyebrow">☣ Финал игры</div>' +
                '<h3 class="final-title">' + esc(pr.title) + '</h3>' +
                finalPlayerHtml(pr, v, who) +
                '<div class="final-scan-grid">' + scanned.map((c, i) => finalScanTile(c, i, v.enemySet)).join('') + '</div>' +
                (found
                    ? '<div class="final-alarm-banner">' + esc(outcome) + '</div>'
                    : '<div class="final-calm-banner">' + esc(outcome) + '</div>');
            if (pr.mine) html += '<div class="prompt-buttons"><button class="btn primary big" data-opt="continue">' +
                (found ? 'Продолжить' : '✔ Вы выжили') + '</button></div>';
            else html += '<div class="final-waiting">⏳ ' + (pr.lastInFinale ? 'Ждём итогов' : 'Ждём следующего') + '<span class="waiting-dots"></span></div>';
            html += '</div>';
            break;
        }
        case 'finalNotice': {
            html = '<div class="final-stage">' +
                '<div class="final-watermark" aria-hidden="true">☣</div>' +
                '<div class="final-eyebrow">☣ Финал игры</div>' +
                '<h3 class="final-title">' + esc(pr.title) + '</h3>' +
                finalPlayerHtml(pr, v, who) +
                finalVerdictHtml(pr) +
                finalQueueHtml(pr, v) +
                '<p class="final-hint">' + (pr.mine
                    ? 'Остальные игроки сейчас наблюдают за вашим столом. Когда будете готовы — начните проверку.'
                    : esc(who) + ' проводит проверку — дождитесь результата.') + '</p>';
            if (pr.mine) html += '<div class="prompt-buttons"><button class="btn primary big" data-opt="continue">▶ Начать проверку</button></div>';
            else html += '<div class="final-waiting">⏳ Ждём начала проверки<span class="waiting-dots"></span></div>';
            html += '</div>';
            break;
        }
        case 'finalDraw': case 'finalReveal': {
            const cards = pr.revealed || [];
            const total = pr.count || cards.length;
            const contamCount = cards.filter(c => c.contam).length;
            // Sound on the draw itself: a newly revealed contamination card gets the contam
            // sting, an ordinary card the soft flip — once per card, never on re-renders.
            const drawKey = pr.player + '|' + total;
            if (app.finalDrawSeenKey !== drawKey) { app.finalDrawSeenKey = drawKey; app.finalDrawSeen = cards.length; }
            if (cards.length > app.finalDrawSeen) {
                const fresh = cards.slice(app.finalDrawSeen);
                Snd.play(fresh.some(c => c.contam) ? 'contam' : 'flip');
                app.finalDrawSeen = cards.length;
            }
            const isReveal = pr.kind === 'finalReveal';
            const par = finalParasite(pr);
            const segments = Array.from({ length: total }, (_, i) =>
                '<i class="seg ' + (i < cards.length ? (cards[i].contam ? 'bad' : 'ok') : 'todo') + '"></i>').join('');
            // Ordinary cards carry their printed illustration (the same art as in hand);
            // a contamination card renders through the shared card renderer, text and all.
            const tiles = cards.map((c, i) => {
                if (c.contam) return '<article class="final-card contam">' +
                    '<span class="final-card-num">' + (i + 1) + '</span>' +
                    cardHtml(c.id || ('contam#draw' + i), null, false, v.enemySet) + '</article>';
                const art = c.id ? cardArt(c.id) : null;
                return '<article class="final-card' + (art ? ' with-art' : '') + '">' +
                    (art ? '<span class="final-card-art" style="background-image:url(' + esc(art) + ')"></span>' : '') +
                    '<span class="final-card-num">' + (i + 1) + '</span>' +
                    (art ? '' : '<span class="final-card-ico">🂠</span>') +
                    '<b>' + esc(c.name || 'Карта') + '</b>' +
                    '<p>' + esc(c.text || '') + '</p></article>';
            });
            for (let i = cards.length; i < total; i++) {
                tiles.push('<article class="final-card facedown"><span class="final-card-num">' + (i + 1) +
                    '</span><span class="final-card-q">?</span><small>ещё не открыта</small></article>');
            }
            html = '<div class="final-stage">' +
                '<div class="final-watermark" aria-hidden="true">☣</div>' +
                '<div class="final-eyebrow">☣ Финал игры</div>' +
                '<h3 class="final-title">' + esc(pr.title) + '</h3>' +
                finalPlayerHtml(pr, v, who) +
                '<div class="final-progress"><div class="final-segments">' + segments + '</div>' +
                '<span class="final-progress-text">Открыто <b>' + cards.length + ' из ' + total + '</b>' +
                (contamCount ? ' · заражение среди открытых: <b class="final-contam-n">' + contamCount + ' ☣</b>' : '') + '</span></div>' +
                '<div class="final-cards" style="grid-template-columns:repeat(' + Math.max(1, total) + ',1fr)">' + tiles.join('') + '</div>';
            const plF = v.players[pr.player] || {};
            // Death already sealed by the face-up cards (any contamination in the base game,
            // 4 mutation points for carnomorphs): the remaining pile was turned over by the server.
            const deathSealed = contamCount > 0 && (v.enemySet !== 'carnomorphs' ||
                (plF.mutationMarkers || 0) + contamCount >= 4);
            if (isReveal) {
                html += deathSealed
                    ? '<div class="final-alarm-banner">☣ Заражение среди вытянутых карт — персонаж погибает.</div>'
                    : contamCount
                        ? '<div class="final-alarm-banner">☣ Среди открытых карт — заражение (' + contamCount + ').</div>'
                        : '<div class="final-calm-banner">✔ Среди открытых карт заражения нет.</div>';
            }
            html += '<p class="final-hint">' + esc(par.label) + ': ' + esc(par.value) + ' · ' +
                (isReveal
                    ? 'Все карты открыты.'
                    : pr.mine ? 'Тяните карты по одной и показывайте столу.' : esc(who) + ' тянет карты по одной…') +
                (v.enemySet === 'carnomorphs'
                    ? ' Фишки мутации: ' + (plF.mutationMarkers || 0) + ' + ' + contamCount + ' открытого заражения (смерть при 4).'
                    : '') + '</p>';
            // The resolve button leads onward: to the next survivor's check, or to the results
            // when this draw was the last one in the finale (engine-computed; simple fallback
            // for a reveal prompt minted before that field existed).
            const lastInFinale = pr.lastInFinale !== undefined ? pr.lastInFinale
                : !(v.players || []).some(x => x.id > pr.player && x.status !== 'dead' &&
                    (v.enemySet !== 'carnomorphs' || x.mutationCard));
            if (pr.mine) html += '<div class="prompt-buttons"><button class="btn primary big" data-opt="' +
                (isReveal ? 'resolve' : 'draw') + '">' +
                (isReveal ? (lastInFinale ? 'К результатам игры' : 'К следующему игроку') : '🂠 Вытянуть следующую карту') + '</button></div>';
            else html += '<div class="final-waiting">⏳ ' + esc(who) + (isReveal ? ' проверяет результат' : ' тянет карты') + '<span class="waiting-dots"></span></div>';
            html += '</div>';
            break;
        }
        case 'bag':
            if (pr.waiting) {   // the table sees the same Danger/bag prop while the active player reaches for it
                const development = pr.style === 'development' || /Развитие мешка/i.test(pr.text || '');
                html += '<div class="bag-box"><div class="bag-icon">' + (development ? ic('sack') : ic('dangerBox')) + '</div><div><div class="bag-reason">' + esc(who) + ' тянет жетон' + (pr.text ? ' · ' + esc(pr.text) : '') + '</div></div></div>';
                if (app.host) html += '<div class="prompt-buttons"><button class="btn small" data-opt="draw">Вытянуть за игрока</button></div>';
                break;
            }
            const developmentDraw = /Развитие мешка/i.test(pr.text || '');
            html += '<div class="bag-box"><div class="bag-icon">' + (developmentDraw ? ic('sack') : ic('dangerBox')) + '</div><div>' +
                '<div class="bag-count">Жетонов в мешке: ' + (pr.count ?? v.bagCount) + '</div>' +
                '<div class="bag-reason">' + esc(pr.text || '') + '</div></div></div>' +
                '<div class="prompt-buttons"><button class="btn primary big" data-opt="draw">Вытянуть жетон</button></div>' +
                '<div class="ptext dim" style="font-size:11px">Можно нажать и на мешок в панели колод внизу справа.</div>';
            break;
    }
    el.innerHTML = html;
    // Number keys 1..9 press the visible prompt buttons in order.
    let idx = 0;
    for (const b of el.querySelectorAll('[data-act],[data-item],[data-opt],[data-room],#cardsOk')) if (!b.disabled) b.dataset.idx = String(++idx);
    for (const b of el.querySelectorAll('[data-act]')) b.onclick = () => act({ action: b.dataset.act });
    for (const b of el.querySelectorAll('[data-item]')) b.onclick = () => act({ action: 'item', itemId: b.dataset.item });
    for (const b of el.querySelectorAll('[data-opt]')) b.onclick = () => act(b.dataset.opt);
    if ($('pickInv')) $('pickInv').onclick = () => openSheet();
    for (const b of el.querySelectorAll('[data-room]')) b.onclick = () => act(b.dataset.room);
    // The face-down event card: any seat can turn it over for the whole table. The turn itself is
    // played by the render that comes back with prompt.flipped — flipping it here as well made the
    // card snap back to its back for a frame before the server state replaced it.
    if ($('ackFlip')) $('ackFlip').onclick = () => {
        const c = $('ackFlip');
        if (!c || !c.classList.contains('down')) return;   // already turned / being turned
        c.classList.remove('down'); c.style.cursor = 'progress';
        app.ackFlipSent = true;
        net.send({ t: 'flip' });
    };
    const ok = $('cardsOk'); if (ok) ok.onclick = () => act([...app.selectedCards]);
    // A scan card is held to check it: a quick tap does nothing, letting go early resets the
    // fill. Progress is paced by requestAnimationFrame (the fill height is set per frame), and
    // in the very frame the 0.3 s completes the tile itself is swapped to its verdict — no
    // timer callback, no re-render, no round trip before the table sees the result. The flip
    // is still sent to the server right after, for state. Pointer, touch and Space/Enter
    // (card focused) all hold the same way; any face-down card may be checked, in any order.
    for (const fh of el.querySelectorAll('.final-scan-card.actionable')) {
        const idx = Number(fh.dataset.scanIdx);
        let raf = null, t0 = 0, done = false;
        const fillEl = fh.querySelector('.final-scan-holdfill');
        const holdComplete = () => {
            done = true; raf = null;
            const prNow = (app.view && app.view.prompt) || {};
            // A synthetic fallback tile (no server pile behind it) has no verdict to paint:
            // just send the plain flip and let the server's next view show the card.
            const verdict = fh.dataset.synthetic ? null : (Array.isArray(prNow.scanAll) ? prNow.scanAll[idx] : null);
            if (!verdict) { Snd.play('flip'); act('flip'); return; }
            fh.classList.remove('facedown', 'actionable');
            fh.classList.add(verdict.infected ? 'bad' : 'ok');
            fh.removeAttribute('tabindex'); fh.removeAttribute('role');
            fh.removeAttribute('aria-label'); fh.removeAttribute('title'); fh.removeAttribute('data-scan-idx');
            if (fillEl) fillEl.remove();
            const mark = document.createElement('span');
            mark.className = 'final-scan-mark'; mark.setAttribute('aria-hidden', 'true');
            mark.textContent = verdict.infected ? '✓' : '✗';   // tick = infected, cross = clean
            fh.appendChild(mark);
            if (!app.scanTurned || app.scanTurned.pid !== prNow.id) app.scanTurned = { pid: prNow.id, idx: {} };
            app.scanTurned.idx[idx] = true;
            app.scanSoundPlayedFor = verdict.id;
            Snd.play(verdict.infected ? 'scanBad' : 'scanOk');
            act({ flip: 'flip', card: verdict.id });
        };
        const holdStep = () => {
            const t = (performance.now() - t0) / 300;
            if (t >= 1) { holdComplete(); return; }
            if (fillEl) fillEl.style.height = (t * 100).toFixed(1) + '%';
            raf = requestAnimationFrame(holdStep);
        };
        const holdStart = e => {
            if (done || raf !== null) return;
            e.preventDefault();
            Snd.play('click');
            t0 = performance.now();
            raf = requestAnimationFrame(holdStep);
        };
        const holdStop = () => {
            const wasHolding = raf !== null;
            if (raf !== null) { cancelAnimationFrame(raf); raf = null; }
            if (fillEl) fillEl.style.height = '0';
            if (wasHolding && !done) Snd.play('click');
        };
        fh.addEventListener('pointerdown', holdStart);
        fh.addEventListener('pointerup', holdStop);
        fh.addEventListener('pointerleave', holdStop);
        fh.addEventListener('pointercancel', holdStop);
        fh.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) holdStart(e); });
        fh.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') holdStop(); });
        fh.addEventListener('click', e => e.preventDefault());
        fh.addEventListener('contextmenu', e => e.preventDefault());
    }
}

/** A single soft yellow glow around the screen edges — the "the die said something happened" beat
 *  between the die landing and the token request. Fires once, then removes itself. */
function flashEdges(result) {
    const layer = $('fxLayer') || document.body;
    const el = document.createElement('div');
    el.className = 'edgeflash' + (result === 'danger' ? ' danger' : result === 'safe' ? ' safe' : '');
    layer.appendChild(el);
    setTimeout(() => el.remove(), 900);
}

/** The last bag token: the result, the reason and what it means. */
function renderBagStrip() {
    const el = $('bagStrip'); const v = app.view; const b = v && v.bagLast;
    if (!b) { el.classList.add('hidden'); return; }
    if (app.bagShown === b.n) return;
    app.bagShown = b.n;
    const who = b.by != null && v.players[b.by] ? v.players[b.by].name : '';
    const face = v.butcherAwake === undefined ? ''
        : '<div class="bt-face">Планшет развития: ' + (v.butcherAwake ? 'МЯСНИК ПРОБУЖДЁН' : 'МЯСНИК СПИТ') + '</div>';
    // A token that has a drawn icon shows the drawing; the rest keep their picture character.
    const glyph = bagTokenGlyph(b.token);
    el.innerHTML = '<span class="bt-ico">' + (glyph ? ic(glyph) : bagTokenIcon(b.token)) + '</span>' +
        '<div><div class="bt-name">' + esc(bagTokenLabel(b.token)) + (who ? ' · ' + esc(who) : '') + '</div>' +
        face +
        '<div class="bt-why">' + esc(b.reason || '—') + '</div>' +
        '<div class="bt-effect">' + esc(b.effect || b.meaning || '') + '</div></div>' +
        '<button class="bt-close" title="Скрыть">✕</button>';
    el.classList.remove('hidden');
    el.querySelector('.bt-close').onclick = () => el.classList.add('hidden');
    clearTimeout(app.bagTimer);
    app.bagTimer = setTimeout(() => el.classList.add('hidden'), 18000);
}

/** Contextual key hints at the bottom of the screen. */
function renderHint() {
    const v = app.view; if (!v) return;
    // Three hints only: the two things a player does with the mouse and the keyboard, and Alt.
    const hints = ['<b>ЛКМ</b> по комнате — идти, по чужому — атака', '<b>ALT</b> режим отображения', '<b>C</b> персонаж'];
    // The build stamp sits at the end of the hint bar: one glance settles "are you looking at the
    // scene I just changed?" without opening the console.
    const stamp = window.__BUILD ? '<span class="buildtag" title="Версия сборки">сб. ' + window.__BUILD.slice(0, 6) + '</span>' : '';
    $('hintBar').innerHTML = hints.map(h => '<span>' + h + '</span>').join('<span>·</span>') + (stamp ? '<span>·</span>' + stamp : '');
}
function playerName(id) { const v = app.view; return v && v.players[id] ? v.players[id].name : ''; }
function act(answer) { const pr = app.view && app.view.prompt; if (!pr) return; net.send({ t: 'act', promptId: pr.id, answer }); }

/** Hover popups on the deck piles: my discard pile lists its cards, my deck shows the count. */
function renderPilePopups(v) {
    const me = v.players.find(p => p.id === app.me); if (!me) return;
    // One pile for deck + discard: the popup spells the three counts out and lists the discard.
    const own = document.querySelector('.pile[data-pile="own"]');
    if (own) {
        const pop = document.createElement('div'); pop.className = 'ppop';
        const disc = (me.discard || []).map(c => { const d = describeCard(c); return '<div class="' + (d.contam ? 'contam' : '') + '">' + esc(d.name) + '</div>'; }).join('');
        pop.innerHTML = '<h5>Моя колода · ' + me.deckCount + '</h5><div>В руке: ' + (me.hand ? me.hand.length : '?') +
            '</div><div>В сбросе: ' + (me.discard ? me.discard.length : '?') + '</div>' + disc;
        own.appendChild(pop);
    }
    const feats = document.querySelector('.pile[data-pile="feats"]');
    if (feats) {
        const pool = v.feats || [];
        const pop = document.createElement('div'); pop.className = 'ppop';
        pop.innerHTML = '<h5>Подвиги · ' + pool.length + '</h5>' + (pool.length ? pool.map(k => '<div>' + esc(FEATS[k] ? FEATS[k].name : k) + '</div>').join('') : '<div>пусто</div>');
        feats.appendChild(pop);
    }
}

/** Top-bar track: round/phase text, 15 time cells (blue from 8 down) and the 6-cell self-destruct track. */
function renderTrack(v) {
    let h = '<div class="tphase">Раунд ' + v.round + '<b>' + esc(PHASES[v.phase] || v.phase) + '</b></div><div class="trk time">';
    for (let i = 15; i >= 1; i--) h += '<div class="cell' + (i <= 8 ? ' blue' : '') + (i > v.time ? ' done' : '') + (i === v.time ? ' cur' : '') + '" title="Время: ' + i + '">' + i + '</div>';
    h += '</div>';
    if (v.selfDestruct > 0) {
        h += '<div class="trk sd" title="Самоуничтожение: ' + v.selfDestruct + '/6">';
        for (let i = 1; i <= 6; i++) h += '<div class="cell' + (i >= 4 ? ' y' : '') + (i < v.selfDestruct ? ' done' : '') + (i === v.selfDestruct ? ' cur' : '') + '">' + (i >= 4 ? '!' : i) + '</div>';
        h += '</div>';
    }
    $('track').innerHTML = h;
}

function renderHand() {
    const v = app.view; const me = v.players.find(p => p.id === app.me);
    const el = $('hand');
    if (!me || !me.hand) { el.innerHTML = ''; return; }
    const pr = v.prompt; const mine = pr && !pr.waiting && pr.player === app.me;
    const menu = mine && pr.kind === 'turn' ? Object.fromEntries(pr.cards.map(c => [c.id, c])) : null;
    const picking = mine && pr.kind === 'cards' ? new Set(pr.cards) : null;
    if (!me.hand.length) {
        // Empty hand: the fan disappears and the only thing left to do at that spot is pass (the
        // printed rule — «Спасовать» — is also the way to draw a new hand). The button keeps the
        // hand's anchor so the table does not lose the familiar place; outside your turn it is
        // shown disabled with the reason, instead of the space standing empty.
        const pass = menuActionOf(mine ? pr : null, 'pass');
        const enabled = !!(pass && pass.enabled);
        el.innerHTML = '<button id="handPass" class="hand-pass' + (enabled ? '' : ' off') + '"' + (enabled ? '' : ' disabled') +
            ' title="' + esc(pass ? (pass.reason || 'Закончить ход и взять новую руку') : 'Не ваш ход') + '">' +
            '<span class="hp-name">Спасовать</span><span class="hp-sub">' + esc(enabled ? 'закончить ход' : (pass && pass.reason ? pass.reason : 'Не ваш ход')) + '</span></button>';
        const passBtn = $('handPass');
        if (passBtn) passBtn.onclick = () => { if (enabled) act({ action: 'pass' }); };
        return;
    }
    // Every card in the hand carries the engine's own answer, whether or not the turn menu is up: a
    // card that cannot be played is dimmed with the printed reason printed on it, and clicking it says
    // the same sentence instead of doing nothing. The old fan went quiet outside the menu, so a card
    // simply swallowed the click and the table had to guess what the rules were waiting for.
    const fallback = pr && pr.player !== app.me ? 'Сейчас не ваш ход'
        : pr && pr.waiting ? 'Сначала ответьте на вопрос'
        : pr && pr.kind !== 'turn' ? 'Сначала закончите текущее действие'
        : 'Сейчас не ваш ход';
    const infoFor = id => (menu && menu[id]) || (picking
        ? { enabled: picking.has(id), reason: picking.has(id) ? '' : 'Эту карту сейчас не выбрать' }
        : { enabled: false, reason: fallback });
    el.innerHTML = me.hand.map(c => cardHtml(c, infoFor(c), app.selectedCards.has(c))).join('');
    const cards = [...el.querySelectorAll('.card')], mid = (cards.length - 1) / 2;
    cards.forEach((cel, i) => { const k = i - mid; cel.style.setProperty('--fan', (k * 4) + 'deg'); cel.style.setProperty('--lift', (Math.abs(k) * 6) + 'px'); });
    for (const cel of el.querySelectorAll('.card')) cel.onclick = () => {
        const id = cel.dataset.card;
        if (menu && menu[id] && menu[id].enabled) { if (tableFx) tableFx.cardOrigin = { id, rect: cel.getBoundingClientRect() }; act({ action: 'card', cardId: id }); }
        else if (menu && menu[id]) { warnCentre(menu[id].reason || 'Эту карту сейчас нельзя разыграть', 'Карта недоступна'); }
        else if (!picking) { warnCentre(infoFor(id).reason, 'Карта недоступна'); }
        else if (picking && picking.has(id)) {
            if (app.selectedCards.has(id)) app.selectedCards.delete(id); else if (app.selectedCards.size < pr.max) app.selectedCards.add(id);
            for (const c2 of el.querySelectorAll('.card')) c2.classList.toggle('selected', app.selectedCards.has(c2.dataset.card));
            const ok = $('cardsOk'); if (ok) ok.disabled = app.selectedCards.size < pr.min || app.selectedCards.size > pr.max;
        } else { warnCentre('Эту карту сейчас не выбрать', 'Карта недоступна'); }
    };
}

// ---------------------------------------------------------------------------------------------
// Room hover / click
// ---------------------------------------------------------------------------------------------
/** The tile a room turned out to be, or a fixed one for the rooms whose kind is printed on the slot. */
function roomTileOf(v, id) {
    const rs = v.roomState[id], r = v.ship.rooms[id];
    if (!rs || !r) return null;
    return rs.tile || (r.kind === 'cockpit' ? 'cockpit' : r.kind === 'hibernatorium' ? 'hibernatorium' : r.kind === 'engine' ? 'engine' : null);
}
/** What a Search can find here, worded by the ruleset: Redux prints one item icon per card, the
 *  original game prints ONE colour per Room (the colour of its name band) and a Search counter. */
/** Colour of a room's name band: one dot and one word. The old line repeated the colour twice
 *  ("Комната жёлтая: 0 жёлтая"), so only the dot and the word are printed now. */
// White is a drawn dot: the emoji white circle renders grey on most fonts and reads as a hole.
const ROOM_COLOUR_DOT = { red: '🔴', yellow: '🟡', green: '🟢', white: '<span class="cdot"></span>', dark: '⚫' };
const ROOM_COLOUR_WORD = { red: 'красная', yellow: 'жёлтая', green: 'зелёная', white: 'белая', dark: 'тёмная' };
function roomSearchLine(tile, v, rs) {
    if (v.rules === 'original') {
        const info = ORIGINAL_ROOM_INFO[tile];
        const decks = searchDecks(tile, 'original');
        if (!info || !decks.length) return '<div class="dim">Поиск невозможен</div>';
        const dot = ROOM_COLOUR_DOT[info.color] || '';
        const colour = ROOM_COLOUR_WORD[info.color] || info.color;
        const left = typeof rs.itemsLeft === 'number' ? ' · предметов: ' + rs.itemsLeft : '';
        return '<div class="dim">' + (dot ? dot + ' ' : '') + esc(colour) + esc(left) + '</div>';
    }
    const items = ROOM_TILES[tile].items;
    return '<div class="dim">Предметы: ' + (items.map(c => ({ green: '🟢', red: '🔴', yellow: '🟡' })[c]).join('') || '—') + '</div>';
}
function onRoomHover(id, x, y) {
    const el = $('roomInfo');
    if (!id || !app.view) { el.classList.add('hidden'); return; }
    const v = app.view; const r = v.ship.rooms[id]; const rs = v.roomState[id];
    const me = v.players.find(p => p.id === app.me);
    const tile = rs.tile || (r.kind === 'cockpit' ? 'cockpit' : r.kind === 'hibernatorium' ? 'hibernatorium' : r.kind === 'engine' ? 'engine' : null);
    let html = '<b>' + esc(roomLabel(id)) + '</b>';
    if (tile) html += '<div>' + esc(roomActionText(tile, v.enemySet)) + '</div>' + roomSearchLine(tile, v, rs) + (ROOM_TILES[tile].computer ? '<div class="dim">💻 компьютер</div>' : '');
    else if (me && me.knownTiles && me.knownTiles[id]) html += '<div class="dim">Вам известно: ' + esc(tileName(me.knownTiles[id], v.rules)) + '</div>';
    else html += '<div class="dim">??? — не разведана</div>';
    const flags = [];
    // Spores and mycelium are drawn, not typed: the green dot read as a green Room, and the mushroom
    // as the Deathcap figure.
    if (rs.chySpore) flags.push(ic('spore') + ' споры');
    if (rs.chyGerm) flags.push(ic('outgrowth') + ' нарост: ' + (rs.chyGerm.color === 'green' ? 'зелёный' : 'фиолетовый') + ', ур. ' + rs.chyGerm.level);
    if (rs.chyMycelium) flags.push(ic('mycelium') + ' мицелий');
    if (rs.fire) flags.push('🔥 огонь'); if (rs.malfunction) flags.push('⚠ поломка'); if (r.tech) flags.push('🕳 тех. вход');
    const turret = v.rules === 'original' && (v.turrets || []).find(t => !t.destroyed && t.room === id);
    // The turret is drawn, not typed: the pistol emoji read as a toy gun in a character's hand, and a
    // turret is a gun bolted to the deck.
    if (turret) flags.push(ic('turret') + ' турель' + (turret.status ? ' · ' + ({ inactive: 'неактивна', all: 'цель: все', intruders: 'цель: пришельцы' }[turret.status] || '') : ' · статус скрыт'));
    const intr = Object.values(v.intruders).filter(i => i.room === id);
    if (intr.length) flags.push('👾 ' + intr.map(i => INTRUDER_NAMES[i.type] + (i.hits ? '(' + i.hits + ')' : '')).join(', '));
    const objs = rs.objects.map(o => ({ corpse: 'труп', charCorpse: 'труп персонажа', carcass: 'туша', egg: 'яйцо' })[o.type]);
    if (objs.length) flags.push('📦 ' + objs.join(', '));
    if (tile === 'nest') flags.push('🥚 яиц: ' + v.nestEggs);
    const ppl = v.players.filter(p => p.room === id && (p.status === 'active' || p.status === 'hibernating') && !p.pod).map(p => p.name);
    if (ppl.length) flags.push('🧑 ' + ppl.join(', '));
    // Escape pods of this section: how many there are, whether they are open and who sits inside.
    if (tile === 'evacA' || tile === 'evacB') {
        const sec = tile === 'evacA' ? 'A' : 'B';
        const pods = (v.pods || []).filter(p => p.section === sec);
        if (pods.length) html += '<div>🚀 ' + pods.map(p => '№' + p.num + ' — ' + (p.launched ? 'уже улетела' : p.removed ? 'разрушена'
            : (p.locked ? 'заперта' : 'открыта') + (p.occupants.length ? ', занято ' + p.occupants.length + '/2' : ''))).join(' · ') + '</div>';
    }
    if (flags.length) html += '<div>' + flags.join(' · ') + '</div>';
    // The green things on the deck, in words: the room hover is the one place a player sees the moss
    // and the growth without knowing what they are, so it says what each mark is and what loses the
    // ship — and nothing else (no rules tour, no numbers that the topbar already counts).
    const chyNotes = [];
    if (rs.chyGerm) chyNotes.push('Нарост — колония хитридов в отсеке: из неё выходят отростки.');
    if (rs.chyMycelium) chyNotes.push('Мицелий — отсек уже захвачен: когда мицелий некуда положить, корабль потерян.');
    if (chyNotes.length) html += '<div class="dim">' + chyNotes.join(' ') + '</div>';
    html += '<div class="dim">Выходы: ' + r.exits.map(e => (e.nums || [e.num]).join('/') + '→' + e.to + (v.ship.corridors[e.corridor].door === 'closed' ? ' 🚪' : v.ship.corridors[e.corridor].door === 'destroyed' ? ' 💥' : '') + (v.ship.corridors[e.corridor].noise ? ' 🔊' : '')).join(', ') + '</div>';
    el.innerHTML = html; el.classList.remove('hidden');
    el.style.left = Math.min(window.innerWidth - 300, x + 16) + 'px'; el.style.top = Math.min(window.innerHeight - 160, y + 16) + 'px';
}
// ---------------------------------------------------------------------------------------------
// Click-to-act on the board: a room asks "walk or sneak?", an intruder asks "with what?", a heavy
// object asks "which hand?". The questions are plain client-side popups anchored above the mesh,
// so clicking anywhere else (or moving the camera) cancels them before anything is sent.
// ---------------------------------------------------------------------------------------------
function turnMenuPrompt() {
    const pr = app.view && app.view.prompt;
    return pr && pr.kind === 'turn' && pr.player === app.me && !pr.waiting ? pr : null;
}
function menuActionOf(pr, id) { return ((pr && pr.actions) || []).find(a => a.id === id) || null; }
function myChar() { const v = app.view; return v ? v.players.find(p => p.id === app.me) : null; }
function myFirable() {
    const me = myChar(); if (!me) return [];
    const belt = me.armor && ITEMS[me.armor.item] && ITEMS[me.armor.item].ammoMax ? (me.armor.ammo || 0) : 0;
    return (me.items || []).filter(i => { const d = ITEMS[i.item]; return d && d.weapon && !i.broken && (d.weapon.noAmmo || i.ammo > 0 || belt > 0); });
}
const HEAVY_NAMES_UI = { corpse: 'Человеческий труп', charCorpse: 'Труп персонажа', carcass: 'Туша чужого', egg: 'Яйцо чужого' };

function openWorldPop(title, sub, buttons, anchor) {
    const el = $('worldPop');
    const pr = app.view && app.view.prompt;
    app.wp = { prId: pr ? pr.id : null };
    el.innerHTML = '<button class="wp-close" title="Отмена (Esc)">✕</button><h5>' + esc(title) + '</h5>' +
        (sub ? '<div class="wp-sub">' + esc(sub) + '</div>' : '') +
        '<div class="wp-btns">' + buttons.map((b, i) => '<button class="wp-btn" data-wp="' + i + '"' + (b.disabled ? ' disabled' : '') + '>' +
            (b.art ? '<span class="art" style="background-image:url(' + b.art + ')"></span>' : '') +
            '<span>' + esc(b.label) + (b.sub ? '<small>' + esc(b.sub) + '</small>' : '') + (b.disabled && b.reason ? '<small style="color:#e0917a">' + esc(b.reason) + '</small>' : '') + '</span></button>').join('') + '</div>';
    el.classList.remove('down', 'hidden');
    drawIcons(el);
    const w = el.offsetWidth, h = el.offsetHeight;
    let x = anchor ? anchor.x - w / 2 : window.innerWidth / 2;
    let y = anchor ? anchor.y - h - 18 : 90;
    if (y < 54) { y = anchor ? anchor.y + 18 : 54; el.classList.add('down'); }
    x = Math.max(8, Math.min(window.innerWidth - w - 8, x));
    y = Math.max(54, Math.min(window.innerHeight - h - 8, y));
    el.style.left = x + 'px'; el.style.top = y + 'px';
    for (const btn of el.querySelectorAll('.wp-btn')) btn.onclick = () => { const b = buttons[Number(btn.dataset.wp)]; closeWorldPop(); if (b && !b.disabled && b.do) b.do(); };
    el.querySelector('.wp-close').onclick = () => closeWorldPop();
    Snd.play('click');
}
function closeWorldPop() {
    const el = $('worldPop');
    if (!el || el.classList.contains('hidden')) { app.wp = null; return false; }
    el.classList.add('hidden');
    app.wp = null;
    return true;
}

function onRoomClick(id) {
    const v = app.view; if (!v) return;
    const pr = v.prompt;
    // The engine itself is asking "where to?" — answer it.
    if (pr && pr.kind === 'room' && !pr.waiting && pr.player === app.me && (pr.rooms || []).includes(id)) { act(id); return; }
    const me = myChar();
    const menu = turnMenuPrompt();
    if (!me) { scene.focusRoom(id); return; }
    // My own room: the one action that belongs to it, with what it does — a list, so a stray click
    // on the floor is confirmed by a second, deliberate press. The list opens even out of turn: the
    // single button then explains why it cannot be pressed, which is less puzzling than nothing.
    if (id === me.room) {
        const tile = roomTileOf(v, id), def = tile ? ROOM_TILES[tile] : null;
        const a = menuActionOf(menu, 'room');
        openWorldPop(roomLabel(id), def ? tileName(tile, v.rules) : 'Комната ещё не исследована', [{
            label: 'Действие комнаты:', sub: def ? roomActionText(tile, v.enemySet) : 'Сначала разведайте комнату',
            disabled: !a || !a.enabled, reason: a ? a.reason : 'Не ваш ход',
            do: () => act({ action: 'room' }),
        }], scene.screenOf('room', id));
        return;
    }
    if (!menu) { scene.focusRoom(id); return; }
    // Keep neighbour selection consistent with the action list; the engine filters destinations
    // behind closed doors when it builds the actual movement prompt.
    const exit = (v.ship.rooms[me.room].exits || []).find(e => e.to === id);
    if (!exit) { scene.focusRoom(id); return; }   // not a neighbour: just look at it
    const mv = menuActionOf(menu, 'move'), cw = menuActionOf(menu, 'careful');
    openWorldPop('Идём в ' + roomLabel(id), 'Выберите, как идти', [
        { label: 'Идти', sub: mv ? (mv.cost ? mv.cost + ' карт(ы) · шум по броску' : '') : '', disabled: !mv || !mv.enabled, reason: mv && mv.reason, do: () => act({ action: 'move', dest: id }) },
        { label: 'Красться (осторожно)', sub: cw ? (cw.cost ? cw.cost + ' карт(ы) · выбрать коридор' : '') : '', disabled: !cw || !cw.enabled, reason: cw && cw.reason, do: () => act({ action: 'careful', dest: id }) },
    ], scene.screenOf('room', id));
}

/**
 * A click on a figure on the board. Someone else: the one action that touches another character.
 * Myself: passing and every item I carry, so a mis-click on my own figure costs nothing and the
 * press that follows is the confirmation of what I meant to do.
 */
function onPlayerClick(pid, px, py) {
    const v = app.view; if (!v) return;
    const me = myChar(), menu = turnMenuPrompt();
    const other = v.players.find(p => p.id === pid);
    if (!other) return;
    const anchor = scene.screenOf('char', pid) || (px ? { x: px, y: py } : null);
    if (pid === app.me && me) {
        const buttons = [];
        const pass = menuActionOf(menu, 'pass');
        buttons.push({ label: 'Спасовать', sub: 'закончить ход', disabled: !pass || !pass.enabled,
            reason: pass ? pass.reason : 'Не ваш ход', do: () => act({ action: 'pass' }) });
        const offered = new Map(((menu && menu.items) || []).map(i => [i.uid, i]));
        for (const inst of (me.items || [])) {
            const m = offered.get(inst.uid);
            buttons.push({
                label: itemLabel(inst) + (m && m.cost ? ' · ' + m.cost + ' 🂠' : ''),
                art: itemArt(inst.item),
                sub: m && m.cost ? 'применить (' + m.cost + ' карт)' : 'в инвентаре',
                disabled: !m || !m.enabled,
                reason: m ? m.reason : 'Не ваш ход',
                do: () => act({ action: 'item', itemId: inst.uid }),
            });
        }
        openWorldPop(me.name + (me.charName ? ' — ' + me.charName : ''), 'Выберите действие', buttons, anchor);
        return;
    }
    if (!me) { scene.focusRoom(other.room); return; }
    const a = menuActionOf(menu, 'trade');
    openWorldPop(other.name + (other.charName ? ' — ' + other.charName : ''), 'Передать предмет', [{
        label: 'Передать предмет', sub: a && a.cost ? a.cost + ' карт(ы)' : 'другому персонажу в комнате',
        disabled: !a || !a.enabled, reason: a ? a.reason : 'Не ваш ход', do: () => act({ action: 'trade' }),
    }], anchor);
}

/**
 * A click on the console of a room with a Computer: the three actions of the face-up Computer card,
 * offered where the player pointed, exactly like a click on a neighbouring room offers the ways to
 * walk there. The engine still has the last word — a blocked action is refused with its reason and
 * the usual list opens, and every option that costs a card asks for that card next.
 */
function onComputerClick(roomId, px, py) {
    const v = app.view; if (!v) return;
    const pr = v.prompt;
    // The engine is asking "where to?" — the console is inside that room, so answer it.
    if (pr && pr.kind === 'room' && !pr.waiting && pr.player === app.me && (pr.rooms || []).includes(roomId)) { act(roomId); return; }
    const me = myChar(), menu = turnMenuPrompt();
    if (!menu || !me || me.room !== roomId) { scene.focusRoom(roomId); return; }
    const a = menuActionOf(menu, 'computer');
    if (!a) { notice('В этой комнате нет компьютера.', 'info'); return; }
    if (!a.enabled) { notice(a.reason || 'Компьютер сейчас недоступен.', 'info'); return; }
    const card = v.computerCard, def = card ? COMPUTER_CARDS[card] : null;
    const opts = def && def.options ? Object.entries(def.options) : [];
    if (!opts.length) { act({ action: 'computer' }); return; }   // Lockdown: it resolves at once
    openWorldPop('Выберите компьютерное действие:', 'Компьютер — «' + def.name + '»', opts.map(([id, text]) => ({
        label: text,
        do: () => act({ action: 'computer', pick: id }),
    })), scene.screenOf('cpu', roomId) || { x: px, y: py });
}

/** The rules text of a weapon without «Дальнобойное оружие, N патронов.» — that part is already
 *  in the button line (name, ammo), and the rest is exactly "what the weapon does". */
function weaponEffect(d) {
    let t = String((d && d.text) || '');
    // The first sentence of a printed weapon card is its type and its magazine: «Дальнобойное оружие,
    // 5 патронов.» or «Энергооружие, БОЕЗАПАС: 3.». Both are already on the button's own line
    // («патронов 3») and energy is what these guns normally are, so repeating them made the row read
    // «патронов 3 · Энергооружие, БОЕЗАПАС: 3» — the same number twice and a word that says nothing.
    // No \b here: JavaScript's word boundary is ASCII, so after a Cyrillic word it never matches.
    t = t.replace(/^(Дальнобойное оружие|Энергооружие|Оружие ближнего боя|Броня)[^.]*\.\s*/i, '');
    t = t.replace(/(^|\s)БОЕЗАПАС:\s*\d+\.?/gi, ' ');
    return t.replace(/\s{2,}/g, ' ').replace(/\s+,/g, ',').trim();
}

function onIntruderClick(uid, roomId, x, y) {
    const v = app.view; if (!v) return;
    const it = v.intruders[uid];
    const menu = turnMenuPrompt();
    const me = myChar();
    if (!it) return;
    if (!menu || !me) { scene.focusRoom(it.room || roomId); return; }
    const inRoom = it.room === me.room;
    const adjacent = (v.ship.rooms[me.room].exits || []).some(e => e.to === it.room);
    const shoot = menuActionOf(menu, 'shoot'), melee = menuActionOf(menu, 'melee');
    const weapons = myFirable().filter(w => inRoom || (adjacent && ITEMS[w.item].weapon.sniper));
    const buttons = [];
    for (const w of weapons) {
        const d = ITEMS[w.item];
        const bits = ['выстрел', d.weapon.noAmmo ? 'без патронов' : 'патронов ' + w.ammo];
        if (d.weapon.sniper && !inRoom) bits.push('снайперский');
        // What the weapon actually does, not just its name and ammo: the printed rules text minus
        // the «Дальнобойное оружие, N патронов.» preamble that repeats the ammo we already show.
        const eff = weaponEffect(d);
        buttons.push({ label: d.name, sub: bits.join(' · ') + (eff ? ' · ' + eff : ''),
            art: itemArt(w.item), disabled: !shoot || !shoot.enabled, reason: shoot && shoot.reason,
            do: () => act({ action: 'shoot', weapon: w.uid, target: uid }) });
    }
    if (inRoom) buttons.push({ label: 'Ближний бой', sub: '1 карта · заражение и ответная атака', disabled: !melee || !melee.enabled, reason: melee && melee.reason, do: () => act({ action: 'melee', target: uid }) });
    if (!buttons.length) buttons.push({ label: 'Отсюда не достать', sub: 'Нужно быть в комнате с чужим (или иметь снайперскую винтовку)', disabled: true });
    openWorldPop(INTRUDER_NAMES[it.type] + ((it.displayHits ?? it.hits) ? ' ✚' + (it.displayHits ?? it.hits) : ''), 'Комната: ' + roomLabel(it.room) + (inRoom ? '' : ' — не ваша комната'), buttons, scene.screenOf('intr', uid) || { x: x, y: y });
}

function onObjectClick(roomId, index, x, y) {
    const v = app.view; if (!v) return;
    const me = myChar(); const menu = turnMenuPrompt();
    const rs = v.roomState[roomId]; if (!rs) return;
    const o = (rs.objects || [])[index]; if (!o) return;
    if (!menu || !me || me.room !== roomId) { scene.focusRoom(roomId); return; }
    const pickup = menuActionOf(menu, 'pickup');
    const slots = (me.handSlots && me.handSlots.length ? me.handSlots : [{ kind: 'empty' }, { kind: 'empty' }]);
    const buttons = slots.map((s, k) => {
        const name = slots.length > 1 ? 'Слот ' + (k + 1) : 'Рука';
        // The second slot of a two-handed weapon has no reference of its own: dropping the weapon
        // itself is what frees the place for the object.
        const real = s.kind === 'filler' ? (slots.find(x => x.kind === 'item' && x.two) || {}).ref || null : s.ref;
        if (s.kind === 'empty') return { label: name + ': пусто', sub: 'Положить «' + (HEAVY_NAMES_UI[o.type] || 'объект') + '»', disabled: !pickup || !pickup.enabled, reason: pickup && pickup.reason, do: () => act({ action: 'pickup', object: index, free: null }) };
        return { label: name + ': ' + s.name, sub: 'Выбросить «' + s.name + '» и взять объект',
            art: real ? itemArt(String(real).slice(5)) : null,
            disabled: !pickup || !pickup.enabled, reason: pickup && pickup.reason, do: () => act({ action: 'pickup', object: index, free: real }) };
    });
    openWorldPop('Взять: ' + (HEAVY_NAMES_UI[o.type] || 'объект'), 'Куда положить? Выброс из слота бесплатный.', buttons, scene.screenOf('room', roomId) || { x: x, y: y });
}

// ---------------------------------------------------------------------------------------------
// Centred item chooser
// ---------------------------------------------------------------------------------------------
function openItemPicker(pr, options) {
    app.itemPickMin = false;
    app.itemPick = { pr: pr.id, count: options.filter(o => o.item).length || options.length, art: options.some(o => o.art) };
    $('ipTitle').textContent = pr.title || 'Выбор предмета';
    // When the choice is about things I already carry, the backpack is a valid (and prettier) way in.
    const inBag = itemPickMap(pr, myChar()).size;
    $('ipMin').textContent = '✕ Свернуть';
    let invBtn = $('ipInv');
    if (inBag) {
        if (!invBtn) { invBtn = document.createElement('button'); invBtn.id = 'ipInv'; invBtn.className = 'btn small'; $('ipMin').before(invBtn); }
        invBtn.textContent = '🎒 Из инвентаря';
        invBtn.onclick = () => openSheet();
    } else if (invBtn) invBtn.remove();
    $('ipBody').innerHTML = options.map(o => {
        const art = o.item ? itemArt(o.item) : (o.art ? 'art/' + o.art + '.jpg' : null);
        const isCard = !o.item && !!o.art;
        const d = o.item ? ITEMS[o.item] : null;
        let weightTag = '';
        if (d || o.kind || o.weight) {
            const isHeavy = (d && d.kind === 'heavy') || o.kind === 'heavy' || o.weight === 'Тяжёлый';
            const isArmor = (d && d.kind === 'armor') || o.kind === 'armor' || o.weight === 'Броня';
            weightTag = isHeavy
                ? '<span class="tag heavy">📦 Тяжёлый</span>'
                : isArmor
                    ? '<span class="tag armor">🛡️ Броня</span>'
                    : '<span class="tag light">🔹 Лёгкий</span>';
        }
        const deckCls = d && d.deck ? d.deck : '';
        const deckTag = o.tag ? '<span class="tag ' + deckCls + '">' + esc(o.tag) + '</span>' : '';
        const halves = isCard
            ? (o.redux
                ? '<div class="ip-halves"><span class="inf">МУТАЦИЯ</span><small>' + esc(o.infected || '') + '</small></div>'
                : '<div class="ip-halves"><span class="inf">ЗАРАЖЁН</span><small>' + esc(o.infected || '') + '</small>' +
                  '<span class="clean">НЕ ЗАРАЖЁН</span><small>' + esc(o.clean || '') + '</small></div>')
            : '';
        return '<button class="ip-card' + (o.item || isCard ? '' : ' plain') + '" data-opt="' + esc(o.id) + '">' +
            (o.item || isCard ? (art ? '<div class="ip-art" style="background-image:url(' + art + ')"></div>' : '<div class="ip-noart">📦</div>') : '') +
            '<b>' + esc(o.label) + '</b>' + halves + (o.desc ? '<small>' + esc(o.desc) + '</small>' : '') +
            (o.item ? '<div class="tags">' + deckTag + weightTag + '</div>' : (o.tag ? '<span class="tag">' + esc(o.tag) + '</span>' : '')) +
            '</button>';
    }).join('');
    for (const b of $('ipBody').querySelectorAll('[data-opt]')) b.onclick = () => { const ans = b.dataset.opt; closeItemPicker(); act(ans); };
    drawIcons($('itemPick'));
    if (!app.itemPickMin) { $('itemPick').classList.remove('hidden'); $('ipRestore').classList.add('hidden'); }
}
function closeItemPicker() {
    $('itemPick').classList.add('hidden');
    $('ipRestore').classList.add('hidden');
    app.itemPick = null; app.itemPickMin = false;
}
function minimizeItemPicker() {
    if (!app.itemPick) return;
    app.itemPickMin = true;
    $('itemPick').classList.add('hidden');
    $('ipRestore').textContent = '🃏 ' + (app.itemPick.art ? 'Выбор карты' : 'Выбор предмета') + ' (' + app.itemPick.count + ')';
    $('ipRestore').classList.remove('hidden');
}

// ---------------------------------------------------------------------------------------------
// End of game
// ---------------------------------------------------------------------------------------------
function renderEnd() {
    const r = app.view.result;
    const winners = r.results.filter(x => x.win).length;
    const rows = [...r.results].sort((a, b) => Number(b.win) - Number(a.win));
    $('endBody').innerHTML =
        '<div class="end-head' + (r.shipDestroyed ? ' wrecked' : '') + '">' +
        '<span class="end-head-ico">' + (r.shipDestroyed ? '💥' : '🚀') + '</span>' +
        '<div><b>' + (r.shipDestroyed ? 'Корабль уничтожен' : 'Корабль прибыл: ' + esc(DESTINATION_NAMES[r.destination] || r.destination)) + '</b>' +
        '<small>' + (winners ? '🏆 Целей выполнено: ' + winners + ' из ' + r.results.length : 'Никто не достиг своей цели') + '</small></div></div>' +
        rows.map(x => {
            const pl = app.view.players[x.player] || {};
            return '<div class="end-row ' + (x.win ? 'win' : 'lose') + '">' +
                '<span class="final-avatar end-avatar" style="background:' + esc(finalPlayerColor(pl)) + '">' +
                esc((pl.name || '?').trim().slice(0, 2).toUpperCase()) + '</span>' +
                '<span class="end-main"><b>' + esc(pl.name || ('#' + x.player)) + (pl.charName ? ' <small>· ' + esc(pl.charName) + '</small>' : '') + '</b>' +
                '<span class="end-obj">' + esc(x.objective) + '</span>' +
                '<small>' + esc(x.objectiveText) + ' · ' + esc(x.why) + '</small></span>' +
                '<span class="res ' + (x.win ? 'win' : 'lose') + '">' + (x.win ? '🏆 ПОБЕДА' : 'ПОРАЖЕНИЕ') + '</span></div>';
        }).join('');
    // The game is over: the host starts a new one. It goes back to the lobby, where the map, the seed
    // and the draft can be changed — nothing is locked in after a finished game.
    $('restartBtn').textContent = app.host ? '🔄 Новая игра' : 'Закрыть';
    $('restartBtn').disabled = false;
    $('restartHint').textContent = app.host
        ? 'Вернёт всех в лобби — там можно сменить карту, зерно и драфт персонажей.'
        : 'Новую игру начнёт ведущий.';
    $('endOverlay').classList.remove('hidden');
    drawIcons();
}

// ---------------------------------------------------------------------------------------------
// Misc UI
// ---------------------------------------------------------------------------------------------
for (const t of document.querySelectorAll('.pane-tabs .tab')) t.onclick = () => {
    for (const x of document.querySelectorAll('.pane-tabs .tab')) x.classList.toggle('active', x === t);
    for (const id of ['log', 'chat', 'history']) $(id).classList.toggle('hidden', id !== t.dataset.tab);
};
$('chatInput').onkeydown = e => { if (e.key === 'Enter' && $('chatInput').value.trim()) { net.send({ t: 'chat', text: $('chatInput').value.trim() }); $('chatInput').value = ''; } };
function addChat(m) { const d = document.createElement('div'); d.innerHTML = '<b>' + esc(m.from) + ':</b> ' + esc(m.text); $('chatLines').appendChild(d); $('chatLines').scrollTop = $('chatLines').scrollHeight; if ($('chat').classList.contains('hidden')) notice('💬 ' + m.from + ': ' + m.text); }
$('menuToggle').onclick = () => {
    app.promptCollapsed = !app.promptCollapsed;
    const pr = app.view && app.view.prompt;
    if (pr && pr.kind === 'turn') app.menuCollapsed = app.promptCollapsed;
    renderPrompt(); renderHand();
};
// Undo is one click and nothing else: the table asked for the confirmation window to go away.
$('undoBtn').onclick = () => net.send({ t: 'undo', steps: 1 });
// collapsible panels (players/objectives → left, log → right, decks → down); state is remembered
const PANES = { rt: ['rightToggle', '▶', '◀'], tb: ['tableToggle', '▼', '▲'] };
function syncPanes() {
    for (const [k, [id, open, closed]] of Object.entries(PANES)) { const c = document.body.classList.contains(k + '-collapsed'); $(id).textContent = c ? closed : open; }
    const tb = $('table'); $('tableToggle').style.bottom = document.body.classList.contains('tb-collapsed') ? '4px' : (14 + tb.offsetHeight) + 'px';
}
for (const [k, [id]] of Object.entries(PANES)) {
    if (localStorage.getItem('nemesis.pane.' + k) === '1') document.body.classList.add(k + '-collapsed');
    $(id).onclick = () => { const c = document.body.classList.toggle(k + '-collapsed'); localStorage.setItem('nemesis.pane.' + k, c ? '1' : '0'); syncPanes(); Snd.play('click'); };
}
syncPanes();
const muteBtn = $('muteBtn');
function syncMute() { muteBtn.textContent = Snd.isMuted() ? '🔇' : '🔊'; muteBtn.classList.toggle('off', Snd.isMuted()); }
syncMute();
muteBtn.onclick = () => { Snd.setMuted(!Snd.isMuted()); syncMute(); if (!Snd.isMuted()) Snd.play('click'); };
for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, () => Snd.unlock(), { capture: true });
/** Close the topmost modal overlay; returns true when something was closed. */
function closeOverlay() {
    const warn = $('sheetWarn');
    if (warn && !warn.classList.contains('hidden')) { warn.classList.add('hidden'); return true; }
    const comp = $('compAct');
    if (comp && !comp.classList.contains('hidden')) { comp.classList.add('hidden'); return true; }
    for (const id of ['sheetOverlay', 'deckOverlay', 'destOverlay', 'saveOverlay']) {
        const el = $(id); if (el && !el.classList.contains('hidden')) { el.classList.add('hidden'); return true; }
    }
    return false;
}

document.addEventListener('keydown', e => {
    if (app.labWorkshop) {
        if (e.key === 'Escape') { e.preventDefault(); closeLabWorkshop(); }
        else if (e.key === 'Tab') {
            const buttons = [...$('labWorkshop').querySelectorAll('button:not(:disabled)')];
            if (buttons.length && e.shiftKey && document.activeElement === buttons[0]) { e.preventDefault(); buttons[buttons.length - 1].focus(); }
            else if (buttons.length && !e.shiftKey && document.activeElement === buttons[buttons.length - 1]) { e.preventDefault(); buttons[0].focus(); }
        }
        return;
    }
    const typing = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
    if (e.key === 'Escape') {
        if (app.gallery) { closeGallery(); return; }
        if (closeWorldPop()) return;
        if (closeOverlay()) return;
        if (typing) { e.target.blur(); return; }
        // Esc = take back my own last step (the server allows it only inside my own turn).
        if (app.view && app.view.prompt && app.canUndo) { net.send({ t: 'undo', steps: 1, self: true }); Snd.play('click'); }
        else if (app.view) notice('Шаг назад недоступен: откатить можно только свой последний выбор в свой ход.', 'error');
        return;
    }
    // In the room gallery the same keys fly the camera around the test ship.
    if (app.gallery) {
        const g = { w: [0, 1], s: [0, -1], a: [-1, 0], d: [1, 0], ц: [0, 1], ы: [0, -1], ф: [-1, 0], в: [1, 0] }[e.key.toLowerCase()];
        if (g && galleryScene) { e.preventDefault(); galleryScene.panCam(g[0], g[1]); }
        else if (galleryScene && 'qQйЙ'.includes(e.key)) galleryScene.rotateCam(-Math.PI / 12);
        else if (galleryScene && 'eEуУ'.includes(e.key)) galleryScene.rotateCam(Math.PI / 12);
        return;
    }
    if (typing || !app.view) return;
    // Hold Alt: room names, neon corridor numbers on the doors and the Search item colours.
    if (e.key === 'Alt' && !app.altHeld) { e.preventDefault(); app.altHeld = true; if (scene) scene.setAlt(true); }
    // WASD pans the board; any camera move cancels a pending board question (like Esc).
    const wasd = { w: [0, 1], s: [0, -1], a: [-1, 0], d: [1, 0], ц: [0, 1], ы: [0, -1], ф: [-1, 0], в: [1, 0] }[e.key.toLowerCase()];
    if (wasd && scene) { closeWorldPop(); e.preventDefault(); scene.panCam(wasd[0], wasd[1]); }
    if (e.key === 'Tab') {
        e.preventDefault();
        if (!e.repeat) {
            const card = hoveredCardDesc();          // Tab over a card shows it to the whole table
            if (card) showCardToTable(card);
            else if (lastFloor && scene) net.send({ t: 'ping', x: lastFloor.x, z: lastFloor.z, room: lastFloor.room });
        }
    }
    else if (e.key === 'q' || e.key === 'Q' || e.key === 'й' || e.key === 'Й') { closeWorldPop(); if (scene) scene.rotateMe(-Math.PI / 12); }
    else if (e.key === 'e' || e.key === 'E' || e.key === 'у' || e.key === 'У') { closeWorldPop(); if (scene) scene.rotateMe(Math.PI / 12); }
    else if (e.key === 'c' || e.key === 'C' || e.key === 'с' || e.key === 'С') openSheet();
    else if (e.key === 'f' || e.key === 'F' || e.key === 'а' || e.key === 'А') focusMe();
    else if (e.key === 'Enter') { const ok = $('cardsOk'); if (ok && !ok.disabled) { e.preventDefault(); ok.click(); } }
    else if (/^[1-9]$/.test(e.key)) { const b = document.querySelector('#prompt [data-idx="' + e.key + '"]'); if (b && !b.disabled) { e.preventDefault(); b.click(); } }
});
document.addEventListener('keyup', e => {
    if (e.key === 'Alt') { app.altHeld = false; if (scene) scene.setAlt(false); }
});
window.addEventListener('blur', () => {
    app.altHeld = false; if (scene) scene.setAlt(false);
    if (app.view) net.send({ t: 'cursor', off: true });
});

function focusMe() {
    const v = app.view; if (!v || !scene) return;
    const me = v.players.find(p => p.id === app.me);
    if (me) scene.focusRoom(me.room);
}
// «Персонаж», «Колоды» и «Я» left the top bar: the sheet opens with C (and a click on the self HUD),
// the decks open from the piles at the bottom right.
if ($('fsBtn')) {
    $('fsBtn').onclick = () => {
        if (!document.fullscreenElement && !document.webkitFullscreenElement) {
            const el = document.documentElement;
            if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
            else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
        } else {
            if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
            else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        }
    };
    const updateFs = () => {
        const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
        $('fsBtn').textContent = isFs ? '🗗' : '⛶';
        $('fsBtn').title = isFs ? 'Выйти из полноэкранного режима' : 'Во весь экран';
    };
    document.addEventListener('fullscreenchange', updateFs);
    document.addEventListener('webkitfullscreenchange', updateFs);
}

function openSaveOverlay(mode) {
    if (!app.host) { notice('Сохранения доступны только ведущему.', 'error'); return; }
    const el = $('saveOverlay');
    if (!el) return;
    el.classList.remove('hidden');
    if ($('saveSection')) $('saveSection').style.display = app.view ? 'block' : 'none';
    if ($('saveOverlayTitle')) $('saveOverlayTitle').textContent = mode === 'save' ? '💾 Сохранить игру' : '📂 Сохранения / Загрузка';
    if ($('saveNameInput')) {
        const d = new Date();
        const pad = n => String(n).padStart(2, '0');
        const defaultName = 'Nemesis_' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '_' + pad(d.getHours()) + pad(d.getMinutes());
        $('saveNameInput').value = defaultName;
    }
    net.send({ t: 'listSaves' });
}

function renderSavesList(saves) {
    const el = $('savesList');
    if (!el) return;
    el.innerHTML = '';
    if (!Array.isArray(saves) || saves.length === 0) {
        el.innerHTML = '<div style="color:var(--dim); font-size:13px; padding:8px 0;">Нет сохраненных игр.</div>';
        return;
    }
    for (const s of saves) {
        const item = document.createElement('div');
        item.className = 'save-item';
        const d = new Date(s.timestamp);
        const dateStr = d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        item.innerHTML = `
            <div class="save-meta">
                <div class="save-name">${esc(s.name || s.filename)}</div>
                <div class="save-info">${esc(dateStr)}${s.round ? ' · ' + esc(s.round) : ''}${s.players ? ' · ' + esc(s.players) : ''}</div>
            </div>
            <div class="save-actions">
                <button class="btn small primary load-btn">Загрузить</button>
                <button class="btn small download-btn" title="Скачать .json">⬇</button>
                <button class="btn small danger del-btn" title="Удалить">✕</button>
            </div>
        `;
        item.querySelector('.load-btn').onclick = () => {
            if (confirm('Загрузить сохранение «' + (s.name || s.filename) + '»? Текущая игра будет заменена.')) {
                net.send({ t: 'load', name: s.filename });
                $('saveOverlay').classList.add('hidden');
            }
        };
        item.querySelector('.download-btn').onclick = () => net.send({ t: 'downloadSave', name: s.filename });
        item.querySelector('.del-btn').onclick = () => {
            if (confirm('Удалить сохранение «' + (s.name || s.filename) + '»?')) {
                net.send({ t: 'deleteSave', name: s.filename });
            }
        };
        el.appendChild(item);
    }
}

function downloadJson(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

if ($('saveBtn')) $('saveBtn').onclick = () => openSaveOverlay('save');
if ($('loadBtn')) $('loadBtn').onclick = () => openSaveOverlay('load');
if ($('lobbyLoadBtn')) $('lobbyLoadBtn').onclick = () => openSaveOverlay('load');
if ($('saveOverlayClose')) $('saveOverlayClose').onclick = () => $('saveOverlay').classList.add('hidden');
if ($('saveOverlay')) $('saveOverlay').onclick = e => { if (e.target === $('saveOverlay')) $('saveOverlay').classList.add('hidden'); };
if ($('saveRefreshBtn')) $('saveRefreshBtn').onclick = () => net.send({ t: 'listSaves' });
if ($('saveSubmitBtn')) $('saveSubmitBtn').onclick = () => {
    const name = $('saveNameInput').value.trim();
    net.send({ t: 'save', name });
};
if ($('saveDownloadBtn')) $('saveDownloadBtn').onclick = () => {
    const name = $('saveNameInput').value.trim() || 'nemesis_save';
    app.downloadingSave = true;
    net.send({ t: 'save', name });
};
if ($('saveFileInput')) $('saveFileInput').onchange = e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
        try {
            const data = JSON.parse(ev.target.result);
            if (!data || !data.state) {
                notice('Неверный формат файла сохранения', 'error');
                return;
            }
            if (confirm('Загрузить сохранение из файла «' + file.name + '»?')) {
                net.send({ t: 'load', data });
                $('saveOverlay').classList.add('hidden');
            }
        } catch (err) {
            notice('Ошибка разбора JSON: ' + err.message, 'error');
        }
    };
    reader.readAsText(file);
    e.target.value = '';
};
$('sheetClose').onclick = () => $('sheetOverlay').classList.add('hidden');
// The centred warning is dismissed by its button, a click beside it or Esc.
$('swOk').onclick = () => hideWarn();
$('sheetWarn').onclick = e => { if (e.target === $('sheetWarn')) hideWarn(); };
$('deckClose').onclick = () => $('deckOverlay').classList.add('hidden');
$('destClose').onclick = () => $('destOverlay').classList.add('hidden');
$('destOverlay').onclick = e => { if (e.target === $('destOverlay')) $('destOverlay').classList.add('hidden'); };
$('tbDest').onclick = () => openDestPanel();
$('compAct').onclick = () => $('compAct').classList.add('hidden');
$('sheetOverlay').onclick = e => { if (e.target === $('sheetOverlay')) $('sheetOverlay').classList.add('hidden'); };
$('ipMin').onclick = () => minimizeItemPicker();
$('ipRestore').onclick = () => { if (!app.itemPick) return; app.itemPickMin = false; $('ipRestore').classList.add('hidden'); $('itemPick').classList.remove('hidden'); };
// A click anywhere outside the question (or a wheel on the board) cancels it before anything is
// sent to the engine — the same feel as Esc and as moving the camera.
document.addEventListener('pointerdown', e => {
    if (!app.wp || !e.target || !e.target.closest) return;
    if (e.target.closest('#worldPop')) return;
    closeWorldPop();
}, true);
$('scene').addEventListener('wheel', () => closeWorldPop(), { passive: true });
$('deckOverlay').onclick = e => { if (e.target === $('deckOverlay')) $('deckOverlay').classList.add('hidden'); };

// A click on any pile at the bottom right opens its viewer (the bag pile draws a token when asked).
$('table').addEventListener('click', e => {
    const pile = e.target.closest('.pile'); if (!pile) return;
    const kind = pile.dataset.pile;
    const pr = app.view && app.view.prompt;
    if (kind === 'bag' && pr && pr.kind === 'bag' && !pr.waiting) { act('draw'); return; }
    openDeck(kind);
});
$('selfHud').onclick = e => { const card = e.target.closest('[data-player-id]'); openSheet(false, card ? Number(card.dataset.playerId) : undefined); };
// Hovering a name in the health HUD opens its card (wound text / suit art); leaving the HUD drops it.
$('selfHud').addEventListener('pointerover', e => {
    const slot = e.target && e.target.closest ? e.target.closest('.sh-slot, .sh-armor') : null;
    if (slot && !slot.classList.contains('empty')) showHudPop(slot); else hideHudPop();
});
$('selfHud').addEventListener('pointerleave', hideHudPop);

// ---------------------------------------------------------------------------------------------
// Top-bar popups (Computer, Adaptations)
// The bar itself scrolls sideways, and `overflow` clips every child that sticks out of it — the
// popups under "Компьютер" and "Адаптации чужих" were cut off by the bar's lower edge. The markup
// stays where it is (the bar is redrawn on every update), but the content is shown in #tbPop, a
// fixed layer under the element, so nothing can clip it.
// ---------------------------------------------------------------------------------------------
const TB_POP_PAD = 8;
function hideTbPop() { const el = $('tbPop'); el.classList.remove('show'); el.classList.add('hidden'); }
function showTbPop(tag) {
    const src = tag.querySelector('.ipop'); if (!src) return hideTbPop();
    const el = $('tbPop');
    el.innerHTML = src.innerHTML;
    el.classList.remove('hidden'); el.classList.add('show');
    const r = tag.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    const x = Math.max(TB_POP_PAD, Math.min(window.innerWidth - w - TB_POP_PAD, r.left));
    let y = r.bottom + 6;
    if (y + h > window.innerHeight - TB_POP_PAD) y = Math.max(TB_POP_PAD, r.top - h - 6);   // flip above
    el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px';
}
$('topbar').addEventListener('pointerover', e => {
    const tag = e.target && e.target.closest ? e.target.closest('.itag') : null;
    if (tag && $('topbar').contains(tag)) showTbPop(tag); else hideTbPop();
});
$('topbar').addEventListener('pointerleave', hideTbPop);
$('topbar').addEventListener('scroll', hideTbPop, { passive: true });

// ---------------------------------------------------------------------------------------------
// Character sheet (my backpack, weapons, quest item, wounds, suit, objectives, cards)
// ---------------------------------------------------------------------------------------------
function healthCells(p) {
    // Original (2018) Characters own no Health track at all: two Light Wound squares and three
    // Serious Wound plates stand where the Redux ten-cell row would be.
    if (p.origWounds) return '<div class="sheet-hp ow-sheet">' + origWoundBar(p) + '</div>';
    const groups = HP_SECTIONS.map((sec, si) => '<span class="hp-sec">' + sec.map(n => hpCell(p, si, n)).join('') + '</span>').join('');
    return '<div class="sheet-hp">' + groups + '<span class="hp-sec hp-last">' + LAST_CELL(p) + '</span>' + hpSkull(p) + '</div>';
}
// ---------------------------------------------------------------------------------------------
// Answering an item prompt straight from the inventory
// The engine offers prompt options by reference ("item:<uid>", "heavy:<idx>", "slot:<k>", or a bare
// uid for a weapon/item choice). Those references are matched against what lies in my backpack, so
// a click on the card in the character sheet is the same answer as a click on the option button.
// ---------------------------------------------------------------------------------------------
function itemPickMap(pr, me) {
    if (!pr || pr.kind !== 'choice' || pr.player !== app.me || pr.waiting || !Array.isArray(pr.options)) return new Map();
    const found = new Map();
    const set = (key, id) => { if (!key) return; if (!found.has(key)) found.set(key, new Set()); found.get(key).add(id); };
    const uids = new Set((me.items || []).map(i => i.uid));
    for (const o of pr.options) {
        if (o.disabled) continue;
        const id = String(o.id);
        const mItem = /(?:^|:)item:([^:]+)$/.exec(id);
        if (mItem) { set('item:' + mItem[1], id); continue; }                  // "item:<uid>" and "<target>:item:<uid>"
        const mHeavy = /^heavy:(\d+)$/.exec(id);
        if (mHeavy) { set('heavy:' + mHeavy[1], id); continue; }
        if (/^slot:\d+$/.test(id)) { set(id, id); continue; }                  // "which hand?"
        if (uids.has(id)) set('item:' + id, id);                               // a bare weapon/item uid
    }
    // A reference that answers several different options (e.g. "give it to A or to B") cannot be
    // clicked unambiguously: leave those to the ordinary option list.
    const map = new Map();
    for (const [key, ids] of found) if (ids.size === 1) map.set(key, [...ids][0]);
    return map;
}
/** Which hand holds what right now — the client-side mirror of the engine's handSlots(). */
function myHandSlots(me) {
    if (me.handSlots) return me.handSlots;
    const slots = [];
    for (const i of me.items || []) {
        const d = ITEMS[i.item]; if (!d || d.kind !== 'heavy') continue;
        if (i.flipped || (i.item === 'cuffs' && ((i.charge ?? ITEMS.cuffs.markers) <= 0 || i.flipped))) continue;
        if (d.bayonet && (me.items || []).some(o => ITEMS[o.item] && ITEMS[o.item].weapon)) continue;
        slots.push({ ref: 'item:' + i.uid, name: d.name, kind: 'item' });
        if (d.twoSlots) slots.push({ ref: null, name: d.name, kind: 'filler' });
    }
    for (const [idx, h] of (me.heavy || []).entries()) slots.push({ ref: 'heavy:' + idx, name: ({ corpse: 'Человеческий труп', charCorpse: 'Труп персонажа', carcass: 'Туша чужого', egg: 'Яйцо чужого' })[h.type] || h.type, kind: 'object' });
    const limit = (me.wounds || []).includes('arm') ? 1 : 2;
    while (slots.length < limit) slots.push({ ref: null, name: '', kind: 'empty' });
    return slots.slice(0, limit);
}
function sheetItemHtml(inst, picks, actKey) {
    const d = ITEMS[inst.item]; if (!d) return '';
    const art = itemArt(inst.item);
    const meta = [];
    const isCuffsFlipped = inst.item === 'cuffs' && (inst.flipped || (inst.charge ?? ITEMS.cuffs.markers) <= 0);
    const isHeavy = d.kind === 'heavy' && !isCuffsFlipped;
    meta.push(isHeavy ? 'тяжёлый предмет' : d.kind === 'armor' ? 'броня (костюм)' : 'лёгкий предмет');
    if (d.weapon) meta.push('патроны ' + (inst.ammo ?? 0) + '/' + d.weapon.max);
    if (d.markers !== undefined && !isCuffsFlipped) meta.push('жетоны ' + (inst.charge ?? d.markers) + '/' + d.markers);
    if (inst.broken) meta.push('жетон поломки (сломано)');
    if (d.oneUse) meta.push('одноразовый');
    const opt = picks ? picks.get('item:' + inst.uid) : null;
    const itemName = isCuffsFlipped ? 'Наручники (сняты)' : d.name;
    const itemText = isCuffsFlipped ? 'Лёгкий предмет (в рюкзаке). Нельзя передать или сбросить. Наручники сняты с ваших рук.' : (d.text || '');
    // A click either answers the engine's list (opt) or uses the card right here (actKey). Picking
    // wins: while a prompt waits for a specific item, that is the only meaningful answer.
    const pick = !!opt;
    return '<div class="sheet-item' + (d.quest ? ' quest' : '') + (d.kind === 'armor' ? ' armor' : '') + (pick ? ' pickable' : actKey ? ' usable' : '') + '" data-item="' + esc(inst.uid) + '"' +
        (pick ? ' data-pick="' + esc(opt) + '" title="Нажмите, чтобы выбрать этот предмет"'
            : actKey ? ' data-act="' + esc(actKey) + '" title="Нажмите, чтобы использовать"' : '') + '>' +
        (art ? '<div class="si-art" style="background-image:url(' + art + ')"></div>' : '') +
        '<div><b>' + esc(itemName) + (d.quest ? ' · квестовый' : '') + (isCuffsFlipped ? ' · перевёрнуты 🔓' : '') + '</b>' + itemDeckBadge(d.deck) + '<small>' + esc(itemText) + '</small>' +
        '<small style="color:#8394a8">' + esc(meta.join(' · ')) + '</small></div>' +
        // No "Use" badge on items and weapons: it crowded the text column and made the rules text
        // wrap badly. The row itself stays clickable (data-act), highlighted by the .usable style.
        (pick ? '<span class="si-pick">Выбрать</span>' : '') + '</div>';
}
/** A centred warning: an answer the rules will not accept, with the reason the card already
 *  carries. It never sends anything to the engine — the sheet stays exactly as it was. */
function warnCentre(text, title) {
    const box = $('sheetWarn'); if (!box) return;
    $('swTitle').textContent = title || 'Сейчас нельзя';
    $('swText').textContent = String(text || '');
    box.classList.remove('hidden');
    clearTimeout(warnCentre._t);
    warnCentre._t = setTimeout(() => box.classList.add('hidden'), 4200);
}
function hideWarn() { const box = $('sheetWarn'); if (box) box.classList.add('hidden'); }

function openSheet(quiet, targetPlayerId) {
    const v = app.view; if (!v) return;
    if (targetPlayerId !== undefined) app.sheetPlayer = targetPlayerId;
    else if (app.sheetPlayer === undefined) app.sheetPlayer = app.me;
    const targetId = app.sheetPlayer ?? app.me;
    const me = (v.players && v.players.find(p => p.id === targetId)) || (v.players && v.players.find(p => p.id === app.me));
    if (!me) { notice('Персонаж не найден.', 'error'); return; }
    const isMine = me.id === app.me;
    const ch = CHARACTERS[me.charId] || {};
    const items = me.items || [];
    const pr = v.prompt;
    const picks = isMine ? itemPickMap(pr, me) : new Map();
    // Quest items are not starting gear: the sheet shows the card closed, with the room printed on
    // it, and opening costs the Action the menu offers. Only the android's UPS begins open.
    const quests = items.filter(i => ITEMS[i.item] && ITEMS[i.item].quest && !ITEMS[i.item].weapon);
    const closedQuests = (me.quests || []).filter(q => !q.open);
    // The character's printed trait (Особенность) is public information: it is on the sheet.
    const trait = me.charId && CHARACTER_TRAITS[me.charId];
    const traitHtml = trait ? '<div class="sheet-sec"><h4>✨ Особенность · ' + esc(trait.name) + '</h4><div class="empty" style="line-height:1.35">' + esc(trait.text) + '</div></div>' : '';
    const questMenu = isMine && pr && pr.player === me.id ? (pr.actions || []).find(a => a.id === 'quest') : null;
    // The sheet is also the fastest way to play: when the turn menu is mine, every card, weapon, item
    // and the mutation card carries the engine's own answer and its own refusal, so a click either
    // does the action or repeats the printed reason in a centred warning.
    const turn = isMine && pr && pr.kind === 'turn' && pr.player === me.id && !pr.waiting ? pr : null;
    const menuCards = turn ? new Map((turn.cards || []).map(c => [c.id, c])) : null;
    const menuItems = turn ? new Map((turn.items || []).map(i => [i.uid, i])) : null;
    const menuAction = id => (turn && (turn.actions || []).find(a => a.id === id)) || null;
    const offTurn = 'Сейчас не ваш ход';
    const sheetActs = new Map();
    const registerAct = (key, answer, info, fallback) => {
        if (!key) return null;
        sheetActs.set(key, { answer, enabled: !!info && !!info.enabled,
            reason: info ? (info.reason || '') : fallback });
        return key;
    };
    const actForItem = (inst) => {
        if (!inst) return null;
        const d = ITEMS[inst.item] || {};
        if (d.weapon) {
            const shoot = menuAction('shoot');
            return registerAct('shoot:' + inst.uid, { action: 'shoot', weapon: inst.uid }, shoot,
                turn ? 'Этим оружием сейчас нельзя стрелять' : offTurn);
        }
        const info = menuItems ? menuItems.get(inst.uid) : null;
        if (info || !turn) return registerAct('item:' + inst.uid, { action: 'item', itemId: inst.uid }, info, offTurn);
        return registerAct('item:' + inst.uid, { action: 'item', itemId: inst.uid }, null, 'Этот предмет нельзя использовать действием');
    };
    const closedQuestHtml = closedQuests.map(q => {
        const d = ITEMS[q.item] || {};
        const where = !d.questRoom || d.questRoom === 'any' ? 'любая комната'
            : (ROOM_TILES[d.questRoom] ? ROOM_TILES[d.questRoom].name : d.questRoom);
        const pay = d.questGreen ? 'сбросьте 1 зелёный предмет'
            : d.questEnergy ? 'сбросьте «Заряд энергии»'
            : d.questBlue ? 'синяя зона времени (≤ 8)'
            : '1 действие';
        const art = itemArt(q.item);
        const open = isMine && !!(questMenu && questMenu.enabled);
        const chargeHtml = q.charge !== undefined ? ' <span class="tag yellow">⚡ ' + q.charge + '</span>' : '';
        return '<div class="sheet-item quest closed' + (open ? ' pickable' : '') + '"' + (open ? ' data-pick="quest"' : '') +
            ' title="' + esc(open ? 'Нажмите, чтобы открыть: это стоит 1 действие' : (questMenu && questMenu.reason) || 'Закрыт: откроется по правилам карты') + '">' +
            (art ? '<div class="si-art" style="background-image:url(' + art + ')"></div>' : '') +
            '<div><b>' + esc(d.name || q.item) + ' · закрыт 🔒' + chargeHtml + '</b>' + itemDeckBadge(d.deck) +
            '<small>' + esc(d.text || '') + '</small>' +
            '<small style="color:#8394a8">Активация: ' + esc(where) + ' · ' + esc(pay) + ' · 1 действие</small>' +
            ((isMine && questMenu && !questMenu.enabled && questMenu.reason) ? '<small style="color:#e2a33f">' + esc(questMenu.reason) + '</small>' : '') +
            '</div>' + (open ? '<span class="si-pick">Открыть</span>' : '') + '</div>';
    }).join('');
    const armor = me.armor ? sheetItemHtml(me.armor, picks, picks.has('item:' + me.armor.uid) ? null : actForItem(me.armor)) : '';
    const weapons = items.filter(i => ITEMS[i.item] && ITEMS[i.item].weapon);
    const gear = items.filter(i => !(ITEMS[i.item] && (ITEMS[i.item].quest || ITEMS[i.item].weapon)));
    const wounds = (me.wounds || []).map(w => '<div class="sheet-wound"><b>' + esc(woundName(w)) + '</b><small>' + esc(woundText(w)) + '</small></div>').join('')
        + (me.dressed || []).map(w => '<div class="sheet-wound dressed"><b>' + esc(woundName(w)) + ' (обработана)</b><small>Эффект снят; карта считается до излечения.</small></div>').join('');
    const objs = isMine
        ? ((me.objectives || []).map(o => '<div class="sheet-goal" style="background-image:url(' + objectiveArt(o.kind) + ')"><b>🎯 ' + esc(OBJECTIVES[o.kind][o.id].name) + ' · ' + (o.kind === 'corporate' ? 'корпоративная' : 'личная') + '</b><span>' + esc(objectiveTextOf(OBJECTIVES[o.kind][o.id], v.players, v.enemySet)) + '</span></div>').join('')
            || '<div class="empty">' + (v.rules === 'original'
                ? 'Цель ещё не выбрана — её выбирают при первом контакте с Чужим (вторая карта уходит из игры).'
                : 'Цель ещё не выбрана — выберите бесплатным действием.') + '</div>')
        : '<div class="empty">🔒 Карты целей скрыты.</div>';
    // Cards in hand on the sheet are playable here too: the turn menu's own answer lights them up,
    // while its refusal («Нельзя в бою», «Нужна карта заражения в руке», …) is shown on the card and
    // repeated in the centred warning if the player clicks anyway.
    const hand = isMine
        ? ((me.hand || []).map(c => {
            const info = menuCards ? (menuCards.get(c) || { enabled: false, reason: 'Эту карту сейчас нельзя разыграть' })
                : { enabled: false, reason: pr && pr.player === me.id && !pr.waiting ? 'Сейчас нельзя' : 'Сейчас не ваш ход' };
            return cardHtml(c, info, false);
        }).join('') || '<div class="deck-empty">Пусто</div>')
        : '<div class="empty">🔒 Карты в руке скрыты (' + (me.handCount ?? 0) + ' шт.).</div>';
    const chips = [];
    if (me.signal) chips.push('<span class="tag green">сигнал отправлен</span>');
    if (me.larva) chips.push('<span class="tag purple">личинка</span>');
    if (v.enemySet === 'chytrids' && me.chySpore) chips.push('<span class="tag green">' + ic('spore') + ' спора: повторное заражение смертельно</span>');
    if (v.enemySet === 'voidseeders') {
        const typeNames = {
            lurker: 'Луркер',
            whisperer: 'Шепчущий',
            creeper: 'Ползучий',
            despoiler: 'Гнетущий',
            lair: 'Логово'
        };
        let type = '';
        if (Number.isInteger(me.madness) && me.madness >= 1 && me.madness <= 5) {
            const weak = v.voidAnalyzed && v.voidAnalyzed.madness && v.voidWeaknesses && v.voidWeaknesses.includes('blurredVisions');
            const lvlType = [null, 'lurker', 'whisperer', 'whisperer', 'creeper', 'despoiler'][me.madness];
            type = (me.madness === 2 && weak) ? 'lurker' : lvlType;
        }
        const typeLabel = type ? ' · ' + (typeNames[type] || type) : '';
        chips.push('<span class="tag purple">🧠 безумие: ' + me.madness + ' / 5' + typeLabel + '</span>');
    }
    if (v.enemySet === 'carnomorphs') chips.push('<span class="tag purple">🧬 фишек мутации: ' + (me.mutationMarkers || 0) + ' / 4</span>');
    if (me.laika) chips.push('<span class="tag yellow">🐕 Лайка: ' + (me.laika === 'board' ? 'рядом' : esc(roomLabel(me.laika))) + '</span>');
    if (me.canFire === false) chips.push('<span class="tag red">нельзя стрелять</span>');
    chips.push('<span class="tag">карт в колоде: ' + me.deckCount + '</span>');
    chips.push('<span class="tag">карт в сбросе: ' + me.discardCount + '</span>');
    const cTotal = me.contamTotal ?? me.contamInDiscard ?? 0;
    if (cTotal) chips.push('<span class="tag red" title="рука: ' + (me.contamInHand || 0) + ', колода: ' + (me.contamInDeck || 0) + ', сброс: ' + (me.contamInDiscard || 0) + '">☣ Заражений: ' + cTotal + '</span>');
    if (me.handCount != null) chips.push('<span class="tag">карт в руке: ' + me.handCount + '</span>');
    const heavy = (me.heavy || []).map((h, idx) => {
        const opt = picks.get('heavy:' + idx);
        return '<div class="sheet-item' + (opt ? ' pickable' : '') + '"' + (opt ? ' data-pick="' + esc(opt) + '" title="Нажмите, чтобы выбрать этот объект"' : '') + '><div><b>' +
            ({ corpse: 'Человеческий труп', charCorpse: 'Труп персонажа', carcass: 'Туша чужого', egg: 'Яйцо чужого' })[h.type] +
            '</b><small>Тяжёлый объект · занимает слот рук</small></div>' + (opt ? '<span class="si-pick">Выбрать</span>' : '') + '</div>';
    }).join('');
    // Hands: what is in each slot right now (a slot prompt can be answered by clicking the row).
    const slotRows = myHandSlots(me);
    const hands = slotRows.length ? '<div class="sheet-slot-row">' + slotRows.map((sl, k) => {
        const opt = picks.get('slot:' + k);
        const nm = sl.kind === 'empty' ? 'пусто' : sl.name;
        const fill = sl.kind === 'filler' ? ' (вторая рука)' : '';
        return '<div class="sheet-slot ' + sl.kind + (opt ? ' pickable' : '') + '"' + (opt ? ' data-pick="' + esc(opt) + '" title="Нажмите, чтобы положить объект в этот слот"' : '') + '>' +
            '<i>Слот ' + (k + 1) + '</i><b>' + esc(nm) + fill + '</b>' + (opt ? '<span class="si-pick">Выбрать</span>' : '') + '</div>';
    }).join('') + '</div>' : '';
    const pickHint = picks.size ? '<div class="sheet-pick-hint">🖱 Сейчас движок ждёт выбора: нажмите на подсвеченный предмет или слот руки — это и будет ответом. Остальные предметы можно рассмотреть спокойно.</div>' : '';

    const playerTabs = (v.players || []).filter(p => p.charId).map(p =>
        '<button class="btn small' + (p.id === me.id ? ' active' : '') + '" data-sheet-player="' + p.id + '">' +
        esc(p.charName || p.name) + (p.id === app.me ? ' (Вы)' : '') + '</button>'
    ).join(' ');

    const mutation = v.enemySet !== 'carnomorphs' ? '' : (() => {
        const mutationSet = v.carnomorphRedux ? RX_CARNOMORPH_MUTATIONS : CARNOMORPH_MUTATIONS;
        const artRoot = 'art/carnomorph/mutation/';
        const artId = v.carnomorphRedux ? (RX_MUTATION_ART[me.mutationCard] || me.mutationCard) : me.mutationCard;
        const card = mutationSet[me.mutationCard];
        if (card) {
            const mutationKey = registerAct('mutation', { action: 'mutation' }, menuAction('mutation'),
                turn ? 'Сейчас мутацию использовать нельзя' : offTurn);
            return '<div class="sheet-sec"><h4>🧬 Мутация' + (me.mutationRevealed ? ' · раскрыта' : ' · только вам') + '</h4><div class="sheet-wound usable" data-act="' + esc(mutationKey) + '" title="Нажмите, чтобы использовать мутацию">' +
                '<i class="mutation-art" style="background-image:url(' + artRoot + esc(artId) + '.jpg)"></i><b>' + esc(card.name) + '</b>' +
                (v.carnomorphRedux
                    ? '<small class="inf">' + esc(card.infected) + '</small>'
                    : '<small class="inf">ЗАРАЖЁН: ' + esc(card.infected) + '</small><small class="clean">НЕ ЗАРАЖЁН: ' + esc(card.clean) + '</small>') +
                '<span class="si-use">Использовать</span></div></div>';
        }
        return '<div class="sheet-sec"><h4>🧬 Мутация</h4><div class="empty">' + (me.hasMutation ? '🔒 Карта мутации скрыта.' : 'Карты мутации нет.') + '</div></div>';
    })();

    const hiddenItemsNotice = (!isMine && (me.itemCount || 0) > items.length)
        ? '<div class="empty" style="margin-top:6px">🔒 Карты лёгких предметов скрыты (' + (me.itemCount - items.length) + ' шт.).</div>' : '';

    $('sheetBody').innerHTML =
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">' + playerTabs + '</div>' +
        '<div class="sheet-head"><div><h2>' + esc(me.name) + (isMine ? ' (Вы)' : '') + '</h2><div class="sub">' + esc(me.charName) +
        (me.number ? ' · игрок №' + me.number : '') + ' · ' + esc(statusName(me) || 'на борту') + ' · 📍 ' + esc(roomLabel(me.room)) + '</div></div>' +
        healthCells(me) + knowledgeTrack(me) + '<div class="sheet-chips">' + chips.join('') + '</div></div>' +
        '<div class="sheet-decks"><button class="btn small" ' + (isMine ? 'data-sheet-deck="own"' : 'disabled') + ' title="Колода закрыта: видно только количество">🂠 Колода действий · ' + me.deckCount + '</button>' +
        '<button class="btn small" ' + (isMine ? 'data-sheet-deck="owndisc"' : 'disabled') + ' title="Открыть сброс">⤵ Сброс · ' + me.discardCount + '</button>' +
        (cTotal ? '<button class="btn small danger" ' + (isMine ? 'data-sheet-deck="owndisc"' : 'disabled') + ' title="Всего заражений: ' + cTotal + '">☣ Заражений: ' + cTotal + '</button>' : '') + '</div>' +
        pickHint +
        '<div class="sheet-cols">' +
        (hands ? '<div class="sheet-sec"><h4>🖐 Руки</h4>' + hands + '</div>' : '') +
        '<div class="sheet-sec"><h4>🎯 Цели · что даёт выполнение</h4>' + objs + '</div>' +
        '<div class="sheet-sec"><h4>🏆 Квестовые предметы</h4><div class="sheet-items">' + (closedQuestHtml + quests.map(i => sheetItemHtml(i, picks)).join('') || '<div class="empty">Нет квестовых предметов.</div>') + '</div>' +
        (closedQuests.length ? '<div class="empty" style="margin-top:6px">Закрытая карта ждёт действия «Открыть квестовый предмет» в комнате, напечатанной на ней. Карта «Инструменты» открывает её где угодно.</div>' : '') + '</div>' +
        '<div class="sheet-sec"><h4>🎒 Рюкзак · оружие</h4><div class="sheet-items">' + (weapons.map(i => sheetItemHtml(i, picks, picks.has('item:' + i.uid) ? null : actForItem(i))).join('') || '<div class="empty">Оружия нет.</div>') + '</div></div>' +
        '<div class="sheet-sec"><h4>📦 Предметы и костюм</h4><div class="sheet-items">' + (armor + gear.map(i => sheetItemHtml(i, picks, picks.has('item:' + i.uid) ? null : actForItem(i))).join('') + heavy || '<div class="empty">Пусто.</div>') + hiddenItemsNotice + '</div></div>' +
        traitHtml +
        '<div class="sheet-sec"><h4>🩸 Травмы</h4>' + (wounds || '<div class="empty">Травм нет.</div>') + '</div>' + mutation +
        '<div class="sheet-sec" style="grid-column:1/-1"><h4>🂠 Карты в руке · ' + (me.handCount ?? (me.hand || []).length) + '</h4><div class="sheet-hand">' + hand + '</div></div>' +
        '</div>';
    for (const b of $('sheetBody').querySelectorAll('[data-sheet-player]')) b.onclick = () => openSheet(true, Number(b.dataset.sheetPlayer));
    for (const b of $('sheetBody').querySelectorAll('[data-sheet-deck]')) b.onclick = () => openDeck(b.dataset.sheetDeck);
    for (const b of $('sheetBody').querySelectorAll('[data-pick]')) b.onclick = () => { const id = b.dataset.pick; $('sheetOverlay').classList.add('hidden'); act(id); };
    // Using a card / weapon / item / mutation right from the sheet.
    for (const b of $('sheetBody').querySelectorAll('[data-act]')) b.onclick = () => {
        const a = sheetActs.get(b.dataset.act);
        if (!a) return;
        if (!a.enabled) { warnCentre(a.reason || 'Сейчас нельзя'); return; }
        $('sheetOverlay').classList.add('hidden');
        act(a.answer);
    };
    for (const b of $('sheetBody').querySelectorAll('.sheet-hand .card')) b.onclick = () => {
        const id = b.dataset.card;
        const info = menuCards ? menuCards.get(id) : null;
        if (!info || !info.enabled) { warnCentre(info ? (info.reason || 'Эту карту сейчас нельзя разыграть') : (isMine ? 'Сейчас не ваш ход' : 'Это чужая рука')); return; }
        $('sheetOverlay').classList.add('hidden');
        act({ action: 'card', cardId: id });
    };
    $('sheetOverlay').classList.remove('hidden');
    if (!quiet) Snd.play('click');
}

/** Keep an open panel in sync with a new state: it is a live view, not a snapshot. */
function refreshOverlays() {
    if (!app.view) return;
    if (!$('sheetOverlay').classList.contains('hidden')) openSheet(true, app.sheetPlayer);
    if (!$('deckOverlay').classList.contains('hidden')) openDeck(app.deckKind, true);
}

// ---------------------------------------------------------------------------------------------
// Deck viewer: the table's decks, read as one horizontal row of cards
// ---------------------------------------------------------------------------------------------
// The choice of deck sits ABOVE the row of cards, and the cards themselves open left to right the
// way the item picker does: a picture, a name, the rules text. A card carries its state in colour —
// `в колоде` is ordinary, `в руке` is lit up, `сброшена` is faded — so one glance answers "what is
// still coming, what can I play right now, what is already spent".
const DECK_TITLES = { panic: 'Паника · сброс', event: 'События · сброс', attack: 'Атаки чужих · сброс', queen: 'Здоровье Королевы', butcher: 'Здоровье Мясника',
    computer: 'Компьютер', feats: 'Подвиги · запас', own: 'Мои карты' };
const DECK_STATE_TAGS = { deck: 'в колоде', hand: 'в руке', active: 'активна', spent: 'сброшена' };
/** Stable order for a face-down deck: the viewer shows WHAT is in it, never the draw order. */
const byId = (a, b) => String(a.id || a).localeCompare(String(b.id || b));
function actionCard(id, state) {
    const d = describeCard(id);
    return { name: d.name, text: d.text, art: cardArt(id), state, tag: DECK_STATE_TAGS[state], contam: !!d.contam };
}
/** A computer action card, with the three effects printed under "Выберите одно из трёх." — without
 *  them the viewer only said that a choice exists, never what the choices are. */
function computerCardText(c) {
    const opts = Object.values(c.options || {});
    if (!opts.length) return c.text || '';
    return (c.text ? c.text + '\n' : '') + opts.map((o, i) => '• ' + o).join('\n');
}
function computerCard(id, state) {
    const c = COMPUTER_CARDS[id]; if (!c) return null;
    return { name: c.name, text: computerCardText(c), art: computerArt(id), state, tag: DECK_STATE_TAGS[state] };
}
function queenCard(idx, state) {
    const q = QUEEN_CARDS[idx]; if (!q) return null;
    return { name: 'Карта здоровья ' + (idx + 1), text: q.text + ' (сбросить ещё: ' + q.extra + ')', art: queenArt(), state, tag: DECK_STATE_TAGS[state] };
}
function deckList(kind, v, me) {
    const piles = v.piles || {};
    const list = [];
    if (kind === 'own') {
        if (!me) return { note: 'Вы наблюдатель.', cards: [] };
        // Deck, hand and discard in one list: the deck as a set (sorted, so the draw order stays
        // hidden), then the hand lit up, then the discard faded out.
        for (const id of (me.deck || []).slice().sort()) list.push(actionCard(id, 'deck'));
        for (const id of (me.hand || [])) list.push(actionCard(id, 'hand'));
        for (const id of (me.discard || [])) list.push(actionCard(id, 'spent'));
        return {
            note: 'Ваши карты действий: ' + (me.deck || []).length + ' в колоде (какие есть — порядок скрыт), ' +
                (me.hand || []).length + ' в руке (подсвечены) и ' + (me.discard || []).length + ' в сбросе.',
            cards: list,
        };
    }
    if (kind === 'computer') {
        if (v.computerCard) list.push(computerCard(v.computerCard, 'active'));
        for (const id of (v.computerDeck || []).slice().sort()) list.push(computerCard(id, 'deck'));
        for (const id of (piles.computer || [])) list.push(computerCard(id, 'spent'));
        return {
            note: 'Колода компьютера: активная карта подсвечена, карты в колоде обычные, сброшенные — бледные. ' +
                'В колоде: ' + (v.computerDeck || []).length + ', сброшено: ' + (piles.computer || []).length + '.',
            cards: list.filter(Boolean),
        };
    }
    if (kind === 'queen') {
        for (const idx of (v.queenDeck || []).slice().sort((a, b) => a - b)) list.push(queenCard(idx, 'deck'));
        for (const idx of (piles.queen || [])) list.push(queenCard(idx, 'spent'));
        return {
            note: 'Карты здоровья Королевы: в колоде ' + (v.queenDeck || []).length +
                ', уже открыто ' + (piles.queen || []).length + '. Урон по Королеве: ' + (v.queenHits || 0) + '.',
            cards: list.filter(Boolean),
        };
    }
    if (kind === 'butcher') {
        const spent = v.piles && v.piles.butcher || [];
        for (const id of (v.butcherDeck || []).slice().sort((a, b) => String(a).localeCompare(String(b)))) {
            const card = RX_CARNOMORPH_BUTCHER_BY_ID[id];
            if (card) list.push({ name: card.name, text: card.text, tag: 'в колоде', art: butcherArt(), state: 'deck' });
        }
        for (const id of spent) {
            const card = RX_CARNOMORPH_BUTCHER_BY_ID[id];
            if (card) list.push({ name: card.name, text: card.text, tag: 'открыта', art: butcherArt(), state: 'spent' });
        }
        return {
            note: 'Карты здоровья Мясника: в колоде ' + (v.butcherDeck || []).length +
                ', открыто ' + spent.length + ', ранений ' + (v.butcherHits || 0) + '/6.',
            cards: list,
        };
    }
    if (kind === 'feats') {
        // The shared Feat pool: after keeping an Objective a player takes one Feat, resolves it and the
        // card leaves the game. Both parts are public, so the viewer shows the pool and what is gone.
        const pool = v.feats || [], used = v.featsUsed || [];
        for (const k of pool) if (FEATS[k]) list.push({ name: FEATS[k].name, text: FEATS[k].text, tag: 'в запасе', art: 'art/feat/' + k + '.jpg', state: 'deck', feat: k });
        for (const k of used) if (FEATS[k] && !pool.includes(k)) list.push({ name: FEATS[k].name, text: FEATS[k].text, tag: 'выбыл из игры', art: 'art/feat/' + k + '.jpg', state: 'spent' });
        return {
            note: 'Подвиги — общий запас команды на всю партию: после выбора цели вы берёте из него один подвиг, сразу разыгрываете его (или убираете без розыгрыша) — и карта уходит из игры. В запасе: ' + pool.length + ' из ' + (pool.length + used.length) + '.',
            cards: list,
        };
    }
    if (kind === 'event') for (const id of (piles.event || [])) { const e = EVENT_BY_ID[id]; if (e) list.push({ name: e.name, text: eventTextFor(e), tag: 'событие', art: eventArt(e.id), state: 'spent' }); }
    if (kind === 'attack') for (const id of (piles.attack || [])) {
        const a = ATTACK_BY_ID[id];
        if (!a) continue;
        if (a.lines) {
            list.push({ name: a.name, text: attackDisplayText(a), tag: 'атака', art: attackArt(a.id), state: 'spent' });
            continue;
        }
        list.push({ name: a.name, text: a.text + (a.targets ? ' Цели: ' + a.targets.map(t => INTRUDER_NAMES[t]).join(', ') + '. ' + (!a.id.startsWith('chyAttack') && a.toughness !== undefined ? 'Стойкость: ' + (a.toughness === 'retreat' ? 'отступление' : a.toughness) + '.' : (a.id.startsWith('chyAttack') ? 'Стойкость проверяется кубиком Redux.' : toughnessText(a))) : ''), tag: 'атака', art: attackArt(a.id), state: 'spent' });
    }
    if (kind === 'panic') for (const id of (piles.panic || [])) { const c = PANIC_BY_ID[id]; if (c) list.push({ name: c.name, text: c.text + ' (уровень ' + c.level + '+)', tag: 'паника', art: panicArt(id), state: 'spent' }); }
    if (kind === 'wound') for (const w of (piles.wound || [])) list.push({ name: woundName(w), text: woundText(w), tag: 'травма', state: 'spent' });
    return { note: '', cards: list };
}
/**
 * «Пункт» in the top bar: what I have seen, what the table has been told, and — for a player who has
 * looked at the coordinates — four buttons that announce «летим в пункт A/B/C/D» to everybody. The
 * announcement is never compared with the real coordinates: the table may be lied to.
 */
function openDestPanel() {
    const v = app.view; if (!v) return;
    const mine = v.players.find(p => p.id === app.me);
    const coord = mine && mine.knownCoords ? COORDINATE_CARDS.find(c => c.id === mine.knownCoords) : null;
    const claim = v.claims && v.claims.destination;
    const claimed = claim ? '<p class="hint">Последнее объявление: летим в пункт <b>' + esc(claim.value) + '</b> — ' + esc(playerName(claim.by) || 'игрок') + '.</p>' : '';
    if (!coord) {
        $('destBody').innerHTML = '<p class="hint">Вы ещё не проверили эту информацию.</p>' + claimed;
    } else {
        $('destBody').innerHTML = '<p class="hint">Вы уже смотрели координаты: летим в пункт <b>' + esc(v.destination) + '</b>.</p>' +
            '<div class="dest-grid">' + ['A', 'B', 'C', 'D'].map(k => '<div class="dest-row' + (k === v.destination ? ' cur' : '') + '"><b>' + k + '</b>' +
                esc(DESTINATION_NAMES[coord[k]] || coord[k]) + '</div>').join('') + '</div>' +
            '<p class="hint">Отметьте для остальных, куда, по вашим словам, летит корабль. Проверить вас никто не сможет.</p>' +
            '<div class="dest-buttons">' + ['A', 'B', 'C', 'D'].map(k => '<button class="btn" data-claim="' + k + '">Отметить: ' + k + ' — ' +
                esc(DESTINATION_NAMES[coord[k]] || '') + '</button>').join('') + '</div>' + claimed;
    }
    for (const b of $('destBody').querySelectorAll('[data-claim]')) {
        b.onclick = () => { net.send({ t: 'claim', dest: b.dataset.claim }); $('destOverlay').classList.add('hidden'); Snd.play('click'); };
    }
    $('destOverlay').classList.remove('hidden');
}
/**
 * The computer action that was just played: the card itself in the middle of the screen, carrying only
 * the one action that was chosen on it (the other two are not printed — they were not played).
 */
function renderComputerAction(v) {
    const el = $('compAct'); if (!el) return;
    const a = v.lastComputerAction;
    const c = a && a.option ? COMPUTER_CARDS[a.card] : null;
    // A page that has just connected does not replay the last card played before it arrived.
    if (!app.compActInit) { app.compActInit = true; app.compActSeq = c ? a.seq : null; if (!c) el.classList.add('hidden'); return; }
    if (!c) { el.classList.add('hidden'); app.compActSeq = null; return; }
    if (app.compActSeq === a.seq) return;   // already on screen
    app.compActSeq = a.seq;
    $('compActTitle').textContent = 'Компьютер · ' + c.name;
    $('compActText').textContent = c.options ? c.options[a.option] : (c.text || '');
    $('compActArt').style.backgroundImage = 'url(' + computerArt(a.card) + ')';
    el.classList.remove('hidden');
    clearTimeout(app.compActTimer);
    app.compActTimer = setTimeout(() => el.classList.add('hidden'), 9000);
}

function openDeck(kind, quiet) {
    const v = app.view; if (!v) return;
    app.deckKind = kind === 'owndisc' ? 'own' : (kind || 'event');
    const me = v.players.find(p => p.id === app.me);
    // What the deck row offers. Two piles left it for good at the table's request: the wound discard
    // (a pile nobody reads mid-game) and, under the original rules, the computer deck — the 2018
    // computer has no deck of its own, it borrows the room action.
    const tabs = ['computer', 'own', ...(v.carnomorphRedux ? ['butcher'] : v.enemySet === 'voidseeders' ? ['panic'] : ['queen']), 'event', 'attack', 'feats'];
    // The original box has no Computer deck for this viewer, no Queen health deck and no Feats, so
    // under the original rules those tabs are not offered at all rather than shown empty. The
    // Serious Wound pile is never a deck here: wounds live on the character sheet.
    const drop = v.rules === 'original' ? ['computer', 'queen', 'feats'] : ['queen'];
    for (const excluded of drop) { const at = tabs.indexOf(excluded); if (at >= 0) tabs.splice(at, 1); }
    if (!tabs.includes(app.deckKind)) app.deckKind = tabs[0];
    const counts = { panic: (v.piles && v.piles.panic || []).length, event: (v.piles && v.piles.event || []).length,
        attack: (v.piles && v.piles.attack || []).length,
        queen: ((v.piles && v.piles.queen || []).length + (v.queenDeck || []).length),
        butcher: ((v.piles && v.piles.butcher || []).length + (v.decks && v.decks.butcher || 0)),
        wound: (v.piles && v.piles.wound || []).length,
        computer: ((v.computerDeck || []).length + (v.piles && v.piles.computer || []).length + (v.computerCard ? 1 : 0)),
        feats: (v.feats || []).length,
        own: me ? me.deckCount + me.handCount + me.discardCount : 0 };
    const { note, cards } = deckList(app.deckKind, v, me);
    const box = $('deckOverlay').querySelector('.help-box'); const keep = quiet && box ? box.scrollTop : 0;
    const row = quiet && $('deckBody').querySelector('.deck-row') ? $('deckBody').querySelector('.deck-row').scrollLeft : 0;
    $('deckTitle').textContent = DECK_TITLES[app.deckKind] || 'Колоды';
    $('deckBody').innerHTML = '<div class="deck-tabs">' + tabs.map(k => '<button class="btn small' + (k === app.deckKind ? ' active' : '') + '" data-deck="' + k + '">' + esc(DECK_TITLES[k].split(' · ')[0]) + ' (' + (counts[k] || 0) + ')</button>').join('') + '</div>' +
        (note ? '<div class="hint deck-note">' + esc(note) + '</div>' : '') +
        (cards.length ? '<div class="deck-row">' + cards.map(c =>
            '<div class="deck-card st-' + esc(c.state || 'deck') + (c.art ? ' has-art' : '') + (c.contam ? ' contam' : '') + (c.feat ? ' clickable' : '') + '"' +
            (c.feat ? ' data-feat="' + esc(c.feat) + '" title="Нажмите, чтобы взять этот подвиг: сначала вы выберете, какую цель оставить"' : '') + '>' +
            (c.art ? '<i class="dart" style="background-image:url(' + esc(c.art) + ')"></i>' : '') +
            (c.tag ? '<span class="tag">' + esc(c.tag) + '</span>' : '') + '<b>' + esc(c.name) + '</b><small>' + esc(c.text || '') + '</small></div>').join('') + '</div>'
            : '<div class="deck-empty">Здесь пусто.</div>');
    for (const b of $('deckBody').querySelectorAll('[data-deck]')) b.onclick = () => openDeck(b.dataset.deck);
    // A Feat in the pool is taken through the free "choose an Objective" action: the click starts that
    // action with the Feat attached, the engine then asks which Objective to keep (Esc takes the step
    // back, as with any prompt) and hands over the clicked Feat without a second question.
    for (const b of $('deckBody').querySelectorAll('[data-feat]')) b.onclick = () => {
        const pr = turnMenuPrompt();
        const a = menuActionOf(pr, 'objective');
        if (!pr) { notice('Подвиг берут в свой ход вместе с выбором цели.', 'error'); return; }
        if (!a) { notice('Цель уже выбрана — подвиг за неё получен или упущен.', 'error'); return; }
        if (!a.enabled) { notice(a.reason || 'Сейчас нельзя выбрать цель.', 'error'); return; }
        $('deckOverlay').classList.add('hidden');
        act({ action: 'objective', feat: b.dataset.feat });
        Snd.play('click');
    };
    $('deckOverlay').classList.remove('hidden');
    if (keep && box) box.scrollTop = keep;
    if (row) { const again = $('deckBody').querySelector('.deck-row'); if (again) again.scrollLeft = row; }
    if (!quiet) Snd.play('click');
}



// ---------------------------------------------------------------------------------------------
// One entrance: the game's LAN server
// ---------------------------------------------------------------------------------------------
// The kit's dev server (run.bat), the editor (editor.bat) and a file:// page can show this same
// client, but none of them speaks /ws — the lobby would stay empty and the tab would loop on
// "Связь с сервером потеряна". The only page that gets a game connection is the one served by
// nemesis/server.mjs, and that server is the one that injects the build stamp. Everything else gets
// an instruction instead of a broken table.
function lanOnlyNotice() {
    const box = $('lanOnly');
    if (!box) return;
    const src = location.protocol === 'file:' ? 'файл на диске' : location.origin;
    const note = box.querySelector('.lo-src');
    if (note) note.textContent = 'Эта страница открыта не сервером Nemesis (' + src + '), поэтому у неё ' +
        'нет игрового сокета. Других подключений к игре нет.';
    box.classList.remove('hidden');
}
if (window.__BUILD) net.connect();   // the LAN server — the only way into the game
else lanOnlyNotice();
