import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

function lobby() {
    const registry = new Map(), sent = [];
    class El {
        constructor() { this.children = []; this.value = ''; this.dataset = {}; this.style = {}; this.innerHTML = ''; this.textContent = ''; this.hidden = false; this.disabled = false; this.classList = { toggle() {}, add() {}, remove() {} }; }
        get options() { return this.children; }
        appendChild(el) { this.children.push(el); return el; }
        querySelector(sel) { if (!registry.has(sel)) registry.set(sel, new El()); return registry.get(sel); }
        querySelectorAll() { return []; }
        addEventListener() {} setAttribute() {} focus() {} scrollIntoView() {}
    }
    const document = { body: new El(), activeElement: null, createElement: () => new El(), addEventListener() {} };
    const net = { code: 'TEST', state: 'on' };
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js'], { document, EUNet: net });
    const hud = env.get('EUHud'); hud.init(); hud.onLobby((action, payload) => sent.push({ action, ...payload }));
    const view = { phase: 'lobby', opts: { scenario: 'S2-01' }, seats: [{ seat: 0, you: true, host: true, realm: 'england', ready: false }],
        missionChoice: { picks: 2, chosen: [], options: [
            { id: 'a', title: 'Mission A', prestige: 1, requirement: '<printed text>' },
            { id: 'b', title: 'Mission B', prestige: 2, requirement: 'B' },
            { id: 'c', title: 'Mission C', prestige: 3, requirement: 'C' },
        ] } };
    hud.showLobby(view, true);
    return { hud, view, sent, net, env, el: sel => registry.get(sel) };
}

test('lobby exposes all thirty-two Book I–IV scenarios and the selected scenario roster', () => {
    const { hud, el } = lobby();
    assert.match(hud.root.innerHTML, /<option value="S2-01"[^>]*>S2-01 ·/);
    assert.match(hud.root.innerHTML, /<option value="S3-08"[^>]*>S3-08 ·/);
    assert.match(hud.root.innerHTML, /<option value="S4-10"[^>]*>S4-10 ·/);
    assert.equal((hud.root.innerHTML.match(/<option value="S[1-4]-/g) || []).length, 32);
    assert.deepEqual(hud._els.lobbyRealm.options.map(o => o.value), ['ottomans', 'france', 'castile', 'england', 'austria', 'poland']);
    assert.doesNotMatch(hud.root.innerHTML, /data-lobby-realm/, 'no scenario-realm dropdown: the roster tiles are the only realm choice');
    assert.match(el('[data-lobby-brief]').innerHTML, /Цель.*Больше всего престижа/);
    assert.match(el('[data-lobby-brief]').innerHTML, /Особые правила/);
    assert.match(hud.root.innerHTML, /6 держав/);
    assert.doesNotMatch(hud.root.innerHTML, /2–4/);
});

test('the lobby starts without missions; the Realm chooses them at the table over the open map', () => {
    const { hud, view, el } = lobby();
    assert.equal(el('[data-lobby-start]').disabled, false);
    assert.match(el('[data-lobby-start]').innerHTML, /Начать S2-01/);
    assert.equal(el('#eu-mission-pick').hidden, true, 'no mission panel in the lobby');
    assert.equal(el('[data-lobby-missions]').hidden, true);
    hud.enterSetupStage();
    assert.equal(el('#eu-setup').hidden, false);
    assert.equal(el('[data-lobby-missions]').hidden, true, 'the setup stage carries no mission choice either');
    assert.equal(el('[data-setup-start]').disabled, false);
    // At the table the choice appears as its own panel and locks only its confirm button.
    view.phase = 'play'; view.missionChoice.inGame = true; hud.showLobby(view, true);
    assert.equal(el('#eu-setup').hidden, true);
    assert.equal(el('#eu-mission-pick').hidden, false);
    assert.equal(el('[data-lobby-missions]').hidden, false);
    assert.match(el('[data-lobby-missions]').innerHTML, /&lt;printed text&gt;/);
    assert.equal(el('[data-mission-confirm]').disabled, true);
    view.missionChoice.chosen = ['a']; hud.showLobby(view, true);
    assert.equal(el('[data-mission-confirm]').disabled, true);
    view.missionChoice.chosen = ['a', 'c']; hud.showLobby(view, true);
    assert.equal(el('[data-mission-confirm]').disabled, false);
    hud._click({ target: { closest: sel => sel === 'button' ? { dataset: { missionConfirm: '' }, disabled: false } : null } });
    assert.equal(hud._missionPending.confirm, true);
    assert.equal(el('[data-mission-confirm]').disabled, true, 'waiting for the server');
    view.missionChoice = null; hud.showLobby(view, true);
    assert.equal(el('#eu-mission-pick').hidden, true);
    assert.equal(hud._missionPending, null);
});

test('extra Monarch Power is distributed at the table, with the Missions, with bounded −/+ steppers, never a free number field', () => {
    const { hud, view, el, sent } = lobby();
    // In the lobby nothing asks for it any more: the lobby setup only knows province pairs.
    view.setupPower = { count: 4, cap: 6, base: 3, chosen: null };
    hud.showLobby(view, true);
    assert.equal(el('[data-lobby-setup]').hidden, true, 'no power steppers in the lobby');
    // At the table, the mission panel carries the power block first; the mission confirm waits for it.
    view.phase = 'play'; view.missionChoice.inGame = true; view.missionChoice.chosen = ['a', 'c'];
    view.setupPower = { count: 4, cap: 6, base: 3, chosen: null, inGame: true };
    hud.showLobby(view, true);
    assert.equal(el('#eu-mission-pick').hidden, false);
    const setup = el('[data-mission-power]');
    assert.equal(setup.hidden, false);
    assert.equal(el('[data-mission-confirm]').disabled, true, 'missions are accepted after the power is placed');
    assert.doesNotMatch(setup.innerHTML, /type="number"/);
    assert.match(setup.innerHTML, /data-setup-power-step="adm" data-setup-power-delta="-1" aria-label="−" disabled/);
    assert.match(setup.innerHTML, /Осталось распределить: 4/);
    hud._stepSetupPower('adm', 1); hud._stepSetupPower('adm', 1); hud._stepSetupPower('adm', 1);
    assert.equal(hud._powerDraft.adm, 3);
    hud._stepSetupPower('adm', 1);
    assert.equal(hud._powerDraft.adm, 3, 'cap − base bounds the stepper');
    assert.match(setup.innerHTML, /data-setup-power-step="adm" data-setup-power-delta="1" aria-label="\+" disabled/);
    assert.match(setup.innerHTML, /data-setup-power-apply class="primary" disabled/);
    hud._stepSetupPower('mil', 1); hud._stepSetupPower('mil', 1);
    assert.equal(hud._powerDraft.mil, 1, 'the printed count bounds the total');
    assert.match(setup.innerHTML, /Всё распределено/);
    assert.doesNotMatch(setup.innerHTML, /data-setup-power-apply class="primary" disabled/);
    hud._click({ target: { closest: sel => sel === 'button' ? { dataset: { setupPowerApply: '' }, disabled: false } : null } });
    assert.deepEqual(JSON.parse(JSON.stringify(sent.at(-1))), { action: 'power', power: { adm: 3, dip: 0, mil: 1 } });
    // Placed: the block goes away and the missions can be confirmed.
    view.setupPower = null; hud.showLobby(view, true);
    assert.equal(setup.hidden, true);
    assert.equal(el('[data-mission-confirm]').disabled, false);
    // A Scenario with extra Power but no mission picks still opens the panel for the power alone.
    view.missionChoice = null; view.setupPower = { count: 2, cap: 6, base: 3, chosen: null, inGame: true }; hud.showLobby(view, true);
    assert.equal(el('#eu-mission-pick').hidden, false);
    assert.equal(el('[data-mission-confirm]').hidden, true);
    assert.match(setup.innerHTML, /Осталось распределить: 2/);
});

test('mission selection waits for its own snapshot and cannot drop a previous pick on a double click', () => {
    const { hud, view, el, sent } = lobby();
    view.phase = 'play'; view.missionChoice.inGame = true; hud.showLobby(view, true);
    hud._chooseMission('a'); hud._chooseMission('b');
    assert.equal(sent.length, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(sent[0])), { action: 'missions', ids: ['a'] });
    assert.equal(el('[data-mission-confirm]').disabled, true);
    view.missionChoice.chosen = ['a']; hud.showLobby(view, true);
    assert.equal(hud._missionPending, null, 'acknowledged by the snapshot that carries the pick');
    hud._chooseMission('b');
    assert.deepEqual(JSON.parse(JSON.stringify(sent[1])), { action: 'missions', ids: ['a', 'b'] });
    hud.showLobby(view, false);
    assert.equal(el('#eu-mission-pick').hidden, true);
});

test('occupied realms are unavailable and changing realms clears a stale secret mission draft', () => {
    const { hud, view, el } = lobby();
    view.seats.push({ seat: 1, realm: 'france', ready: true }); hud.showLobby(view, true);
    assert.equal(hud._els.lobbyRealm.options.find(o => o.value === 'france').disabled, true);
    hud._chooseMission('a');
    view.seats[0].realm = 'castile'; hud.showLobby(view, true);
    assert.equal(hud._missionPending, null);
    assert.equal(hud._realmChoice, 'castile');
    hud.showLobby(view, false);
    assert.equal(el('[data-lobby-missions]').hidden, true);
});

test('an unconfigured room cannot masquerade as S2-01, and only the host sees apply-scenario', () => {
    const { hud, view, el } = lobby();
    view.opts.scenario = ''; hud.showLobby(view, true);
    assert.equal(el('[data-lobby-scenario-apply]').hidden, false);
    assert.equal(el('[data-lobby-missions]').hidden, true);
    assert.match(el('[data-lobby-status]').innerHTML, /сценарий ещё не выбран/);
    view.seats[0].host = false; hud.showLobby(view, true);
    assert.equal(el('[data-lobby-scenario-apply]').hidden, true);
    assert.equal(el('[data-lobby-scenario]').disabled, true);
    assert.equal(el('[data-lobby-ready]').disabled, true);
});


test('HUD reads the actual Age independently from the board year, including III in S1-05 and IV in S2-04', () => {
    const { hud, el } = lobby();
    for (const [age, roman] of [[1, 'I'], [2, 'II'], [3, 'III'], [4, 'IV']]) {
        hud.setTurn({ opts: { startYear: 1618 }, turn: { age, round: 2, phase: 'draw' }, seats: [] });
        assert.equal(el('[data-turn-age]').textContent, 'ЭПОХА ' + roman);
        assert.equal(el('[data-turn-year]').textContent, '1618');
        assert.equal(el('[data-turn-round]').textContent, 'Раунд 2');
    }
});

test('lobby scenario filters and bilingual descriptions cover all 32 playable scenarios and respect guest locks', () => {
    const { hud, view, sent, env, el } = lobby();
    const P = env.get('EUPresentation');
    const D = env.get('EU_DATA');
    const I = env.get('EUI18n');
    const playable = D.scenarios.scenarios.filter(s => /^S[1-4]-/.test(s.id));
    const filterIds = new Set(P.scenarioFilters.map(f => f.id));

    assert.equal(playable.length, 32);
    for (const sc of playable) {
        const m = P.scenarioMeta[sc.id];
        assert.ok(m, `missing scenarioMeta for ${sc.id}`);
        assert.ok(Array.isArray(m.tags) && m.tags.length > 0, `empty tags for ${sc.id}`);
        for (const tag of m.tags) assert.ok(filterIds.has(tag) && tag !== 'all', `unknown tag "${tag}" on ${sc.id}`);
        for (const field of ['badge', 'hook', 'summary', 'diff']) {
            assert.ok(m[field][0] && m[field][0].trim().length >= 4, `missing RU ${field} for ${sc.id}`);
            assert.ok(m[field][1] && m[field][1].trim().length >= 4, `missing EN ${field} for ${sc.id}`);
        }
    }
    // Every filter matches at least one scenario (no dead-end chips).
    for (const f of P.scenarioFilters) {
        const count = f.id === 'all' ? playable.length : playable.filter(s => P.scenarioMeta[s.id].tags.includes(f.id)).length;
        assert.ok(count > 0, `filter "${f.id}" matched 0 scenarios`);
    }

    // Initial state: 32 / 32, S2-01 description shown.
    assert.equal(el('[data-scenario-count]').textContent, '32 / 32');
    // No essay in the panel: the facts line sits in the "about the game" caption.
    assert.equal(el('#eu-scenario-note').hidden, true);
    assert.match(el('.lobby-caption small').textContent, /S2-01 .*1444 .*16 раундов .*6 держав/);
    assert.match(el('.lobby-caption b').textContent, /Вся Европа/);

    // Filter by "solo": 7 scenarios (with Book IV), auto-selects S1-06 and updates description + valid realm.
    hud._setScenarioFilter('solo');
    assert.equal(el('[data-scenario-count]').textContent, '7 / 32');
    assert.deepEqual(el('[data-lobby-scenario]').options.map(o => o.value), ['S1-06', 'S2-06', 'S2-07', 'S3-05', 'S3-06', 'S4-09', 'S4-10']);
    assert.equal(hud._scenarioChoice, 'S1-06');
    assert.match(el('[data-lobby-brief]').innerHTML, /Копенгаген/);
    assert.equal(sent.at(-1).action, 'scenario');
    assert.equal(sent.at(-1).scenario, 'S1-06');
    assert.equal(sent.at(-1).realm, 'brandenburg');

    // Clicking active filter toggles back to "all".
    hud._setScenarioFilter('solo');
    assert.equal(el('[data-scenario-count]').textContent, '32 / 32');

    // S1-05 explicitly clarifies the Bourbonic Plague pun (not a literal disease).
    hud._selectScenario('S1-05', true);
    assert.match(el('.lobby-caption b').textContent, /Тридцатилетняя война/);

    // Filter by "short": 8 scenarios (with Book IV); switching to S2-04 updates pluralization & EN switch keeps selection.
    hud._setScenarioFilter('short');
    assert.deepEqual(el('[data-lobby-scenario]').options.map(o => o.value), ['S1-00', 'S1-05', 'S2-04', 'S2-05', 'S3-02', 'S3-08', 'S4-02', 'S4-04']);
    hud._selectScenario('S2-04', true);
    assert.match(el('.lobby-caption small').textContent, /3 раунда/);
    assert.match(el('.lobby-caption small').textContent, /Эпоха IV/);
    I.set('en');
    assert.equal(hud._scenarioChoice, 'S2-04');
    assert.match(el('.lobby-caption small').textContent, /3 rounds/);
    assert.match(el('[data-scenario-filters]').innerHTML, /Short/);
    I.set('ru');

    // Guest cannot change filter or scenario and resets to host's scenario.
    view.opts.scenario = 'S1-03';
    view.seats[0].host = false;
    hud.showLobby(view, true);
    assert.equal(hud._scenarioChoice, 'S1-03');
    assert.equal(hud._scenarioFilter, 'all');
    assert.match(el('[data-scenario-filters]').innerHTML, /disabled/);
    assert.match(el('[data-scenario-list]').innerHTML, /disabled/);
    hud._setScenarioFilter('war');
    hud._selectScenario('S2-04', true);
    assert.equal(hud._scenarioChoice, 'S1-03');
    assert.equal(hud._scenarioFilter, 'all');
});

test('a fullscreen button sits in the HUD (lobby included) and toggles the page in and out of fullscreen', () => {
    const { hud, env } = lobby();
    assert.match(hud.root.innerHTML, /id="eu-fullscreen"[^>]*data-fullscreen/);
    const doc = env.get('document');
    const calls = [];
    doc.fullscreenElement = null;
    doc.documentElement = { requestFullscreen() { calls.push('enter'); doc.fullscreenElement = this; return Promise.resolve(); } };
    doc.exitFullscreen = () => { calls.push('exit'); doc.fullscreenElement = null; };
    assert.equal(hud.toggleFullscreen(), true);
    assert.equal(hud.toggleFullscreen(), true);
    assert.deepEqual(calls, ['enter', 'exit']);
});


test('room invite shows a complete link and hides without a room', () => {
    const {hud,env}=lobby(); env.ctx.URL=URL; env.ctx.location={href:'https://example.test/game?old=1#part',hostname:'example.test'};
    hud._renderInvite('AB23'); assert.equal(hud._els.invite.hidden,false);
    assert.equal(hud._els.inviteUrl.value,'https://example.test/game?room=AB23');
    hud._renderInvite(null); assert.equal(hud._els.invite.hidden,true);
    env.ctx.location={href:'http://localhost:3000/game',hostname:'localhost'};
    hud._renderInvite('AB23'); assert.match(hud._els.inviteNote.textContent,/только на вашем устройстве/);
});

test('undo button uses actual server history, not the sequence number', () => {
    const {hud,el}=lobby();
    const view={phase:'play',seq:1,undoAvailable:2,opts:{startYear:1444},turn:{age:1,round:1,phase:'action'},seats:[{seat:0,you:true,host:true}],log:[]};
    hud.setTurn(view); assert.equal(el('.top-undo').disabled,false);
    view.undoAvailable=0; view.seq=50; hud.setTurn(view); assert.equal(el('.top-undo').disabled,true);
});

test('lobby heading names the chosen scenario year, not a hardcoded 1444', () => {
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js']);
    const hud = env.get('EUHud');
    // No scenario chosen yet: the unnamed table opens in 1444.
    assert.match(hud._lobbySubtitle(), /1444/);
    // S3-08 opens in 1618, S1-04 in 1511: the heading follows the page.
    for (const id of ['S3-08', 'S1-04']) {
        hud._scenarioChoice = id;
        const year = env.get('EU_DATA').scenarios.scenarios.find(s => s.id === id).startYear;
        assert.match(hud._lobbySubtitle(), new RegExp(String(year)), id + ' → ' + year);
    }
    assert.doesNotMatch(hud._lobbySubtitle(), /\{year\}/, 'the placeholder is substituted');
});

test('final turn headline follows the table and keeps pending decision controls', () => {
    const { hud, el, view } = lobby();
    view.phase = 'play'; view.turn = {phase:'action', seat:2};
    view.seats = [0,1,2].map(seat => ({seat,realm:'realm'+seat}));
    view.action = {passed:[0],final:false};
    hud._view = view; hud._lobbyVisible = false; hud._positionActivityFeed = () => {};
    const guide = el('#eu-guide-banner');
    hud.setGuide(null,[]); assert.ok(guide.hidden);
    view.action.passed.push(1); view.action.final = true;
    hud.setGuide({text:'Решите событие', buttons:[{label:'Открыть',openTab:'events'}]},[]);
    assert.equal(guide.hidden,false); assert.match(guide.innerHTML,/СПАСОВАЛО ИГРОКОВ: 2\. ПОСЛЕДНИЙ ХОД В РАУНДЕ!/);
    assert.match(guide.innerHTML,/data-open-tab="events"/);
    view.turn.phase = 'peace'; hud.setGuide(null,[]); assert.ok(guide.hidden);
    view.turn.phase = 'action'; view.seats.splice(1,1); view.action = {passed:[0],final:false,twoPlayers:{extraTurns:{2:2}}};
    hud.setGuide(null,[]); assert.ok(guide.hidden);
    view.action.twoPlayers.extraTurns[2] = 1; hud.setGuide(null,[]);
    assert.equal(guide.hidden,false); assert.match(guide.innerHTML,/СПАСОВАЛО ИГРОКОВ: 1/);
});

test('mission tree distinguishes picks, remaining choices and the starting hand limit', () => {
    const {hud,view} = lobby(), choice=view.missionChoice;
    const list=[...choice.options,{id:'locked'}];
    const render = () => hud._missionTreeHtml(list,view.seats[0],choice);
    choice.chosen=['a'];
    assert.match(render(),/is-chosen" data-mission-node="A"/);
    assert.match(render(),/is-option" data-mission-node="B"/);
    assert.match(render(),/is-unavailable" data-mission-node="LOCKED"/);
    choice.chosen.push('b');
    assert.match(render(),/is-unavailable" data-mission-node="C"/);
});
