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
const map = (name) => {
    const at = bars.indexOf(`const ${name} = {`);
    assert.notEqual(at, -1, `нет таблицы ${name}`);
    const body = bars.slice(bars.indexOf('{', at) + 1, bars.indexOf('}', at));
    return new Map(body.split(',').map((x) => x.trim()).filter(Boolean).map((x) => {
        const [k, v] = x.split(':').map((y) => y.trim());
        return [k.replace(/^'|'$/g, ''), Number(v.replace(/^'|'$/g, ''))];
    }));
};

test('бой: у каждого портрета своя привязка по голове, а не по верхнему краю', () => {
    const art = map('SIDE_ART');
    const head = map('HEAD_POS');
    assert.ok(art.size >= 12, 'все школы с планшетами');
    for (const school of art.keys()) {
        assert.ok(head.has(school), `нет головы в кадре для школы ${school}`);
        assert.ok(head.get(school) >= 0 && head.get(school) <= 100, `кривая привязка у ${school}`);
    }
    // Позиция уходит в инлайновый стиль: она нужна только окну боя, у плиток ставок своя высокая картинка.
    assert.match(bars, /background-position:center \$\{HEAD_POS\[school\]\}%/);
});

test('бой: оба портрета по центру своей колонки', () => {
    assert.match(rule('#fight .fart, #fight .fart.fart-mon'), /margin-inline: auto/);
    assert.match(rule('#fight .me .fart, #fight .mon .fart, #fight .mon .fart.fart-mon'), /align-self: center/);
});
