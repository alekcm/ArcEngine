// hud.test.mjs — the corner of the screen that answers "how hurt am I" and the top-bar popups.
//   node --test nemesis/tools/hud.test.mjs
// Two layout bugs, pinned down by their structure rather than by a screenshot:
//   * the Computer / Adaptations popups lived inside #topbar, and #topbar scrolls horizontally —
//     a scrolling box clips its children, so both popups were cut off at the bar's lower edge.
//     They are now lifted into #tbPop, a fixed layer that is not a child of the bar.
//   * health and injuries were only visible in the character sheet or in the players list. A band
//     in the lower-right corner shows them all the time.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = p => fs.readFileSync(new URL('../client/' + p, import.meta.url), 'utf8');
const html = read('index.html');
const css = read('style.css');
const app = read('app.js');
const cardsSrc = read('cards.js');
const soundSrc = read('sound.js');

test('HUD-01: the top-bar popup layer is outside the scrolling bar', () => {
    assert.match(html, /<div id="tbPop"/, 'the popup layer exists');
    const start = html.indexOf('<div id="topbar">'), pop = html.indexOf('id="tbPop"');
    assert.ok(start > 0 && pop > start, 'the layer comes after the bar opens');
    const between = html.slice(start, html.lastIndexOf('<div', pop));
    const open = (between.match(/<div/g) || []).length, close = (between.match(/<\/div>/g) || []).length;
    assert.equal(open, close, '#tbPop is not inside #topbar (its scrolling box would clip it)');
});

test('HUD-02: the copy inside the bar never opens by itself, and the bar drives the layer', () => {
    assert.match(css, /#topbar \.ipop\s*\{\s*display:\s*none/, 'the clipped copy is hidden');
    assert.match(css, /#tbPop\.show\s*\{\s*display:\s*block/, 'the layer can be shown');
    assert.match(app, /function showTbPop\(/, 'the layer is filled from the hovered item');
    assert.match(app, /'topbar'\)\.addEventListener\('pointerover'/, 'the bar forwards the hover');
    assert.match(app, /'topbar'\)\.addEventListener\('pointerleave'/, 'and hides it when the pointer leaves');
});

test('HUD-03: my health and injuries sit in the lower-LEFT corner, a name under each level', () => {
    assert.match(html, /<div id="selfHud"/, 'the band exists');
    assert.match(html, /<div id="hudPop"/, 'and a layer for the hover card');
    assert.match(css, /#selfHud\s*\{[^}]*position:\s*fixed[^}]*left:[^}]*bottom:/, 'fixed in the left corner');
    assert.doesNotMatch(css, /#selfHud\s*\{[^}]*right:/, 'not pinned to the right any more');
    assert.match(css, /#selfHud \.sh-hp\s*\{[^}]*display:\s*flex/, 'the sections are held apart by a plain gap');
    assert.match(css, /#selfHud \.sh-slot\.empty\s*\{[^}]*background/, 'an unused level keeps a grey placeholder');
    assert.match(css, /#hudPop\s*\{/, 'the hover card has its own layer');
    assert.match(app, /function renderSelfHud\(\)/, 'it is rendered from the view');
    assert.match(app, /\n\s+renderSelfHud\(\);/, 'on every top-bar update');
    assert.match(app, /class="sh-slot wound" data-wound=/, 'the wound name sits under its level');
    assert.match(app, /class="sh-slot armor" data-armor=/, 'the suit lies in the third Heavy Wound slot');
    assert.doesNotMatch(app, /<div class="sh-armor"/, 'and has no line of its own under the track');
    assert.match(app, /class="sh-slot empty"/, 'nothing blocking a level leaves a placeholder');
    assert.doesNotMatch(app, /травм нет/, 'no words in the empty placeholder');
    assert.match(app, /function showHudPop\(/, 'the card appears on hover');
    assert.match(app, /\$\('selfHud'\)\.addEventListener\('pointerover'/, 'names are hovered, not printed');
    assert.match(app, /\$\('selfHud'\)\.onclick/, 'clicking it opens the sheet');
});

test('HUD-06: the corner card is the printed track — three sections, three wound slots, equal gaps', async () => {
    const { WOUNDS } = await import('../shared/data/cards.mjs');
    const { healthSections } = await import('../shared/engine/core.mjs');
    // one row of ten cells, split into the three sections a Heavy Wound can cover, plus the near-death
    // cell that no wound touches
    const lit = app.match(/const HP_SECTIONS = (\[\[[^\]]+\](?:, \[[^\]]+\])*\]);/);
    assert.ok(lit, 'the sections live in one place');
    const sections = JSON.parse(lit[1]);
    assert.equal(sections.length, 3, 'three sections — a fourth wound kills, so there is no fourth section');
    assert.deepEqual(sections.flat(), [10, 9, 8, 7, 6, 5, 4, 3, 2], 'left to right: 10 down to 2, the skull last');
    const lastLit = app.match(/const HP_LAST = (\d+);/);
    assert.ok(lastLit, 'the near-death cell has its own constant');
    assert.equal(Number(lastLit[1]), 1);
    assert.deepEqual(sections.flat().concat(Number(lastLit[1])), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1], 'with the last cell the track is 10 down to 1');
    const printed = healthSections();
    assert.deepEqual(sections[0], printed[0], 'green 10-8');
    assert.deepEqual(sections[1], printed[1], 'orange 7-5');
    assert.deepEqual(sections[2], printed[2], 'the third wound covers 4-2 only, not the near-death cell');
    assert.deepEqual([Number(lastLit[1])], printed[3], 'the near-death cell is the printed extra section');
    assert.doesNotMatch(app, /\[4, 3, 2\], \[1\]/, 'the old fourth section is gone from the HUD');
    // the last cell is drawn on its own: three slots under the three sections, never a fourth box
    assert.match(app, /const lastCell = '<div class="sh-cells sh-last">' \+ LAST_CELL\(me\)/, 'the last cell stands outside the slots');
    assert.match(app, /'<div class="sh-hp">' \+ bar \+ lastCell \+ hpSkull\(me\)/, 'between the sections and the skull');
    // three slot templates: a wound, its empty twin, and the suit that takes the third slot while it lasts
    assert.equal((app.match(/<div class="sh-slot/g) || []).length, 3, 'a wound, its empty twin, and the suit slot');
    assert.match(app, /const armorAt = me\.armor && wounds\.length < HP_SECTIONS\.length \? HP_SECTIONS\.length - 1 : -1;/,
        'the suit is drawn in the slot of the third Heavy Wound, under the red part of the track');
    assert.match(app, /else if \(i === armorAt\) slot = '<div class="sh-slot armor"/, 'and only while that slot is free');
    assert.doesNotMatch(app, /sh-slot[^']*HP_LAST/, 'no slot is built for the near-death cell');
    // equal gaps: the same value between cells and between sections, no fake 3px divider cell
    const hpGap = css.match(/#selfHud \.sh-cells\s*\{[^}]*gap:\s*(\d+)px/);
    const secGap = css.match(/#selfHud \.sh-hp\s*\{[^}]*gap:\s*(\d+)px/);
    assert.ok(hpGap && secGap, 'both rows state their gap');
    assert.equal(hpGap[1], secGap[1], 'the gap between cells equals the gap between sections');
    assert.doesNotMatch(app, /width:3px;background:none/, 'no invisible divider cell stretches the row');
    // the marker stands on my current health, the skull closes the row
    assert.match(app, /p\.health === n \? 'here'/, 'the cell under the marker is marked');
    assert.match(css, /#selfHud \.sh-cells i\.here\s*\{/, 'and the marker is drawn');
    assert.match(app, /hpSkull\(me\)/, 'the skull is the last thing on the track');
    // narrow slot: a short label for every printed wound, the four the board prints in full stay whole
    const shorts = app + fs.readFileSync(new URL('../client/cards.js', import.meta.url), 'utf8');
    for (const key of Object.keys(WOUNDS)) assert.match(shorts, new RegExp('\\b' + key + ':\\s*\''), key + ' has a short label');
    const map = JSON.parse(fs.readFileSync(new URL('../client/cards.js', import.meta.url), 'utf8')
        .match(/const WOUND_SHORT = (\{[^}]*\});/)[1]
        .replace(/(\w+):/g, '"$1":').replace(/'/g, '"').replace(/,\s*\}$/, '}'));
    assert.equal(map.arm, 'Рука'); assert.equal(map.leg, 'Нога');
    assert.equal(map.hand, 'Кисть'); assert.equal(map.eyes, 'Глаз');
    for (const [k, v] of Object.entries(map)) assert.ok(v.length <= 7, k + ' fits the narrow slot: ' + v);
    assert.match(app, /esc\(woundShort\(w\)\)/, 'the slot prints the short name, the hover card the full one');
});


test('HUD-04: a weapon button in the intruder card says what the weapon does', async () => {
    const { ITEMS } = await import('../shared/data/cards.mjs');
    assert.match(app, /function weaponEffect\(/, 'the rules text is reduced to the effect');
    assert.match(app, /weaponEffect\(d\)/, 'and used on the weapon buttons');
    // Both printings of that preamble are stripped: «Дальнобойное оружие, 5 патронов.» (Redux) and
    // «Энергооружие, БОЕЗАПАС: 3.» (2018). The ammo is already on the button line and energy is what
    // these guns normally are, so repeating them read as «патронов 3 · Энергооружие, БОЕЗАПАС: 3».
    for (const key of ['soldierGun', 'handgun', 'flamethrower']) {
        assert.match(ITEMS[key].text, /^Дальнобойное оружие[^.]*\./, key + ' starts with the preamble');
    }
    assert.match(ITEMS.origArmWeapon.text, /^Энергооружие, БОЕЗАПАС: 3\./, 'the 2018 print says it its own way');
    // The real function from the client, never a copy of it: a copy once hid a doubled backslash and
    // every regex inside it had quietly become a no-op.
    const at = app.indexOf('function weaponEffect(d) {');
    const weaponEffect = new Function('return ' + app.slice(at, app.indexOf('\n}\n', at) + 3))();
    assert.equal(weaponEffect(ITEMS.origArmWeapon),
        'При результате «два прицела» вы наносите 1 дополнительную рану. Нельзя обменять или сбросить.');
    assert.ok(!/БОЕЗАПАС|Энергооружие/.test(weaponEffect(ITEMS.origArmWeapon)),
        'neither the magazine nor «энергетическое» is repeated');
    assert.equal(weaponEffect(ITEMS.soldierGun), 'Выстрел: если это первый выстрел в ходу, нанесите 1 доп. ранение.');
    assert.equal(weaponEffect(ITEMS.assaultShotgun),
        'Когда чужой атакует вас, можете сбросить ВСЕ патроны: он получает 1 ранение, атака предотвращена.');
});

test('HUD-10: a card that cannot be played is refused in the hand, with the printed reason', () => {
    // «Я использую карту и ничего не могу сделать»: the fan only knew the engine's answer while the
    // turn menu was up. Outside it every card looked playable, and a click on one that the rules
    // refuse did nothing at all — no refusal, no reason. Now every card carries the answer, dims when
    // it is no, prints the why on its own foot, and a click repeats that sentence on the table.
    assert.match(app, /const infoFor = id => \(menu && menu\[id\]\) \|\| \(picking/,
        'every card asks for its own answer');
    assert.match(app, /: \{ enabled: false, reason: fallback \}\);/);
    assert.match(app, /const fallback = pr && pr\.player !== app\.me \? 'Сейчас не ваш ход'/,
        'off turn it says whose turn it is, not «не выполнены условия»');
    assert.match(app, /el\.innerHTML = me\.hand\.map\(c => cardHtml\(c, infoFor\(c\), app\.selectedCards\.has\(c\)\)\)\.join\(''\);/);
    assert.match(app, /else if \(menu && menu\[id\]\) \{ warnCentre\(menu\[id\]\.reason/, 'the refusal is shown, not swallowed');
    assert.match(app, /else if \(!picking\) \{ warnCentre\(infoFor\(id\)\.reason, 'Карта недоступна'\); \}/);
    // the reason sits on the card: .cwhy is an overlay strip, and the card is visibly dimmed
    const cards = fs.readFileSync(new URL('../client/cards.js', import.meta.url), 'utf8');
    assert.ok(cards.includes("info && !info.enabled && info.reason ? '<div class=\"cwhy\">'"), 'the card prints why');
    const style = fs.readFileSync(new URL('../client/style.css', import.meta.url), 'utf8');
    assert.match(style, /\.card\.disabled \{ opacity: 0\.5; filter: saturate\(0\.55\); \}/);
    assert.match(style, /\.card \.cwhy \{ position: absolute; left: 4px; right: 4px; bottom: 4px;/,
        'the reason is pinned across the card, not lost in its small print');
});

test('HUD-05: the end-of-game button starts a new game and lets the host change the settings', async () => {
    const fs = await import('node:fs');
    const server = fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
    assert.match(html, /id="restartBtn"[^>]*>🔄 Новая игра</, 'the button is called "new game"');
    assert.match(html, /id="restartHint"/, 'and explains where it goes');
    assert.match(app, /'🔄 Новая игра'/, 're-rendered with the same label');
    assert.match(app, /Вернёт всех в лобби — там можно сменить карту, зерно и драфт/, 'the hint mentions the settings');
    // the host asks the server; the server drops the finished game and returns everybody to the lobby
    assert.match(app, /\$\('restartBtn'\)\.onclick = \(\) => \{ if \(app\.host\) net\.send\(\{ t: 'restart' \}\)/, 'host sends restart');
    assert.match(server, /case 'restart':[\s\S]{0,240}game\.phase = 'lobby'/, 'the server returns to the lobby');
    assert.match(server, /case 'restart':[\s\S]{0,240}game\.state = null/, 'the finished game is dropped');
    // the lobby keeps the map/seed/draft controls in the host's hands
    assert.match(app, /\$\('modeSelect'\)\.disabled = !app\.host/, 'the host picks the map');
    assert.match(app, /\$\('seedInput'\)\.disabled = !app\.host/, 'and the seed');
    assert.match(app, /const sendSettings = \(\) => net\.send\(\{ t: 'lobby', settings:/, 'settings are sent to the server');
});

test('HUD-07: the final check is a stage — dimmed board, shrink-to-fit panel, no doubled text', () => {
    // The stretched-window bug this pins: the base #prompt pins bottom:10px; the centred
    // .finalmode window set top:50% without bottom:auto, so the box ran from mid-screen to the
    // lower edge and the two lines of text floated over a huge empty panel.
    const finalRule = css.match(/#prompt\.finalmode\s*\{([^}]*)\}/);
    assert.ok(finalRule, 'the final-mode window rule exists');
    assert.match(finalRule[1], /bottom:\s*auto/, 'the centred window does not stretch to the bottom edge');
    assert.match(finalRule[1], /translate\(-50%,\s*-50%\)/, 'and stays centred on its own height');
    assert.match(css, /body:has\(#prompt\.finalmode:not\(\.hidden\)\)::after/, 'the board dims behind the finale');
    // The prompt sentence was printed twice: once by the generic text block, once by the stage.
    assert.match(app, /if \(pr\.text && !finalMode\)/, 'final prompts skip the generic text block');
    assert.doesNotMatch(app, /final-parasite/, 'the old doubled parasite paragraph is gone');
    // The stage: who is checked, the verdict panel, the queue, and the draw progress.
    assert.match(app, /function finalVerdictHtml\(/, 'the verdict is rendered as its own panel');
    assert.match(app, /function finalPlayerHtml\(/, 'the checked player gets a named header');
    assert.match(app, /function finalQueueHtml\(/, 'the survivors queue is shown');
    assert.match(app, /final-card facedown/, 'unopened draw cards keep a face-down slot');
    assert.match(app, /final-segments/, 'the draw progress is a segmented bar');
    assert.match(app, /data-opt="continue"/, 'the notice still starts with the continue answer');
    assert.match(app, /isReveal \? 'resolve' : 'draw'/, 'draw/resolve answers are unchanged');
    // Ordinary drawn cards show their printed illustration; contamination cards render whole, through cardHtml.
    assert.match(app, /const art = c\.id \? cardArt\(c\.id\) : null;/, 'the tile art comes from the same cardArt as the hand');
    assert.match(app, /if \(c\.contam\) return '<article class="final-card contam">'/, 'drawn contamination cards use the shared renderer too');
    assert.match(app, /final-card-art/, 'the illustration band is rendered on the tile');
    assert.match(css, /\.final-card-art \{/, 'and styled flush with the tile top');
    // The printed scan phase: any card may be held (0.3 s) and checked, in any order, result public.
    assert.match(app, /pr\.kind === 'finalScan'/, 'the scan kinds join the final stage');
    assert.match(app, /finalScanTile\(/, 'turned scan cards render under a ✓/✗ verdict wash');
    assert.match(app, /\.final-scan-card\.actionable/, 'every face-down card is holdable itself, no separate button');
    assert.doesNotMatch(app, /final-scan-cta/, 'no «удерживайте» badge on the cards');
    assert.doesNotMatch(css, /\.final-scan-card\.current/, 'no gold highlight on a current card — there is no required order');
    assert.match(css, /\.final-scan-card\.actionable > \.card \{ opacity: 1; filter: none/, 'holdable face-down cards are NOT dimmed — dimmed reads as disabled');
    assert.match(css, /\.final-scan-card\.actionable \{[^}]*animation: final-scan-pulse/, 'every holdable card shares one soft pulse — pressable at a glance, none singled out');
    assert.doesNotMatch(app, /id="finalHold"/, 'no separate hold button');
    assert.match(app, /cardHtml\(c\.id/, 'turned scan cards render through the shared card renderer — the card\'s own name and rules text');
    assert.doesNotMatch(app, /final-scan-stamp/, 'no invented INFECTED/clean stamps on contamination cards');
    assert.doesNotMatch(cardsSrc, /contamArt|contamination\.jpg/, 'contamination cards carry no illustration — they never had one');
    assert.match(cardsSrc, /Нельзя разыграть или сбросить для оплаты\. Проверяется в Хирургии, Автодоке или картой «Отдых»\./, 'the contamination text is the one the game itself had — not a later variant');
    assert.match(app, /pr\.scanAll/, 'the whole scan pile\'s results arrive with the prompt');
    assert.match(app, /data-synthetic/, 'without a server pile the grid falls back to synthetic face-down tiles — never an empty, hard-locked grid');
    assert.match(app, /app\.scanTurned/, 'a completed hold keeps its verdict locally until the server list catches up');
    assert.match(soundSrc, /scanOk\(t\)/, 'a clean scan verdict has its own sound');
    assert.match(soundSrc, /scanBad\(t\)/, 'an infected scan verdict has its own sound');
    assert.match(app, /Snd\.play\(verdict\.infected \? 'scanBad' : 'scanOk'\)/, 'the hold-complete frame plays the verdict sound');
    assert.match(app, /Snd\.play\('shuffle'\)/, 'laying out the scan pile shuffles audibly');
    assert.match(app, /'✔ Вы выжили'/, 'a clean scan result ends with the survived verdict, not a bare continue');
    assert.match(app, /fresh\.some\(c => c\.contam\) \? 'contam' : 'flip'/, 'revealing a contamination card in the final draw sounds the contam sting');
    assert.match(soundSrc, /contam\(t\) \{ noise\(t, 0\.12,/, 'the contam sting has a card-slap and full gains — audible, not a whisper');
    assert.match(app, /удерживайте карту, чтобы её проверить/, 'the hint asks to check the card, not to turn it over');
    assert.match(css, /\.final-scan-card\.bad \.final-scan-mark \{ background: rgba\(163, 51, 51, \.45\)/, 'infected cards wear the translucent red wash');
    assert.match(css, /\.final-scan-card\.ok \.final-scan-mark \{ background: rgba\(63, 119, 82, \.40\)/, 'clean cards wear the translucent green wash');
    assert.match(app, /addEventListener\('pointerdown', holdStart\)/, 'the hold starts on press');
    assert.match(app, /addEventListener\('pointerup', holdStop\)/, 'letting go early cancels the flip');
    assert.match(app, /requestAnimationFrame\(holdStep\)/, 'the hold is paced frame by frame, not by a timer');
    assert.match(app, /fh\.classList\.add\(verdict\.infected \? 'bad' : 'ok'\)/, 'in the frame the hold completes the tile itself becomes the verdict');
    assert.match(app, /act\(\{ flip: 'flip', card: verdict\.id \}\)/, 'only then is the flip sent to the server, naming the checked card');
    assert.doesNotMatch(css, /\.final-scan-card \{[^}]*animation:/, 'scan tiles have no entrance animation to replay on re-render');
    assert.match(css, /\.final-scan-card \{[^}]*aspect-ratio: 5 \/ 7/, 'scan cards are portrait cards, all of them in one grid');
    // A sealed draw outcome is announced as sealed, with the auto-turned pile called out.
    assert.match(app, /deathSealed/, 'the reveal stage computes whether death is already sealed');
    assert.match(app, /lastInFinale/, 'the reveal stage knows whether another finale player follows');
});

test('HUD-08: the finale reveal leads onward, dead phrases are gone, and the lobby carries no test entries', () => {
    assert.match(app, /К следующему игроку/, 'the reveal button advances to the next player');
    assert.match(app, /К результатам игры/, 'and to the results after the last player');
    assert.doesNotMatch(app, /исход уже был решён/, 'the auto-reveal explainer sentence is removed');
    assert.doesNotMatch(app, /результат ещё не разрешён/, 'contamination tiles no longer carry the unresolved-status text');
    assert.doesNotMatch(app, /Проверить результат/, 'the old resolve label is gone');
    // The lobby keeps no test entries: neither the finale-test dials nor the room gallery.
    for (const id of ['tfContamInput', 'tfInfectedInput', 'tfNormalsInput', 'tfMarkersInput', 'tfMadnessInput', 'tfParasiteInput'])
        assert.doesNotMatch(html, new RegExp('id="' + id + '"'), 'lobby finale-test field ' + id + ' is gone');
    assert.doesNotMatch(html, /testFinalBtn|galleryBtn|galleryHint|ТЕСТОВЫЙ КОРАБЛЬ/, 'no test buttons or gallery overlay in the lobby');
    assert.doesNotMatch(app, /testContam|openGallery|galleryScene/, 'no finale-test or gallery wiring in app.js');
    assert.doesNotMatch(css, /\.test-final-box|#gallery/, 'no finale-test or gallery styling');
});

test('HUD-09: the final scan marks an infected card with a tick and a clean one with a cross', () => {
    // The scan asks one question — «заражена ли карта?» — so the mark answers it: a tick means yes, a
    // cross means no. The colours keep saying the same thing they always did: an infected card is red
    // («bad»), a clean one is green («ok»). The two are pinned by running the real tile renderer.
    const start = app.indexOf('/** One turned contamination card from the public scan');
    const head = app.indexOf('function finalScanTile', start);
    assert.ok(start >= 0 && head > start, 'app.js lost finalScanTile');
    const end = app.indexOf('\n}', head) + 2;
    const src = app.slice(head, end) + '\nreturn finalScanTile;';
    const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const cardHtml = id => '<article class="card" data-card="' + id + '"></article>';
    const finalScanTile = new Function('esc', 'cardHtml', src)(esc, cardHtml);

    const bad = finalScanTile({ id: 'contam#1', infected: true }, 0, 'redux');
    const ok = finalScanTile({ id: 'contam#2', infected: false }, 1, 'redux');
    assert.match(bad, /<span class="final-scan-mark" aria-hidden="true">✓<\/span>/, 'infected: a tick');
    assert.match(ok, /<span class="final-scan-mark" aria-hidden="true">✗<\/span>/, 'clean: a cross');
    assert.match(bad, /class="final-scan-card bad"/, 'infected stays red');
    assert.match(ok, /class="final-scan-card ok"/, 'clean stays green');
    assert.doesNotMatch(ok, /final-scan-card bad/);
    // The half-second hold paints the same verdict on the card it just turned over.
    assert.match(app, /mark\.textContent = verdict\.infected \? '✓' : '✗'/, 'the held card uses the same marks');
    assert.match(css, /\.final-scan-card\.bad \.final-scan-mark \{\s*background: rgba\(163, 51, 51/, 'red wash for infected');
    assert.match(css, /\.final-scan-card\.ok \.final-scan-mark \{\s*background: rgba\(63, 119, 82/, 'green wash for clean');
});
