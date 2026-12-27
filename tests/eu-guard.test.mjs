// EU4: the "no spaghetti" gates. A gate only matters if it still bites, so every
// gate is fed a hand-written violation next to the real repository.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runGuards } from '../tools/eu-guard.mjs';

const real = () => runGuards();

test('настоящий репозиторий проходит все гейты', () => {
    const report = real();
    for (const [gate, problems] of Object.entries(report)) {
        assert.deepEqual(problems, [], `${gate}: ${problems.join('; ')}`);
    }
});

test('гейт single-source ловит запись состояния в обход EURules', () => {
    const report = runGuards({
        'js/eu/EUState.js': 'const EUState = { SHAPE: {} };',
        'js/eu/EUColonies.js': '',
        'js/eu/EURules.js': 'const EURules = {};',
        'js/eu/EUBad.js': 'function giveMoney(state) { state.ducats += 10; }',
    });
    assert.equal(report['single-source'].length, 1);
    assert.match(report['single-source'][0], /EUBad\.js: пишет ducats/);
});

test('гейт single-source ловит функцию-двойника правила', () => {
    const report = runGuards({
        'js/eu/EUState.js': '',
        'js/eu/EUColonies.js': '',
        'js/eu/EURules.js': '',
        'js/eu/EUShips.js': 'function buildShip() {}\nfunction buildShipInPort() {}',
    });
    assert.ok(report['single-source'].some(p => p.includes('двойник правила buildShip')));
});

test('гейт ui-writes ловит интерфейс, который сам считает правило', () => {
    const report = runGuards({
        'js/eu/EUApp.js': 'function go() { EURules.apply(state, {}); }\nfunction nope(state) { state.ducats = 4; }',
    });
    assert.ok(report['ui-writes'].some(p => p.includes('EUApp.js: вызывает EURules.apply')));
    assert.ok(report['ui-writes'].some(p => p.includes('EUApp.js: присваивает полю state')));
});

test('гейт ui-writes ловит сокет, открытый в обход EUNet', () => {
    const report = runGuards({ 'js/eu/EUUI.js': 'const ws = new WebSocket("ws://x");' });
    assert.ok(report['ui-writes'].some(p => p.includes('EUNet')));
});

test('гейт view-leak ловит поле состояния без решения о видимости', () => {
    const report = runGuards({
        'js/eu/EUState.js': "const EUState = { SHAPE: {\n    seq: 'public',\n    hand: 'pubic',\n    gold: 'public',\n}, };",
        'js/eu/EUView.js': "const EUView = { HIDDEN: ['seq'], USES: ['hand'], };",
    });
    assert.ok(report['view-leak'].some(p => p.includes('поле gold')), 'неучтённое поле найдено');
    assert.ok(report['view-leak'].some(p => p.includes('негодный класс') === false));
});

test('гейт intents ловит команду без схемы и команду без роли', () => {
    const report = runGuards({
        'js/eu/EUColonies.js': '',
        'js/eu/EURules.js': "EURules.add('good', { hint: 'x', fields: { a: 'int' }, apply(s) {} });\n" +
            "EURules.add('bare', { apply(s) {} });",
        'js/eu/EUView.js': "const EUView = { ACTIONS: { host: ['good'], player: [], spectator: [] } };",
    });
    assert.ok(report['intents'].some(p => p.includes('bare: нет схемы полей')));
    assert.ok(report['intents'].some(p => p.includes('bare: нет подсказки')));
    assert.ok(report['intents'].some(p => p.includes('bare: ни одна роль')));
    assert.ok(!report['intents'].some(p => p.includes('good:')));
});

test('гейт numbers ловит цену правила в файле правил', () => {
    const report = runGuards({
        'js/eu/EURulesData.js': 'const EURulesData = { UNITS: { infantry: { recruit: 2 } } };',
        'js/eu/EUColonies.js': '',
        'js/eu/EURules.js': 'function price() { return 6 + 2; }',
    });
    assert.ok(report.numbers.some(p => p.includes('EURules.js')), 'число вне EURulesData найдено');
    // A copy in the budget is the same failure: numbers live in one file.
    const copy = runGuards({
        'js/eu/EURulesData.js': 'const EURulesData = { UNITS: { infantry: { recruit: 2 } } };',
        'js/eu/EUBudget.js': 'function cost() { return 6 * 2; }',
    });
    assert.ok(copy.numbers.some(p => p.includes('EUBudget.js')), 'копия числа в бюджете найдена');
});

test('гейт intents ловит роль, которой разрешена несуществующая команда', () => {
    const report = runGuards({
        'js/eu/EUColonies.js': '',
        'js/eu/EURules.js': "EURules.add('good', { hint: 'x', fields: {}, apply(s) {} });",
        'js/eu/EUView.js': "const EUView = { ACTIONS: { host: ['good', 'ghost'], player: [], spectator: [] } };",
    });
    assert.ok(report['intents'].some(p => p.includes('несуществующую ghost')));
});

test('гейт debts ловит устаревший долг: данные пришли, а запись осталась', () => {
    const book = (debts) => JSON.stringify({ debts });
    const debt = (over) => Object.assign({
        id: 'DEBT-DATA-1', title: 't', need: 'n', blocks: 'b', fix: 'f', owner: 'данные',
        guard: { file: 'data/x.json', missing: ['EDIRNE'] },
    }, over);
    // The witness is already in the file: the debt is closed, the entry must go.
    const stale = runGuards({
        'EU4/transcription/DEBTS.json': book([debt({})]),
        'data/x.json': '{"areas":[{"name":"EDIRNE"}]}',
    });
    assert.ok(stale.debts.some(p => p.includes('данные пришли')), 'устаревший долг найден');
    // The witness is absent: the debt is real and the gate stays quiet.
    const live = runGuards({
        'EU4/transcription/DEBTS.json': book([debt({})]),
        'data/x.json': '{"areas":[{"name":"ANKARA"}]}',
    });
    assert.deepEqual(live.debts, []);
});

test('гейт debts не даёт долгу стать прозой', () => {
    const noGuard = runGuards({
        'EU4/transcription/DEBTS.json': JSON.stringify({ debts: [{ id: 'DEBT-DATA-1', title: 't',
            need: 'n', blocks: 'b', fix: 'f', owner: 'данные' }] }),
    });
    assert.ok(noGuard.debts.some(p => p.includes('машинной проверки')), 'долг без проверки найден');
    const blind = runGuards({
        'EU4/transcription/DEBTS.json': JSON.stringify({ debts: [{ id: 'DEBT-DATA-1', title: 't',
            need: 'n', blocks: 'b', fix: 'f', owner: 'данные',
            guard: { file: 'data/none.json', missing: ['X'] } }] }),
    });
    assert.ok(blind.debts.some(p => p.includes('guard.file не существует')), 'проверка в пустоту найдена');
    const badId = runGuards({
        'EU4/transcription/DEBTS.json': JSON.stringify({ debts: [{ id: 'dolzhok', title: 't',
            need: 'n', blocks: 'b', fix: 'f', owner: 'данные', guard: { file: 'data/x.json' } }] }),
        'data/x.json': '{}',
    });
    assert.ok(badId.debts.some(p => p.includes('DEBT-РАЗДЕЛ-N')), 'id проверяется');
});

test('гейт debts видит пришедшее поле ports', () => {
    const one = (extra) => JSON.stringify({ debts: [{ id: 'DEBT-PORT-1', title: 't', need: 'n',
        blocks: 'b', fix: 'f', owner: 'данные', guard: { file: 'data/a.json', missing_port_field: true } }],
        ...extra });
    const ports = runGuards({ 'EU4/transcription/DEBTS.json': one({}),
        'data/a.json': '{"areas":[{"name":"SCOTLAND","ports":["Aberdeen"]}]}' });
    assert.ok(ports.debts.some(p => p.includes('ports')), 'поле ports закрывает долг');
    const years = runGuards({ 'EU4/transcription/DEBTS.json': one({}),
        'data/a.json': JSON.stringify({ years: { 1444: { areas: [{ name: 'SCOTLAND', ports: ['Aberdeen'] }] } } }) });
    assert.ok(years.debts.some(p => p.includes('ports')), 'новый годовой формат тоже закрывает старый долг');
    const none = runGuards({ 'EU4/transcription/DEBTS.json': one({}),
        'data/a.json': '{"areas":[{"name":"SCOTLAND"}]}' });
    assert.deepEqual(none.debts, []);
});
