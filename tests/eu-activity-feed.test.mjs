import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';
import { contentTable, plain } from './eu-content-support.mjs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Game = require('../js/eu/EUGame3D.js');

function hudFixture() {
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EULocaleRu.js', 'js/eu/EULocaleRuEvents.js', 'js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js'], { document: { activeElement: null } });
    const hud = env.get('EUHud');
    const dialog = { open: false, showModal() { this.open = true; } };
    hud._els = { botFeed: { hidden: true, innerHTML: '' }, dialog, dialogBody: { innerHTML: '' } };
    hud._lobbyVisible = false;
    const view = { opts: { startYear: 1444 }, mats: { 0: { id: 'france', bot: false }, 1: { id: 'england', bot: true } }, seats: [{ seat: 0, name: 'Анна', realm: 'france' }, { seat: 1, name: 'Бот', realm: 'england' }] };
    return { hud, view, env };
}

test('private draw and keep card ids never appear in other projections', () => {
    const T = contentTable();
    T.s.log.push({ seq: 1, seat: 0, kind: 'draw', data: { seat: 0, count: 2, cards: ['SECRET-1', 'SECRET-2'] } });
    T.s.log.push({ seq: 2, seat: 0, kind: 'keep', data: { seat: 0, card: 'SECRET-1', paid: 3 } });
    T.s.log.push({ seq: 3, seat: 0, kind: 'bot', data: { card: '01', action: 'Event' } });
    const self = T.View.build(T.s, 0).log, other = T.View.build(T.s, 1).log;
    assert.deepEqual(plain(self.find(x => x.kind === 'draw').data.cards), ['SECRET-1', 'SECRET-2']);
    assert.equal(other.find(x => x.kind === 'draw').data.count, 2);
    assert.equal(other.find(x => x.kind === 'draw').data.cards, undefined);
    assert.equal(other.find(x => x.kind === 'keep').data.card, undefined);
    assert.equal(other.find(x => x.kind === 'bot').data.card, '01');
});

test('feed processes humans and bots including multiple entries of one sequence once', () => {
    const shown = []; Game.hud = { formatLogEntry: row => row, pushBotFeed: row => shown.push(row) }; Game._feedSeen = null; Game._lastLogSeq = 0;
    const v = { mats: { 0: { id: 'france' }, 1: { id: 'england', bot: true } }, log: [], seats: [] };
    Game._emitBotFeed(v);
    v.log.push({ seq: 1, seat: 0, kind: 'research', data: { idea: 'x' } }, { seq: 1, seat: 1, kind: 'bot', data: { card: '01' } }, { seq: 1, seat: 1, kind: 'bot', data: { cmd: {} } });
    Game._emitBotFeed(v); Game._emitBotFeed(v);
    assert.equal(shown.length, 2); assert.equal(shown[0].kind, 'research'); assert.equal(shown[1].data.card, '01');
    v.log.push({ seq: 1, seat: 0, kind: 'event', data: {} }); Game._emitBotFeed(v); assert.equal(shown.length, 3);
});

test('event option and applied city are shown as independent clickable controls', () => {
    const { hud, view } = hudFixture();
    const row = { seq: 1, seat: 0, kind: 'event', data: { event: '404-2', title: 'The French Revolution', option: 'B', steps: [{ op: 'develop', targets: ['0:Paris'] }] } };
    const entry = hud.formatLogEntry(row, view.seats, view);
    assert.match(entry.detailHtml, /Текст события/); assert.match(entry.detailHtml, /data-map-kind="city"/); assert.match(entry.detailHtml, /Paris/);
    hud.pushBotFeed(entry);
    const html = hud._els.botFeed.innerHTML;
    assert.match(html, /Анна/); assert.match(html, /data-map-kind="city"/); assert.match(html, /data-activity-dismiss/);
    assert.doesNotMatch(html, /<button[^>]*>[^<]*<button/);
    hud._dismissActivity('1'); assert.equal(hud._els.botFeed.hidden, true);
});

test('research link opens the real localized idea text', () => {
    const { hud, view, env } = hudFixture();
    const face = env.get('EU_DATA').ideas.ideas[0];
    const entry = hud.formatLogEntry({ seat: 0, kind: 'research', data: { idea: face.title } }, view.seats, view);
    assert.match(entry.detailHtml, /data-activity-idea=/);
    hud.openActivityIdea(face.title); assert.equal(hud._els.dialog.open, true);
    assert.match(hud._els.dialogBody.innerHTML, new RegExp(face.id));
    assert.ok(hud._els.dialogBody.innerHTML.length > 100);
});
