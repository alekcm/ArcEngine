// Card panels tell only what the seat may know: no terrain under a player's location, the monster
// panel counts my own tokens, and the plan bar outside my turn has no button — it starts by itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('карточка игрока: у локации нет типа местности (только название)', () => {
    const hud = read('client/hud.js');
    const row = hud.slice(hud.indexOf('const locRow ='), hud.indexOf('const tracks ='));
    assert.match(row, /class="pl-loc"/, 'локация остаётся кнопкой «показать на карте»');
    assert.doesNotMatch(row, /<small class="c-/, 'тип местности у локации игрока не пишется');
});

test('панель чудовищ: жетон уязвимости и жетон выслеживания — разные подписи, оба видны сразу', () => {
    const hud = read('client/hud.js');
    assert.match(hud, /monsterTokens\(v, slot\.terrain, S\.you\)/, 'жетоны считаются относительно моего места');
    assert.match(hud, /Жетон уязвимости — /, 'подпись жетона уязвимости');
    assert.match(hud, /Жетон выслеживания — /, 'подпись жетона выслеживания');
    assert.doesNotMatch(hud, /Жетон выслеживания — [^`]*уязвимост/, 'уязвимость не называется выслеживанием');
});

test('панель чудовищ: подсветка жетона следа — только мой жетон', () => {
    const hud = read('client/hud.js');
    assert.match(hud, /const traces = tracePresent == null \? '' :/, 'подсветка рисуется по своему признаку');
    const tokens = read('client/monster-tokens.mjs');
    assert.match(tokens, /trail: !!\(mine && mine\.trackTokens && mine\.trackTokens\[terrain\]\)/, 'trail — только мой жетон следа');
});

test('полоса заготовки: вне хода нет кнопки «Заготовить», вместо неё подсвеченное оповещение', () => {
    const plan = read('client/plan.js');
    assert.doesNotMatch(plan, /pbStart/, 'кнопки запуска заготовки больше нет');
    assert.match(plan, /class="pb-wait" role="status"/, 'оповещение о идущей заготовке');
    assert.match(plan, /if \(!mine && !myPrompt && !PLAN\.mode && PLAN\.pending !== turnKey\) \{ PLAN\.pending = turnKey; if \(!startPlan\(\)\) PLAN\.pending = ''; \}/, 'репетиция начинается сама, один раз на ход');
    const css = read('client/style.css');
    assert.match(css, /#planbar \.pb-wait/, 'у оповещения свой стиль');
});

test('журнал: ожидание чужого выбора пишется всем с именем игрока', () => {
    const flow = read('shared/engine/flow.mjs');
    assert.match(flow, /log\(state, `Ждём: \$\{seat\.name\} — \$\{short\}`, \{ kind: 'wait', seat: p\.seat \}\)/, 'строка «Ждём: кто — что»');
    assert.match(flow, /if \(!seat \|\| seat\.bot\) return;/, 'боты не объявляются — они отвечают сразу');
    const css = read('client/style.css');
    assert.match(css, /#log div\.wait/, 'ожидание выделено в журнале');
});
