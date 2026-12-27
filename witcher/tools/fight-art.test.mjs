// Экран боя: оба портрета — одна и та же рамка (ширина и высота), каждый по центру своей колонки.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../client/style.css', import.meta.url), 'utf8');
const rule = (start) => {
    const at = css.indexOf(start);
    assert.notEqual(at, -1, `нет правила ${start}`);
    return css.slice(at, css.indexOf('}', at));
};

test('бой: портрет монстра того же размера, что мой, — общая ширина и высота', () => {
    assert.match(rule('#fight .fart, #fight .fart.fart-mon'), /width: min\(100%, var\(--fart-w, 100%\)\)/);
    const desk = rule('#fight .me .fart, #fight .mon .fart, #fight .mon .fart.fart-mon');
    assert.match(desk, /width: min\(100%, var\(--fart-w\)\)/, 'одна ширина на оба портрета');
    assert.match(desk, /height: var\(--fart-h\)/, 'одна высота на оба портрета');
    // Ширина берётся из моей колонки, а не из ширины колонки противника (она шире под текст способности).
    assert.match(rule('#fight, #fight.vuln'), /--fart-w: calc\(var\(--col-me\) - 16px\)/);
    assert.match(rule('#fight, #fight.vuln'), /grid-template-columns: var\(--col-me\) minmax\(0, 1fr\)/);
});

const bars = readFileSync(new URL('../client/fightbars.js', import.meta.url), 'utf8');

test('бой: портрет вписан целиком, окно его не режет', () => {
    // Окно боя любой формы: арт вписывается целиком (contain) поверх затемнённой копии себя,
    // поэтому голова не может оказаться за краем кадра.
    const r = rule('#fight .fart, #fight .fart.fart-mon');
    assert.match(r, /background-size: contain, cover, cover/);
    assert.match(r, /background-position: center, center, center/);
    assert.doesNotMatch(r, /center top/);
    // Кадр одинаков для всех школ: никаких отдельных сдвигов на школу.
    assert.doesNotMatch(bars, /HEAD_POS/);
    // Картинки версионированы: сервер отдаёт их с max-age=3600, без ?v новый арт залипнет в браузере.
    // Штамп сборки один на весь клиент (ctx.js), его же берут арты карт в cards.js.
    assert.match(bars, /stamped\(`assets\/planshets\//);
    const ctx = readFileSync(new URL('../client/ctx.js', import.meta.url), 'utf8');
    assert.match(ctx, /export const stamped = \(url\) => `\$\{url\}\?v=\$\{BUILD\}`/);
    assert.doesNotMatch(bars, /ART_V/);
});

test('бой: оба портрета по центру своей колонки', () => {
    assert.match(rule('#fight .fart, #fight .fart.fart-mon'), /margin-inline: auto/);
    assert.match(rule('#fight .me .fart, #fight .mon .fart, #fight .mon .fart.fart-mon'), /align-self: center/);
});

const fight = readFileSync(new URL('../client/fight.js', import.meta.url), 'utf8');

test('бой: рамка монстра облегает арт, а не стоит шире него', () => {
    // Иллюстрации монстров вырезаны по печатной карте и каждая своей пропорции: в общей рамке
    // (ширина колонки, высота --fart-h) узкий арт стоял с чёрными полосами по бокам. Поэтому
    // портрет монстра — сам <img>, а рамка берёт размер от него.
    assert.match(fight, /class="fart-art"/);
    assert.match(fight, /src="\$\{artUrl\(/);
    const hug = rule('#fight .mon .fart.fart-mon, #fight .fart.fart-mon');
    assert.match(hug, /width: auto/);
    assert.match(hug, /height: auto/);
    assert.match(hug, /background-image: none/, 'картинка — в <img>, фон не нужен');
    // Иначе колонка растягивает рамку на всю ширину и полосы по бокам возвращаются.
    assert.match(hug, /align-self: center/);
    const art = rule('#fight .fart .fart-art');
    // Высота та же, что у моего портрета; ширина — от пропорций картинки, по ней и облегает рамка.
    assert.match(art, /max-height: calc\(var\(--fart-h[^)]*\)[^)]*\) - 4px\)/, 'портреты одной высоты (за вычетом рамки)');
    assert.match(art, /width: auto/);
    assert.match(art, /object-fit: contain/);
    // Общая ширина остаётся у моего портрета: его бюст режется 4:3 под эту рамку.
    const desk = rule('#fight .me .fart, #fight .mon .fart, #fight .mon .fart.fart-mon');
    assert.match(desk, /width: min\(100%, var\(--fart-w\)\)/);
    assert.match(desk, /height: var\(--fart-h\)/);
});
