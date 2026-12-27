// Optional Rules in the lobby: ONE «Опциональные правила» button opens a
// window listing the rules by name (never their OR# codes) with a text
// description each. Available in every Scenario, the tutorial included.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

function hud(env, sc) {
    const H = env.get('EUHud');
    const box = { hidden: false, innerHTML: '' };
    const ctx = Object.assign(Object.create(H), {
        root: { querySelector: () => box },
        _orChoice: null, _orFor: null, _orTouched: false, _orScenario: null,
        _els: { dialog: { open: false, showModal() { this.open = true; } }, dialogBody: { innerHTML: '' } },
        _dialogKind: null, _dialogCard: null,
        _lobbyConnected: false, _onLobby: null,
    });
    ctx._renderLobbyOptionalRules(sc);
    return { ctx, box };
}

const LAYER = ['js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js'];

test('the rule set is the core eight plus the Scenario-printed extras', () => {
    const env = loadScripts(LAYER);
    const H = env.get('EUHud'), D = env.get('EU_DATA');
    const byId = id => D.scenarios.scenarios.find(s => s.id === id);
    assert.deepEqual(JSON.parse(JSON.stringify(H._orCodes(byId('S1-00')))),
        ['OR8', 'OR9', 'OR10', 'OR11', 'OR12', 'OR13', 'OR14', 'OR15']);
    assert.deepEqual(JSON.parse(JSON.stringify(H._orCodes(byId('S4-05')))),
        ['OR8', 'OR9', 'OR10', 'OR11', 'OR12', 'OR13', 'OR14', 'OR15', 'OR17', 'OR18', 'OR19']);
});

test('the lobby shows one button with the active count, tutorial included', () => {
    const env = loadScripts(LAYER);
    const D = env.get('EU_DATA');
    for (const id of ['S1-00', 'S2-01', 'S4-05']) {
        const sc = D.scenarios.scenarios.find(s => s.id === id);
        const { box } = hud(env, sc);
        assert.match(box.innerHTML, /data-optional-rules-open/, id + ' has the button');
        assert.match(box.innerHTML, /Опциональные правила/, id + ' button label');
        const printed = (sc.rules && sc.rules.optionalRules) || [];
        assert.match(box.innerHTML, new RegExp('optional-rules-count">' + printed.length + '<'), id + ' default count = printed');
        assert.doesNotMatch(box.innerHTML, /data-or-pick/, id + ' no inline toggles anymore');
    }
});

test('the window names rules without OR# codes and describes each one', () => {
    const env = loadScripts(LAYER);
    const D = env.get('EU_DATA');
    const sc = D.scenarios.scenarios.find(s => s.id === 'S4-05');
    const { ctx } = hud(env, sc);
    ctx._openOptionalRules();
    const html = ctx._els.dialogBody.innerHTML;
    const visible = html.replace(/data-or-pick="[^"]*"/g, '');
    assert.doesNotMatch(visible, /OR\d+/, 'no OR# prefix anywhere visible');
    assert.match(html, /Агрессивные DNPR/);
    assert.match(html, /DNPR объявляют войну/);
    assert.match(html, /Имперская солидарность/);
    assert.match(html, /orule-recommended/, 'printed rules carry the recommendation mark');
    assert.equal(ctx._dialogKind, 'optionalRules');
});

test('toggling updates the count, the window and the payload', () => {
    const env = loadScripts(LAYER);
    const D = env.get('EU_DATA');
    const sc = D.scenarios.scenarios.find(s => s.id === 'S1-00');
    const { ctx, box } = hud(env, sc);
    assert.equal(ctx._optionalRulesPayload(), null, 'untouched sends nothing');
    ctx._openOptionalRules();
    ctx._toggleOptionalRule('OR9');
    assert.match(box.innerHTML, /optional-rules-count">1</);
    assert.match(ctx._els.dialogBody.innerHTML, /data-or-pick="OR9" aria-pressed="true"/);
    assert.deepEqual(JSON.parse(JSON.stringify(ctx._optionalRulesPayload())), { codes: ['OR9'] });
    ctx._toggleOptionalRule('OR9');
    assert.deepEqual(JSON.parse(JSON.stringify(ctx._optionalRulesPayload())), { codes: [] });
});
