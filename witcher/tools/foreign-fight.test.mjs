// Чужой бой не занимает экран: стол остаётся рабочим, о бое говорит плашка сверху, а сам бой
// открывается только по клику и закрывается кнопкой «К столу».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../client/' + p, import.meta.url), 'utf8');

test('чужой бой: экран боя не открывается сам, вместо него плашка', () => {
    const fight = read('fight.js');
    assert.match(fight, /const foreign = !!f && !fightMine\(f\);/, 'бой, в котором я не дерусь, помечен как чужой');
    assert.match(fight, /if \(foreign && !S\.ui\.watchFight\) \{/, 'без нажатия «Смотреть бой» экран боя не показывается');
    assert.match(fight, /renderFightPeek\(v, f\);/, 'вместо него — плашка о бое');
    assert.match(fight, /export function fightMine\(f\) \{ return !!f && \(f\.seat === S\.you \|\| f\.att === S\.you \|\| f\.def === S\.you\); \}/, 'мой бой — тот, где я участник (в дуэли любой из двоих)');
});

test('чужой бой: плашка рассказывает, кто дерётся и чей ход, и умеет открыть бой', () => {
    const fight = read('fight.js');
    assert.match(fight, /class="pk-badge">Идёт бой</, 'плашка подписана');
    assert.match(fight, /class="pk-who">/, 'кто дерётся');
    assert.match(fight, /class="pk-turn">/, 'чей ход');
    assert.match(fight, /label: 'Смотреть бой'/, 'открыть бой можно по кнопке');
    assert.match(fight, /class="fback" id="fBack"/, 'в чужом бою есть «К столу»');
    assert.match(fight, /S\.ui\.watchFight = false; renderFight\(\); \}/, 'кнопка возвращает к столу');
});

test('чужой бой не блокирует мой стол: рука, действия, карта', () => {
    const ctx = read('ctx.js');
    assert.match(ctx, /export const fightOnScreen = \(v = S\.view\) => \{/, 'общий признак «бой на экране»');
    assert.match(ctx, /f\.def === S\.you \|\| !!S\.ui\.watchFight\)/, 'чужой бой занимает экран только после нажатия');
    const hud = read('hud.js');
    assert.match(hud, /if \(!p \|\| !p\.hand \|\| fightOnScreen\(v\)\) \{ el\.innerHTML = ''; return; \}/, 'рука рисуется, пока бой не на экране');
    assert.match(hud, /if \(!p \|\| !o \|\| fightOnScreen\(v\) \|\| v\.prompt \|\| v\.stage === 'over'\) \{/, 'кнопки действий тоже');
    const app = read('app.js');
    assert.match(app, /const myMoves = S\.options && S\.options\.acting && !fightOnScreen\(v\)/, 'карта подсвечивает мои ходы');
    assert.match(app, /if \(!S\.view \|\| fightOnScreen\(\)\) return;/, 'клик по карте работает');
});

test('плашка чужого боя висит сверху и не перекрывает стол', () => {
    const css = read('style.css');
    assert.match(css, /#fightpeek \{ position: fixed; top: 52px; left: 50%;/, 'маленькая плашка сверху по центру');
    assert.match(css, /#fight \.fback \{ position: fixed; top: 10px;/, '«К столу» на виду');
});
