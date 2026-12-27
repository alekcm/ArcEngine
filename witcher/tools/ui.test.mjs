// Client layout wiring (source-level, same style as mage-extra): the turn-start note is a
// small top toast, and the phase III purchase is a top-pinned row bar — not a centre modal —
// so the map (middle), the hand (bottom) and the deck drawer (right) stay visible together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../client/' + p, import.meta.url), 'utf8');

test('ui: «Ваш ход» — небольшая всплывашка сверху (тост), звук хода сохранён', () => {
    const app = read('app.js');
    assert.match(app, /toast\(`Ваш ход · раунд \$\{v\.round\}`, 'info'\); sfx\('turn'\)/);
    assert.doesNotMatch(app, /banner\('Ваш ход'/, 'центральный баннер хода убран');
});

test('ui: покупка фазы III — верхняя панель ряда (rowpick), колода всегда доступна, карта и рука видны', () => {
    const prompt = read('prompt.js');
    const rowFn = prompt.slice(prompt.indexOf('function renderRow'));
    assert.match(rowFn, /el\.className = 'rowpick'/, 'покупка фазы III вешается сверху, не по центру');
    assert.match(rowFn, /btn\(\{ id: 'pDeck', label: 'Колода'/, 'кнопка колоды в панели покупки есть всегда');
    const css = read('style.css');
    assert.match(css, /#modal\.rowpick \{ background: transparent; pointer-events: none; align-items: flex-start;/, 'панель прозрачна для карты мира и прижата к верху');
    assert.match(css, /#modal\.rowpick \.card\.action\.buy \{ --cw: 118px;/, 'карты компактные — ряд не закрывает середину экрана');
    assert.match(css, /#modal\.rowpick:has\(~ #viewer\.deck-viewer:not\(\.hidden\)\) \.box \{ width: min\(1060px, 66vw\); \}/, 'ящик колоды справа сжимает панель, а не перекрывает её');
});

test('ui: кнопка отмены в репетиции шагает заготовку, а не настоящий стол для всех', () => {
    const hud = read('hud.js');
    assert.match(hud, /import \{ PLAN, stepBack \} from '\.\/plan\.js'/);
    assert.match(hud, /if \(PLAN\.mode\) \{ if \(PLAN\.cmds\.length\) stepBack\(\); \} else send\(\{ t: 'undo' \}\)/);
});

test('ui: экран результатов боя всплывает только участнику боя, а не всем по fightEnd', () => {
    const app = read('app.js');
    assert.match(app, /e\.k === 'fightEnd' && \(e\.seat === S\.you \|\| e\.vs === S\.you\)/);
});

test('ui: личные жетоны целей — только свои (поле и панели); жетон задания — объёмный жетон, как у уязвимости; предыдущая карта цепочки слева', () => {
    const app = read('app.js');
    assert.match(app, /const mp = v\.players\[S\.you\];/);
    assert.match(app, /mp\.hunts\.forEach/);
    assert.match(app, /tr\.owner === S\.you/);
    const hud = read('hud.js');
    assert.match(hud, /p\.seat === S\.you && p\.quests\.length/);
    assert.match(hud, /p\.seat === S\.you && p\.hunts\.length/);
    assert.match(hud, /class="gear quests"/, 'свои задания рисуются в окне игрока');
    assert.match(hud, /data-qcard=/, 'задание кликабельно — открывает свою карту');
    const prompt = read('prompt.js');
    assert.match(prompt, /pr\.prev && pr\.prev !== pr\.card/);
    assert.match(prompt, /class="evprev"/);
    const css = read('style.css');
    assert.match(css, /\.evprev \{[^}]*opacity: \.55/);
    const board = read('board.js');
    // The quest token is the same printed chip as a vulnerability token — one thick disc with the
    // round artwork on its face; the square sticker on a separate coloured base/cap is gone.
    assert.match(board, /mk\.vuln \|\| mk\.quest \? 0\.48/, 'жетон задания того же диаметра, что и жетон уязвимости');
    assert.match(board, /mk\.vuln \|\| mk\.quest \? 0\.08/, 'жетон задания той же толщины, что и жетон уязвимости');
    assert.doesNotMatch(board, /mkbase|mkcap/, 'подложки mkbase/mkcap из-под квадратного спрайта убраны');
    assert.doesNotMatch(board, /tessellation: mk\.quest \? 4/);
});

test('ui: панель монстров открывает карточку до фокуса камеры; Board.focusCity/focusDagonTrack существуют', () => {
    const board = read('board.js');
    assert.match(board, /focusCity\(loc, radius = 7\.5\) \{/, 'Board.focusCity определён (раньше панель звала несуществующий метод — клик падал исключением до открытия карточки)');
    assert.match(board, /focusCity[\s\S]{0,400}cityHitWorld\(loc\)/, 'камера летит в центр города, а не в угол пина');
    assert.match(board, /focusDagonTrack\(track, radius = 7\.5\)/, 'Board.focusDagonTrack определён');
    assert.match(board, /specDecal\(mk\.loc, mk\.mage\)/, 'иконка способности чародея ставится в клетку школы');
    const hud = read('hud.js');
    const handler = hud.slice(hud.indexOf("panel.onclick = (event) => {"));
    const openAt = handler.indexOf('openMonsterCard(kind, Number(card.dataset.slot))');
    const focusAt = handler.indexOf('S.board?.focusCity(loc, 7.5)');
    assert.ok(openAt > 0 && focusAt > openAt, 'в панели карточка открывается раньше камеры');
    const app = read('app.js');
    const onMonster = app.slice(app.indexOf('onMonster: (kind, slot) => {'));
    assert.ok(onMonster.indexOf('openMonsterCard(kind, slot)') < onMonster.indexOf('board.focusCity'), 'клик по модели: карточка тоже открывается раньше камеры');
});

test('ui: у легендарного монстра в панели нет иконки типа локации', () => {
    const hud = read('hud.js');
    assert.match(hud, /const terrainMark = terrain && kind !== 'legend'/, 'terrain glyph suppressed for the legend panel');
});

test('ui: лобби — хозяин выбирает школу бота, сервер её принимает', () => {
    const lobby = read('lobby.js');
    assert.match(lobby, /data-botschool/, 'для места бота рисуется select с датой школы');
    assert.match(lobby, /botSchool: \{ id: Number\(c\.dataset\.botschool\), school: c\.value \}/, 'смена школы бота уходит сообщением botSchool');
    assert.match(lobby, /isHost && s\.bot \? botSchoolSel\(s\)/, 'выбор показывается только хозяину и только для ботов');
    assert.match(lobby, /held\.has\(k\) \|\| !open|!open \|\| held\.has\(k\)/, 'занятые и закрытые школы выключены в списке');
    const server = readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
    const hostAt = server.indexOf('if (isHost(sock)) {');
    const botAt = server.indexOf('m.botSchool');
    assert.ok(hostAt >= 0 && hostAt < botAt, 'сервер: обработчик botSchool внутри блока isHost');
    const line = server.split('\n').find(l => l.includes('m.botSchool')) || '';
    assert.match(line, /room\.seats\[m\.botSchool\.id\]\?\.bot/, 'сервер: менять можно только бота');
    assert.match(line, /schoolAllowed\(m\.botSchool\.school\)/, 'сервер: школа открыта в этом составе');
    assert.match(line, /!room\.seats\.some\(o => o\.school === m\.botSchool\.school\)/, 'сервер: школа ещё не занята');
});

test('ui: после окна победы сразу открывается выбор последствий (истощение), даже пока битва ещё в виде', () => {
    const fight = read('fight.js');
    assert.match(fight, /fightResultOpen\(v\) \{ return !!S\.ui\.fightResult && !\(v && v\.fight && !v\.fight\.over\); \}/);
    assert.match(fight, /if \(res\) \{ renderResult\(el, res\); return; \}/, 'итог показывается и при ещё не убранной битве');
    assert.match(fight, /function closeResult\(\) \{\s+S\.ui\.fightResult = null;\s+renderFight\(\);\s+renderPrompt\(\);/);
    assert.match(read('prompt.js'), /if \(fightResultOpen\(v\)\)/);
});

test('ui: закрытый итог покера не всплывает снова — ключ это номер игры, а не раунд', () => {
    assert.match(read('poker.js'), /if \(pk\.id != null\) return `\$\{pk\.seat\}:\$\{pk\.id\}`;/);
    assert.match(readFileSync(new URL('../shared/engine/core.mjs', import.meta.url), 'utf8'), /poker\.id = state\.pokerSeq =/);
});

test('ui: жетоны и подсветка не уходят под карту там, где дно рельефа ниже неё (Остров Туманов, Эйна)', () => {
    const board = read('board.js');
    assert.match(board, /surfaceY\(x, z\) \{ return this\.relief \? Math\.max\(0, this\.relief\.heightAt\(x, z\)\) : 0; \}/);
    assert.match(board, /node\.position\.y = this\.surfaceY\(/);
});

test('ui: кнопки обучающей миссии в лобби нет — игра выходит в релиз постепенно', () => {
    const lobby = read('lobby.js');
    assert.match(lobby, /const TUTORIAL_IN_LOBBY = false;/, 'переключатель выключен');
    assert.match(lobby, /\$\{isHost && solo && TUTORIAL_IN_LOBBY \? btn\(\{ id: 'lTutorial'/, 'кнопка показывается только при включённом переключателе');
    assert.match(lobby, /id: 'lStart', label: 'Начать партию'/, 'запуск обычной партии на месте');
});

// ---------------------------------------------------------------------------------------------
// Эликсиры: улучшенный рецепт показывает улучшенный текст, а рука в бою не затемняется.
// ---------------------------------------------------------------------------------------------
test('ui: улучшенное зелье показывает текст улучшенного рецепта — и в карте, и в подсказке', () => {
    const cards = read('cards.js');
    assert.match(cards, /if \(up && POTION_UP_TEXT\[id\]\) return stripTags\(POTION_UP_TEXT\[id\]\);/, 'улучшенный текст берётся из общего источника, а не припиской');
    assert.match(cards, /export function potionTip\(owner, inst\)/, 'подсказка собирается одним местом');
    assert.match(cards, /const effect = potionEffect\(owner, inst\);/, 'карта печатает тот же текст, что и подсказка');
    assert.doesNotMatch(cards, /const effect = mageAlt && id === 'POTION-01'/, 'старый печатный текст с припиской убран');
    const prompt = read('prompt.js');
    assert.match(prompt, /elixirCard\(id, \{ \.\.\.o, owner: v\.players\[pr\.seat\] \}\)/, 'окно возврата эликсиров знает их владельца');
    const hud = read('hud.js');
    assert.match(hud, /data-tip="\$\{esc\(potionTip\(p, e\)\)\}"/, 'чипы эликсиров в HUD берут ту же подсказку');
});

test('ui: карты в бою не затемняются, даже когда их нельзя разыграть', () => {
    const css = read('style.css');
    const rule = /#fight \.fhand \.card\.no \{([^}]*)\}/.exec(css);
    assert.ok(rule, 'правило для недоступной карты есть');
    assert.doesNotMatch(rule[1], /opacity|filter/, 'полупрозрачности и обесцвечивания нет — руку надо видеть');
});

test('ui: в бою видно, что первым бьёт монстр, и что энергия чародея не тратится на урон', () => {
    const fight = read('fight.js');
    assert.match(fight, /монстр бьёт первым/, 'бейдж порядка боя');
    assert.match(fight, /!f\.wTurns && !\(f\.vt && f\.vt\.first\)/, 'бейдж только до первого хода ведьмака');
    assert.match(fight, /Уязвимость: вы первым делаете ход в битве/, 'исключение уязвимости названо явно');
    assert.match(fight, /он даёт трофеи и уязвимости, но не первый ход/, 'жетон следа больше не обещает первый ход');
    assert.match(fight, /potionTip\(p, e\.id\)/, 'эликсиры в бою берут ту же подсказку с улучшенным рецептом');
    const bars = read('fightbars.js');
    assert.match(bars, /урон в бою её не понижает/, 'у энергии — пояснение, что урон идёт в карты');
    assert.match(bars, /щит\): урон атаки сначала списывается с неё/, 'у щита — пояснение порядка');
});
