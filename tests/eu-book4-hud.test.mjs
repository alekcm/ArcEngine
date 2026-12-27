import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

test('HUD shows only face-up struggles and public scenario markers', () => {
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js']);
    const hud = env.get('EUHud');
    assert.equal(hud._powerStrugglesHtml({}), '');
    const html = hud._powerStrugglesHtml({ powerStruggles: { active: ['PS-1'], upcoming: 'PS-3', draw: ['SECRET'] },
        battleground: ['SAXONY'], battlegroundProvinces: ['Praha'] });
    assert.match(html, /Praha|Прага/); assert.match(html, /SAXONY|Саксон/i);
    assert.doesNotMatch(html, /SECRET/);
    assert.match(html, /Активные|Active/); assert.match(html, /Следующая|Upcoming/);
});

test('HUD warns about manual and provisional face-up cards and displays their printed criteria', () => {
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js']);
    const hud = env.get('EUHud');
    const html = hud._powerStrugglesHtml({ powerStruggles: {
        active: ['PS-1', 'PSB-2'], upcoming: null,
        automation: { 'PS-1': { manualCriteria: true }, 'PSB-2': { provisionalAreas: true } },
    } });
    assert.match(html, /data-struggle-warning="PS-1"/);
    assert.match(html, /data-struggle-warning="PSB-2"/);
    assert.match(html, /не подсчитываются автоматически|not scored automatically/);
    assert.match(html, /приблизительны|approximate/);
    assert.match(html, /Pirate|пират/i);
    assert.match(html, /Indian Ocean|Индийск/i);
});
