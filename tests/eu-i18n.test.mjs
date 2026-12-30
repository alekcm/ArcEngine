// EUI18n.js — the EN/RU switch. The Russian table is the source of truth; the
// English table mirrors it, and a missing translation falls back to Russian
// rather than printing a key at the player.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const EUI18n = require('../js/eu/EUI18n.js');

function keysOf(lang) {
    return Object.keys(EUI18n.table[lang] || {});
}

test('the English table mirrors the Russian one exactly', () => {
    const ru = keysOf('ru'), en = keysOf('en');
    assert.ok(ru.length > 200, 'the dictionary is not empty');
    assert.deepEqual(en.slice().sort(), ru.slice().sort(), 'a key exists in only one language');
});

test('Russian is the default and survives a switch back', () => {
    EUI18n.set('ru');
    assert.equal(EUI18n.lang, 'ru');
    assert.equal(EUI18n.t('layer.trade'), 'Торговля');
    EUI18n.set('en');
    assert.equal(EUI18n.lang, 'en');
    assert.equal(EUI18n.t('layer.trade'), 'Trade');
    EUI18n.set('ru');
    assert.equal(EUI18n.lang, 'ru');
    assert.equal(EUI18n.t('layer.trade'), 'Торговля');
});

test('a missing English key falls back to Russian, an unknown key stays visible', () => {
    EUI18n.set('en');
    assert.equal(EUI18n.t('layer.political'), 'Realms');
    // A key added to the Russian table alone must not print as its own name.
    EUI18n.table.ru['__only_ru'] = 'Только русский';
    assert.equal(EUI18n.t('__only_ru'), 'Только русский');
    delete EUI18n.table.ru['__only_ru'];
    assert.equal(EUI18n.t('no.such.key'), 'no.such.key');
});

test('placeholders and plural forms are resolved', () => {
    EUI18n.set('ru');
    assert.equal(EUI18n.t('prompt.drawCost', { cost: 3 }), 'Цена каждой оставленной карты в дукатах: 3.');
    // The singular form carries its own number; the plural form is a suffix.
    assert.equal(EUI18n.tCount('info.areaCities', 1), '1 город');
    assert.equal('4 ' + EUI18n.tCount('info.areaCities', 4).trim(), '4 города');
    EUI18n.set('en');
    assert.equal(EUI18n.tCount('info.areaCities', 1), '1 city');
    assert.equal('4 ' + EUI18n.tCount('info.areaCities', 4).trim(), '4 cities');
});

test('toggle flips the language and onChange listeners hear it', () => {
    EUI18n.set('ru');
    const heard = [];
    const fn = next => heard.push(next);
    EUI18n.onChange(fn);
    EUI18n.toggle();
    assert.equal(EUI18n.lang, 'en');
    assert.deepEqual(heard, ['en']);
    EUI18n.toggle();
    assert.equal(EUI18n.lang, 'ru');
    assert.deepEqual(heard, ['en', 'ru']);
    EUI18n.set('ru');
});
