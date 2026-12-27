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

test('бой: арт моего ведьмака кадрирован по центру, а не по макушке', () => {
    assert.match(rule('#fight .fart, #fight .fart.fart-mon'), /background-position: center;/, 'портрет по центру бокса');
    assert.doesNotMatch(rule('#fight .fart, #fight .fart.fart-mon'), /background-position: center top/);
});

test('бой: оба портрета по центру своей колонки', () => {
    assert.match(rule('#fight .fart, #fight .fart.fart-mon'), /margin-inline: auto/);
    assert.match(rule('#fight .me .fart, #fight .mon .fart, #fight .mon .fart.fart-mon'), /align-self: center/);
});
