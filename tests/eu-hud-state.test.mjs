// The command dock is a view of server-provided permissions, never a rules engine.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
globalThis.EUPresentation = require('../js/eu/EUPresentation.js');
globalThis.EUI18n = require('../js/eu/EUI18n.js');
const hud = require('../js/eu/EUHud.js');

function setup() {
    const elements = new Map();
    const classes = { toggle() {} };
    hud.root = {
        classList: classes,
        querySelector(selector) {
            if (!elements.has(selector)) elements.set(selector, { textContent: '', innerHTML: '' });
            return elements.get(selector);
        },
        querySelectorAll() { return []; },
    };
    hud._actions = Object.fromEntries(['draw', 'collect', 'end', 'bot', 'pass', 'move', 'build', 'siege', 'fight', 'retreat', 'phase']
        .map(key => [key, { hidden: false, disabled: false, classList: classes }]));
    hud._hand = []; hud._drawTaken = false;
    hud._view = { seats: [{ realm: 'england' }, { realm: 'france' }], action: { passed: [] } };
    return hud._actions;
}

test('draw prompt distinguishes drawing, settling unpaid cards and phase advance', () => {
    const actions = setup();
    hud.setControls({ phase: 'draw', isHost: true, canDraw: true });
    assert.equal(actions.draw.disabled, false);
    assert.equal(actions.phase.disabled, true);
    hud.setDrawTaken(true); hud._hand = [{ paid: false }];
    hud.setControls({ phase: 'draw', isHost: true });
    assert.equal(actions.draw.hidden, true);
    assert.equal(actions.phase.disabled, true);
    hud._hand = [{ paid: true }];
    hud.setControls({ phase: 'draw', isHost: true });
    assert.equal(actions.phase.disabled, false);
});

test('bot turns and all-passed action phases expose only the appropriate next step', () => {
    const actions = setup();
    hud.setControls({ phase: 'action', isHost: true, canBot: true });
    assert.equal(actions.bot.hidden, false);
    assert.equal(actions.end.hidden, true);
    assert.equal(actions.move.hidden, true);
    assert.equal(actions.phase.hidden, true);
    hud._view.action.passed = [0, 1];
    hud.setControls({ phase: 'action', isHost: true });
    assert.equal(actions.bot.hidden, true);
    assert.equal(actions.phase.hidden, false);
    assert.match(actions.phase.innerHTML, /К миру/);
});

test('income collection is one-shot and guests cannot advance the table clock', () => {
    const actions = setup();
    hud.setControls({ phase: 'income', isHost: true, canCollect: true });
    assert.equal(actions.collect.hidden, false);
    assert.equal(actions.collect.disabled, false);
    assert.equal(actions.phase.disabled, true);
    hud.setControls({ phase: 'income', isHost: true, incomeCollected: true });
    assert.equal(actions.collect.hidden, true);
    assert.equal(actions.phase.disabled, false);
    hud.setControls({ phase: 'cleanup', isHost: false });
    assert.equal(actions.phase.hidden, true);
});

test('piece orders (march, voyage, siege) leave the bottom dock; realm-wide orders and phase steps stay', () => {
    const actions = setup();
    const wraps = {};
    const base = hud.root.querySelector;
    hud.root.querySelector = selector => {
        const m = /\[data-wrap-for="(\w+)"\]/.exec(selector);
        if (m) return (wraps[m[1]] = wraps[m[1]] || { hidden: false });
        return base(selector);
    };
    hud.setControls({ phase: 'action', canAct: true, canMove: true, canBuild: true, canSiege: true, canTrade: true, hasNavy: true, canNaval: true });
    // The buttons themselves stay live for the M/N keys and the catalog...
    assert.equal(actions.move.hidden, false); assert.equal(actions.move.disabled, false);
    // ...but their dock slots are folded away: the orders live on the selected piece.
    for (const key of ['move', 'naval', 'siege']) assert.equal(wraps[key].hidden, true, key + ' is not docked');
    for (const key of ['trade', 'end', 'pass']) assert.equal(wraps[key].hidden, false, key + ' stays docked');
    assert.ok(hud.CONTEXT_ONLY_ACTIONS.has('move') && !hud.CONTEXT_ONLY_ACTIONS.has('build'));
});

test('realm quick tools show live figures and light up affordable ideas / stability', () => {
    setup();
    const nodes = {};
    hud.root.querySelector = selector => {
        if (selector === '#eu-realm-tools') return nodes.nav = nodes.nav || {
            hidden: true,
            querySelector(sel) { return nodes[sel] = nodes[sel] || { textContent: '', hidden: true }; },
        };
        return { textContent: '', innerHTML: '' };
    };
    const view = { phase: 'play', economy: { stabilityCost: 2, loanLimit: 5, loans: 1 },
        ideas: { columns: { adm: [{ id: 'a1', cost: 3 }, { id: 'a2', cost: 9, done: false }], dip: [{ id: 'd1', cost: 2, done: true }], mil: [] } },
        characters: { advisors: [{ name: 'X' }], hand: [] }, army: { reserve: { available: 4, exhausted: 2 }, recruitMP: 1 } };
    const mat = { ducats: 12.4, stability: 1, monarch: { adm: 3, dip: 0, mil: 0 } };
    hud._refreshRealmTools(view, mat, true);
    assert.equal(nodes.nav.hidden, false);
    assert.equal(nodes['[data-realm-tool="ideas"]'].textContent, '1/2');
    assert.equal(nodes['[data-realm-tool-dot="ideas"]'].hidden, false, 'one idea is affordable');
    // The quick tools are orders only now: treasury/stability/reserve live in
    // the top rail and the Army button, so set() leaves their old keys alone.
    assert.equal(nodes['[data-realm-tool="stability"]'], undefined);
    assert.equal(nodes['[data-realm-tool="missions"]'].textContent, '');
    assert.equal(nodes['[data-realm-tool="religion"]'].textContent, '');
    hud._refreshRealmTools(view, mat, false);
    assert.equal(nodes['[data-realm-tool-dot="ideas"]'].hidden, true, 'not my turn: no dots');
    hud._refreshRealmTools({ phase: 'lobby' }, null, false);
    assert.equal(nodes.nav.hidden, true);
});

test('the catalog lists every order and each button either executes at once or opens the one required chooser', () => {
    setup();
    hud._actions.naval = { hidden: false, disabled: false, classList: { toggle() {} } };
    hud._actions.trade = { hidden: false, disabled: false, classList: { toggle() {} } };
    hud._els.dialogBody = { innerHTML: '' }; hud._els.dialog = { open: true, showModal() {} };
    globalThis.document = { activeElement: null };
    const view = { phase: 'play', you: { seat: 0 }, seats: [{ realm: 'england' }], turn: { phase: 'action', seat: 0 },
        mats: { 0: { id: 'england', stability: 1, ducats: 20, monarch: { adm: 5, dip: 5, mil: 5 }, interest: [1] } },
        economy: { stabilityCost: 3, loanLimit: 5, loanDucats: 5, loanRepay: 6, fabricateDip: 2 },
        army: { reserve: { exhausted: 4 }, refreshPerPower: 3, recruitMP: 1 },
        diplo: { influenceAction: { areas: [{ area: 'HOLLAND' }] }, warPower: 1 },
        religion: { canConvert: true, steps: { convert: { power: 2 } } }, empire: { mine: { emperor: true } },
        trade: { canStart: true, numbers: { power: 1 } }, characters: { hand: [{ kind: 'advisor', name: 'X' }] }, events: { perRound: 1 }, action: { events: { 0: 1 } } };
    hud._view = view;
    hud.openCatalog(view, { canMove: true, canNaval: true });
    const html = hud._els.dialogBody.innerHTML;
    const targets = [...html.matchAll(/data-catalog-act="(\w+)" data-target="([\w-]+)"/g)].map(m => m[1] + ':' + m[2]);
    for (const need of ['act:move', 'act:naval', 'act:trade', 'act:pass', 'act:end', 'act:fight', 'act:retreat',
        'pick:siege', 'pick:declareWar', 'pick:influence', 'pick:fabricate', 'cmd:explore', 'pick:colonize', 'pick:convert', 'pick:core',
        'cmd:refreshManpower', 'cmd:increaseStability', 'cmd:takeLoan', 'cmd:repayLoan', 'cmd:raiseAuthority',
        'realm:ideas', 'realm:court', 'tab:events', 'tab:diplo', 'tab:missions', 'layer:trade']) {
        assert.ok(targets.includes(need), `catalog lacks ${need}: ${targets.join(' ')}`);
    }
    assert.ok(!targets.includes('act:build'), 'recruitment requires an area selection');
    // Orders that execute at once are labelled so; none of them point at a panel.
    assert.doesNotMatch(html, /data-catalog-act="realm" data-target="stability"/);
    assert.doesNotMatch(html, /data-catalog-act="realm" data-target="reserve"/);
    assert.doesNotMatch(html, /data-catalog-act="tab" data-target="info"/);
    assert.match(html, /data-catalog-act="cmd" data-target="refreshManpower" data-count="3"/);
    // The click handler turns a pick into a map order and a cmd into a command.
    const sent = [], picks = [];
    hud._onContent = c => sent.push(c); hud._onViewAction = (a, p) => picks.push([a, p]); const closeDialog = hud.closeDialog; hud.closeDialog = () => {};
    const press = dataset => hud._click({ target: { closest: sel => sel === 'button' ? { dataset, disabled: false } : null } });
    press({ catalogAct: 'pick', target: 'siege' });
    press({ catalogAct: 'cmd', target: 'refreshManpower', count: '3' });
    press({ catalogAct: 'cmd', target: 'explore' });
    assert.deepEqual(picks, [['pickArea', 'siege']]);
    assert.deepEqual(sent, [{ t: 'refreshManpower', count: 3 }, { t: 'explore' }]);
    hud.closeDialog = closeDialog;
});

test('a top-bar realm tool opens the live card in its own window and keeps it fresh across views', () => {
    setup();
    globalThis.document = { activeElement: null };
    let version = 1;
    const fakeCard = () => ({
        outerHTML: `<section class="realm-card" data-realm-card="stability">v${version}</section>`,
        cloneNode() { return this; }, querySelectorAll() { return []; }, querySelector() { return null; },
    });
    hud._els.realmPanel = { querySelector: sel => sel.includes('stability') ? fakeCard() : null };
    const dialog = { open: false, showModal() { this.open = true; }, close() { this.open = false; }, classList: { remove() {} } };
    hud._els.dialog = dialog;
    hud._els.dialogBody = { innerHTML: '', querySelector(sel) { return this.innerHTML.includes(sel.replace(/[\[\]]/g, '').replace('=', '=')) || this.innerHTML.includes('data-realm-dialog="stability"') ? {} : null; } };
    const opened = [];
    hud.setTab = tab => opened.push(tab);
    assert.equal(hud.openRealmCard('stability'), true);
    assert.equal(dialog.open, true, 'the card opens as a window');
    assert.deepEqual(opened, [], 'no jump to the side panel');
    assert.match(hud._els.dialogBody.innerHTML, /data-realm-dialog="stability"/);
    assert.match(hud._els.dialogBody.innerHTML, /v1/);
    version = 2;
    hud._refreshRealmDialog();
    assert.match(hud._els.dialogBody.innerHTML, /v2/, 'a new view redraws the open window');
    hud.closeDialog();
    assert.equal(hud._dialogRealmCard, null);
});

test('automatic draw exposes deck choices and never shows manual phase advance', () => {
    const actions=setup(), nodes={};
    hud.root.querySelector = key => nodes[key] ||= {textContent:'',innerHTML:'',hidden:false,setAttribute(){}};
    hud._els={handCards:{innerHTML:''}, hand:{classList:{remove(){}}}};
    hud._handOpen=true; hud._handKey=''; hud._keepCost=0;
    hud._view={turn:{phase:'draw'},seats:[{seat:0,you:true}],action:{passed:[]},draw:{flow:{stage:'choose',initial:true,remaining:2,canChoose:true,available:{ADM:true,DIP:false,MIL:true},kept:0}}};
    hud.setHand([]);
    const selector=nodes['[data-draw-selector]'];
    assert.equal(selector.hidden,false); assert.match(selector.innerHTML,/data-draw-deck="ADM"/); assert.match(selector.innerHTML,/data-draw-deck="DIP" disabled/);
    hud.setControls({phase:'draw',isHost:true,canDraw:true});
    assert.equal(actions.draw.hidden,true); assert.equal(actions.phase.hidden,true);
    hud._view.draw.flow={stage:'missions',canFinishMissions:true,initial:false}; hud.setHand([]);
    assert.match(selector.innerHTML,/data-open-tab="missions"/); assert.match(selector.innerHTML,/data-finish-missions/);
});


test('deck selector is in the bottom action bar and does not reopen a collapsed hand', () => {
    const source = readFileSync(new URL('../js/eu/EUHud.js', import.meta.url), 'utf8');
    const hand = source.indexOf('<section id="eu-hand"');
    const footer = source.indexOf('<footer id="eu-actions">', hand);
    const selector = source.indexOf('data-draw-selector hidden', hand);
    const footerEnd = source.indexOf('</footer>', footer);
    assert.ok(hand < footer && footer < selector && selector < footerEnd);
    assert.doesNotMatch(source, /выбор колоды находится над рукой/);
    setup();
    const nodes = {};
    hud.root.querySelector = key => nodes[key] ||= { textContent:'', innerHTML:'', hidden:false, setAttribute() {} };
    hud._els = { handCards:{ innerHTML:'' }, hand:{ classList:{ remove() { throw Error('hand was reopened'); } } } };
    hud._handOpen = false; hud._handKey = ''; hud._keepCost = 0;
    hud._view = { turn:{ phase:'draw' }, draw:{ flow:{ stage:'choose', initial:true, remaining:3, canChoose:true, available:{ ADM:true,DIP:true,MIL:true } } } };
    hud.setHand([]);
    assert.equal(hud._handOpen, false);
    assert.equal(nodes['[data-draw-selector]'].hidden, false);
    assert.match(nodes['[data-draw-selector]'].innerHTML, /data-draw-deck="ADM"/);
});

test('battle-only cards are labeled accurately while regular and MIL-10 cards are not', () => {
    setup();
    hud._els = {handCards:{innerHTML:''}, hand:{classList:{remove(){}}}};
    hud._handOpen=true; hud._handKey=''; hud._keepCost=0;
    hud._view={turn:{phase:'action'}};
    const cards = [
        {instance:'battle',id:'MIL-01-1',title:'Battle',deck:'MIL',type:'Battle Action',paid:true,canPlay:false},
        {instance:'ordinary',id:'ADM-01-1',title:'Regular',deck:'ADM',type:'',paid:true,canPlay:false},
        {instance:'special',id:'MIL-10-1',group:'MIL-10',title:'Special',deck:'MIL',type:'Battle Action',paid:true,canPlay:false},
        {instance:'unpaid',id:'MIL-02-1',title:'Unpaid',deck:'MIL',type:'Battle Action',paid:false},
    ];
    hud.setHand(cards);
    const html=hud._els.handCards.innerHTML;
    assert.equal((html.match(/Используется только в бою/g)||[]).length,1);
    assert.equal((html.match(/В руке/g)||[]).length,2);
    assert.match(html,/data-card-keep="true"/);
    hud._view.turn.phase='cleanup'; hud.setHand(cards);
    assert.doesNotMatch(hud._els.handCards.innerHTML,/Используется только в бою/);
});

test('hand card advisor summaries show resource icons instead of power abbreviations', () => {
    setup();
    hud._els = {handCards:{innerHTML:''}, hand:{classList:{remove(){}}}};
    hud._handOpen = true; hud._handKey = ''; hud._keepCost = 0;
    hud._view = {turn:{phase:'action'}};
    const cards = ['adm','dip','mil'].map((type, i) => ({
        instance:'advisor' + i, id:'test' + i, title:'Card', deck:'ADM', paid:true, canPlay:false,
        character:{kind:'advisor', name:'Advisor ' + i, type, skill:i + 1, upkeep:i + 1},
    }));
    cards.push({instance:'leader',id:'leader',title:'Leader',deck:'MIL',paid:true,character:{kind:'leader', name:'Leader',skills:{adm:1,dip:2,mil:3}}});
    hud.setHand(cards);
    const subtitles = [...hud._els.handCards.innerHTML.matchAll(/<small class="card-character">([\s\S]*?)<\/small>/g)].map(m => m[1]);
    assert.equal(subtitles.length,4);
    for (const [i, type] of ['adm','dip','mil'].entries()) {
        assert.match(subtitles[i], new RegExp('eu-tok-' + type));
        assert.match(subtitles[i], /eu-tok-ducat/);
        assert.match(subtitles[i], new RegExp('<b>\\+' + (i+1) + '<\\/b>'));
        assert.match(subtitles[i], /<svg/);
        assert.doesNotMatch(subtitles[i], /УПР|ДИП|ВОЕН|\dд\./);
    }
    assert.match(subtitles[3], /1\/2\/3/);
});

test('hand cards carry an appoint shortcut with role, cost and gate reasons', () => {
    setup();
    hud._els = {handCards:{innerHTML:''}, hand:{classList:{remove(){}}}};
    hud._handOpen = true; hud._handKey = ''; hud._keepCost = 0;
    hud._view = {seats:[{seat:0, you:true}], turn:{phase:'action'}, battles:[],
        mats:{0:{hasPassed:false, ducats:10, monarch:{mil:5}, general:null, admiral:null, advisors:[]}}};
    const cards = [
        {instance:'adv1', id:'ADM-01-2', title:'Advisor card', deck:'ADM', paid:true, canPlay:true,
         character:{kind:'advisor', name:'Adam', type:'adm', upkeep:2}},
        {instance:'gen1', id:'ADM-01-1', title:'Leader card', deck:'ADM', paid:true, canPlay:true,
         character:{kind:'leader', name:'Francisco', appoint:1}},
        {instance:'plain', id:'DIP-01', title:'Plain card', deck:'DIP', paid:true, canPlay:true},
    ];
    hud.setHand(cards);
    let html = hud._els.handCards.innerHTML;
    // Only character cards grow the row, and it sits under the play row as a sibling.
    assert.equal((html.match(/hand-card-appoint"/g) || []).length, 2);
    assert.doesNotMatch(html, /data-card-appoint="plain"/);
    assert.match(html, /<\/div><div class="hand-card-actions hand-card-appoint">/);
    assert.match(html, /data-card-appoint="adv1" data-appoint-as="advisor" title="Малое действие — не тратит ход"/);
    assert.match(html, /data-card-appoint="gen1" data-appoint-as="general" title="Малое действие/);
    assert.match(html, /Назначить советником/);
    assert.match(html, /Назначить полководцем/);
    // A pass flips the button without any change to the hand itself — the key
    // carries the gate state, so no _handKey reset may be needed here.
    hud._view.mats[0].hasPassed = true;
    hud.setHand(cards);
    assert.match(hud._els.handCards.innerHTML, /data-card-appoint="adv1" data-appoint-as="advisor" disabled title="После паса назначение недоступно\."/);
    // An open battle blocks it.
    hud._view.mats[0].hasPassed = false;
    hud._view.battles = [{id:'B1', open:true}];
    hud.setHand(cards);
    assert.match(hud._els.handCards.innerHTML, /data-card-appoint="adv1"[^>]*disabled title="Сначала завершите бой\."/);
    // Free general slot first; a taken one falls back to admiral.
    hud._view.battles = [];
    hud._view.mats[0].general = {name:'X'};
    hud.setHand(cards);
    html = hud._els.handCards.innerHTML;
    assert.match(html, /data-card-appoint="gen1" data-appoint-as="admiral" title=/);
    assert.match(html, /Назначить адмиралом/);
    // Both command slots taken → disabled with the court panel's reason.
    hud._view.mats[0].admiral = {name:'Y'};
    hud.setHand(cards);
    assert.match(hud._els.handCards.innerHTML, /data-card-appoint="gen1" data-appoint-as="general" disabled title="Сначала снимите действующего полководца\."/);
    // Price short — the server's forward wording, never «недостаточно»/«не хватает».
    hud._view.mats[0].general = null;
    hud._view.mats[0].admiral = null;
    hud._view.mats[0].ducats = 1;
    hud._view.mats[0].monarch.mil = 0;
    hud.setHand(cards);
    html = hud._els.handCards.innerHTML;
    assert.match(html, /data-card-appoint="adv1" data-appoint-as="advisor" disabled title="Нужно 2 дуката"/);
    assert.match(html, /data-card-appoint="gen1" data-appoint-as="general" disabled title="Нужно 1 военной власти"/);
    assert.doesNotMatch(html, /недостаточно|не хватает/i);
    // A same-type advisor already in service (type compare is case-insensitive).
    hud._view.mats[0].ducats = 10;
    hud._view.mats[0].monarch.mil = 5;
    hud._view.mats[0].advisors = [{type:'ADM'}];
    hud.setHand(cards);
    assert.match(hud._els.handCards.innerHTML, /data-card-appoint="adv1" data-appoint-as="advisor" disabled title="Советник этого типа уже назначен\."/);
    // Outside the action phase.
    hud._view.mats[0].advisors = [];
    hud._view.turn.phase = 'cleanup';
    hud.setHand(cards);
    assert.match(hud._els.handCards.innerHTML, /disabled title="Назначение доступно в фазе действий\."/);
    // The initial card-draw settle allows the minor action (server setup gate).
    hud._view.turn.phase = 'draw';
    hud._view.draw = {flow:{initial:true, stage:'settle'}};
    hud.setHand(cards);
    html = hud._els.handCards.innerHTML;
    assert.doesNotMatch(html, /data-card-appoint="adv1"[^>]*disabled/);
    assert.match(html, /data-card-appoint="adv1" data-appoint-as="advisor" title="Малое действие/);
    // A view without mats still renders the row, enabled (no crash).
    hud._view = {turn:{phase:'action'}};
    hud.setHand(cards);
    html = hud._els.handCards.innerHTML;
    assert.match(html, /data-card-appoint="adv1" data-appoint-as="advisor" title="Малое действие/);
});

test('appoint shortcut click sends the appoint command without opening the card', () => {
    setup();
    hud._els = {handCards:{innerHTML:''}, hand:{classList:{remove(){}}}, dialog:{open:false}};
    hud._handOpen = true; hud._handKey = ''; hud._keepCost = 0;
    hud._view = {seats:[{seat:0, you:true}], turn:{phase:'action'}, battles:[],
        mats:{0:{hasPassed:false, ducats:10, monarch:{mil:5}, general:null, admiral:null, advisors:[]}}};
    const cards = [{instance:'adv1', id:'ADM-01-2', title:'Advisor card', deck:'ADM', paid:true, canPlay:true,
        character:{kind:'advisor', name:'Adam', type:'adm', upkeep:2}}];
    hud.setHand(cards);
    let sent = null;
    hud._onContent = cmd => { sent = cmd; };
    const btn = {dataset:{cardAppoint:'adv1', appointAs:'advisor'}, disabled:false};
    hud._click({target:{closest: sel => sel === 'button' ? btn : null}});
    assert.deepEqual(sent, {t:'appoint', instance:'adv1', as:'advisor'});
    // The shortcut never dives into the card dialog.
    assert.equal(hud._els.dialog.open, false);
});

test('map hint bindings show the codex without selecting the underlying city', () => {
    setup();
    const h = Object.assign(Object.create(hud), {_mapHintRoot:null, _mapHintHandlers:null});
    const handlers = {};
    const root = {addEventListener(type, fn, capture){handlers[type] = {fn,capture};}, contains: () => true};
    const selected = [], events = [];
    h._showCodexFor = (element, pinned) => selected.push([element.dataset.term,pinned]);
    h._cancelCodexHover = () => {};
    h._codexOver = () => events.push('over'); h._codexOut = () => events.push('out');
    h.bindMapHints(root); h.bindMapHints(root);
    assert.equal(handlers.click.capture,true);
    handlers.mouseover.fn({}); handlers.mouseout.fn({}); assert.deepEqual(events,['over','out']);
    const marker = {dataset:{term:'goldProvince'}};
    const target = {closest: () => marker}; let stopped=0, prevented=0;
    const event = {type:'click', target, stopPropagation(){stopped++;}, preventDefault(){prevented++;}};
    handlers.click.fn(event);
    assert.deepEqual(selected,[['goldProvince',true]]); assert.equal(stopped,1); assert.equal(prevented,1);
    handlers.keydown.fn({...event,type:'keydown',key:'Enter'});
    assert.equal(selected.length,2);
});
