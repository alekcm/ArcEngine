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
    hud._actions = Object.fromEntries(['draw', 'collect', 'bot', 'pass', 'move', 'build', 'siege', 'fight', 'retreat', 'phase']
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
    assert.equal(actions.pass.hidden, true);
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
    for (const key of ['trade', 'pass']) assert.equal(wraps[key].hidden, false, key + ' stays docked');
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
    // The Ideas button carries no figure — like Миссии/Религия/Двор, only the
    // ready-dot lights when an idea is affordable.
    assert.equal(nodes['[data-realm-tool="ideas"]'].textContent, '');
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
    for (const need of ['act:move', 'act:naval', 'act:trade', 'act:pass', 'act:fight', 'act:retreat',
        'pick:siege', 'pick:declareWar', 'pick:influence', 'pick:fabricate', 'cmd:explore', 'pick:colonize', 'pick:convert', 'pick:core',
        'cmd:refreshManpower', 'cmd:increaseStability', 'cmd:takeLoan', 'cmd:repayLoan', 'cmd:raiseAuthority',
        'realm:ideas', 'realm:court', 'tab:events', 'tab:diplo', 'tab:missions', 'layer:trade']) {
        assert.ok(targets.includes(need), `catalog lacks ${need}: ${targets.join(' ')}`);
    }
    assert.ok(!targets.includes('act:end'));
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

test('hand cards carry no appoint shortcut (appointment lives in the Court)', () => {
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
    // Appointment lives in the Court window: hand cards carry no appoint buttons.
    assert.doesNotMatch(html, /hand-card-appoint/);
    assert.doesNotMatch(html, /data-card-appoint/);
    assert.doesNotMatch(html, /недостаточно|не хватает/i);
    // No gate state brings the shortcut back onto the card.
    hud._view.mats[0].advisors = [{type:'ADM'}];
    hud.setHand(cards);
    assert.doesNotMatch(hud._els.handCards.innerHTML, /data-card-appoint/);
    hud._view = {turn:{phase:'action'}};
    hud.setHand(cards);
    assert.doesNotMatch(hud._els.handCards.innerHTML, /data-card-appoint/);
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

test('colonize dock badge tracks the local seat’s full pool, including zero when disabled', () => {
    const actions = setup(); actions.colonize = {};
    hud._view.you = { seat: 1 }; hud._view.mats = { 0: { colonists: 2 }, 1: { colonists: 7 } };
    const count = hud.root.querySelector('[data-colonist-count]');
    hud.setControls({ phase: 'action', canAct: true, canColonize: true });
    assert.equal(count.textContent, '7');
    hud._view.mats[1].colonists = 0;
    hud.setControls({ phase: 'action', canAct: true, canColonize: false });
    assert.equal(count.textContent, '0'); assert.equal(actions.colonize.disabled, true);
});

test('ideas mark only their researchers; milestones mark only scorers, in award order', () => {
    const view = { mats: { 0: { id: 'england', ideas: ['a'] }, 1: { id: 'france', ideas: [] },
        2: { id: 'castile', ideas: ['a'] } }, milestones: [{ id: 'm', title: 'Test', scored: [1, 0] }] };
    const marks = hud._ideaShields(view, 'a');
    const P = globalThis.EUPresentation;
    for (const id of ['england', 'castile']) assert.ok(marks.includes(P.shield(id)));
    assert.ok(!marks.includes(P.shield('france'))); assert.equal(hud._ideaShields(view, 'b'), '');
    const milestone = hud._milestonesHtml(view, 0);
    assert.ok(milestone.includes(P.shield('france')) && milestone.indexOf(P.shield('england')) > milestone.indexOf(P.shield('france')));
    assert.ok(!milestone.includes(P.shield('castile')));
});

test('milestone cards show the next prestige and printed reward as numbered icons', () => {
    for (const [kind, power, tone] of [['ducats', null, 'ducat'], ...['adm','dip','mil'].map(p => ['power', p, p])]) {
        const html = hud._milestonesHtml({ missions:{milestonePrestige:[5,3,1]}, milestones:[{
            title:'Test', scored:[1], reward:{kind, power, amount:2}
        }] }, 0);
        assert.match(html, /eu-tok-prestige[^>]*><b>\+3<\/b><svg/);
        assert.match(html, new RegExp(`eu-tok-${tone}[^>]*><b>\\+2</b><svg`));
    }
});

test('recruit preview prices allied and exhausted cubes and enforces money and mercenary limits', () => {
    const army = { reserve: { available: 2, regularAvailable: 1 }, mercenaryPerTurn: 2,
        prices: { infantry:{regular:2, allied:0, mercenary:4}, artillery:{regular:6, allied:null} },
        recruitLimits: { land:{A:5}, ports:{}, cannons:false, mercDiscount:1 } };
    const mat = { ducats: 3, monarch:{mil:1} };
    const quote = (type, count, mercenary=false, exhausted=0) => hud._recruitQuote(army, mat, [{type,count,mercenary}], 'A','',exhausted,1);
    assert.equal(quote('infantry',2).cost,2); assert.equal(quote('infantry',2).reason,'');
    assert.equal(quote('infantry',2,false,1).reason,'recruit.needDucats');
    assert.equal(quote('infantry',1,true).cost,3); assert.equal(quote('infantry',3,true).reason,'recruit.mercLimit');
    assert.equal(quote('artillery',1).reason,'recruit.needCannons');
    army.recruitLimits.cannons = true; assert.equal(quote('artillery',2).reason,'recruit.reserveLimit');
    mat.ducats = 10; assert.equal(quote('artillery',1).reason,'');
    mat.monarch.mil = 0; assert.equal(quote('infantry',1,true).reason,'recruit.needMil');
});
