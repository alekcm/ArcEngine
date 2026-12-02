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
        'js/eu/EURules.js': 'const EURules = {};',
        'js/eu/EUBad.js': 'function giveMoney(state) { state.ducats += 10; }',
    });
    assert.equal(report['single-source'].length, 1);
    assert.match(report['single-source'][0], /EUBad\.js: пишет ducats/);
});

test('гейт single-source ловит функцию-двойника правила', () => {
    const report = runGuards({
        'js/eu/EUState.js': '',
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
        'js/eu/EURules.js': "EURules.add('good', { hint: 'x', fields: {}, apply(s) {} });",
        'js/eu/EUView.js': "const EUView = { ACTIONS: { host: ['good', 'ghost'], player: [], spectator: [] } };",
    });
    assert.ok(report['intents'].some(p => p.includes('несуществующую ghost')));
});
