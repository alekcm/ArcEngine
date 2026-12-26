// ============================================================================
//  fs-screens.mjs — экраны, которые видит игрок
// ----------------------------------------------------------------------------
//  node tools/fs-screens.mjs
//
//  Проверки правил держат движок: 278 проверок и 94 мутации в fs-audit.
//  А игра при этом может быть непроходимой — так и случилось дважды:
//
//    * лобби не рисовалось вовсе: FSUI.lobby() вызывает renderModern(null),
//      а renderModern спрашивал у GamePhase.of(null) метод .is(). Исключение
//      срывало отрисовку ДО меню, и игрок видел пустую сцену;
//    * на карте миры съезжали к центру тайла (четверть тайла умножалась на
//      половину стороны области), а в панели участников печатался исходник
//      замыкания вместо чисел жетонов.
//
//  * ПКМ в игре не водила карту (запертый азимут выключал и поворот, и панораму),
//    а Q/E, принадлежа камере, мешали игре: они же поворачивают тайл и играют
//    карты боя.
//
//  Ни одну из этих поломок не ловила ни одна проверка правил. Здесь то же,
//  что fs-audit делает для правил: каждая проверка строит ровно тот случай и
//  смотрит, что получилось на экране. Мутации — в fs-mutate-screens.mjs.
// ============================================================================
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import url from 'node:url';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import { createEngineContext } from './fs-engine.mjs';

export const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');

const C = { r: '\x1b[0m', b: '\x1b[1m', dim: '\x1b[2m', red: '\x1b[31m', grn: '\x1b[32m', yel: '\x1b[33m' };
const filter = process.argv[2] || '';
let done = 0;
const failed = [];

function head(text) { console.log('\n' + C.b + '  ' + text + C.r); }

const pendingScreens = [];

/** Одна проверка экрана: имя, что она утверждает, и тело. */
function screen(id, text, fn) {
    if (filter && !(id + ' ' + text).toLowerCase().includes(filter.toLowerCase())) return;
    done++;
    const finish = res => {
        if (res === true || res === undefined) {
            console.log('  ' + C.grn + 'ok  ' + C.r + C.dim + id + C.r + '  ' + text);
        } else {
            failed.push({ id, why: String(res) });
            console.log('  ' + C.red + 'FAIL' + C.r + ' ' + id + '  ' + text + '\n       ' + C.red + res + C.r);
        }
    };
    const failErr = e => {
        failed.push({ id, why: e && e.message });
        console.log('  ' + C.red + 'FAIL' + C.r + ' ' + id + '  ' + text + '\n       ' + C.red + (e && e.message) + C.r);
    };
    try {
        const res = fn();
        if (res && typeof res.then === 'function') {
            pendingScreens.push(res.then(finish, failErr));
        } else {
            finish(res);
        }
    } catch (e) {
        failErr(e);
    }
}

// --- the page: the engine plus a DOM the panel can actually draw into -------
const ctx = createEngineContext();
const nothing = () => undefined;

/** A node of the stand-in DOM: a real tree, so a check can read what was drawn. */
function el(tag) {
    const node = {
        tagName: String(tag || 'div').toUpperCase(), children: [], className: '', id: '', textContent: '',
        title: '', type: '', value: '', maxLength: 0, disabled: false, dataset: {}, attributes: {}, listeners: {},
        style: { setProperty: nothing, removeProperty: nothing },
        classList: { add: nothing, remove: nothing, toggle: nothing, contains: () => false },
        append(...xs) { for (const x of xs) this.children.push(x); },
        get childNodes() { return this.children; },
        appendChild(x) { this.children.push(x); return x; },
        contains(x) { return this.children.includes(x); },
        removeChild(x) { const i = this.children.indexOf(x); if (i >= 0) this.children.splice(i, 1); },
        replaceChildren(...xs) { this.children = xs; },
        remove: nothing,
        setAttribute(name, value) { this.attributes[name] = String(value); },
        getAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null; },
        addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
        removeEventListener: nothing, focus: nothing, blur: nothing,
        click() { if (!this.disabled) for (const fn of this.listeners.click || []) fn({ target: this, preventDefault: nothing }); },
        getContext: () => null, getBoundingClientRect: () => ({ width: 0, height: 0, left: 0, top: 0 }),
        querySelector: () => null, querySelectorAll: () => [],
    };
    return node;
}

Object.assign(ctx, {
    document: Object.assign(ctx.document || {}, {
        body: el('body'), documentElement: el('html'), createElement: el,
        getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: nothing,
    }),
    // window — сам контекст, но клавиши камера слушает на нём: без этих двух
    // методов attach() падает, и «работает ли ПКМ» проверить нечем.
    window: null,
    innerWidth: 1400,
    innerHeight: 900,
    IS_MOBILE: false,
    localStorage: { getItem: () => null, setItem: nothing, removeItem: nothing },
    navigator: { userAgent: 'screens', clipboard: null },
    requestAnimationFrame: () => 0,
    performance: { now: () => 0 },
    // Константы вида из js/Constants.js: клиент читает их как обычные имена.
    FS_TILE_PX: 260, FS_CAMERA_ZOOM: 0.62, FS_CAMERA_PITCH_DEG: 62,
    setInterval: nothing, clearInterval: nothing,
    // Babylon нужен камере только чтобы положить позицию и точку взгляда:
    // настоящий вектор заменяем тем же, что и всё остальное, — заглушкой.
    BABYLON: { Vector3: function (x, y, z) { this.x = x; this.y = y; this.z = z; } },
});
ctx.addEventListener = nothing;
ctx.removeEventListener = nothing;
ctx.window = ctx;
ctx.UI = { root: null, get: () => null, def: () => ({}), init: nothing, add: nothing, set: nothing, removeAll: nothing, text: nothing, show: nothing };
ctx.Store = { get: () => '', set: nothing, del: nothing };

// Клиент и панель — те же файлы и тот же порядок, что в index.html.
for (const file of ['js/CameraControl.js', 'js/fs/FSUnitIconData.js', 'js/fs/FSUnitIconTuning.js', 'js/fs/FSIconRender.js', 'js/fs/FSIcons.js', 'js/fs/FSModelLoaders.js', 'js/fs/FSView.js', 'js/fs/FSUI.js', 'js/fs/FSGame.js']) {
    try {
        vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
    } catch (e) {
        // Экран грузится и без клиента: проверки панели важнее клиента сети.
        console.log('  ' + C.yel + 'предупреждение' + C.r + ' ' + file + ': ' + e.message);
    }
}
const FSUI = vm.runInContext('FSUI', ctx);
const FS_RULES = vm.runInContext('FS_RULES', ctx);
const FS_REQUISITIONS = vm.runInContext('FS_REQUISITIONS', ctx);
const FS_VIEW = vm.runInContext('FSView', ctx);
const TILE_GEOMETRY = vm.runInContext('TileGeometry', ctx);
const CAMERA = vm.runInContext('CameraController', ctx);
const FS_GAME = vm.runInContext('FSGame', ctx);
const BOARD_SETUP = vm.runInContext('BoardSetup', ctx);
const FS_CATALOG_SCREENS = vm.runInContext('FS_CATALOG', ctx);
// The icon generator doubles as the reference for the freshness check below:
// importing it does not run it (its main() only runs as a command).
const UNIT_ICON_GEN = await import('./fs-unit-icons.mjs');
const FS_ICONS_SCREENS = vm.runInContext('FSIcons', ctx);
const FS_BOT_SCREENS = vm.runInContext('FS_BOT', ctx);
FSUI.modernRoot = el();

const SEAT_PLAYERS = [
    { faction: 'имперская-гвардия', name: 'Алекс', id: 'p0' },
    { faction: 'некроны', name: 'Противник', id: 'p1' },
];
const party = seed => FS_RULES.newReadyGame({ seed: seed || 'screens', players: SEAT_PLAYERS });

const SCREEN_CTX = { mode: 'idle', title: '', text: '', status: '' };

/** Экран лобби — ровно так, как его рисует клиент сразу после подключения. */
function drawLobby(extra) {
    FSUI.lobby(Object.assign({
        code: 'ABCD', name: 'Проба', faction: '', palette: null, players: [],
        factions: [{ id: 'некроны', name: 'Некроны', color: '#3f7d4e' }], link: 'http://localhost/?room=ABCD',
        modes: [{ id: 'game', icon: 'ui.menu', title: 'Обычная игра', text: '…' }], mode: 'game',
        status: '', battle: { kind: 'ground', units: {}, cards: [], total: 0, deck: 0 },
        onMode: nothing, onBattle: nothing, onStart: nothing, onPalette: nothing,
    }, extra || {}), (extra && extra.onFaction) || nothing, nothing);
}

/** Все кнопки дерева экрана. */
function buttonsOf(root) {
    const out = [];
    (function walk(n) {
        if (!n) return;
        if (n.tagName === 'BUTTON') out.push(n);
        for (const c of n.children || []) walk(c);
    })(root);
    return out;
}

/** Лобби обычной партии на троих: хозяин выбрал, гость готов, третий ещё без фракции. */
const LOBBY_SEATS = [
    { id: 'p1', name: 'Хозяин', faction: 'эльдары', seat: 0, ready: false, online: true, bot: false },
    { id: 'p2', name: 'Гость', faction: 'некроны', seat: 1, ready: true, online: true, bot: false },
    { id: 'p3', name: 'Третий', faction: '', seat: 2, ready: false, online: false, bot: false },
];
const LOBBY_FACTIONS = [
    { id: 'эльдары', name: 'Эльдары', color: '#6fa8dc' },
    { id: 'некроны', name: 'Некроны', color: '#3f7d4e' },
    { id: 'орки', name: 'Орки', color: '#5b8c3a' },
];

/** Сколько узлов в дереве экрана. */
function countNodes(root) {
    let n = 0;
    (function walk(x) {
        n++;
        for (const c of (x && x.children) || []) walk(c);
    })(root);
    return n;
}

/** Все тексты узлов дерева. */
function textsOf(root) {
    const out = [];
    (function walk(n) {
        if (!n) return;
        const t = String(n.textContent || '').trim();
        if (t) out.push(t);
        for (const c of n.children || []) walk(c);
    })(root);
    return out;
}

// ============================================================================
head('Лобби: экран, с которого начинается игра');

screen('lobby-1', 'лобби рисуется без состояния — до партии состояния ещё нет', () => {
    // Раньше здесь падало: GamePhase.of(null) не имеет .is(), и исключение
    // срывало отрисовку ДО меню — на экране оставалась пустая сцена.
    drawLobby();
    const texts = textsOf(FSUI.modernRoot);
    if (!texts.some(t => /Forbidden Stars/i.test(t))) throw new Error('в лобби нет заголовка игры');
    if (texts.some(t => /Обычная игра|Готовая карта|Тест боя/.test(t))) throw new Error('игроку показан выбор режима — публичное лобби всегда открывает обычную партию');
    return true;
});

screen('lobby-3', 'хозяин видит «Начать игру» серой, пока не все готовы, и причину под ней; молчащее место можно убрать', () => {
    const kicked = [];
    drawLobby({
        name: 'Хозяин', faction: 'эльдары', me: 'p1', host: 'p1', isHost: true, ready: false,
        start: { ok: false, msg: 'Ждём выбор фракции: Третий.' }, players: LOBBY_SEATS, factions: LOBBY_FACTIONS,
        onKick: id => kicked.push(id), onStartGame: () => { throw new Error('серая кнопка не должна срабатывать'); },
    });
    const buttons = buttonsOf(FSUI.modernRoot);
    const start = buttons.find(b => textsOf(b).some(t => /^Начать игру$/.test(t)));
    if (!start) return 'у хозяина нет кнопки «Начать игру»';
    if (!start.disabled) return 'кнопка старта активна, хотя третий без фракции';
    start.click();
    const texts = textsOf(FSUI.modernRoot);
    if (!texts.some(t => /Ждём выбор фракции: Третий/.test(t))) return 'под кнопкой нет причины ожидания';
    if (buttons.some(b => textsOf(b).some(t => /^Готов/.test(t)))) return 'хозяину показана кнопка «Готов» — ему она не нужна';
    if (!texts.some(t => /Гость · Некроны · готов/.test(t))) return 'готовность гостя не видна в списке';
    if (!texts.some(t => /Третий · выбирает фракцию · не в сети/.test(t))) return 'отключившийся третий не помечен';
    const kick = buttons.find(b => /убрать/.test(b.textContent));
    if (!kick) return 'у хозяина нет кнопки «убрать» для молчащего места';
    kick.click();
    if (kicked.join() !== 'p3') return 'кнопка «убрать» не назвала место: ' + kicked.join();
    // The guest's faction stays open to the host too — two players may play one
    // faction; the tile names who has it already.
    const tiles = buttons.filter(b => /fs-faction\b/.test(b.className) && !/fs-faction-/.test(b.className));
    const shared = tiles.find(b => textsOf(b).some(t => /Выбрана: Гость · можно тоже/.test(t)));
    if (!shared) return 'плитка фракции гостя не говорит, кто её выбрал';
    if (shared.disabled) return 'фракция гостя закрыта для выбора, а одинаковые фракции разрешены';
    // The public lobby: no way-in choice, no hand painting, no kicker line.
    const allTexts = textsOf(FSUI.modernRoot);
    if (allTexts.some(t => /Стратегическая игра/.test(t))) return 'верхний текст лобби виден игроку';
    if (buttons.some(b => /(^|\s)fs-mode(\s|$)/.test(b.className))) return 'игроку показана кнопка выбора режима (обычная игра / готовая карта / тест боя и т.д.)';
    for (const t of ['Обычная игра', 'Готовая карта', 'Тест боя', 'Настройка моделей', 'Все планеты', 'Иконки юнитов', 'Раскраска армии']) {
        if (allTexts.includes(t)) return 'в лобби виден выбор «' + t + '"';
    }
    const colorInputs = [];
    (function walk(n) { if (!n) return; if (n.tagName === 'INPUT' && n.type === 'color') colorInputs.push(n); for (const c of n.children || []) walk(c); })(FSUI.modernRoot);
    if (colorInputs.length) return 'игроку доступна ручная раскраска армии';
    return true;
});

screen('lobby-8', 'в сетке фракций стоят их настоящие гербы, а лупа открывает досье той же фракции', () => withAltUI(({ root }) => {
    const all = FS_CATALOG_SCREENS.factions.map(f => ({ id: f.id, name: f.name, color: f.color }));
    const picked = [];
    drawLobby({ name: 'Гость', faction: '', me: 'p2', host: 'p1', isHost: false, ready: false,
        players: LOBBY_SEATS, factions: all, onFaction: id => picked.push(id) });
    const buttons = buttonsOf(FSUI.modernRoot);
    const tiles = buttons.filter(b => /fs-faction\b/.test(b.className) && !/fs-faction-/.test(b.className));
    if (tiles.length !== all.length) return 'в сетке не все фракции: ' + tiles.length;
    // «Как играть» is gone from the whole lobby: neither the header nor any
    // tile offers the old memo any more.
    if (buttons.some(b => /fs-faction-help-btn/.test(b.className) || /Как играть/.test(textsOf(b).join(' ')))) {
        return 'в лобби осталась кнопка «Как играть»';
    }
    if (nodesWithClass(FSUI.modernRoot, 'fs-faction-help-pop').length) return 'памятка открылась без кнопки';
    if (!textsOf(FSUI.modernRoot).some(t => /Фракции/.test(t))) return 'в лобби нет заголовка секции фракций';
    const askRule = cssRules('js/fs/FSUI.css').find(([sel]) => sel === '.fs-faction-ask');
    if (!askRule || !/position:absolute/.test(askRule[1])) return 'лупа не позиционирована на плитке';
    const lensShape = FS_ICONS_SCREENS.shape('ui.search');
    if (!lensShape || !lensShape.parts || !lensShape.parts.length) return 'иконки лупы нет в каталоге';
    if (/<text|undefined/i.test(FS_ICONS_SCREENS.svg('ui.search'))) return 'иконка лупы содержит текст или пустые значения';
    const lenses = [];
    for (const tile of tiles) {
        const name = textsOf(tile).find(t => all.some(f => t.startsWith(f.name)));
        const f = all.find(x => name && x.name && name.startsWith(x.name));
        const crest = (tile.children || []).find(c => /fs-faction-crest/.test(c.className));
        if (!crest) return (f ? f.name : '?') + ': у плитки нет герба';
        const icon = crest.getAttribute('data-icon');
        if (!icon || icon !== FS_ICONS_SCREENS.factionSigil(f.id)) return f.name + ': герб плитки не совпадает с жетоном: ' + icon;
        if (!/data:image\/svg/.test(String(crest.style.backgroundImage))) return f.name + ': герб не нарисован';
        const ask = (tile.children || []).find(c => /fs-faction-ask/.test(c.className));
        if (!ask) return f.name + ': у плитки нет лупы';
        const ico = (ask.children || []).find(c => /fs-ico-svg/.test(c.className));
        if (!ico || ico.getAttribute('data-icon') !== 'ui.search') return f.name + ': лупа не нарисована иконкой поиска';
        if (!/data:image\/svg/.test(String(ico.style.backgroundImage))) return f.name + ': иконка лупы не нарисована';
        if (!/Отряды и способность/.test(ask.title || '')) return f.name + ': лупа не объясняет, что откроется';
        lenses.push([f, ask]);
    }
    // The magnifier opens the same dossier as the in-game faction view and
    // does not choose the army underneath.
    lenses[0][1].click();
    if (picked.length) return 'лупа на плитке заодно выбрала фракцию: ' + picked.join();
    if (FSUI.lobbyFactionId !== lenses[0][0].id) return 'лупа не открыла досье своей фракции: ' + FSUI.lobbyFactionId;
    let drawers = nodesWithClass(FSUI.modernRoot, 'fs-faction-drawer');
    if (drawers.length !== 1) return 'досье фракции не открылось: ' + drawers.length;
    let text = textsOf(drawers[0]).join(' ');
    if (!text.includes(lenses[0][0].name)) return 'досье не называет открытую фракцию';
    if (!/Способность фракции/.test(text)) return 'досье показывает не то окно — способности нет';
    // A second lens switches the dossier instead of stacking a second one.
    // Every open re-renders the lobby, so the nodes are read anew.
    const freshLenses = nodesWithClass(FSUI.modernRoot, 'fs-faction-ask');
    const second = freshLenses.find(l => String(l.title || '').includes(lenses[1][0].name));
    if (!second) return 'после первого открытия лупы пропали';
    second.click();
    drawers = nodesWithClass(FSUI.modernRoot, 'fs-faction-drawer');
    if (drawers.length !== 1) return 'второе досье легло поверх первого: ' + drawers.length;
    if (FSUI.lobbyFactionId !== lenses[1][0].id) return 'вторая лупа не переключила досье: ' + FSUI.lobbyFactionId;
    text = textsOf(drawers[0]).join(' ');
    if (!text.includes(lenses[1][0].name)) return 'второе досье говорит о первой фракции';
    // The tile itself still chooses the faction: the lens only adds a window.
    const freshTiles = buttonsOf(FSUI.modernRoot).filter(b => /fs-faction\b/.test(b.className) && !/fs-faction-/.test(b.className));
    freshTiles[0].click();
    if (picked.length !== 1) return 'клик по плитке больше не выбирает фракцию: ' + picked.join();
    // The briefs remain the hover titles of the tiles: twelve armies, three
    // sentences each, without naming cards in «ёлочки».
    const briefs = Object.values(FSUI.factionBriefs);
    if (briefs.length !== 12) return 'памятка заполнена не для всех двенадцати фракций';
    for (const brief of briefs) {
        if (String(brief).length < 180) return 'слишком короткая памятка: ' + brief;
        if ((String(brief).match(/[.!?](?:\s|$)/g) || []).length < 3) return 'памятка не объясняет стиль тремя фразами: ' + brief;
        if (/«|»/.test(brief)) return 'памятка называет конкретную карту или механику: ' + brief;
    }
    const necrons = FSUI.factionBriefs['некроны'] || '';
    if (!/прочн/i.test(necrons)) return 'некроны описаны без своей прочности';
    if (!/постройк/i.test(necrons)) return 'некроны описаны без своей способности';
    if (/дорог/i.test(necrons)) return 'у некронов снова выдуманная дорогая цена: ' + necrons;
    return true;
}));

screen('lobby-7', 'бот в лобби: фракционные личности, случайный выбор фракции и личности, сложность и управление хозяина', () => {
    const bots = { personas: FS_BOT_SCREENS.PERSONAS.map(p => ({ id: p.id, name: p.name, text: p.text, faction: p.faction || null })), levels: FS_BOT_SCREENS.LEVELS.map(l => ({ id: l.id, name: l.name })) };
    const seats = [
        LOBBY_SEATS[0],
        { id: 'bot1', name: 'Варбосс', faction: 'орки', seat: 1, ready: true, online: true, bot: true, persona: 'orks-waaagh', level: 'normal', line: FS_BOT_SCREENS.line('орки', 'orks-waaagh') },
    ];
    const added = [], set = [], kicked = [];
    drawLobby({
        name: 'Хозяин', faction: 'эльдары', me: 'p1', host: 'p1', isHost: true, ready: false, bots,
        start: { ok: true, msg: '' }, players: seats, factions: LOBBY_FACTIONS,
        onAddBot: () => added.push(1), onBot: (id, patch) => set.push([id, patch]), onKick: id => kicked.push(id),
    });
    let texts = textsOf(FSUI.modernRoot);
    if (!texts.some(t => /Варбосс · Орки · бот/.test(t))) return 'бот не назван ботом в списке';
    if (!texts.some(t => /Варбосс: ВАААГХ с первого хода/.test(t))) return 'нет понятной тактической подсказки бота';
    if (!texts.some(t => /^зелёный прилив · обычный$/.test(t))) return 'нет мелкой подписи характера и уровня';
    const personaTag = nodesWithClass(FSUI.modernRoot, 'fs-bot-tag').find(n => /зелёный прилив/.test(n.textContent));
    if (!personaTag || !/С первого хода набирает бойзов/.test(personaTag.title)) return 'подсказка личности не объясняет тактику простыми словами';
    let buttons = buttonsOf(FSUI.modernRoot);
    const addButton = list => list.find(b => textsOf(b).some(t => /Добавить бота/.test(t)));
    const add = addButton(buttons);
    if (!add) return 'у хозяина нет кнопки «+ Добавить бота»';
    add.click();
    if (added.length !== 1) return 'кнопка добавления бота не сработала';
    const selects = [];
    (function walk(n) { if (!n) return; if (n.tagName === 'SELECT') selects.push(n); for (const c of n.children || []) walk(c); })(FSUI.modernRoot);
    const menu = selects.filter(s => /fs-bot-select/.test(s.className));
    if (menu.length !== 3) return 'у хозяина должно быть три меню бота (фракция, характер, уровень), найдено ' + menu.length;
    if (menu[1].value !== 'orks-waaagh' || menu[2].value !== 'normal') return 'меню не показывают текущий характер и уровень: ' + menu[1].value + ', ' + menu[2].value;
    // Only this faction's actual doctrines are offered. Generic options and
    // doctrines of the other faction must not leak into the selector.
    const offered = Array.from(menu[1].children || []).map(o => o.value);
    const actualPersonas = offered.filter(id => id !== '__fs_random_persona__');
    const expectedPersonas = bots.personas.filter(p => p.faction === 'орки').map(p => p.id);
    if (actualPersonas.length !== expectedPersonas.length || expectedPersonas.some(id => !actualPersonas.includes(id))) {
        return 'меню должно показывать все и только доктрины орков: ' + actualPersonas.join(', ');
    }
    if (!offered.includes('orks-mek') || offered.includes('turtle') || offered.includes('necrons-phalanx')) return 'меню характеров не отфильтровано по фракции: ' + offered.join(', ');
    if (!offered.includes('__fs_random_persona__') || !Array.from(menu[1].children || []).some(o => /Случайная личность/.test(o.textContent))) return 'в меню нет случайной личности';
    // The browser must send only the random marker; the server chooses the
    // actual doctrine so neither the lobby nor a modified client reveals it.
    menu[1].value = '__fs_random_persona__';
    for (const fn of menu[1].listeners.change || []) fn({ target: menu[1] });
    const randomPersona = set[set.length - 1] && set[set.length - 1][1].persona;
    if (randomPersona !== '__fs_random_persona__') return 'случайная личность была раскрыта клиентом: ' + randomPersona;
    if (menu[1].value !== '__fs_random_persona__') return 'в меню не остался выбран маркер случайной личности';
    if (!Array.from(menu[0].children || []).some(o => o.value === '__fs_random_faction__' && /Случайная фракция/.test(o.textContent))) return 'в меню нет случайной фракции';
    menu[0].value = '__fs_random_faction__';
    for (const fn of menu[0].listeners.change || []) fn({ target: menu[0] });
    const randomFaction = set[set.length - 1] && set[set.length - 1][1].faction;
    if (randomFaction !== '__fs_random_faction__') return 'случайный выбор фракции должен остаться скрытым до начала игры: ' + randomFaction;
    if (menu[0].value !== '__fs_random_faction__') return 'случайная фракция показала выбранную фракцию заранее';
    menu[2].value = 'veteran';
    for (const fn of menu[2].listeners.change || []) fn({ target: menu[2] });
    if (!set.some(x => x[0] === 'bot1' && x[1].level === 'veteran')) return 'смена уровня не ушла хозяину: ' + JSON.stringify(set);
    const kick = buttons.find(b => /убрать/.test(b.textContent));
    if (!kick) return 'у хозяина нет «убрать» для бота';
    kick.click();
    if (kicked.join() !== 'bot1') return 'кнопка «убрать» не назвала бота: ' + kicked.join();
    // Once the server echoes a randomized faction, neither the faction nor its
    // random doctrine is exposed in the lobby; the character control is locked.
    const randomSeats = [LOBBY_SEATS[0], {
        id: 'bot1', name: 'Варбосс', faction: 'орки', randomFaction: true, randomPersona: true, seat: 1,
        ready: true, online: true, bot: true, persona: 'orks-waaagh', level: 'normal',
        line: FS_BOT_SCREENS.line('орки', 'orks-waaagh'),
    }];
    drawLobby({
        name: 'Хозяин', faction: 'эльдары', me: 'p1', host: 'p1', isHost: true, ready: false, bots,
        start: { ok: true, msg: '' }, players: randomSeats, factions: LOBBY_FACTIONS,
        onBot: (id, patch) => set.push([id, patch]),
    });
    texts = textsOf(FSUI.modernRoot);
    if (!texts.some(t => /Бот · 🎲 случайная фракция · бот/.test(t))) return 'бот раскрывает выбранную фракцию вместо случайного статуса';
    if (!texts.some(t => /Случайные фракция и личность; личность останется тайной и в партии/.test(t))) return 'в лобби не объяснено сокрытие случайной личности';
    if (texts.some(t => /Варбосс|ВАААГХ|Зелёный прилив/i.test(t))) return 'имя, подсказка или доктрина случайного бота просочились в интерфейс';
    const randomMenus = [];
    (function walk(n) { if (!n) return; if (n.tagName === 'SELECT' && /fs-bot-select/.test(n.className)) randomMenus.push(n); for (const c of n.children || []) walk(c); })(FSUI.modernRoot);
    if (randomMenus.length !== 3 || randomMenus[0].value !== '__fs_random_faction__') return 'случайная фракция не осталась выбранной в меню';
    if (!randomMenus[1].disabled || randomMenus[1].value !== '__fs_random_persona__' || randomMenus[1].children.length !== 1) return 'характер случайной фракции можно выбрать вручную';
    if (randomMenus[0].title !== 'Фракция бота' || randomMenus[1].title !== 'Фракция и личность выбираются сервером; личность останется тайной в партии.') return 'подсказка меню раскрывает или неверно описывает случайный выбор';
    // A guest also receives the masked room snapshot, but never the host controls.
    drawLobby({
        name: 'Гость', faction: 'некроны', me: 'p2', host: 'p1', isHost: false, ready: false, bots,
        start: { ok: false, msg: '' }, players: randomSeats.concat([LOBBY_SEATS[1]]), factions: LOBBY_FACTIONS,
    });
    texts = textsOf(FSUI.modernRoot);
    buttons = buttonsOf(FSUI.modernRoot);
    if (!texts.some(t => /Бот · 🎲 случайная фракция · бот/.test(t))) return 'гость видит не скрытый выбор фракции';
    if (!texts.some(t => /Случайные фракция и личность; личность останется тайной и в партии/.test(t))) return 'гость не получает нейтральную подсказку о боте';
    if (addButton(buttons) || buttons.some(b => /убрать/.test(b.textContent))) return 'гостю показаны кнопки хозяина';
    const guestSelects = [];
    (function walk(n) { if (!n) return; if (n.tagName === 'SELECT' && /fs-bot-select/.test(n.className)) guestSelects.push(n); for (const c of n.children || []) walk(c); })(FSUI.modernRoot);
    if (guestSelects.length) return 'гостю показаны меню бота';

    // A known faction with a random persona keeps its faction public, but
    // masks the selected doctrine, its name and its hint from the lobby.
    const randomPersonaSeats = [LOBBY_SEATS[0], {
        id: 'bot1', name: 'Варбосс', faction: 'орки', randomPersona: true, seat: 1,
        ready: true, online: true, bot: true, persona: 'orks-mek', level: 'normal',
        line: 'Варбосс: копит на гаргантов',
    }];
    drawLobby({
        name: 'Хозяин', faction: 'эльдары', me: 'p1', host: 'p1', isHost: true, ready: false, bots,
        start: { ok: true, msg: '' }, players: randomPersonaSeats, factions: LOBBY_FACTIONS,
    });
    texts = textsOf(FSUI.modernRoot);
    if (!texts.some(t => /Варбосс · Орки · бот/.test(t))) return 'случайная личность скрыла известную фракцию';
    if (texts.some(t => /копит на гаргантов/.test(t))) return 'подсказка случайной личности просочилась в лобби';
    const randomTag = nodesWithClass(FSUI.modernRoot, 'fs-bot-tag').find(n => /случайная личность/.test(n.textContent));
    if (!randomTag || randomTag.textContent !== 'случайная личность · обычный'
        || /Большие игрушки|гаргант/i.test(randomTag.title)) return 'в лобби показано имя или описание случайной личности';
    const personaMenus = [];
    (function walk(n) { if (!n) return; if (n.tagName === 'SELECT' && /fs-bot-select/.test(n.className)) personaMenus.push(n); for (const c of n.children || []) walk(c); })(FSUI.modernRoot);
    if (personaMenus.length !== 3 || personaMenus[1].value !== '__fs_random_persona__' || personaMenus[1].disabled) return 'случайная личность не отмечена в меню хозяина';

    // Four seats — no room for another bot.
    drawLobby({
        name: 'Хозяин', faction: 'эльдары', me: 'p1', host: 'p1', isHost: true, ready: false, bots,
        start: { ok: true, msg: '' }, players: seats.concat([LOBBY_SEATS[1], LOBBY_SEATS[2]]), factions: LOBBY_FACTIONS,
    });
    if (addButton(buttonsOf(FSUI.modernRoot))) return 'при четырёх местах кнопка «+ Добавить бота» лишняя';
    return true;
});

screen('lobby-6', 'двое выбрали одну фракцию: второй автоматически получает другие цвета, ручной раскраски в лобби нет, партия красит так же', () => {
    const seats = LOBBY_SEATS.map(p => Object.assign({}, p, { faction: 'некроны', ready: false }));
    drawLobby({
        name: 'Гость', faction: 'некроны', me: 'p2', host: 'p1', isHost: false, ready: false,
        start: { ok: false, msg: 'Ждём готовность: Гость, Третий.' }, players: seats, factions: LOBBY_FACTIONS,
    });
    const texts = textsOf(FSUI.modernRoot);
    if (texts.some(t => /Та же фракция у/.test(t) || /Раскраска армии/.test(t))) return 'лобби всё ещё показывает ручную раскраску или подсказку о ней';
    const expected = FSUI.palette(null, FS_CATALOG_SCREENS.autoPrimaries(seats).get(1));
    if (expected.primary === FS_CATALOG_SCREENS.factionColor('некроны')) return 'второму игроку оставлен цвет фракции';
    const inputs = [];
    (function walk(n) { if (!n) return; if (n.tagName === 'INPUT' && n.type === 'color') inputs.push(n); for (const c of n.children || []) walk(c); })(FSUI.modernRoot);
    if (inputs.length) return 'игроку доступны поля ручной раскраски: ' + inputs.length;
    // The game itself paints the seats the same way the lobby showed.
    const live = FS_RULES.newGame({ seed: 5, players: seats.map(p => ({ faction: p.faction, name: p.name, palette: p.palette })) });
    if (live.players[1].color !== expected.primary) return 'партия красит второе место иначе, чем обещало лобби: ' + live.players[1].color;
    if (new Set(live.players.map(p => p.color)).size !== 3) return 'три игрока одной фракции не получили три разных цвета';
    return true;
});

screen('lobby-color-contrast', 'четыре игрока одной фракции получают перцептивно различимые цвета во всех фракциях', () => {
    const lab = hex => {
        const n = parseInt(String(hex || '').replace('#', ''), 16);
        const linear = value => {
            const v = value / 255;
            return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        };
        const r = linear((n >> 16) & 255), g = linear((n >> 8) & 255), b = linear(n & 255);
        const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
        const y = r * 0.2126729 + g * 0.7151522 + b * 0.072175;
        const z = (r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883;
        const f = value => value > 216 / 24389 ? Math.cbrt(value) : (24389 / 27 * value + 16) / 116;
        const fx = f(x), fy = f(y), fz = f(z);
        return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
    };
    const deltaE = (a, b) => {
        const x = lab(a), y = lab(b);
        return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
    };
    for (const faction of FS_CATALOG_SCREENS.factions) {
        const players = Array.from({ length: 4 }, (_, seat) => ({ seat, faction: faction.id }));
        const colors = [...FS_CATALOG_SCREENS.autoPrimaries(players).values()];
        if (colors.length !== 4 || new Set(colors).size !== 4) return faction.id + ': не выданы четыре отдельных цвета';
        let min = Infinity;
        for (let i = 0; i < colors.length; i++) for (let j = i + 1; j < colors.length; j++) {
            min = Math.min(min, deltaE(colors[i], colors[j]));
        }
        if (min < 35) return faction.id + ': минимальная цветовая разница ΔE ' + min.toFixed(1) + ' < 35';
    }
    return true;
});

screen('lobby-4', 'гость: «Готов» запирает фракцию, повторное нажатие снимает готовность; подсказка ждёт хозяина', () => {
    const readies = [], picks = [];
    drawLobby({
        name: 'Гость', faction: 'некроны', me: 'p2', host: 'p1', isHost: false, ready: true,
        start: { ok: true, msg: '' }, players: LOBBY_SEATS, factions: LOBBY_FACTIONS,
        onReady: flag => readies.push(flag), onFaction: id => picks.push(id),
    });
    let buttons = buttonsOf(FSUI.modernRoot);
    const ready = buttons.find(b => textsOf(b).some(t => /^Готов/.test(t)));
    if (!ready) return 'у гостя нет кнопки «Готов»';
    if (ready.disabled) return 'кнопка «Готов» серая, хотя фракция выбрана';
    if (buttons.some(b => textsOf(b).some(t => /^Начать игру$/.test(t)))) return 'гостю показана кнопка «Начать игру»';
    ready.click();
    if (readies.join() !== 'false') return 'повторное нажатие не снимает готовность: ' + readies.join();
    const tiles = buttons.filter(b => /fs-faction\b/.test(b.className) && !/fs-faction-/.test(b.className));
    const other = tiles.find(b => textsOf(b).some(t => /Орки/.test(t)));
    if (!other) return 'в сетке нет второй фракции';
    // Readiness never traps the choice: a second click always reaches the
    // client, which drops the readiness and asks the server for the new army.
    if (other.disabled) return 'готовая плитка фракции заперта — перевыбрать можно только перезагрузкой';
    if (!textsOf(other).some(t => /снимет готовность/.test(t))) return 'плитка не предупреждает, что смена снимет готовность';
    other.click();
    if (picks.join() !== 'орки') return 'смена фракции после готовности не дошла до клиента: ' + picks.join();
    picks.length = 0;
    if (!textsOf(FSUI.modernRoot).some(t => /ждём, когда Хозяин начнёт игру/.test(t))) return 'нет подсказки, что ждём хозяина';
    // Not ready yet: the tiles are open, the button offers «Готов».
    drawLobby({
        name: 'Гость', faction: 'некроны', me: 'p2', host: 'p1', isHost: false, ready: false,
        start: { ok: false, msg: 'Ждём готовность: Гость.' }, players: LOBBY_SEATS, factions: LOBBY_FACTIONS,
        onReady: flag => readies.push(flag), onFaction: id => picks.push(id),
    });
    buttons = buttonsOf(FSUI.modernRoot);
    const open = buttons.filter(b => /fs-faction\b/.test(b.className) && !/fs-faction-/.test(b.className)).find(b => textsOf(b).some(t => /Орки/.test(t)));
    if (!open || open.disabled) return 'не готовый гость не может сменить фракцию';
    open.click();
    if (picks.join() !== 'орки') return 'смена фракции не дошла до клиента: ' + picks.join();
    buttons.find(b => textsOf(b).some(t => /^Готов$/.test(t))).click();
    if (readies.join() !== 'false,true') return 'кнопка «Готов» не отправила готовность: ' + readies.join();
    return true;
});

screen('lobby-5', 'клиент: список комнаты от сервера возвращает фракцию и готовность места, хозяин получает «Начать игру», нажатия уходят на сервер', () => {
    // The same FSGame as in the browser, with the network replaced by a recorder:
    // what the server broadcasts must drive the lobby, not the client's memory.
    const sent = [], handlers = {};
    const net = {
        connected: true,
        on(type, fn) { (handlers[type] ||= []).push(fn); return net; },
        send(msg) { sent.push(msg); return true; },
        faction(faction) { return net.send({ t: 'faction', faction }); },
        ready(flag) { return net.send({ t: 'ready', ready: flag !== false }); },
        start() { return net.send({ t: 'start' }); },
        kick(id) { return net.send({ t: 'kick', id }); },
        palette(pal) { return net.send({ t: 'palette', palette: pal }); },
        options(opts) { return net.send(Object.assign({ t: 'options' }, opts)); },
        undo: nothing, cmd: nothing,
    };
    const emit = (type, msg) => { for (const fn of handlers[type] || []) fn(msg); };
    const savedNet = ctx.FSNet;
    ctx.FSNet = { connect: () => net };
    const game = Object.create(FS_GAME.prototype);
    Object.assign(game, {
        room: 'ABCD', name: 'Хозяин', id: '', faction: '', ready: false, publicId: '', status: '', state: null,
        lobby: { code: '', players: [], factions: [], started: false, host: '', start: { ok: false, msg: '' } },
        invites: [], palette: null, testMode: 'game', battle: { kind: 'ground', units: {}, cards: [] },
        refresh: nothing, onState: nothing,
        // No page here: the invite link is the browser's business.
        shareLink: () => 'http://localhost/?room=ABCD',
    });
    try {
        game.connect();
        const factions = LOBBY_FACTIONS.map(f => Object.assign({}, f));
        emit('joined', { id: 'secret', publicId: 'p1', room: 'ABCD', seat: 0, palette: null, started: false, factions, invites: [] });
        if (game.publicId !== 'p1') return 'клиент не запомнил публичный id места';
        // The page was reloaded: the client has no faction, the server's list has it.
        const seats = LOBBY_SEATS.map(p => Object.assign({}, p));
        emit('room', { code: 'ABCD', host: 'p1', start: { ok: false, msg: 'Ждём выбор фракции: Третий.' }, players: seats });
        if (game.faction !== 'эльдары') return 'фракция места не вернулась из списка комнаты: ' + game.faction;
        if (game.lobby.host !== 'p1' || !game.lobbyMe() || game.lobbyMe().name !== 'Хозяин') return 'клиент не нашёл себя в списке';
        let buttons = buttonsOf(FSUI.modernRoot);
        const start = buttons.find(b => textsOf(b).some(t => /^Начать игру$/.test(t)));
        if (!start) return 'хозяин не получил кнопку «Начать игру»';
        if (!start.disabled) return 'кнопка старта активна, хотя сервер сказал ждать';
        // The length of the party: the host has the choices, the click goes to the
        // server, and the list that comes back selects the chosen length.
        const words = b => textsOf(b).join(' ');
        const lengths = buttons.filter(b => /fs-rounds-choice/.test(b.className));
        if (lengths.map(b => words(b).replace(/\D/g, '')).join() !== '5,8') return 'хозяину показаны не те длины партии: ' + lengths.map(words).join(' | ');
        if (!lengths.find(b => /8/.test(words(b)) && /классика/.test(words(b)) && /is-selected/.test(b.className))) return 'по умолчанию не выбрана классика на 8';
        lengths.find(b => /5/.test(words(b)) && /блиц/.test(words(b))).click();
        const length = sent.find(m => m.t === 'options');
        if (!length || length.rounds !== 5) return 'выбор блица не ушёл на сервер';
        const blitzChosen = () => buttonsOf(FSUI.modernRoot).some(b => /fs-rounds-choice/.test(b.className) && /5/.test(words(b)) && /is-selected/.test(b.className));
        if (blitzChosen()) return 'клиент выбрал длину сам, не дождавшись сервера';
        emit('room', { code: 'ABCD', host: 'p1', rounds: 5, start: { ok: false, msg: 'Ждём выбор фракции: Третий.' }, players: seats });
        if (!blitzChosen()) return 'список комнаты не выбрал блиц';
        // Everybody is ready: the button opens and the click goes to the server.
        emit('room', { code: 'ABCD', host: 'p1', rounds: 5, start: { ok: true, msg: '' }, players: seats });
        buttons = buttonsOf(FSUI.modernRoot);
        buttons.find(b => textsOf(b).some(t => /^Начать игру$/.test(t))).click();
        if (!sent.some(m => m.t === 'start')) return 'нажатие «Начать игру» не ушло на сервер';
        // A change of the faction goes to the server; the client does not wait for itself.
        buttons.filter(b => /fs-faction\b/.test(b.className) && !/fs-faction-/.test(b.className))
            .find(b => textsOf(b).some(t => /Орки/.test(t))).click();
        const pick = sent.find(m => m.t === 'faction');
        if (!pick || pick.faction !== 'орки') return 'смена фракции не ушла на сервер';
        // The host leaves: the guest becomes the host, this seat is a guest with «Готов».
        emit('joined', { id: 'secret2', publicId: 'p2', room: 'ABCD', seat: 1, palette: null, started: false, factions, invites: [] });
        emit('room', { code: 'ABCD', host: 'p1', rounds: 5, start: { ok: false, msg: 'Ждём готовность: Гость.' },
            players: seats.map(p => p.id === 'p2' ? Object.assign({}, p, { ready: false }) : p) });
        if (game.faction !== 'некроны' || game.ready !== false) return 'место гостя не синхронизировано: ' + game.faction + '/' + game.ready;
        buttons = buttonsOf(FSUI.modernRoot);
        if (buttons.some(b => /fs-rounds-choice/.test(b.className))) return 'гостю показаны кнопки длины партии — выбирает хозяин';
        if (!textsOf(FSUI.modernRoot).some(t => /Партия на 5 раундов \(блиц\)/.test(t))) return 'гость не видит выбранную длину партии';
        const ready = buttons.find(b => textsOf(b).some(t => /^Готов$/.test(t)));
        if (!ready) return 'гость не получил кнопку «Готов»';
        ready.click();
        const flag = sent.find(m => m.t === 'ready');
        if (!flag || flag.ready !== true) return 'нажатие «Готов» не ушло на сервер';
        emit('room', { code: 'ABCD', host: 'p1', start: { ok: true, msg: '' }, players: seats });
        if (game.ready !== true) return 'готовность не вернулась из списка комнаты';
        if (!textsOf(FSUI.modernRoot).some(t => /Вы готовы — ждём остальных/.test(t))) return 'заголовок не говорит, что игрок готов';
        // A ready player still re-picks his army: the client drops the readiness
        // and sends the new faction in one go, so nobody has to reload the page.
        sent.length = 0;
        const other = buttonsOf(FSUI.modernRoot).filter(b => /fs-faction\b/.test(b.className) && !/fs-faction-/.test(b.className))
            .find(b => textsOf(b).some(t => /Орки/.test(t)));
        if (!other) return 'готовому гостю не показана вторая фракция';
        other.click();
        if (!sent.some(m => m.t === 'faction' && m.faction === 'орки')) return 'новая фракция не ушла на сервер';
        // One message is enough: the server drops readiness itself. A separate
        // «not ready» produced two snapshots, and the older one restored the army.
        if (sent.some(m => m.t === 'ready' && m.ready === false)) return 'смена фракции всё ещё шлёт отдельную «не готов» и гоняет два снимка комнаты';
        if (game.ready !== false) return 'клиент остался готов после смены фракции';
        if (game.faction !== 'орки') return 'клиент не показал выбранную фракцию сразу: ' + game.faction;
        // Another seat's update may arrive before our own snapshot. Its list
        // still names the old army and ready=true; that must not undo the click.
        emit('room', { code: 'ABCD', host: 'p1', start: { ok: false, msg: 'Ждём готовность: Гость.' },
            players: seats.map(p => p.id === 'p2' ? Object.assign({}, p, { ready: true }) : p) });
        if (game.faction !== 'орки') return 'устаревший снимок комнаты вернул старую фракцию: ' + game.faction;
        if (game.ready) return 'устаревший снимок комнаты снова сделал игрока готовым';
        // The confirming snapshot names the new army; only then is the pending
        // pick cleared, and the server's readiness becomes the truth again.
        emit('room', { code: 'ABCD', host: 'p1', start: { ok: false, msg: 'Ждём готовность: Гость.' },
            players: seats.map(p => p.id === 'p2' ? Object.assign({}, p, { faction: 'орки', ready: false }) : p) });
        if (game.pendingFaction) return 'подтверждённая фракция не сняла ожидание: ' + game.pendingFaction;
        if (game.faction !== 'орки' || game.ready) return 'подтверждение сервера не совпало с выбором';
        // And another pick straight after that, before its own confirmation:
        // the second click must be accepted just like the first.
        sent.length = 0;
        const necrons = buttonsOf(FSUI.modernRoot).filter(b => /fs-faction\b/.test(b.className) && !/fs-faction-/.test(b.className))
            .find(b => textsOf(b).some(t => /Некроны/.test(t)));
        if (!necrons) return 'после выбора орков пропала плитка некронов';
        necrons.click();
        if (!sent.some(m => m.t === 'faction' && m.faction === 'некроны')) return 'третий выбор подряд не ушёл на сервер';
        if (game.faction !== 'некроны') return 'третий выбор не показан сразу: ' + game.faction;
        emit('room', { code: 'ABCD', host: 'p1', start: { ok: false, msg: 'Ждём готовность: Гость.' },
            players: seats.map(p => p.id === 'p2' ? Object.assign({}, p, { faction: 'орки', ready: true }) : p) });
        if (game.faction !== 'некроны') return 'снимок с прежними орками снова запер выбор: ' + game.faction;
        emit('room', { code: 'ABCD', host: 'p1', start: { ok: false, msg: 'Ждём готовность: Гость.' },
            players: seats.map(p => p.id === 'p2' ? Object.assign({}, p, { faction: 'некроны', ready: false }) : p) });
        if (game.faction !== 'некроны' || game.pendingFaction || game.ready) return 'подтверждение третьего выбора не пришло';
        return true;
    } finally {
        ctx.FSNet = savedNet;
    }
});

screen('lobby-2', 'после партии лобби не остаётся на экране — уходит по первой же отрисовке', () => {
    drawLobby();
    if (!FSUI.currentLobby) throw new Error('лобби не показано — проверять нечего');
    FSUI.update(party('lobby-2'), SCREEN_CTX);
    const classes = [];
    (function walk(n) {
        if (!n) return;
        classes.push(String(n.className || ''));
        for (const c of n.children || []) walk(c);
    })(FSUI.modernRoot);
    // Лобби — это `fs-lobby`; панель партии — `fs-topbar`. Если отрисовка не
    // вышла из режима лобби, на экране окажутся оба.
    if (classes.some(c => /(^|\s)fs-lobby(\s|$)/.test(c))) return 'лобби осталось поверх партии (fs-lobby в дереве)';
    if (!classes.some(c => /(^|\s)fs-topbar(\s|$)/.test(c))) return 'панель партии не нарисована (нет fs-topbar)';
    const texts = textsOf(FSUI.modernRoot);
    if (texts.some(t => /Стратегическая игра · 2–4 игрока/.test(t))) return 'текст лобби остался на экране';
    return true;
});

screen('lan-identities-ui', 'переподключение, разные комнаты, безопасный перенос старого секрета и комната по умолчанию', () => {
    const old = {
        store: ctx.Store, net: ctx.FSNet, location: ctx.location, url: ctx.URL, params: ctx.URLSearchParams, history: ctx.history,
        query: ctx.document.querySelector, create: FS_VIEW.create, ground: FS_VIEW.spaceGround, mount: FSUI.mount,
        hand: FSUI.onHandPlay, undo: FSUI.onUndo,
    };
    const methods = ['setupCamera', 'bindPointer', 'bindSetupKeys', 'bindUndoKey', 'showLobby'];
    const originals = methods.map(name => FS_GAME.prototype[name]);
    const values = new Map(), connections = [];
    let defaultRoom = '', failKey = '';
    try {
        ctx.Store = {
            get: key => values.get(key) || null,
            set: (key, value) => { if (key === failKey) return false; values.set(key, value); return true; },
            remove: key => values.delete(key),
        };
        ctx.URL = URL;
        ctx.URLSearchParams = URLSearchParams;
        ctx.history = { replaceState: nothing };
        ctx.document.querySelector = selector => selector === 'meta[name="fs-default-room"]'
            ? { getAttribute: () => defaultRoom } : null;
        ctx.FSNet = { connect: opts => {
            const handlers = {};
            const net = { on(name, fn) { handlers[name] = fn; return net; } };
            connections.push({ opts, handlers });
            return net;
        } };
        FS_VIEW.create = () => ({});
        FS_VIEW.spaceGround = nothing;
        FSUI.mount = nothing;
        methods.forEach(name => { FS_GAME.prototype[name] = nothing; });
        const open = room => {
            const url = new URL('http://localhost/?name=Игрок');
            if (room !== null) url.searchParams.set('room', room);
            ctx.location = { search: url.search, href: url.href };
            const game = new FS_GAME({ location: {}, camera: {} });
            return { game, connection: connections[connections.length - 1] };
        };
        const joined = (entry, room, id) => entry.connection.handlers.joined({ room, id, seat: 0, factions: [] });
        const alphaId = 'A'.repeat(32), betaId = 'B'.repeat(32);
        const first = open(' alpha ');
        if (first.connection.opts.room !== 'ALPHA') return 'код комнаты не приведён к виду сервера';
        joined(first, 'ALPHA', alphaId);
        const second = open('beta');
        if (second.connection.opts.id) return 'в новую комнату передан секрет предыдущей';
        joined(second, 'BETA', betaId);
        const alpha = open(' ALpHa '), beta = open('BETA');
        if (alpha.game.id !== alphaId || alpha.connection.opts.id !== alphaId) return 'после входа в BETA потеряно место ALPHA';
        if (beta.game.id !== betaId || beta.connection.opts.id !== betaId) return 'для BETA выбран чужой секрет';
        joined(alpha, 'ALPHA', '');
        if (alpha.game.id !== alphaId || values.get('fs.id.ALPHA') !== alphaId) return 'отказ сервера стёр сохранённый секрет';

        // Old servers issued public ids such as p1. They cannot be used as a
        // credential in an unrelated room; hardened servers never issue them.
        values.set('fs.id', 'p1');
        if (open('GAMMA').connection.opts.id) return 'старый публичный id использован как секрет';
        const legacy = 'L'.repeat(32), fresh = 'N'.repeat(32);
        values.set('fs.id', legacy);
        const other = open('GAMMA');
        if (other.connection.opts.id !== legacy) return 'не предложен старый непредсказуемый секрет';
        joined(other, 'GAMMA', fresh);
        if (values.get('fs.id') !== legacy) return 'вход в другую комнату потерял старый секрет';
        const refused = open('DELTA');
        joined(refused, 'DELTA', '');
        if (values.get('fs.id') !== legacy) return 'отказ при переносе потерял старый секрет';
        const migrated = open('DELTA');
        if (migrated.connection.opts.id !== legacy) return 'старый секрет не повторён после отказа';
        joined(migrated, 'DELTA', legacy);
        if (values.get('fs.id.DELTA') !== legacy || values.has('fs.id')) return 'подтверждённый секрет не привязан к комнате';
        const unwritable = 'U'.repeat(32);
        values.set('fs.id', unwritable);
        failKey = 'fs.id.EPSILON';
        const failedSave = open('EPSILON');
        joined(failedSave, 'EPSILON', unwritable);
        if (values.get('fs.id') !== unwritable) return 'старый секрет удалён при неудачном сохранении';
        failKey = ''; values.delete('fs.id');

        // The server supplies the default code in the page: it identifies the
        // room before the first hello, even without a room query parameter.
        defaultRoom = 'BETA';
        const plain = open(null);
        if (plain.connection.opts.room !== 'BETA' || plain.connection.opts.id !== betaId) return 'обычный адрес не вернул место комнаты по умолчанию';
        defaultRoom = '__FS_DEFAULT_ROOM__';
        const unresolved = open(null);
        if (unresolved.connection.opts.room || unresolved.connection.opts.id) return 'незаполненная метка принята за код комнаты';
        return true;
    } finally {
        ctx.Store = old.store; ctx.FSNet = old.net; ctx.location = old.location;
        ctx.URL = old.url; ctx.URLSearchParams = old.params; ctx.history = old.history;
        ctx.document.querySelector = old.query;
        FS_VIEW.create = old.create; FS_VIEW.spaceGround = old.ground; FSUI.mount = old.mount;
        FSUI.onHandPlay = old.hand; FSUI.onUndo = old.undo;
        methods.forEach((name, i) => { FS_GAME.prototype[name] = originals[i]; });
    }
});

screen('lan-retry-ui', 'сеть повторяет свой секрет после отказа и принимает новый после успешного входа', () => {
    const sockets = [], timers = [];
    class Socket {
        static OPEN = 1;
        constructor() { this.readyState = Socket.OPEN; this.sent = []; sockets.push(this); }
        send(text) { this.sent.push(JSON.parse(text)); }
        close() { if (this.onclose) this.onclose(); }
    }
    const sandbox = vm.createContext({
        location: { protocol: 'http:', host: 'localhost:8080' },
        WebSocket: Socket, setTimeout: fn => timers.push(fn),
    });
    const network = vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/fs/FSNet.js'), 'utf8') + '\nFSNet', sandbox);
    const original = 'A'.repeat(32), replacement = 'B'.repeat(32);
    const net = network.connect({ room: 'ALPHA', id: original, name: 'Игрок' });
    const first = sockets[0];
    first.onopen();
    if (first.sent[0].id !== original) return 'первое соединение не отправило свой секрет';
    first.onmessage({ data: JSON.stringify({ t: 'joined', id: '', room: 'ALPHA' }) });
    if (net.id !== original) return 'отказ очистил секрет сетевого клиента';
    first.onclose();
    if (!timers.length) return 'после обрыва не назначено переподключение';
    timers.shift()();
    const retry = sockets[1];
    retry.onopen();
    if (retry.sent[0].id !== original) return 'переподключение потеряло секрет после отказа';
    retry.onmessage({ data: JSON.stringify({ t: 'joined', id: replacement, room: 'ALPHA' }) });
    if (net.id !== replacement) return 'успешный вход не обновил секрет';
    net.stop();
    return true;
});

screen('net-palette-1', 'цвет армии отправляется при каждом выборе, а не только первый раз, и повторяется при переподключении', () => {
    const sockets = [];
    class Socket {
        static OPEN = 1;
        constructor() { this.readyState = Socket.OPEN; this.sent = []; sockets.push(this); }
        send(text) { this.sent.push(JSON.parse(text)); }
        close() {}
    }
    const sandbox = vm.createContext({
        location: { protocol: 'http:', host: 'localhost:8080' }, WebSocket: Socket, setTimeout: () => 0, Date,
    });
    const network = vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/fs/FSNet.js'), 'utf8') + '\nFSNet', sandbox);
    const net = network.connect({ room: 'ALPHA', name: 'Игрок' });
    const socket = sockets[0];
    net.palette(null);
    net.palette({ primary: '#112233' });
    const colours = socket.sent.map(m => m.palette && m.palette.primary);
    if (colours.join() !== ',#112233') return 'отправлены цвета: ' + JSON.stringify(socket.sent);
    socket.onopen();
    const hello = socket.sent.at(-1);
    return hello.palette && hello.palette.primary === '#112233' ? true : 'при подключении цвет потерян: ' + JSON.stringify(hello);
});

screen('net-state-coalesce', 'сеть отдаёт игре только последнее состояние и не чаще раза в 50 мс; другие сообщения не обгоняют его', () => {
    // Два бота друг против друга шлют состояние после каждого хода, а рисовать его
    // дороже, чем читать: очередь не должна расти, показывается всегда свежее.
    const sockets = [], timers = [];
    let clock = 1000;
    class Socket {
        static OPEN = 1;
        constructor() { this.readyState = Socket.OPEN; this.sent = []; sockets.push(this); }
        send(text) { this.sent.push(JSON.parse(text)); }
        close() { if (this.onclose) this.onclose(); }
    }
    const sandbox = vm.createContext({
        location: { protocol: 'http:', host: 'localhost:8080' },
        WebSocket: Socket, setTimeout: (fn, ms) => timers.push({ fn, ms }),
        Date: { now: () => clock }, document: { hidden: false },
    });
    const network = vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/fs/FSNet.js'), 'utf8') + '\nFSNet', sandbox);
    const net = network.connect({ room: 'ALPHA', id: 'A'.repeat(32), name: 'Игрок' });
    const socket = sockets[0];
    socket.onopen();
    const log = [];
    net.on('state', msg => log.push('состояние ' + msg.view.n));
    net.on('err', msg => log.push('ошибка ' + msg.msg));
    const send = msg => socket.onmessage({ data: JSON.stringify(msg) });
    const fire = () => { for (const timer of timers.splice(0)) timer.fn(); };
    const burst = (from, to) => { for (let n = from; n < to; n++) send({ t: 'state', view: { n } }); };
    // 1. Тридцать состояний подряд: игре уходит одно, последнее, и не сразу.
    burst(0, 30);
    if (log.length) return 'состояние дошло до игры без очереди: ' + log.join(', ');
    if (timers.length !== 1) return 'на тридцать состояний назначено таймеров: ' + timers.length + ', ждали один';
    if (timers[0].ms !== 0) return 'первое состояние после тишины ждёт ' + timers[0].ms + ' мс, ждали 0';
    fire();
    if (log.join() !== 'состояние 29') return 'из тридцати состояний игра получила: ' + log.join(', ');
    // 2. Следующая пачка через 10 мс: между состояниями игры не меньше 50 мс.
    clock += 10;
    burst(30, 60);
    if (timers.length !== 1 || timers[0].ms !== 40) return 'вторая пачка ждёт ' + (timers[0] && timers[0].ms) + ' мс, ждали 40';
    fire();
    if (log.join() !== 'состояние 29,состояние 59') return 'после второй пачки игра получила: ' + log.join(', ');
    // 3. Ошибка не обгоняет состояние, пришедшее до неё, и не теряется за ним.
    clock += 100;
    log.length = 0;
    burst(60, 62);
    send({ t: 'err', msg: 'отказ' });
    if (log.join() !== 'состояние 61,ошибка отказ') return 'порядок сообщений нарушен: ' + log.join(', ');
    send({ t: 'state', view: { n: 62 } });
    fire();
    if (log.join() !== 'состояние 61,ошибка отказ,состояние 62') return 'после ошибки игра получила: ' + log.join(', ');
    // 4. Обрыв связи выбрасывает состояние, которое ещё ждало: сервер пришлёт новое.
    clock += 100;
    log.length = 0;
    burst(70, 72);
    socket.onclose();
    fire();
    if (log.length) return 'состояние оборванного соединения дошло до игры: ' + log.join(', ');
    // 5. Скрытая вкладка: кадров она не рисует, а таймеры браузер растягивает до секунд —
    // состояние идёт в игру сразу, как раньше, и очереди после него не остаётся.
    sandbox.document.hidden = true;
    clock += 100;
    send({ t: 'state', view: { n: 80 } });
    if (log.join() !== 'состояние 80') return 'скрытая вкладка ждёт таймера: ' + log.join(', ');
    sandbox.document.hidden = false;
    fire();
    if (log.join() !== 'состояние 80') return 'состояние скрытой вкладки пришло второй раз: ' + log.join(', ');
    net.stop();
    return true;
});

// ============================================================================
head('Панель участников: что в ней напечатано');

screen('panel-1', 'панель участников печатает числа жетонов, а не исходник замыкания', () => {
    const st = party('panel-1');
    st.players[0].assets = { forge: 1, cache: 2, reinforcement: 0 };
    st.players[1].assets = { forge: 0, cache: 0, reinforcement: 0 };
    FSUI.update(st, SCREEN_CTX);
    const texts = textsOf(FSUI.modernRoot);
    // На экране был текст «kind => (face ? face.assetCount(kind) : 0)»: в
    // строку ресурсов передавали функцию, а не её значение.
    const leaked = texts.filter(t => /=>|assetCount|face \?/.test(t));
    if (leaked.length) return 'в панели исходник замыкания: ' + leaked[0];
    return true;
});

screen('panel-2', 'три значка ресурсов показывают ровно то, что лежит у игрока', () => {
    const st = party('panel-2');
    st.players[0].assets = { forge: 1, cache: 2, reinforcement: 3 };
    FSUI.update(st, SCREEN_CTX);
    const chips = [];
    (function walk(n) {
        if (!n) return;
        if (String(n.className || '').includes('fs-asset-chip')) {
            chips.push(textsOf(n).join('|'));
        }
        for (const c of n.children || []) walk(c);
    })(FSUI.modernRoot);
    if (chips.length !== 6) return 'значков ресурсов ' + chips.length + ', ждали 6 (по три на игрока)';
    const mine = chips.slice(0, 3).join(' ');
    for (const n of ['1', '2', '3']) {
        if (!new RegExp('(^|\\|)' + n + '($|\\|)').test(chips.slice(0, 3).join('|'))) {
            return 'у первого игрока нет числа ' + n + ' (видно: ' + mine + ')';
        }
    }
    return true;
});

screen('panel-3', 'панель партии рисуется на настоящей партии', () => {
    const st = party('panel-3');
    FSUI.update(st, SCREEN_CTX);
    const texts = textsOf(FSUI.modernRoot);
    if (!texts.some(t => /FORBIDDEN STARS/.test(t))) return 'нет верхней плашки игры';
    if (!texts.some(t => /Раунд 1/.test(t))) return 'нет номера раунда';
    return true;
});

// ============================================================================
head('Командная игра 2×2: лобби и панель участников');

/** Четверо за столом: двое людей и двое ботов; команды назначены хозяином и игроками. */
const TEAM_SEATS = [
    { id: 'p1', name: 'Хозяин', faction: 'эльдары', seat: 0, ready: false, online: true, bot: false, team: 0 },
    { id: 'p2', name: 'Гость', faction: 'некроны', seat: 1, ready: true, online: true, bot: false, team: 1 },
    { id: 'bot1', name: 'Варбосс', faction: 'орки', seat: 2, ready: true, online: true, bot: true, persona: 'orks-waaagh', level: 'normal', team: 0 },
    { id: 'bot2', name: 'Фаэрон', faction: 'некроны', seat: 3, ready: true, online: true, bot: true, persona: 'necrons-phalanx', level: 'normal', team: 1 },
];

screen('team-lobby-1', 'лобби: хозяин включает «2×2», каждый выбирает команду, ботам команду назначает хозяин, «Начать» серая, пока команды не два на два', () => {
    const bots = { personas: FS_BOT_SCREENS.PERSONAS.map(x => ({ id: x.id, name: x.name, text: x.text, faction: x.faction || null })), levels: FS_BOT_SCREENS.LEVELS.map(l => ({ id: l.id, name: l.name })) };
    const switched = [], picked = [], botPatches = [];
    const base = {
        name: 'Хозяин', faction: 'эльдары', me: 'p1', host: 'p1', isHost: true, ready: false, bots, factions: LOBBY_FACTIONS,
        onParty: mode => switched.push(mode), onTeam: team => picked.push(team), onBot: (id, patch) => botPatches.push([id, patch]),
    };
    // Режим выключен: три кнопки режима (один режим за раз), выбора команды нет.
    drawLobby(Object.assign({}, base, { teams: false, start: { ok: true, msg: '' }, players: LOBBY_SEATS.slice(0, 2) }));
    let buttons = buttonsOf(FSUI.modernRoot);
    const mode = label => buttons.find(b => /fs-mode-choice/.test(b.className) && textsOf(b).some(t => t === label));
    const teamsOn = mode('2×2');
    if (!teamsOn || !mode('2–4') || !mode('4–8')) return 'у хозяина нет трёх кнопок режима: «2–4», «2×2» и «Коалиция»';
    if (!/is-selected/.test(mode('2–4').className) || /is-selected/.test(teamsOn.className)) return 'выбран не тот режим: каждый за себя';
    if (nodesWithClass(FSUI.modernRoot, 'fs-team-pick').length) return 'выбор команды показан без командного режима';
    teamsOn.click();
    if (switched.join() !== 'teams') return 'кнопка «2×2» не включила режим: ' + switched.join();
    mode('4–8').click();
    if (switched.join() !== 'teams,coalition') return 'кнопка «Коалиция» не включила режим: ' + switched.join();
    // Режим включён, команды неполные: выбор команды, метки у мест, «Начать» серая и причина.
    const why = 'В каждой команде должно быть по два игрока: сейчас в «А» — 3, в «Б» — 1.';
    drawLobby(Object.assign({}, base, { teams: true, start: { ok: false, msg: why }, players: TEAM_SEATS.map(p => p.id === 'bot2' ? Object.assign({}, p, { team: 0 }) : p) }));
    buttons = buttonsOf(FSUI.modernRoot);
    const pick = nodesWithClass(FSUI.modernRoot, 'fs-team-pick')[0];
    if (!pick) return 'при включённом режиме нет строки «Ваша команда»';
    const choices = buttonsOf(pick);
    if (choices.length !== 2) return 'в выборе команды должно быть две кнопки, найдено ' + choices.length;
    if (!/is-selected/.test(choices[0].className) || /is-selected/.test(choices[1].className)) return 'выбранной подсвечена не команда хозяина (А)';
    if (!textsOf(choices[0]).includes('3 из 2')) return 'кнопка А не показывает, сколько мест занято: ' + textsOf(choices[0]).join('|');
    choices[1].click();
    if (picked.join() !== '1') return 'кнопка «Б» не передала команду 1: ' + picked.join();
    const tags = nodesWithClass(FSUI.modernRoot, 'fs-team-tag');
    if (tags.length !== 4) return 'у каждого из четырёх мест должна быть метка команды, найдено ' + tags.length;
    const start = buttons.find(b => textsOf(b).some(t => /^Начать игру$/.test(t)));
    if (!start || !start.disabled) return '«Начать игру» должна быть серой, пока команды не два на два';
    if (!textsOf(FSUI.modernRoot).some(t => t === why)) return 'под кнопкой нет причины: ' + why;
    // Бот: четвёртое меню — его команда; смена уходит хозяину сервера как { team }.
    const selects = [];
    (function walk(n) { if (!n) return; if (n.tagName === 'SELECT') selects.push(n); for (const c of n.children || []) walk(c); })(FSUI.modernRoot);
    const menus = selects.filter(x => /fs-bot-select/.test(x.className));
    if (menus.length !== 8) return 'у двух ботов должно быть по четыре меню (фракция, характер, уровень, команда), найдено ' + menus.length;
    const botTeam = menus[3];
    if (botTeam.value !== '0') return 'меню команды бота не показывает его команду: ' + botTeam.value;
    botTeam.value = '1';
    for (const fn of botTeam.listeners.change || []) fn({ target: botTeam });
    if (JSON.stringify(botPatches[botPatches.length - 1]) !== JSON.stringify(['bot1', { team: 1 }])) return 'смена команды бота не ушла серверу: ' + JSON.stringify(botPatches);
    // Два на два: кнопка «Начать игру» живая.
    drawLobby(Object.assign({}, base, { teams: true, start: { ok: true, msg: '' }, players: TEAM_SEATS }));
    const go = buttonsOf(FSUI.modernRoot).find(b => textsOf(b).some(t => /^Начать игру$/.test(t)));
    if (!go || go.disabled) return 'при двух и двух «Начать игру» должна работать';
    // Гость: режим не его, команду выбирает сам.
    drawLobby(Object.assign({}, base, { teams: true, isHost: false, me: 'p2', name: 'Гость', faction: 'некроны', start: { ok: true, msg: '' }, players: TEAM_SEATS }));
    const guestTexts = textsOf(FSUI.modernRoot);
    if (!guestTexts.some(t => /Командная игра 2×2 — выбирает хозяин комнаты/.test(t))) return 'гость не видит, что режим выбирает хозяин';
    if (buttonsOf(FSUI.modernRoot).some(b => textsOf(b).some(t => t === '2–4'))) return 'гость видит кнопки режима хозяина';
    const guestPick = buttonsOf(nodesWithClass(FSUI.modernRoot, 'fs-team-pick')[0]);
    if (guestPick.length !== 2 || !/is-selected/.test(guestPick[1].className)) return 'у гостя выбрана не его команда (Б)';
    return true;
});

screen('team-lobby-2', 'клиент: настоящие FSNet и FSGame — список комнаты с командами включает выбор команды, а «2×2», «β» и команда бота уходят на сервер своими сообщениями', () => {
    // The network is the real FSNet.js over a recorder socket: the shapes of the
    // messages are the client's own, the server's list is what drives the lobby.
    const sockets = [];
    class Socket {
        static OPEN = 1;
        constructor() { this.readyState = Socket.OPEN; this.sent = []; sockets.push(this); }
        send(text) { this.sent.push(JSON.parse(text)); }
        close() { if (this.onclose) this.onclose(); }
    }
    const sandbox = vm.createContext({ location: { protocol: 'http:', host: 'localhost:8080' }, WebSocket: Socket, setTimeout: () => 0 });
    const network = vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/fs/FSNet.js'), 'utf8') + '\nFSNet', sandbox);
    const savedNet = ctx.FSNet;
    ctx.FSNet = network;
    const game = Object.create(FS_GAME.prototype);
    Object.assign(game, {
        room: 'ABCD', name: 'Хозяин', id: '', faction: '', ready: false, publicId: '', status: '', state: null,
        lobby: { code: '', players: [], factions: [], started: false, host: '', start: { ok: false, msg: '' } },
        invites: [], palette: null, testMode: 'game', battle: { kind: 'ground', units: {}, cards: [] },
        refresh: nothing, onState: nothing,
        shareLink: () => 'http://localhost/?room=ABCD',
    });
    try {
        game.connect();
        const socket = sockets[0];
        socket.onopen();
        const hear = msg => socket.onmessage({ data: JSON.stringify(msg) });
        const factions = LOBBY_FACTIONS.map(f => Object.assign({}, f));
        const seats = TEAM_SEATS.map(p => Object.assign({}, p));
        // What the server sends with the list: the menus of the bots come from it.
        const bots = { personas: FS_BOT_SCREENS.PERSONAS.map(x => ({ id: x.id, name: x.name, text: x.text, faction: x.faction || null })), levels: FS_BOT_SCREENS.LEVELS.map(l => ({ id: l.id, name: l.name })) };
        const room = extra => Object.assign({ t: 'room', code: 'ABCD', host: 'p1', rounds: 8, teams: true, bots,
            start: { ok: false, msg: 'В каждой команде должно быть по два игрока: сейчас в «А» — 3, в «Б» — 1.' }, players: seats }, extra || {});
        hear({ t: 'joined', id: 'secret', publicId: 'p1', room: 'ABCD', seat: 0, palette: null, started: false, factions, invites: [] });
        hear(room({ players: seats.map(p => p.id === 'bot2' ? Object.assign({}, p, { team: 0 }) : p) }));
        const buttons = () => buttonsOf(FSUI.modernRoot);
        const modeButton = label => buttons().find(b => /fs-mode-choice/.test(b.className) && !/fs-team-choice/.test(b.className) && textsOf(b).some(t => t === label));
        if (!modeButton('2×2') || !/is-selected/.test(modeButton('2×2').className)) return 'список комнаты с командами не выбрал режим «2×2»';
        // The lengths of the party stay the lengths: the mode buttons are not among them.
        if (buttons().filter(b => /fs-rounds-choice/.test(b.className)).length !== 2) return 'кнопки режима попали в длины партии';
        const pick = nodesWithClass(FSUI.modernRoot, 'fs-team-pick')[0];
        if (!pick) return 'список комнаты с командами не показал выбор команды';
        const choices = buttonsOf(pick);
        if (!/is-selected/.test(choices[0].className)) return 'выбрана не команда хозяина (А)';
        // The clicks reach the server as the messages of the protocol, with real numbers.
        const lastOf = type => socket.sent.filter(m => m.t === type).pop();
        modeButton('2–4').click();
        if (JSON.stringify(lastOf('options')) !== JSON.stringify({ t: 'options', mode: 'ffa' })) return 'кнопка «2–4» отправила ' + JSON.stringify(lastOf('options'));
        modeButton('2×2').click();
        if (JSON.stringify(lastOf('options')) !== JSON.stringify({ t: 'options', mode: 'teams' })) return 'кнопка «2×2» отправила ' + JSON.stringify(lastOf('options'));
        modeButton('4–8').click();
        if (JSON.stringify(lastOf('options')) !== JSON.stringify({ t: 'options', mode: 'coalition' })) return 'кнопка «Коалиция» отправила ' + JSON.stringify(lastOf('options'));
        choices[1].click();
        if (JSON.stringify(lastOf('team')) !== JSON.stringify({ t: 'team', team: 1 })) return 'кнопка «Б» отправила ' + JSON.stringify(lastOf('team'));
        const menus = [];
        (function walk(n) { if (!n) return; if (n.tagName === 'SELECT' && /fs-bot-select/.test(n.className)) menus.push(n); for (const c of n.children || []) walk(c); })(FSUI.modernRoot);
        if (menus.length !== 8) return 'у двух ботов должно быть по четыре меню, найдено ' + menus.length;
        menus[3].value = '1';
        for (const fn of menus[3].listeners.change || []) fn({ target: menus[3] });
        const botMsg = lastOf('bot');
        if (!botMsg || botMsg.id !== 'bot1' || botMsg.team !== 1) return 'меню команды бота отправило ' + JSON.stringify(botMsg) + ' (ждали число 1)';
        // Every player picks his own team; the guest has no mode buttons.
        hear({ t: 'joined', id: 'secret2', publicId: 'p2', room: 'ABCD', seat: 1, palette: null, started: false, factions, invites: [] });
        hear(room({ start: { ok: true, msg: '' } }));
        if (buttons().some(b => /fs-mode-choice/.test(b.className) && !/fs-team-choice/.test(b.className))) return 'гостю показаны кнопки режима — режим выбирает хозяин';
        const guestPick = buttonsOf(nodesWithClass(FSUI.modernRoot, 'fs-team-pick')[0]);
        if (guestPick.length !== 2 || !/is-selected/.test(guestPick[1].className)) return 'у гостя выбрана не его команда (Б)';
        guestPick[0].click();
        if (JSON.stringify(lastOf('team')) !== JSON.stringify({ t: 'team', team: 0 })) return 'кнопка «А» гостя отправила ' + JSON.stringify(lastOf('team'));
        // The host switches the mode off: the next list is a free-for-all and the pick is gone.
        hear(room({ teams: false, players: seats.map(p => { const q = Object.assign({}, p); delete q.team; return q; }) }));
        if (nodesWithClass(FSUI.modernRoot, 'fs-team-pick').length) return 'после выключения режима выбор команды остался на экране';
        if (!textsOf(FSUI.modernRoot).some(t => /Каждый сам за себя — режим выбирает хозяин комнаты/.test(t))) return 'гость не видит, что режим «каждый за себя»';
        return true;
    } finally {
        ctx.FSNet = savedNet;
    }
});

/** Шесть за столом «Коалиции»: три команды по двое, люди и боты вперемешку. */
const COALITION_SEATS = [
    { id: 'p1', name: 'Хозяин', faction: 'эльдары', seat: 0, ready: false, online: true, bot: false, team: 0 },
    { id: 'p2', name: 'Гость', faction: 'некроны', seat: 1, ready: true, online: true, bot: false, team: 1 },
    { id: 'bot1', name: 'Варбосс', faction: 'орки', seat: 2, ready: true, online: true, bot: true, persona: 'orks-waaagh', level: 'normal', team: 2 },
    { id: 'bot2', name: 'Фаэрон', faction: 'некроны', seat: 3, ready: true, online: true, bot: true, persona: 'necrons-phalanx', level: 'normal', team: 0 },
    { id: 'bot3', name: 'Варбосс', faction: 'орки', seat: 4, ready: true, online: true, bot: true, persona: 'orks-waaagh', level: 'normal', team: 1 },
    { id: 'bot4', name: 'Фаэрон', faction: 'некроны', seat: 5, ready: true, online: true, bot: true, persona: 'necrons-phalanx', level: 'normal', team: 2 },
];

screen('coal-lobby-1', 'лобби «Коалиции»: один режим из трёх, карты на 4 тайла нет (только на 3), четыре команды, ботам команду назначает хозяин, до восьми мест; гость видит режим, но не меняет', () => {
    const bots = { personas: FS_BOT_SCREENS.PERSONAS.map(x => ({ id: x.id, name: x.name, text: x.text, faction: x.faction || null })), levels: FS_BOT_SCREENS.LEVELS.map(l => ({ id: l.id, name: l.name })) };
    const parties = [], maps = [], picked = [], botPatches = [];
    const base = {
        name: 'Хозяин', faction: 'эльдары', me: 'p1', host: 'p1', isHost: true, ready: false, bots, factions: LOBBY_FACTIONS,
        onParty: mode => parties.push(mode), onMap: map => maps.push(map), onTeam: team => picked.push(team), onBot: (id, patch) => botPatches.push([id, patch]),
        teams: true, party: 'coalition', map: 2, maxSeats: 8, start: { ok: true, msg: '' }, players: COALITION_SEATS,
    };
    drawLobby(base);
    let buttons = buttonsOf(FSUI.modernRoot);
    const modeButtons = buttons.filter(b => /fs-mode-choice/.test(b.className) && !/fs-team-choice|fs-map-choice/.test(b.className));
    if (modeButtons.length !== 3) return 'кнопок режима ' + modeButtons.length + ', ждали три: «2–4», «2×2», «Коалиция»';
    const selected = modeButtons.filter(b => /is-selected/.test(b.className));
    if (selected.length !== 1 || !textsOf(selected[0]).includes('Коалиция')) return 'выбран не один режим «Коалиция»: ' + selected.map(b => textsOf(b).join('|')).join(' ; ');
    // No map choice at all: the coalition map is fixed at three tiles a team,
    // even when the room snapshot still carries the old map 2.
    if (buttons.some(b => /fs-map-choice/.test(b.className))) return 'игроку показана кнопка выбора карты коалиции';
    if (textsOf(FSUI.modernRoot).some(t => /4 тайла/.test(t))) return 'карта «Коалиция (4 тайла на команду)» всё ещё в лобби';
    // Команды: четыре кнопки α…ε с числом занятых мест; у хозяина выбрана α.
    const pick = nodesWithClass(FSUI.modernRoot, 'fs-team-pick')[0];
    const choices = buttonsOf(pick);
    if (choices.length !== 4) return 'в выборе команды ' + choices.length + ' кнопок, ждали четыре (α, β, γ, ε)';
    if (choices.map(b => textsOf(b)[0]).join('') !== 'αβγε') return 'символы команд: ' + choices.map(b => textsOf(b)[0]).join('');
    if (!textsOf(choices[0]).includes('2 из 2') || !textsOf(choices[2]).includes('2 из 2') || !textsOf(choices[3]).includes('0 из 2')) return 'числа занятых мест: ' + choices.map(b => textsOf(b).join('|')).join(' ; ');
    if (!/is-selected/.test(choices[0].className)) return 'у хозяина выбрана не его команда (α)';
    if (!/is-team-c/.test(choices[2].className) || !/is-team-d/.test(choices[3].className)) return 'у кнопок γ и ε нет своих цветов команд';
    choices[3].click();
    if (picked.join() !== '3') return 'кнопка «ε» передала команду ' + picked.join();
    // У каждого из шести мест метка своей команды.
    const tags = nodesWithClass(FSUI.modernRoot, 'fs-team-tag');
    if (tags.length !== 6) return 'меток команд ' + tags.length + ', ждали шесть';
    // The badge spells the word in caps itself and keeps the symbol lowercase:
    // a CSS uppercase would raise α to Α, and the symbol would read as a letter again.
    const tagTexts = tags.map(t => textsOf(t).join(''));
    if (tagTexts.some(x => !/^КОМАНДА [αβγε]$/.test(x))) return 'бейджи команд не с греческим символом: ' + tagTexts.join('|');
    const uiCss = fs.readFileSync(path.join(ROOT, 'js/fs/FSUI.css'), 'utf8');
    if (/\.fs-team-tag[{,][^}]*text-transform/.test(uiCss)) return 'бейджу команды снова задан uppercase в CSS: символ поднимется в букву';
    // Бот: меню команды с четырьмя пунктами.
    const selects = [];
    (function walk(n) { if (!n) return; if (n.tagName === 'SELECT') selects.push(n); for (const c of n.children || []) walk(c); })(FSUI.modernRoot);
    const teamMenus = selects.filter(x => /fs-bot-select/.test(x.className) && x.title === 'Команда бота');
    if (teamMenus.length !== 4) return 'меню команд у четырёх ботов, найдено ' + teamMenus.length;
    if ((teamMenus[0].children || []).length !== 4) return 'в меню команды бота ' + (teamMenus[0].children || []).length + ' пункта, ждали четыре';
    teamMenus[0].value = '3';
    for (const fn of teamMenus[0].listeners.change || []) fn({ target: teamMenus[0] });
    if (JSON.stringify(botPatches[botPatches.length - 1]) !== JSON.stringify(['bot1', { team: 3 }])) return 'смена команды бота не ушла серверу: ' + JSON.stringify(botPatches);
    // Свободные места: «Добавить бота» есть, пока нет восьми.
    const addBot = () => buttonsOf(FSUI.modernRoot).some(b => /fs-add-bot/.test(b.className));
    if (!addBot()) return 'при шести местах из восьми кнопки «Добавить бота» нет';
    const eight = COALITION_SEATS.concat([
        { id: 'bot5', name: 'Бот', faction: 'орки', seat: 6, ready: true, online: true, bot: true, level: 'normal', team: 2 },
        { id: 'bot6', name: 'Бот', faction: 'орки', seat: 7, ready: true, online: true, bot: true, level: 'normal', team: 3 },
    ]);
    drawLobby(Object.assign({}, base, { players: eight }));
    if (addBot()) return 'при восьми местах кнопка «Добавить бота» осталась';
    // Две команды по двое — как в «2×2»: четыре кнопки команд остаются (хозяин вправе разбить стол).
    // Гость: режим и карта названы, кнопок режима и карты нет, команду выбирает сам.
    drawLobby(Object.assign({}, base, { isHost: false, me: 'p2', name: 'Гость', faction: 'некроны' }));
    const guestTexts = textsOf(FSUI.modernRoot);
    if (!guestTexts.some(t => /Коалиция — режим выбирает хозяин комнаты/.test(t))) return 'гость не видит, что режим выбирает хозяин';
    if (guestTexts.some(t => /4 тайла/.test(t))) return 'гостю видна карта на 4 тайла';
    buttons = buttonsOf(FSUI.modernRoot);
    if (buttons.some(b => /fs-map-choice/.test(b.className))) return 'гостю показаны кнопки карты';
    if (buttons.some(b => /fs-mode-choice/.test(b.className) && !/fs-team-choice/.test(b.className))) return 'гостю показаны кнопки режима';
    const guestPick = buttonsOf(nodesWithClass(FSUI.modernRoot, 'fs-team-pick')[0]);
    if (guestPick.length !== 4 || !/is-selected/.test(guestPick[1].className)) return 'у гостя выбрана не его команда (Б)';
    return true;
});

screen('coal-lobby-2', 'клиент: настоящие FSNet и FSGame — три кнопки режима шлют { mode }, выбора карты нет (4 тайла убрана, коалиция только на 3), а список комнаты с «Коалицией» показывает режим и до восьми мест', () => {
    const sockets = [];
    class Socket {
        static OPEN = 1;
        constructor() { this.readyState = Socket.OPEN; this.sent = []; sockets.push(this); }
        send(text) { this.sent.push(JSON.parse(text)); }
        close() { if (this.onclose) this.onclose(); }
    }
    const sandbox = vm.createContext({ location: { protocol: 'http:', host: 'localhost:8080' }, WebSocket: Socket, setTimeout: () => 0 });
    const network = vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/fs/FSNet.js'), 'utf8') + '\nFSNet', sandbox);
    const savedNet = ctx.FSNet;
    ctx.FSNet = network;
    const game = Object.create(FS_GAME.prototype);
    Object.assign(game, {
        room: 'ABCD', name: 'Хозяин', id: '', faction: '', ready: false, publicId: '', status: '', state: null,
        lobby: { code: '', players: [], factions: [], started: false, host: '', start: { ok: false, msg: '' } },
        invites: [], palette: null, testMode: 'game', battle: { kind: 'ground', units: {}, cards: [] },
        refresh: nothing, onState: nothing,
        shareLink: () => 'http://localhost/?room=ABCD',
    });
    try {
        game.connect();
        const socket = sockets[0];
        socket.onopen();
        const hear = msg => socket.onmessage({ data: JSON.stringify(msg) });
        const factions = LOBBY_FACTIONS.map(f => Object.assign({}, f));
        const bots = { personas: FS_BOT_SCREENS.PERSONAS.map(x => ({ id: x.id, name: x.name, text: x.text, faction: x.faction || null })), levels: FS_BOT_SCREENS.LEVELS.map(l => ({ id: l.id, name: l.name })) };
        const room = extra => Object.assign({ t: 'room', code: 'ABCD', host: 'p1', rounds: 8, teams: true, coalition: true, party: 'coalition', map: 2, maxSeats: 8, bots,
            start: { ok: true, msg: '' }, players: COALITION_SEATS }, extra || {});
        hear({ t: 'joined', id: 'secret', publicId: 'p1', room: 'ABCD', seat: 0, palette: null, started: false, factions, invites: [] });
        hear(room());
        const lastOf = type => socket.sent.filter(m => m.t === type).pop();
        const buttons = () => buttonsOf(FSUI.modernRoot);
        const modeButton = label => buttons().find(b => /fs-mode-choice/.test(b.className) && !/fs-team-choice|fs-map-choice/.test(b.className) && textsOf(b).some(t => t === label));
        if (!modeButton('4–8') || !/is-selected/.test(modeButton('4–8').className)) return 'список комнаты с «Коалицией» не выбрал режим «Коалиция»';
        modeButton('2×2').click();
        if (JSON.stringify(lastOf('options')) !== JSON.stringify({ t: 'options', mode: 'teams' })) return 'кнопка «2×2» отправила ' + JSON.stringify(lastOf('options'));
        modeButton('4–8').click();
        if (JSON.stringify(lastOf('options')) !== JSON.stringify({ t: 'options', mode: 'coalition' })) return 'кнопка «Коалиция» отправила ' + JSON.stringify(lastOf('options'));
        if (buttons().some(b => /fs-map-choice/.test(b.className))) return 'клиенту показаны кнопки выбора карты коалиции';
        if (textsOf(FSUI.modernRoot).some(t => /4 тайла/.test(t))) return 'карта на 4 тайла всё ещё в лобби';
        // Мест в комнате восемь: при шести хозяин ещё может добавить бота.
        if (!buttons().some(b => /fs-add-bot/.test(b.className))) return 'в комнате «Коалиции» на восемь мест при шести игроках нет «Добавить бота»';
        const choices = buttonsOf(nodesWithClass(FSUI.modernRoot, 'fs-team-pick')[0]);
        if (choices.length !== 4) return 'кнопок команд ' + choices.length + ', ждали четыре';
        choices[2].click();
        if (JSON.stringify(lastOf('team')) !== JSON.stringify({ t: 'team', team: 2 })) return 'кнопка «В» отправила ' + JSON.stringify(lastOf('team'));
        // Обычное лобби на двоих: ни выбора карты, ни четырёх команд.
        hear(room({ teams: false, coalition: false, party: 'ffa', map: 1, maxSeats: 4, players: COALITION_SEATS.slice(0, 2).map(p => { const q = Object.assign({}, p); delete q.team; return q; }) }));
        if (buttons().some(b => /fs-map-choice/.test(b.className)) || nodesWithClass(FSUI.modernRoot, 'fs-team-pick').length) return 'в обычном лобби остались карта или команды';
        return true;
    } finally {
        ctx.FSNet = savedNet;
    }
});

screen('coal-lobby-3', 'лобби красит места по командам теми же оттенками, что и партия: первому игроку команды — первый оттенок, второму — второй, своя раскраска игрока остаётся за ним; без командного режима — как раньше', () => {
    const paints = ctx.FS_RULES_CONFIG.TEAM_PAINTS;
    const catalog = FS_CATALOG_SCREENS, saved = catalog.autoPrimaries;
    let drawn = null;
    catalog.autoPrimaries = function (players, teams) { const out = saved.call(this, players, teams); drawn = { teams, out }; return out; };
    const shown = (seats, extra) => {
        drawn = null;
        drawLobby(Object.assign({ name: 'Хозяин', faction: 'эльдары', me: 'p1', host: 'p1', isHost: true, ready: false, factions: LOBBY_FACTIONS,
            start: { ok: true, msg: '' }, players: seats }, extra));
        return drawn && seats.map(p => drawn.out.get(p.seat));
    };
    const played = (seats, teams, coalition) => FS_RULES.newGame({ seed: 5, players: seats.map(p => ({ faction: p.faction, name: p.name, palette: p.palette })), teams, coalition })
        .players.map(p => p.color);
    try {
        // «2×2»: А — оранжево-красный и оранжево-жёлтый, Б — синий и голубой.
        let lobby = shown(TEAM_SEATS, { teams: true, party: 'teams' });
        if (lobby.join() !== [paints[0][0], paints[1][0], paints[0][1], paints[1][1]].join()) return '«2×2»: в лобби цвета ' + lobby.join();
        if (lobby.join() !== played(TEAM_SEATS, [0, 1, 0, 1]).join()) return '«2×2»: партия красит иначе, чем показало лобби: ' + played(TEAM_SEATS, [0, 1, 0, 1]).join();
        // «Коалиция»: три команды, у каждой две близкие краски; все шесть различны.
        lobby = shown(COALITION_SEATS, { teams: true, party: 'coalition', map: 1, maxSeats: 8 });
        const want = [paints[0][0], paints[1][0], paints[2][0], paints[0][1], paints[1][1], paints[2][1]];
        if (lobby.join() !== want.join()) return '«Коалиция»: в лобби цвета ' + lobby.join() + ', ждали ' + want.join();
        if (lobby.join() !== played(COALITION_SEATS, [0, 1, 2, 0, 1, 2], { map: 1 }).join()) return '«Коалиция»: партия красит иначе, чем показало лобби';
        if (new Set(lobby).size !== 6) return 'у шести мест не шесть разных цветов';
        // Раскраска, которую игрок выбрал сам, остаётся за ним — и в лобби, и в партии.
        const own = COALITION_SEATS.map(p => p.seat === 2 ? Object.assign({}, p, { palette: { primary: '#123456', secondary1: '#234567', secondary2: '#345678' } }) : p);
        lobby = shown(own, { teams: true, party: 'coalition', map: 1, maxSeats: 8 });
        if (lobby[2] !== '#123456' || played(own, [0, 1, 2, 0, 1, 2], { map: 1 })[2] !== '#123456') return 'своя краска игрока не осталась за ним: ' + lobby[2];
        // Без командного режима лобби красит как раньше: по фракции, повтор — сдвигом оттенка.
        lobby = shown(TEAM_SEATS, { teams: false });
        if (drawn.teams !== undefined) return 'вне командного режима лобби передало команды в раскраску';
        if (lobby.some(c => paints.some(pair => pair.includes(c)))) return 'вне командного режима места получили командные оттенки';
    } finally {
        catalog.autoPrimaries = saved;
    }
    return true;
});

screen('team-paint-1', 'цвет метки команды, её жетонов целей и рамки счёта один и тот же и взят из приглушённых красок партии (TEAM_PAINTS)', () => {
    const css = fs.readFileSync(path.join(ROOT, 'js/fs/FSUI.css'), 'utf8');
    const paints = ctx.FS_RULES_CONFIG.TEAM_PAINTS;
    const vars = css.match(/\.fs-shell\{(--team-a:[^}]*)\}/);
    if (!vars) return 'в FSUI.css нет переменных --team-a…d у .fs-shell';
    const letters = ['a', 'b', 'c', 'd'];
    for (const [i, letter] of letters.entries()) {
        const found = vars[1].match(new RegExp('--team-' + letter + ':(#[0-9a-fA-F]{6})'));
        if (!found) return 'нет цвета --team-' + letter;
        if (!paints[i].includes(found[1].toLowerCase())) return 'метка команды ' + letter + ' — ' + found[1] + ', а краски партии ' + paints[i].join(' и ');
        const tokenColor = (ctx.FS_RULES_CONFIG.TEAM_COLORS || [])[i];
        if (!tokenColor || tokenColor.toLowerCase() !== found[1].toLowerCase()) return 'цвет жетонов целей команды ' + letter + ' отличается от метки: ' + tokenColor;
        // The tinted background and the frame of the tag and the score cell use the same colour.
        const tinted = [...css.matchAll(new RegExp('\\.fs-(?:team-tag|team-score-cell)\\.is-team-' + letter + '\\{[^}]*?(#[0-9a-fA-F]{6})[0-9a-fA-F]{2}', 'g'))].map(m => m[1].toLowerCase());
        if (!tinted.length || tinted.some(hex => hex !== found[1].toLowerCase())) return 'фон или рамка метки команды ' + letter + ' другого цвета: ' + tinted.join(', ');
    }
    return true;
});

screen('coal-hud-1', 'панель участников «Коалиции»: игроки одной команды стоят рядом, общий запас и доход показаны один раз, счёт команды не дублируется у каждого', () => {
    const six = ['эльдары', 'орки', 'некроны', 'тираниды', 'космодесант', 'империя-тау'].map((faction, i) => ({ faction, name: 'И' + i, id: 'p' + i }));
    const st = FS_RULES.newReadyGame({ seed: 'coal-hud', players: six, teams: [0, 1, 2, 0, 1, 2], coalition: { map: 1 } });
    st.players[0].objectives = 2; st.players[3].objectives = 1;
    for (let team = 0; team < 3; team++) {
        const stock = FS_RULES.player(st, team);
        stock.setMateriel(8 + team);
        stock.setAsset('forge', team + 1);
        stock.setAsset('cache', team + 2);
        stock.setAsset('reinforcement', team + 3);
    }
    FSUI.update(FS_RULES.view(st, 0), SCREEN_CTX);
    const rows = nodesWithClass(FSUI.modernRoot, 'fs-player');
    if (rows.length !== 6) return 'строк участников ' + rows.length + ', ждали 6';
    const teamOf = r => ['is-team-a', 'is-team-b', 'is-team-c', 'is-team-d'].find(c => r.className.split(/\s+/).includes(c));
    if (rows.map(teamOf).join(' ') !== 'is-team-a is-team-a is-team-b is-team-b is-team-c is-team-c') return 'союзники не стоят рядом: ' + rows.map(teamOf).join(' ');
    const groups = nodesWithClass(FSUI.modernRoot, 'fs-player-team-group');
    if (groups.length !== 3 || groups.some(group => nodesWithClass(group, 'fs-player').length !== 2)) return 'группы команд/число игроков: ' + groups.map(group => nodesWithClass(group, 'fs-player').length).join(',');
    for (let team = 0; team < groups.length; team++) {
        const group = groups[team];
        if (nodesWithClass(group, 'fs-team-shared-resources').length !== 1
            || nodesWithClass(group, 'fs-team-resource-stats').length !== 1
            || nodesWithClass(group, 'fs-team-shared-assets').length !== 1) return 'общие ресурсы команды ' + team + ' показаны не одним комплектом';
        if (nodesWithClass(group, 'fs-player-stats').length || nodesWithClass(group, 'fs-player-assets').length) return 'общие ресурсы продублированы в строках команды ' + team;
        const stats = textsOf(nodesWithClass(group, 'fs-team-resource-stats')[0]);
        const assets = textsOf(nodesWithClass(group, 'fs-team-shared-assets')[0]);
        const expectedIncome = st.players.reduce((sum, player, seat) => sum
            + (st.teams[seat] === team ? FS_RULES.materielIncome(st, player.seat) : 0), 0);
        if (!stats.includes(String(8 + team)) || !stats.includes('+' + expectedIncome)
            || !assets.includes(String(team + 1)) || !assets.includes(String(team + 2))
            || !assets.includes(String(team + 3))) return 'неверный общий запас/доход команды ' + team + ': ' + stats.join('/') + ' · ' + assets.join('/');
    }
    const score = nodesWithClass(FSUI.modernRoot, 'fs-team-score-cell');
    if (score.length !== 3) return 'в счёте команд ' + score.length + ' ячеек, ждали 3';
    if (!textsOf(score[0]).includes('3 / 3') || !textsOf(score[1]).includes('0 / 3') || !textsOf(score[2]).includes('0 / 3')) return 'счёт команд: ' + score.map(c => textsOf(c).join('|')).join(' ; ');
    // Четыре команды: четвёртая рисуется своим классом и тоже образует одну группу.
    const eight = ['эльдары', 'орки', 'некроны', 'тираниды', 'космодесант', 'империя-тау', 'инквизиция', 'сестры-битвы'].map((faction, i) => ({ faction, name: 'И' + i, id: 'p' + i }));
    const st4 = FS_RULES.newReadyGame({ seed: 'coal-hud-4', players: eight, teams: [0, 1, 2, 3, 0, 1, 2, 3], coalition: { map: 2 } });
    FSUI.update(FS_RULES.view(st4, 0), SCREEN_CTX);
    const score4 = nodesWithClass(FSUI.modernRoot, 'fs-team-score-cell');
    const groups4 = nodesWithClass(FSUI.modernRoot, 'fs-player-team-group');
    if (score4.length !== 4 || !/is-team-d/.test(score4[3].className)) return 'у четырёх команд ячеек ' + score4.length + ' и четвёртая без своего класса';
    if (groups4.length !== 4 || groups4.some(group => nodesWithClass(group, 'fs-player').length !== 2)) return 'групп при четырёх командах: ' + groups4.length;
    if (!textsOf(score4[0]).includes('0 / 4')) return 'нужно четыре жетона, показано: ' + textsOf(score4[0]).join('|');
    return true;
});

screen('team-hud-1', 'панель участников: метка команды у каждого, союзник назван, счёт жетонов команд общий; в обычной партии ничего этого нет', () => {
    const four = ['эльдары', 'орки', 'некроны', 'тираниды'].map((faction, i) => ({ faction, name: 'И' + i, id: 'p' + i }));
    const st = FS_RULES.newReadyGame({ seed: 'team-hud', players: four, teams: [0, 1, 0, 1] });
    st.players[0].objectives = 3; st.players[2].objectives = 2; st.players[1].objectives = 1;
    FSUI.update(FS_RULES.view(st, 0), SCREEN_CTX);
    const rows = nodesWithClass(FSUI.modernRoot, 'fs-player');
    if (rows.length !== 4) return 'строк участников ' + rows.length + ', ждали 4';
    const classes = rows.map(r => ['is-team-a', 'is-team-b', 'is-mate'].filter(c => r.className.split(/\s+/).includes(c)).join('+'));
    if (classes.join(' ') !== 'is-team-a is-team-b is-team-a+is-mate is-team-b') return 'метки команд и союзника у строк: ' + classes.join(' ');
    if (!textsOf(rows[2]).some(t => /союзник/.test(t))) return 'союзник не назван в строке';
    if (textsOf(rows[3]).some(t => /союзник/.test(t))) return 'противник назван союзником';
    const score = nodesWithClass(FSUI.modernRoot, 'fs-team-score-cell');
    if (score.length !== 2) return 'в счёте команд ' + score.length + ' ячейки, ждали 2';
    if (!textsOf(score[0]).includes('5 / 8') || !textsOf(score[1]).includes('1 / 8')) return 'счёт команд не сумма двух игроков: ' + score.map(c => textsOf(c).join('|')).join(' ; ');
    // Обычная партия: ни меток, ни счёта команд.
    FSUI.update(party('team-hud-ffa'), SCREEN_CTX);
    if (nodesWithClass(FSUI.modernRoot, 'fs-team-tag').length || nodesWithClass(FSUI.modernRoot, 'fs-team-score').length) return 'в обычной партии нарисованы команды';
    return true;
});

// ============================================================================
head('Камера: правая кнопка и высота');

/**
 * Камера на заглушке вида. Babylon нужен только в _syncCamera — его
 * подменяем, всё остальное (углы, пределы, ввод) настоящее.
 */
function cameraOnBoard() {
    const scene = {
        camera: { position: { set: nothing }, setTarget: nothing, fov: 0 },
        world: { canvas: { clientWidth: 1400, clientHeight: 900 } },
        engine: { getAspectRatio: () => 16 / 9 },
        refreshMatrices: nothing,
        pointerToGround: (px, py) => ({ x: px, y: py }),
        fitShadowFrustum: nothing,
    };
    const cam = new CAMERA(scene, { bounds: { w: 520, h: 780 } });
    cam.attach({ addEventListener: nothing, removeEventListener: nothing, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) });
    return cam;
}

function gameCamera() {
    const cam = cameraOnBoard();
    const game = Object.create(FS_GAME.prototype);
    game.app = { camera: cam, location: { width: 520, height: 780 } };
    game.setupCamera.call(game);
    return cam;
}

const cameraPoint = cam => [cam.target.x, cam.target.y, cam.target.h];
const cameraDistance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

/** Нажатие кнопки мыши по доске: e.button 0 — левая, 2 — правая. */
const press = (button, x, y, pointerId) => ({ button, clientX: x, clientY: y, pointerId: pointerId || 1, pointerType: 'mouse', preventDefault: nothing });
const moveTo = (x, y, pointerId) => ({ clientX: x, clientY: y, pointerId: pointerId || 1, pointerType: 'mouse', preventDefault: nothing });

screen('cam-1', 'правая кнопка поворачивает камеру: глаз на месте, вид меняется', () => {
    // В игре ПКМ должна КРУТИТЬ камеру: это первое, чего ждёшь от 3D-сцены.
    // Запертый азимут отбирал поворот и оставлял только панораму.
    const cam = cameraOnBoard();
    const az0 = cam.azimuth, e0 = cam._eye();
    cam._onDown(press(2, 400, 400));
    cam._onMove(moveTo(700, 400));
    cam._onUp({ pointerId: 1 });
    if (Math.abs(cam.azimuth - az0) < 0.05) return 'камера не повернулась: азимут остался ' + az0.toFixed(3);
    // Поворот — это поворот: ГЛАЗ остаётся на месте, вокруг него ходит вид.
    // (Точка взгляда при этом законно уезжает — она и есть «куда смотрим».)
    const e1 = cam._eye();
    const drift = Math.hypot(e1.x - e0.x, e1.y - e0.y, e1.h - e0.h);
    if (drift > 1) return 'вместо поворота камера переехала на ' + drift.toFixed(1) + ' px';
    if (Math.abs(cam.target.x - e0.x) < 1 && Math.abs(cam.target.y - e0.y) < 1) return 'вид не изменился: цель осталась прежней';
    if (cam._pointers.size) return 'кнопка не отпущена — камера продолжит крутиться';
    return true;
});

screen('cam-2', 'правая кнопка меняет наклон, не трогая поворот', () => {
    const cam = cameraOnBoard();
    const az0 = cam.azimuth, pitch0 = cam.pitch, e0 = cam._eye();
    cam._onDown(press(2, 400, 400));
    cam._onMove(moveTo(400, 120));           // по вертикали — наклон
    cam._onUp({ pointerId: 1 });
    if (Math.abs(cam.pitch - pitch0) < 0.02) return 'наклон не изменился';
    if (Math.abs(cam.azimuth - az0) > 1e-9) return 'движение по вертикали повернуло камеру по горизонтали';
    const e1 = cam._eye();
    if (Math.hypot(e1.x - e0.x, e1.y - e0.y, e1.h - e0.h) > 1) return 'камера переехала вместо наклона';
    return true;
});

screen('cam-3', 'Q/E не двигают камеру: эти клавиши не её', () => {
    // Раньше Q/E были полётом камеры («вниз/вверх» вдоль мировой вертикали):
    // при взгляде сверху полёт уводил камеру вперёд, а не поднимал её. Теперь
    // Q/E камере не принадлежат — их забирает игра (поворот тайла).
    const cam = cameraOnBoard();
    // Высота камеры — это lift и target.h: старое «поднятие/опускание» двигало
    // именно их (полёт вдоль мировой вертикали), а не наклон.
    const before = { pitch: cam.pitch, x: cam.target.x, y: cam.target.y, h: cam.target.h, lift: cam.lift };
    // Каждая клавиша проверяется ОТДЕЛЬНО: Q и E двигали камеру в разные
    // стороны, и пара «вниз, потом вверх» возвращала её на место — проверка
    // на паре проходила бы при полностью рабочем старом поведении.
    for (const code of ['KeyQ', 'KeyE']) {
        cam._onKey({ code, preventDefault: nothing }, true);
        for (let i = 0; i < 20; i++) cam.update(1 / 60);
        cam._onKey({ code, preventDefault: nothing }, false);
        if (cam.pitch !== before.pitch) return code + ' изменила наклон камеры: ' + before.pitch.toFixed(3) + ' → ' + cam.pitch.toFixed(3);
        if (cam.target.x !== before.x || cam.target.y !== before.y) return code + ' сдвинула камеру по карте';
        if (cam.target.h !== before.h || cam.lift !== before.lift) {
            return code + ' изменила высоту камеры: lift ' + before.lift.toFixed(3) + ' → ' + cam.lift.toFixed(3);
        }
        if (cam._keys.size) return code + ' попала в набор клавиш полёта';
    }
    return true;
});

screen('cam-4', 'Q/E не перехватываются камерой: игра получает их целиком', () => {
    // Если камера зовёт preventDefault на Q/E, приказ «повернуть тайл» может не
    // сработать: клавишу уже съел кто-то другой.
    const cam = cameraOnBoard();
    const taken = [];
    for (const code of ['KeyQ', 'KeyE']) {
        cam._onKey({ code, preventDefault: () => taken.push(code) }, true);
        cam._onKey({ code, preventDefault: () => taken.push(code) }, false);
    }
    if (taken.length) return 'камера перехватила ' + taken.join(', ');
    return true;
});

screen('cam-5', 'сборка карты поворачивает тайл по Q/E', () => {
    // Проверка на стык: клавиши у камеры отобраны, значит поворот тайла обязан
    // работать в игре. Смотрим сам обработчик FSGame (он на window, в захвате).
    const listeners = [];
    const fakeWindow = { addEventListener: (type, fn) => listeners.push({ type, fn }) };
    const game = Object.create(FS_GAME.prototype);
    game.app = { camera: cameraOnBoard() };
    game.mode = 'placeTile';
    game.pending = { tile: '1A' };
    const setup = {
        record: { myTurn: true },
    };
    game.state = { systems: [], setup: { stage: 'tiles' }, players: [] };
    const turns = [];
    game.transformSetupTile = action => turns.push(action);
    // BoardSetup.of(state) спрашиваем у настоящего движка: подсовываем запись
    // ровно такую, какую он отдаёт на сборке карты.
    const savedOf = BOARD_SETUP.of;
    BOARD_SETUP.of = () => setup;
    // Обработчик вешается на window — на время проверки это заглушка.
    const oldWindow = ctx.window;
    ctx.window = fakeWindow;
    try {
        game.bindSetupKeys.call(game);
        const handler = listeners.find(l => l.type === 'keydown');
        if (!handler) return 'обработчик клавиш сборки не повешен';
        handler.fn({ code: 'KeyQ', target: null, preventDefault: nothing, stopImmediatePropagation: nothing, repeat: false });
        handler.fn({ code: 'KeyE', target: null, preventDefault: nothing, stopImmediatePropagation: nothing, repeat: false });
        if (turns.join(',') !== 'left,right') return 'поворот тайла не сработал: ' + (turns.join(',') || 'ничего');
        return true;
    } finally {
        ctx.window = oldWindow;
        BOARD_SETUP.of = savedOf;
    }
});

screen('cam-6', 'игра не запирает азимут: поворот камеры доступен всегда', () => {
    // Замок азимута («север всегда вверху») и был причиной того, что ПКМ не
    // крутила камеру. Проверяем сам setupCamera игры, а не намерение.
    const game = Object.create(FS_GAME.prototype);
    const cam = cameraOnBoard();
    game.app = { camera: cam, location: { width: 1400, height: 900 } };
    game.setupCamera.call(game);
    if (cam.azimuthLocked) return 'камера заперта: правой кнопкой не повернуть';
    const az0 = cam.azimuth;
    cam._onDown(press(2, 400, 400));
    cam._onMove(moveTo(700, 400));
    cam._onUp({ pointerId: 1 });
    if (Math.abs(cam.azimuth - az0) < 0.05) return 'камера не повернулась после setupCamera';
    return true;
});

screen('cam-7', 'компас показывает, где север, после поворота камеры', () => {
    // Раз камеру теперь крутят, «где север» больше не очевидно: на верхней
    // плашке стоит компас. Север вверху — 0°, камера на восток — север слева.
    const game = Object.create(FS_GAME.prototype);
    const cam = cameraOnBoard();
    game.app = { camera: cam, location: { width: 1400, height: 900 } };
    game.setupCamera.call(game);
    const up = game.compassAngle();
    if (Math.abs(up - 0) > 0.001) return 'при взгляде «север вверху» компас показывает ' + up;
    cam.azimuth = 0;                        // камера смотрит на восток
    const east = game.compassAngle();
    if (Math.abs(east - (-90)) > 0.001) return 'камера на восток, а компас показывает ' + east + ' (ждали −90)';
    cam.azimuth = 90 * Math.PI / 180;       // камера смотрит на юг — север за спиной
    const south = game.compassAngle();
    if (Math.abs(Math.abs(south) - 180) > 0.001) return 'камера на юг, а компас показывает ' + south + ' (ждали ±180)';
    cam.azimuth = 180 * Math.PI / 180;      // камера смотрит на запад — север справа
    const west = game.compassAngle();
    if (Math.abs(west - 90) > 0.001) return 'камера на запад, а компас показывает ' + west + ' (ждали 90)';
    return true;
});

screen('cam-8', 'Alt показывает плашки, а каждая клавиша WASD продолжает двигать камеру', () => {
    return withAltUI(({ root, fireWindow }) => {
        const cam = gameCamera();
        for (const alt of [
            { code: 'AltLeft', key: 'Alt', mods: { altKey: true } },
            { code: 'AltRight', key: 'Alt', mods: { altKey: true } },
            { code: 'AltRight', key: 'AltGraph', mods: { altKey: true, ctrlKey: true, getModifierState: key => key === 'AltGraph' } },
        ]) {
            fireWindow('keydown', { code: alt.code, key: alt.key, ...alt.mods });
            if (!root.classList.contains('is-alt')) return alt.key + ' не показал плашки';
            for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) {
                cam.lookAt(260, 390);
                const before = cameraPoint(cam);
                const down = fireWindow('keydown', { code, ...alt.mods });
                cam.update(0.05);
                const after = cameraPoint(cam);
                const dx = after[0] - before[0], dy = after[1] - before[1];
                if (cameraDistance(before, after) < 0.01) return alt.key + ' + ' + code + ' не сдвигает камеру';
                if ((code === 'KeyW' && dy >= 0) || (code === 'KeyS' && dy <= 0)
                    || (code === 'KeyA' && dx >= 0) || (code === 'KeyD' && dx <= 0)) return code + ' двигает камеру не в ту сторону';
                if (!down.defaultPrevented) return alt.key + ' + ' + code + ' не блокирует действие браузера';
                if (!root.classList.contains('is-alt')) return 'при движении исчезли плашки';
                fireWindow('keyup', { code, ...alt.mods });
                if (cam._keys.size) return code + ' осталась зажатой после отпускания';
                const stopped = cameraPoint(cam);
                cam.update(0.05);
                if (cameraDistance(stopped, cameraPoint(cam)) > 1e-6) return code + ' продолжает двигать камеру после отпускания';
            }
            fireWindow('keyup', { code: alt.code, key: alt.key });
            if (root.classList.contains('is-alt')) return alt.key + ' отпущен, но плашки остались';
        }
        return true;
    });
});

screen('cam-9', 'WASD не залипают при смене модификатора, фокуса или скрытии вкладки', () => {
    return withAltUI(({ root, fireWindow, fireDocument }) => {
        const cam = gameCamera();
        fireWindow('keydown', { code: 'KeyW' });
        fireWindow('keydown', { code: 'AltLeft', key: 'Alt', altKey: true });
        fireWindow('keyup', { code: 'KeyW', altKey: true });
        if (cam._keys.size || !root.classList.contains('is-alt')) return 'W отпущена при зажатом Alt, но камера не остановилась';
        fireWindow('keyup', { code: 'AltLeft', key: 'Alt' });

        fireWindow('keydown', { code: 'AltLeft', key: 'Alt', altKey: true });
        fireWindow('keydown', { code: 'KeyW', altKey: true });
        fireWindow('keyup', { code: 'AltLeft', key: 'Alt' });
        const before = cameraPoint(cam);
        cam.update(0.05);
        if (root.classList.contains('is-alt') || cameraDistance(before, cameraPoint(cam)) < 0.01) {
            return 'после отпускания Alt плашки должны исчезнуть, а зажатая W — продолжить движение';
        }
        fireWindow('keyup', { code: 'KeyW' });
        if (cam._keys.size) return 'W застряла после отпускания Alt';

        fireWindow('keydown', { code: 'AltLeft', key: 'Alt', altKey: true });
        fireWindow('keydown', { code: 'KeyW', altKey: true });
        fireWindow('keydown', { code: 'KeyD', altKey: true });
        fireWindow('keyup', { code: 'KeyW', altKey: true });
        if (!cam._keys.has('KeyD') || cam._keys.has('KeyW')) return 'отпускание W не оставило D в полёте';
        fireWindow('keyup', { code: 'KeyD', altKey: true });
        fireWindow('keyup', { code: 'AltLeft', key: 'Alt' });
        if (cam._keys.size) return 'диагональное движение не остановилось';

        for (const mods of [{ ctrlKey: true }, { metaKey: true }, { target: { tagName: 'INPUT' } }]) {
            fireWindow('keydown', { code: 'KeyA' });
            const up = fireWindow('keyup', { code: 'KeyA', ...mods });
            if (cam._keys.size) return 'клавиша застряла после смены модификатора или фокуса';
            if (up.defaultPrevented) return 'отпускание в поле ввода или с Ctrl/Meta перехвачено камерой';
        }
        fireWindow('keydown', { code: 'AltLeft', key: 'Alt', altKey: true });
        fireWindow('keydown', { code: 'KeyD', altKey: true });
        fireWindow('blur');
        if (cam._keys.size || root.classList.contains('is-alt')) return 'потеря фокуса не сбросила камеру и плашки';

        fireWindow('keydown', { code: 'AltLeft', key: 'Alt', altKey: true });
        fireWindow('keydown', { code: 'KeyW', altKey: true });
        fireDocument('visibilitychange');
        if (!cam._keys.has('KeyW') || !root.classList.contains('is-alt')) return 'видимая вкладка сбросила движение';
        ctx.document.hidden = true;
        fireDocument('visibilitychange');
        if (cam._keys.size || root.classList.contains('is-alt')) return 'скрытая вкладка не сбросила камеру и плашки';
        ctx.document.hidden = false;
        fireDocument('visibilitychange');
        if (cam._keys.size || root.classList.contains('is-alt')) return 'при возврате на вкладку движение возобновилось само';
        cam.detach();
        cam._keys.add('KeyW');
        ctx.document.hidden = true;
        fireDocument('visibilitychange');
        if (!cam._keys.has('KeyW')) return 'после detach остался слушатель скрытия вкладки';
        cam._keys.clear();
        return true;
    });
});

screen('cam-10', 'Alt+WASD не отнимает текстовый ввод и другие сочетания клавиш', () => {
    const unclaimed = (cam, code, props) => {
        const e = Object.assign({ code, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }, props);
        cam._onKey(e, true);
        return !e.defaultPrevented && !cam._keys.size;
    };
    // The editor and the sample game keep their original Alt shortcuts.
    const plain = cameraOnBoard();
    if (!unclaimed(plain, 'KeyW', { altKey: true })) return 'камера вне Forbidden Stars перехватила Alt+W';
    const cam = gameCamera();
    for (const props of [
        { ctrlKey: true }, { metaKey: true }, { ctrlKey: true, altKey: true }, { metaKey: true, altKey: true },
        { altKey: true, target: { tagName: 'INPUT' } },
        { altKey: true, target: { tagName: 'TEXTAREA' } },
        { altKey: true, target: { tagName: 'SELECT' } },
        { altKey: true, target: { tagName: 'DIV', isContentEditable: true } },
    ]) {
        if (!unclaimed(cam, 'KeyW', props)) return 'камера перехватила системное сочетание или текстовый ввод';
    }
    for (const code of ['ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE']) {
        if (!unclaimed(cam, code, { altKey: true })) return 'камера перехватила Alt+' + code;
    }
    let homes = 0;
    cam.home = () => { homes++; };
    if (!unclaimed(cam, 'KeyR', { altKey: true }) || homes) return 'Alt+R вернул камеру домой';
    cam._onKey({ code: 'ArrowLeft', preventDefault: nothing }, true);
    if (!cam._keys.has('ArrowLeft')) return 'стрелка без Alt перестала двигать камеру';
    const up = { code: 'ArrowLeft', altKey: true, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    cam._onKey(up, false);
    if (cam._keys.size || up.defaultPrevented) return 'стрелка залипла или Alt+стрелка перехвачена';
    return true;
});

// ============================================================================
head('Панель приказа: что в ней напечатано');

/** Узлы дерева с классом (по классу целиком, не по подстроке). */
function nodesWithClass(root, cls) {
    const out = [];
    (function walk(n) {
        if (!n) return;
        if (String(n.className || '').split(/\s+/).includes(cls)) out.push(n);
        for (const c of n.children || []) walk(c);
    })(root);
    return out;
}

/**
 * Партия, доведённая до панели «Массовое Производство»: у меня фабрика в
 * активной системе, приказ развёртывания уже превращён способностью в
 * производство. Панель при этом строит сам клиент, поэтому проверка говорит
 * ровно то, что видел игрок.
 */
function guardDeployGame() {
    const st = party('guard');
    const me = 0;
    const sys = st.systems.find(x => (x.areas || []).some(a => a.world)).id;
    const world = st.systems.find(x => x.id === sys).areas.find(a => a.world).pos;
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    for (const x of st.systems) x.tokens = [];
    FS_RULES.addUnit(st, me, 'гвардейцы', sys, world);
    FS_RULES.addStructure(st, me, 'factory', sys, world);
    st.players[me].materiel = 14;
    st.players[me].supply.units['гвардейцы'] = 9;
    st.phase = 'operations'; st.turn = me;
    st.seat = me;                       // клиент получает состояние со своим местом
    st.order = { seat: me, order: 'deploy', system: sys, pos: world, phase: 'deploy' };
    FS_RULES.runEffects(st, me, [{ op: 'guardDeploy' }], { kind: 'ability', ctx: null });
    return st;
}

screen('panel-4', 'в панели «Массовое Производство» нет полосы «Ваши жетоны»', () => {
    // Жалоба игрока: в панели производства два счёта одного и того же —
    // полоса «Ваши жетоны» и число на самих войсках прямо под ней.
    const st = guardDeployGame();
    const ctxPanel = Object.assign({}, SCREEN_CTX, { actions: [], tokens: null });
    FSUI.update(st, ctxPanel);
    // Панель строит сам клиент: берём её токены оттуда, а не из контекста.
    const game = vm.runInContext('FSGame', ctx);
    const probe = Object.create(game.prototype);
    probe.state = st;
    probe.view = null; probe.mode = 'idle'; probe.status = ''; probe.warn = '';
    const gc = { title: '', text: '', status: '', warn: '', actions: [], mode: 'idle', setupCellSelected: false };
    probe.panelGuardDeploy(st, gc);
    if (gc.title !== 'Массовое Производство') return 'собран не тот экран: ' + gc.title;
    if (gc.tokens && gc.tokens.length) return 'полоса «Ваши жетоны» вернулась: ' + JSON.stringify(gc.tokens).slice(0, 90);
    return true;
});

screen('panel-5', 'счёт отрядов остался на самих войсках', () => {
    // Убирая полосу, нельзя потерять сам счёт — он живёт в подписи войск.
    const st = guardDeployGame();
    const game = vm.runInContext('FSGame', ctx);
    const probe = Object.create(game.prototype);
    probe.state = st; probe.view = null; probe.mode = 'idle'; probe.status = ''; probe.warn = '';
    probe.deployOpts = { cache: false, forgeKl: false };
    const gc = { title: '', text: '', status: '', warn: '', actions: [], mode: 'idle', setupCellSelected: false };
    probe.panelGuardDeploy(st, gc);
    const units = gc.actions.filter(a => a.kind === 'pick' && typeof a.count === 'number');
    if (!units.length) return 'в панели нет войск со счётом';
    const guards = units.find(a => /Гвардейц/.test(a.label));
    if (!guards) return 'в панели нет Гвардейцев: ' + units.map(a => a.label).join(', ');
    if (guards.count !== 9) return 'на Гвардейцах счёт ' + guards.count + ', а в запасе 9';
    return true;
});

screen('gameover-announce-1', 'завершение партии — оповещение о победителе по центру экрана, а не в углу, и закрытое больше не показывается', () => {
    const f = setupFixture();
    const state = f.view;
    FSUI.update(state, f.panel());
    if (nodesWithClass(FSUI.modernRoot, 'fs-gameover-overlay').length) return 'оповещение о победе показано до конца партии';
    const winner = state.players[1] || state.players[0];
    state.over = true;
    state.winner = winner.seat;
    FSUI.update(state, f.panel());
    const overlays = nodesWithClass(FSUI.modernRoot, 'fs-gameover-overlay');
    if (overlays.length !== 1) return 'по окончании партии нет центрального оповещения: ' + overlays.length;
    const titles = nodesWithClass(overlays[0], 'fs-gameover-title');
    if (!titles.length || titles[0].textContent !== 'Побеждает: ' + winner.name) {
        return 'оповещение не называет победителя: ' + (titles[0] && titles[0].textContent);
    }
    if (overlays[0].getAttribute('role') !== 'alert') return 'оповещение не помечено как alert для всех игроков';
    const close = nodesWithClass(overlays[0], 'fs-gameover-close')[0];
    if (!close) return 'у оповещения нет кнопки закрытия';
    close.click();
    FSUI.update(state, f.panel());
    if (nodesWithClass(FSUI.modernRoot, 'fs-gameover-overlay').length) return 'закрытое оповещение вернулось при следующей отрисовке';
    const css = fs.readFileSync(path.join(ROOT, 'js/fs/FSUI.css'), 'utf8');
    const rule = css.match(/\.fs-gameover-overlay\{([^}]*)\}/);
    if (!rule || !/place-items:center/.test(rule[1]) || !/inset:0/.test(rule[1])) return 'оповещение не растянуто на экран с центрированием';
    return true;
});

// ============================================================================
head('Сборка карты: две стороны тайла, значки и начальные силы');

/** Настоящая сборка и клиент на том виде, который получил бы игрок по сети. */
function setupFixture() {
    const live = FS_RULES.newGame({ seed: 42, players: SEAT_PLAYERS, interactiveSetup: true });
    const seat = live.setup.turn;
    const view = FS_RULES.view(live, seat);
    const sent = [], previews = [];
    const game = Object.create(FS_GAME.prototype);
    Object.assign(game, {
        state: view, view: {}, app: {}, mode: 'idle', pending: null, setupSubmitting: false, status: '', warn: '',
        net: { cmd: cmd => { sent.push(JSON.parse(JSON.stringify(cmd))); return true; } },
        highlightSetupCells: nothing, highlightSetupTargets: nothing, refresh: nothing,
        updateSetupPreview: () => previews.push(JSON.parse(JSON.stringify(game.pending))),
    });
    const panel = () => {
        const out = { title: '', text: '', status: '', warn: '', actions: [], mode: game.mode, setupCellSelected: false };
        game.panelSetup(game.state, out);
        return out;
    };
    return { live, seat, view, game, sent, previews, panel };
}

function blitzDraftFixture() {
    const live = FS_RULES.newGame({ seed: 173, rounds: 5, players: SEAT_PLAYERS, interactiveSetup: true });
    const seat = live.setup.turn;
    const suit = live.setup.blitzDraft.availableSuits[0];
    const picked = FS_RULES.apply(live, seat, { type: 'chooseRequisitionSuit', suit });
    if (!picked.ok) throw new Error('не удалось начать драфт реквизиций: ' + picked.error);
    const view = FS_RULES.view(live, seat);
    const sent = [];
    const game = Object.create(FS_GAME.prototype);
    Object.assign(game, {
        state: view, mode: 'idle', status: '',
        net: { cmd: cmd => { sent.push(JSON.parse(JSON.stringify(cmd))); return true; } },
    });
    const panel = () => {
        const out = { title: '', text: '', status: '', warn: '', actions: [], mode: 'idle' };
        game.panelSetup(game.state, out);
        return out;
    };
    return { live, seat, view, game, sent, panel };
}

screen('blitz-draft-ui-1', 'карты стартового драфта видны целиком и выбор уходит на сервер', () => {
    const f = blitzDraftFixture();
    if (f.view.setup.stage !== BOARD_SETUP.DRAFT_CARD || !f.view.setup.myTurn) return 'игрок не получил этап выбора карты';
    const panel = f.panel();
    if (!panel.cardChoices || !Array.isArray(panel.cardChoices.choices)) return 'панель не получила карты драфта';
    FSUI.update(f.view, panel);
    const cards = nodesWithClass(FSUI.modernRoot, 'fs-card-choice');
    const hand = f.view.setup.blitzDraft.cardHand;
    if (cards.length !== hand.length || cards.length < 2) return 'показано ' + cards.length + ' карт вместо ' + hand.length;
    for (let i = 0; i < hand.length; i++) {
        const card = FS_REQUISITIONS.card(hand[i]);
        const text = textsOf(cards[i]);
        if (cards[i].tagName !== 'BUTTON') return 'карта ' + card.name + ' не нажимается';
        if (!text.some(t => t === card.name) || !text.some(t => t === card.text)) return 'не показано полное описание карты ' + card.name;
    }
    const index = hand.length - 1;
    cards[index].click();
    if (JSON.stringify(f.sent) !== JSON.stringify([{ type: 'chooseRequisitionCard', index }])) return 'клик отправил неверную карту: ' + JSON.stringify(f.sent);
    const result = FS_RULES.apply(f.live, f.seat, f.sent[0]);
    if (!result.ok) return 'сервер не принял выбор карты: ' + result.error;
    return true;
});

/**
 * A Blitz party right after the first tile: the seat either reveals one card of
 * its hand (the default) or looks at its closed Requisitions. The client is real
 * (FSGame.panelSetup), the commands only recorded — the engine is asked to
 * accept the sent command separately.
 */
function blitzRequisitionFixture(cardId, opts) {
    const o = opts || {};
    const live = FS_RULES.newGame({ seed: o.seed || 321, rounds: 5, players: SEAT_PLAYERS, interactiveSetup: true });
    let guard = 0;
    while (live.setup && [BOARD_SETUP.DRAFT_SUIT, BOARD_SETUP.DRAFT_CARD].includes(live.setup.stage)) {
        if (++guard > 200) throw new Error('драфт реквизиций не завершился');
        const chooser = live.setup.turn;
        const cmd = live.setup.stage === BOARD_SETUP.DRAFT_SUIT
            ? { type: 'chooseRequisitionSuit', suit: live.setup.blitzDraft.availableSuits[0] }
            : { type: 'chooseRequisitionCard', index: 0 };
        const res = FS_RULES.apply(live, chooser, cmd);
        if (!res.ok) throw new Error('драфт отклонён: ' + res.error);
    }
    const seat = live.setup.turn;
    const tileId = live.setup.hands[seat][0];
    const tile = FS_CATALOG_SCREENS.tileFaces(tileId)[0];
    const cell = FS_RULES.setupLegalCells(live)[0];
    const placed = FS_RULES.apply(live, seat, {
        type: 'placeSystemTile', tile: tile.id, rotation: 0, row: cell.row, col: cell.col,
    });
    if (!placed.ok) throw new Error('тайл не выложен: ' + placed.error);
    if (o.cards) live.players[seat].requisitions = o.cards.slice();
    if (cardId) {
        live.players[seat].requisitions = [cardId];
        const selected = FS_RULES.apply(live, seat, { type: 'selectRequisition', card: cardId });
        if (!selected.ok) throw new Error('реквизиция не открыта: ' + selected.error);
    }
    const view = FS_RULES.view(live, seat);
    const sent = [];
    const game = Object.create(FS_GAME.prototype);
    Object.assign(game, {
        state: view, mode: 'idle', status: '', pending: null,
        requisitionKey: '', requisitionUpgrade: '',
        net: { cmd: cmd => { sent.push(JSON.parse(JSON.stringify(cmd))); return true; } },
        refresh: () => {},
    });
    const panel = () => {
        const out = { title: '', text: '', status: '', warn: '', note: '', actions: [], mode: 'idle' };
        game.panelSetup(game.state, out);
        return out;
    };
    return { live, seat, view, game, sent, panel };
}

screen('blitz-requisition-ui-1', 'каждая реквизиция — полные карты в списке; покупка улучшения идёт двумя шагами, а не стеной кнопок', () => {
    const f = blitzRequisitionFixture('veterancy');
    if (f.view.setup.stage !== BOARD_SETUP.REQUISITION_EFFECT) return 'Veterancy не открыла выбор улучшения';
    let panel = f.panel();
    if (!panel.cardChoices || !Array.isArray(panel.cardChoices.choices)) return 'панель не показала улучшения';
    const options = f.view.setup.requisitionOptions || [];
    const names = [...new Set(options.map(o => o.card))];
    if (panel.cardChoices.choices.length !== names.length) return 'в списке ' + panel.cardChoices.choices.length
        + ' карт вместо ' + names.length + ' разных улучшений (плоский список из ' + options.length + ' вариантов)';
    FSUI.update(f.view, panel);
    const cards = nodesWithClass(FSUI.modernRoot, 'fs-card-choice');
    if (cards.length !== names.length) return 'на экране ' + cards.length + ' карт вместо ' + names.length;
    for (let i = 0; i < cards.length; i++) {
        const shown = panel.cardChoices.choices[i].name;
        if (cards[i].tagName !== 'BUTTON') return 'карта ' + shown + ' не нажимается';
        const text = textsOf(cards[i]);
        if (!text.includes(shown)) return 'не показано имя улучшения ' + shown;
        const full = options.filter(x => x.card === shown).length;
        if (full > 1 && text.some(t => /заменить пару/.test(t))) return 'на карте всё ещё напечатан плоский вариант «заменить пару»';
    }
    cards[0].click();
    if (f.sent.length) return 'клик по улучшению сразу разрешил карту, не спросив пару';
    if (!f.game.requisitionUpgrade) return 'выбранное улучшение не запомнилось';
    panel = f.panel();
    if (!panel.cardChoices || !panel.cardChoices.choices.length) return 'панель не спросила заменяемую пару';
    const picked = f.game.requisitionUpgrade;
    const expected = options.filter(o => o.card === picked).map(o => o.remove);
    if (panel.cardChoices.choices.length !== expected.length) return 'пар ' + panel.cardChoices.choices.length + ' вместо ' + expected.length;
    FSUI.update(f.view, panel);
    const pairs = nodesWithClass(FSUI.modernRoot, 'fs-card-choice');
    if (pairs.length !== expected.length) return 'на экране ' + pairs.length + ' пар вместо ' + expected.length;
    if (!textsOf(pairs[0]).some(t => expected.includes(t))) return 'пара названа не так, как в колоде: ' + textsOf(pairs[0]).join(' | ');
    const removed = expected[0];
    pairs[0].click();
    if (f.sent.length !== 1 || f.sent[0].type !== 'resolveRequisition' || typeof f.sent[0].choice !== 'number')
        return 'второй шаг отправил не resolveRequisition: ' + JSON.stringify(f.sent);
    const result = FS_RULES.apply(f.live, f.seat, f.sent[0]);
    if (!result.ok) return 'сервер не принял выбранную пару: ' + result.error;
    // A combat upgrade is not a «used once» order card: it enters the combat
    // deck as two copies, and the pair it replaced leaves the deck.
    const deck = f.live.players[f.seat].decks.combat;
    const copies = name => deck.filter(n => n === name).length;
    if (deck.length !== 10) return 'в боевой колоде ' + deck.length + ' карт вместо десяти';
    if (copies(picked) !== 2) return 'улучшение «' + picked + '» вошло в колоду ' + copies(picked) + ' раз(а)';
    if (copies(removed) !== 0) return 'заменённая пара «' + removed + '» осталась в колоде';
    return true;
});

screen('blitz-requisition-ui-2', 'бесплатное улучшение приказа показано целой картой и разыгрывается одним кликом', () => {
    const f = blitzRequisitionFixture('efficient');
    if (f.view.setup.stage !== BOARD_SETUP.REQUISITION_EFFECT) return 'Efficient не открыла выбор улучшения';
    const panel = f.panel();
    if (!panel.cardChoices || !panel.cardChoices.choices.length) return 'панель не показала улучшения приказа';
    FSUI.update(f.view, panel);
    const cards = nodesWithClass(FSUI.modernRoot, 'fs-card-choice');
    if (cards.length !== panel.cardChoices.choices.length) return 'карт на экране меньше, чем в панели';
    for (const [i, choice] of panel.cardChoices.choices.entries()) {
        const text = textsOf(cards[i]);
        if (!text.includes(choice.name)) return 'нет имени улучшения ' + choice.name;
        if (text.join(' ').length < 30) return 'у улучшения ' + choice.name + ' нет текста карты';
    }
    cards[0].click();
    if (f.sent.length !== 1 || f.sent[0].type !== 'resolveRequisition') return 'клик не отправил разрешение';
    const result = FS_RULES.apply(f.live, f.seat, f.sent[0]);
    if (!result.ok) return 'сервер не принял улучшение приказа: ' + result.error;
    const p = f.live.players[f.seat];
    if (!p.upgrades.length) return 'улучшение приказа не куплено';
    if (!p.eventTokens) return 'жетон приказа не лёг на колоду событий';
    return true;
});

screen('blitz-requisition-ui-3', 'Prepare показывает всю колоду событий целиком, а не пустую руку', () => {
    const f = blitzRequisitionFixture('prepare');
    if (f.view.setup.stage !== BOARD_SETUP.REQUISITION_EFFECT) return 'Prepare не открыла выбор события';
    const panel = f.panel();
    if (!panel.cardChoices || !panel.cardChoices.choices.length) return 'панель не показала ни одной карты события';
    const deck = f.live.players[f.seat].decks.event.slice();
    const picked = deck[2];
    if (panel.cardChoices.choices.length !== deck.length) return 'в списке ' + panel.cardChoices.choices.length
        + ' карт вместо ' + deck.length + ' в колоде';
    FSUI.update(f.view, panel);
    const cards = nodesWithClass(FSUI.modernRoot, 'fs-card-choice');
    for (let i = 0; i < cards.length; i++) {
        const text = textsOf(cards[i]);
        if (!text.includes(deck[i])) return 'не показана карта события ' + deck[i];
        if (text.join(' ').length < 20) return 'у события ' + deck[i] + ' нет текста';
    }
    const pick = 2;
    cards[pick].click();
    if (f.sent.length !== 1 || f.sent[0].type !== 'resolveRequisition' || f.sent[0].choice !== pick)
        return 'клик отправил не ту карту: ' + JSON.stringify(f.sent);
    const result = FS_RULES.apply(f.live, f.seat, f.sent[0]);
    if (!result.ok) return 'сервер не принял Prepare: ' + result.error;
    if (f.live.players[f.seat].decks.event[0] !== picked) return 'выбранное событие не легло наверх колоды';
    if (f.live.players[f.seat].noEventShuffleRound !== 1) return 'перемешивание первого раунда не отключено';
    return true;
});

screen('blitz-requisition-ui-4', 'цели отрядов и построек — список на всю ширину, клик отправляет выбранную цель', () => {
    const f = blitzRequisitionFixture('detachment');
    if (f.view.setup.stage !== BOARD_SETUP.REQUISITION_EFFECT) return 'Detachment не открыла выбор мира';
    const panel = f.panel();
    const options = f.view.setup.requisitionOptions || [];
    if (!panel.cardChoices || panel.cardChoices.choices.length !== options.length)
        return 'панель показала не все цели';
    FSUI.update(f.view, panel);
    const cards = nodesWithClass(FSUI.modernRoot, 'fs-card-choice');
    if (cards.length !== options.length) return 'на экране ' + cards.length + ' целей вместо ' + options.length;
    if (nodesWithClass(FSUI.modernRoot, 'fs-pick').length) return 'цели всё ещё squeezed в сетке кнопок';
    for (let i = 0; i < cards.length; i++) {
        if (!textsOf(cards[i]).includes(options[i].label)) return 'цель ' + options[i].label + ' не подписана';
    }
    cards[0].click();
    if (f.sent.length !== 1 || f.sent[0].choice !== 0) return 'клик отправил неверную цель';
    const result = FS_RULES.apply(f.live, f.seat, f.sent[0]);
    if (!result.ok) return 'сервер не принял цель: ' + result.error;
    return true;
});

screen('blitz-requisition-ui-5', 'закрытая реквизиция предупреждает, что разыграть её нечем; разыгранная — напоминает эффект', () => {
    const f = blitzRequisitionFixture('', { cards: ['astronomic-flux', 'supplies'] });
    if (f.view.setup.stage !== BOARD_SETUP.REQUISITION) return 'игрок не получил выбор закрытой реквизиции';
    const panel = f.panel();
    const choices = panel.cardChoices && panel.cardChoices.choices || [];
    const flux = choices.find(c => c.name === 'Astronomic Flux');
    const supplies = choices.find(c => c.name === 'Supplies');
    if (!flux || !supplies) return 'в панели нет обеих закрытых карт';
    if (!flux.noteWarn || !/сброшена без эффекта/.test(flux.note || '')) return 'у неразыгрываемой карты нет предупреждения';
    if (supplies.noteWarn || !/Разыграется/.test(supplies.note || '')) return 'у разыгрываемой карты неверная подсказка';
    const auto = blitzRequisitionFixture('supplies');
    const forces = auto.panel();
    if (!/Supplies/.test(forces.note || '')) return 'после автоматической реквизиции нет напоминания о ней';
    if (!/матери/.test(forces.note || '')) return 'напоминание не называет эффект: ' + forces.note;
    return true;
});

screen('setup-ui-1', 'обе стороны каждого физического тайла показаны рядом и каждая нажимается', () => {
    const f = setupFixture(), p = f.panel();
    FSUI.update(f.view, p);
    const rows = nodesWithClass(FSUI.modernRoot, 'fs-tile-row');
    if (rows.length !== f.view.setup.hand.length) return 'число рядов не равно числу тайлов в руке';
    const css = fs.readFileSync(path.join(ROOT, 'js/fs/FSUI.css'), 'utf8');
    const rowStyle = css.match(/\.fs-tile-row\{([^}]*)\}/);
    if (!rowStyle || !/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(rowStyle[1])) return 'две стороны не стоят в двух колонках';
    for (let i = 0; i < rows.length; i++) {
        const handTile = f.view.setup.hand[i];
        const faces = FS_RULES.tileFaces(handTile);
        if (faces.length !== 2 || rows[i].children.length !== 2) return handTile + ': ожидались две отдельные кнопки';
        for (let j = 0; j < 2; j++) {
            const button = rows[i].children[j];
            if (button.tagName !== 'BUTTON' || !textsOf(button).includes('Система ' + faces[j].id)) return handTile + ': неверная сторона в кнопке ' + j;
            if (button.getAttribute('aria-pressed') !== 'false') return faces[j].id + ': незапрошенная сторона выделена';
            button.click();
            if (f.game.pending.handTile !== handTile || f.game.pending.tile !== faces[j].id) return faces[j].id + ': клик выбрал другую сторону или тайл';
        }
    }
    return true;
});

screen('setup-ui-2', 'выбор стороны сохраняет клетку и поворот, подтверждение отправляет её ровно раз', () => {
    const f = setupFixture(), id = f.view.setup.hand[0];
    const [a, b] = FS_RULES.tileFaces(id);
    const clickFace = face => {
        FSUI.update(f.view, f.panel());
        const button = nodesWithClass(FSUI.modernRoot, 'fs-tile-choice').find(n => textsOf(n).includes('Система ' + face));
        if (!button) throw new Error('нет кнопки ' + face);
        button.click();
    };
    clickFace(b.id);
    if (f.game.pending.tile !== b.id || f.game.pending.handTile !== id) return 'сторона B не выбрана';
    const cell = f.view.setup.legalCells[0];
    f.game.pending.cell = { row: cell.row, col: cell.col };
    f.game.transformSetupTile('right');
    let p = f.panel();
    let chosen = p.actions.filter(x => x.tile && x.selected);
    if (chosen.length !== 1 || chosen[0].tile.id !== b.id || f.game.pending.rotation !== 1) return 'не выделена повёрнутая сторона B';
    const signature = areas => areas.map(area => area.pos + ':' + (area.world ? area.world.name : '-')).join('|');
    const rotated = FS_RULES.createSystemFromTile({ systems: [] }, b, f.seat, 0, 0, 1);
    if (signature(chosen[0].tile.areas) !== signature(rotated.areas)) return 'секторы выбранной стороны не повёрнуты вместе с доской';
    clickFace(a.id);
    if (f.game.pending.tile !== a.id || f.game.pending.rotation !== 1 || JSON.stringify(f.game.pending.cell) !== JSON.stringify(cell)) return 'переход на A потерял сторону, поворот или клетку';
    const latest = f.previews[f.previews.length - 1];
    if (!latest || latest.tile !== a.id || latest.rotation !== 1 || JSON.stringify(latest.cell) !== JSON.stringify(cell)) return 'предпросмотр не обновился на выбранную A';
    f.game.transformSetupTile('flip');
    if (f.game.pending.tile !== b.id || f.game.pending.rotation !== 1) return 'клавиша смены стороны перестала работать';
    p = f.panel();
    if (p.actions.filter(x => x.tile && x.selected).map(x => x.tile.id).join() !== b.id) return 'выделение не перешло на B';
    const other = FS_RULES.tileFaces(f.view.setup.hand[1])[1].id;
    clickFace(other);
    if (f.game.pending.tile !== other || f.game.pending.rotation !== 0 || JSON.stringify(f.game.pending.cell) !== JSON.stringify(cell)) return 'другой тайл потерял клетку или унаследовал поворот';
    clickFace(b.id);
    f.game.transformSetupTile('right');
    f.game.confirmSetupTile();
    f.game.confirmSetupTile();
    clickFace(a.id);
    if (f.sent.length !== 1 || f.game.pending.tile !== b.id) return 'отправка повторилась или позволила сменить сторону до ответа';
    const cmd = f.sent[0];
    if (cmd.type !== 'placeSystemTile' || cmd.tile !== b.id || cmd.rotation !== 1 || cmd.row !== cell.row || cmd.col !== cell.col) return 'серверу отправлены неверные сторона, поворот или клетка';
    const result = FS_RULES.apply(f.live, f.seat, cmd);
    if (!result.ok) return 'сервер отклонил выбранную сторону: ' + result.error;
    const sys = f.live.systems.find(s => s.id === f.live.setup.currentSystem);
    if (!sys || sys.tile !== b.id || f.live.setup.hands[f.seat].includes(id)) return 'поставлена не B или физический тайл не ушёл из руки';
    return true;
});

screen('setup-ui-3', 'у миров точные числа и значки, в пустоте нет вместимости и не показаны цели', () => {
    const catalog = vm.runInContext('FS_CATALOG', ctx);
    const glyphs = { forge: ['asset.forge', 'Кузница'], cache: ['asset.cache', 'Запасы'], reinforcement: ['order.event', 'Подкрепление'], prosperity: ['asset.prosperity', 'Процветание'] };
    let objectives = 0, doubles = 0, voids = 0, worlds = 0;
    for (const tile of catalog.tiles) {
        const preview = FSUI.tilePreview(tile);
        const sectors = nodesWithClass(preview, 'fs-tile-sector');
        if (sectors.length !== 4) return tile.id + ': должно быть четыре сектора';
        if (textsOf(preview).some(t => /материя|вместимость|кузница|запасы|подкрепление|процветание|цель/i.test(t))) return tile.id + ': в превью осталась текстовая подпись характеристики, ресурса или цели';
        for (let i = 0; i < 4; i++) {
            const area = tile.areas.find(x => x.pos === ['TL', 'TR', 'BL', 'BR'][i]);
            const world = area && area.world, sector = sectors[i];
            const stats = nodesWithClass(sector, 'fs-tile-stat');
            const icons = nodesWithClass(sector, 'fs-ico');
            if (icons.some(n => n.getAttribute('data-icon') === 'mark.objective')) return tile.id + ': цель видна значком';
            if (world) { worlds++; if (world.objective) objectives++; }
            else {
                voids++;
                if (icons.some(n => n.getAttribute('data-icon') === 'mark.skull') || textsOf(sector).some(t => /\d/.test(t))) return tile.id + ': вместимость показана в пустоте';
            }
            const wanted = world
                ? [['asset.materiel', 'Материя', world.materiel || 0], ['mark.skull', 'Вместимость', world.capacity]]
                : [];
            if (stats.length !== wanted.length) return tile.id + ': неверное число характеристик в ' + area.pos;
            for (let j = 0; j < wanted.length; j++) {
                const icon = nodesWithClass(stats[j], 'fs-tile-stat-icon')[0];
                if (!icon || icon.getAttribute('data-icon') !== wanted[j][0] || icon.getAttribute('aria-label') !== wanted[j][1]
                    || !textsOf(stats[j]).includes(String(wanted[j][2])) || !stats[j].title.includes(String(wanted[j][2]))) {
                    return tile.id + ': неправильный значок, число или подсказка в ' + area.pos;
                }
            }
            const resources = nodesWithClass(sector, 'fs-tile-asset-icon');
            const assets = world ? world.assets || [] : [];
            if (assets.length > 1) doubles++;
            if (resources.length !== assets.length) return tile.id + ': потерян жетон ресурса в ' + area.pos;
            for (let j = 0; j < assets.length; j++) {
                const [icon, label] = glyphs[assets[j]];
                if (resources[j].getAttribute('data-icon') !== icon || resources[j].getAttribute('aria-label') !== label || resources[j].title !== label) return tile.id + ': неверный ресурс ' + assets[j];
            }
            if (world && !textsOf(sector).includes(world.name)) return tile.id + ': потеряно название мира';
            if (!world && !textsOf(sector).includes('Пустота')) return tile.id + ': потеряна пустота';
        }
    }
    if (!objectives || !doubles || !voids || !worlds) return 'проверка не встретила миры, пустоту, места цели или повторные ресурсы';
    return true;
});

screen('setup-ui-4', 'начальные силы без дублирующего списка, этап целей сохраняет выбор и постановку', () => {
    const f = setupFixture(), id = f.view.setup.hand[0], face = FS_RULES.tileFaces(id)[1];
    const cell = f.view.setup.legalCells[0];
    const placed = FS_RULES.apply(f.live, f.seat, { type: 'placeSystemTile', tile: face.id, row: cell.row, col: cell.col });
    if (!placed.ok) return 'нельзя создать экран сил: ' + placed.error;
    f.game.state = FS_RULES.view(f.live, f.seat);
    let p = f.panel();
    if (p.tokens && p.tokens.length) return 'список «Ваши жетоны» вернулся';
    const initial = f.live.players[f.seat].initialForces;
    const faction = vm.runInContext('FS_CATALOG', ctx).faction(f.live.players[f.seat].faction);
    const expected = [];
    for (const [id, n] of Object.entries(initial.units)) if (n) expected.push([faction.units.find(u => u.id === id).name, n]);
    const structureNames = { factory: 'Фабрика', bastion: 'Бастион', city: 'Город' };
    for (const [id, n] of Object.entries(initial.structures)) if (n) expected.push([structureNames[id], n]);
    const picks = p.actions.filter(x => x.kind === 'pick');
    if (picks.length !== expected.length || expected.some(([name, n]) => !picks.some(x => x.label === name && x.count === n))) return 'количество фигур исчезло с кнопок';
    FSUI.update(f.game.state, p);
    if (nodesWithClass(FSUI.modernRoot, 'fs-tokens').length) return 'полоса жетонов нарисована в DOM';
    const counts = nodesWithClass(FSUI.modernRoot, 'fs-pick-count').map(x => x.textContent);
    if (counts.length !== expected.length || expected.some(([, n]) => !counts.includes(n + '×'))) return 'счёт не нарисован на кнопках фигур';
    // Structure picks carry their painted portraits (struct.*), not the
    // generic city glyph — the assembly panel the owner screenshotted.
    for (const [type, name] of Object.entries(structureNames)) {
        const pick = picks.find(x => x.label === name);
        if (pick && pick.icon !== 'struct.' + type) return 'кнопка «' + name + '» без портрета строения: ' + pick.icon;
    }
    if (initial.structures.factory) {
        const facIcon = nodesWithClass(FSUI.modernRoot, 'fs-ico-portrait')
            .find(x => x.getAttribute && x.getAttribute('data-icon') === 'struct.factory');
        if (!facIcon) return 'фабрика на сборке карты нарисована не портретом';
    }
    if (!p.actions.some(x => x.kind === 'primary' && /Завершить размещение сил/.test(x.label))) return 'исчезло завершение размещения сил';
    const done = FS_RULES.apply(f.live, f.seat, { type: 'finishSetupForces' });
    if (!done.ok || f.live.setup.stage !== 'objectives') return 'не удалось перейти к настоящему этапу целей';
    f.game.state = FS_RULES.view(f.live, f.seat);
    p = f.panel();
    if (!p.hand || !p.hand.length || !f.game.state.setup.objectiveOptions.length) return 'выбор жетона цели соперника пропал';
    p.hand[0].onClick();
    const option = f.game.state.setup.objectiveOptions.find(x => x.faction === f.game.pending.faction);
    if (f.game.mode !== 'setupObjective' || !option || !option.areas.length) return 'клик по жетону цели не выбирает его';
    f.game.pending.pos = option.areas[0];
    f.game.confirmSetupObjective();
    const cmd = f.sent.at(-1);
    if (!cmd || cmd.type !== 'setupObjective' || cmd.faction !== option.faction || cmd.pos !== option.areas[0]) return 'подтверждение цели отправляет неверную команду';
    const result = FS_RULES.apply(f.live, f.seat, cmd);
    if (!result.ok || !f.live.objectives.some(x => x.faction === option.faction && x.area === option.areas[0])) return 'движок не поставил жетон цели';
    return true;
});

screen('setup-force-undo-1', 'размещённые начальные отряды и постройки можно вернуть в запас, но чужие фигуры — нельзя', () => {
    const f = setupFixture(), handTile = f.view.setup.hand[0];
    const face = FS_RULES.tileFaces(handTile)[1], cell = f.view.setup.legalCells[0];
    const tileResult = FS_RULES.apply(f.live, f.seat, {
        type: 'placeSystemTile', tile: face.id, row: cell.row, col: cell.col,
    });
    if (!tileResult.ok) return 'не удалось начать размещение сил: ' + tileResult.error;
    const sys = f.live.systems.find(system => system.id === f.live.setup.currentSystem);
    const player = f.live.players[f.seat], initial = player.initialForces;
    const faction = FS_CATALOG_SCREENS.faction(player.faction);
    const entry = Object.entries(initial.units).find(([, count]) => count > 0);
    if (!entry) return 'у игрока нет начального отряда для проверки возврата';
    const [unitId, before] = entry, def = faction.units.find(unit => unit.id === unitId);
    const area = sys.areas.find(candidate => (def.type === 'ground') === !!candidate.world
        && FS_RULES.unitsAt(f.live, sys.id, candidate.pos).length < FS_RULES.capacity(f.live, sys.id, candidate.pos));
    if (!area) return 'на стартовом тайле нет свободной области для отряда';
    const placed = FS_RULES.apply(f.live, f.seat, { type: 'setupUnit', unit: unitId, pos: area.pos });
    if (!placed.ok) return 'сервер не разместил начальный отряд: ' + placed.error;
    const placedUnit = f.live.units.find(unit => unit.seat === f.seat && unit.system === sys.id && unit.unit === unitId && unit.area === area.pos);
    if (!placedUnit) return 'размещённый отряд не найден на текущем тайле';
    const wrongSeat = (f.seat + 1) % f.live.players.length;
    const denied = FS_RULES.apply(f.live, wrongSeat, { type: 'removeSetupForce', kind: 'unit', id: placedUnit.id });
    if (denied.ok) return 'другой игрок смог снять фигуру';
    if (!f.live.units.some(unit => unit.id === placedUnit.id)) return 'отказ сопернику всё равно снял фигуру';
    if (f.live.players[f.seat].initialForces.units[unitId] !== before - 1) return 'отказ сопернику изменил запас начальных сил';
    f.game.state = FS_RULES.view(f.live, f.seat);
    const remove = f.panel().actions.find(action => action.kind === 'chip' && action.label === 'Убрать ' + def.name);
    if (!remove) return 'в панели нет действия возврата уже размещённой фигуры';
    remove.onClick();
    const command = f.sent.at(-1);
    if (!command || command.type !== 'removeSetupForce' || command.kind !== 'unit' || command.id !== placedUnit.id) return 'панель отправила не ту команду возврата';
    const result = FS_RULES.apply(f.live, f.seat, command);
    if (!result.ok) return 'сервер отклонил возврат с текущего тайла: ' + result.error;
    if (f.live.units.some(unit => unit.id === placedUnit.id)) return 'отряд не снят с тайла';
    if (f.live.players[f.seat].initialForces.units[unitId] !== before) return 'отряд не вернулся в запас начальных сил';

    const structureEntry = Object.entries(initial.structures).find(([, count]) => count > 0);
    if (structureEntry) {
        const [structureType, structureBefore] = structureEntry;
        const structureArea = sys.areas.find(candidate => candidate.world
            && !f.live.structures.some(item => item.system === sys.id && item.area === candidate.pos));
        if (!structureArea) return 'на стартовом тайле нет мира для начальной постройки';
        const placedStructureResult = FS_RULES.apply(f.live, f.seat, {
            type: 'setupStructure', structure: structureType, pos: structureArea.pos,
        });
        if (!placedStructureResult.ok) return 'не удалось разместить начальную постройку: ' + placedStructureResult.error;
        const placedStructure = f.live.structures.find(item => item.seat === f.seat
            && item.system === sys.id && item.type === structureType && item.area === structureArea.pos);
        if (!placedStructure) return 'размещённая постройка не найдена на текущем тайле';
        f.game.state = FS_RULES.view(f.live, f.seat);
        const structureName = { factory: 'Фабрика', bastion: 'Бастион', city: 'Город' }[structureType] || structureType;
        const removeStructure = f.panel().actions.find(action => action.kind === 'chip' && action.label === 'Убрать ' + structureName);
        if (!removeStructure) return 'в панели нет действия возврата уже размещённой постройки';
        removeStructure.onClick();
        const structureCommand = f.sent.at(-1);
        if (!structureCommand || structureCommand.type !== 'removeSetupForce' || structureCommand.kind !== 'structure'
            || structureCommand.id !== placedStructure.id) return 'панель отправила не ту команду возврата постройки';
        const structureResult = FS_RULES.apply(f.live, f.seat, structureCommand);
        if (!structureResult.ok) return 'сервер отклонил возврат постройки: ' + structureResult.error;
        if (f.live.structures.some(item => item.id === placedStructure.id)) return 'постройка не снята с тайла';
        if (f.live.players[f.seat].initialForces.structures[structureType] !== structureBefore) return 'постройка не вернулась в запас начальных сил';
    }

    return true;
});

screen('setup-ui-5', 'выбор нижнего тайла и поворот не сбрасывают прокрутку, новый этап начинает сверху', () => {
    const f = setupFixture(), root = FSUI.modernRoot, query = root.querySelector;
    root.querySelector = selector => selector[0] === '.' ? nodesWithClass(root, selector.slice(1))[0] || null : null;
    try {
        FSUI.update(f.view, f.panel());
        nodesWithClass(root, 'fs-actions')[0].scrollTop = 177;
        const rows = nodesWithClass(root, 'fs-tile-row');
        rows[rows.length - 1].children[1].click();
        FSUI.update(f.view, f.panel());
        if (nodesWithClass(root, 'fs-actions')[0].scrollTop !== 177) return 'выбор нижнего тайла вернул список к началу';
        f.game.transformSetupTile('right');
        FSUI.update(f.view, f.panel());
        if (nodesWithClass(root, 'fs-actions')[0].scrollTop !== 177) return 'поворот сбросил прокрутку';
        const cell = f.view.setup.legalCells[0];
        const result = FS_RULES.apply(f.live, f.seat, { type: 'placeSystemTile', tile: f.view.setup.hand[0], row: cell.row, col: cell.col });
        if (!result.ok) return 'не удалось перейти к силам: ' + result.error;
        f.game.state = FS_RULES.view(f.live, f.seat); f.game.mode = 'idle'; f.game.pending = null;
        FSUI.update(f.game.state, f.panel());
        if (nodesWithClass(root, 'fs-actions')[0].scrollTop !== 0) return 'новый этап унаследовал прокрутку старого';
        return true;
    } finally { root.querySelector = query; }
});

screen('setup-ui-6', 'компактная мобильная сборка доступна до выбора и не переносится на этап сил', () => {
    // В node нет расчёта геометрии; реальные размеры и клики отдельно проверяют
    // в браузере. Здесь фиксируем, что компактный режим включается уже в руке.
    const f = setupFixture(), root = FSUI.modernRoot, original = root.classList, classes = new Set();
    root.classList = {
        add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
        toggle: (name, on) => { if (on) classes.add(name); else classes.delete(name); },
    };
    try {
        FSUI.update(f.view, f.panel());
        if (!classes.has('is-setup-tiles')) return 'компактная панель не включилась до выбора стороны';
        nodesWithClass(root, 'fs-tile-choice')[1].click();
        FSUI.update(f.view, f.panel());
        if (!classes.has('is-setup-tiles')) return 'компактная панель исчезла после выбора стороны';
        const css = fs.readFileSync(path.join(ROOT, 'js/fs/FSUI.css'), 'utf8');
        const portrait = css.match(/\.fs-shell\.is-mobile\.is-setup-tiles \.fs-main-panel\{([^}]*)\}/);
        const landscape = css.match(/@media \(orientation:landscape\) and \(max-height:550px\)\{\s*\.fs-shell\.is-mobile\.is-setup-tiles \.fs-main-panel\{([^}]*)\}/);
        const plaque = css.match(/\.fs-shell\.is-mobile\.is-setup-tiles \.fs-plaque\{([^}]*)\}/);
        if (!portrait || !/(?:^|;)height:min\(44vh,350px\)/.test(portrait[1])) return 'нет компактной панели в портретной ориентации';
        if (!landscape || !/width:min\(356px,45vw\)/.test(landscape[1])) return 'альбомная панель перекрывает центр доски';
        if (!plaque || !/max-width:calc\(100vw - 16px\)/.test(plaque[1])) return 'подтверждение тайла не ограничено шириной экрана';
        const cell = f.view.setup.legalCells[0];
        const result = FS_RULES.apply(f.live, f.seat, { type: 'placeSystemTile', tile: f.view.setup.hand[0], row: cell.row, col: cell.col });
        if (!result.ok) return 'не удалось перейти к силам: ' + result.error;
        f.game.state = FS_RULES.view(f.live, f.seat); f.game.mode = 'idle'; f.game.pending = null;
        FSUI.update(f.game.state, f.panel());
        if (classes.has('is-setup-tiles')) return 'режим тайлов остался на этапе начальных сил';
        return true;
    } finally { root.classList = original; }
});

// ============================================================================
head('Правая кнопка: отмена по щелчку, а не по зажатию');

/**
 * Клиент игры, подключённый к canvas-заглушке: обработчики запоминаются,
 * чтобы их можно было позвать так же, как зовёт браузер.
 */
function pointerGame() {
    const game = Object.create(FS_GAME.prototype);
    const handlers = {};
    const canvas = {
        addEventListener: (name, fn) => { (handlers[name] = handlers[name] || []).push(fn); },
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 1400, height: 900 }),
    };
    game.app = { location: { view: { world: { canvas } } }, camera: null };
    game.calls = [];
    game.onRightClick = (x, y) => game.calls.push(['right', x, y]);
    game.onClick = (x, y) => game.calls.push(['click', x, y]);
    game.onHover = nothing;
    game.bindPointer();
    const fire = (name, e) => { for (const fn of handlers[name] || []) fn(e); };
    return { game, fire };
}

screen('right-1', 'зажатие ПКМ с протяжкой камеру поворачивает, но действие не отменяет', () => {
    // Жалоба: отмена срабатывала на pointerdown — то есть в тот миг, когда
    // игрок только собирался крутить камеру зажатой правой кнопкой.
    const { game, fire } = pointerGame();
    fire('pointerdown', { button: 2, clientX: 400, clientY: 400, pointerId: 1 });
    if (game.calls.length) return 'отмена сработала на нажатии: ' + JSON.stringify(game.calls);
    fire('pointermove', { clientX: 520, clientY: 430, pointerId: 1 });
    fire('pointerup', { button: 2, clientX: 520, clientY: 430, pointerId: 1 });
    if (game.calls.length) return 'протяжка ПКМ всё равно отменила действие: ' + JSON.stringify(game.calls);
    return true;
});

screen('right-2', 'одиночный щелчок ПКМ по-прежнему отменяет', () => {
    const { game, fire } = pointerGame();
    fire('pointerdown', { button: 2, clientX: 400, clientY: 400, pointerId: 1 });
    fire('pointerup', { button: 2, clientX: 401, clientY: 400, pointerId: 1 });
    if (game.calls.length !== 1 || game.calls[0][0] !== 'right') {
        return 'щелчок ПКМ не отменил: ' + JSON.stringify(game.calls);
    }
    if (game.calls[0][1] !== 401 || game.calls[0][2] !== 400) return 'щелчок попал не туда: ' + JSON.stringify(game.calls[0]);
    return true;
});

screen('right-3', 'правая кнопка не мешает обычному щелчку левой', () => {
    // Два независимых жеста: правое нажатие не должно сбить левое.
    const { game, fire } = pointerGame();
    fire('pointerdown', { button: 0, clientX: 300, clientY: 300, pointerId: 2 });
    fire('pointerup', { button: 0, clientX: 300, clientY: 300, pointerId: 2 });
    if (game.calls.length !== 1 || game.calls[0][0] !== 'click') return 'левый щелчок потерялся: ' + JSON.stringify(game.calls);
    // Протяжка левой — камера, не выбор.
    game.calls.length = 0;
    fire('pointerdown', { button: 0, clientX: 300, clientY: 300, pointerId: 3 });
    fire('pointerup', { button: 0, clientX: 500, clientY: 300, pointerId: 3 });
    if (game.calls.length) return 'протяжка левой кнопкой сработала как щелчок';
    return true;
});

// ============================================================================
head('Правый низ: одна плашка на весь экран');

/**
 * Читает CSS игры и отдаёт список правил: [селектор, тело].
 * Размер панели — про CSS, а не про дерево: узел в заглушке не имеет
 * computed style, и «стало шире» без чтения стилей не поймать.
 */
function cssRules(file) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [];
    for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) rules.push([m[1].trim(), m[2]]);
    return rules;
}

/** Фиксированный размер правого низа: и ширина, и высота — в переменных оболочки. */
const PANEL_W = 'min(356px,calc(100vw - 36px))';
const PANEL_H = '69vh';

screen('layout-1', 'у правой нижней плашки ровно один размер на весь экран', () => {
    // Жалоба игрока: на планировании панель узкая (как «Участники»), а с
    // реализацией жетонов — шире. Причина не в одной строке: размер задавали
    // четыре правила (.fs-main-panel, .is-battle, @media и .is-planning), и
    // каждое тянуло в свою сторону. Теперь размер — две переменные.
    const shell = cssRules('js/fs/FSUI.css').find(([sel]) => sel === '.fs-shell');
    if (!shell) return 'в CSS нет .fs-shell';
    if (!shell[1].includes('--fs-panel-w:' + PANEL_W)) return 'нет --fs-panel-w:' + PANEL_W;
    if (!shell[1].includes('--fs-panel-h:' + PANEL_H)) return 'нет --fs-panel-h:' + PANEL_H;
    const panel = cssRules('js/fs/FSUI.css').find(([sel]) => sel === '.fs-main-panel');
    if (!panel) return 'в CSS нет .fs-main-panel';
    if (!/width:var\(--fs-panel-w\)/.test(panel[1])) return 'ширина панели не берётся из --fs-panel-w';
    if (!/height:var\(--fs-panel-h\)/.test(panel[1])) return 'высота панели не берётся из --fs-panel-h';
    return true;
});

screen('layout-2', 'ни один этап, приказ или бой не меняет размер правого низа', () => {
    // Guard the right action panel against phase-dependent width/height.
    // The separate battle score in the opposite corner has its own size.
    // The panel may use its shared size variables and intrinsic values only.
    const targets = /^\.(fs-main-panel|fs-orders-pop)(\.[\w-]+)?$/;
    const decl = /(?:^|;)\s*((?:max-)?(?:width|height))\s*:\s*([^;]+)/g;
    const allowed = /^(var\(--fs-panel-[wh]\)|auto|100%|none|0)$/;
    const parts = sel => { const xs = sel.replace(/\s*[>+~]\s*/g, ' ').split(/\s+/); return xs[xs.length - 1]; };
    const bad = [];
    for (const [sel, body] of cssRules('js/fs/FSUI.css')) {
        // Вложенные потомки (.fs-main-panel .fs-action) — про текст и иконки, не про плашку.
        if (!targets.test(parts(sel))) continue;
        // Мобильная ветка — другая раскладка (нижний лист во всю ширину), её не трогаем.
        if (/\.is-mobile/.test(sel)) continue;
        for (const m of body.matchAll(decl)) {
            const value = m[2].trim();
            if (allowed.test(value)) continue;
            bad.push(sel + ' { ' + m[1] + ':' + value + ' }');
        }
    }
    if (bad.length) return 'размер правого низа меняют: ' + bad.slice(0, 3).join(' | ');
    return true;
});

function battleLayoutContext() {
    const part = (dice, tokens, cards, units) => ({ dice, tokens, cards, units, total: dice + tokens + cards + units });
    const sides = [
        { side: 'attacker', name: 'Алекс', mine: true, color: '#aa8844',
            parts: { att: part(2, 1, 3, 0), def: part(1, 0, 2, 0), morale: part(2, 0, 1, 4) },
            values: { att: 6, def: 3, morale: 7 }, deals: 4, takes: 2,
            cards: [
                { name: 'Натиск', icons: { att: 1, def: 0, morale: 1 }, detail: {
                    name: 'Натиск', kind: 'БОЕВАЯ КАРТА', icons: { att: 1, def: 0, morale: 1 },
                    general: 'Получите один дополнительный кубик атаки.',
                    unit: 'Если в бою есть воин, получите еще одну защиту.',
                } },
                { name: 'Тактическое отступление', icons: { att: 0, def: 2, morale: 0 } },
            ], closed: true },
        { side: 'defender', name: 'Противник', color: '#448866',
            parts: { att: part(3, 1, 0, 0), def: part(2, 0, 0, 0), morale: part(1, 0, 1, 2) },
            values: { att: 4, def: 2, morale: 4 }, deals: 2, takes: 4,
            cards: [{ name: 'Оборона позиции', icons: { att: 0, def: 1, morale: 0 } }],
            peeked: { name: 'Подсмотренная карта' } },
    ];
    return Object.assign({}, SCREEN_CTX, {
        battle: { round: 1, maxRounds: 3, sides, damage: { total: 2, left: 1, rows: [{ name: 'Боец', health: 3, take: 1 }] } },
        battleHand: Array.from({ length: 5 }, (_, i) => ({ name: 'Карта ' + (i + 1), text: 'Текст', playable: true })),
    });
}

screen('layout-3', 'счёт боя со всеми числами вынесен из правой панели в левый низ', () => {
    return withAltUI(({ root }) => {
        const { st } = chipBattle('layout-score');
        FSUI.renderModern(st, battleLayoutContext());
        const score = root.querySelector('.fs-battle-panel');
        const panel = root.querySelector('.fs-main-panel');
        if (!score || !root.children.includes(score) || panel.querySelector('.fs-battle-panel')) return 'счёт боя не отдельная панель рядом с правой';
        const texts = textsOf(score).join('|');
        for (const t of ['Алекс', 'Противник', 'сопернику', 'получит 2', 'получит 4', 'Подсмотренная карта', 'осталось 1', 'Боец']) {
            if (!texts.includes(t)) return 'в перенесённом счёте нет «' + t + '»: ' + texts;
        }
        const lines = [];
        (function walk(n) { if (n.classList && n.classList.contains('fs-battle-line')) lines.push(n); for (const c of n.children || []) walk(c); })(score);
        if (lines.length !== 6) return 'строк атаки, защиты и морали: ' + lines.length + ', ожидали шесть';
        const expected = [
            ['2', '+', '1', '+', '3', '6'], ['1', '+', '0', '+', '2', '3'], ['2', '+', '1', '+', '4', '7'],
            ['3', '+', '1', '+', '0', '4'], ['2', '+', '0', '+', '0', '2'], ['1', '+', '1', '+', '2', '4'],
        ];
        for (let i = 0; i < expected.length; i++) {
            if (textsOf(lines[i]).join('|') !== expected[i].join('|')) return 'неверные слагаемые или сумма в строке ' + (i + 1) + ': ' + textsOf(lines[i]).join('|');
            const sum = lines[i].querySelector('.fs-battle-line-sum');
            const titles = sum.children.filter(x => x.classList.contains('fs-battle-part')).map(x => x.title);
            const sources = i % 3 === 2 ? ['С кубиков', 'С карт', 'С отрядов и бастионов'] : ['С кубиков', 'С жетонов', 'С карт'];
            if (titles.join('|') !== sources.join('|')) return 'неверные источники в строке ' + (i + 1) + ': ' + titles.join('|');
        }
        const rule = cssRules('js/fs/FSUI.css').find(([sel]) => sel === '.fs-battle-panel');
        if (!rule || !/position\s*:\s*absolute/.test(rule[1]) || !/left\s*:\s*10px/.test(rule[1]) || !/bottom\s*:\s*10px/.test(rule[1])) {
            return 'панель счёта не закреплена в левом нижнем углу';
        }
        const hide = score.querySelector('.fs-battle-ctl');
        hide.click();
        const hidden = root.querySelector('.fs-battle-panel'), restore = root.querySelector('.fs-battle-restore');
        if (!hidden || !hidden.classList.contains('is-hidden') || !restore) return 'нельзя скрыть счёт и вернуть его кнопкой';
        restore.click();
        if (root.querySelector('.fs-battle-panel').classList.contains('is-hidden') || root.querySelector('.fs-battle-restore')) return 'кнопка возврата не открыла счёт';
        return true;
    });
});

screen('combat-played-1', 'счёт боя показывает открытые карты, раскрывает полный текст по нажатию и не называет закрытую', () => {
    return withAltUI(({ root }) => {
        const { st } = chipBattle('played-cards');
        FSUI.renderModern(st, battleLayoutContext());
        const score = root.querySelector('.fs-battle-panel');
        const sides = nodesWithClass(score, 'fs-battle-side');
        const mine = sides.find(side => side.classList.contains('is-mine'));
        const foe = sides.find(side => !side.classList.contains('is-mine'));
        if (!mine || !foe) return 'в счёте не нашлись обе стороны';
        const mineCards = nodesWithClass(mine, 'fs-battle-played-card');
        const foeCards = nodesWithClass(foe, 'fs-battle-played-card');
        if (mineCards.length !== 2 || foeCards.length !== 1) return 'показано карт: у себя '
            + mineCards.length + ', у противника ' + foeCards.length;
        if (!textsOf(mineCards[0]).includes('Натиск') || !textsOf(mineCards[1]).includes('Тактическое отступление')
            || !textsOf(foeCards[0]).includes('Оборона позиции')) return 'названия сыгранных карт не совпадают';
        const icons = nodesWithClass(mineCards[0], 'fs-ico-svg').map(icon => icon.getAttribute('data-icon'));
        if (!icons.includes('icon.att') || !icons.includes('icon.morale')) return 'у карты не показаны значки атаки и морали';
        const closed = nodesWithClass(mine, 'fs-battle-chip').find(chip => chip.classList.contains('is-closed'));
        if (!closed || !textsOf(closed).includes('карта закрыта')) return 'не показана закрытая карта';
        if (textsOf(closed).some(text => /Натиск|Тактическое отступление/.test(text))) return 'название закрытой карты раскрыто';
        mineCards[0].click();
        const preview = root.querySelector('.fs-card-preview');
        if (!preview) return 'нажатие на открытую карту не раскрыло её полное описание';
        const previewText = textsOf(preview).join(' ');
        if (!previewText.includes('Получите один дополнительный кубик атаки.')
            || !previewText.includes('Если в бою есть воин, получите еще одну защиту.')) return 'в просмотре не показан полный текст обеих способностей карты';
        if (!mineCards[0].getAttribute('aria-label').includes('Получите один дополнительный кубик атаки.')) return 'у карты нет доступного описания для средств чтения с экрана';

        // Exercise the complete state → panel path too: open cards carry their
        // catalogue text, while a staged face-down card remains only a marker.
        const actual = FS_RULES.newBattleTest({ seed: 18, players: SEAT_PLAYERS,
            units: { гвардейцы: 2 }, foeUnits: { воины: 2 } });
        const printed = FS_CATALOG_SCREENS.baseCombatCards('некроны')[0];
        const combatCards = vm.runInContext('CombatCards', ctx).of(actual.combat);
        // Seat 1 is the opponent to this view: an open card must survive the
        // server projection and remain readable in the rendered battle score.
        combatCards.put('defender', { name: printed.name, card: printed, side: 'defender' }, 0);
        combatCards.stage('attacker', { name: 'СЕКРЕТНАЯ КАРТА' });
        const view = FS_RULES.view(actual, 0);
        const game = Object.assign(Object.create(FS_GAME.prototype), { state: view, hand: [], mode: 'idle' });
        const panel = { actions: [], status: '' };
        game.panelCombat(view, panel, { summaryOnly: true });
        const publicSide = panel.battle.sides.find(side => side.side === 'defender');
        const closedSide = panel.battle.sides.find(side => side.side === 'attacker');
        if (!publicSide?.cards[0]?.detail || publicSide.cards[0].detail.general !== printed.general
            || publicSide.cards[0].detail.unit !== printed.unit) return 'FSGame не передал полное описание открытой карты противника';
        if (!closedSide?.closed || closedSide.cards.some(card => card.name === 'СЕКРЕТНАЯ КАРТА')) return 'FSGame раскрыл название лежащей рубашкой вверх карты';
        FSUI.hidePeek();
        FSUI.renderModern(view, Object.assign({}, SCREEN_CTX, panel));
        const renderedFoe = nodesWithClass(root.querySelector('.fs-battle-panel'), 'fs-battle-side')
            .find(side => !side.classList.contains('is-mine'));
        if (!renderedFoe) return 'в UI не нашлась сторона соперника';
        const renderedCard = nodesWithClass(renderedFoe, 'fs-battle-played-card')
            .find(card => textsOf(card).includes(printed.name));
        if (!renderedCard) return 'открытая карта соперника не видна в счёте боя';
        renderedCard.click();
        const openedPreview = root.querySelector('.fs-card-preview');
        const openedText = textsOf(openedPreview).join(' ');
        const previewIcons = nodesWithClass(openedPreview, 'fs-rich-ico').map(icon => icon.getAttribute('data-icon'));
        if (!openedPreview || !openedText.includes('Воин/Корабль-Жнец') || !openedText.includes('получите 1')
            || !previewIcons.includes('cube.morale')) return 'клик по карте соперника не открыл полный текст и значок карты';
        const renderedMine = nodesWithClass(root.querySelector('.fs-battle-panel'), 'fs-battle-side')
            .find(side => side.classList.contains('is-mine'));
        const closedMarker = nodesWithClass(renderedMine, 'fs-battle-chip').find(chip => chip.classList.contains('is-closed'));
        if (!closedMarker || textsOf(closedMarker).includes('СЕКРЕТНАЯ КАРТА')) return 'UI раскрыл название карты, лежащей закрытой';
        return true;
    });
});

screen('orders-pop-1', 'окно приказов доступно из интерфейса, показывает все жетоны и не раскрывает чужие закрытые приказы', () => {
    return withAltUI(({ root }) => {
        const st = party('orders-popup');
        if (st.systems.length < 3) return 'для проверки нужно три системы';
        const [mine, hidden, open] = st.systems;
        mine.tokens = [{ seat: 0, order: 'advance', faceUp: false }];
        hidden.tokens = [{ seat: 1, order: 'deploy', faceUp: false }];
        open.tokens = [{ seat: 1, order: 'strategize', faceUp: true }];
        const view = FS_RULES.view(st, 0);
        if (Object.hasOwn(view.systems.find(sys => sys.id === hidden.id).tokens[0], 'order')) return 'состояние соперника не скрыло закрытый приказ';
        FSUI.renderModern(view, Object.assign({}, SCREEN_CTX, { actions: [] }));
        let toggle = buttonsOf(root).find(button => button.title === 'Показать: Приказы');
        if (!toggle) return 'в интерфейсе нет кнопки окна приказов';
        toggle.click();
        const pop = root.querySelector('.fs-orders-pop');
        if (!pop) return 'кнопка не открыла окно приказов';
        const rows = nodesWithClass(pop, 'fs-orders-row');
        if (rows.length !== 3) return 'показано жетонов ' + rows.length + ' вместо трёх игроковских приказов';
        const rowFor = sys => rows.find(row => textsOf(row).includes(sys.tile));
        const mineRow = rowFor(mine), hiddenRow = rowFor(hidden), openRow = rowFor(open);
        if (!mineRow || !textsOf(mineRow).join(' ').includes(FSUI.orderLabel('advance'))) return 'не показан известный собственный приказ';
        if (!hiddenRow || !textsOf(hiddenRow).join(' ').includes('Закрытый приказ')) return 'чужой закрытый жетон не отмечен как закрытый';
        if (textsOf(hiddenRow).join(' ').includes(FSUI.orderLabel('deploy'))) return 'тип чужого закрытого приказа раскрыт';
        if (!openRow || !textsOf(openRow).join(' ').includes(FSUI.orderLabel('strategize'))) return 'не показан открытый приказ противника';
        toggle = buttonsOf(root).find(button => button.title === 'Скрыть: Приказы');
        if (!toggle) return 'кнопка окна не отражает открытое состояние';
        toggle.click();
        if (root.querySelector('.fs-orders-pop')) return 'окно приказов не скрывается повторным нажатием';
        return true;
    });
});

screen('token-stack-1', 'окно стопки над жетоном: плашка со списком сверху вниз (свои и командные целиком, чужие закрытые — кто положил и «???»); отдельного углового окна стопки больше нет', () => {
    return withAltUI(({ root }) => {
        if (typeof FSUI.showTokenStack === 'function') return 'старое угловое окно стопки всё ещё существует';
        const stack = [
            { color: '#d4a034', who: 'Команда α', top: true, icon: 'order.event', kind: FSUI.orderLabel('dominate') },
            { color: '#d4a034', who: 'Команда α', top: false, icon: 'order.event', kind: FSUI.orderLabel('deploy') },
            { color: '#6ba5d6', who: 'Команда β', top: false, icon: null, kind: null },
        ];
        FSUI.setPlaque({ kicker: 'Система 1', title: 'Жетоны приказов', stack, actions: [] });
        const rows = nodesWithClass(root, 'fs-plaque-tok');
        if (rows.length !== 3) return 'в плашке стопки ' + rows.length + ' строк, ждали три';
        const texts = rows.map(r => textsOf(r).join(' '));
        if (!texts[0].includes('Команда α') || !texts[0].includes(FSUI.orderLabel('dominate'))) return 'верхняя строка не свой жетон целиком: ' + texts[0];
        if (!texts[1].includes('Команда α') || !texts[1].includes(FSUI.orderLabel('deploy'))) return 'вторая строка не жетон союзника целиком: ' + texts[1];
        if (!texts[2].includes('Команда β') || !texts[2].includes('???')) return 'третья строка не чужой закрытый жетон: ' + texts[2];
        if (texts.some(x => x.includes(FSUI.orderLabel('advance')))) return 'тип чужого закрытого приказа раскрыт';
        const cap = nodesWithClass(root, 'fs-plaque-tok-cap')[0];
        if (!cap || !textsOf(cap).join(' ').includes('верх')) return 'над верхним жетоном нет подписи «верх»';
        if (texts[0].includes('верх')) return 'подпись «верх» осталась в строке жетона и сдвигает её';
        if (nodesWithClass(root, 'fs-token-stack').length) return 'угловое окно стопки снова появляется';
        FSUI.setPlaque(null);
        return true;
    });
});

screen('drawer-events-1', 'лист фракции показывает весь набор событий, открытые планы и только свою закрытую руку', () => {
    return withAltUI(({ root }) => {
        const st = party('drawer-events');
        const p = st.players[0], cards = FS_CATALOG_SCREENS.eventCards(p.faction);
        const scheme = cards.find(card => card.type === 'scheme');
        const held = cards.find(card => card.name !== (scheme && scheme.name));
        if (!scheme || !held) return p.faction + ': не нашлись план и карта для руки';
        p.schemes = [{ name: scheme.name, text: scheme.text }];
        p.eventHand = [held.name];
        p.decks.event = cards.filter(card => card.name !== held.name).map(card => card.name);
        p.eventDeckInitialized = true;
        const owner = FS_RULES.view(st, 0);
        FSUI.renderModern(owner, Object.assign({}, SCREEN_CTX, { actions: [] }));
        const playerRow = nodesWithClass(root, 'fs-player').find(row => textsOf(row).includes(p.name));
        if (!playerRow) return 'игрока нет в панели участников';
        playerRow.click();
        let drawer = root.querySelector('.fs-faction-drawer');
        if (!drawer) return 'клик по игроку не открыл лист фракции';
        const eventsTab = buttonsOf(drawer).find(button => textsOf(button).includes('События'));
        if (!eventsTab) return 'в листе фракции нет вкладки событий';
        eventsTab.click();
        drawer = root.querySelector('.fs-faction-drawer');
        let rows = nodesWithClass(drawer, 'fs-event-row');
        if (rows.length !== cards.length) return 'показано ' + rows.length + ' карт событий вместо ' + cards.length;
        const byName = name => rows.find(row => textsOf(row).includes(name));
        const schemeRow = byName(scheme.name), heldRow = byName(held.name);
        if (!schemeRow || !schemeRow.classList.contains('is-in-play')) return 'план на планшете не отмечен как играющий';
        if (!heldRow || !heldRow.classList.contains('is-in-hand')) return 'собственная карта на руке не отмечена';
        heldRow.click();
        const preview = root.querySelector('.fs-card-preview');
        if (!preview || !nodesWithClass(preview, 'fs-card-preview-text').length) return 'нажатие не открыло полный текст события';
        if (!textsOf(preview).includes(held.name)) return 'в просмотре не видно названия карты';

        FSUI.hidePeek();
        const observer = FS_RULES.view(st, 1);
        if (Object.hasOwn(observer.players[0], 'eventHand')) return 'клиент соперника получил названия карт из руки';
        FSUI.drawerMounted = false;
        const observedDrawer = FSUI.renderFactionDrawer(observer);
        if (!observedDrawer) return 'не удалось открыть досье фракции сопернику';
        rows = nodesWithClass(observedDrawer, 'fs-event-row');
        const observedHeld = rows.find(row => textsOf(row).includes(held.name));
        const observedScheme = rows.find(row => textsOf(row).includes(scheme.name));
        if (!observedHeld || observedHeld.classList.contains('is-in-hand')) return 'название закрытой руки помечено как известное сопернику';
        if (!observedScheme || !observedScheme.classList.contains('is-in-play')) return 'публичный план скрыт от соперника';
        if (!textsOf(observedDrawer).some(text => /скрытых карт на руке:\s*1/i.test(text))) return 'не показано только количество скрытых карт';
        return true;
    });
});

screen('drawer-deck-1', 'лист фракции показывает ВСЮ боевую колоду: карты на руке в бою не пропадают из списка, и ничто не говорит, какие на руке', () => {
    return withAltUI(({ root }) => {
        const st = FS_RULES.newBattleTest({ seed: 5, kind: 'ground',
            players: [{ faction: 'имперская-гвардия', name: 'Алекс', id: 'p0' }, { faction: 'орки', name: 'Враг', id: 'p1' }],
            units: { 'гвардейцы': 3 }, foeUnits: { 'бойзы': 3 } });
        if (st.combat.cards.attacker.hand.length !== 5) return 'в бою не раздана рука из пяти карт';
        const read = (viewer, seat) => {
            FSUI.factionSeat = seat; FSUI.drawerTab = 'deck'; FSUI.drawerMounted = false;
            const drawer = FSUI.renderFactionDrawer(FS_RULES.view(st, viewer));
            if (!drawer) return null;
            const rows = nodesWithClass(drawer, 'fs-upgrade-row');
            return { texts: textsOf(drawer), rows: rows.map(row => ({ name: nodesWithClass(row, 'fs-upgrade-name').flatMap(textsOf)[0], count: nodesWithClass(row, 'fs-deck-count').flatMap(textsOf)[0] })) };
        };
        // The same dossier at every moment of the battle: the hand dealt, a card laid
        // face down, a card face up, the battle over. It never changes — and so it
        // can never tell which cards are in the hand.
        const stages = [];
        const snap = label => {
            for (const viewer of [0, 1]) for (const seat of [0, 1]) stages.push({ label, viewer, seat, view: read(viewer, seat) });
        };
        snap('рука раздана');
        // One command of the battle: the question that waits, else the step the battle is on.
        const step = () => {
            const co = st.combat;
            if (st.pending) {
                const q = st.pending.question || {}, options = q.options || [];
                const answer = q.kind === 'units' ? { units: options.slice(0, q.n || 1) }
                    : q.kind === 'dice' ? { dice: options.slice(0, q.n || 1) }
                    : q.kind === 'cards' ? { card: options[0] }
                    : q.kind === 'areas' ? { area: options[0] }
                    : q.kind === 'scheme' || q.kind === 'yesno' ? { no: true }
                    : q.kind === 'ability' ? {} : { choice: 0 };
                FS_RULES.apply(st, st.pending.answerSeat === undefined ? st.pending.seat : st.pending.answerSeat, { type: 'effect', answer });
            } else if (/^reinforce-/.test(co.step)) {
                FS_RULES.apply(st, co.step === 'reinforce-attacker' ? co.attacker : co.defender, { type: 'combat', action: 'reinforce', count: 0 });
            } else if (/^choose-/.test(co.step)) {
                const side = co.step === 'choose-attacker' ? 'attacker' : 'defender';
                if (!co.cards[side].hand.length) FS_RULES.advanceCombatSteps(st);
                else FS_RULES.apply(st, co[side], { type: 'combat', action: 'playCard', index: 0 });
            } else if (/^damage-/.test(co.step)) {
                const side = co.step === 'damage-attacker' ? 'attacker' : 'defender';
                FS_RULES.apply(st, co[side], { type: 'combat', action: 'damage', targets: FS_RULES.damageCandidates(st, side).map(x => x.id) });
            } else if (co.step === 'retreat') {
                FS_RULES.apply(st, co.loser, { type: 'combat', action: 'retreat', target: FS_RULES.retreatTargets(st, co.loser)[0] });
            } else FS_RULES.advanceCombatSteps(st);
        };
        const CombatCardsClass = vm.runInContext('CombatCards', ctx);
        let laid = false, open = false;
        for (let i = 0; i < 80 && st.combat; i++) {
            step();
            const table = st.combat && CombatCardsClass.of(st.combat);
            if (table && table.anyStaged && !laid) { laid = true; snap('карта лежит рубашкой вверх'); }
            if (table && table.played('attacker').length && !open) { open = true; snap('карта открыта'); }
        }
        if (!laid || !open) return 'боевой прогон не прошёл через карту рубашкой вверх и открытую карту';
        snap('бой окончен');
        for (const one of stages) {
            if (!one.view) return one.label + ': лист фракции не открылся';
            const who = one.label + ' · место ' + one.seat + ' глазами места ' + one.viewer;
            const total = one.view.rows.reduce((n, r) => n + Number(String(r.count || '').replace(/\D/g, '')), 0);
            if (total !== 10) return who + ': в списке ' + total + ' карт вместо десяти';
            if (one.view.rows.some(r => r.count !== '×2')) return who + ': у карты не «×2»: ' + JSON.stringify(one.view.rows);
            if (!one.view.texts.includes('Всего карт: 10 · до две копии каждой — как в боевых колодах')) return who + ': нет строки «Всего карт: 10»';
            const first = stages.find(x => x.viewer === one.viewer && x.seat === one.seat);
            if (JSON.stringify(one.view.texts) !== JSON.stringify(first.view.texts)) return who + ': лист изменился с началом боя — по нему видно, что на руке';
            if (one.view.texts.some(t => /на руке|в руке|рук[аеи]\b|в колоде:|осталось|текущ/i.test(t))) return who + ': в листе есть слово про руку, остаток колоды или «текущую» колоду';
        }
        // Both seats see the same deck of one player (nothing is private about it).
        for (const seat of [0, 1]) {
            const a = stages.find(x => x.label === 'карта открыта' && x.viewer === 0 && x.seat === seat);
            const b = stages.find(x => x.label === 'карта открыта' && x.viewer === 1 && x.seat === seat);
            if (JSON.stringify(a.view.rows) !== JSON.stringify(b.view.rows)) return 'колоду места ' + seat + ' разные игроки видят по-разному';
        }
        return true;
    });
});

screen('drawer-events-hand-1', 'рука событий в досье показывает полный текст своих карт постранично и скрыта у соперника', () => {
    return withAltUI(({ root }) => {
        const st = party('drawer-events-hand');
        const p = st.players[0], cards = FS_CATALOG_SCREENS.eventCards(p.faction).slice().sort((a, b) =>
            (a.type === b.type ? 0 : (a.type === 'scheme' ? -1 : 1))
            || String(a.name).localeCompare(String(b.name), 'ru'));
        const held = cards.slice(0, 2);
        if (held.length < 2) return p.faction + ': недостаточно карт событий';
        p.eventHand = held.map(c => c.name);
        p.decks.event = cards.slice(2).map(c => c.name);
        p.eventDeckInitialized = true;
        const owner = FS_RULES.view(st, 0);
        FSUI.renderModern(owner, Object.assign({}, SCREEN_CTX, { actions: [] }));
        const playerRow = nodesWithClass(root, 'fs-player').find(row => textsOf(row).includes(p.name));
        if (!playerRow) return 'игрока нет в панели участников';
        playerRow.click();
        let drawer = root.querySelector('.fs-faction-drawer');
        const eventsTab = drawer && buttonsOf(drawer).find(button => textsOf(button).includes('События'));
        if (!eventsTab) return 'в листе фракции нет вкладки событий';
        eventsTab.click();
        drawer = root.querySelector('.fs-faction-drawer');
        let handBox = drawer && drawer.querySelector('.fs-event-hand');
        if (!handBox) return 'блок «Рука событий» не показан владельцу';
        if (!textsOf(handBox).includes(held[0].name) || !textsOf(handBox).includes(held[0].text)) {
            return 'первая карта на руке не показана с полным текстом';
        }
        if (!textsOf(handBox).some(t => /1\s*\/\s*2/.test(t))) return 'нет счётчика страниц 1 / 2';
        const navBtns = nodesWithClass(handBox, 'fs-event-hand-btn');
        if (navBtns.length !== 2) return 'нет кнопок перелистывания руки';
        navBtns[1].click();
        drawer = root.querySelector('.fs-faction-drawer');
        handBox = drawer && drawer.querySelector('.fs-event-hand');
        if (!handBox || !textsOf(handBox).includes(held[1].name) || !textsOf(handBox).includes(held[1].text)) {
            return 'перелистывание не открыло вторую карту руки';
        }
        if (!textsOf(handBox).some(t => /2\s*\/\s*2/.test(t))) return 'счётчик страниц не переключился на 2 / 2';

        const observer = FS_RULES.view(st, 1);
        FSUI.drawerMounted = false;
        const observedDrawer = FSUI.renderFactionDrawer(observer);
        if (!observedDrawer) return 'не удалось открыть досье фракции сопернику';
        if (observedDrawer.querySelector('.fs-event-hand')) return 'сопернику показан блок «Рука событий»';
        return true;
    });
});

screen('event-panel-1', 'панель события соперника показывает выбранную карту целиком, но скрывает выбор до его раскрытия', () => {
    return withAltUI(({ root }) => {
        const st = party('enemy-event'), player = st.players[1];
        const cards = FS_CATALOG_SCREENS.eventCards(player.faction);
        if (cards.length < 2) return player.faction + ': недостаточно карт для проверки выбора';
        const chosen = cards[0], hidden = cards.find(card => card.name !== chosen.name);
        st.phase = 'refresh'; st.turn = 1;
        st.event = { seat: 1, drawn: [chosen.name, hidden.name], chosen: chosen.name,
            card: chosen, stormMoved: false };
        let view = FS_RULES.view(st, 0);
        if (Object.hasOwn(view.event, 'drawn') || JSON.stringify(view.event).includes(hidden.name)) return 'просмотр соперника раскрыл невыбранную карту';
        const game = Object.assign(Object.create(FS_GAME.prototype), {
            state: view, mode: 'idle', pending: null, status: '', hand: [],
        });
        const panel = () => ({ title: '', text: '', status: '', actions: [], mode: 'idle' });
        let ctxPanel = panel();
        game.panelRefresh(view, ctxPanel);
        if (!ctxPanel.previewCard || ctxPanel.previewCard.name !== chosen.name || ctxPanel.previewCard.text !== chosen.text) return 'панель не передала полное лицо выбранной карты';
        FSUI.renderModern(view, ctxPanel);
        let preview = root.querySelector('.fs-card-preview');
        if (!preview || !nodesWithClass(preview, 'fs-card-preview-text').length) return 'текст события не нарисован в интерфейсе';
        if (!textsOf(root.querySelector('.fs-main-panel')).join(' ').includes(chosen.name)) return 'в панели не названо выбранное событие';

        st.event = { seat: 1, drawn: [chosen.name, hidden.name], chosen: null,
            card: FS_CATALOG_SCREENS.card('events', player.faction, hidden.name) };
        view = FS_RULES.view(st, 0);
        ctxPanel = panel();
        game.state = view;
        game.panelRefresh(view, ctxPanel);
        if (ctxPanel.previewCard || !ctxPanel.text.includes('выберет карту события')) return 'до выбора показалась карта или пропало ожидание';
        if (JSON.stringify(view.event).includes(chosen.name) || JSON.stringify(view.event).includes(hidden.name)) return 'рука события видна сопернику до выбора';
        FSUI.renderModern(view, ctxPanel);
        if (root.querySelector('.fs-card-preview')) return 'карта появилась в интерфейсе до выбора';

        st.event = { seat: 1, drawn: [], chosen: null, top: hidden.name };
        view = FS_RULES.view(st, 0);
        ctxPanel = panel(); game.state = view;
        game.panelRefresh(view, ctxPanel);
        if (!ctxPanel.previewCard || !/НЕ РАЗЫГРЫВАЕТСЯ/.test(ctxPanel.previewCard.kind)) return 'карта, вскрытая для шторма, не помечена как неразыгрываемая';
        return true;
    });
});

screen('event-choice-confirm-1', 'карта события открывается по нажатию, но выбирается только после подтверждения; текстовый скролл-столбец убран', () => {
    return withAltUI(({ root }) => {
        const st = party('event-choice-confirm');
        const player = st.players[0];
        const cards = FS_CATALOG_SCREENS.eventCards(player.faction);
        const scheme = cards.find(card => card.type === 'scheme');
        const tactic = cards.find(card => card.type === 'tactic');
        if (!scheme || !tactic) return player.faction + ': нет схемы и тактики для проверки';
        st.phase = 'refresh'; st.turn = 0;
        st.event = { seat: 0, drawn: [scheme.name, tactic.name], chosen: null, stormMoved: false };
        const view = FS_RULES.view(st, 0);
        const sent = [];
        const game = Object.assign(Object.create(FS_GAME.prototype), {
            state: view, mode: 'idle', pending: null, status: '',
            net: { cmd: command => { sent.push(command); return { ok: true }; } },
        });
        const panel = { title: '', text: '', status: '', actions: [], mode: 'idle' };
        game.panelRefresh(view, panel);
        if (panel.cardChoices) return 'внизу панели остался полный прокручиваемый список карт';
        if (!panel.hand || panel.hand.length !== 2) return 'не показаны оба варианта события';
        FSUI.update(view, panel);
        if (root.querySelector('.fs-card-choices')) return 'в интерфейсе остался скролл-столбец полных карт';
        const choices = nodesWithClass(root, 'fs-hand-card');
        const rowFor = name => choices.find(row => textsOf(row).includes(name));
        const schemeRow = rowFor(scheme.name), tacticRow = rowFor(tactic.name);
        if (!schemeRow || !tacticRow) return 'не показаны названия обеих карт события';
        if (schemeRow.title || tacticRow.title) return 'на карте события осталась стандартная браузерная подсказка';
        const schemeIcon = schemeRow.querySelector('.fs-hand-icon');
        const tacticIcon = tacticRow.querySelector('.fs-hand-icon');
        if (!schemeIcon || schemeIcon.getAttribute('data-icon') !== 'ui.card') return 'карта, уходящая в руку, не получила уникальный значок';
        if (!tacticIcon || tacticIcon.getAttribute('data-icon') !== 'order.event') return 'моментальная карта не получила уникальный значок';
        schemeRow.click();
        if (sent.length) return 'первый щелчок уже выбрал карту на сервере';
        const modal = root.querySelector('.fs-event-overlay');
        if (!modal || !textsOf(modal).includes(scheme.name) || !textsOf(modal).includes(scheme.text)) return 'по нажатию не показана сама карта целиком';
        const confirm = nodesWithClass(modal, 'fs-event-modal-confirm')[0];
        if (!confirm || !textsOf(confirm).includes('Выбрать событие')) return 'нет отдельного подтверждения выбора карты';
        confirm.click();
        if (sent.length !== 1 || sent[0].type !== 'drawEvent' || sent[0].card !== scheme.name) return 'подтверждение отправило не выбранную карту';
        return true;
    });
});

screen('layout-4', 'во время боя плашки раунда нет вовсе, после боя она возвращается с прежним состоянием', () => {
    return withAltUI(({ root }) => {
        const normal = party('layout-header');
        const { st } = chipBattle('layout-header-combat');
        FSUI.renderModern(normal, SCREEN_CTX);
        if (!root.querySelector('.fs-topbar')) return 'до боя пропала плашка партии';
        if (root.querySelector('.fs-compass')) return 'в плашке фазы всё ещё отображается север';
        const barToggle = root.querySelector('.fs-topbar-toggle');
        if (!barToggle || barToggle.children[0].getAttribute('data-icon') !== 'ui.down') return 'открытая плашка не показывает значок «скрыть»';
        barToggle.click();
        if (root.querySelector('.fs-topbar-toggle').children[0].getAttribute('data-icon') !== 'ui.up') return 'скрытая плашка не показывает значок «раскрыть»';
        if (FSUI.panelState().topbar) return 'плашка не свернулась до боя';
        FSUI.renderModern(st, battleLayoutContext());
        if (root.querySelector('.fs-topbar') || root.querySelector('.fs-topbar-toggle')) return 'в бою плашка или её кнопка осталась';
        FSUI.renderModern(normal, SCREEN_CTX);
        if (!root.querySelector('.fs-topbar') || !root.classList.contains('is-topbar-off')) return 'после боя не восстановлена свёрнутая плашка';
        root.querySelector('.fs-topbar-toggle').click();
        if (root.classList.contains('is-topbar-off')) return 'после боя плашку не раскрыть';
        return true;
    });
});

screen('layout-5', 'участники видны в бою справа сверху, их можно скрыть и вернуть', () => {
    return withAltUI(({ root }) => {
        const { st } = chipBattle('layout-players');
        FSUI.renderModern(st, battleLayoutContext());
        let rail = root.querySelector('.fs-left-rail');
        if (!rail || !rail.querySelector('.fs-card') || !textsOf(rail).includes('Участники')) return 'карточка участников не нарисована в бою';
        for (const p of st.players) if (!textsOf(rail).includes(p.name)) return 'нет участника ' + p.name;
        const styles = cssRules('js/fs/FSUI.css');
        const base = styles.find(([sel]) => sel === '.fs-shell.is-battle .fs-left-rail');
        const mobile = styles.find(([sel]) => sel === '.fs-shell.is-mobile.is-battle .fs-left-rail');
        if (!base || !/display\s*:\s*flex/.test(base[1]) || !mobile || !/top\s*:\s*55px/.test(mobile[1]) || !/right\s*:\s*0/.test(mobile[1])) {
            return 'в CSS участники скрыты либо не стоят в верхнем правом углу';
        }
        const landscapeRail = styles.find(([sel, body]) => sel === '.fs-shell.is-mobile.is-battle .fs-left-rail' && /width\s*:\s*min\(280px,50vw\)/.test(body));
        const landscapeScore = styles.find(([sel, body]) => sel === '.fs-shell.is-mobile.is-battle .fs-battle-panel' && body.includes('calc(100vw - min(280px,50vw) - 20px)'));
        if (!landscapeRail || !landscapeScore) return 'на низком широком экране счёт перекрывает участников';
        const drawer = styles.find(([sel]) => sel === '.fs-shell.is-battle .fs-faction-drawer');
        if (!drawer || !/z-index\s*:\s*11/.test(drawer[1])) return 'угловые кнопки перекрывают закрытие досье';
        root.querySelector('.fs-panel-switch').click();
        rail = root.querySelector('.fs-left-rail');
        if (rail.querySelector('.fs-card')) return 'переключатель не скрыл участников';
        root.querySelector('.fs-panel-switch').click();
        if (!root.querySelector('.fs-left-rail').querySelector('.fs-card')) return 'переключатель не вернул участников';
        return true;
    });
});

screen('layout-players-drag-1', 'панель участников перетаскивается мышью, остаётся на месте после перерисовки и ограничена экраном', () => {
    return withAltUI(({ root, fireWindow }) => {
        const state = FS_RULES.view(party('players-panel-drag'), 0);
        FSUI.renderModern(state, SCREEN_CTX);
        const rail = root.querySelector('.fs-left-rail');
        const grab = root.querySelector('.fs-player-panel-grab');
        if (!rail || !grab) return 'не найдена панель участников или её область перетаскивания';
        rail.getBoundingClientRect = () => ({ left: 500, top: 100, width: 300, height: 300 });
        grab.dispatch('pointerdown', { button: 0, isPrimary: true, pointerId: 17, clientX: 510, clientY: 120 });
        if (!FSUI.playersPanelDrag) return 'нажатие на заголовок не начинает перетаскивание';
        fireWindow('pointermove', { pointerId: 17, clientX: 590, clientY: 210 });
        if (rail.style.left !== '580px' || rail.style.top !== '190px') return 'панель не последовала за мышью: ' + rail.style.left + ', ' + rail.style.top;
        fireWindow('pointerup', { pointerId: 17, clientX: 590, clientY: 210 });
        if (FSUI.playersPanelDrag || !FSUI.playersPanelPosition) return 'перетаскивание не завершилось и не сохранило координаты';
        FSUI.renderModern(state, SCREEN_CTX);
        const rebuilt = root.querySelector('.fs-left-rail');
        if (rebuilt.style.left !== '580px' || rebuilt.style.top !== '190px') return 'после перерисовки панель вернулась на прежнее место';
        const styles = cssRules('js/fs/FSUI.css');
        const grabStyle = styles.find(([selector]) => selector === '.fs-player-panel-grab');
        if (!grabStyle || !/cursor\s*:\s*grab/.test(grabStyle[1])) return 'у заголовка нет подсказки мышью, что его можно перетаскивать';
        return true;
    });
});

screen('layout-6', 'подложка руки следует ширине карт, а не растягивается на экран', () => {
    return withAltUI(({ root }) => {
        const { st } = chipBattle('layout-hand');
        const ctxPanel = battleLayoutContext();
        for (const count of [5, 1, 3, 7]) {
            const cards = battleLayoutContext().battleHand;
            ctxPanel.battleHand = (count > 5 ? cards.concat(cards.slice(0, count - 5)) : cards.slice(0, count));
            FSUI.renderModern(st, ctxPanel);
            const hand = root.querySelector('.fs-battle-hand');
            if (!hand || hand.querySelector('.fs-battle-cards').children.length !== count) return 'потерялись карты руки: ' + count;
            if (hand.classList.contains('has-extra') !== (count > 5)) return 'дополнительные карты не получили свою компактную раскладку';
            if (hand.style['--fs-hand-count'] !== String(count)) return 'потеряно число карт для позиционирования превью';
            if (hand.querySelector('.fs-battle-cards').children.some((card, i) => card.style['--fs-card-index'] !== String(i))) return 'у карт нет индекса для позиционирования превью';
        }
        const styles = cssRules('js/fs/FSUI.css');
        const base = styles.find(([sel]) => sel === '.fs-battle-hand');
        const card = styles.find(([sel]) => sel === '.fs-battle-card');
        const desktop = styles.find(([sel]) => sel === '.fs-shell.is-battle:not(.is-mobile) .fs-battle-hand');
        const mobile = styles.find(([sel]) => sel === '.fs-shell.is-mobile.is-battle .fs-battle-hand');
        if (!base || !/width\s*:\s*max-content/.test(base[1])) return 'ширина подложки не следует содержимому';
        if (!card || !/margin-right\s*:\s*calc\(/.test(card[1]) || !/--fs-hand-gap/.test(card[1]) || !/transform-origin\s*:\s*0 100%/.test(card[1])) return 'место каждой карты не соответствует её видимой ширине и промежутку';
        const longPreview = styles.find(([sel]) => sel === '.fs-battle-card:hover:not(:disabled)');
        const previewText = styles.find(([sel]) => sel === '.fs-battle-card:hover:not(:disabled) .fs-battle-card-text');
        const previewLayer = styles.find(([sel]) => sel === '.fs-battle-hand:has(.fs-battle-card:hover:not(:disabled))');
        if (!/max-height\s*:\s*238px/.test(card[1]) || !longPreview || !/max-height\s*:\s*var\(--fs-preview-max-height\)/.test(longPreview[1]) || !previewText || !/overflow-y\s*:\s*auto/.test(previewText[1])) return 'длинный текст карты накрывает счёт или недоступен в превью';
        if (!previewLayer || !/z-index\s*:\s*10/.test(previewLayer[1])) return 'угловые кнопки закрывают превью карты';
        if (!desktop || !/right\s*:\s*auto/.test(desktop[1]) || !mobile || !/right\s*:\s*auto/.test(mobile[1])) return 'подложка снова растянута между двумя краями';
        if (!styles.some(([sel]) => sel.includes('.fs-battle-hand.has-extra'))) return 'нет стилей для дополнительных карт';
        const preview = styles.find(([sel]) => sel === '.fs-shell.is-mobile.is-battle .fs-battle-card');
        if (!preview || !/--fs-preview-shift\s*:\s*clamp\(/.test(preview[1]) || !/var\(--fs-card-index\)/.test(preview[1])) return 'превью крайних карт выходит за экран';
        return true;
    });
});

screen('layout-7', 'на узком экране выбор целей и кнопки боя доступны при прокрутке панели', () => {
    return withAltUI(({ root }) => {
        const { st } = chipBattle('layout-mobile-actions');
        let picked = 0;
        const ctxPanel = battleLayoutContext();
        ctxPanel.actions = [
            { kind: 'pick', label: 'Первый боец', onClick: () => { picked++; } },
            { kind: 'pick', label: 'Второй боец', onClick: () => { picked++; } },
            { kind: 'primary', label: 'Принять урон', onClick: () => { picked++; } },
        ];
        FSUI.renderModern(st, ctxPanel);
        const panel = root.querySelector('.fs-main-panel'), grid = panel.querySelector('.fs-pick-grid');
        if (!grid || grid.children.length !== 2) return 'цели повреждений потерялись';
        grid.children[0].click();
        panel.querySelector('.fs-primary').click();
        if (picked !== 2) return 'цель или подтверждение не отвечают на нажатие';
        const styles = cssRules('js/fs/FSUI.css');
        const scroll = styles.find(([sel]) => sel === '.fs-shell.is-battle .fs-main-panel');
        const actions = styles.find(([sel]) => sel === '.fs-shell.is-mobile.is-battle .fs-main-panel>.fs-actions');
        const cols = styles.find(([sel]) => sel === '.fs-shell.is-mobile.is-battle .fs-pick-grid');
        if (!scroll || !/overflow-y\s*:\s*auto/.test(scroll[1])) return 'панель действий не прокручивается';
        if (!actions || !/display\s*:\s*flex/.test(actions[1]) || !/flex\s*:\s*0 0 auto/.test(actions[1]) || !/overflow\s*:\s*visible/.test(actions[1])) return 'список целей схлопывается внутри мобильной панели';
        if (!cols || !/grid-template-columns\s*:\s*repeat\(2,/.test(cols[1])) return 'цели слишком узкие для нажатия';
        return true;
    });
});

// ============================================================================
head('Стол: где на тайле стоят миры');

screen('table-1', 'четверть тайла одна для рисунка и для миров', () => {
    // Миры съезжали к центру тайла и наезжали друг на друга: раскладка брала
    // центр четверти, но умножала его на половину стороны области.
    for (const pos of ['TL', 'TR', 'BL', 'BR']) {
        const q = TILE_GEOMETRY.square(pos);
        if (Math.abs(Math.abs(q.cx - 0.5) - 0.25) > 1e-9) return 'центр четверти ' + pos + ' не на четверти тайла';
        if (Math.abs(Math.abs(q.cy - 0.5) - 0.25) > 1e-9) return 'центр четверти ' + pos + ' не на четверти по вертикали';
        if (Math.abs(q.size - 0.5) > 1e-9) return 'четверть ' + pos + ' занимает не половину стороны тайла';
    }
    return true;
});

screen('table-2', 'миры двух соседних четвертей не перекрываются', () => {
    // Спрашивается САМА раскладка стола (FSView.areaPos), а не константа
    // четверти: иначе «взять половину тайла вместо целого» проходит молча —
    // константа-то правильная, а мир всё равно стоит вдвое ближе.
    const app = { location: { width: 1400, height: 900 } };
    const sys = { id: 'S', row: 0, col: 0 };
    const left = FS_VIEW.areaPos(app, sys, 'TL', null);
    const right = FS_VIEW.areaPos(app, sys, 'TR', null);
    const between = Math.abs(right.x - left.x);
    const TILE = FS_VIEW.TILE;
    if (Math.abs(between - TILE / 2) > 1e-6) {
        return 'два соседних мира стоят на ' + between + ' друг от друга, ждали половину тайла ' + TILE / 2;
    }
    if (between <= FS_VIEW.PLANET_D) {
        return 'два мира перекрываются: между ними ' + between + ', диаметр ' + FS_VIEW.PLANET_D;
    }
    // И по вертикали то же: раскладка не должна «схлопывать» ось.
    const top = FS_VIEW.areaPos(app, sys, 'TL', null);
    const bottom = FS_VIEW.areaPos(app, sys, 'BL', null);
    if (Math.abs(Math.abs(bottom.y - top.y) - TILE / 2) > 1e-6) {
        return 'по вертикали миры стоят на ' + Math.abs(bottom.y - top.y) + ', ждали ' + TILE / 2;
    }
    return true;
});

screen('table-3', 'мир не выходит за пределы своей четверти', () => {
    // Раньше мир свисал с тайла: центр четверти умножался на половину стороны
    // области. Теперь проверяется сама раскладка — от центра мира до края
    // тайла должно оставаться не меньше радиуса.
    const TILE = FS_VIEW.TILE;
    const app = { location: { width: 1400, height: 900 } };
    const sys = { id: 'S', row: 0, col: 0 };
    const topLeft = FS_VIEW.areaPos(app, sys, 'TL', null);
    const center = FS_VIEW.areaPos(app, sys, 'BR', null);
    // Центр тайла — середина между двумя противоположными четвертями.
    const cx = (topLeft.x + center.x) / 2, cy = (topLeft.y + center.y) / 2;
    const toEdge = Math.min(Math.abs(topLeft.x - cx), Math.abs(topLeft.y - cy), TILE / 2);
    if (toEdge < FS_VIEW.PLANET_D / 2) {
        return 'мир свисает с тайла: до края ' + toEdge + ', радиус ' + FS_VIEW.PLANET_D / 2;
    }
    return true;
});

head('Варп-шторм: выбор отмеченной грани');

screen('storm-ghost-1', '«Смертоукасатели»: обе отмеченные грани показаны и каждая принимает клик', () => {
    const field = ctx.FS_WARP_STORMS;
    const card = ctx.FS_DATA.events.find(e => e.faction === 'некроны' && e.name === 'Смертоукасатели');
    if (!card) return 'нет карты «Смертоукасатели»';
    // Запускаем настоящее FSView.update: вместо Babylon — узлы с координатами
    // и размерами, остальное рисование выключено, чтобы проверить сами полосы.
    const draw = (st, ghosts) => {
        const names = ['measure', 'ensureTile', 'drawTile', 'updateSetupSlots', 'updatePlanets', 'clearMarkers', 'drawCombat', 'addMarker'];
        const saved = Object.fromEntries(names.map(name => [name, FS_VIEW[name]]));
        const oldBabylon = ctx.BABYLON;
        const boxes = [];
        const point = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } });
        try {
            for (const name of names) FS_VIEW[name] = nothing;
            FS_VIEW.ensureTile = () => ({ drawn: null });
            ctx.BABYLON = {
                TransformNode: function (name) { this.name = name; this.position = point(); },
                MeshBuilder: { CreateBox: (name, size) => {
                    const box = { name, size, position: point() };
                    boxes.push(box);
                    return box;
                } },
            };
            const app = { location: { terrain: { heightAt: () => 0 } } };
            const view = { scene: {}, tiles: new Map(), metrics: { originX: 0, originY: 0 }, stormPending: 'sx',
                stormGhosts: ghosts, material: () => ({}) };
            FS_VIEW.update(app, view, st);
        } finally {
            Object.assign(FS_VIEW, saved);
            ctx.BABYLON = oldBabylon;
        }
        return boxes.filter(box => box.metadata && box.metadata.fs === 'storm-ghost');
    };
    const examples = [
        // Стоячий между двумя верхними тайлами: отметки слева и справа от него.
        { edge: { kind: 'V', row: 0, col: 1 }, targets: [
            { key: 'V:0:0', x: -130, y: 0, horizontal: false },
            { key: 'V:0:2', x: 390, y: 0, horizontal: false },
        ] },
        // Контроль: лежачий между двумя тайлами по-прежнему идёт вверх/вниз.
        { edge: { kind: 'H', row: 1, col: 0 }, targets: [
            { key: 'H:0:0', x: 0, y: -130, horizontal: true },
            { key: 'H:2:0', x: 0, y: 390, horizontal: true },
        ] },
    ];
    for (const example of examples) {
        for (const destination of example.targets) {
            // Отдельное состояние на каждый клик: событие двигает шторм один раз.
            const st = party('storm-ghost');
            st.seat = 1; // некроны, как на карте
            st.phase = 'refresh';
            st.eventsLeft = 2;
            st.event = { seat: 1, drawn: [card.name], chosen: card.name, card };
            st.storms = [field.create(st, 'sx', example.edge)];
            st.units = []; st.structures = []; st.objectives = [];
            for (const sys of st.systems) sys.tokens = [];
            const game = Object.create(FS_GAME.prototype);
            let sent = null, result = null;
            Object.assign(game, {
                state: st, view: {}, app: null, mode: 'idle', pending: null,
                refresh: nothing,
                net: { cmd: cmd => { sent = cmd; result = FS_RULES.apply(st, 1, cmd); } },
            });
            game.stormClick({ fs: 'storm', storm: 'sx' });
            const ghosts = game.view.stormGhosts || [];
            const actual = ghosts.map(g => g.key).sort().join(',');
            const wanted = example.targets.map(t => t.key).sort().join(',');
            if (actual !== wanted) return 'для ' + field.keyOf(example.edge) + ' ждали ' + wanted + ', получили ' + actual;
            const ghost = ghosts.find(g => g.key === destination.key);
            const pos = field.position(st, ghost, { originX: 0, originY: 0 }, 260);
            if (!pos || pos.x !== destination.x || pos.y !== destination.y || pos.horizontal !== destination.horizontal) {
                return 'призрак ' + destination.key + ' рассчитан не на отмеченной грани: ' + JSON.stringify(pos);
            }
            const rendered = draw(st, ghosts);
            if (rendered.length !== example.targets.length) return 'нарисовано призраков: ' + rendered.length;
            const marker = rendered.find(box => box.metadata.key === destination.key);
            if (!marker || !marker.isPickable) return 'нет кликабельной полосы на ' + destination.key;
            if (marker.parent.position.x !== destination.x || marker.parent.position.z !== destination.y) {
                return 'полоса ' + destination.key + ' нарисована не на отмеченной грани';
            }
            const width = destination.horizontal ? FS_VIEW.TILE - 20 : 6;
            const depth = destination.horizontal ? 6 : FS_VIEW.TILE - 20;
            if (marker.size.width !== width || marker.size.depth !== depth) return 'полоса ' + destination.key + ' повёрнута неправильно';
            if (marker.metadata.dir !== ghost.dir || marker.metadata.storm !== 'sx') return 'полоса потеряла направление или шторм';
            // Клик по метаданным настоящей нарисованной полосы должен поставить
            // шторм именно на неё, а не на другую грань.
            game.stormClick(marker.metadata);
            if (!sent || sent.type !== 'moveStorm' || sent.dir !== ghost.dir) return 'клик по ' + destination.key + ' не отправил его направление';
            if (!result || !result.ok) return 'клик по ' + destination.key + ' отклонён: ' + (result && result.error);
            if (field.keyOf(st.storms[0]) !== destination.key) return 'шторм после клика стоит не на ' + destination.key;
            if (!st.event.stormMoved) return 'событие не заметило движение';
        }
    }
    return true;
});

head('Переполнение и ожидающие способности');

screen('trim-priority-1', 'оба места видят верную панель при одновременном вопросе и переполнении', () => {
    // Use the actual refresh() branch: a card question must not hide the trim
    // controls, and the other LAN seat must not see a button it cannot press.
    const st = party('trim-priority');
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    for (const s of st.systems) s.tokens = [];
    st.phase = 'operations'; st.turn = 0; st.order = null;
    const sys = st.systems[0], area = sys.areas.find(a => a.world);
    const cap = FS_RULES.capacity(st, sys.id, area.pos);
    for (let i = 0; i < cap + 1; i++) FS_RULES.addUnit(st, 0, 'гвардейцы', sys.id, area.pos);
    st.systems[1].tokens.push({ seat: 1, order: 'deploy', faceUp: false });
    FS_RULES.trimQueue(st).ask(0, sys.id, area.pos, cap, cap + 1);
    st.orderTrimPending = true;
    FS_RULES.runEffects(st, 1, [{ op: 'chooseSystem', who: 'me' }], { kind: 'event' });
    if (!st.pending) return 'не создан ожидающий вопрос способности';
    const clients = [0, 1].map(seat => {
        const game = Object.create(FS_GAME.prototype);
        Object.assign(game, {
            state: FS_RULES.view(st, seat), view: { highlights: [], selection: [], selectionRings: [] },
            app: { camera: { azimuth: 0 } }, mode: 'idle', pending: null, orderKey: '',
            hand: [], trimPick: [], effectPick: [], effectDie: null, pendingQuestionRef: null,
            questionMarkersActive: false, reinforceStep: null, status: '', warn: '',
            ringAreas: nothing, refreshPlaque: nothing, updateQuestionMarkers: nothing,
            net: { cmd: cmd => FS_RULES.apply(st, seat, cmd) },
        });
        return game;
    });
    const oldUpdate = FSUI.update;
    let panel = null;
    FSUI.update = (state, next) => { panel = next; };
    try {
        clients[0].refresh();
        if (panel.title !== 'Сверх вместимости' || panel.panelClass !== 'is-trim') return 'вопрос скрыл панель переполнения';
        const chip = panel.actions.find(a => a.kind === 'chip');
        if (!chip) return 'нет кнопки выбора лишнего отряда';
        chip.onClick();
        if (clients[0].trimPick.length !== 1) return 'кнопка не отметила отряд';
        const marked = clients[0].trimPick[0];
        clients[0].clickTrim({ fs: 'unit', unit: marked });
        if (clients[0].trimPick.length !== 0) return 'повторный клик по модели не снимает отметку';
        chip.onClick();
        const confirm = panel.actions.find(a => a.kind === 'primary');
        if (!confirm) return 'нет подтверждения';
        clients[1].refresh();
        if (!/Ожидаем/.test(panel.text) || panel.actions.length) return 'второе место не ждёт переполнение';
        if (FS_RULES.apply(st, 1, { type: 'effect', answer: { system: sys.id } }).ok) return 'второе место отвечает до удаления избытка';
        confirm.onClick();
        if (st.orderTrimPending || FS_RULES.trimQueue(st).any()) return 'очередь избытка не закрыта';
        if (!st.pending || st.pending.seat !== 1) return 'ожидающий вопрос потерялся';
        clients[1].state = FS_RULES.view(st, 1);
        clients[1].refresh();
        if (panel.title === 'Сверх вместимости') return 'после переполнения вопрос не появился';
        if (!FS_RULES.apply(st, 1, { type: 'effect', answer: { system: sys.id } }).ok || st.pending) return 'вопрос после переполнения не разрешён';
        return true;
    } finally {
        FSUI.update = oldUpdate;
    }
});

screen('combat-pending-controls', 'вопрос плана не показывает и не исполняет прерванное распределение урона', () => {
    const st = FS_RULES.newBattleTest({ seed: 5, players: [
        { faction: 'эльдары', name: 'Эльдар', id: 'p0' },
        { faction: 'имперская-гвардия', name: 'Гвардия', id: 'p1' },
    ], units: { 'аспектные-воины': 2 }, foeUnits: { 'гвардейцы': 2 } });
    const apply = (seat, cmd) => {
        const result = FS_RULES.apply(st, seat, cmd);
        if (!result.ok) throw new Error(result.error);
    };
    apply(0, { type: 'combat', action: 'reinforce', count: 1 });
    apply(1, { type: 'combat', action: 'reinforce', count: 0 });
    st.combat.step = 'damage-attacker';
    st.combat.dice.attacker = [];
    st.combat.dice.defender = ['att', 'att'];
    FS_RULES.keepEventScheme(st, 0, ctx.FS_DATA.events.find(card => card.faction === 'эльдары' && card.name === 'Предвидение'));
    FS_RULES.advanceCombatSteps(st);
    if (st.pending?.question?.kind !== 'scheme') return 'не открылось окно «Предвидения»';
    const game = Object.create(FS_GAME.prototype), sent = [];
    const unit = st.units.find(u => u.seat === 0 && u.system === st.combat.system && u.area === st.combat.pos);
    Object.assign(game, {
        state: FS_RULES.view(st, 0),
        view: { highlights: [], selection: [], selectionRings: [], scene: {
            pick: () => ({ hit: true, pickedMesh: { metadata: { fs: 'unit', unit: unit.id, system: unit.system, pos: unit.area } }, pickedPoint: null }),
        } },
        app: { camera: { azimuth: 0 } }, mode: 'idle', pending: null, orderKey: '',
        hand: [], damageTargets: [], effectPick: [], effectDie: null, pendingQuestionRef: null,
        questionMarkersActive: false, reinforceStep: null, status: '', warn: '',
        refreshPlaque: nothing, updateQuestionMarkers: nothing,
        net: { cmd: cmd => { sent.push(cmd); return FS_RULES.apply(st, 0, cmd); } },
    });
    const oldUpdate = FSUI.update;
    let panel = null;
    FSUI.update = (state, next) => { panel = next; };
    try {
        game.refresh();
        if (!panel.battle || !panel.actions.some(a => /Сбросить: Предвидение/.test(a.label))) return 'нет счёта боя или вопроса плана';
        if (panel.actions.some(a => /Разложите урон|Принять урон|Аспектные воины/.test(a.label))) return 'кнопки прерванного урона мешают ответу';
        if (game.mode === 'damage') return 'клик по полю всё ещё выбирает цель урона';
        game.onClick(0, 0);
        if (game.damageTargets.length || sent.some(cmd => cmd.type === 'combat')) return 'клик по модели выполняет прерванный бой';
        const refuse = panel.actions.find(a => /Не сбрасывать план/.test(a.label));
        if (!refuse) return 'нет отказа от плана';
        refuse.onClick();
        if (st.pending) return 'отказ не закрыл вопрос';
        game.state = FS_RULES.view(st, 0);
        // The stand-in DOM has no Babylon mesh builder; the real board clears
        // these rings on the same refresh (covered by the browser check).
        game.questionMarkersActive = false;
        game.refresh();
        if (game.mode !== 'damage' || !panel.actions.some(a => /Разложите урон|Принять урон/.test(a.label))) return 'после отказа урон не возобновился';
        game.onClick(0, 0);
        if (!game.damageTargets.includes(unit.id)) return 'после отказа модель нельзя выбрать';
        return true;
    } finally { FSUI.update = oldUpdate; }
});

screen('tau-critical-token', '«Критический удар»: раненый жетон можно выбрать списком и на доске, кольцо указывает его место', () => {
    const setup = () => {
        let st = FS_RULES.newBattleTest({ seed: 13, players: [
            { faction: 'империя-тау', name: 'Тау', id: 'p0' },
            { faction: 'некроны', name: 'Некроны', id: 'p1' },
        ], units: { 'воины-огня': 2 }, foeUnits: { 'воины': 2 } });
        const apply = (seat, cmd) => {
            const res = FS_RULES.apply(st, seat, cmd);
            if (!res.ok) throw new Error(res.error || 'команда отклонена');
        };
        apply(0, { type: 'combat', action: 'reinforce', count: 0 });
        apply(1, { type: 'combat', action: 'reinforce', count: 1 });
        FS_RULES.keepEventScheme(st, 0, ctx.FS_DATA.events.find(card => card.faction === 'империя-тау' && card.name === 'Критический удар'));
        st.combat.step = 'damage-defender';
        st.combat.dice.attacker = ['att']; st.combat.dice.defender = [];
        const token = 'reinforce-defender-0';
        apply(1, { type: 'combat', action: 'damage', targets: [token] });
        if (st.pending?.question?.kind !== 'scheme') throw new Error('реакция не предложена после ранения');
        st = JSON.parse(JSON.stringify(st));
        apply(0, { type: 'effect', answer: { choice: 0 } });
        if (JSON.stringify(st.pending?.question?.options) !== JSON.stringify([token])) throw new Error('жетон не предложен');
        const sent = [], game = Object.assign(Object.create(FS_GAME.prototype), {
            state: FS_RULES.view(st, 0), effectPick: [], effectDie: null, refresh: nothing,
            view: { unitPositions: new Map(), reinforceAnchors: [{ side: 'defender', index: 0, x: 11, y: 12, z: 13 }] },
            app: {}, net: { cmd: cmd => { sent.push(cmd); return FS_RULES.apply(st, 0, cmd); } },
        });
        return { st, token, sent, game };
    };
    {
        const { st, token, sent, game } = setup();
        const panel = { actions: [], title: '', text: '', status: '' };
        game.panelQuestion(game.state, panel);
        const option = panel.actions.find(a => /Подкрепление/.test(a.label));
        if (!option) return 'нет жетона в списке допустимых целей';
        option.onClick();
        if (sent.length || !game.effectPick.includes(token)) return 'выбор в списке не отмечен';
        const confirm = panel.actions.find(a => a.kind === 'primary');
        if (!confirm) return 'нет подтверждения';
        confirm.onClick();
        if (sent[0]?.answer?.units?.[0] !== token || !st.combat.reinforceDestroyed.defender.includes(0)) return 'список не уничтожил жетон';
    }
    {
        const { st, token, sent, game } = setup();
        const oldShow = FS_VIEW.showSelection, oldHighlight = FS_VIEW.highlight;
        let rings = null;
        try {
            FS_VIEW.showSelection = (app, view, list) => { rings = list; };
            FS_VIEW.highlight = nothing;
            game.updateQuestionMarkers();
        } finally { FS_VIEW.showSelection = oldShow; FS_VIEW.highlight = oldHighlight; }
        if (!rings || !rings.some(p => p.x === 11 && p.y === 12 && p.z === 13)) return 'жетон не отмечен на доске';
        const field = st.combat;
        game.questionClick({ fs: 'token', reinforce: true, reinforceId: token, side: 'attacker', system: field.system, pos: field.pos });
        if (sent.length) return 'поддельная сторона жетона принята';
        game.questionClick({ fs: 'token', reinforce: true, reinforceId: token, side: 'defender', system: field.system, pos: field.pos });
        if (sent[0]?.answer?.units?.[0] !== token || !st.combat.reinforceDestroyed.defender.includes(0)) return 'клик по жетону не уничтожил его';
    }
    return true;
});

screen('replace-token-1', '«Светоч веры» и «Отметка Тзинча»: жетон подкрепления можно заменить — он есть в списке («Подкрепление: …»), кольцом на доске, и клик по нему отправляет ответ', () => {
    const cases = [
        { faction: 'сестры-битвы', card: 'Светоч веры', units: { 'сестры-битвы': 1 }, becomes: 'сестры-битвы' },
        { faction: 'космодесант-хаоса', card: 'Отметка Тзинча', units: { 'космодесант-хаоса': 1 }, becomes: 'космодесант-хаоса' },
    ];
    for (const one of cases) for (const mine of [0, 1]) {
        const side = mine === 0 ? 'attacker' : 'defender';
        const where = one.card + ', ' + (mine === 0 ? 'атакующий' : 'защитник');
        const makeState = () => {
            const names = mine === 0 ? [one.faction, 'орки'] : ['орки', one.faction];
            const st = FS_RULES.newBattleTest({ seed: 5, kind: 'ground',
                players: names.map((faction, seat) => ({ faction, name: 'Игрок ' + seat, id: 'p' + seat })),
                units: mine === 0 ? one.units : { 'бойзы': 3 }, foeUnits: mine === 0 ? { 'бойзы': 3 } : one.units });
            st.players[mine].assets.reinforcement = 3;
            for (const seat of [0, 1]) FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: seat === mine ? 1 : 0 });
            st.combat.dice[side] = one.faction === 'сестры-битвы' ? ['morale'] : [];
            st.combat.dice[mine === 0 ? 'defender' : 'attacker'] = [];
            const card = ctx.FS_DATA.combat.find(c => c.faction === one.faction && c.name === one.card);
            FS_RULES.runEffects(st, mine, ctx.FS_EFFECTS.parse(card.general, { kind: 'combat', faction: one.faction, reqs: card.reqs, present: card.reqs }), { kind: 'combat', ctx: { side } });
            if (one.faction === 'космодесант-хаоса') {
                // The plastic cultist is not there: only the token of the cultists is left to replace.
                st.pending = null;
                for (const u of st.units.filter(x => x.seat === mine && /культист/.test(x.unit))) st.units.splice(st.units.indexOf(u), 1);
                FS_RULES.runEffects(st, mine, ctx.FS_EFFECTS.parse(card.general, { kind: 'combat', faction: one.faction, reqs: card.reqs, present: card.reqs }), { kind: 'combat', ctx: { side } });
            }
            return JSON.parse(JSON.stringify(st));
        };
        const token = 'reinforce-' + side + '-0';
        const build = () => {
            const st = makeState();
            const q = st.pending && st.pending.question;
            if (!q || q.op !== 'replaceUnit' || JSON.stringify(q.options) !== JSON.stringify([token])) throw new Error(where + ': вопрос о замене не предлагает жетон: ' + JSON.stringify(q && q.options));
            const sent = [];
            const game = Object.assign(Object.create(FS_GAME.prototype), {
                state: FS_RULES.view(st, mine), effectPick: [], effectDie: null, refresh: nothing,
                view: { unitPositions: new Map(), reinforceAnchors: [{ side, index: 0, x: 7, y: 8, z: 9 }] },
                app: {}, net: { cmd: cmd => { sent.push(cmd); const r = FS_RULES.apply(st, mine, cmd); if (!r.ok) throw new Error(r.error); return r; } },
            });
            return { st, sent, game };
        };
        // The list: the token is a row «Подкрепление: …», and the row picks it.
        {
            const { st, sent, game } = build();
            const panel = { actions: [], title: '', text: '', status: '' };
            game.panelQuestion(game.state, panel);
            const row = panel.actions.find(a => a.kind === 'pick');
            if (!row || !/^Подкрепление: .* №1$/.test(row.label)) return where + ': в списке нет строки «Подкрепление: …»: ' + JSON.stringify(panel.actions.map(a => a.label));
            row.onClick();
            const confirm = panel.actions.find(a => a.kind === 'primary');
            if (sent.length || !game.effectPick.includes(token)) return where + ': выбор строки не отмечен или ушёл сразу';
            panel.actions.length = 0; game.panelQuestion(game.state, panel);
            const ok1 = panel.actions.find(a => a.kind === 'primary');
            if (!ok1 || ok1.enabled === false) return where + ': нельзя подтвердить выбор жетона';
            void confirm;
            ok1.onClick();
            if (!sent.length || sent[0].answer.units[0] !== token) return where + ': ответ ушёл не с жетоном';
            if (FS_RULES.tokenUnits(st, side).destroyed !== 1 || st.units.filter(u => u.seat === mine && u.unit === one.becomes).length < 1) return where + ': список не заменил жетон';
        }
        // The board: a ring under the token, and a click on it answers (only on the right side).
        {
            const { st, sent, game } = build();
            const oldShow = FS_VIEW.showSelection, oldHighlight = FS_VIEW.highlight;
            let rings = null;
            try {
                FS_VIEW.showSelection = (app, view, list) => { rings = list; };
                FS_VIEW.highlight = nothing;
                game.updateQuestionMarkers();
            } finally { FS_VIEW.showSelection = oldShow; FS_VIEW.highlight = oldHighlight; }
            if (!rings || !rings.some(r => r.x === 7 && r.y === 8 && r.z === 9)) return where + ': жетон не отмечен кольцом на доске';
            const field = st.combat;
            game.questionClick({ fs: 'token', reinforce: true, reinforceId: token, side: side === 'attacker' ? 'defender' : 'attacker', system: field.system, pos: field.pos });
            if (sent.length) return where + ': жетон чужой стороны принят';
            game.questionClick({ fs: 'token', reinforce: true, reinforceId: token, side, system: field.system, pos: field.pos });
            if (!sent.length || sent[0].answer.units[0] !== token) return where + ': клик по жетону не отправил ответ';
            if (FS_RULES.tokenUnits(st, side).destroyed !== 1) return where + ': клик по жетону не заменил его';
        }
    }
    return true;
});

screen('chaos-route-tokens', '«все» выбирается целиком: жетон доступен на доске и в панели, раннее подтверждение недоступно', () => {
    for (const chaos of [0, 1]) {
        const foe = 1 - chaos, ownSide = chaos === 0 ? 'attacker' : 'defender', foeSide = foe === 0 ? 'attacker' : 'defender';
        const factions = chaos === 0 ? ['космодесант-хаоса', 'имперская-гвардия'] : ['имперская-гвардия', 'космодесант-хаоса'];
        let st = FS_RULES.newBattleTest({ seed: 25,
            players: factions.map((faction, seat) => ({ faction, name: 'Игрок ' + seat, id: 'p' + seat })),
            units: { [chaos === 0 ? 'культисты' : 'гвардейцы']: 2 },
            foeUnits: { [chaos === 1 ? 'культисты' : 'гвардейцы']: 2 } });
        st.players[foe].assets.reinforcement = 1;
        for (const seat of [0, 1]) {
            const r = FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: seat === foe ? 1 : 0 });
            if (!r.ok) throw new Error(r.error);
        }
        st.combat.dice[ownSide] = ['morale', 'morale']; st.combat.dice[foeSide] = ['att'];
        const card = ctx.FS_DATA.combat.find(c => c.faction === 'космодесант-хаоса' && c.name === 'Хаос всепобеждающий');
        const route = ctx.FS_EFFECTS.parse(card.general, { kind: 'combat', faction: 'космодесант-хаоса' }).find(s => s.op === 'route');
        FS_RULES.runEffects(st, chaos, [route], { kind: 'combat', ctx: { side: ownSide } });
        st = JSON.parse(JSON.stringify(st));
        const q = st.pending?.question, token = 'reinforce-' + foeSide + '-0';
        if (!q || q.op !== 'route' || !q.options.includes(token) || q.n !== 3) return 'нет вопроса на все две модели и жетон';
        const sent = [], game = Object.assign(Object.create(FS_GAME.prototype), {
            state: FS_RULES.view(st, chaos), effectPick: [], effectDie: null, refresh: nothing,
            view: { unitPositions: new Map(), reinforceAnchors: [{ side: foeSide, index: 0, x: 1, y: 2, z: 3 }] },
            app: {}, net: { cmd: cmd => { sent.push(cmd); const r = FS_RULES.apply(st, chaos, cmd); if (!r.ok) throw new Error(r.error); } },
        });
        const draw = () => { const panel = { actions: [], title: '', text: '', status: '' }; game.panelQuestion(game.state, panel); return panel; };
        let panel = draw();
        if (panel.actions.find(a => a.kind === 'primary')?.enabled !== false) return 'можно подтвердить пустой выбор';
        if (!panel.actions.some(a => /Подкрепление/.test(a.label))) return 'подкрепления нет в списке';
        const field = st.combat;
        game.questionClick({ fs: 'token', reinforce: true, reinforceId: token, side: foeSide, system: field.system, pos: field.pos });
        if (sent.length || !game.effectPick.includes(token)) return 'клик по жетону не отметил его';
        panel = draw();
        if (panel.actions.find(a => a.kind === 'primary')?.enabled !== false) return 'можно подтвердить частичный выбор';
        for (const action of panel.actions.filter(a => a.kind === 'pick' && !/Подкрепление/.test(a.label))) action.onClick();
        panel = draw();
        const confirm = panel.actions.find(a => a.kind === 'primary');
        if (!confirm || confirm.enabled !== true) return 'полный выбор нельзя подтвердить';
        confirm.onClick();
        if (sent.length !== 1 || sent[0].answer.units.length !== 3 || !st.combat.reinforceFlipped[foeSide].includes(0)) return 'полный выбор не применён';
    }
    return true;
});

screen('combat-reroll-count', 'обязательный и «до двух» переброс доступны целиком, в том числе в моделированных старых вопросах', () => {
    for (const guard of [0, 1]) for (const upto of [false, true]) for (const legacy of [false, true])
        for (const available of [1, 3]) for (const amount of (upto ? [0, 1, 2] : [Math.min(2, available)])) {
        if (amount > Math.min(2, available)) continue;
        const foe = 1 - guard, guardSide = guard === 0 ? 'attacker' : 'defender', foeSide = foe === 0 ? 'attacker' : 'defender';
        const factions = guard === 0 ? ['имперская-гвардия', 'некроны'] : ['некроны', 'имперская-гвардия'];
        let st = FS_RULES.newBattleTest({ seed: 29,
            players: factions.map((faction, seat) => ({ faction, name: 'Игрок ' + seat, id: 'p' + seat })),
            units: guard === 0 ? { 'гвардейцы': 1, 'огрины': 1 } : { 'воины': 2 },
            foeUnits: guard === 1 ? { 'гвардейцы': 1, 'огрины': 1 } : { 'воины': 2 } });
        for (const seat of [0, 1]) {
            const res = FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 });
            if (!res.ok) throw new Error(res.error);
        }
        st.combat.dice[foeSide] = Array(available).fill('att');
        const card = ctx.FS_DATA.combat.find(c => c.faction === (upto ? 'некроны' : 'имперская-гвардия')
            && c.name === (upto ? 'Воля повелителя' : 'Поддержка титана'));
        const step = ctx.FS_EFFECTS.parse(card.general, { kind: 'combat', faction: card.faction }).find(s => s.op === 'rerollDie');
        FS_RULES.runEffects(st, upto ? foe : guard, [step], { kind: 'combat', ctx: { side: upto ? foeSide : guardSide } });
        st = JSON.parse(JSON.stringify(st));
        const limit = Math.min(2, available);
        if (st.pending?.answerSeat !== foe || st.pending.question.n !== limit) return 'нет вопроса на доступное число кубиков правильной стороне';
        if (legacy) {
            // Model inconsistent flags independently of the saved step: the
            // step, not a stale UI hint, determines the legal cardinality.
            st.pending.question.required = upto;
            st.pending.question.any = !upto;
            st.pending.question.multi = !upto;
        }
        const sent = [], game = Object.assign(Object.create(FS_GAME.prototype), {
            state: FS_RULES.view(st, foe), effectPick: [], effectDie: null, refresh: nothing,
            net: { cmd: cmd => { sent.push(cmd); const r = FS_RULES.apply(st, foe, cmd); if (!r.ok) throw new Error(r.error); } },
        });
        const draw = () => { const panel = { actions: [], title: '', text: '', status: '' }; game.panelQuestion(game.state, panel); return panel; };
        let panel = draw(), confirm = panel.actions.find(a => a.kind === 'primary');
        if (!upto && limit === 1) {
            if (confirm) return 'точный выбор единственного кубика не требует отдельного подтверждения';
            const pick = panel.actions.find(a => a.kind === 'pick');
            if (!pick) return 'нет единственного кубика в списке';
            pick.onClick();
        } else {
            if (!confirm || confirm.enabled !== upto) return 'неверная доступность пустого выбора';
            for (let i = 0; i < amount; i++) {
                const options = panel.actions.filter(a => a.kind === 'pick');
                if (!options[i]) return 'нет нужного кубика в списке';
                options[i].onClick();
                if (sent.length) return 'клик по одному кубику преждевременно отправил вопрос';
                panel = draw();
                confirm = panel.actions.find(a => a.kind === 'primary');
                if (!confirm || confirm.enabled !== (upto || i + 1 === limit)) return 'неверная доступность подтверждения';
            }
            confirm.onClick();
        }
        if (sent.length !== 1 || sent[0]?.answer?.dice?.length !== amount) return 'отправлено не выбранное число кубиков';
    }
    return true;
});

screen('dice-multi-all', 'вопрос про несколько кубиков («потратьте два», «до двух», «любое количество») собирается отметками и подтверждается: первый клик — в списке и на поле — ничего не отправляет, ответ уходит ровно с отмеченными', () => {
    const D = ctx.FS_DATA, MIX = ['att', 'def', 'morale', 'att', 'def', 'morale', 'att', 'def'];
    const factionDef = id => D.factions.find(f => f.id === id);
    const unitsOf = (def, kind) => Object.fromEntries(def.units.filter(u => (u.type === 'ship') === (kind === 'space')).slice(0, 6).map(u => [u.id, 2]));
    const answerFor = q => {
        const options = q.options || [];
        switch (q.kind) {
            case 'units': return { units: options.slice(0, q.n || 1) };
            case 'dice': return { dice: options.slice(0, q.n || 1) };
            case 'diceFace': return { dice: [options[0]], face: 'att' };
            case 'cards': return { card: options[0] };
            case 'areas': return { area: options[0] };
            case 'systems': return { system: options[0] };
            case 'types': return { type: options[0] };
            case 'structures': return { structure: options[0] };
            case 'face': return { face: options[0] };
            case 'foes': return { foe: options[0] };
            case 'assets': case 'assetType': return { asset: options[0] };
            case 'scheme': case 'yesno': case 'ability': return { yes: true };
            default: return { choice: 0 };
        }
    };
    const seen = new Set();
    const problems = [];
    const examine = (st, who, card, field, kind) => {
        const q = st.pending.question;
        const where = card.faction + ' / ' + card.name + ' (' + field + ', ' + kind + ', ' + q.op + ', n=' + q.n + (q.any ? ', до n' : '') + ')';
        // What the question asks, read from its own fields — not from the rule of the panel.
        const single = !(q.n > 1) && !q.any;
        const options = q.options || [];
        const diceOf = st2 => st2.combat.dice[q.diceSide || (who === st2.combat.attacker ? 'attacker' : 'defender')];
        for (const via of ['list', 'board']) {
            const copy = JSON.parse(JSON.stringify(st));
            const sent = [];
            const game = Object.assign(Object.create(FS_GAME.prototype), {
                state: FS_RULES.view(copy, who), effectPick: [], effectDie: null, refresh: nothing, status: '',
                mode: 'idle', pending: null, damageTargets: [], hand: [],
                view: { highlights: [], selection: [], selectionRings: [], scene: { pick: () => null } },
                net: { cmd: cmd => { sent.push(cmd); } },
            });
            const side = q.diceSide || (who === copy.combat.attacker ? 'attacker' : 'defender');
            const draw = () => { const panel = { actions: [], title: '', text: '', status: '' }; game.panelQuestion(game.state, panel); return panel; };
            const pickDie = (index, n) => {
                if (via === 'board' && n === 0) {
                    game.view.scene.pick = () => ({ hit: true, pickedPoint: null, pickedMesh: { metadata: { fs: 'die', system: copy.combat.system, pos: copy.combat.pos, side, index } } });
                    game.onClick(0, 0);
                    return;
                }
                const action = draw().actions.filter(a => a.kind === 'pick').find(a => a.label === 'Кубик ' + (index + 1));
                if (!action) { problems.push(where + ': нет кубика ' + (index + 1) + ' в списке'); return; }
                action.onClick();
            };
            pickDie(options[0], 0);
            if (single) {
                if (sent.length !== 1 || JSON.stringify(sent[0].answer) !== JSON.stringify({ dice: [options[0]] })) problems.push(where + ' (' + via + '): вопрос про один кубик не отправился кликом');
                continue;
            }
            if (sent.length) { problems.push(where + ' (' + via + '): первый же клик по кубику отправил ответ'); continue; }
            let panel = draw();
            const mark = panel.actions.find(a => a.kind === 'pick' && a.label === 'Кубик ' + (options[0] + 1));
            if (!mark || !mark.selected) problems.push(where + ' (' + via + '): выбранный кубик не отмечен');
            let confirm = panel.actions.find(a => a.kind === 'primary');
            if (!confirm) { problems.push(where + ' (' + via + '): нет кнопки подтверждения'); continue; }
            if (confirm.enabled !== (!!q.any || q.n === 1)) problems.push(where + ' (' + via + '): подтверждение при 1 из ' + q.n + ' доступно неверно');
            // The rest of the dice are ticked from the list, then one more than asked for.
            const rest = options.slice(1, Math.max(q.n, 1));
            for (const index of rest) pickDie(index, 1);
            const extra = options.find(i => !game.effectPick.includes(i));
            if (extra !== undefined && game.effectPick.length === q.n) {
                pickDie(extra, 1);
                if (game.effectPick.length !== q.n) problems.push(where + ' (' + via + '): отмечено больше кубиков, чем просят: ' + game.effectPick.length);
            }
            panel = draw();
            confirm = panel.actions.find(a => a.kind === 'primary');
            const k = game.effectPick.length;
            if (confirm.enabled !== (!!q.any || k === q.n)) problems.push(where + ' (' + via + '): подтверждение при ' + k + ' из ' + q.n + ' доступно неверно');
            if (!confirm.enabled) { problems.push(where + ' (' + via + '): не набралось ' + q.n + ' кубиков'); continue; }
            // The button says how many are ticked of how many are asked: «Потратить (2/2)».
            if (!new RegExp('\\(' + k + '/' + q.n + '\\)$').test(confirm.label)) problems.push(where + ' (' + via + '): подпись кнопки «' + confirm.label + '» не говорит «(' + k + '/' + q.n + ')»');
            const ticked = game.effectPick.slice();
            confirm.onClick();
            if (sent.length !== 1 || JSON.stringify(sent[0].answer) !== JSON.stringify({ dice: ticked })) problems.push(where + ' (' + via + '): ушло не то, что отмечено: ' + JSON.stringify(sent.map(c => c.answer)) + ' вместо ' + JSON.stringify(ticked));
            if (game.effectPick.length) problems.push(where + ' (' + via + '): после ответа отметки остались');
            // «До n» may also stop at none.
            if (q.any) {
                const none = Object.assign(Object.create(FS_GAME.prototype), { state: FS_RULES.view(copy, who), effectPick: [], effectDie: null, refresh: nothing, net: { cmd: cmd => sent.push(cmd) } });
                const empty = { actions: [], title: '', text: '', status: '' };
                none.panelQuestion(none.state, empty);
                const stop = empty.actions.find(a => a.kind === 'primary');
                sent.length = 0;
                if (!stop || stop.enabled !== true) { problems.push(where + ' (' + via + '): «до n» нельзя закончить без кубиков'); continue; }
                if (/\(/.test(stop.label)) problems.push(where + ' (' + via + '): кнопка пустого выбора «' + stop.label + '» говорит про выбранные кубики');
                stop.onClick();
                if (sent.length !== 1 || JSON.stringify(sent[0].answer) !== JSON.stringify({ dice: [] })) problems.push(where + ' (' + via + '): пустой выбор ушёл не пустым списком');
            }
            void diceOf;
        }
    };
    const scan = (card, field, kind) => {
        const text = card[field];
        if (!text) return;
        const foeFaction = card.faction === 'орки' ? 'некроны' : 'орки';
        let st;
        try {
            st = FS_RULES.newBattleTest({ seed: 31, kind,
                players: [card.faction, foeFaction].map((faction, seat) => ({ faction, name: 'Игрок ' + seat, id: 'p' + seat })),
                units: unitsOf(factionDef(card.faction), kind), foeUnits: unitsOf(factionDef(foeFaction), kind) });
            for (const seat of [0, 1]) FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 });
        } catch (e) { return; }
        if (!st.combat) return;
        st.combat.dice.attacker = MIX.slice();
        st.combat.dice.defender = MIX.slice().reverse();
        try { FS_RULES.runEffects(st, 0, ctx.FS_EFFECTS.parse(text, { kind: 'combat', faction: card.faction, reqs: card.reqs, present: card.reqs }), { kind: 'combat', ctx: { side: 'attacker' } }); } catch (e) { return; }
        for (let guard = 0; guard < 25 && st.pending; guard++) {
            const q = st.pending.question || {};
            const who = st.pending.answerSeat === undefined ? st.pending.seat : st.pending.answerSeat;
            if (q.kind === 'dice') {
                const key = [card.faction, card.name, field, kind, q.op, q.n, q.any, q.multi, q.required].join('|');
                if (!seen.has(key)) { seen.add(key); examine(st, who, card, field, kind); }
            }
            const res = FS_RULES.apply(st, who, { type: 'effect', answer: answerFor(q) });
            if (!res.ok) break;
        }
    };
    for (const card of D.combat) for (const field of ['general', 'unit']) for (const kind of ['ground', 'space']) scan(card, field, kind);
    // The upgrade of an ORDER asks about dice too: «Сервочерепа-стражи» («перебросьте 1 кубик
    // за каждого юнита в оспариваемой области») is put to the battle that the advance has
    // started, by the preparation step — not by a combat card.
    const prepQuestion = () => {
        const st = FS_RULES.newReadyGame({ seed: 7, players: [{ faction: 'адептус-механикус', name: 'Механикус', id: 'p0' }, { faction: 'орки', name: 'Орки', id: 'p1' }] });
        st.units = []; st.structures = []; st.objectives = []; st.storms = [];
        for (const sys of st.systems) sys.tokens = [];
        const sys = st.systems[0];
        const pos = (sys.areas.find(a => a.world) || sys.areas[0]).pos;
        const lowest = faction => ctx.FS_CATALOG.faction(faction).units.find(u => u.type !== 'ship' && u.kl === 0).id;
        for (let i = 0; i < 2; i++) {
            FS_RULES.addUnit(st, 0, lowest('адептус-механикус'), sys.id, pos);
            FS_RULES.addUnit(st, 1, lowest('орки'), sys.id, pos);
        }
        const upgrade = D.orders.find(c => /Сервочерепа/.test(c.name));
        st.players[0].upgrades = [{ name: upgrade.name, used: false, order: upgrade.order }];
        st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
        st.phase = 'operations'; st.turn = 0;
        if (!FS_RULES.apply(st, 0, { type: 'useUpgrade', card: upgrade.name }).ok) return null;
        FS_RULES.apply(st, 0, { type: 'endAdvance' });
        for (let i = 0; i < 60 && st.combat; i++) {
            if (st.pending) {
                if (st.pending.question.op === 'rerollDie') return { st, upgrade };
                FS_RULES.apply(st, st.pending.answerSeat === undefined ? st.pending.seat : st.pending.answerSeat, { type: 'effect', answer: { choice: 0 } });
                continue;
            }
            const co = st.combat;
            if (/^reinforce/.test(co.step)) FS_RULES.apply(st, co.step === 'reinforce-attacker' ? co.attacker : co.defender, { type: 'combat', action: 'reinforce', count: 0 });
            else if (/^choose/.test(co.step)) {
                const side = co.step === 'choose-attacker' ? 'attacker' : 'defender';
                if (!(co.cards[side].hand || []).length) FS_RULES.advanceCombatSteps(st);
                else FS_RULES.apply(st, co[side], { type: 'combat', action: 'playCard', index: 0 });
            } else FS_RULES.advanceCombatSteps(st);
        }
        return null;
    };
    const prep = prepQuestion();
    if (!prep) return 'приказное улучшение «Сервочерепа-стражи» не дошло до вопроса о кубиках';
    if (!(prep.st.pending.question.n >= 2)) return 'вопрос «Сервочерепа-стражи» про ' + prep.st.pending.question.n + ' кубик: проверка двух кубиков невозможна';
    examine(prep.st, prep.st.pending.answerSeat === undefined ? prep.st.pending.seat : prep.st.pending.answerSeat,
        { faction: 'адептус-механикус', name: prep.upgrade.name }, 'order', 'ground');
    seen.add('адептус-механикус|' + prep.upgrade.name + '|order|ground|rerollDie');
    if (seen.size < 100) return 'просмотрено только ' + seen.size + ' вопросов про кубики: проверка ничего не охватывает';
    const ops = new Set([...seen].map(key => key.split('|')[4]));
    for (const op of ['spendDie', 'flipDie', 'loseDie', 'foePayFork', 'rerollDie']) if (!ops.has(op)) return 'в просмотре нет вопросов «' + op + '»';
    if (problems.length) return problems.length + ' нарушений из ' + seen.size + '; первые: ' + problems.slice(0, 4).join(' | ');
    return true;
});

screen('dice-rings-1', 'на поле кольцо под каждым кубиком, который предлагает вопрос, и золотое — под отмеченными; не отвечающему игроку кольца не показываются', () => {
    const card = ctx.FS_DATA.combat.find(c => c.faction === 'тираниды' && c.name === 'Величие роя');
    const st = FS_RULES.newBattleTest({ seed: 31, kind: 'ground',
        players: [{ faction: 'тираниды', name: 'Рой', id: 'p0' }, { faction: 'орки', name: 'Орки', id: 'p1' }],
        units: { 'воины': 2 }, foeUnits: { 'бойзы': 2 } });
    for (const seat of [0, 1]) FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 });
    st.combat.dice.attacker = ['morale', 'morale', 'att', 'morale'];
    FS_RULES.runEffects(st, 0, ctx.FS_EFFECTS.parse(card.general, { kind: 'combat', faction: card.faction }), { kind: 'combat', ctx: { side: 'attacker' } });
    const q = st.pending && st.pending.question;
    if (!q || q.kind !== 'dice') return 'нет вопроса про кубики: ' + JSON.stringify(q);
    const diePositions = new Map(q.options.map((i, n) => [q.diceSide + ':' + i, { x: 10 * n, y: 5, z: 7 }]));
    diePositions.set('defender:0', { x: 999, y: 5, z: 999 });
    const saved = { show: FS_VIEW.showSelection, high: FS_VIEW.highlight };
    try {
        // Check the real turn guard first. Then isolate the answerSeat gate:
        // a client may be allowed to act without being the seat answering this
        // particular question (for example a coalition teammate).
        let waitingRings = null;
        FS_VIEW.showSelection = (app, view, list) => { waitingRings = list; };
        FS_VIEW.highlight = nothing;
        const waiting = Object.assign(Object.create(FS_GAME.prototype), {
            state: FS_RULES.view(st, 1), view: { diePositions }, app: {}, effectPick: [],
        });
        waiting.updateQuestionMarkers();
        if (!waitingRings || waitingRings.length) return 'ждущему игроку показаны кольца до проверки answerSeat';
        for (const [who, ticked] of [[0, []], [0, [q.options[1]]], [1, []]]) {
            let rings = null;
            FS_VIEW.showSelection = (app, view, list) => { rings = list; };
            FS_VIEW.highlight = nothing;
            const game = Object.assign(Object.create(FS_GAME.prototype), { state: FS_RULES.view(st, who), view: { diePositions }, app: {}, effectPick: ticked });
            if (who === 1) game.canActNow = () => true;
            game.updateQuestionMarkers();
            if (!rings) return 'кольца не обновлялись';
            if (who === 1) { if (rings.length) return 'ждущему игроку показаны кольца'; continue; }
            if (rings.length !== q.options.length) return 'колец ' + rings.length + ' при ' + q.options.length + ' кубиках в вопросе';
            const gold = rings.filter(r => r.color === '#ffd36b').length;
            if (gold !== ticked.length) return 'золотых колец ' + gold + ' при отмеченных ' + ticked.length;
            if (rings.some(r => !(r.size > 0))) return 'у кольца под кубиком нет размера: оно закроет соседей';
        }
    } finally {
        FS_VIEW.showSelection = saved.show; FS_VIEW.highlight = saved.high;
    }
    return true;
});

screen('strike-diagonal-hint', 'враждебный мир по диагонали от пустоты с кораблями: панель говорит, что по диагонали бомбардировать нельзя — при движении, в окне удара и при щелчке по миру; правило не меняется', () => {
    let st = FS_RULES.newReadyGame({ seed: 7, players: [{ faction: 'имперская-гвардия', name: 'Гвардия', id: 'p0' }, { faction: 'орки', name: 'Орки', id: 'p1' }] });
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    for (const sys of st.systems) sys.tokens = [];
    // A tile with a void V, a world W on its diagonal, a world N next to V and a void U next to W.
    let found = null;
    for (const sys of st.systems) for (const v of sys.areas.filter(a => !a.world)) {
        const next = a => FS_RULES.areasAround(st, sys.id, v.pos).some(b => b.system === sys.id && b.pos === a.pos);
        const w = sys.areas.find(a => a.world && !next(a)), n = sys.areas.find(a => a.world && next(a));
        const u = w && sys.areas.find(a => !a.world && a.pos !== v.pos && FS_RULES.areasAround(st, sys.id, a.pos).some(b => b.system === sys.id && b.pos === w.pos));
        if (w && n && u && !found) found = { sys, v: v.pos, w, n, u: u.pos };
    }
    if (!found) return 'нет тайла «пустота, мир по диагонали, соседний мир, вторая пустота»';
    const { sys, v, w, n, u } = found;
    const shipId = st.players[0].faction && ctx.FS_CATALOG.faction('имперская-гвардия').units.find(x => x.type === 'ship').id;
    const groundId = ctx.FS_CATALOG.faction('орки').units.find(x => x.type !== 'ship').id;
    FS_RULES.addUnit(st, 0, shipId, sys.id, v);
    FS_RULES.addUnit(st, 1, groundId, sys.id, w.pos);
    FS_RULES.addUnit(st, 1, groundId, sys.id, n.pos);
    st.phase = 'operations'; st.turn = 0;
    st.order = { seat: 0, order: 'advance', system: sys.id, pos: n.pos, phase: 'move', moveStep: 'ships', moved: [], steps: [] };
    st.order.route = FS_RULES.advanceRoutes(st, 0, 'ship');
    st = JSON.parse(JSON.stringify(st));
    const sent = [];
    const build = () => Object.assign(Object.create(FS_GAME.prototype), {
        state: FS_RULES.view(st, 0), hand: [], mode: 'idle', selected: [], pending: null, status: '', warn: '', refresh: nothing,
        view: { highlights: [], selection: [], selectionRings: [], metrics: null, scene: { pick: () => ({ hit: true, pickedPoint: null,
            pickedMesh: { metadata: { fs: 'area', system: sys.id, pos: w.pos } } }) } },
        app: { camera: { azimuth: 0 } }, net: { cmd: cmd => { sent.push(cmd); } },
    });
    const panelOf = (game, method) => { const panel = { actions: [], title: '', text: '', status: '', note: '' }; game[method](game.state, panel); return panel; };
    const saysDiagonal = note => /по диагонали/.test(note || '') && (note || '').includes('«' + w.world.name + '»') && /нельзя/.test(note);
    // 1. The movement of the ships: the hint is already there while the ships can still move.
    let game = build();
    let panel = panelOf(game, 'panelAdvance');
    if (!saysDiagonal(panel.note)) return 'при движении кораблей нет подсказки про диагональ: «' + panel.note + '»';
    if (/«[^»]*»/.test(panel.note) && (panel.note || '').includes('«' + n.world.name + '»')) return 'подсказка назвала соседний мир «' + n.world.name + '», по которому бить можно';
    // 2. The strike window (the order has a target — the world next to the void): both are in the panel.
    st.order.phase = 'strike';
    game = build();
    panel = panelOf(game, 'panelAdvance');
    if (!saysDiagonal(panel.note)) return 'в окне удара нет подсказки про диагональ: «' + panel.note + '»';
    if (!panel.actions.some(a => a.kind === 'pick' && a.label === n.world.name)) return 'соседний мир не предложен целью удара';
    if (panel.actions.some(a => a.kind === 'pick' && a.label === w.world.name)) return 'мир по диагонали предложен целью удара: правило нарушено';
    // 3. A click on the diagonal world: no command, a clear refusal that is shown as a toast.
    game.mode = 'strike';
    game.onClick(0, 0);
    if (sent.length) return 'щелчок по диагональному миру отправил команду: ' + JSON.stringify(sent[0]);
    if (!/По диагонали бомбардировать нельзя/.test(game.status) || !game.status.includes(w.world.name)) return 'отказ не объясняет диагональ: «' + game.status + '»';
    if (!FSUI.statusError(game.status)) return 'отказ не попадает во всплывающее окно: «' + game.status + '»';
    // 4. A click on a world that is not a diagonal one (the void next to the target) keeps the old text.
    game = build();
    game.view.scene.pick = () => ({ hit: true, pickedPoint: null, pickedMesh: { metadata: { fs: 'area', system: sys.id, pos: v } } });
    game.mode = 'strike';
    game.onClick(0, 0);
    if (/диагонал/.test(game.status)) return 'щелчок по пустоте назван «диагональю»: «' + game.status + '»';
    // 5. Ships in the void next to W as well: W is a target now — the hint is gone.
    FS_RULES.addUnit(st, 0, shipId, sys.id, u);
    game = build();
    panel = panelOf(game, 'panelAdvance');
    if (/диагонал/.test(panel.note || '')) return 'после переезда кораблей к миру подсказка осталась: «' + panel.note + '»';
    if (!panel.actions.some(a => a.kind === 'pick' && a.label === w.world.name)) return 'мир рядом с пустотой не стал целью удара';
    // 6. No enemy on the diagonal world: nothing to explain.
    st.units = st.units.filter(x => !(x.seat === 1 && x.area === w.pos));
    st.units = st.units.filter(x => !(x.seat === 0 && x.area === u));
    st.order.phase = 'move';
    game = build();
    panel = panelOf(game, 'panelAdvance');
    if (panel.note) return 'без вражеского мира по диагонали на панели лишняя подсказка: «' + panel.note + '»';
    return true;
});

screen('chaos-foe-choice', 'противник действительно может согласиться или отказаться, не оплачивая кубик', () => {
    for (const chaos of [0, 1]) for (const accept of [false, true]) {
        const foe = 1 - chaos, side = chaos === 0 ? 'attacker' : 'defender';
        const factions = chaos === 0 ? ['космодесант-хаоса', 'имперская-гвардия'] : ['имперская-гвардия', 'космодесант-хаоса'];
        let st = FS_RULES.newBattleTest({ seed: 23,
            players: factions.map((faction, seat) => ({ faction, name: 'Игрок ' + seat, id: 'p' + seat })),
            units: { [chaos === 0 ? 'хелбруты' : 'гвардейцы']: 2 },
            foeUnits: { [chaos === 1 ? 'хелбруты' : 'гвардейцы']: 2 } });
        for (const seat of [0, 1]) {
            const r = FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 });
            if (!r.ok) throw new Error(r.error);
        }
        const card = ctx.FS_DATA.combat.find(c => c.faction === 'космодесант-хаоса' && c.name === 'Демоническая гибкость');
        FS_RULES.runEffects(st, chaos, ctx.FS_EFFECTS.parse(card.unit, { kind: 'combat', faction: 'космодесант-хаоса' }),
            { kind: 'combat', ctx: { side } });
        if (st.pending?.question?.op !== 'foeAllow' || st.pending.answerSeat !== foe) return 'нет вопроса противнику';
        st = JSON.parse(JSON.stringify(st));
        const sent = [], game = Object.assign(Object.create(FS_GAME.prototype), {
            state: FS_RULES.view(st, foe), effectPick: [], effectDie: null, refresh: nothing,
            net: { cmd: cmd => { sent.push(cmd); const r = FS_RULES.apply(st, foe, cmd); if (!r.ok) throw new Error(r.error); } },
        });
        const panel = { actions: [], title: '', text: '', status: '' };
        game.panelQuestion(game.state, panel);
        if (panel.actions.some(a => /кубик/i.test(a.label) || a.icon === 'cube.morale')) return 'ответ требует выдуманную плату';
        const choice = panel.actions.find(a => accept ? /^Да/i.test(a.label) : /^Нет/i.test(a.label));
        if (!choice) return 'нет кнопки согласия или отказа';
        choice.onClick();
        if (JSON.stringify(sent[0]?.answer) !== JSON.stringify(accept ? { yes: true } : { no: true })) return 'кнопка отправила неверный ответ';
        if (accept) {
            if (st.pending?.question?.op !== 'destroy' || st.pending.answerSeat !== foe) return 'согласие не предложило свою жертву';
            const id = st.pending.question.options[0];
            const r = FS_RULES.apply(st, foe, { type: 'effect', answer: { units: [id] } });
            if (!r.ok || st.units.some(u => u.id === id)) return 'согласившийся противник не уничтожил выбранный отряд';
            if (st.combat.tokens[side].def !== 0) return 'за согласие неверно выданы жетоны';
        } else if (st.combat.tokens[side].def !== 4 || st.pending) return 'отказ не дал Хаосу четыре жетона';
    }
    return true;
});

screen('chaos-foe-target', 'после согласия противник выбирает жетон; сохранённый вопрос тоже нельзя подтвердить пустым', () => {
    for (const chaos of [0, 1]) for (const op of ['route', 'destroy']) for (const legacy of ['new', 'absent', 'atMost']) {
        const foe = 1 - chaos, side = chaos === 0 ? 'attacker' : 'defender', foeSide = foe === 0 ? 'attacker' : 'defender';
        const factions = chaos === 0 ? ['космодесант-хаоса', 'имперская-гвардия'] : ['имперская-гвардия', 'космодесант-хаоса'];
        let st = FS_RULES.newBattleTest({ seed: 27,
            players: factions.map((faction, seat) => ({ faction, name: 'Игрок ' + seat, id: 'p' + seat })),
            units: { [chaos === 0 ? 'культисты' : 'гвардейцы']: 2 },
            foeUnits: { [chaos === 1 ? 'культисты' : 'гвардейцы']: 2 } });
        st.players[foe].assets.reinforcement = 1;
        for (const seat of [0, 1]) {
            const r = FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: seat === foe ? 1 : 0 });
            if (!r.ok) throw new Error(r.error);
        }
        const name = op === 'route' ? 'Нечистые намерения' : 'Демоническая гибкость';
        const card = ctx.FS_DATA.combat.find(c => c.faction === 'космодесант-хаоса' && c.name === name);
        FS_RULES.runEffects(st, chaos, ctx.FS_EFFECTS.parse(card.unit, { kind: 'combat', faction: 'космодесант-хаоса' }),
            { kind: 'combat', ctx: { side } });
        if (!FS_RULES.apply(st, foe, { type: 'effect', answer: { yes: true } }).ok) return 'нет согласия';
        if (st.pending?.question?.op !== op || st.pending.answerSeat !== foe) return 'цель не предложена противнику';
        st = JSON.parse(JSON.stringify(st));
        if (legacy === 'absent') delete st.pending.question.strictUnits;
        if (legacy === 'atMost') st.pending.question.strictUnits = 'atMost';
        if (legacy !== 'new') delete st.pending.steps[st.pending.index].strict;
        const token = 'reinforce-' + foeSide + '-0', sent = [];
        const game = Object.assign(Object.create(FS_GAME.prototype), {
            state: FS_RULES.view(st, foe), effectPick: [], effectDie: null, refresh: nothing,
            net: { cmd: cmd => { sent.push(cmd); const r = FS_RULES.apply(st, foe, cmd); if (!r.ok) throw new Error(r.error); } },
        });
        const draw = () => { const panel = { actions: [], title: '', text: '', status: '' }; game.panelQuestion(game.state, panel); return panel; };
        let panel = draw();
        if (panel.actions.find(a => a.kind === 'primary')?.enabled !== false) return 'пустой выбор можно подтвердить';
        const tokenPick = panel.actions.find(a => a.kind === 'pick' && /Подкрепление/.test(a.label));
        if (!tokenPick) return 'жетон отсутствует в списке';
        tokenPick.onClick();
        panel = draw();
        const confirm = panel.actions.find(a => a.kind === 'primary');
        if (!confirm?.enabled) return 'выбранный жетон нельзя подтвердить';
        confirm.onClick();
        if (JSON.stringify(sent[0]?.answer) !== JSON.stringify({ units: [token] })) return 'отправлена не та цель';
        const slots = ctx.CombatTokens.of(st.combat);
        if (op === 'route' ? !slots.flipped(foeSide).includes(0) : slots.alive(foeSide, 0)) return 'выбранный жетон не изменён';
    }
    return true;
});

screen('necron-resurrect-choice', '«Сфера воскрешения»: кнопки согласия и отказа для модели и жетона без платы кубиком', () => {
    for (const necron of [0, 1]) for (const accept of [false, true]) for (const piece of ['model', 'token'])
        for (const lethal of [false, true]) {
        if (piece === 'model' && lethal) continue;
        const factions = necron === 0 ? ['некроны', 'космодесант'] : ['космодесант', 'некроны'];
        let st = FS_RULES.newBattleTest({ seed: 17,
            players: factions.map((faction, seat) => ({ faction, name: 'Игрок ' + seat, id: 'p' + seat })),
            units: { [necron === 0 ? 'воины' : 'скауты']: 3 },
            foeUnits: { [necron === 1 ? 'воины' : 'скауты']: 3 } });
        const apply = (seat, cmd) => {
            const res = FS_RULES.apply(st, seat, cmd);
            if (!res.ok) throw new Error(res.error || 'команда отклонена');
        };
        FS_RULES.keepEventScheme(st, necron, ctx.FS_DATA.events.find(c => c.faction === 'некроны' && c.name === 'Сфера воскрешения'));
        if (piece === 'token') st.players[necron].assets.reinforcement = 1;
        for (const seat of [0, 1]) apply(seat, { type: 'combat', action: 'reinforce',
            count: piece === 'token' && seat === necron ? 1 : 0 });
        const side = necron === 0 ? 'attacker' : 'defender';
        st.combat.step = 'damage-' + side;
        st.combat.dice[side] = []; st.combat.dice[necron === 0 ? 'defender' : 'attacker'] = Array(lethal ? 3 : 1).fill('att');
        const unit = st.units.find(u => u.seat === necron);
        const target = piece === 'token' ? 'reinforce-' + side + '-0' : unit.id;
        const supply = st.players[necron].supply.units['воины'], assets = st.players[necron].assets.reinforcement;
        apply(necron, { type: 'combat', action: 'damage', targets: [target] });
        if (st.pending?.question?.op !== 'resurrectOffer') return 'нет настоящего вопроса плана';
        st = JSON.parse(JSON.stringify(st));
        const sent = [], game = Object.assign(Object.create(FS_GAME.prototype), {
            state: FS_RULES.view(st, necron), effectPick: [], effectDie: null, refresh: nothing,
            net: { cmd: cmd => { sent.push(cmd); apply(necron, cmd); } },
        });
        const panel = { actions: [], title: '', text: '', status: '' };
        game.panelQuestion(game.state, panel);
        if (panel.actions.some(a => /кубик/i.test(a.label) || a.icon === 'cube.morale')) return 'панель требует несуществующую плату кубиком';
        const choice = panel.actions.find(a => accept ? /сбросить план/i.test(a.label) && !/не сбросить/i.test(a.label)
            : /не сбросить план/i.test(a.label));
        if (!choice) return 'нет отдельной кнопки согласия или отказа';
        choice.onClick();
        if (sent.length !== 1 || JSON.stringify(sent[0].answer) !== JSON.stringify(accept ? { yes: true } : { no: true })) return 'отправлен неверный ответ';
        if (st.players[necron].schemes.length !== (accept ? 0 : 1)) return 'план сброшен вопреки решению';
        if (piece === 'model' && st.units.find(u => u.id === unit.id)?.routed !== !accept) return 'отряд не соответствует решению';
        if (piece === 'token') {
            const token = ctx.CombatTokens.of(st.combat);
            if (token.alive(side, 0) !== (accept || !lethal) || token.flipped(side).includes(0) !== (!accept && !lethal))
                return 'жетон не соответствует решению';
            if (st.players[necron].supply.units['воины'] !== supply || st.players[necron].assets.reinforcement !== assets)
                return 'для жетона создана модель или выдан ресурс';
        }
        if (st.pending) return 'бой не продолжился';
    }
    return true;
});

screen('tau-evasion-fallen', '«Уклонение»: уничтоженные модель и подкрепление видны в списке и возвращаются через панель', () => {
    for (const accept of [false, true]) {
        let st = FS_RULES.newBattleTest({ seed: 13, players: [
            { faction: 'империя-тау', name: 'Тау', id: 'p0' },
            { faction: 'некроны', name: 'Некроны', id: 'p1' },
        ], units: { 'воины-огня': 3 }, foeUnits: { 'воины': 3 } });
        const apply = (seat, cmd) => {
            const res = FS_RULES.apply(st, seat, cmd);
            if (!res.ok) throw new Error(res.error || 'команда отклонена');
        };
        apply(0, { type: 'combat', action: 'reinforce', count: 1 });
        apply(1, { type: 'combat', action: 'reinforce', count: 0 });
        ctx.CombatPlans.of(st.combat).addRestoreFallen(0, 0);
        st.combat.step = 'damage-attacker';
        st.combat.dice.attacker = []; st.combat.dice.defender = ['att', 'att'];
        const unit = st.units.find(u => u.seat === 0), token = 'reinforce-attacker-0';
        const supply = st.players[0].supply.units['воины-огня'];
        apply(0, { type: 'combat', action: 'damage', targets: [unit.id, token] });
        if (st.pending?.question?.op !== 'restoreFallenOffer') return 'нет настоящего вопроса после урона';
        st = JSON.parse(JSON.stringify(st));
        const sent = [], game = Object.assign(Object.create(FS_GAME.prototype), {
            state: FS_RULES.view(st, 0), effectPick: [], effectDie: null, refresh: nothing,
            net: { cmd: cmd => { sent.push(cmd); apply(0, cmd); } },
        });
        const render = () => {
            const panel = { actions: [], title: '', text: '', status: '' };
            game.panelQuestion(game.state, panel);
            return panel;
        };
        let panel = render();
        const choices = panel.actions.filter(a => a.kind === 'pick');
        if (choices.length !== 2) return 'уничтоженные модель и жетон не показаны в списке: ' + choices.map(a => a.label).join(', ');
        if (!choices.some(a => /Воин/i.test(a.label) && !/подкреплен/i.test(a.label))) return 'нет названия уничтоженной модели';
        if (!choices.some(a => /подкреплен/i.test(a.label))) return 'нет названия уничтоженного подкрепления';
        if (accept) for (const choice of choices) choice.onClick();
        panel = render();
        if (panel.actions.filter(a => a.kind === 'pick' && a.selected).length !== (accept ? 2 : 0)) return 'выбор не сохранился при перерисовке';
        panel.actions.find(a => a.kind === 'primary').onClick();
        if (sent.length !== 1 || JSON.stringify(sent[0].answer.units) !== JSON.stringify(accept ? [unit.id, token] : [])) return 'панель отправила другой ответ';
        if (st.pending) return 'ответ не продолжил бой';
        if (st.players[0].supply.units['воины-огня'] !== supply + (accept ? 0 : 1)) return 'запас модели после ответа неверен';
        if (ctx.CombatTokens.of(st.combat).units('attacker').alive !== (accept ? 1 : 0)) return 'жетон не вернулся или вернулся при отказе';
    }
    return true;
});

screen('tau-reinforce-ban', 'запрещённая сторона видит причину и автоматически проходит свой шаг без жетонов', () => {
    for (const side of ['attacker', 'defender']) {
        const st = FS_RULES.newBattleTest({ seed: 19, players: [
            { faction: 'империя-тау', name: 'Тау', id: 'p0' },
            { faction: 'некроны', name: 'Некроны', id: 'p1' },
        ], units: { 'воины-огня': 2 }, foeUnits: { 'воины': 2 } });
        const seat = side === 'attacker' ? 0 : 1;
        st.combat.step = 'reinforce-' + side;
        ctx.CombatBans.of(st.combat).forbidReinforce(seat, 'preparation');
        const sent = [], timers = [];
        const game = Object.assign(Object.create(FS_GAME.prototype), { state: FS_RULES.view(st, seat),
            mode: 'idle', hand: [], reinforcePick: 0, autoReinforced: null,
            net: { cmd: cmd => { sent.push(cmd); return FS_RULES.apply(st, seat, cmd); } } });
        const oldTimer = ctx.setTimeout;
        try {
            ctx.setTimeout = fn => { timers.push(fn); };
            const panel = { actions: [], status: '' };
            game.panelCombat(game.state, panel);
            game.panelCombat(game.state, { actions: [], status: '' });
            if (!/запрещ/i.test(panel.text)) return 'нет понятной причины запрета';
            if (panel.counter || panel.actions.some(a => /Начать бой/.test(a.label))) return 'запрещённой стороне предлагаются жетоны';
            if (timers.length !== 1) return 'автопропуск послан несколько раз';
            timers[0]();
            if (sent.length !== 1 || sent[0].count !== 0) return 'автопропуск не отправил ноль';
            if (st.players[seat].assets.reinforcement !== 2) return 'автопропуск потратил жетоны';
        } finally { ctx.setTimeout = oldTimer; }
    }
    return true;
});

screen('team-trim-1', 'вместимость на команду (2×2): лишнее выбирают оба союзника — у обоих панель с отрядами команды, чужому — ожидание с двумя именами', () => {
    const four = ['эльдары', 'орки', 'некроны', 'тираниды'].map((faction, i) => ({ faction, name: 'И' + i, id: 'p' + i }));
    const st = FS_RULES.newReadyGame({ seed: 'team-trim', players: four, teams: [0, 1, 0, 1] });
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    for (const x of st.systems) x.tokens = [];
    st.phase = 'operations'; st.turn = 0; st.order = null;
    const sys = st.systems.find(x => x.areas.some(a => a.world));
    const pos = sys.areas.find(a => a.world).pos;
    const cap = FS_RULES.capacity(st, sys.id, pos);
    const ground = seat => FS_RULES.addUnit(st, seat, FS_CATALOG_SCREENS.units(st.players[seat].faction).find(u => u.type === 'ground').id, sys.id, pos);
    const mine = [];
    for (let i = 0; i < cap; i++) mine.push(ground(0));
    const mate = ground(2);
    FS_RULES.trimArea(st, 0, sys.id, pos);
    const entry = FS_RULES.trimQueue(st).entries()[0];
    if (!entry || JSON.stringify(entry.seats) !== '[0,2]') return 'лишнее не отдано обоим союзникам: ' + JSON.stringify(entry);
    const sent = [];
    const client = seat => {
        const game = Object.create(FS_GAME.prototype);
        Object.assign(game, {
            state: FS_RULES.view(st, seat), view: { highlights: [], selection: [], selectionRings: [] },
            app: { camera: { azimuth: 0 } }, mode: 'idle', pending: null, orderKey: '',
            hand: [], trimPick: [], effectPick: [], effectDie: null, pendingQuestionRef: null,
            questionMarkersActive: false, reinforceStep: null, status: '', warn: '',
            ringAreas: nothing, refreshPlaque: nothing, updateQuestionMarkers: nothing,
            net: { cmd: cmd => { sent.push(cmd); return FS_RULES.apply(st, seat, cmd); } },
        });
        return game;
    };
    const oldUpdate = FSUI.update;
    let panel = null;
    FSUI.update = (state, next) => { panel = next; };
    try {
        // Союзник, который лишнего не делал, видит ту же панель: отряды команды, а не только свои.
        const ally = client(2);
        ally.refresh();
        if (panel.title !== 'Сверх вместимости' || panel.panelClass !== 'is-trim') return 'у союзника нет панели переполнения: ' + panel.title;
        const chips = panel.actions.filter(a => a.kind === 'chip').map(a => a.label);
        if (!chips.some(l => /· И0$/.test(l))) return 'в панели нет отрядов союзника, названных по имени: ' + chips.join(' | ');
        if (!chips.some(l => !/·/.test(l))) return 'в панели нет собственных отрядов: ' + chips.join(' | ');
        if (!/общая на команду/.test(panel.text)) return 'панель не говорит, что вместимость общая: ' + panel.text;
        // Клик по отряду союзника отмечает его: убрать можно любой отряд команды.
        ally.clickTrim({ fs: 'unit', unit: mine[0].id });
        if (ally.trimPick.length !== 1 || ally.trimPick[0] !== mine[0].id) return 'клик по отряду союзника не отметил его: ' + ally.status;
        // Чужой отряд не выбрать.
        const foeUnit = FS_RULES.addUnit(st, 1, FS_CATALOG_SCREENS.units(st.players[1].faction).find(u => u.type === 'ground').id, sys.id, pos);
        ally.state = FS_RULES.view(st, 2);
        ally.trimPick = [];
        ally.clickTrim({ fs: 'unit', unit: foeUnit.id });
        if (ally.trimPick.length) return 'клик по отряду противника отметил его';
        st.units = st.units.filter(u => u.id !== foeUnit.id);
        ally.state = FS_RULES.view(st, 2);
        // Подтверждение уходит от имени союзника — и отряд хозяина приказа уходит в запас.
        ally.trimPick = [mine[0].id];
        ally.refresh();
        panel.actions.find(a => a.kind === 'primary').onClick();
        if (JSON.stringify(sent) !== JSON.stringify([{ type: 'trimUnit', system: sys.id, pos, unit: mine[0].id }])) return 'подтверждение отправило не то: ' + JSON.stringify(sent);
        if (FS_RULES.trimQueue(st).any() || st.units.some(u => u.id === mine[0].id)) return 'отряд хозяина приказа не ушёл по выбору союзника';
        // Противнику в ожидании названы оба, кто выбирает.
        st.units.push(...[]);
        for (let i = 0; i < 2; i++) ground(0);
        FS_RULES.trimArea(st, 0, sys.id, pos);
        st.orderTrimPending = true;
        const foe = client(1);
        foe.refresh();
        delete st.orderTrimPending;
        if (!/Ожидаем, пока И0 или И2 выберет/.test(panel.text) || panel.actions.length) return 'противнику не названы оба, кого ждёт игра: ' + panel.text;
        return true;
    } finally {
        FSUI.update = oldUpdate;
    }
});

screen('team-strike-1', 'орбитальный удар по союзникам-противникам (2×2): назначающий видит отряды и бастион обоих, клик по отряду союзника уходит командой, чужой отряд не берётся', () => {
    const four = ['эльдары', 'орки', 'некроны', 'тираниды'].map((faction, i) => ({ faction, name: 'И' + i, id: 'p' + i }));
    const st = FS_RULES.newReadyGame({ seed: 'team-strike', players: four, teams: [0, 1, 0, 1] });
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    for (const x of st.systems) x.tokens = [];
    st.phase = 'operations'; st.turn = 0; st.firstPlayer = 0;
    const sys = st.systems.find(x => x.areas.some(a => a.world));
    const pos = sys.areas.find(a => a.world).pos;
    const groundId = seat => FS_CATALOG_SCREENS.units(st.players[seat].faction).find(u => u.type === 'ground').id;
    const own = FS_RULES.addUnit(st, 1, groundId(1), sys.id, pos);
    const mate = FS_RULES.addUnit(st, 3, groundId(3), sys.id, pos);
    FS_RULES.addStructure(st, 3, 'bastion', sys.id, pos);
    const bastion = st.structures.find(x => x.type === 'bastion');
    // The striker's own unit stands on the world too: it is not a victim and the panel must not take it.
    const raider = FS_RULES.addUnit(st, 0, groundId(0), sys.id, pos);
    st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'strike' };
    const target = { system: sys.id, pos };
    const victims = st.units.filter(u => u.seat !== 0 && u.area === pos).concat([bastion]);
    const defender = FS_RULES.strikeDefender(st, 0, target, victims);
    FS_RULES.finishStrike(st, 0, target, 3, victims, defender);
    if (st.strike.seat !== 1) return 'удар не ждёт места 1: ' + JSON.stringify(st.strike);
    const sent = [];
    const look = (seat, dry = true) => {
        const game = Object.assign(Object.create(FS_GAME.prototype), { state: FS_RULES.view(st, seat), mode: 'idle', hand: [], status: '', warn: '',
            ringAreas: nothing, refresh: nothing, net: { cmd: cmd => { sent.push(cmd); return dry ? { ok: true } : FS_RULES.apply(st, seat, cmd); } } });
        const panel = { actions: [], status: '', text: '' };
        game.panelStrikeDamage(game.state, panel);
        return { game, panel };
    };
    // Назначающий (место 1) видит и свой отряд, и отряд с бастионом союзника.
    const v = look(1);
    const labels = v.panel.actions.map(a => a.label);
    const unitName = seat => FS_RULES.unitOf(st, st.units.find(u => u.seat === seat && u.area === pos)).name;
    if (!labels.includes(unitName(1)) || !labels.includes(unitName(3))) return 'в панели удара нет отрядов обоих союзников: ' + labels.join(' | ');
    if (!labels.includes('Бастион')) return 'в панели удара нет бастиона союзника: ' + labels.join(' | ');
    if (!/Союзники на этом мире — одна сторона/.test(v.panel.text)) return 'панель не говорит, что союзники — одна сторона: ' + v.panel.text;
    // Клик по отряду союзника уходит командой; по бастиону — тоже.
    v.game.clickStrikeDamage({ fs: 'unit', unit: mate.id });
    v.game.clickStrikeDamage({ fs: 'structure', structure: bastion.id });
    if (JSON.stringify(sent) !== JSON.stringify([{ type: 'strikeDamage', unit: mate.id }, { type: 'strikeDamage', structure: bastion.id }])) return 'клики по союзнику отправили не то: ' + JSON.stringify(sent);
    // Отряд противника в удар не берётся: команда не уходит, игроку сказано почему.
    sent.length = 0;
    v.game.clickStrikeDamage({ fs: 'unit', unit: raider.id });
    if (sent.length || !/Удар принимают только свои/.test(v.game.status)) return 'клик по чужому отряду ушёл командой или без пояснения: ' + JSON.stringify(sent) + ' / ' + v.game.status;
    // Панель удара открывается только назначающему: союзник по стороне ждёт, а противник — тем более.
    const waiting = seat => vm.runInContext('StrikeDamage', ctx).of(FS_RULES.view(st, seat)).waiting(seat);
    if (JSON.stringify([0, 1, 2, 3].map(waiting)) !== '[false,true,false,false]') return 'панель удара открыта не одному месту 1: ' + [0, 1, 2, 3].map(waiting);
    return true;
});

screen('deploy-no-factory-ui', 'приказ развёртывания прямо говорит, что без фабрики или её аналога нельзя производить войска', () => {
    const st = party('deploy-no-factory');
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    for (const sys of st.systems) sys.tokens = [];
    const sys = st.systems[0];
    st.phase = 'operations'; st.turn = 0;
    st.order = { seat: 0, order: 'deploy', system: sys.id, pos: null, phase: 'deploy' };
    const view = FS_RULES.view(st, 0);
    const game = Object.assign(Object.create(FS_GAME.prototype), {
        state: view, mode: 'idle', pending: null, status: '', warn: '', deployOpts: null,
        refresh: nothing, highlightPlace: nothing, net: { cmd: nothing },
    });
    const panel = { title: '', text: '', status: '', actions: [], mode: 'idle' };
    game.panelDeploy(view, panel);
    const expected = 'В этой области нет фабрики или её фракционного аналога, войска в ней производить нельзя.';
    if (panel.text !== expected) return 'пояснение об отсутствии фабрики не показано: ' + panel.text;
    if (panel.actions.some(action => action.kind === 'pick' && ['mark.ground', 'mark.ship'].includes(action.icon))) return 'кнопки производства войск доступны без фабрики';
    return true;
});

screen('coal-deploy-1', 'панель развёртывания «Коалиции»: город личный за 3 и общий за 6 (на всю команду), одна постройка на команду — после покупки союзника кнопки постройки закрыты у обоих; в «2×2» общего города нет', () => {
    const four = ['имперская-гвардия', 'орки', 'имперская-гвардия', 'эльдары'].map((faction, i) => ({ faction, name: 'И' + i, id: 'p' + i }));
    const build = (coalition, seed) => {
        const st = FS_RULES.newReadyGame({ seed, players: four, teams: [0, 1, 0, 1], coalition: coalition ? { map: 1 } : undefined });
        st.units = []; st.structures = []; st.objectives = []; st.storms = [];
        for (const x of st.systems) x.tokens = [];
        const sys = st.systems[0];
        const pos = sys.areas.find(a => a.world).pos;
        FS_RULES.addUnit(st, 0, FS_CATALOG_SCREENS.units(st.players[0].faction).find(u => u.type === 'ground').id, sys.id, pos);
        FS_RULES.player(st, 0).setMateriel(14);
        st.phase = 'operations'; st.turn = 0; st.order = null;
        sys.tokens.push({ seat: 0, order: 'deploy', faceUp: false });
        const res = FS_RULES.apply(st, 0, { type: 'resolveOrder', system: sys.id });
        if (!res.ok) throw new Error('приказ не раскрыт: ' + res.error);
        FS_RULES.apply(st, 0, { type: 'deployStructures' });
        return { st, sys, pos };
    };
    const sent = [];
    const look = (g, seat) => {
        // The world under the pointer: the real click handler reads it from the scene.
        const scene = { pointerX: 0, pointerY: 0, pick: () => ({ hit: true, pickedPoint: null, pickedMesh: { metadata: { fs: 'area', system: g.sys.id, pos: g.pos } } }) };
        const game = Object.assign(Object.create(FS_GAME.prototype), { state: FS_RULES.view(g.st, seat), mode: 'idle', hand: [], status: '', warn: '',
            deployOpts: null, deployOverflow: null, pending: null, highlightPlace: nothing, refresh: nothing,
            view: { scene }, pickable: () => true,
            net: { cmd: cmd => { sent.push(cmd); return FS_RULES.apply(g.st, seat, cmd); } } });
        const panel = { actions: [], tokens: [], status: '', text: '' };
        game.panelDeploy(game.state, panel);
        const picks = panel.actions.filter(a => a.kind === 'pick');
        return { game, panel, picks, byLabel: label => picks.find(a => a.label === label) };
    };
    const g = build(true, 'coal-deploy');
    // Приказ раскрыл место 0: оба видят четыре постройки — город личный, общий город, фабрику, бастион.
    for (const seat of [0, 2]) {
        const v = look(g, seat);
        const labels = v.picks.map(a => a.label);
        if (labels.join('|') !== 'город|общий город|фабрика|бастион') return 'у места ' + seat + ' кнопки построек: ' + labels.join('|');
        const city = v.byLabel('город'), shared = v.byLabel('общий город');
        if (!/^3 материи/.test(city.hint) || /команду/.test(city.hint)) return 'подпись личного города: ' + city.hint;
        if (!/^6 материи · на всю команду/.test(shared.hint)) return 'подпись общего города: ' + shared.hint;
        if (!city.enabled || !shared.enabled) return 'у места ' + seat + ' кнопки города закрыты при 14 материи';
        if (!/одна на всю команду/.test(v.panel.text)) return 'панель не говорит, что постройка одна на команду: ' + v.panel.text;
    }
    // Клик по «Общему городу» и по миру уходит командой с признаком общего города; по «Городу» — без него.
    const mate = look(g, 2);
    mate.byLabel('общий город').onClick();
    if (!mate.game.pending || mate.game.pending.structure !== 'city' || mate.game.pending.shared !== true) return 'выбор общего города не запомнен: ' + JSON.stringify(mate.game.pending);
    // Выбранная кнопка подсвечена — именно та, а не личный город рядом.
    const marked = { panel: { actions: [], tokens: [] } };
    mate.game.panelDeploy(mate.game.state, marked.panel);
    const lit = marked.panel.actions.filter(a => a.kind === 'pick' && a.selected).map(a => a.label).join('|');
    if (lit !== 'общий город') return 'подсвечены кнопки: ' + lit;
    sent.length = 0;
    mate.game.onClick();
    if (!sent.length || sent[0].type !== 'buyStructure' || sent[0].shared !== true) return 'клик по миру не несёт признак общего города: ' + JSON.stringify(sent);
    // A shared Coalition city is team-owned in the canonical state: `team` is
    // present and the placing seat is deliberately absent. The purchase record
    // still proves that the ally, not the order owner, paid for it.
    const sharedCity = g.st.structures.find(x => x.type === 'city' && x.shared === true);
    if (!sharedCity || sharedCity.team !== 0 || !g.st.order.purchases.some(p => p.id === sharedCity.id && p.seat === 2)) {
        return 'общий город не построен союзником владельца приказа';
    }
    // Постройка команды куплена: у обоих игроков все кнопки построек закрыты.
    for (const seat of [0, 2]) {
        const v = look(g, seat);
        if (v.picks.some(a => a.enabled)) return 'после покупки у места ' + seat + ' открыты кнопки построек: ' + v.picks.filter(a => a.enabled).map(a => a.label).join('|');
    }
    // Личный город уходит командой без признака общего.
    const solo = build(true, 'coal-deploy-solo');
    const one = look(solo, 0);
    one.byLabel('город').onClick();
    sent.length = 0;
    one.game.onClick();
    if (!sent.length || sent[0].shared !== false) return 'личный город ушёл с признаком общего: ' + JSON.stringify(sent);
    if (solo.st.structures.some(x => x.shared)) return 'личный город записан как общий';
    // Не хватает на общий город — закрыта только его кнопка: личный город за 3 ещё доступен.
    const poor = build(true, 'coal-deploy-poor');
    FS_RULES.player(poor.st, 0).setMateriel(5);
    const lean = look(poor, 0);
    if (!lean.byLabel('город').enabled || lean.byLabel('общий город').enabled) return 'при 5 материи: город открыт ' + lean.byLabel('город').enabled + ', общий город открыт ' + lean.byLabel('общий город').enabled;
    // «2×2»: общего города нет, остальное как было.
    const plain = build(false, 'team-deploy');
    const classic = look(plain, 0);
    if (classic.picks.map(a => a.label).join('|') !== 'город|фабрика|бастион') return 'в «2×2» кнопки построек: ' + classic.picks.map(a => a.label).join('|');
    if (/одна на всю команду/.test(classic.panel.text)) return 'в «2×2» панель говорит о постройке на команду: ' + classic.panel.text;
    return true;
});

screen('team-fight-1', 'союзники на одной стороне боя (2×2): оба защитника видят выбор бойца, нажавший первым ведёт бой, его союзник смотрит и карт не кладёт', () => {
    const four = ['эльдары', 'орки', 'некроны', 'тираниды'].map((faction, i) => ({ faction, name: 'И' + i, id: 'p' + i }));
    const st = FS_RULES.newReadyGame({ seed: 'team-fight', players: four, teams: [0, 1, 0, 1] });
    // Пустой мир: ставим туда нападающего (место 0) и двух защитников (места 1 и 3).
    const sys = st.systems.find(x => x.areas.some(a => a.world && !st.units.some(u => u.system === x.id && u.area === a.pos)
        && !st.structures.some(q => q.system === x.id && q.area === a.pos)));
    const pos = sys.areas.find(a => a.world && !st.units.some(u => u.system === sys.id && u.area === a.pos)
        && !st.structures.some(q => q.system === sys.id && q.area === a.pos)).pos;
    const ground = seat => FS_RULES.addUnit(st, seat, FS_CATALOG_SCREENS.units(st.players[seat].faction).find(u => u.type === 'ground').id, sys.id, pos);
    ground(0); ground(1); ground(3);
    st.phase = 'operations'; st.turn = 0;
    st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'combat' };
    FS_RULES.startCombat(st, 0, 1, sys.id, pos);
    if (st.combat.step !== 'pick-fighter') return 'бой не ждёт выбора бойца: ' + st.combat.step;
    const sent = [];
    // `dry`: the click is only recorded, the battle stays at the choice of the fighter.
    const look = (seat, dry = false) => {
        const game = Object.assign(Object.create(FS_GAME.prototype), { state: FS_RULES.view(st, seat), mode: 'idle', hand: [],
            reinforcePick: 0, autoReinforced: null, net: { cmd: cmd => { sent.push(cmd); return dry ? { ok: true } : FS_RULES.apply(st, seat, cmd); } } });
        const panel = { actions: [], status: '' };
        game.panelCombat(game.state, panel);
        return { panel, game };
    };
    // Оба защитника видят выбор: «самому» и «пусть ведёт союзник».
    for (const seat of [1, 3]) {
        const v = look(seat);
        const labels = v.panel.actions.map(a => a.label);
        if (!labels.some(l => /Вести бой самому/.test(l)) || !labels.some(l => /Пусть ведёт И[13]/.test(l))) return 'у места ' + seat + ' нет выбора бойца: ' + labels.join(' | ');
        if (v.game.hand.some(card => card.playable)) return 'до выбора бойца карту положить можно (место ' + seat + ')';
    }
    // Нападающему выбирать нечего: у него один игрок.
    const foe = look(0);
    if (foe.panel.actions.length) return 'у нападающего есть кнопки выбора бойца: ' + foe.panel.actions.map(a => a.label).join(' | ');
    if (!/другой стороне|ждём|выбирают/i.test(foe.panel.text || '')) return 'нападающему не сказано, чего ждёт бой: ' + foe.panel.text;
    // «Пусть ведёт И1» отправляет выбор союзника, а не свой.
    look(3, true).panel.actions.find(a => /Пусть ведёт И1/.test(a.label)).onClick();
    if (JSON.stringify(sent) !== JSON.stringify([{ type: 'combat', action: 'fighter', side: 'defender', seat: 1 }])) return 'кнопка «Пусть ведёт» отправила не то: ' + JSON.stringify(sent);
    sent.length = 0;
    // Место 3 нажало первым: «Вести бой самому» отправляет его собственный выбор.
    const first = look(3);
    first.panel.actions.find(a => /Вести бой самому/.test(a.label)).onClick();
    if (JSON.stringify(sent) !== JSON.stringify([{ type: 'combat', action: 'fighter', side: 'defender', seat: 3 }])) return 'кнопка отправила не то: ' + JSON.stringify(sent);
    if (st.combat.defender !== 3 || st.combat.step === 'pick-fighter') return 'выбор бойца не принят';
    // Дальше карты кладёт только боец; союзник смотрит и это видит.
    for (const seat of [0, 3]) FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 });
    FS_RULES.apply(st, 3, { type: 'combat', action: 'reinforce', count: 0 });
    const fighter = look(3), mate = look(1);
    if (!fighter.game.hand.some(card => card.playable)) return 'боец не может положить карту: ' + st.combat.step;
    if (mate.game.hand.some(card => card.playable)) return 'союзник бойца может положить карту';
    if (mate.game.canPlayCard(mate.game.state) || !fighter.game.canPlayCard(fighter.game.state)) return 'canPlayCard: карту может положить не только боец';
    // Даже если бы рука стороны была видна союзнику, карту кладёт только боец: правило стоит в canPlayCard, а не в том, что рука скрыта.
    const open = FS_RULES.view(st, 1);
    open.combat.cards.defender.hand = st.combat.cards.defender.hand.slice();
    if (!open.combat.cards.defender.hand.length) return 'в пробе рука стороны пуста';
    if (mate.game.canPlayCard(open)) return 'canPlayCard: при видимой руке карту положит союзник бойца';
    if (!/союзник/i.test(mate.panel.text || '')) return 'союзнику не сказано, что бой ведёт союзник: ' + mate.panel.text;
    const names = fighter.panel.battle.sides.find(x => x.side === 'defender').name;
    if (names !== 'И3 + И1' && names !== 'И1 + И3') return 'сторона защитников в счёте боя названа не двумя именами: ' + names;
    return true;
});

screen('order-pick-switch-1', 'выбор жетона приказа не заперт первым вопросом: второй свой жетон выбирается сразу', () => {
    const st = FS_RULES.newReadyGame({ seed: 'order-switch', players: [
        { faction: 'имперская-гвардия', name: 'Гвардия', id: 'p0' },
        { faction: 'орки', name: 'Орки', id: 'p1' },
    ] });
    const orders = ['advance', 'deploy', 'dominate', 'strategize'];
    for (let i = 0; i < 20 && st.phase === 'planning'; i++) {
        const seat = st.turn;
        const sys = st.systems.find(x => FS_RULES.canPlaceOrder(st, seat, x.id));
        const order = orders.find(o => FS_RULES.orderLeft(st, seat, o) > 0);
        if (!sys || !order) break;
        const res = FS_RULES.apply(st, seat, { type: 'placeOrder', system: sys.id, order });
        if (!res.ok) return 'подготовка приказов: ' + res.error;
    }
    if (st.phase !== 'operations') return 'не дошли до фазы операций: ' + st.phase;
    st.turn = 0;
    // Два своих жетона в разных системах: второй должен выбираться, пока на
    // первом ещё висит табличка «вскрыть или в колоду».
    const first = st.systems[0], second = st.systems[1];
    first.tokens.push({ seat: 0, order: 'advance', faceUp: false });
    second.tokens.push({ seat: 0, order: 'deploy', faceUp: false });
    const view = FS_RULES.view(st, 0);
    const picks = [];
    const game = Object.assign(Object.create(FS_GAME.prototype), {
        state: view, mode: 'order', pending: { system: first.id }, status: '', hand: [],
        app: {}, view: { scene: { pick: () => ({ hit: true, pickedMesh: { metadata: { fs: 'area', system: second.id } }, pickedPoint: null }) }, metrics: {} },
        net: { cmd: cmd => { picks.push(cmd); return true; } },
        pickable: () => true,
        areaTarget: () => ({ system: second.id, pos: 'TL' }),
        refresh: () => undefined,
    });
    game.onClick(20, 20);
    if (!game.pending || game.pending.system !== second.id) return 'второй жетон не выбран: ' + JSON.stringify(game.pending);
    if (picks.length) return 'щелчок по второму жетону отправил приказ вместо выбора';
    if (game.mode !== 'order') return 'режим выбора приказа сброшен: ' + game.mode;
    return true;
});

screen('combat-simul-ui-1', 'выбор карты одновременный: защитнику карты доступны уже на шаге атакующего, положивший карту ждёт и видит это на панели', () => {
    const st = FS_RULES.newBattleTest({ seed: 21, players: [
        { faction: 'имперская-гвардия', name: 'Гвардия', id: 'p0' },
        { faction: 'орки', name: 'Орки', id: 'p1' },
    ], units: { 'гвардейцы': 2 }, foeUnits: { 'бойзы': 2 } });
    for (const seat of [0, 1]) {
        const res = FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 });
        if (!res.ok) throw new Error(res.error);
    }
    if (st.combat.step !== 'choose-attacker') return 'шаг выбора карты не начался: ' + st.combat.step;
    const look = seat => {
        const game = Object.assign(Object.create(FS_GAME.prototype), { state: FS_RULES.view(st, seat), mode: 'idle', hand: [],
            reinforcePick: 0, autoReinforced: null, net: { cmd: () => ({ ok: false }) } });
        const panel = { actions: [], status: '' };
        game.panelCombat(game.state, panel);
        return { panel, hand: game.hand };
    };
    const defenderOf = panel => panel.battle.sides.find(x => x.side === 'defender');
    // Nobody has chosen yet: both hands are open, whichever side the step names.
    for (const seat of [0, 1]) {
        const v = look(seat);
        if (!v.hand.length || !v.hand.every(card => card.playable)) return 'до выбора карты рука места ' + seat + ' недоступна';
        if (!/одновременно/i.test(v.panel.text)) return 'не сказано, что выбирают одновременно (место ' + seat + '): ' + v.panel.text;
    }
    // The defender lays his card first — the attacker's step is still the current one.
    const res = FS_RULES.apply(st, 1, { type: 'combat', action: 'playCard', index: 0 });
    if (!res.ok) return 'защитник не смог положить карту первым: ' + res.error;
    const own = look(1), foe = look(0);
    if (own.hand.some(card => card.playable)) return 'положивший карту может выбрать вторую';
    if (!/лежит на столе/i.test(own.panel.text) || !/Гвардия/.test(own.panel.text)) return 'положивший не видит, что ждёт соперника: ' + own.panel.text;
    if (!foe.hand.length || !foe.hand.every(card => card.playable)) return 'атакующему рука недоступна после карты защитника';
    if (!/уже выбрал/i.test(foe.panel.text) || !/Орки/.test(foe.panel.text)) return 'атакующий не видит, что соперник выбрал: ' + foe.panel.text;
    if (!defenderOf(foe.panel).closed || !defenderOf(own.panel).closed) return 'на табло не видно закрытой карты защитника';
    return true;
});

screen('tau-montka-preview', "«Монт'ка»: экран требует первую цель и показывает потерянный избыток без лишних целей", () => {
    const st = FS_RULES.newBattleTest({ seed: 17, players: [
        { faction: 'империя-тау', name: 'Тау', id: 'p0' },
        { faction: 'некроны', name: 'Некроны', id: 'p1' },
    ], units: { 'воины-огня': 2 }, foeUnits: { 'воины': 2 } });
    for (const seat of [0, 1]) {
        const res = FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 });
        if (!res.ok) throw new Error(res.error);
    }
    const c = st.combat, [first, other] = st.units.filter(u => u.seat === 1);
    c.step = 'damage-defender'; c.dice.attacker = Array(6).fill('att'); c.dice.defender = [];
    const rules = ctx.CombatDamage.of(c);
    rules.addFirst('defender', first.id, c.round);
    rules.setExcess('defender', first.id, c.round);
    const sent = [];
    const game = Object.assign(Object.create(FS_GAME.prototype), { state: FS_RULES.view(st, 1),
        damageTargets: [other.id], mode: 'idle', hand: [], refresh: nothing,
        net: { cmd: cmd => { sent.push(cmd); return FS_RULES.apply(st, 1, cmd); } } });
    const render = () => { const panel = { actions: [], status: '' }; game.panelCombat(game.state, panel); return panel; };
    let panel = render();
    if (!/перв/i.test(panel.status)) return 'не объяснено, какую цель выбрать первой';
    if (panel.actions.find(a => a.kind === 'primary')?.enabled !== false) return 'можно подтвердить без обязательной цели';
    game.damageTargets.push(first.id);
    panel = render();
    const firstRow = panel.battle.damage.rows.find(row => row.id === first.id);
    const otherRow = panel.battle.damage.rows.find(row => row.id === other.id);
    if (!firstRow?.destroyed || otherRow?.take || otherRow?.destroyed) return 'предпросмотр обещает урон не той цели или двум целям';
    if (panel.battle.damage.left !== 0 || panel.battle.damage.discarded !== 3) return 'избыток не показан потерянным';
    if (!/потер/i.test(panel.status)) return 'потерянный избыток не объяснён';
    const confirm = panel.actions.find(a => a.kind === 'primary');
    if (!confirm?.enabled) return 'нельзя подтвердить после выбора обязательной цели';
    confirm.onClick();
    if (sent.length !== 1 || st.units.some(u => u.id === first.id) || !st.units.some(u => u.id === other.id))
        return 'фактический результат расходится с экраном';
    return true;
});

screen('tau-philosophy-multi', '«Философия войны»: на экране выбираются две пары или ни одной, затем каждая заменяется', () => {
    const players = [
        { faction: 'империя-тау', name: 'Тау', id: 'p0' },
        { faction: 'имперская-гвардия', name: 'Гвардия', id: 'p1' },
    ];
    const setup = () => {
        const st = FS_RULES.newReadyGame({ seed: 5, players });
        st.units = []; st.structures = []; st.storms = [];
        const sys = st.systems[0], pos = sys.areas.find(a => a.world).pos;
        FS_RULES.addUnit(st, 0, 'воины-огня', sys.id, pos);
        FS_RULES.addUnit(st, 1, 'гвардейцы', sys.id, pos);
        st.phase = 'operations'; st.turn = 0;
        st.order = { seat: 0, order: 'advance', system: sys.id, phase: 'combat' };
        const names = ['Стелс-команды', 'Команды следопытов', 'Тактическое отступление', 'Охотничьи стаи круутов', 'Перекрестный огонь'];
        st.players[0].decks.combat = names.flatMap(name => [name, name]);
        st.players[0].decks.upgradeCombat = ["Монт'ка", 'Кауйон'];
        FS_RULES.keepEventScheme(st, 0, ctx.FS_DATA.events.find(c => c.faction === 'империя-тау' && c.name === 'Философия войны'));
        FS_RULES.startCombat(st, 0, 1, sys.id, pos);
        const yes = FS_RULES.apply(st, 0, { type: 'effect', answer: { choice: 0 } });
        if (!yes.ok || st.pending?.question?.op !== 'swapCombatCards') throw new Error('нет выбора пар');
        return st;
    };
    for (const empty of [false, true]) {
        let st = setup(), sent = [];
        const game = Object.assign(Object.create(FS_GAME.prototype), { effectPick: [], effectDie: null, refresh: nothing,
            net: { cmd: cmd => { sent.push(cmd); const r = FS_RULES.apply(st, 0, cmd); if (!r.ok) throw new Error(r.error); } } });
        const render = () => {
            game.state = FS_RULES.view(st, 0);
            const panel = { actions: [], title: '', text: '', status: '', mode: 'idle' };
            game.panelQuestion(game.state, panel); FSUI.update(game.state, panel);
            return panel;
        };
        let panel = render();
        if (!empty) {
            for (const name of ['Стелс-команды', 'Команды следопытов']) {
                const button = nodesWithClass(FSUI.modernRoot, 'fs-card-choice').find(n => textsOf(n).includes(name));
                if (!button) return 'нет карточки «' + name + '»';
                button.click();
                if (sent.length) return 'первый клик отправил ответ вместо множественного выбора';
                panel = render();
                const selected = nodesWithClass(FSUI.modernRoot, 'fs-card-choice').find(n => textsOf(n).includes(name));
                if (selected.getAttribute('aria-pressed') !== 'true') return 'выбор пары не отмечен';
            }
        }
        const count = empty ? 0 : 2;
        const apply = nodesWithClass(FSUI.modernRoot, 'fs-primary').find(n => textsOf(n).some(t => t.includes('(' + count + '/')));
        if (!apply) return 'нет кнопки подтверждения ' + count + ' пар';
        apply.click();
        if (JSON.stringify(sent[0]?.answer?.cards) !== JSON.stringify(empty ? [] : ['Стелс-команды', 'Команды следопытов']))
            return 'кнопка отправила неверный список пар';
        if (empty) {
            if (st.pending || st.combat.cards.attacker.hand.length !== 5) return 'пустой выбор не продолжил раздачу';
            continue;
        }
        st = JSON.parse(JSON.stringify(st));
        for (const name of ["Монт'ка", 'Кауйон']) {
            panel = render();
            const button = nodesWithClass(FSUI.modernRoot, 'fs-card-choice').find(n => textsOf(n).includes(name));
            if (!button) return 'нет замены «' + name + '»';
            button.click();
        }
        const all = st.players[0].decks.combat.concat(st.combat.cards.attacker.hand);
        if (st.pending || all.filter(n => n === "Монт'ка" || n === 'Кауйон').length !== 4) return 'две замены не завершены';
    }
    return true;
});

// A won combat without preparation: the defender (seat 1) lost, stands routed in a world of the
// active system and has a friendly world next door to retreat to.
function immediateRetreat() {
    let st = party('immediate-retreat');
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    for (const s of st.systems) s.tokens = [];
    st.phase = 'operations'; st.turn = 0;
    let pair = null;
    for (const sys of st.systems) for (const area of sys.areas.filter(a => a.world)) {
        // Worlds next door: the more of them, the more rings the retreat has to light.
        const around = FS_RULES.areasAround(st, sys.id, area.pos).filter(a => {
            const other = FS_RULES.area(FS_RULES.system(st, a.system), a.pos);
            return other && other.world;
        });
        if (around.length && (!pair || (around.length > 1 && pair.around.length < 2))) pair = { sys, pos: area.pos, target: around[0], around };
    }
    if (!pair) throw new Error('для проверки нужны два соседних мира');
    const { sys, pos, target, around } = pair;
    FS_RULES.addUnit(st, 0, 'гвардейцы', sys.id, pos);
    const defender = FS_RULES.addUnit(st, 1, 'воины', sys.id, pos);
    defender.routed = true;
    // The defender holds every world next door: each of them is a friendly place to retreat to.
    for (const a of around) FS_RULES.addUnit(st, 1, 'воины', a.system, a.pos);
    FS_RULES.addStructure(st, 1, 'factory', sys.id, pos);
    st.systems[1].tokens.push({ seat: 1, order: 'deploy', faceUp: false });
    st.order = { seat: 0, order: 'advance', system: sys.id, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
    const started = FS_RULES.apply(st, 0, { type: 'endAdvance' });
    if (!started.ok || !st.combat || st.combat.step !== 'retreat') throw new Error('отступление не началось');
    st = JSON.parse(JSON.stringify(st));
    return { st, sys, pos, target, defender, around };
}

screen('combat-immediate-retreat', 'после победы без подготовки защитник видит выбор отступления и может его подтвердить', () => {
    const { st, target, defender } = immediateRetreat();
    const clients = [0, 1].map(seat => {
        const game = Object.create(FS_GAME.prototype);
        Object.assign(game, { state: FS_RULES.view(st, seat), hand: [], mode: 'idle',
            net: { cmd: cmd => FS_RULES.apply(st, seat, cmd) } });
        return game;
    });
    const waiting = { actions: [] };
    clients[0].panelCombat(clients[0].state, waiting);
    if (!/Проигравший отступает/.test(waiting.text) || waiting.actions.length) return 'победитель не ожидает защитника';
    const retreat = { actions: [] };
    clients[1].panelCombat(clients[1].state, retreat);
    const world = FS_RULES.area(FS_RULES.system(st, target.system), target.pos).world.name;
    const pick = retreat.actions.find(a => a.kind === 'pick' && a.label.endsWith(' — ' + world));
    if (!pick || clients[1].mode !== 'retreat') return 'защитнику не предложен дружественный мир';
    pick.onClick();
    const unit = st.units.find(u => u.id === defender.id);
    if (!unit || unit.system !== target.system || unit.area !== target.pos || !unit.routed) return 'кнопка не отвела отряд';
    if (st.combat || st.order || st.turn !== 1) return 'бой или приказ не закончился после отступления';
    return true;
});

screen('retreat-visual-1', 'отступление выбирается глазами: на доске кольцо на каждой области, куда можно отойти, в списке — название мира (не код сектора), кольца гаснут вместе с шагом', () => {
    const { st, target, around } = immediateRetreat();
    const legal = FS_RULES.retreatTargets(st, 1);
    if (!legal.length || !legal.some(a => a.system === target.system && a.pos === target.pos)) return 'для проверки нужен законный путь отступления';
    if (legal.length < 2) return 'для проверки нужны хотя бы две области отступления, а их ' + legal.length + ' (рядом миров: ' + around.length + ')';
    const rings = [];
    let cleared = 0;
    const saved = { highlight: FS_VIEW.highlight, clearHighlights: FS_VIEW.clearHighlights, discAt: FS_VIEW.discAt };
    try {
        // The stand-in board: a disc of an area lies where its name hashes to, so that a ring on
        // the wrong area can be told from a ring on the right one.
        FS_VIEW.discAt = (app, sys, pos) => ({ x: sys.row * 100 + sys.col, y: 5, z: ['TL', 'TR', 'BL', 'BR'].indexOf(pos) * 10 });
        FS_VIEW.highlight = (view, list) => { rings.length = 0; rings.push(...list); };
        FS_VIEW.clearHighlights = () => { cleared++; rings.length = 0; };
        const sent = [];
        const game = Object.assign(Object.create(FS_GAME.prototype), {
            state: FS_RULES.view(st, 1), hand: [], mode: 'idle', app: {}, view: { metrics: {}, highlights: [] },
            net: { cmd: cmd => { sent.push(cmd); return FS_RULES.apply(st, 1, cmd); } },
        });
        const panel = { actions: [], title: '', text: '', status: '' };
        game.panelCombat(game.state, panel);
        if (game.retreatMarked !== true) return 'шаг отступления не запомнил, что его кольца нужно гасить';
        // 1. A ring on each legal area, and only there.
        const where = a => { const sys = FS_RULES.system(st, a.system); return { x: sys.row * 100 + sys.col, y: 7, z: ['TL', 'TR', 'BL', 'BR'].indexOf(a.pos) * 10 }; };
        const want = JSON.stringify(legal.map(where).sort((p, q) => p.x - q.x || p.z - q.z));
        const got = JSON.stringify(rings.slice().sort((p, q) => p.x - q.x || p.z - q.z));
        if (got !== want) return 'кольца стоят не там, куда можно отступить: ждали ' + want + ', получили ' + got;
        // 2. The panel says so, and names worlds instead of sector codes.
        if (!/кольц/.test(panel.text)) return 'в тексте шага нет слова про кольца: «' + panel.text + '»';
        const picks = panel.actions.filter(a => a.kind === 'pick');
        if (picks.length !== legal.length) return 'в списке ' + picks.length + ' строк вместо ' + legal.length;
        for (const [i, a] of legal.entries()) {
            const sys = FS_RULES.system(st, a.system), area = FS_RULES.area(sys, a.pos);
            const caption = sys.tile + ' — ' + (area.world ? area.world.name : 'пустота');
            if (picks[i].label !== caption) return 'строка «' + picks[i].label + '» вместо «' + caption + '»';
            if (/ · (TL|TR|BL|BR)$/.test(picks[i].label)) return 'в строке остался код сектора: «' + picks[i].label + '»';
            if (!/Отступить сюда/.test(picks[i].hint || '')) return 'у строки нет подсказки «Отступить сюда»';
        }
        // 3. A friendly area says so (the target of this fixture is the defender's own world).
        const mine = picks[legal.findIndex(a => a.system === target.system && a.pos === target.pos)];
        if (!/ваша область/.test(mine.hint)) return 'своя область не названа своей: «' + mine.hint + '»';
        // 4. The board takes a click only on a ringed area.
        if (game.mode !== 'retreat') return 'режим отступления не включён';
        // 5. The rings go out with the step. Through the real refresh of the screen: the retreat
        // lights them, the next step of the same battle puts them out.
        {
            const live = Object.assign(Object.create(FS_GAME.prototype), {
                state: FS_RULES.view(st, 1), app: { camera: { azimuth: 0 } }, mode: 'idle', pending: null, orderKey: '',
                view: { metrics: {}, highlights: [], selection: [], selectionRings: [], scene: { pick: () => null } },
                hand: [], damageTargets: [], effectPick: [], effectDie: null, pendingQuestionRef: null,
                questionMarkersActive: false, reinforceStep: null, status: '', warn: '',
                refreshPlaque: nothing, updateQuestionMarkers: nothing, net: { cmd: () => { } },
            });
            // Isolate syncRetreatRings from the general not-your-turn guard:
            // otherwise that guard can hide a missing retreat-specific cleanup.
            live.canActNow = () => true;
            const oldUpdate = FSUI.update;
            FSUI.update = nothing;
            try {
                rings.length = 0;
                live.refresh();
                if (live.retreatMarked !== true) return 'refresh не запомнил кольца отступления';
                if (rings.length !== legal.length) return 'refresh в шаге отступления не зажёг кольца: ' + rings.length + ' из ' + legal.length;
                const later = JSON.parse(JSON.stringify(st));
                later.combat.step = 'damage-attacker';
                live.state = FS_RULES.view(later, 1);
                live.refresh();
                if (rings.length) return 'кольца отступления остались после смены шага боя';
            } finally { FSUI.update = oldUpdate; }
        }
        const gone = Object.assign({}, game.state, { combat: null });
        game.retreatMarked = true;
        game.syncRetreatRings(gone);
        if (!cleared || rings.length) return 'кольца отступления остались после конца боя';
        cleared = 0;
        game.syncRetreatRings(gone);
        if (cleared) return 'кольца гасятся и без отступления';
        // 6. The attacker, who has nothing to retreat from, gets no rings at all.
        rings.length = 0;
        const winner = Object.assign(Object.create(FS_GAME.prototype), {
            state: FS_RULES.view(st, 0), hand: [], mode: 'idle', app: {}, view: { metrics: {}, highlights: [] }, net: { cmd: () => { } },
        });
        winner.panelCombat(winner.state, { actions: [], title: '', text: '', status: '' });
        if (rings.length) return 'победитель видит кольца отступления';
    } finally { Object.assign(FS_VIEW, saved); }
    return true;
});

screen('mech-blessing-ui', '«Благословение»: подтверждение события обновляет запасы и кузницы на панели', () => {
    const players = [
        { faction: 'адептус-механикус', name: 'Мех', id: 'p0' },
        { faction: 'имперская-гвардия', name: 'Гвардия', id: 'p1' },
    ];
    let st = FS_RULES.newReadyGame({ seed: 5, players });
    st.phase = 'refresh';
    st.eventsLeft = 2;
    st.players[0].materiel = 3;
    Object.assign(st.players[0].assets, { forge: 0, cache: 1, reinforcement: 0 });
    const name = 'Благословение Бога-Машины';
    st.event = { seat: 0, drawn: [name], chosen: name, stormMoved: true,
        card: ctx.FS_DATA.events.find(e => e.faction === 'адептус-механикус' && e.name === name) };
    st = JSON.parse(JSON.stringify(st));
    const game = Object.create(FS_GAME.prototype);
    Object.assign(game, { state: FS_RULES.view(st, 0), pending: null, status: '', mode: 'idle', refresh: nothing,
        net: { cmd: cmd => {
            const result = FS_RULES.apply(st, 0, cmd);
            if (!result.ok) throw new Error(result.error);
        } } });
    const panel = { actions: [], title: '', text: '', status: '', mode: 'idle' };
    game.panelRefresh(game.state, panel);
    FSUI.update(game.state, panel);
    const play = nodesWithClass(FSUI.modernRoot, 'fs-primary').find(b => textsOf(b).includes('Разыграть событие'));
    if (!play) return 'нет кнопки разыгрывания';
    play.click();
    const confirm = nodesWithClass(FSUI.modernRoot, 'fs-event-modal-confirm')[0];
    if (!confirm || !textsOf(FSUI.eventOverlay).includes(name)) return 'нет подтверждения с нужной картой';
    confirm.click();
    if (st.pending || st.players[0].materiel !== 3) return 'событие не завершено или изменило материю';
    FSUI.update(FS_RULES.view(st, 0), SCREEN_CTX);
    const chips = nodesWithClass(FSUI.modernRoot, 'fs-asset-chip');
    const own = chips.slice(0, 3);
    for (const [title, count] of [['Кузницы', '1'], ['Запасы', '2'], ['Подкрепления', '0']]) {
        const chip = own.find(c => c.title === title);
        if (!chip || !textsOf(chip).includes(count)) return title + ' не показывает ' + count;
    }
    return true;
});

screen('infiltrator-choices-ui', 'кнопки разведки скитариев различают кубики и жетоны и применяют выбранное', () => {
    const players = [
        { faction: 'адептус-механикус', name: 'Мех', id: 'p0' },
        { faction: 'имперская-гвардия', name: 'Гвардия', id: 'p1' },
    ];
    let st = FS_RULES.newBattleTest({ seed: 5, players,
        units: { 'скитарии': 2 }, foeUnits: { 'гвардейцы': 2 } });
    st.combat.cards.attacker.hand = ['Скитарии-инфильтраторы'];
    st.combat.cards.defender.hand = ['Ложись!'];
    st.combat.dice.attacker = [];
    const apply = (seat, cmd) => {
        const res = FS_RULES.apply(st, seat, cmd);
        if (!res.ok) throw new Error('команда экрана отклонена: ' + res.error);
    };
    apply(0, { type: 'combat', action: 'reinforce', count: 0 });
    apply(1, { type: 'combat', action: 'reinforce', count: 0 });
    apply(0, { type: 'combat', action: 'playCard', index: 0 });
    apply(1, { type: 'combat', action: 'playCard', index: 0 });
    apply(0, { type: 'effect', answer: {} }); // look at the opponent's card
    st = JSON.parse(JSON.stringify(st));
    const game = Object.create(FS_GAME.prototype);
    Object.assign(game, { effectPick: [], effectDie: null, refresh: nothing,
        net: { cmd: cmd => apply(0, cmd) } });
    const render = () => {
        game.state = FS_RULES.view(st, 0);
        const panel = { actions: [], title: '', text: '', status: '', mode: 'idle' };
        game.panelQuestion(game.state, panel);
        FSUI.update(game.state, panel);
        return panel;
    };
    const pick = label => {
        const button = nodesWithClass(FSUI.modernRoot, 'fs-pick').find(n => textsOf(n).includes(label));
        if (!button) throw new Error('нет кнопки «' + label + '»');
        button.click();
    };
    let panel = render();
    if (JSON.stringify(panel.actions.map(a => a.label)) !== JSON.stringify(['1 кубик обороны', '1 кубик атаки'])) {
        return 'основной выбор не различает кубики: ' + JSON.stringify(panel.actions.map(a => a.label));
    }
    pick('1 кубик атаки');
    if (st.combat.dice.attacker.filter(x => x === 'att').length !== 1) return 'кнопка не добавила кубик атаки';
    if (st.pending && st.pending.question.kind === 'ability') apply(0, { type: 'effect', answer: {} });
    st = JSON.parse(JSON.stringify(st));
    panel = render();
    if (JSON.stringify(panel.actions.map(a => a.label)) !== JSON.stringify(['1 кубик морали', '2 жетона атаки', '2 жетона обороны'])) {
        return 'выбор отряда не различает кубик и жетоны: ' + JSON.stringify(panel.actions.map(a => a.label));
    }
    pick('2 жетона обороны');
    if (st.combat.tokens.attacker.def !== 2) return 'кнопка не добавила два жетона обороны';
    return true;
});

screen('mechanicus-mixed-choices-ui', 'выбор восстановления, жетона и броска кубика виден разными кнопками', () => {
    const players = [
        { faction: 'адептус-механикус', name: 'Мех', id: 'p0' },
        { faction: 'имперская-гвардия', name: 'Гвардия', id: 'p1' },
    ];
    for (const scenario of [
        { card: 'Техножрецы', expected: ['Восстановите 1 деморализованный отряд', '1 жетон обороны', '1 жетон атаки'],
            choice: '1 жетон обороны', tokens: ['def', 1] },
        { card: 'Превосходство машин', expected: ['1 кубик с броском', '2 жетона атаки'],
            choice: '2 жетона атаки', tokens: ['att', 2] },
    ]) {
        let st = FS_RULES.newBattleTest({ seed: 5, players,
            units: { 'скитарии': 2, 'онагры': 1 }, foeUnits: { 'гвардейцы': 2 } });
        st.combat.cards.attacker.hand = [scenario.card];
        st.combat.cards.defender.hand = ['Ложись!'];
        st.combat.dice.attacker = [];
        st.units.find(u => u.seat === 0 && u.unit === 'скитарии').routed = true;
        const apply = (seat, cmd) => {
            const res = FS_RULES.apply(st, seat, cmd);
            if (!res.ok) throw new Error(scenario.card + ': команда отклонена: ' + res.error);
        };
        apply(0, { type: 'combat', action: 'reinforce', count: 0 });
        apply(1, { type: 'combat', action: 'reinforce', count: 0 });
        apply(0, { type: 'combat', action: 'playCard', index: 0 });
        apply(1, { type: 'combat', action: 'playCard', index: 0 });
        if (st.pending && st.pending.question.kind === 'ability') apply(0, { type: 'effect', answer: {} });
        st = JSON.parse(JSON.stringify(st));
        const game = Object.create(FS_GAME.prototype);
        Object.assign(game, { effectPick: [], effectDie: null, refresh: nothing,
            net: { cmd: cmd => apply(0, cmd) }, state: FS_RULES.view(st, 0) });
        const panel = { actions: [], title: '', text: '', status: '', mode: 'idle' };
        game.panelQuestion(game.state, panel);
        FSUI.update(game.state, panel);
        const labels = panel.actions.map(a => a.label);
        if (JSON.stringify(labels) !== JSON.stringify(scenario.expected)) return scenario.card + ': ' + JSON.stringify(labels);
        const button = nodesWithClass(FSUI.modernRoot, 'fs-pick').find(n => textsOf(n).includes(scenario.choice));
        if (!button) return scenario.card + ': нет кнопки «' + scenario.choice + '»';
        button.click();
        if (st.combat.tokens.attacker[scenario.tokens[0]] !== scenario.tokens[1]) return scenario.card + ': выбранный жетон не получен';
    }
    return true;
});

screen('strike-pay-ui', 'реальные улучшения одного удара проходят через кнопки панели и JSON', () => {
    const players = [
        { faction: 'тираниды', name: 'Рой', id: 'p0' },
        { faction: 'имперская-гвардия', name: 'Защитник', id: 'p1' },
    ];
    let st = FS_RULES.newReadyGame({ seed: 5, players });
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    for (const s of st.systems) s.tokens = [];
    st.phase = 'operations'; st.turn = 0; st.order = null;
    const sys = st.systems[0], space = sys.areas.find(a => !a.world);
    const world = FS_RULES.areasAround(st, sys.id, space.pos)
        .map(a => FS_RULES.area(FS_RULES.system(st, a.system), a.pos)).find(a => a && a.world);
    if (!space || !world) return 'для проверки нужны пустота и соседний мир';
    FS_RULES.addUnit(st, 0, 'корабли-ульи', sys.id, space.pos);
    FS_RULES.addUnit(st, 0, 'корабли-ульи', sys.id, space.pos);
    FS_RULES.addStructure(st, 1, 'factory', sys.id, world.pos);
    st.players[0].materiel = 14;
    st.players[0].assets.reinforcement = 0;
    st.players[0].upgrades = ['Мицетические споры', 'Камери размножения', 'Разведка генокрадов']
        .map(name => ({ name, used: false }));
    sys.tokens.push({ seat: 0, order: 'advance', faceUp: false });
    st.systems[1].tokens.push({ seat: 1, order: 'deploy', faceUp: false });
    const roll = FS_RULES.rollDice;
    FS_RULES.rollDice = (state, n) => Array(n).fill('att');
    try {
        const apply = cmd => {
            const res = FS_RULES.apply(st, 0, cmd);
            if (!res.ok) throw new Error('команда экрана отклонена: ' + res.error);
        };
        apply({ type: 'resolveOrder', system: sys.id });
        st.order.phase = 'strike';
        apply({ type: 'useUpgrade', card: 'Мицетические споры' });
        apply({ type: 'useUpgrade', card: 'Разведка генокрадов' });
        apply({ type: 'orbitalStrike', system: sys.id, pos: world.pos });
        const game = Object.create(FS_GAME.prototype);
        Object.assign(game, { effectPick: [], effectDie: null, refresh: nothing, net: { cmd: apply } });
        const render = () => {
            game.state = FS_RULES.view(st, 0);
            const panel = { actions: [], title: '', text: '', status: '', mode: 'idle' };
            game.panelQuestion(game.state, panel);
            FSUI.update(game.state, panel);
            return panel;
        };
        const button = label => {
            let found = null;
            (function visit(n) {
                if (found || !n) return;
                if (n.tagName === 'BUTTON' && textsOf(n).includes(label)) { found = n; return; }
                for (const child of n.children || []) visit(child);
            })(FSUI.modernRoot);
            if (!found) throw new Error('на панели нет кнопки «' + label + '»');
            found.click();
        };
        render();
        button('2 кубика');
        if (!st.pending || st.pending.question.kind !== 'types') return 'первая плата не открыла покупку';
        st = JSON.parse(JSON.stringify(st));
        render(); button('Гаунты');
        if (!st.pending || st.pending.question.kind !== 'areas') return 'выбор модели не открыл мир';
        st = JSON.parse(JSON.stringify(st));
        const panel = render();
        const destination = panel.actions.find(a => a.kind === 'pick');
        if (!destination) return 'панель не предлагает мир удара';
        button(destination.label);
        if (!st.pending || st.pending.question.op !== 'strikePayPick' || st.pending.question.index !== 1) {
            return 'после покупки не показана вторая плата';
        }
        if (st.order.strikePlanned.pool.length !== 5) return 'кубики первой платы не убраны из общего пула';
        st = JSON.parse(JSON.stringify(st));
        render(); button('2 кубика');
        if (st.pending || st.players[0].assets.reinforcement !== 2 || st.players[0].materiel !== 10) {
            return 'плата или награды после второго выбора неверны';
        }
        if (st.units.filter(u => u.seat === 0 && u.system === sys.id && u.area === world.pos).length !== 2) {
            return 'на мире удара нет двух купленных отрядов';
        }
        return true;
    } finally {
        FS_RULES.rollDice = roll;
    }
});

screen('strike-structure-ui', 'защитник выбирает бастион как цель эффекта; атакующий и поддельный ответ отклоняются', () => {
    const players = [
        { faction: 'космодесант-хаоса', name: 'Хаос', id: 'p0' },
        { faction: 'имперская-гвардия', name: 'Гвардия', id: 'p1' },
    ];
    let st = FS_RULES.newReadyGame({ seed: 5, players });
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    for (const s of st.systems) s.tokens = [];
    st.phase = 'operations'; st.turn = 0; st.order = null;
    const sys = st.systems[0], space = sys.areas.find(a => !a.world);
    const world = space && FS_RULES.areasAround(st, sys.id, space.pos)
        .filter(a => a.system === sys.id).map(a => FS_RULES.area(sys, a.pos)).find(a => a && a.world);
    if (!space || !world) return 'для проверки нужны пустота и соседний мир';
    FS_RULES.addUnit(st, 0, 'эсминцы-класса-иконоборец', sys.id, space.pos);
    const victim = FS_RULES.addUnit(st, 1, 'гвардейцы', sys.id, world.pos);
    const bastion = FS_RULES.addStructure(st, 1, 'bastion', sys.id, world.pos);
    st.players[0].upgrades = [{ name: 'Полное разрушение', used: false }];
    sys.tokens.push({ seat: 0, order: 'advance', faceUp: false });
    st.systems[1].tokens.push({ seat: 1, order: 'deploy', faceUp: false });
    const roll = FS_RULES.rollDice;
    FS_RULES.rollDice = (state, n) => Array(n).fill('def');
    try {
        const apply = (seat, cmd) => {
            const res = FS_RULES.apply(st, seat, cmd);
            if (!res.ok) throw new Error('команда экрана отклонена: ' + res.error);
        };
        apply(0, { type: 'resolveOrder', system: sys.id });
        st.order.phase = 'strike';
        apply(0, { type: 'useUpgrade', card: 'Полное разрушение' });
        apply(0, { type: 'orbitalStrike', system: sys.id, pos: world.pos });
        apply(0, { type: 'effect', answer: { choice: 1 } });
        if (!st.pending || st.pending.question.op !== 'strikeDestroyOne') return 'не задан вопрос защитнику';
        if (FS_RULES.apply(st, 0, { type: 'effect', answer: { units: [bastion.id] } }).ok) return 'атакующий отвечает за защитника';
        if (FS_RULES.apply(st, 1, { type: 'effect', answer: { units: ['чужая-цель'] } }).ok) return 'поддельная цель принята';
        st = JSON.parse(JSON.stringify(st));
        const game = seat => Object.assign(Object.create(FS_GAME.prototype), {
            state: FS_RULES.view(st, seat), effectPick: [], effectDie: null, refresh: nothing,
            net: { cmd: cmd => apply(seat, cmd) },
        });
        const attacker = game(0), defender = game(1);
        const wait = { actions: [] };
        attacker.panelQuestion(attacker.state, wait);
        if (wait.actions.length || !/Ждём/.test(wait.status)) return 'атакующий не видит ожидание';
        const render = () => {
            defender.state = FS_RULES.view(st, 1);
            const panel = { actions: [], title: '', text: '', status: '', mode: 'idle' };
            defender.panelQuestion(defender.state, panel);
            FSUI.update(defender.state, panel);
            return panel;
        };
        const button = label => {
            let found = null;
            (function visit(n) {
                if (found || !n) return;
                if (n.tagName === 'BUTTON' && textsOf(n).includes(label)) { found = n; return; }
                for (const child of n.children || []) visit(child);
            })(FSUI.modernRoot);
            if (!found) throw new Error('на панели нет кнопки «' + label + '»');
            found.click();
        };
        const panel = render();
        const pick = panel.actions.find(a => a.label === FS_RULES.structureName('bastion'));
        if (!pick || !panel.actions.some(a => /Гвардейцы/i.test(a.label))) return 'панель не показывает обе допустимые цели';
        button(pick.label);
        render(); button('Применить (1/1)');
        if (st.structures.some(s => s.id === bastion.id)) return 'бастион не уничтожен';
        if (!st.units.some(u => u.id === victim.id)) return 'вместо бастиона уничтожен отряд';
        return true;
    } finally {
        FS_RULES.rollDice = roll;
    }
});

head('Бой: плашки здоровья под миньками');

function chipBattle(seed) {
    const st = party(seed || 'chips');
    st.units = [];
    st.structures = [];
    st.objectives = [];
    st.storms = [];
    for (const s of st.systems) s.tokens = [];
    st.phase = 'operations';
    st.turn = 0;
    st.order = null;
    const sys = st.systems[0];
    const pos = (sys.areas.find(a => a.world) || sys.areas[0]).pos;
    const guard = FS_RULES.addUnit(st, 0, 'гвардейцы', sys.id, pos);
    const warrior = FS_RULES.addUnit(st, 1, 'воины', sys.id, pos);
    st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
    const started = FS_RULES.apply(st, 0, { type: 'endAdvance' });
    if (!started.ok || !st.combat) throw new Error('бой не начался: ' + (started.error || 'нет боя'));
    st.combat.reinforce = { attacker: 0, defender: 1 };
    return { st, guard, warrior };
}

screen('combat-chip-1', 'плашка бойца показывает кубы, здоровье и мораль из правил, а не номер места и не портрет', () => {
    // Был случай: воин некронов (здоровье 3) входил в бой с подкреплением, а
    // плашка под минькой показывала 1 сердце. Подсказка урона при этом писала
    // верные 3 — врала только плашка: в базу здоровья попадал номер места.
    const { st, guard, warrior } = chipBattle();
    const view = {
        unitPositions: new Map([[guard.id, { x: 0, y: 0, z: 0 }], [warrior.id, { x: 1, y: 0, z: 0 }]]),
        reinforceAnchors: [{ side: 'defender', index: 0, x: 2, y: 0, z: 0, routed: false }],
        unitChips: [],
        unitChipNodes: [],
    };
    FS_VIEW.drawUnitChips(null, view, st);
    const chip = prefix => (view.unitChips || []).find(c => (c.key || '').startsWith(prefix));
    const w = chip(warrior.id + ':');
    if (!w) return 'у воина нет плашки';
    if (w.hp !== 3) return 'воин: на плашке ' + w.hp + ', в правилах 3';
    if (w.morale !== 0) return 'воин: плашка показывает мораль ' + w.morale + ' вместо 0';
    if (w.dice !== 2) return 'воин: на плашке ' + w.dice + ' кубов, в правилах 2';
    const g = chip(guard.id + ':');
    if (!g) return 'у гвардейца нет плашки';
    if (g.hp !== 1) return 'гвардеец: на плашке ' + g.hp + ', в правилах 1';
    if (g.morale !== 2) return 'гвардеец: плашка показывает мораль ' + g.morale + ' вместо 2';
    if (g.dice !== 1) return 'гвардеец: на плашке ' + g.dice + ' кубов, в правилах 1';
    // Жетон подкрепления — отряд КЛ0 фракции по правилам: у некронов это тоже
    // воин, и его 3 сердца на плашке — верные, а не перепутанные с воином.
    const r = chip('rein:defender:');
    if (!r) return 'у подкрепления нет плашки';
    if (r.hp !== 3) return 'подкрепление: на плашке ' + r.hp + ', в правилах 3';
    if (r.morale !== 0) return 'подкрепление: плашка показывает мораль ' + r.morale + ' вместо 0';
    if (r.dice !== 2) return 'подкрепление: на плашке ' + r.dice + ' кубов, в правилах 2';
    return true;
});

// Проверяем не самодельную проекцию: локальный Babylon рендерит кадры настоящей
// камеры в NullEngine, а FSView.create подписывает тот же обработчик, что в игре.
// DOM здесь — дерево-заглушка; положение на странице дополнительно проверяется
// в настоящем браузере. В конструктор View3D не входим: нужны лишь его реальные
// методы проекции и матрицы сцены, а не свет и текстуры.
let realBabylon, realView3D;
function chipScene(opts, check) {
    const oldBabylon = ctx.BABYLON, oldGet = ctx.document.getElementById;
    if (!realBabylon) realBabylon = createRequire(import.meta.url)(path.join(ROOT, 'libs/babylon.js'));
    ctx.BABYLON = realBabylon;
    if (!realView3D) {
        vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/World3D.js'), 'utf8'), ctx, { filename: 'js/World3D.js' });
        realView3D = vm.runInContext('View3D', ctx);
    }
    const B = realBabylon;
    const cw = opts.cssWidth || 800, ch = opts.cssHeight || 600;
    const canvasRect = { left: opts.canvasLeft || 0, top: opts.canvasTop || 0,
        width: opts.rectWidth || cw, height: opts.rectHeight || ch };
    const layerRect = { left: opts.layerLeft || 0, top: opts.layerTop || 0, width: cw, height: ch };
    const canvas = { clientWidth: cw, clientHeight: ch, getBoundingClientRect: () => canvasRect };
    const layer = el('div');
    layer.getBoundingClientRect = () => layerRect;
    ctx.document.getElementById = id => id === 'fs-unit-chips' ? layer : null;
    const engine = new B.NullEngine({ renderWidth: opts.renderWidth || cw, renderHeight: opts.renderHeight || ch });
    const scene = new B.Scene(engine);
    scene.useRightHandedSystem = true;
    const camera = new B.TargetCamera('screen-test-camera', new B.Vector3(180, 300, 400), scene);
    camera.minZ = 1; camera.maxZ = 9000;
    camera.setTarget(new B.Vector3(0, 0, 0));
    if (opts.viewport) camera.viewport = new B.Viewport(...opts.viewport);
    scene.activeCamera = camera;
    const worldView = Object.assign(Object.create(realView3D.prototype), { world: { canvas }, engine, scene, camera });
    const app = { location: { view: worldView } };
    const cleanup = () => {
        scene.dispose(); engine.dispose();
        ctx.BABYLON = oldBabylon;
        ctx.document.getElementById = oldGet;
    };
    let res;
    try {
        const view = FS_VIEW.create(app);
        // Independent reference: project with the actual current camera matrices
        // straight into the canvas CSS viewport, not through View3D or chipTick.
        const expected = item => {
            const matrix = camera.getViewMatrix(true).multiply(camera.getProjectionMatrix(true));
            const p = B.Vector3.Project(new B.Vector3(item.x, item.y, item.z), B.Matrix.Identity(), matrix,
                camera.viewport.toGlobal(cw, ch));
            return { x: canvasRect.left - layerRect.left + p.x * canvasRect.width / cw,
                y: canvasRect.top - layerRect.top + p.y * canvasRect.height / ch, z: p.z };
        };
        res = check({ B, engine, scene, camera, view, layer, expected });
    } catch (e) {
        cleanup();
        throw e;
    }
    if (res && typeof res.then === 'function') {
        return res.finally(cleanup);
    }
    cleanup();
    return res;
}

// Run the real board update and picking against Babylon's NullEngine. Only
// texture painting is replaced: the tile, planet and slot meshes stay real.
function setupUndoScene(check) {
    return chipScene({}, ({ B, scene, view }) => {
        const app = view.app;
        Object.assign(app.location, { width: 800, height: 600, terrain: { heightAt: () => 0 } });
        const originalTexture = B.DynamicTexture;
        const saved = { drawTile: FS_VIEW.drawTile, planetMaterial: FS_VIEW.planetMaterial, drawCombat: FS_VIEW.drawCombat };
        try {
            B.DynamicTexture = class extends B.Texture {
                constructor(name, size, scene) { super(null, scene); this.name = name; }
                getContext() { return {}; }
                update() {}
            };
            FS_VIEW.drawTile = (v, sys, rec) => { rec.lastFace = sys.tile; rec.lastRotation = sys.rotation; };
            FS_VIEW.planetMaterial = (v, name) => {
                if (!v.planetMaterials.has(name)) {
                    const mat = part => new B.StandardMaterial('test-world:' + name + ':' + part, scene);
                    v.planetMaterials.set(name, { surface: mat('surface'), clouds: mat('clouds'), rim: mat('rim'), glow: mat('glow') });
                }
                return v.planetMaterials.get(name);
            };
            FS_VIEW.drawCombat = nothing;
            const display = (state, seat) => FS_VIEW.update(app, view, FS_RULES.view(state, seat));
            const hit = cell => {
                const pos = FS_VIEW.tilePos(app, cell, view.metrics);
                const ray = new B.Ray(new B.Vector3(pos.x, 500, pos.y), new B.Vector3(0, -1, 0));
                for (const mesh of scene.meshes) mesh.computeWorldMatrix(true);
                const pick = scene.pickWithRay(ray, mesh => mesh.isPickable && mesh.isEnabled());
                return pick && pick.pickedMesh && pick.pickedMesh.metadata;
            };
            const checkWorlds = sys => {
                for (const area of sys.areas) {
                    const key = sys.id + ':' + area.pos, planet = view.planets.get(key);
                    if (!area.world) {
                        if (planet && planet.mesh.isEnabled()) return key + ': лишняя планета в пустоте';
                        continue;
                    }
                    if (!planet || !planet.mesh.isEnabled()) return key + ': нет планеты';
                    if (planet.mesh.metadata.world !== area.world.name || planet.mesh.material.name !== 'test-world:' + area.world.name + ':surface') return key + ': осталась поверхность прежнего мира';
                    const pos = FS_VIEW.discAt(app, sys, area.pos, view.metrics);
                    if (Math.abs(planet.mesh.position.x - pos.x) > .01 || Math.abs(planet.mesh.position.z - pos.z) > .01) return key + ': планета не на своей клетке';
                }
                return null;
            };
            return check({ scene, view, display, hit, checkWorlds });
        } finally {
            B.DynamicTexture = originalTexture;
            Object.assign(FS_VIEW, saved);
        }
    });
}

head('Отмена при сборке карты');

screen('setup-undo-1', 'отменённый тайл не перекрывает клетку, другую сторону можно поставить снова', () => {
    return setupUndoScene(({ scene, view, display, hit, checkWorlds }) => {
        const live = FS_RULES.newGame({ seed: 42, players: SEAT_PLAYERS, interactiveSetup: true });
        const seat = live.setup.turn, cell = FS_RULES.setupLegalCells(live)[0];
        const [a, b] = FS_RULES.tileFaces(live.setup.hands[seat][0]);
        const before = JSON.parse(JSON.stringify(live));
        display(live, seat);
        if (!hit(cell) || hit(cell).fs !== 'setupCell') return 'первую клетку нельзя выбрать';
        const first = FS_RULES.apply(live, seat, { type: 'placeSystemTile', tile: a.id, row: cell.row, col: cell.col });
        if (!first.ok) return 'тайл не поставлен: ' + first.error;
        display(live, seat);
        const old = view.tiles.get('sys1'), worlds = [...view.planets.values()];
        if (!old || !worlds.length) return 'исходный тайл или его миры не нарисованы';
        display(before, seat);
        const picked = hit(cell);
        if (!picked || picked.fs !== 'setupCell') return 'после отмены клетку закрывает прежний тайл: ' + JSON.stringify(picked);
        if (view.tiles.has('sys1') || [old.base, old.top, ...old.decorations].some(mesh => !mesh.isDisposed())) return 'снятый тайл остался в сцене';
        if (worlds.some(planet => [planet.mesh, planet.clouds, planet.atmosphere, planet.rim].some(mesh => !mesh.isDisposed()))) return 'миры снятого тайла остались в сцене';
        if (scene.materials.includes(old.mat) || scene.textures.includes(old.tex)) return 'материал или текстура снятого тайла остались в сцене';
        const second = FS_RULES.apply(before, seat, { type: 'placeSystemTile', tile: b.id, rotation: 1, row: cell.row, col: cell.col });
        if (!second.ok) return 'после отмены нельзя поставить другую сторону: ' + second.error;
        display(before, seat);
        const current = view.tiles.get('sys1');
        if (!current || current === old || current.lastFace !== b.id || current.lastRotation !== 1) return 'повторно поставлена прежняя сторона или потерян поворот';
        return checkWorlds(before.systems[0]) || true;
    });
});

screen('setup-undo-2', 'после отката тот же id системы может обозначать другую клетку и сторону', () => {
    return setupUndoScene(({ view, display, hit, checkWorlds }) => {
        const live = FS_RULES.newGame({ seed: 42, players: SEAT_PLAYERS, interactiveSetup: true });
        const firstSeat = live.setup.turn;
        const first = FS_RULES.apply(live, firstSeat, { type: 'placeSystemTile', tile: live.setup.hands[firstSeat][0], row: 0, col: 0 });
        if (!first.ok) return 'первый тайл не поставлен: ' + first.error;
        const finish = FS_RULES.apply(live, firstSeat, { type: 'finishSetupForces' });
        if (!finish.ok) return 'этап сил не завершился: ' + finish.error;
        if (live.setup.stage === 'objectives') {
            const option = FS_RULES.setupObjectiveOptions(live)[0];
            if (!option) return 'нет жетона цели';
            const objective = FS_RULES.apply(live, firstSeat, { type: 'setupObjective', faction: option.faction, pos: option.areas[0] });
            if (!objective.ok) return 'цель не поставлена: ' + objective.error;
        }
        if (live.setup.stage !== 'tile' || live.setup.turn === firstSeat) return 'очередь не перешла второму игроку';
        const seat = live.setup.turn, cells = FS_RULES.setupLegalCells(live), [a, b] = FS_RULES.tileFaces(live.setup.hands[seat][0]);
        if (cells.length < 2) return 'нечего проверить: нет второй клетки';
        const before = JSON.parse(JSON.stringify(live));
        const placed = FS_RULES.apply(live, seat, { type: 'placeSystemTile', tile: a.id, row: cells[0].row, col: cells[0].col });
        if (!placed.ok) return 'второй тайл не поставлен: ' + placed.error;
        // A reconnect may skip the intermediate empty snapshot entirely. Each
        // placement component must be sufficient to invalidate the old mesh.
        const cases = [
            { label: 'другая клетка', tile: a.id, rotation: 0, cell: cells[1] },
            { label: 'другая сторона', tile: b.id, rotation: 0, cell: cells[0] },
            { label: 'другой поворот', tile: a.id, rotation: 2, cell: cells[0] },
            { label: 'всё сразу', tile: b.id, rotation: 2, cell: cells[1] },
        ];
        for (const item of cases) {
            const alternative = JSON.parse(JSON.stringify(before));
            const replaced = FS_RULES.apply(alternative, seat, { type: 'placeSystemTile', tile: item.tile, rotation: item.rotation, row: item.cell.row, col: item.cell.col });
            if (!replaced.ok) return item.label + ': тайл не поставлен: ' + replaced.error;
            display(live, seat);
            const stable = view.tiles.get('sys1'), old = view.tiles.get('sys2');
            if (!stable || !old) return item.label + ': не нарисованы обе системы';
            display(alternative, seat);
            const current = view.tiles.get('sys2'), expected = alternative.systems.find(sys => sys.id === 'sys2');
            if (view.tiles.get('sys1') !== stable) return item.label + ': неизменённая система пересоздана';
            if (!current || current === old || !old.top.isDisposed()) return item.label + ': повторно использован старый тайл sys2';
            if (current.lastFace !== item.tile || current.lastRotation !== item.rotation) return item.label + ': старая сторона или поворот сохранились';
            const position = FS_VIEW.tilePos(view.app, expected, view.metrics);
            if (Math.abs(current.top.position.x - position.x) > .01 || Math.abs(current.top.position.z - position.y) > .01) return item.label + ': новый тайл остался на прежней клетке';
            if (item.cell !== cells[0]) {
                const oldHit = hit(cells[0]);
                if (oldHit && oldHit.system === 'sys2') return item.label + ': старый тайл по-прежнему перехватывает клики';
            }
            const problem = checkWorlds(expected);
            if (problem) return item.label + ': ' + problem;
            display(alternative, seat);
            if (view.tiles.get('sys2') !== current) return item.label + ': неизменённый тайл пересоздаётся при каждом обновлении';
        }
        return true;
    });
});

screen('setup-undo-3', 'отмена этапа целей убирает неподтверждённый жетон и выбор', () => {
    return setupUndoScene(({ scene, view }) => {
        const live = FS_RULES.newGame({ seed: 42, players: SEAT_PLAYERS, interactiveSetup: true });
        const seat = live.setup.turn;
        const placed = FS_RULES.apply(live, seat, { type: 'placeSystemTile', tile: live.setup.hands[seat][0], row: 0, col: 0 });
        if (!placed.ok) return 'тайл не поставлен: ' + placed.error;
        const before = JSON.parse(JSON.stringify(live));
        const finish = FS_RULES.apply(live, seat, { type: 'finishSetupForces' });
        if (!finish.ok || live.setup.stage !== 'objectives') return 'этап целей не начался';
        const option = FS_RULES.setupObjectiveOptions(live)[0];
        FS_VIEW.showGhost(view.app, view, { x: 400, y: 0, z: 300 }, '#ffffff');
        const ghost = view.ghost, oldUpdate = FS_VIEW.update, oldShow = FSUI.show;
        const game = Object.create(FS_GAME.prototype);
        Object.assign(game, {
            app: view.app, view, state: FS_RULES.view(live, seat),
            setupKey: ['objectives', seat, live.setup.currentSystem].join(':'),
            lastSeat: seat, lastPhase: 'setup', lastRound: live.round,
            mode: 'setupObjective', pending: { faction: option.faction, pos: option.areas[0] }, selected: [],
            updateStormGhosts: nothing, clearSelection: nothing, refresh: nothing,
        });
        try {
            FS_VIEW.update = nothing; FSUI.show = nothing;
            game.onState(FS_RULES.view(before, seat));
        } finally {
            FS_VIEW.update = oldUpdate; FSUI.show = oldShow;
        }
        if (game.mode !== 'idle' || game.pending) return 'выбор цели пережил отмену этапа';
        if (view.ghost || !ghost.disc.isDisposed() || !ghost.ring.isDisposed()) return 'призрак отменённой цели остался на доске';
        if (!ghost.root.isDisposed() || scene.materials.includes(ghost.mat)) return 'объект или материал призрака остался в сцене';
        return true;
    });
});

screen('setup-undo-4', 'откат жетона цели перепроверяет незавершённый выбор в партии на четверых', () => {
    return setupUndoScene(({ view }) => {
        const players = SEAT_PLAYERS.concat({ faction: 'орки', name: 'Третий', id: 'p2' }, { faction: 'эльдары', name: 'Четвёртый', id: 'p3' });
        // The pool holds the owners' seats: 1 — некроны, 2 — орки, 3 — эльдары.
        for (const [pool, remainsLegal] of [
            [[1, 1, 2, 3], false],
            [[1, 1, 2, 2, 3, 3], true],
        ]) {
            const live = FS_RULES.newGame({ seed: 42, players, interactiveSetup: true });
            const seat = live.setup.turn;
            const placed = FS_RULES.apply(live, seat, { type: 'placeSystemTile', tile: live.setup.hands[seat][0], row: 0, col: 0 });
            if (!placed.ok) return 'тайл не поставлен: ' + placed.error;
            const finish = FS_RULES.apply(live, seat, { type: 'finishSetupForces' });
            if (!finish.ok || live.setup.stage !== 'objectives') return 'этап целей не начался';
            live.players[seat].objectivePool = pool.slice();
            const before = JSON.parse(JSON.stringify(live));
            const option = FS_RULES.setupObjectiveOptions(live).find(o => o.faction === 'некроны');
            const first = FS_RULES.apply(live, seat, { type: 'setupObjective', faction: option.faction, pos: option.areas[0] });
            const next = FS_RULES.setupObjectiveOptions(live).find(o => o.faction === 'орки');
            if (!first.ok || !next || live.setup.stage !== 'objectives') return 'не подготовлен выбор второго жетона';
            FS_VIEW.showGhost(view.app, view, { x: 400, y: 0, z: 300 }, '#ffffff');
            const ghost = view.ghost, oldUpdate = FS_VIEW.update, oldShow = FSUI.show;
            const game = Object.create(FS_GAME.prototype);
            Object.assign(game, {
                app: view.app, view, state: FS_RULES.view(live, seat),
                setupKey: ['objectives', seat, live.setup.currentSystem].join(':'),
                lastSeat: seat, lastPhase: 'setup', lastRound: live.round,
                mode: 'setupObjective', pending: { faction: 'орки', pos: next.areas[0] }, selected: [],
                updateStormGhosts: nothing, clearSelection: nothing, highlightSetupTargets: nothing, refresh: nothing,
            });
            try {
                FS_VIEW.update = nothing; FSUI.show = nothing;
                game.onState(FS_RULES.view(before, seat));
            } finally {
                FS_VIEW.update = oldUpdate; FSUI.show = oldShow;
            }
            if (remainsLegal) {
                if (game.mode !== 'setupObjective' || game.pending?.faction !== 'орки' || view.ghost !== ghost) return 'допустимый выбор зря сброшен';
                // The faction can still be legal while its selected world is no
                // longer free in a newer snapshot.
                game.pending.pos = option.areas[0];
                try {
                    FS_VIEW.update = nothing; FSUI.show = nothing;
                    game.onState(FS_RULES.view(live, seat));
                } finally {
                    FS_VIEW.update = oldUpdate; FSUI.show = oldShow;
                }
                if (game.mode !== 'setupObjective' || game.pending?.faction !== 'орки' || game.pending.pos !== null || view.ghost) return 'занятый мир не снят с выбора';
            } else {
                if (game.mode !== 'idle' || game.pending || view.ghost || !ghost.disc.isDisposed()) return 'недопустимый жетон остался выбран после отмены';
                const panel = { title: '', text: '', status: '', actions: [] };
                game.panelSetup(game.state, panel);
                if (!panel.hand || panel.hand.length !== 1 || !/Некроны/.test(panel.hand[0].label)) return 'панель не предлагает допустимый жетон';
            }
        }
        return true;
    });
});

screen('setup-undo-5', 'предпросмотр не перехватывает клики и полностью очищается при смене стороны', () => {
    return setupUndoScene(({ scene, view, display, hit }) => {
        const live = FS_RULES.newGame({ seed: 42, players: SEAT_PLAYERS, interactiveSetup: true });
        const seat = live.setup.turn, cell = FS_RULES.setupLegalCells(live)[0];
        const faces = FS_RULES.tileFaces(live.setup.hands[seat][0]);
        const state = FS_RULES.view(live, seat);
        display(live, seat);
        const meshCount = scene.meshes.length;
        let warmMaterials = 0, warmTextures = 0;
        for (let i = 0; i < 6; i++) {
            FS_VIEW.showSetupPreview(view.app, view, state, faces[i % 2], cell, i % 4);
            const preview = view.setupPreview, worlds = [...preview.ghost.planets.values()];
            if (!hit(cell) || hit(cell).fs !== 'setupCell') return 'предпросмотр закрывает выбор клетки';
            FS_VIEW.clearSetupPreview(view);
            if (view.setupPreview || [preview.rec.base, preview.rec.top, ...preview.rec.decorations].some(mesh => !mesh.isDisposed())) return 'предпросмотр тайла не удалён';
            if (worlds.some(planet => [planet.mesh, planet.clouds, planet.atmosphere, planet.rim].some(mesh => !mesh.isDisposed()))) return 'миры предпросмотра остались в сцене';
            if (scene.materials.includes(preview.rec.mat) || scene.textures.includes(preview.rec.tex) || scene.meshes.length !== meshCount) return 'ресурсы предпросмотра накапливаются';
            if (i === 1) { warmMaterials = scene.materials.length; warmTextures = scene.textures.length; }
            if (i > 1 && (scene.materials.length !== warmMaterials || scene.textures.length !== warmTextures)) return 'повторные смены стороны накапливают ресурсы';
        }
        return true;
    });
});

screen('setup-undo-6', 'кнопка, ПКМ и Escape снимают предпросмотр тайла и подсветку', () => {
    return setupUndoScene(({ scene, view, display, hit }) => {
        const live = FS_RULES.newGame({ seed: 42, players: SEAT_PLAYERS, interactiveSetup: true });
        const seat = live.setup.turn, cell = FS_RULES.setupLegalCells(live)[0];
        const state = FS_RULES.view(live, seat), face = FS_RULES.tileFaces(state.setup.hand[0])[0];
        display(live, seat);
        const game = Object.create(FS_GAME.prototype);
        Object.assign(game, { app: view.app, view, state, status: '', refresh: nothing });
        const oldAdd = ctx.addEventListener, oldPick = scene.pick;
        let escape;
        try {
            ctx.addEventListener = (type, handler) => { if (type === 'keydown') escape = handler; };
            game.bindUndoKey();
            scene.pick = () => ({ hit: false });
            for (const action of ['кнопка', 'ПКМ', 'Escape']) {
                game.mode = 'placeTile'; game.pending = { handTile: state.setup.hand[0], tile: face.id, rotation: 0, cell };
                FS_VIEW.showSetupPreview(view.app, view, state, face, cell, 0);
                const preview = view.setupPreview;
                FS_VIEW.highlight(view, [{ x: 400, y: 10, z: 300 }]);
                if (action === 'кнопка') game.plaqueInfo(state).view.actions.find(a => a.label === 'Отмена').onClick();
                else if (action === 'ПКМ') game.onRightClick(0, 0);
                else escape({ key: 'Escape', code: 'Escape', target: null });
                if (game.mode !== 'idle' || game.pending) return action + ': выбор остался';
                if (view.setupPreview || !preview.rec.top.isDisposed()) return action + ': предпросмотр остался на доске';
                if (view.highlights.some(ring => ring.isEnabled())) return action + ': подсветка осталась на доске';
                if (!hit(cell) || hit(cell).fs !== 'setupCell') return action + ': клетка больше не доступна';
            }
        } finally {
            ctx.addEventListener = oldAdd; scene.pick = oldPick;
        }
        return true;
    });
});

screen('setup-undo-7', 'отмена и смена жетона цели удаляют его неподтверждённый призрак', () => {
    return setupUndoScene(({ scene, view }) => {
        const players = SEAT_PLAYERS.concat({ faction: 'орки', name: 'Третий', id: 'p2' }, { faction: 'эльдары', name: 'Четвёртый', id: 'p3' });
        const live = FS_RULES.newGame({ seed: 42, players, interactiveSetup: true });
        const seat = live.setup.turn;
        const placed = FS_RULES.apply(live, seat, { type: 'placeSystemTile', tile: live.setup.hands[seat][0], row: 0, col: 0 });
        const finish = FS_RULES.apply(live, seat, { type: 'finishSetupForces' });
        if (!placed.ok || !finish.ok || live.setup.stage !== 'objectives') return 'этап целей не начался';
        const state = FS_RULES.view(live, seat), options = state.setup.objectiveOptions;
        if (options.length < 2) return 'не подготовлен выбор между двумя жетонами';
        const game = Object.create(FS_GAME.prototype);
        Object.assign(game, { app: view.app, view, state, status: '', refresh: nothing, highlightSetupTargets: nothing });
        const oldAdd = ctx.addEventListener, oldPick = scene.pick;
        let escape;
        try {
            ctx.addEventListener = (type, handler) => { if (type === 'keydown') escape = handler; };
            game.bindUndoKey();
            scene.pick = () => ({ hit: false });
            for (const action of ['кнопка', 'ПКМ', 'Escape', 'тот же жетон', 'другой жетон']) {
                game.mode = 'setupObjective'; game.pending = { faction: options[0].faction, pos: options[0].areas[0] };
                FS_VIEW.showGhost(view.app, view, { x: 400, y: 0, z: 300 }, '#ffffff');
                const ghost = view.ghost;
                FS_VIEW.highlight(view, [{ x: 400, y: 10, z: 300 }]);
                if (action === 'кнопка') game.plaqueInfo(state).view.actions.find(a => a.label === 'Отмена').onClick();
                else if (action === 'ПКМ') game.onRightClick(0, 0);
                else if (action === 'Escape') escape({ key: 'Escape', code: 'Escape', target: null });
                else {
                    const panel = { title: '', text: '', status: '', actions: [] };
                    game.panelSetup(state, panel);
                    panel.hand[action === 'другой жетон' ? 1 : 0].onClick();
                }
                if (view.ghost || !ghost.root.isDisposed() || scene.materials.includes(ghost.mat)) return action + ': призрак остался на доске';
                if (action === 'ПКМ' || action === 'Escape') {
                    if (game.mode !== 'idle' || game.pending) return action + ': выбор остался';
                    if (view.highlights.some(ring => ring.isEnabled())) return action + ': подсветка осталась на доске';
                } else {
                    const expected = action === 'другой жетон' ? options[1].faction : options[0].faction;
                    if (game.mode !== 'setupObjective' || game.pending?.faction !== expected || game.pending.pos) return action + ': неверный выбор жетона';
                }
            }
        } finally {
            ctx.addEventListener = oldAdd; scene.pick = oldPick;
        }
        return true;
    });
});

screen('setup-undo-8', 'после пропущенных снимков перепроверяется выбранная клетка и рука', () => {
    return setupUndoScene(({ scene, view, display, hit }) => {
        const copy = value => JSON.parse(JSON.stringify(value));
        const live = FS_RULES.newGame({ seed: 42, players: SEAT_PLAYERS, interactiveSetup: true });
        const advance = (state, cell) => {
            const seat = state.setup.turn;
            const placed = FS_RULES.apply(state, seat, { type: 'placeSystemTile', tile: state.setup.hands[seat][0], row: cell.row, col: cell.col });
            if (!placed.ok) throw new Error('не удалось поставить тайл: ' + placed.error);
            // Place as many real starting forces as needed to finish this tile.
            for (let attempts = 0; state.setup.stage === 'forces' && attempts < 20; attempts++) {
                const finish = FS_RULES.apply(state, seat, { type: 'finishSetupForces' });
                if (finish.ok) break;
                const sys = state.systems.find(s => s.id === state.setup.currentSystem), initial = state.players[seat].initialForces;
                let placedForce = false;
                for (const [id, count] of Object.entries(initial.units)) {
                    if (!count) continue;
                    const def = FS_RULES.unitDef(state, seat, id);
                    for (const area of sys.areas) {
                        if ((def.type === 'ground') !== !!area.world || FS_RULES.unitsAt(state, sys.id, area.pos).length >= FS_RULES.capacity(state, sys.id, area.pos)) continue;
                        if (FS_RULES.apply(state, seat, { type: 'setupUnit', unit: id, pos: area.pos }).ok) { placedForce = true; break; }
                    }
                    if (placedForce) break;
                }
                if (!placedForce) for (const [id, count] of Object.entries(initial.structures)) {
                    if (!count) continue;
                    for (const area of sys.areas) {
                        if (FS_RULES.apply(state, seat, { type: 'setupStructure', structure: id, pos: area.pos }).ok) { placedForce = true; break; }
                    }
                    if (placedForce) break;
                }
                if (!placedForce) throw new Error('не удалось разместить начальные силы');
            }
            if (state.setup.stage === 'forces') throw new Error('силы не завершены');
            while (state.setup.stage === 'objectives' && state.setup.turn === seat) {
                const option = FS_RULES.setupObjectiveOptions(state)[0];
                const result = FS_RULES.apply(state, seat, { type: 'setupObjective', faction: option.faction, pos: option.areas[0] });
                if (!result.ok) throw new Error('не удалось поставить цель: ' + result.error);
            }
        };
        advance(live, { row: 0, col: 0 });
        advance(live, FS_RULES.setupLegalCells(live)[0]);
        const choices = FS_RULES.setupLegalCells(live), original = copy(live), alternative = copy(live);
        advance(original, choices[0]); advance(alternative, choices[1]);
        const seat = original.setup.turn, oldState = FS_RULES.view(original, seat), newState = FS_RULES.view(alternative, seat);
        if (oldState.setup.stage !== 'tile' || newState.setup.stage !== 'tile' || !newState.setup.myTurn) return 'не подготовлены два снимка одного хода';
        const isCell = (a, b) => a.row === b.row && a.col === b.col;
        const common = oldState.setup.legalCells.find(c => newState.setup.legalCells.some(x => isCell(c, x)));
        const lost = oldState.setup.legalCells.find(c => !newState.setup.legalCells.some(x => isCell(c, x)));
        const fresh = newState.setup.legalCells.find(c => !oldState.setup.legalCells.some(x => isCell(c, x)));
        if (!common || !lost || !fresh) return 'не подготовлены изменившиеся клетки';
        const handTile = oldState.setup.hand[0], face = FS_RULES.tileFaces(handTile)[0], sent = [];
        const game = Object.create(FS_GAME.prototype);
        Object.assign(game, { app: view.app, view, state: oldState, setupKey: ['tile', seat, null].join(':'),
            lastSeat: seat, lastPhase: 'setup', lastRound: oldState.round, selected: [], status: '',
            updateStormGhosts: nothing, clearSelection: nothing, refresh: nothing,
            net: { cmd: cmd => { sent.push(cmd); return true; } } });
        const oldShow = FSUI.show, oldUnit = FS_VIEW.addFactionUnit, oldStructure = FS_VIEW.structureModel, oldPick = scene.pick;
        try {
            FSUI.show = nothing; FS_VIEW.addFactionUnit = nothing; FS_VIEW.structureModel = nothing;
            const choose = cell => {
                display(original, seat); game.state = oldState;
                game.mode = 'placeTile'; game.pending = { handTile, tile: face.id, rotation: 1, cell };
                FS_VIEW.showSetupPreview(view.app, view, oldState, face, cell, 1);
                game.highlightSetupCells();
                return view.setupPreview;
            };
            const ringsMatch = () => {
                const actual = view.highlights.filter(r => r.isEnabled()).map(r => r.position.x + ':' + r.position.z).sort();
                const expected = newState.setup.legalCells.map(c => { const p = FS_VIEW.tilePos(view.app, c, view.metrics); return p.x + ':' + p.y; }).sort();
                return JSON.stringify(actual) === JSON.stringify(expected);
            };
            let preview = choose(common);
            game.onState(newState);
            if (game.mode !== 'placeTile' || !isCell(game.pending.cell, common) || view.setupPreview !== preview) return 'допустимая клетка или тайл зря сброшены';
            if (!ringsMatch()) return 'подсветка не обновилась после пропущенных снимков';
            preview = choose(lost);
            game.onState(newState);
            if (game.mode !== 'placeTile' || game.pending?.tile !== face.id || game.pending.rotation !== 1 || game.pending.cell !== null) return 'недопустимая клетка не снята или потерян тайл';
            if (view.setupPreview || !preview.rec.top.isDisposed() || !ringsMatch()) return 'прежний предпросмотр или подсветка остались';
            const picked = hit(fresh);
            if (!picked || picked.fs !== 'setupCell') return 'новую допустимую клетку нельзя выбрать';
            scene.pick = () => ({ hit: true, pickedMesh: { metadata: picked } });
            game.onClick(0, 0);
            if (!game.pending.cell || !isCell(game.pending.cell, fresh) || !view.setupPreview) return 'повторный выбор клетки не работает';
            game.confirmSetupTile();
            if (sent.length !== 1 || sent[0].tile !== face.id || sent[0].rotation !== 1 || !isCell(sent[0], fresh)) return 'подтверждение отправляет неверную постановку';
            const replay = FS_RULES.apply(copy(alternative), seat, sent[0]);
            if (!replay.ok) return 'сервер отклонил новую постановку: ' + replay.error;
            preview = choose(common);
            const withoutTile = copy(newState);
            withoutTile.setup.hand = withoutTile.setup.hand.filter(id => id !== handTile);
            game.onState(withoutTile);
            if (game.mode !== 'idle' || game.pending || view.setupPreview || !preview.rec.top.isDisposed()) return 'выбор тайла, которого больше нет в руке, остался';
        } finally {
            FSUI.show = oldShow; FS_VIEW.addFactionUnit = oldUnit; FS_VIEW.structureModel = oldStructure; scene.pick = oldPick;
        }
        return true;
    });
});

const chipItem = (key, x, y, z) => ({ key, x, y, z, hp: 3, morale: 2, dice: 2, label: key, routed: false });
const closePx = (a, b) => Number.isFinite(a) && Math.abs(a - b) < 0.15;

head('Модели деморализованных отрядов');

screen('mech-models-ui', 'шесть моделей Механикус соответствуют файлу начальных сил', () => {
    const folder = 'Warhammer/Адептус механикус/';
    const source = fs.readFileSync(path.join(ROOT, folder, 'Начальные силы.txt'), 'utf8');
    const listed = new Map();
    for (const line of source.split(/\r?\n/)) {
        const match = /^\d+\s+(.+?)\s+-\s+(.+\.obj)$/.exec(line.trim());
        if (match) listed.set(match[1], match[2]);
    }
    const names = {
        'скитарии': 'скитарии', 'крепкие-крейсеры': 'крейсеры', 'катафроны': 'катафоны',
        'онагры': 'онагры', 'боевые-ковчеги': 'боевые ковчеги', 'тяжелые-титаны': 'титана',
    };
    const models = FS_VIEW.FACTION_UNIT_MODELS['адептус-механикус'];
    if (listed.size !== 6 || !models || Object.keys(models).length !== 6) return 'ожидались шесть сопоставлений моделей';
    for (const [unit, sourceName] of Object.entries(names)) {
        const spec = models[unit], filename = listed.get(sourceName);
        if (!spec || spec[0] !== folder || spec[1] !== filename) return 'не совпадает модель: ' + unit;
        if (!fs.existsSync(path.join(ROOT, folder, filename))) return 'нет файла модели: ' + unit;
    }
    return true;
});

screen('unit-model-1', 'своя модель и окраска лежат на поверхности, выбираются и встают обратно', () => {
    return chipScene({}, ({ B, scene, view }) => {
        const app = view.app;
        Object.assign(app.location, { width: 800, height: 600, terrain: { heightAt: () => 11 } });
        // Проверяем настоящий update и загрузчик моделей; отключаем лишь саму
        // доску и кубики, не относящиеся к выбору и положению фигурок.
        const names = ['ensureTile', 'drawTile', 'updateSetupSlots', 'updatePlanets', 'inkMarker',
            'freeMarker', 'drawCombat', 'factionModel', 'factionModelMaterial', 'iconTexture'];
        const saved = Object.fromEntries(names.map(name => [name, FS_VIEW[name]]));
        const importMesh = B.ImportMeshAsync;
        const jobs = [];
        let ready = 0;
        try {
            FS_VIEW.ensureTile = () => ({ drawn: null });
            FS_VIEW.drawTile = FS_VIEW.updateSetupSlots = FS_VIEW.updatePlanets = nothing;
            // The markers keep their real bookkeeping (pieces); only the toon pipeline of World3D is replaced.
            FS_VIEW.inkMarker = nothing;
            FS_VIEW.freeMarker = (v, mesh) => mesh.dispose(false, false);
            FS_VIEW.drawCombat = (a, v, s) => { v.reinforceAnchors = []; FS_VIEW.drawUnitChips(a, v, s); };
            FS_VIEW.factionModelMaterial = (v, faction, color) => v.material('test-' + faction, color || '#777777');
            // Управляем моментом завершения импорта, как при медленной сети.
            // Реальный factionModel нормализует и кэширует полученные меши.
            B.ImportMeshAsync = (file, target, options) => ({ then(resolve) {
                const job = { file, target, options, resolve };
                jobs.push(job);
                return { catch() { return job; } };
            } });
            view.onModelReady = () => { ready++; };
            const rootOf = unit => (view.markers.find(m => m.mesh.metadata && m.mesh.metadata.unit === unit.id) || {}).mesh;
            const partsOf = root => root.getChildMeshes(false).filter(m => m.getTotalVertices() > 0);
            const near = (a, b) => Number.isFinite(a) && Math.abs(a - b) < 0.002;
            const bounds = root => root.getHierarchyBoundingVectors(true);
            const grounded = (unit, root) => {
                const p = view.unitPositions.get(unit.id), b = bounds(root);
                return p && near((b.min.x + b.max.x) / 2, p.x) && near(b.min.y, p.y)
                    && near((b.min.z + b.max.z) / 2, p.z);
            };
            const size = root => { const b = bounds(root); return b.max.subtract(b.min); };
            for (const kind of ['ground', 'ship']) {
                const { st } = chipBattle('unit-model-' + kind);
                const combat = st.combat;
                st.units = []; st.combat = null;
                const sys = st.systems.find(s => s.areas.some(a => kind === 'ground' ? !!a.world : !a.world));
                const area = sys.areas.find(a => kind === 'ground' ? !!a.world : !a.world);
                combat.system = sys.id; combat.pos = area.pos;
                st.players[0].palette = { primary: '#224466', secondary1: '#aa8855', secondary2: '#5588aa' };
                const ownId = kind === 'ground' ? 'гвардейцы' : 'крейсеры';
                const otherId = kind === 'ground' ? 'огрины' : 'линкоры';
                const enemyId = kind === 'ground' ? 'воины' : 'крейсеры-жнец';
                const own = FS_RULES.addUnit(st, 0, ownId, sys.id, area.pos);
                const other = FS_RULES.addUnit(st, 0, otherId, sys.id, area.pos);
                const enemy = FS_RULES.addUnit(st, 1, enemyId, sys.id, area.pos);
                for (const u of [own, other, enemy]) u.routed = true;
                view.modelCache.clear(); view.modelLoads.clear(); jobs.length = 0; ready = 0;
                if (view.structureModelCache) view.structureModelCache.clear();
                if (view.structureModelLoads) view.structureModelLoads.clear();
                FS_VIEW.update(app, view, st);
                const files = [own, other, enemy].map(u => FS_VIEW.FACTION_UNIT_MODELS[u.faction][u.unit][1]);
                if (files.some(file => !jobs.some(job => job.file === file))) {
                    return kind + ': деморализованные отряды не запросили свои OBJ';
                }
                const structureFiles = Object.values(FS_VIEW.STRUCTURE_MODELS);
                const unitJobs = jobs.filter(job => !structureFiles.includes(job.file)).length;
                // The moment the board is drawn, the models of ALL units of
                // every army and of all three structures are requested — so a
                // unit placed later appears as itself at once.
                for (const p of st.players) {
                    const faction = FS_CATALOG_SCREENS.faction(p.faction);
                    for (const def of (faction && faction.units) || []) {
                        const spec = FS_VIEW.FACTION_UNIT_MODELS[p.faction] && FS_VIEW.FACTION_UNIT_MODELS[p.faction][def.id];
                        if (!spec) continue;
                        if (!jobs.some(job => job.file === spec[1])) return kind + ': модель ' + p.faction + '/' + def.id + ' не запрошена сразу при отрисовке доски';
                    }
                }
                for (const file of structureFiles) {
                    if (!jobs.some(job => job.file === file)) return kind + ': модель строения не запрошена сразу при отрисовке доски: ' + file;
                }
                if (view.modelLoads.size !== unitJobs) return kind + ': запросы не ждут окончания загрузки';
                // Пока OBJ грузится, на столе НИЧЕГО нет: ни конуса, ни корабля-заменителя.
                for (const u of [own, other, enemy]) {
                    if (rootOf(u)) return kind + ': пока OBJ грузится, на столе стоит заменитель ' + u.unit;
                }
                const twin = FS_RULES.addUnit(st, 0, ownId, sys.id, area.pos);
                FS_VIEW.update(app, view, st);
                const jobsAfterTwin = jobs.length;
                if (jobs.length !== jobsAfterTwin) return kind + ': одинаковые отряды повторно запросили модель';
                if (rootOf(twin)) return kind + ': пока OBJ грузится, у нового отряда вырос заменитель ' + twin.unit;
                // Меши намеренно с несоосными и по-разному смещёнными началами.
                // Если повернуть их без нормализации, фигурка улетит или уйдёт
                // под поверхность; несколько частей проверяют общую границу.
                const shapes = [
                    { p: [60, -34, 28], size: [8, 22, 12] },
                    { p: [-75, 46, -24], size: [30, 12, 18] },
                    { p: [17, 91, 50], size: [14, 27, 9] },
                ];
                for (const job of jobs) {
                    // Structure OBJs are preloaded too; only the three unit files get the test shapes.
                    const shape = shapes[files.indexOf(job.file)] || { p: [0, 0, 0], size: [6, 10, 6] };
                    const [x, y, z] = shape.p, [w, h, d] = shape.size;
                    const body = B.MeshBuilder.CreateBox('body-' + job.file, { width: w, height: h, depth: d }, scene);
                    body.position.set(x, y, z);
                    const detail = B.MeshBuilder.CreateBox('detail-' + job.file, { width: w / 4, height: h / 4, depth: d / 4 }, scene);
                    detail.position.set(x + w / 3, y + h / 2, z);
                    job.resolve({ meshes: [body, detail] });
                }
                if (view.modelLoads.size || ready !== jobs.length) return kind + ': завершение импорта не обновляет модели';
                FS_VIEW.update(app, view, st);
                if (jobs.length !== jobsAfterTwin) return kind + ': одинаковые отряды повторно загрузили модель';
                for (const u of [own, other, enemy, twin]) {
                    const root = rootOf(u);
                    if (!root || root.name !== 'fs-unit-model-' + u.id) return kind + ': вместо OBJ нарисован заменитель ' + u.unit;
                    if (!grounded(u, root)) return kind + ': модель ' + u.unit + ' смещена или провалилась под поверхность';
                    if (!near(root.rotation.z, u.routed ? Math.PI / 2 : 0)) return kind + ': неверный наклон ' + u.unit;
                    const parts = partsOf(root);
                    if (parts.length !== 2 || parts.some(p => !p.isPickable || p.metadata.unit !== u.id
                        || p.metadata.system !== sys.id || p.metadata.pos !== area.pos)) return kind + ': модель ' + u.unit + ' нельзя выбрать';
                    const target = parts[0]; target.computeWorldMatrix(true);
                    const c = target.getBoundingInfo().boundingBox.centerWorld;
                    const hit = scene.pickWithRay(new B.Ray(new B.Vector3(c.x, c.y + 100, c.z), new B.Vector3(0, -1, 0)), mesh => mesh === target);
                    if (!hit || !hit.hit || hit.pickedMesh.metadata.unit !== u.id) return kind + ': луч выбора не попал в ' + u.unit;
                }
                const fallen = rootOf(own), upright = rootOf(twin), fp = partsOf(fallen), up = partsOf(upright);
                if (fp.some((p, i) => p.geometry !== up[i].geometry || p.material !== up[i].material)) {
                    return kind + ': деморализованный отряд потерял геометрию или цвета обычного';
                }
                if (partsOf(rootOf(other))[0].geometry === fp[0].geometry || partsOf(rootOf(enemy))[0].geometry === fp[0].geometry) {
                    return kind + ': разные типы или фракции получили одну модель';
                }
                const f = size(fallen), u = size(upright);
                if (!near(f.x, u.y) || !near(f.y, u.x) || !near(f.z, u.z)) return kind + ': модель не лежит на боку';
                // В кэше null означает, что OBJ не загрузился. После такой ошибки
                // на месте отряда снова НИЧЕГО нет — заменителей не бывает.
                const key = own.faction + ':' + kind + ':' + own.unit + ':' + FS_VIEW.paletteKey(st.players[0].palette);
                const cachedModel = view.modelCache.get(key);
                view.modelCache.set(key, null);
                FS_VIEW.update(app, view, st);
                if (rootOf(own)) return kind + ': после ошибки загрузки на столе остался заменитель';
                view.modelCache.set(key, cachedModel);
                FS_VIEW.update(app, view, st);
                if (!rootOf(own)) return kind + ': восстановленная модель не вернулась на стол';
                // В бою плашка должна принадлежать настоящей повёрнутой модели,
                // а не старому заменителю; после восстановления модель встаёт.
                st.combat = combat;
                FS_VIEW.update(app, view, st);
                for (const unit of [own, other, enemy]) {
                    const root = rootOf(unit), chip = view.unitChips.find(c => c.key.startsWith(unit.id + ':'));
                    if (!root || !grounded(unit, root) || !near(root.rotation.z, Math.PI / 2)) return kind + ': в бою модель сбилась с места';
                    if (!chip || chip.root !== root || !chip.routed || chip.morale !== 0) return kind + ': плашка не следует за деморализованным отрядом';
                }
                // Подкрепление тоже представлено фигуркой юнита. Проверяем
                // настоящий drawCombat: белые обычная и лежащая модели должны
                // использовать общую геометрию и оставаться на поверхности.
                const cached = FS_VIEW.factionModel(view, own.faction, kind, own.unit, st.players[0].palette);
                combat.dice = { attacker: [], defender: [] };
                combat.reinforce = { attacker: 2, defender: 0 };
                combat.reinforceFlipped = { attacker: [1], defender: [] };
                FS_VIEW.factionModel = () => cached;
                try { saved.drawCombat.call(FS_VIEW, app, view, st); }
                finally { FS_VIEW.factionModel = saved.factionModel; }
                const reinRoot = i => (view.markers.find(m => m.mesh.metadata && m.mesh.metadata.reinforceId === 'reinforce-attacker-' + i) || {}).mesh;
                for (const i of [0, 1]) {
                    const root = reinRoot(i), anchor = view.reinforceAnchors.find(a => a.side === 'attacker' && a.index === i);
                    if (!root || !anchor || !near(root.rotation.z, i ? Math.PI / 2 : 0)) return kind + ': подкрепление не перевернулось';
                    const b = bounds(root), parts = partsOf(root);
                    if (!near((b.min.x + b.max.x) / 2, anchor.x) || !near(b.min.y, anchor.y)
                        || !near((b.min.z + b.max.z) / 2, anchor.z)) return kind + ': подкрепление смещено или провалилось';
                    if (parts.length !== 2 || parts.some(p => !p.isPickable || p.metadata.reinforceId !== 'reinforce-attacker-' + i)) {
                        return kind + ': подкрепление нельзя выбрать';
                    }
                    const chip = view.unitChips.find(c => c.key.startsWith('rein:attacker:' + i + ':'));
                    if (!chip || chip.root !== root || chip.routed !== !!i) return kind + ': плашка потеряла подкрепление';
                }
                const standingRein = partsOf(reinRoot(0)), fallenRein = partsOf(reinRoot(1));
                if (fallenRein.some((p, i) => p.geometry !== standingRein[i].geometry || p.material !== standingRein[i].material)) {
                    return kind + ': подкрепления получили разные модели или окраску';
                }
                // Если модель подкрепления ещё загружается или не смогла
                // загрузиться, на её месте НИЧЕГО нет — диска-заменителя не бывает.
                FS_VIEW.update(app, view, st);
                FS_VIEW.factionModel = () => null;
                try { saved.drawCombat.call(FS_VIEW, app, view, st); }
                finally { FS_VIEW.factionModel = saved.factionModel; }
                for (const i of [0, 1]) {
                    if (reinRoot(i)) return kind + ': на месте незагруженного подкрепления вырос заменитель';
                }
                own.routed = false;
                FS_VIEW.update(app, view, st);
                const restored = rootOf(own), restoredChip = view.unitChips.find(c => c.key.startsWith(own.id + ':'));
                if (!restored || !near(restored.rotation.z, 0) || partsOf(restored)[0].geometry !== partsOf(rootOf(twin))[0].geometry
                    || !restoredChip || restoredChip.routed) return kind + ': восстановленный отряд не вернулся к обычной модели';
                st.combat = null;
                FS_VIEW.update(app, view, st);
                if (!grounded(own, rootOf(own))) return kind + ': восстановленный отряд стоит не на поверхности';
            }
            return true;
        } finally {
            B.ImportMeshAsync = importMesh;
            Object.assign(FS_VIEW, saved);
        }
    });
});

head('Доска: обновление не пересобирает неизменное');

// The real FSView.update over Babylon's NullEngine, as in the game. Only the painting
// of textures and tiles is replaced, and the OBJ import answers when the test says so:
// arrive() hands every waiting import two boxes, like a file that has just loaded.
function boardScene(check) {
    return chipScene({}, ({ B, scene, view }) => {
        const app = view.app;
        Object.assign(app.location, { width: 800, height: 600, terrain: { heightAt: (x, y) => Math.sin(x / 90) * 3 + Math.cos(y / 70) * 2 } });
        const originalTexture = B.DynamicTexture, importMesh = B.ImportMeshAsync;
        const saved = { drawTile: FS_VIEW.drawTile, planetMaterial: FS_VIEW.planetMaterial };
        const jobs = [];
        // A painting context that accepts every call.
        const painter = () => {
            const brush = new Proxy(function () {}, {
                get: (target, key) => key === 'measureText' ? () => ({ width: 10 }) : (key === 'width' ? 10 : brush),
                set: () => true, apply: () => brush,
            });
            return brush;
        };
        try {
            B.DynamicTexture = class extends B.Texture {
                constructor(name, size, sc) { super(null, sc); this.name = name; }
                getContext() { return painter(); }
                update() {}
            };
            FS_VIEW.drawTile = (v, sys, rec) => { rec.lastFace = sys.tile; };
            FS_VIEW.planetMaterial = (v, name) => {
                if (!v.planetMaterials.has(name)) {
                    const mat = part => new B.StandardMaterial('test-world:' + name + ':' + part, scene);
                    v.planetMaterials.set(name, { surface: mat('surface'), clouds: mat('clouds'), rim: mat('rim'), glow: mat('glow') });
                }
                return v.planetMaterials.get(name);
            };
            B.ImportMeshAsync = file => ({ then(resolve) {
                const job = { file, resolve };
                jobs.push(job);
                return { catch() { return job; } };
            } });
            const arrive = () => {
                const waiting = jobs.splice(0);
                for (const job of waiting) {
                    let h = 0;
                    for (const ch of String(job.file)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
                    const body = B.MeshBuilder.CreateBox('body-' + job.file, { width: 6 + h % 9, height: 10 + (h >> 3) % 20, depth: 5 + (h >> 7) % 8 }, scene);
                    body.position.set(h % 50 - 25, h % 31 - 15, h % 17 - 8);
                    const detail = B.MeshBuilder.CreateBox('detail-' + job.file, { size: 3 }, scene);
                    detail.position.set(body.position.x + 5, body.position.y + 8, body.position.z);
                    job.resolve({ meshes: [body, detail] });
                }
                return waiting.length;
            };
            // What the player would see of the markers: every root with its place, turn, size,
            // picking data and paint, with all the parts below it.
            const round = n => Math.round(n * 1000) / 1000;
            const paint = m => !m ? '' : [m.name, m.diffuseColor && m.diffuseColor.toHexString(), m.emissiveColor && m.emissiveColor.toHexString(),
                m.alpha, m.diffuseTexture ? m.diffuseTexture.name : ''].join('/');
            const look = node => {
                node.computeWorldMatrix(true);
                return { name: node.name, meta: JSON.stringify(node.metadata || null), at: Array.from(node.getWorldMatrix().m).map(round).join(','),
                    on: node.isEnabled(false), pick: !!node.isPickable, paint: paint(node.material),
                    parts: (node.getChildren ? node.getChildren() : []).map(look).sort((a, b) => (a.name + a.paint + a.at) < (b.name + b.paint + b.at) ? -1 : 1) };
            };
            const board = v => ({
                markers: v.markers.map(m => look(m.mesh)).sort((a, b) => (a.name + a.meta) < (b.name + b.meta) ? -1 : 1),
                units: JSON.stringify([...v.unitPositions].map(([k, p]) => [k, round(p.x), round(p.y), round(p.z)]).sort()),
                dice: JSON.stringify([...v.diePositions].map(([k, p]) => [k, round(p.x), round(p.y), round(p.z)]).sort()),
                anchors: JSON.stringify((v.reinforceAnchors || []).map(a => [a.side, a.index, a.routed, round(a.x), round(a.y), round(a.z)]).sort()),
                chips: JSON.stringify((v.unitChips || []).map(c => [c.key, round(c.x), round(c.y), round(c.z), c.root ? c.root.name : '']).sort()),
                // Combat pieces (attack/defence discs included) are retained in
                // `pieces`, not necessarily in the board marker list. Compare
                // their actual world transforms so a stale signature cannot
                // leave a token behind after its row moves.
                pieces: JSON.stringify([...(v.pieces || new Map()).entries()].map(([key, rec]) => [key,
                    (rec.markers || []).map(m => look(m.mesh)).sort((a, b) => a.name.localeCompare(b.name))]).sort((a, b) => a[0].localeCompare(b[0]))),
            });
            const differ = (a, b, where) => {
                if (a === null || typeof a !== 'object') return a === b ? null : where + ': ' + String(a).slice(0, 120) + ' ≠ ' + String(b).slice(0, 120);
                if (Array.isArray(a) && a.length !== (b || []).length) {
                    return where + ': число ' + a.length + ' ≠ ' + (b || []).length + ' (' + a.map(x => x.name).join(',').slice(0, 160) + ' | ' + (b || []).map(x => x.name).join(',').slice(0, 160) + ')';
                }
                for (const key of Object.keys(a)) { const d = differ(a[key], b[key], where + '.' + key); if (d) return d; }
                return null;
            };
            // The same state drawn from nothing by a fresh view: the answer the kept pieces must equal.
            const fresh = state => {
                const other = FS_VIEW.create(app);
                FS_VIEW.update(app, other, state);
                arrive();
                FS_VIEW.update(app, other, state);
                const answer = board(other);
                FS_VIEW.clearMarkers(other);
                return answer;
            };
            const roots = v => new Map(v.markers.map(m => [m.mesh.name, m.mesh]));
            // What happened to the pieces between two moments: the same object, a new one, or gone.
            const churn = (before, after) => ({
                built: [...after.keys()].filter(n => !before.has(n) || before.get(n) !== after.get(n)),
                gone: [...before.keys()].filter(n => !after.has(n)),
            });
            return check({ B, scene, view, app, arrive, board, differ, fresh, roots, churn });
        } finally {
            B.DynamicTexture = originalTexture; B.ImportMeshAsync = importMesh;
            Object.assign(FS_VIEW, saved);
        }
    });
}

screen('view-keep-1', 'неизменное на столе не строится заново: то же состояние — те же фигуры, шаг одного отряда — перестроен он один', () => {
    return boardScene(({ scene, view, app, arrive, board, differ, fresh, roots, churn }) => {
        const st = party('view-keep-1');
        st.units = []; st.structures = []; st.combat = null; st.order = null;
        st.phase = 'operations'; st.turn = 0;
        // A system with a world and two voids, and another one with a world.
        const s0 = st.systems.find(sys => sys.areas.some(a => a.world) && sys.areas.filter(a => !a.world).length >= 2);
        const s1 = st.systems.find(sys => sys !== s0 && sys.areas.some(a => a.world));
        const world0 = s0.areas.find(a => a.world), empty0 = s0.areas.filter(a => !a.world);
        const world1 = s1.areas.find(a => a.world);
        // The order tokens: a pile of two in the first system, a single one in the second.
        s0.tokens.push({ seat: 0, order: 'advance', faceUp: false }, { seat: 1, order: 'dominate', faceUp: true },
            { seat: 0, order: 'dominate', faceUp: false });
        s1.tokens.push({ seat: 1, order: 'advance', faceUp: false });
        const g1 = FS_RULES.addUnit(st, 0, 'гвардейцы', s0.id, world0.pos);
        const g2 = FS_RULES.addUnit(st, 0, 'гвардейцы', s0.id, world0.pos);
        const ship = FS_RULES.addUnit(st, 0, 'крейсеры', s0.id, empty0[0].pos);
        const warrior = FS_RULES.addUnit(st, 1, 'воины', s1.id, world1.pos);
        const factory = FS_RULES.addStructure(st, 0, 'factory', s0.id, world0.pos);
        const show = () => FS_VIEW.update(app, view, st);
        show();
        const first = roots(view);
        const meshes = scene.meshes.length;
        if (first.size < 8) return 'на столе всего ' + first.size + ' фигур: сцена пуста?';
        // Жетоны двух разных приказов одной фракции: снизу у каждого знак его приказа, а не общий.
        const under = i => scene.getMeshByName('fs-tok-bottom-' + s0.id + '-' + i);
        if (!under(0) || !under(2)) return 'у жетонов нет нижней стороны';
        if (under(0).material.diffuseTexture === under(2).material.diffuseTexture) {
            return 'жетоны разных приказов одной фракции показывают снизу один и тот же знак';
        }
        // 1. Тот же снимок ещё раз: ни одна фигура не построена и не убрана.
        show();
        let moved = churn(first, roots(view));
        if (moved.built.length || moved.gone.length || scene.meshes.length !== meshes) {
            return 'то же состояние перестроило фигуры: ' + moved.built.concat(moved.gone).join(', ') + ', мешей ' + meshes + ' → ' + scene.meshes.length;
        }
        // 2. Модели загрузились: запасные фигурки отрядов и строений заменены настоящими, остальное осталось.
        if (!arrive()) return 'ни одна модель не запрошена';
        const before = roots(view);
        show();
        const arrived = roots(view);
        moved = churn(before, arrived);
        for (const u of [g1, g2, ship, warrior]) {
            const root = arrived.get('fs-unit-model-' + u.id);
            if (!root) return 'после загрузки OBJ отряд ' + u.id + ' остался запасной фигуркой: ' + [...arrived.keys()].filter(n => n.includes(u.id)).join(',');
            if (!moved.built.includes('fs-unit-model-' + u.id)) return 'модель отряда ' + u.id + ' не новая';
        }
        if (!moved.built.includes('fs-structure-' + factory.id)) return 'модель строения не заменила запасную фигурку';
        const rest = moved.built.filter(n => !n.startsWith('fs-unit-model-') && !n.startsWith('fs-structure-'));
        if (rest.length) return 'загрузка моделей отрядов пересобрала лишнее: ' + rest.join(', ');
        // 3. Опять то же состояние — теперь уже с моделями — ничего не строит.
        const modelled = roots(view);
        show();
        moved = churn(modelled, roots(view));
        if (moved.built.length || moved.gone.length) return 'повтор с моделями перестроил: ' + moved.built.concat(moved.gone).join(', ');
        // 4. Один отряд идёт в соседнюю пустоту: его фигурка та же, но стоит на новом месте с новыми данными для выбора.
        const old = { ...view.unitPositions.get(g1.id) };
        g1.area = empty0[1].pos;
        const kept = roots(view);
        show();
        moved = churn(kept, roots(view));
        if (moved.built.length || moved.gone.length) return 'шаг одного отряда перестроил: ' + moved.built.concat(moved.gone).join(', ');
        const walker = roots(view).get('fs-unit-model-' + g1.id);
        if (walker.metadata.pos !== empty0[1].pos || walker.getChildMeshes(false).some(m => m.metadata.pos !== empty0[1].pos)) {
            return 'после шага данные для выбора остались от прежней области: ' + JSON.stringify(walker.metadata);
        }
        const now = view.unitPositions.get(g1.id);
        if (Math.hypot(now.x - old.x, now.z - old.z) < 5) return 'отряд не сдвинулся на столе';
        let issue = differ(board(view), fresh(st), 'после шага');
        if (issue) return issue;
        // 5. Отряд погиб: убрана одна его фигурка, остальные не тронуты.
        st.units = st.units.filter(u => u !== g2);
        const standing = roots(view);
        show();
        moved = churn(standing, roots(view));
        if (moved.built.length || moved.gone.join() !== 'fs-unit-model-' + g2.id) return 'гибель одного отряда: построено ' + moved.built.join(',') + ', убрано ' + moved.gone.join(',');
        if (!standing.get('fs-unit-model-' + g2.id).isDisposed()) return 'фигурка погибшего отряда не уничтожена';
        // 6. Перевернули один жетон приказа: заново строится стопка этой системы, и только она.
        const pile = st.systems.find(sys => sys.tokens.length);
        if (!pile) return 'на карте нет жетонов приказов';
        pile.tokens[0].faceUp = !pile.tokens[0].faceUp;
        const flat = roots(view);
        show();
        moved = churn(flat, roots(view));
        const names = pile.tokens.map((t, i) => 'fs-tok-' + pile.id + '-' + i);
        if (moved.gone.length || moved.built.slice().sort().join() !== names.slice().sort().join()) {
            return 'жетон приказа: построено ' + moved.built.join(',') + ', ждали стопку ' + names.join(',');
        }
        issue = differ(board(view), fresh(st), 'после жетона');
        if (issue) return issue;
        // 7. Шторм сходил, потом его выбрали: перестраивается только он.
        const [storm, calm] = st.storms;
        for (const [label, change] of [['сходил', () => { storm.moved = true; }], ['выбран', () => { view.stormPending = calm.id; }]]) {
            const quiet = roots(view);
            change();
            show();
            moved = churn(quiet, roots(view));
            const wanted = 'fs-storm-' + (label === 'выбран' ? calm.id : storm.id);
            if (moved.gone.length || moved.built.join() !== wanted) return 'шторм ' + label + ': построено ' + moved.built.join(',') + ', ждали ' + wanted;
        }
        // 8. Тайл сдвинулся: стол меряется заново, и всё, что стоит на тайлах, встаёт по-новому, как у свежего вида.
        view.stormPending = null;
        // Move the tile that actually carries attack/defence markers; moving an
        // empty tile would let a stale marker pass unnoticed.
        s0.col += 3;
        show();
        issue = differ(board(view), fresh(st), 'после сдвига тайла');
        if (issue) return issue;
        return true;
    });
});

screen('view-keep-2', 'на каждом шаге партии с боем доска из сохранённых фигур совпадает с доской, собранной с нуля (кубики, жетоны, подкрепления, модели)', () => {
    return boardScene(({ view, app, arrive, board, differ }) => {
        const ref = FS_VIEW.create(app);
        const R = FS_RULES;
        const st = R.newGame({ seed: 6, rounds: 8, players: [{ faction: 'орки', name: 'P0' }, { faction: 'космодесант', name: 'P1' }], interactiveSetup: false });
        const bots = st.players.map(p => FS_BOT_SCREENS.create({ seat: p.seat, seed: 'view-keep-2', level: 'veteran', persona: null }));
        let fights = 0, dice = 0, tokens = 0, tokensShifted = false;
        for (let step = 1; step <= 70; step++) {
            const seat = R.activeSeat(st);
            const move = bots[seat].next(R.view(st, seat));
            if (!move) return 'бот не нашёл хода на шаге ' + step;
            if (move.advance) R.advanceCombatSteps(st);
            else for (const cmd of (move.tries || [move.cmd])) { const res = R.apply(st, seat, cmd); if (res && res.ok !== false) break; }
            const json = JSON.parse(JSON.stringify(R.view(st, 0)));
            // Подкрепления и перевёрнутые жетоны в бою: партия до них за 70 шагов не доходит.
            if (json.combat) {
                fights++;
                // Include actual card-gained combat cubes so the board has the
                // attack/defence discs whose position signature is under test.
                json.combat.tokens = { attacker: { att: 1, def: 1 }, defender: { att: 0, def: 0 } };
                json.combat.reinforce = { attacker: 1 + step % 3, defender: step % 2 };
                json.combat.reinforceFlipped = { attacker: step % 2 ? [0] : [], defender: [] };
                const d = json.combat.dice || {};
                dice += (d.attacker || []).length + (d.defender || []).length;
                tokens += json.combat.reinforce.attacker + json.combat.reinforce.defender;
            }
            const compare = (what, shown) => {
                FS_VIEW.update(app, view, JSON.parse(JSON.stringify(shown)));
                FS_VIEW.clearMarkers(ref);
                FS_VIEW.update(app, ref, JSON.parse(JSON.stringify(shown)));
                return differ(board(view), board(ref), 'шаг ' + step + ' (' + (move.label || 'advance') + ')' + what);
            };
            let issue = compare('', json);
            if (issue) return issue;
            // Shift the actual combat tile while attack/defence tokens are on it.
            // This must invalidate their position signature and agree with a
            // freshly built view; otherwise stale tokens can remain behind.
            if (json.combat && !tokensShifted) {
                const shifted = JSON.parse(JSON.stringify(json));
                const battleTile = shifted.systems.find(sys => sys.id === shifted.combat.system);
                if (!battleTile) return 'бой без системы для проверки сдвига жетонов';
                battleTile.col += 3;
                const probeEntry = [...view.pieces.entries()].find(([key]) => key.startsWith('cube:'));
                const probeKey = probeEntry && probeEntry[0];
                const probe = probeEntry && probeEntry[1];
                if (!probe) return 'боевой жетон атаки/защиты не создан для проверки сдвига';
                const beforeSig = probe.sig;
                issue = compare(', сдвиг боевой системы', shifted);
                if (issue) return issue;
                const afterSig = view.pieces.get(probeKey)?.sig;
                if (afterSig === beforeSig) return 'подпись боевого жетона не учитывает сдвиг его позиции';
                tokensShifted = true;
            }
            // Следующий раунд с теми же гранями на тех же местах: кубик снова летит, как у пересобранного вида.
            if (json.combat && ((json.combat.dice || {}).attacker || []).length) {
                const again = JSON.parse(JSON.stringify(json));
                again.combat.round = (again.combat.round || 1) + 1;
                issue = compare(', следующий раунд', again);
                if (issue) return issue;
            }
            // Кубики летят по кадрам; модели приходят между шагами, как по сети.
            for (let tick = 0; tick < 5; tick++) { FS_VIEW.tweenTick(view); FS_VIEW.tweenTick(ref); }
            arrive();
        }
        if (fights < 5 || dice < 5 || tokens < 5) return 'партия не дошла до боя с кубиками: боёв ' + fights + ', кубиков ' + dice + ', подкреплений ' + tokens;
        return true;
    });
});

screen('view-keep-3', 'кубик летит в том же узле, пока перестраивается остальное: шаг чужого отряда его не трогает, сдвиг ряда не обрывает полёт', () => {
    return boardScene(({ scene, view, app, roots, churn }) => {
        const R = FS_RULES;
        const st = R.newGame({ seed: 3, rounds: 8, players: [{ faction: 'орки', name: 'P0' }, { faction: 'космодесант', name: 'P1' }], interactiveSetup: false });
        const bots = st.players.map(p => FS_BOT_SCREENS.create({ seat: p.seat, seed: 'equiv|3', level: 'veteran', persona: null }));
        // The first state of the game that has dice on the table.
        let json = null;
        for (let step = 0; step < 700 && !json; step++) {
            const seat = R.activeSeat(st);
            const move = bots[seat].next(R.view(st, seat));
            if (!move) break;
            if (move.advance) R.advanceCombatSteps(st);
            else for (const cmd of (move.tries || [move.cmd])) { const res = R.apply(st, seat, cmd); if (res && res.ok !== false) break; }
            const v = JSON.parse(JSON.stringify(R.view(st, 0)));
            const d = v.combat && v.combat.dice;
            if (d && (d.attacker || []).length >= 2) json = v;
        }
        if (!json) return 'в партии не нашлось боя с кубиками';
        const copy = () => JSON.parse(JSON.stringify(json));
        const show = state => FS_VIEW.update(app, view, state);
        const die = (side, i) => scene.getTransformNodeByName('fs-die-' + side + '-' + i);
        const flights = () => [...view.flights.entries()];
        const tick = n => { for (let k = 0; k < n; k++) FS_VIEW.tweenTick(view); };
        show(copy());
        const total = ['attacker', 'defender'].reduce((n, side) => n + json.combat.dice[side].length, 0);
        if (view.flights.size !== total) return 'кубиков ' + total + ', полётов ' + view.flights.size;
        tick(10);
        const t0 = new Map(flights().map(([key, f]) => [key, f.t]));
        if (![...t0.values()].every(t => t > 0 && t < 1)) return 'полёт не идёт: ' + [...t0.values()].join(', ');
        const seen = new Map(['attacker', 'defender'].flatMap(side => json.combat.dice[side].map((_, i) => [side + i, die(side, i)])));
        // 1. Шагнул чужой отряд: кубики те же узлы, полёты не сброшены.
        const other = copy();
        const walker = other.units.find(u => u.system !== other.combat.system && other.systems.find(sys => sys.id === u.system).areas.length > 1);
        if (!walker) return 'нет отряда вне боя';
        walker.area = other.systems.find(sys => sys.id === walker.system).areas.map(a => a.pos).find(pos => pos !== walker.area);
        show(other);
        for (const [key, node] of seen) {
            const now = die(key.replace(/\d+$/, ''), Number(key.match(/\d+$/)[0]));
            if (now !== node || node.isDisposed()) return 'шаг чужого отряда перестроил кубик ' + key;
        }
        for (const [key, f] of flights()) if (f.t !== t0.get(key)) return 'полёт ' + key + ' сброшен: ' + t0.get(key) + ' → ' + f.t;
        // 2. Прибавился ещё кубик атакующего: ряд сдвинулся, его кубики перестроены на лету — но летят, а не стоят.
        const more = copy();
        more.combat.dice.attacker.push('att');
        show(more);
        const grown = more.combat.dice.attacker.length;
        for (let i = 0; i < grown; i++) {
            const node = die('attacker', i);
            if (!node || node.isDisposed()) return 'кубика ' + i + ' атакующего нет после сдвига ряда';
        }
        const live = new Set(flights().map(([, f]) => f.node));
        for (const [key, f] of flights()) {
            if (!f.done && (!f.node || f.node.isDisposed())) return 'полёт ' + key + ' ведёт уничтоженный узел';
            if (f.t < t0.get(key)) return 'полёт ' + key + ' откатился: ' + t0.get(key) + ' → ' + f.t;
        }
        if (live.size < total) return 'у части кубиков нет своего узла в полёте';
        tick(5);
        const moving = flights().filter(([key, f]) => !f.done && f.node.position.y > view.diePositions.get(key.split(':').slice(2, 4).join(':')).y + 1);
        if (!moving.length) return 'после сдвига ряда ни один кубик не в воздухе';
        // 3. Полёты закончились: кубики лежат ровно там, где их место на столе.
        tick(120);
        for (const [key, f] of flights()) {
            if (!f.done) return 'полёт ' + key + ' не закончился';
            const rest = view.diePositions.get(key.split(':').slice(2, 4).join(':'));
            const at = f.node.position;
            if (Math.hypot(at.x - rest.x, at.y - rest.y, at.z - rest.z) > 0.01) return 'кубик ' + key + ' лёг не на своё место';
        }
        // 4. Лежащие кубики шаг чужого отряда снова не трогает.
        const settled = roots(view);
        const again = copy();
        again.combat.dice.attacker.push('att');
        again.units = more.units;
        const walker2 = again.units.find(u => u.id !== walker.id && u.system !== again.combat.system);
        walker2.area = again.systems.find(sys => sys.id === walker2.system).areas.map(a => a.pos).find(pos => pos !== walker2.area);
        show(again);
        const moved = churn(settled, roots(view));
        const dice = moved.built.concat(moved.gone).filter(name => name.startsWith('fs-die-'));
        if (dice.length) return 'шаг чужого отряда тронул лежащие кубики: ' + dice.join(', ');
        return true;
    });
});

screen('faction-flags-1', 'у каждой фракции свой флаг-иконка; закрытый жетон приказа показывает его, а жетон цели — знамя цвета фракции на подставке того же цвета', () => {
    const factionIds = FS_CATALOG_SCREENS.factions.map(f => f.id);
    const sigils = factionIds.map(id => FS_ICONS_SCREENS.factionSigil(id));
    if (new Set(sigils).size !== factionIds.length) return 'у фракций повторяются иконки: ' + sigils.join(', ');
    for (const id of factionIds) if (!FS_ICONS_SCREENS.svg(FS_ICONS_SCREENS.factionSigil(id))) return id + ': иконка не рисуется';
    return boardScene(({ scene, view, app }) => {
        const st = party('faction-flags');
        // Make the players' paints deliberately different from the faction
        // colours: the objective token must still be faction-coloured.
        st.players.forEach((p, i) => { p.color = i % 2 ? '#ff00ff' : '#00ffff'; });
        const sys = st.systems.find(s => s.areas.some(a => a.world));
        const owner = st.players.find(p => p.faction === 'имперская-гвардия') || st.players[0];
        sys.tokens.push({ seat: owner.seat, order: 'advance', faceUp: false });
        FS_VIEW.update(app, view, st);

        for (const o of st.objectives) {
            const plinth = scene.getMeshByName('fs-objective-plinth-' + o.id);
            const face = scene.getMeshByName('fs-objective-face-' + o.id);
            const cloth = scene.getMeshByName('fs-objective-flagcloth-' + o.id);
            if (!plinth || !face || !cloth) return 'жетон цели ' + o.id + ' собран не полностью';
            const color = String(FS_CATALOG_SCREENS.factionColor(o.faction)).toLowerCase();
            const paint = mesh => String(mesh.material && mesh.material.diffuseColor.toHexString()).toLowerCase();
            if (paint(plinth) !== color) return o.faction + ': подставка ' + paint(plinth) + ' вместо ' + color;
            if (paint(face) !== color) return o.faction + ': медальон ' + paint(face) + ' вместо ' + color;
            // The whole print (cloth colour, folds and crest) is baked into one
            // opaque texture: no transparent emblem plane can become a black hole.
            if (!cloth.material.diffuseTexture || cloth.material.diffuseTexture.name !== 'fs-objective-flag-' + o.faction) {
                return o.faction + ': на флаге нет иконки фракции';
            }
            if (cloth.material.useAlphaFromDiffuseTexture) return o.faction + ': флаг снова собран из прозрачной наклейки';
            for (const mesh of [plinth, face, cloth]) {
                const e = mesh.material.emissiveColor;
                if (e && e.r + e.g + e.b > 0.001) return o.faction + ': жетон цели светится';
            }
        }

        const top = scene.getMeshByName('fs-tok-top-' + sys.id + '-' + (sys.tokens.length - 1));
        if (!top || !top.material.diffuseTexture) return 'у закрытого жетона приказа нет лица';
        if (top.material.diffuseTexture.name !== 'fs-faction-' + owner.faction) {
            return 'закрытый жетон приказа показывает не флаг фракции: ' + top.material.diffuseTexture.name;
        }
        const body = scene.getMeshByName('fs-tok-body-' + sys.id + '-' + (sys.tokens.length - 1));
        if (body && body.material.emissiveColor && body.material.emissiveColor.r + body.material.emissiveColor.g + body.material.emissiveColor.b > 0.001) {
            return 'жетон приказа светится';
        }
        return true;
    });
});

screen('coal-objective-team-1', 'жетоны цели «Коалиции» имеют общий цвет и знак команды независимо от фракции; вне «Коалиции» цель остаётся фракционной, в том числе в «2×2»', () => {
    return boardScene(({ scene, view, app }) => {
        const players = ['эльдары', 'орки', 'тираниды', 'некроны'].map((faction, i) => ({ faction, name: 'И' + i, id: 'p' + i }));
        const slotsFor = state => {
            const seen = new Set(), slots = [];
            for (const sys of state.systems) for (const area of sys.areas) {
                if (!area.world || !area.world.objective || seen.has(sys.id)) continue;
                seen.add(sys.id);
                slots.push({ system: sys.id, area: area.pos });
            }
            return slots;
        };
        const paint = mesh => String(mesh && mesh.material && mesh.material.diffuseColor.toHexString()).toLowerCase();
        const coal = FS_RULES.newReadyGame({ seed: 'coal-objective-team', players, teams: [0, 1, 0, 1], coalition: { map: 1 } });
        coal.players.forEach((player, i) => { player.color = i % 2 ? '#ff00ff' : '#00ffff'; });
        const coalSlots = slotsFor(coal);
        if (coalSlots.length < 3) return 'для проверки целей «Коалиции» нашлось систем с подходящими мирами: ' + coalSlots.length;
        coal.objectives = [
            { id: 'coal-team-a-ork', team: 0, faction: coal.players[1].faction, ...coalSlots[0] },
            { id: 'coal-team-a-necron', team: 0, faction: coal.players[3].faction, ...coalSlots[1] },
            { id: 'coal-team-b-eldar', team: 1, faction: coal.players[0].faction, ...coalSlots[2] },
        ];
        FS_VIEW.update(app, view, coal);
        const drawn = coal.objectives.map(objective => {
            const plinth = scene.getMeshByName('fs-objective-plinth-' + objective.id);
            const face = scene.getMeshByName('fs-objective-face-' + objective.id);
            const cloth = scene.getMeshByName('fs-objective-flagcloth-' + objective.id);
            return { objective, plinth, face, cloth };
        });
        for (const record of drawn) {
            const { objective, plinth, face, cloth } = record;
            if (!plinth || !face || !cloth) return 'жетон команды ' + objective.team + ' собран не полностью';
            const expected = String(ctx.FS_RULES_CONFIG.TEAM_COLORS[objective.team]).toLowerCase();
            if (paint(plinth) !== expected || paint(face) !== expected) return 'команда ' + objective.team + ': цвета подставки/медальона ' + paint(plinth) + '/' + paint(face) + ', ждали ' + expected;
            if (!cloth.material.diffuseTexture || cloth.material.diffuseTexture.name !== 'fs-objective-team-flag-' + objective.team) {
                return 'команда ' + objective.team + ': на флаге нет общего знака команды';
            }
            if (cloth.material.useAlphaFromDiffuseTexture) return 'флаг команды снова собран из прозрачной наклейки';
        }
        const sameTeam = drawn.filter(record => record.objective.team === 0);
        if (new Set(sameTeam.map(record => record.objective.faction)).size !== 2) return 'тест не создал для одной команды жетоны двух разных фракций';
        if (new Set(sameTeam.map(record => record.plinth.material)).size !== 1
            || new Set(sameTeam.map(record => record.face.material)).size !== 1
            || new Set(sameTeam.map(record => record.cloth.material)).size !== 1) return 'жетоны одной команды используют разные материалы';
        if (sameTeam[0].cloth.material.diffuseTexture === drawn.find(record => record.objective.team === 1).cloth.material.diffuseTexture) return 'у разных команд один и тот же флаг';
        // The ordinary 2×2 mode still follows the faction print, not team or player paint.
        const standard = FS_RULES.newReadyGame({ seed: 'team-objective-faction', players, teams: [0, 1, 0, 1] });
        standard.players.forEach((player, i) => { player.color = i % 2 ? '#ff00ff' : '#00ffff'; });
        const standardSlots = slotsFor(standard);
        if (standardSlots.length < 2) return 'для проверки «2×2» нашлось подходящих миров: ' + standardSlots.length;
        standard.objectives = [0, 1].map(seat => ({
            id: 'team-faction-' + seat, seat, faction: standard.players[seat].faction, ...standardSlots[seat],
        }));
        FS_VIEW.update(app, view, standard);
        for (const objective of standard.objectives) {
            const plinth = scene.getMeshByName('fs-objective-plinth-' + objective.id);
            const cloth = scene.getMeshByName('fs-objective-flagcloth-' + objective.id);
            const expected = String(FS_CATALOG_SCREENS.factionColor(objective.faction)).toLowerCase();
            if (!plinth || paint(plinth) !== expected) return 'в «2×2» жетон ' + objective.faction + ' не сохранил цвет фракции';
            if (!cloth || !cloth.material.diffuseTexture || cloth.material.diffuseTexture.name !== 'fs-objective-flag-' + objective.faction) {
                return 'в «2×2» жетон ' + objective.faction + ' не сохранил фракционный флаг';
            }
        }
        return true;
    });
});

screen('coal-order-token-letter-1', 'закрытая сторона жетона приказа «Коалиции» — буква команды, а не герб одного игрока; вне «Коалиции» — герб фракции', () => {
    return boardScene(({ scene, view, app }) => {
        const players = ['эльдары', 'орки', 'тираниды', 'некроны'].map((faction, i) => ({ faction, name: 'И' + i, id: 'p' + i }));
        const coal = FS_RULES.newReadyGame({ seed: 'coal-order-letter', players, teams: [0, 1, 0, 1], coalition: { map: 1 } });
        const sys = coal.systems[0];
        sys.tokens = [
            { seat: 0, order: 'advance', faceUp: false },
            { seat: 2, order: 'deploy', faceUp: false },
            { seat: 1, order: 'dominate', faceUp: true },
        ];
        FS_VIEW.update(app, view, coal);
        const texName = i => {
            const mesh = scene.getMeshByName('fs-tok-top-' + sys.id + '-' + i);
            return mesh && mesh.material.diffuseTexture && mesh.material.diffuseTexture.name;
        };
        if (texName(0) !== 'fs-order-team-0') return 'жетон места 0 без буквы команды А: ' + texName(0);
        if (texName(1) !== 'fs-order-team-0') return 'жетон союзника без буквы команды А: ' + texName(1);
        if (texName(2) !== 'fs-order-dominate') return 'открытый жетон потерял знак приказа: ' + texName(2);
        const bodyPaint = i => {
            const mesh = scene.getMeshByName('fs-tok-body-' + sys.id + '-' + i);
            return mesh && String(mesh.material.diffuseColor.toHexString()).toLowerCase();
        };
        const teamA = String(ctx.FS_RULES_CONFIG.TEAM_COLORS[0]).toLowerCase();
        const teamB = String(ctx.FS_RULES_CONFIG.TEAM_COLORS[1]).toLowerCase();
        if (bodyPaint(0) !== teamA || bodyPaint(1) !== teamA) return 'тела жетонов команды А не командного цвета: ' + bodyPaint(0) + ' / ' + bodyPaint(1) + ', ждали ' + teamA;
        if (bodyPaint(2) !== teamB) return 'тело жетона команды Б не командного цвета: ' + bodyPaint(2);
        const plain = FS_RULES.newReadyGame({ seed: 'order-faction-face', players, teams: [0, 1, 0, 1] });
        const psys = plain.systems[0];
        psys.tokens = [{ seat: 1, order: 'advance', faceUp: false }];
        FS_VIEW.update(app, view, plain);
        const mesh = scene.getMeshByName('fs-tok-top-' + psys.id + '-0');
        const name = mesh && mesh.material.diffuseTexture && mesh.material.diffuseTexture.name;
        if (name !== 'fs-faction-' + plain.players[1].faction) return 'вне «Коалиции» закрытая сторона не фракционная: ' + name;
        return true;
    });
});

screen('coal-pile-plaque-1', 'окно стопки в коалиции: только команда без игрока и командный цвет точки; кнопки — «Вскрыть» и «В колоду событий», «Отмена» нет; в «2×2» написаны и команда, и игрок', () => {
    return boardScene(({ view, app }) => {
        const players = ['эльдары', 'орки', 'тираниды', 'некроны'].map((faction, i) => ({ faction, name: 'И' + i, id: 'p' + i }));
        const sent = [];
        const pile = (teams, coalition) => {
            const st = FS_RULES.newReadyGame({ seed: 'coal-pile-plaque', players, teams, ...(coalition ? { coalition: { map: 1 } } : {}) });
            const sys = st.systems[0];
            sys.tokens = [
                { seat: 1, order: 'advance', faceUp: false },
                { seat: 2, order: 'deploy', faceUp: false },
                { seat: 0, order: 'dominate', faceUp: false },
            ];
            st.phase = 'operations'; st.turn = 0; st.order = null;
            const state = FS_RULES.view(st, 0);
            const game = Object.create(FS_GAME.prototype);
            Object.assign(game, { app, view, state, mode: 'order', pending: { system: sys.id }, status: '', refresh: nothing, net: { cmd: c => sent.push(c) } });
            return { info: game.plaqueInfo(state), sys };
        };
        const coal = pile([0, 1, 0, 1], true);
        if (!coal.info || !coal.info.view.stack) return 'плашка стопки коалиции не собрана';
        const rows = coal.info.view.stack;
        if (rows.length !== 3) return 'в стопке коалиции ' + rows.length + ' строк';
        if (rows[0].who !== 'Команда α' || rows[0].kind !== FS_RULES.orderName('dominate') || !rows[0].top) return 'верхняя строка коалиции: ' + JSON.stringify(rows[0]);
        if (rows[1].who !== 'Команда α' || rows[1].kind !== FS_RULES.orderName('deploy')) return 'строка союзника в коалиции не целиком командная: ' + JSON.stringify(rows[1]);
        if (rows[2].who !== 'Команда β' || rows[2].kind !== null) return 'чужая строка в коалиции: ' + JSON.stringify(rows[2]);
        const teamColor = String(ctx.FS_RULES_CONFIG.TEAM_COLORS[0]).toLowerCase();
        if (String(rows[0].color).toLowerCase() !== teamColor || String(rows[1].color).toLowerCase() !== teamColor) return 'точки своих жетонов не командного цвета: ' + rows.map(r => r.color).join('|');
        const labels = coal.info.view.actions.map(a => a.label);
        if (labels.join('|') !== 'Вскрыть|В колоду событий') return 'кнопки окна стопки: ' + labels.join('|');
        coal.info.view.actions[0].onClick();
        if (JSON.stringify(sent[sent.length - 1]) !== JSON.stringify({ type: 'resolveOrder', system: coal.sys.id })) return 'кнопка «Вскрыть» не послала resolveOrder: ' + JSON.stringify(sent);
        const plain = pile([0, 1, 0, 1], false);
        const prow = plain.info.view.stack;
        if (prow[0].who !== 'команда α · И0') return 'в «2×2» верхняя строка без команды и игрока: ' + prow[0].who;
        if (prow[2].who !== 'команда β · И1' || prow[2].kind !== null) return 'в «2×2» чужая строка: ' + JSON.stringify(prow[2]);
        if (prow[1].kind !== FS_RULES.orderName('deploy')) return 'в «2×2» вид жетона союзника скрыт: ' + JSON.stringify(prow[1]);
        // In 2×2 the ally sees the kind but gets no reveal buttons on a partner pile.
        const mateBlind = (() => {
            const st = FS_RULES.newReadyGame({ seed: 'team-pile-mate', players, teams: [0, 1, 0, 1] });
            const sys3 = st.systems[0];
            sys3.tokens = [{ seat: 2, order: 'deploy', faceUp: false }];
            st.phase = 'operations'; st.turn = 0; st.order = null;
            return { state: FS_RULES.view(st, 0), sys: sys3 };
        })();
        const blindGame = Object.create(FS_GAME.prototype);
        Object.assign(blindGame, { app, view, state: mateBlind.state, mode: 'order', pending: { system: mateBlind.sys.id }, status: '', refresh: nothing, net: { cmd: c => sent.push(c) } });
        const blindInfo = blindGame.plaqueInfo(mateBlind.state);
        if (!blindInfo.view.stack || blindInfo.view.stack[0].kind !== FS_RULES.orderName('deploy')) return 'в «2×2» вид верхнего жетона союзника в окне стопки скрыт: ' + JSON.stringify(blindInfo.view.stack);
        if (blindInfo.view.actions.length) return 'в «2×2» союзнику показаны кнопки вскрытия чужого жетона: ' + blindInfo.view.actions.map(a => a.label).join('|');
        // The partner opens the owner's token on his own turn (coalition only).
        const mateState = (() => {
            const st = FS_RULES.newReadyGame({ seed: 'coal-pile-mate', players, teams: [0, 1, 0, 1], coalition: { map: 1 } });
            const sys2 = st.systems[0];
            sys2.tokens = [{ seat: 0, order: 'dominate', faceUp: false }];
            st.phase = 'operations'; st.turn = 2; st.order = null;
            return { state: FS_RULES.view(st, 2), sys: sys2 };
        })();
        const mateGame = Object.create(FS_GAME.prototype);
        Object.assign(mateGame, { app, view, state: mateState.state, mode: 'order', pending: { system: mateState.sys.id }, status: '', refresh: nothing, net: { cmd: c => sent.push(c) } });
        const mateInfo = mateGame.plaqueInfo(mateState.state);
        const mateLabels = mateInfo.view.actions.map(a => a.label);
        if (mateLabels.join('|') !== 'Вскрыть|В колоду событий') return 'союзнику не показаны кнопки вскрытия чужого жетона: ' + mateLabels.join('|');
        mateInfo.view.actions[0].onClick();
        if (JSON.stringify(sent[sent.length - 1]) !== JSON.stringify({ type: 'resolveOrder', system: mateState.sys.id })) return 'вскрытие союзником не послало resolveOrder: ' + JSON.stringify(sent);
        return true;
    });
});

screen('coal-matte-1', 'фигуры командной партии матовые: флаги, жетоны приказов и целей не светятся ни в командной партии, ни в обычной', () => {
    const four = ['эльдары', 'орки', 'некроны', 'тираниды'].map((faction, i) => ({ faction, name: 'И' + i, id: 'p' + i }));
    // What the player would see of the pieces of a table: every material of the flags, the objective gems, the order
    // tokens and the loaded unit miniatures, and how many of them give light of their own. Units are OBJ miniatures
    // now — they arrive without any stand-in mesh and never glow in either mode, once their models have loaded.
    const lights = state => boardScene(({ scene, view, app, arrive }) => {
        const sys = state.systems.find(s => s.areas.some(a => a.world));
        sys.tokens.push({ seat: 0, order: 'advance', faceUp: false }, { seat: 1, order: 'dominate', faceUp: true });
        FS_VIEW.update(app, view, state);
        arrive();
        FS_VIEW.update(app, view, state);
        const pieces = scene.materials.filter(m => /^fs-(flag-cloth|flag-emblem|tok-body|objective|mini-)/.test(m.name));
        const kinds = new Set(pieces.map(m => m.name.replace(/^fs-/, '').replace(/[-\d].*$/, '')));
        const glows = pieces.filter(m => m.emissiveColor && m.emissiveColor.r + m.emissiveColor.g + m.emissiveColor.b > 0.001);
        return { kinds: [...kinds].sort(), glows: glows.map(m => m.name), matte: !!view.matte };
    });
    for (const [label, teams, coalition] of [['«2×2»', [0, 1, 0, 1], undefined], ['«Коалиция»', [0, 1, 0, 1], { map: 1 }]]) {
        const st = FS_RULES.newReadyGame({ seed: 'coal-matte', players: four, teams, coalition });
        const seen = lights(st);
        if (!seen.matte) return label + ': стол не помечен матовым';
        if (seen.glows.length) return label + ': светятся ' + seen.glows.join(', ');
        if (!['flag', 'objective', 'tok'].every(k => seen.kinds.some(x => x.startsWith(k)))) return label + ': не нарисованы все виды фигур: ' + seen.kinds.join(', ');
    }
    const ffa = lights(FS_RULES.newReadyGame({ seed: 'coal-matte', players: four }));
    if (ffa.matte) return 'обычная партия помечена матовой';
    if (ffa.glows.length) return 'жетоны приказов и целей светятся и в обычной партии: ' + ffa.glows.join(', ');
    if (!['flag', 'objective', 'tok'].every(k => ffa.kinds.some(x => x.startsWith(k)))) return 'в обычной партии не нарисованы все виды фигур: ' + ffa.kinds.join(', ');
    return true;
});
head('Бой: проекция плашек');

screen('combat-chip-2', 'плашки стоят под своими бойцами при любом масштабе и размере холста', () => {
    const cases = [
        { renderWidth: 600, renderHeight: 450 },     // 0.75 render-pixels на CSS-пиксель
        { renderWidth: 800, renderHeight: 600 },
        { renderWidth: 1200, renderHeight: 900 },
        { renderWidth: 1600, renderHeight: 1200 },
        // Разные коэффициенты по осям, смещение и CSS-масштаб самого canvas.
        { renderWidth: 1600, renderHeight: 900, canvasLeft: 43, canvasTop: 31,
            layerLeft: 7, layerTop: 11, rectWidth: 920, rectHeight: 540, viewport: [0.08, 0.1, 0.84, 0.8] },
    ];
    for (const opts of cases) {
        const fail = chipScene(opts, ({ scene, view, expected }) => {
            view.unitChips = [chipItem('guard', -100, 4, -30), chipItem('warrior', 85, 12, 40),
                chipItem('rein:defender:0', 30, 3, -80)];
            scene.render(); scene.render(); // отдельная проверка ниже ловит первый кадр и движение камеры
            for (let i = 0; i < view.unitChips.length; i++) {
                const item = view.unitChips[i], node = view.unitChipNodes[i], p = expected(item);
                if (!node || node.style.display !== 'flex') return item.key + ': плашка не видна';
                const x = parseFloat(node.style.left), y = parseFloat(node.style.top);
                if (!closePx(x, p.x) || !closePx(y, p.y + 4)) {
                    return item.key + ': получили (' + x.toFixed(1) + ', ' + y.toFixed(1) + '), ожидали ('
                        + p.x.toFixed(1) + ', ' + (p.y + 4).toFixed(1) + ')';
                }
            }
            return null;
        });
        if (fail) return opts.renderWidth + '×' + opts.renderHeight + ': ' + fail;
    }
    return true;
});

screen('combat-chip-3', 'плашки совпадают с камерой уже на первом кадре и без запаздывания при движении', () => {
    return chipScene({}, ({ B, scene, camera, view, expected }) => {
        const item = chipItem('fighter', 100, 5, -35);
        view.unitChips = [item];
        scene.render();
        const node = view.unitChipNodes[0], p0 = expected(item);
        if (!node || node.style.display !== 'flex' || !closePx(parseFloat(node.style.left), p0.x)) {
            return 'в первом кадре плашка не попала под бойца';
        }
        camera.position = new B.Vector3(-140, 170, 320);
        camera.setTarget(new B.Vector3(30, 0, 20));
        const p1 = expected(item);
        if (Math.abs(p1.x - p0.x) < 15) return 'проверка не сдвинула проекцию достаточно далеко';
        scene.render(); // ни одного дополнительного кадра
        const x = parseFloat(node.style.left), y = parseFloat(node.style.top);
        if (!closePx(x, p1.x) || !closePx(y, p1.y + 4)) {
            return 'после движения камеры плашка (' + x.toFixed(1) + ', ' + y.toFixed(1)
                + '), боец (' + p1.x.toFixed(1) + ', ' + (p1.y + 4).toFixed(1) + ')';
        }
        return true;
    });
});

screen('combat-chip-4', 'плашка скрывается за камерой, обрезается у края и удаляется после боя', () => {
    const css = fs.readFileSync(path.join(ROOT, 'js/fs/FSUI.css'), 'utf8');
    const rule = css.match(/\.fs-unit-chips\{([^}]*)\}/);
    if (!rule || !/overflow\s*:\s*hidden/.test(rule[1])) return 'слой не обрезает плашку за краем';
    return chipScene({}, ({ scene, camera, view, layer, expected }) => {
        // Точка за камерой и точка перед ней, но за боковым краем экрана.
        const eye = camera.position;
        view.unitChips = [chipItem('behind', eye.x * 2, eye.y * 2, eye.z * 2),
            chipItem('edge', 4000, 0, -1800)];
        const behind = expected(view.unitChips[0]), edge = expected(view.unitChips[1]);
        if (behind.z >= 0 && behind.z <= 1) return 'проверка не поставила бойца за камеру';
        if (!(edge.z >= 0 && edge.z <= 1) || (edge.x >= 0 && edge.x <= 800)) return 'проверка не поставила бойца за край';
        scene.render(); scene.render();
        if (view.unitChipNodes[0].style.display !== 'none') return 'боец за камерой оставил плашку на экране';
        if (view.unitChipNodes[1].style.display !== 'flex') return 'плашка у края не может быть обрезана слоем';
        view.unitChips = [];
        scene.render();
        if (view.unitChipNodes.length || layer.children.length) return 'после боя плашки не удалены';
        return true;
    });
});

screen('combat-chip-5', 'плашка начинается под опорной точкой, а не поднимается на фигурку', () => {
    const css = fs.readFileSync(path.join(ROOT, 'js/fs/FSUI.css'), 'utf8');
    const rule = css.match(/\.fs-unit-chip\{([^}]*)\}/);
    if (!rule || !/transform\s*:\s*translate\(\s*-50%\s*,\s*0(?:px|%)?\s*\)/.test(rule[1])) {
        return 'CSS поднимает плашку над опорной точкой, на саму фигурку';
    }
    return true;
});

screen('combat-chip-6', 'плашка под видимой фигуркой, включая повёрнутую модель и подкрепление', () => {
    return chipScene({ renderWidth: 1200, renderHeight: 900 }, ({ B, scene, camera, view }) => {
        const { st, guard, warrior } = chipBattle('chips-geometry');
        // Геометрия моделей смещена относительно начала узла, как у OBJ в игре.
        // У воина поворот, у подкрепления отдельный корень с metadata.reinforceId.
        const make = (metadata, pos, local, angle) => {
            const root = new B.TransformNode('model', scene);
            root.metadata = metadata;
            root.position.set(...pos);
            root.rotation.y = angle;
            const body = B.MeshBuilder.CreateBox('part', { width: 26, height: 30, depth: 18 }, scene);
            body.parent = root;
            body.position.set(...local);
            return root;
        };
        // Пока OBJ загружается, вместо него может быть сам меш-цилиндр без дочерних узлов.
        const fallback = B.MeshBuilder.CreateCylinder('fallback', { diameter: 20, height: 18 }, scene);
        fallback.metadata = { fs: 'unit', unit: guard.id };
        fallback.position.set(5, 8, -10);
        const roots = new Map([
            [guard.id, fallback],
            [warrior.id, make({ fs: 'unit', unit: warrior.id }, [75, 4, 15], [-12, 15, 8], -0.9)],
            ['reinforce-defender-0', make({ fs: 'token', reinforceId: 'reinforce-defender-0' }, [-65, 3, 20], [6, 15, -12], 0.5)],
        ]);
        view.markers = Array.from(roots.values(), mesh => ({ mesh }));
        view.unitPositions = new Map([[guard.id, { x: 5, y: 2, z: -10 }], [warrior.id, { x: 75, y: 4, z: 15 }]]);
        view.reinforceAnchors = [{ side: 'defender', index: 0, x: -65, y: 3, z: 20, routed: false }];
        FS_VIEW.drawUnitChips(null, view, st);
        const verify = () => {
            const matrix = camera.getViewMatrix(true).multiply(camera.getProjectionMatrix(true));
            const viewport = camera.viewport.toGlobal(800, 600);
            const project = (x, y, z) => B.Vector3.Project(new B.Vector3(x, y, z), B.Matrix.Identity(), matrix, viewport);
            for (let i = 0; i < view.unitChips.length; i++) {
                const item = view.unitChips[i];
                const key = item.key.startsWith('rein:') ? 'reinforce-defender-0' : item.key.split(':')[0];
                const root = roots.get(key);
                if (!root) return 'нет модели для ' + item.key;
                const bounds = root.getHierarchyBoundingVectors(true), min = bounds.min, max = bounds.max;
                const center = project((min.x + max.x) / 2, min.y, (min.z + max.z) / 2);
                let bottom = -Infinity;
                for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
                    bottom = Math.max(bottom, project(x, y, z).y);
                }
                const node = view.unitChipNodes[i], x = parseFloat(node.style.left), y = parseFloat(node.style.top);
                if (!closePx(x, center.x) || !closePx(y, bottom + 4)) {
                    return key + ': плашка (' + x.toFixed(1) + ', ' + y.toFixed(1) + '), низ модели ('
                        + center.x.toFixed(1) + ', ' + (bottom + 4).toFixed(1) + ')';
                }
            }
            return null;
        };
        scene.render();
        const first = verify();
        if (first) return first;
        // Не только камера: если фигурка сдвинулась или повернулась, плашка
        // должна следовать за её геометрией, а не за старым местом на столе.
        roots.get(warrior.id).position.x += 30;
        roots.get(warrior.id).rotation.y += 0.8;
        camera.position.x -= 80; camera.setTarget(new B.Vector3(0, 0, 0));
        scene.render();
        const moved = verify();
        if (moved) return moved;
        // Сама модель за камерой, хотя старая координата на столе впереди.
        const eye = camera.position;
        roots.get(warrior.id).position.set(eye.x * 2, eye.y * 2, eye.z * 2);
        scene.render();
        const index = view.unitChips.findIndex(item => item.key.startsWith(warrior.id + ':'));
        if (index < 0 || view.unitChipNodes[index].style.display !== 'none') return 'плашка осталась на старом месте, когда модель ушла за камеру';
        return true;
    });
});

// Drive the real FSUI.mount handlers; unlike the basic stub, this DOM tracks
// classes and the element tree so a full shell rebuild can be checked too.
function withAltUI(check) {
    const saved = {
        root: FSUI.modernRoot, chips: FSUI.chipsEl, alt: FSUI.altZoom, keys: FSUI.altKeys,
        lobby: FSUI.currentLobby, pressed: FSUI.pressedPointer, deferred: FSUI.deferredRender,
        actionStage: FSUI.actionStage, renderState: FSUI.renderState, renderCtx: FSUI.renderCtx, lastCtx: FSUI.lastCtx, added: FSUI.added,
        panels: FSUI.panels, factionSeat: FSUI.factionSeat, lobbyFactionId: FSUI.lobbyFactionId, drawerTab: FSUI.drawerTab, drawerHandIndex: FSUI.drawerHandIndex, drawerMounted: FSUI.drawerMounted, helpOpen: FSUI.helpOpen,
        playersPanelPosition: FSUI.playersPanelPosition, playersPanelPositionLoaded: FSUI.playersPanelPositionLoaded,
        playersPanelDrag: FSUI.playersPanelDrag, playersPanelDragHandlers: FSUI.playersPanelDragHandlers,
        plaqueEl: FSUI.plaqueEl, plaqueInfo: FSUI.plaqueInfo,
        body: ctx.document.body, create: ctx.document.createElement, createText: ctx.document.createTextNode, docAdd: ctx.document.addEventListener,
        docRemove: ctx.document.removeEventListener, hidden: ctx.document.hidden,
        windowAdd: ctx.addEventListener, windowRemove: ctx.removeEventListener,
    };
    const winEvents = new Map(), docEvents = new Map();
    const listen = events => (type, fn) => {
        if (!events.has(type)) events.set(type, []);
        events.get(type).push(fn);
    };
    const unlisten = events => (type, fn) => {
        const list = events.get(type), i = list ? list.indexOf(fn) : -1;
        if (i >= 0) list.splice(i, 1);
    };
    const node = tag => {
        const n = el(tag);
        n.style.setProperty = (name, value) => { n.style[name] = String(value); };
        n.style.removeProperty = name => { delete n.style[name]; };
        const events = new Map();
        n.addEventListener = listen(events);
        n.removeEventListener = unlisten(events);
        n.dispatch = (type, data) => {
            const event = Object.assign({ target: n, preventDefault: nothing }, data || {});
            for (const fn of events.get(type) || []) fn(event);
            return event;
        };
        n.click = () => { if (!n.disabled) n.dispatch('click'); };
        const classes = () => new Set(String(n.className).split(/\s+/).filter(Boolean));
        const write = set => { n.className = Array.from(set).join(' '); };
        n.classList = {
            contains: name => classes().has(name),
            add: (...names) => { const set = classes(); names.forEach(name => set.add(name)); write(set); },
            remove: (...names) => { const set = classes(); names.forEach(name => set.delete(name)); write(set); },
            toggle: (name, force) => {
                const set = classes(), on = force === undefined ? !set.has(name) : !!force;
                if (on) set.add(name); else set.delete(name);
                write(set); return on;
            },
        };
        n.querySelector = selector => {
            if (!/^\.[\w-]+$/.test(selector)) return null;
            const name = selector.slice(1);
            const find = parent => {
                for (const child of parent.children || []) {
                    if (child.classList && child.classList.contains(name)) return child;
                    const nested = find(child);
                    if (nested) return nested;
                }
                return null;
            };
            return find(n);
        };
        return n;
    };
    const fire = (events, type, data) => {
        const event = Object.assign({ key: '', code: '', defaultPrevented: false,
            preventDefault() { this.defaultPrevented = true; } }, data || {});
        for (const fn of events.get(type) || []) fn(event);
        return event;
    };
    try {
        ctx.document.body = node('body');
        ctx.document.createElement = node;
        ctx.document.createTextNode = text => Object.assign(node('#text'), { textContent: String(text) });
        ctx.document.addEventListener = listen(docEvents);
        ctx.document.removeEventListener = unlisten(docEvents);
        ctx.document.hidden = false;
        ctx.addEventListener = listen(winEvents);
        ctx.removeEventListener = unlisten(winEvents);
        FSUI.modernRoot = null; FSUI.chipsEl = null; FSUI.altZoom = false; FSUI.altKeys = new Set();
        FSUI.currentLobby = null; FSUI.pressedPointer = null; FSUI.deferredRender = null;
        FSUI.renderState = null; FSUI.renderCtx = null; FSUI.panels = null;
        FSUI.factionSeat = null; FSUI.lobbyFactionId = null; FSUI.drawerTab = 'faction'; FSUI.drawerHandIndex = 0; FSUI.helpOpen = false; FSUI.plaqueEl = null; FSUI.plaqueInfo = null;
        FSUI.playersPanelPosition = null; FSUI.playersPanelPositionLoaded = false; FSUI.playersPanelDrag = null; FSUI.playersPanelDragHandlers = null;
        const root = FSUI.mount();
        return check({ root, node, fireWindow: (type, data) => fire(winEvents, type, data),
            fireDocument: (type, data) => fire(docEvents, type, data) });
    } finally {
        FSUI.modernRoot = saved.root; FSUI.chipsEl = saved.chips; FSUI.altZoom = saved.alt; FSUI.altKeys = saved.keys;
        FSUI.currentLobby = saved.lobby; FSUI.pressedPointer = saved.pressed; FSUI.deferredRender = saved.deferred;
        FSUI.actionStage = saved.actionStage; FSUI.renderState = saved.renderState; FSUI.renderCtx = saved.renderCtx;
        FSUI.lastCtx = saved.lastCtx; FSUI.added = saved.added;
        FSUI.panels = saved.panels; FSUI.factionSeat = saved.factionSeat; FSUI.lobbyFactionId = saved.lobbyFactionId; FSUI.drawerTab = saved.drawerTab; FSUI.drawerHandIndex = saved.drawerHandIndex; FSUI.drawerMounted = saved.drawerMounted;
        FSUI.helpOpen = saved.helpOpen; FSUI.plaqueEl = saved.plaqueEl; FSUI.plaqueInfo = saved.plaqueInfo;
        FSUI.playersPanelPosition = saved.playersPanelPosition; FSUI.playersPanelPositionLoaded = saved.playersPanelPositionLoaded;
        FSUI.playersPanelDrag = saved.playersPanelDrag; FSUI.playersPanelDragHandlers = saved.playersPanelDragHandlers;
        ctx.document.body = saved.body; ctx.document.createElement = saved.create; ctx.document.createTextNode = saved.createText;
        ctx.document.addEventListener = saved.docAdd; ctx.document.removeEventListener = saved.docRemove;
        ctx.document.hidden = saved.hidden; ctx.addEventListener = saved.windowAdd; ctx.removeEventListener = saved.windowRemove;
    }
}

screen('combat-chip-7', 'плашки видны только пока зажат Alt; увеличение карты по Alt сохранено', () => {
    const css = fs.readFileSync(path.join(ROOT, 'js/fs/FSUI.css'), 'utf8');
    const base = css.match(/\.fs-unit-chips\{([^}]*)\}/);
    const held = css.match(/\.fs-shell\.is-alt\s+\.fs-unit-chips\{([^}]*)\}/);
    if (!base || !/visibility\s*:\s*hidden/.test(base[1])) return 'без Alt слой плашек не скрыт';
    if (!held || !/visibility\s*:\s*visible/.test(held[1])) return 'зажатый Alt не показывает слой плашек';
    return withAltUI(({ root, node, fireWindow }) => {
        const hand = node('div'); hand.className = 'fs-battle-hand'; root.appendChild(hand);
        if (root.classList.contains('is-alt')) return 'плашки открыты до нажатия Alt';
        fireWindow('keydown', { key: 'Shift', code: 'ShiftLeft' });
        if (root.classList.contains('is-alt')) return 'плашки открылись от Shift';
        const down = fireWindow('keydown', { key: 'Alt', code: 'AltLeft' });
        if (!down.defaultPrevented) return 'Alt открывает меню браузера';
        if (!root.classList.contains('is-alt')) return 'зажатый Alt не открыл плашки';
        if (!hand.classList.contains('is-alt')) return 'старое увеличение карты по Alt перестало работать';
        fireWindow('keyup', { key: 'Shift', code: 'ShiftLeft' });
        if (!root.classList.contains('is-alt')) return 'отпускание другой клавиши скрыло плашки';
        fireWindow('keyup', { key: 'Alt', code: 'AltLeft' });
        if (root.classList.contains('is-alt') || hand.classList.contains('is-alt')) return 'после отпускания Alt состояние не сброшено';
        return true;
    });
});

screen('combat-chip-8', 'оба Alt работают независимо, включая правый AltGraph и автоповтор', () => {
    return withAltUI(({ root, fireWindow }) => {
        fireWindow('keydown', { key: 'Alt', code: 'AltLeft' });
        fireWindow('keydown', { key: 'Alt', code: 'AltLeft', repeat: true });
        fireWindow('keydown', { key: 'AltGraph', code: 'AltRight' });
        fireWindow('keyup', { key: 'Alt', code: 'AltLeft' });
        if (!root.classList.contains('is-alt')) return 'левый Alt отпущен, но правый ещё зажат';
        fireWindow('keyup', { key: 'AltGraph', code: 'AltRight' });
        if (root.classList.contains('is-alt')) return 'после отпускания обеих клавиш плашки остались';
        fireWindow('keydown', { key: 'AltGraph', code: 'AltRight' });
        if (!root.classList.contains('is-alt')) return 'правый Alt не показал плашки';
        fireWindow('keyup', { key: 'AltGraph', code: 'AltRight' });
        if (root.classList.contains('is-alt')) return 'правый Alt отпущен, но плашки остались';
        return true;
    });
});

screen('combat-chip-9', 'перерисовка боя сохраняет Alt, потеря фокуса и скрытая вкладка сбрасывают его', () => {
    return withAltUI(({ root, fireWindow, fireDocument }) => {
        const { st } = chipBattle('chips-alt');
        const battle = Object.assign({}, SCREEN_CTX, { battleHand: [{ name: 'Карта', text: 'Текст', playable: true }] });
        FSUI.renderModern(st, battle);
        const oldChips = FSUI.chipsEl;
        fireWindow('keydown', { key: 'Alt', code: 'AltLeft' });
        FSUI.renderModern(st, battle);
        const hand = root.querySelector('.fs-battle-hand');
        if (!root.classList.contains('is-alt') || !root.contains(oldChips) || FSUI.chipsEl !== oldChips) {
            return 'перерисовка боя скрыла или удалила слой при зажатом Alt';
        }
        if (!hand || !hand.classList.contains('is-alt')) return 'после перерисовки потерялось увеличение карты по Alt';
        fireWindow('blur');
        if (root.classList.contains('is-alt') || hand.classList.contains('is-alt')) return 'после потери фокуса Alt застрял';
        fireWindow('keydown', { key: 'Alt', code: 'AltRight' });
        fireWindow('keyup', { key: 'Alt', code: 'AltRight' });
        if (root.classList.contains('is-alt')) return 'после blur старая нажатая клавиша осталась в наборе';
        fireWindow('keydown', { key: 'Alt', code: 'AltLeft' });
        fireDocument('visibilitychange');
        if (!root.classList.contains('is-alt')) return 'видимая вкладка сбросила зажатый Alt';
        ctx.document.hidden = true;
        fireDocument('visibilitychange');
        if (root.classList.contains('is-alt')) return 'на скрытой вкладке плашки не сброшены';
        ctx.document.hidden = false;
        fireDocument('visibilitychange');
        if (root.classList.contains('is-alt')) return 'при возврате на вкладку плашки открылись сами';
        fireWindow('keydown', { key: 'Alt', code: 'AltRight' });
        fireWindow('keyup', { key: 'Alt', code: 'AltRight' });
        if (root.classList.contains('is-alt')) return 'после скрытия вкладки старая клавиша осталась в наборе';
        return true;
    });
});

screen('lobby-models-tuner-1', 'режим «Настройка моделей» в лобби строит сцену отрядов на планете с Т0 ИГ рядом, применяет поворот/размер и очищается в партии', () => {
    return chipScene({}, ({ B, scene, view }) => withAltUI(({ root }) => {
        const app = view.app;
        Object.assign(app.location, { width: 800, height: 600, terrain: { heightAt: () => 5 } });
        const savedStore = ctx.Store, savedTuningFile = FS_VIEW.tuningFile, savedFactionModel = FS_VIEW.factionModel;
        const originalTexture = B.DynamicTexture;
        const drawnPoles = [];
        const origDrawPoles = FS_VIEW.drawPlanetPoles;
        FS_VIEW.factionModel = () => null;
        const noop = () => undefined;
        B.DynamicTexture = class extends B.Texture {
            constructor(name, size, sc) { super(null, sc); this.name = name; }
            getContext() {
                return {
                    clearRect: noop, save: noop, restore: noop, translate: noop, rotate: noop, scale: noop,
                    beginPath: noop, closePath: noop, arc: noop, clip: noop, quadraticCurveTo: noop,
                    fillRect: noop, ellipse: noop, fill: noop, moveTo: noop, lineTo: noop,
                    bezierCurveTo: noop, stroke: noop, strokeText: noop, fillText: noop, setLineDash: noop,
                    measureText: t => ({ width: String(t).length * 18 }),
                    createRadialGradient: () => ({ addColorStop: noop }),
                    createLinearGradient: () => ({ addColorStop: noop }),
                };
            }
            update() {}
        };
        FS_VIEW.drawPlanetPoles = function (c, size, world) {
            if (world) drawnPoles.push(world);
            return origDrawPoles.call(this, c, size, world);
        };
        const storeData = new Map();
        ctx.Store = {
            get: k => storeData.get(k) || null,
            set: (k, v) => storeData.set(k, String(v)),
            remove: k => storeData.delete(k),
            getJSON: (k, fb) => { try { return storeData.has(k) ? JSON.parse(storeData.get(k)) : fb; } catch { return fb; } },
        };
        FS_VIEW.tuningFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'js/fs/FSModelTuning.json'), 'utf8'));
        try {
            const game = Object.create(FS_GAME.prototype);
            Object.assign(game, {
                app, view, room: 'TUNE', name: 'Игрок', id: 'p1', publicId: 'p1',
                faction: 'орки', ready: false, status: '', state: null,
                lobby: { code: 'TUNE', players: LOBBY_SEATS, factions: LOBBY_FACTIONS, started: false, host: 'p1', start: { ok: false, msg: '' } },
                invites: [], palette: null, testMode: 'game', battle: { kind: 'ground', units: {}, cards: [] },
                tuneSel: { faction: '', unit: '' }, tuneNote: '',
                shareLink: () => 'http://localhost/?room=TUNE',
            });
            game.showLobby();
            // The public lobby offers no mode buttons; the tuner is entered programmatically.
            game.testMode = 'models';
            game.applyModelStage();
            game.showLobby();
            if (game.testMode !== 'models') return 'режим models не включился';
            if (!root.querySelector('.fs-tuner')) return 'панель тюнера не отрисована';
            if (buttonsOf(root).some(b => /fs-start-test/.test(b.className))) return 'в режиме настройки показана кнопка запуска теста';
            // Под каждым отрядом каждого из 2 рядов (6 × 2 = 12) лежит полноценная планета с карты (обод, диск поверхности, облака, ореол).
            const stageFaces = view.stageNodes.filter(n => n && /^fs-stage-world-\d+-/.test(n.name) && !n.name.includes('-body-') && !n.name.includes('-clouds-') && !n.name.includes('-halo-'));
            const stageBodies = view.stageNodes.filter(n => n && /^fs-stage-world-body-/.test(n.name));
            const stageClouds = view.stageNodes.filter(n => n && /^fs-stage-world-clouds-/.test(n.name));
            const stageHalos = view.stageNodes.filter(n => n && /^fs-stage-world-halo-/.test(n.name));
            if (stageFaces.length !== 12 || stageBodies.length !== 12 || stageClouds.length !== 12 || stageHalos.length !== 12) {
                return 'под отрядами не отрисована игровая планета во всех 4 слоях: '
                    + [stageFaces.length, stageBodies.length, stageClouds.length, stageHalos.length].join('/');
            }
            if (!drawnPoles.length || drawnPoles[0].name !== FS_VIEW.STAGE_WORLD.name) {
                return 'поверхность планеты на сцене не прошла через отрисовку полюсов мира';
            }
            const expectedSurfaceY = 5 + 6.5 + FS_VIEW.PLANET_H + .12;
            if (Math.abs(stageFaces[0].position.y - expectedSurfaceY) > .01) {
                return 'высота поверхности планеты не совпадает с игровой: ' + stageFaces[0].position.y;
            }
            // Рядом с каждым Т0 юнитом фракции (у орков — 2 Т0 отряда × 2 ряда = 4) стоит эталонный Т0 юнит Имперской Гвардии.
            const igRefs = view.stageNodes.filter(n => n && n.metadata && n.metadata.stageRefFor);
            if (igRefs.length !== 4) return 'рядом с Т0 отрядами не выставлены 4 эталонных Т0 отряда ИГ: ' + igRefs.length;
            const orkGroundT0 = ctx.FS_CATALOG.faction('орки').units.find(u => u.kl === 0 && u.type === 'ground');
            const orkShipT0 = ctx.FS_CATALOG.faction('орки').units.find(u => u.kl === 0 && u.type === 'ship');
            const orkHolder = view.stageNodes.find(n => n && n.name === 'fs-stage-0-' + orkGroundT0.id);
            const igGroundRef = igRefs.find(n => n.name === 'fs-stage-0-' + orkGroundT0.id + '-ig-t0');
            const igShipRef = igRefs.find(n => n.name === 'fs-stage-0-' + orkShipT0.id + '-ig-t0');
            if (!orkHolder || !igGroundRef || igGroundRef.metadata.stageFaction !== 'имперская-гвардия' || igGroundRef.metadata.stageUnit !== 'гвардейцы') {
                return 'рядом с наземным Т0 не поставлены гвардейцы ИГ';
            }
            if (!igShipRef || igShipRef.metadata.stageFaction !== 'имперская-гвардия' || igShipRef.metadata.stageUnit !== 'крейсеры') {
                return 'рядом с корабельным Т0 не поставлен крейсер ИГ';
            }
            // Оба стоят бок о бок в пределах диска планеты (Ø96) на одной линии Z.
            const dx = Math.abs(igGroundRef.position.x - orkHolder.position.x);
            if (dx < 20 || dx > FS_VIEW.PLANET_D * 0.7 || Math.abs(igGroundRef.position.z - orkHolder.position.z) > .01) {
                return 'Т0 отряд и эталон ИГ стоят не рядом на планете: dx=' + dx;
            }
            // У Т1/Т2 отрядов соседа ИГ нет.
            const nonT0 = ctx.FS_CATALOG.faction('орки').units.find(u => u.kl > 0);
            if (igRefs.some(n => n.metadata.stageRefFor === nonT0.id)) {
                return 'эталон ИГ ошибочно поставлен рядом с не-Т0 отрядом';
            }
            // Эталон ИГ использует собственную настройку масштаба из FSModelTuning.json.
            const guardTune = FS_VIEW.tuneFor('имперская-гвардия', 'ground', 'гвардейцы');
            if (guardTune.yaw !== -160 || Math.abs(igGroundRef.scaling.x - guardTune.scale) > .001) {
                return 'настройка эталона ИГ из FSModelTuning.json не применилась: ' + JSON.stringify(guardTune);
            }
            game.tuningInfo().onFaction('имперская-гвардия');
            const info = game.tuningInfo();
            info.onUnit('танки-леман-русс');
            game.tuningInfo().onChange({ scale: 3.5, yaw: 45 });
            const tankTune = FS_VIEW.tuneFor('имперская-гвардия', 'ground', 'танки-леман-русс');
            if (tankTune.scale !== 3.5 || tankTune.yaw !== 45) return 'черновик настройки не записался: ' + JSON.stringify(tankTune);
            game.tuningInfo().onFaction('__all__');
            const allIgRefs = view.stageNodes.filter(n => n && n.metadata && n.metadata.stageRefFor);
            if (!game.tuningInfo().allFactions || allIgRefs.length !== ctx.FS_CATALOG.factions.length * 2) {
                return 'режим «Все фракции» не выстроил эталоны ИГ возле всех Т0 отрядов: ' + allIgRefs.length;
            }
            const sharedWorldMats = view.planetMaterials.get(FS_VIEW.STAGE_WORLD.name);
            FS_VIEW.clearModelStage(view);
            if (view.stageNodes.length !== 0) return 'сцена тюнера не очистилась';
            if (!sharedWorldMats || !scene.materials.includes(sharedWorldMats.surface)) {
                return 'очистка сцены тюнера уничтожила общий материал планеты';
            }
            return true;
        } finally {
            FS_VIEW.clearModelStage(view);
            B.DynamicTexture = originalTexture;
            FS_VIEW.drawPlanetPoles = origDrawPoles;
            ctx.Store = savedStore;
            FS_VIEW.tuningFile = savedTuningFile;
            FS_VIEW.factionModel = savedFactionModel;
        }
    }));
});


screen('icon-tuner-1', 'режим «Иконки юнитов»: сцена одного юнита на планете, панель разворота/рамки/дистанции пишет черновик и экспортный JSON, очистка убирает сцену', () => {
    return chipScene({}, ({ B, view }) => withAltUI(({ root }) => {
        const app = view.app;
        Object.assign(app.location, { width: 800, height: 600, terrain: { heightAt: () => 5 } });
        app.camera = {
            azimuth: 0, pitch: 1, zoom: 1, zoomTarget: 1, lift: 0,
            target: { x: 0, y: 0, h: 0 },
            view: { world: { canvas: { clientHeight: 600 } } },
            lookAt(x, y) { this.target.x = x; this.target.y = y; },
        };
        const savedStore = ctx.Store, savedFactionModel = FS_VIEW.factionModel;
        const originalTexture = B.DynamicTexture;
        const noop = () => undefined;
        FS_VIEW.factionModel = () => null;
        B.DynamicTexture = class extends B.Texture {
            constructor(name, size, sc) { super(null, sc); this.name = name; }
            getContext() {
                return {
                    clearRect: noop, save: noop, restore: noop, translate: noop, rotate: noop, scale: noop,
                    beginPath: noop, closePath: noop, arc: noop, clip: noop, quadraticCurveTo: noop,
                    fillRect: noop, ellipse: noop, fill: noop, moveTo: noop, lineTo: noop,
                    bezierCurveTo: noop, stroke: noop, strokeText: noop, fillText: noop, setLineDash: noop,
                    measureText: t => ({ width: String(t).length * 18 }),
                    createRadialGradient: () => ({ addColorStop: noop }),
                    createLinearGradient: () => ({ addColorStop: noop }),
                };
            }
            update() {}
        };
        const storeData = new Map();
        ctx.Store = {
            get: k => storeData.get(k) || null,
            set: (k, v) => storeData.set(k, String(v)),
            remove: k => storeData.delete(k),
            getJSON: (k, fb) => { try { return storeData.has(k) ? JSON.parse(storeData.get(k)) : fb; } catch { return fb; } },
        };
        try {
            const game = Object.create(FS_GAME.prototype);
            Object.assign(game, {
                app, view, room: 'ICON', name: 'Игрок', id: 'p1', publicId: 'p1',
                faction: 'имперская-гвардия', ready: false, status: '', state: null,
                lobby: { code: 'ICON', players: LOBBY_SEATS, factions: LOBBY_FACTIONS, started: false, host: 'p1', start: { ok: false, msg: '' } },
                invites: [], palette: null, testMode: 'game', battle: { kind: 'ground', units: {}, cards: [] },
                tuneSel: { faction: '', unit: '' }, tuneNote: '',
                iconSel: { faction: '', unit: '' }, iconNote: '',
                shareLink: () => 'http://localhost/?room=ICON',
            });
            game.showLobby();
            // The public lobby offers no mode buttons; the tuner is entered programmatically.
            game.testMode = 'icons';
            game.applyModelStage();
            game.showLobby();
            if (game.testMode !== 'icons') return 'режим icons не включился';
            if (!root.querySelector('.fs-icon-tuner')) return 'панель тюнера иконок не отрисована';
            const holders = (view.iconNodes || []).filter(n => n && n.metadata && n.metadata.iconKey);
            if (holders.length !== 1) return 'на сцене иконок не один юнит: ' + holders.length;
            const planets = view.stageNodes.filter(n => n && /^fs-stage-world-/.test(n.name));
            if (!planets.length) return 'под юнитом нет планеты сцены';
            game.iconInfo().onFaction('имперская-гвардия');
            game.iconInfo().onUnit('танки-леман-русс');
            game.iconInfo().onChange({ yaw: 180, framing: 'full', zoom: 1.4, panY: 0.3 });
            const eff = FS_VIEW.iconTuneFor('имперская-гвардия/танки-леман-русс');
            if (eff.yaw !== 180 || eff.framing !== 'full' || eff.zoom !== 1.4 || eff.panY !== 0.3) return 'черновик позы не записался: ' + JSON.stringify(eff);
            if (eff.baseYaw !== 180) return 'базовый разворот из FSUnitIconTuning не подхватился: ' + eff.baseYaw;
            const shapeWant = { 'некроны/воины': 'circle', 'некроны/бессмертные': 'square', 'имперская-гвардия/танки-леман-русс': 'hexagon', 'некроны/ктан': 'cross', 'имперская-гвардия/крейсеры': 'trap', 'имперская-гвардия/линкоры': 'pent' };
            for (const [k, want] of Object.entries(shapeWant)) {
                const got = FS_VIEW.iconBaseFor(k).shape;
                if (got !== want) return 'рамка ' + k + ': ожидалась ' + want + ', получена ' + got;
            }
            if (!buttonsOf(root).some(b => textsOf(b).includes('Иконка как в финале'))) return 'в панели нет кнопки финальной иконки';
            if (!buttonsOf(root).some(b => textsOf(b).includes('Загрузить файл настроек'))) return 'в панели нет кнопки загрузки файла настроек';
            if (!textsOf(root).includes('Камера вверх/вниз')) return 'в панели нет ползунка «Камера вверх/вниз»';
            const exp = FS_VIEW.iconTuneExport();
            const entry = exp.units['имперская-гвардия/танки-леман-русс'];
            if (!entry || entry.yaw !== 180 || entry.framing !== 'full' || entry.zoom !== 1.4 || entry.panY !== 0.3) return 'экспорт не содержит правку: ' + JSON.stringify(exp);
            if (!root.querySelector('.fs-icon-preview')) return 'в панели нет живого превью иконки';
            if (!root.querySelector('.fs-icon-json')) return 'в панели нет поля JSON';
            // In-game portrait elements keep their tier frame: the shared
            // portrait class rounds everything into a disc, so non-circle
            // frames must un-round themselves in iconEl (the owner's
            // requisition list showed every tier as a circle).
            const FSUI_SCREEN = vm.runInContext('FSUI', ctx);
            const ogrIco = FSUI_SCREEN.iconEl(vm.runInContext('FSIcons.unitIcon("имперская-гвардия", "огрины")', ctx));
            if (ogrIco.style.borderRadius !== '0') return 'иконка Огрина в панели круглая вместо квадратной рамки: ' + ogrIco.style.borderRadius;
            if (ogrIco.style.backgroundSize !== 'contain') return 'портрет в плитке может обрезаться cover-каскадом: backgroundSize=' + ogrIco.style.backgroundSize;
            const cruIco = FSUI_SCREEN.iconEl(vm.runInContext('FSIcons.unitIcon("имперская-гвардия", "крейсеры")', ctx));
            if (cruIco.style.borderRadius !== '0' || !String(cruIco.style.clipPath || '').includes('98% 23%')) return 'иконка крейсера в панели не трапеция: ' + cruIco.style.clipPath;
            const ktanIco = FSUI_SCREEN.iconEl(vm.runInContext('FSIcons.unitIcon("некроны", "ктан")', ctx));
            if (ktanIco.style.borderRadius !== '0' || !String(ktanIco.style.clipPath || '').includes('77% 23%')) return 'клип креста срезает кромку запечённой рамки (рукава маски 23–77%): ' + ktanIco.style.clipPath;
            const facIco = FSUI_SCREEN.iconEl(FSUI_SCREEN.unitIcon ? vm.runInContext('FSIcons.structureIcon("factory")', ctx) : 'struct.factory');
            if (facIco.style.borderRadius !== '0' || !String(facIco.style.clipPath || '').includes('50% 2%')) return 'иконка фабрики в панели не треугольник (все строения — в треугольной рамке): ' + facIco.style.clipPath;
            const citIco = FSUI_SCREEN.iconEl(vm.runInContext('FSIcons.structureIcon("city")', ctx));
            if (citIco.style.borderRadius !== '0' || !String(citIco.style.clipPath || '').includes('50% 2%')) return 'иконка города в панели не треугольник: ' + citIco.style.clipPath;
            const grdIco = FSUI_SCREEN.iconEl(vm.runInContext('FSIcons.unitIcon("имперская-гвардия", "гвардейцы")', ctx));
            if (grdIco.style.borderRadius === '0') return 'иконка гвардейца потеряла круглую рамку Т0';
            // Free flight: orbit and pitch the camera, then any write must fold
            // the camera pose into the draft (and the export) beside the turn.
            const cam = app.camera;
            cam.azimuth = -Math.PI / 2 + 0.5; cam.pitch = 0.6;
            game.iconInfo().onChange({ yaw: 190 });
            const flown = FS_VIEW.iconTuneFor('имперская-гвардия/танки-леман-русс');
            if (Math.abs(flown.azim - 28.6) > 0.25) return 'орбита камеры не захвачена в черновик: azim=' + flown.azim;
            const elBase = view.iconStage.elBase;
            if (Math.abs(flown.tilt - (0.6 * 180 / Math.PI - elBase)) > 0.2) return 'наклон камеры не захвачен: tilt=' + flown.tilt;
            const flownExp = FS_VIEW.iconTuneExport().units['имперская-гвардия/танки-леман-русс'];
            if (!flownExp || Math.abs(flownExp.azim - 28.6) > 0.25) return 'экспорт не содержит позу камеры: ' + JSON.stringify(flownExp);
            // Switching around never loses another unit's draft, and coming
            // back to a unit restores its flown camera instead of the front.
            game.iconInfo().onFaction('некроны');
            game.iconInfo().onUnit('воины');
            game.iconInfo().onChange({ panX: 0.2 });
            const allUnits = FS_VIEW.iconTuneExport().units;
            if (!allUnits['имперская-гвардия/танки-леман-русс'] || !allUnits['некроны/воины']) return 'экспорт теряет чужие правки при смене юнитов: ' + JSON.stringify(allUnits);
            if (allUnits['некроны/воины'].panX !== 0.2) return 'горизонтальный сдвиг не попал в экспорт: ' + JSON.stringify(allUnits['некроны/воины']);
            game.iconInfo().onFaction('имперская-гвардия');
            game.iconInfo().onUnit('танки-леман-русс');
            if (Math.abs(cam.azimuth - (-Math.PI / 2 + 0.5)) > 0.02) return 'камера юнита не восстановилась после возвращения: ' + cam.azimuth;
            // The live preview follows free flight, not only rebuilds: the
            // per-frame watcher notices the moved camera and re-grabs.
            if (typeof game._watchIconPreview !== 'function') return 'нет живого обновления превью за свободной камерой';
            game._iconCamSig = ''; game._iconGrabAt = -1000;
            cam.azimuth = -Math.PI / 2 - 0.4;
            game._watchIconPreview();
            if (!game._iconCamSig) return 'превью не следует за свободной камерой';
            // The Ogryn: the generator's start turn rides in the tuning base
            // (his audited half turn was wrong — the portrait faced away),
            // and the stage stands by it instead of re-deriving a broadside
            // from the raw bounds that the base plate tips sideways.
            const ogrBase = FS_VIEW.iconBaseFor('имперская-гвардия/огрины');
            if (typeof ogrBase.startYaw !== 'number') return 'у Огрина нет стартового разворота генератора в базе тюнера';
            if (ogrBase.yaw !== 0) return 'базовый разворот Огрина не нулевой (портрет спиной): ' + ogrBase.yaw;
            game.iconInfo().onFaction('имперская-гвардия');
            game.iconInfo().onUnit('огрины');
            const ogrEff = FS_VIEW.iconTuneFor('имперская-гвардия/огрины');
            if (Math.abs(view.iconStage.yawRad - (ogrBase.startYaw + ogrEff.yaw) * Math.PI / 180) > 0.01) return 'сцена Огрина не следует стартовому развороту генератора: ' + view.iconStage.yawRad;
            if (view.iconStage.humanoid !== ogrBase.humanoid) return 'сцена Огрина не следует классификации генератора';
            // A downloaded file loads back into the draft: its units replace
            // their stored poses, junk fields are dropped, others stay.
            const imported = FS_VIEW.importIconTuning({
                'некроны/воины': { tilt: 5, panX: 0.1, junk: 'x' },
                'имперская-гвардия/огрины': { azim: 12 },
            });
            if (imported !== 2) return 'импорт не принял записи: ' + imported;
            const impUnits = FS_VIEW.iconTuneExport().units;
            if (!impUnits['некроны/воины'] || impUnits['некроны/воины'].tilt !== 5 || impUnits['некроны/воины'].junk !== undefined) return 'импорт не очистил мусор: ' + JSON.stringify(impUnits['некроны/воины']);
            if (!impUnits['имперская-гвардия/огрины'] || impUnits['имперская-гвардия/огрины'].azim !== 12) return 'импорт Огрина не встал: ' + JSON.stringify(impUnits['имперская-гвардия/огрины']);
            if (!impUnits['имперская-гвардия/танки-леман-русс']) return 'импорт затёр чужие правки';
            // A ship's stage framing runs on the stripped hull (extents +
            // stand height from the tuning base), not the raw bounds: the
            // cruiser's stand used to drag the portrait window down.
            const cruBase = FS_VIEW.iconBaseFor('имперская-гвардия/крейсеры');
            if (!Array.isArray(cruBase.ext) || cruBase.ext.length !== 3) return 'у крейсера нет габаритов корпуса в базе тюнера';
            if (!(cruBase.hullY0 > 0.5)) return 'у крейсера не записана высота стойки: ' + cruBase.hullY0;
            game.iconInfo().onReset('имперская-гвардия/танки-леман-русс');
            if (FS_VIEW.iconTuneExport().units['имперская-гвардия/танки-леман-русс']) return 'сброс не убрал правку';
            FS_VIEW.clearIconStage(view);
            if (view.iconNodes.length !== 0 || view.iconStage) return 'сцена иконок не очистилась';
            return true;
        } finally {
            FS_VIEW.clearIconStage(view);
            FS_VIEW.clearModelStage(view);
            B.DynamicTexture = originalTexture;
            ctx.Store = savedStore;
            FS_VIEW.factionModel = savedFactionModel;
        }
    }));
});

screen('icon-stage-real-1', 'сцена тюнера с настоящей моделью и камерой: Огрин обрезан портретом как в финале, крейсер мерится по корпусу', () => {
    return chipScene({}, ({ B, scene, view }) => {
        const app = view.app;
        Object.assign(app.location, { width: 800, height: 600, terrain: { heightAt: () => 5 } });
        app.camera = {
            azimuth: 0, pitch: 1, zoom: 1, zoomTarget: 1, lift: 0,
            target: { x: 0, y: 0, h: 0 },
            view: { world: { canvas: { clientHeight: 600, clientWidth: 1600 } } },
            lookAt(x, y) { this.target.x = x; this.target.y = y; },
        };
        const originalTexture = B.DynamicTexture;
        const noop = () => undefined;
        B.DynamicTexture = class extends B.Texture {
            constructor(name, size, sc) { super(null, sc); this.name = name; }
            getContext() {
                return {
                    clearRect: noop, save: noop, restore: noop, translate: noop, rotate: noop, scale: noop,
                    beginPath: noop, closePath: noop, arc: noop, clip: noop, quadraticCurveTo: noop,
                    fillRect: noop, ellipse: noop, fill: noop, moveTo: noop, lineTo: noop,
                    bezierCurveTo: noop, stroke: noop, strokeText: noop, fillText: noop, setLineDash: noop,
                    measureText: t => ({ width: String(t).length * 18 }),
                    createRadialGradient: () => ({ addColorStop: noop }),
                    createLinearGradient: () => ({ addColorStop: noop }),
                };
            }
            update() {}
        };
        const savedFactionModel = FS_VIEW.factionModel;
        const savedB = globalThis.BABYLON, savedSelf = globalThis.self, savedWin = globalThis.window;
        try {
            globalThis.BABYLON = B;
            globalThis.self = ctx;
            globalThis.window = ctx;
            ctx.self = ctx;
            ctx.TextDecoder = TextDecoder;
            ctx.TextEncoder = TextEncoder;
            const FS_LOADERS = vm.runInContext('FSModelLoaders', ctx);
            if (!B.SceneLoader.GetPluginForExtension('.obj') || B.SceneLoader.GetPluginForExtension('.obj').name !== 'obj') {
                vm.runInContext(fs.readFileSync(path.join(ROOT, 'libs/babylonjs.loaders.min.js'), 'utf8'), ctx, { filename: 'libs/babylonjs.loaders.min.js' });
            }
            FS_LOADERS.register();
            const objLoader = B.SceneLoader.GetPluginForExtension('.obj').createPlugin({ obj: { skipMaterials: true } });
            if (typeof ctx.OffscreenCanvas === 'undefined') {
                ctx.OffscreenCanvas = class {
                    constructor(w, h) { this.width = w; this.height = h; }
                    getContext() {
                        const grad = { addColorStop: noop };
                        return new Proxy({}, {
                            get: (t, k) => {
                                if (k === 'canvas') return this;
                                if (k === 'measureText') return () => ({ width: 10 });
                                if (typeof k === 'string' && k.includes('Gradient')) return () => grad;
                                if (k === 'getImageData' || k === 'createImageData') return () => ({ data: new Uint8ClampedArray(4) });
                                return noop;
                            },
                            set: () => true,
                        });
                    }
                };
                globalThis.OffscreenCanvas = ctx.OffscreenCanvas;
            }
            // The loaders bundle shadows the ctx-global Store with a lexical
            // binding, so the draft is fed through the method itself inside
            // the async body below (the browser Store is unaffected).
            const buildReal = async (spec, target) => {
                const rawBuf = fs.readFileSync(path.join(ROOT, spec[0], spec[1]));
                const ab = rawBuf.buffer.slice(rawBuf.byteOffset, rawBuf.byteOffset + rawBuf.byteLength);
                const res = await objLoader.importMeshAsync('', scene, ab, '');
                const parts = (res.meshes || []).filter(m => m && m.getTotalVertices && m.getTotalVertices() > 0);
                const root = new B.TransformNode('real-root', scene);
                for (const mesh of parts) { mesh.parent = root; mesh.isPickable = false; mesh.computeWorldMatrix(true); }
                root.setEnabled(false);
                let min = new B.Vector3(Infinity, Infinity, Infinity), max = new B.Vector3(-Infinity, -Infinity, -Infinity);
                for (const mesh of parts) {
                    const box = mesh.getBoundingInfo().boundingBox;
                    min = B.Vector3.Minimize(min, box.minimumWorld);
                    max = B.Vector3.Maximize(max, box.maximumWorld);
                }
                const size = max.subtract(min), largest = Math.max(size.x, size.y, size.z);
                const scale = target / largest;
                root.scaling.setAll(scale);
                root.position.set(-(min.x + max.x) * .5 * scale, -min.y * scale, -(min.z + max.z) * .5 * scale);
                return { size: size.scale(scale), parts, materials: parts.map(() => null), partMats: parts.map(() => 0), root };
            };
            return (async () => {
                try {
                    const ogryn = await buildReal(FS_VIEW.FACTION_UNIT_MODELS['имперская-гвардия']['огрины'], 27);
                    FS_VIEW.iconDraftAll = () => ({ 'имперская-гвардия/огрины': { tilt: -2.2, azim: -11.5, panX: -0.013, panY: 0.05 } });
                    FS_VIEW.factionModel = () => ogryn;
                    FS_VIEW.buildIconStage(app, view, 'имперская-гвардия/огрины');
                    FS_VIEW.frameIconStage(view);
                    const st = view.iconStage;
                    const cam = app.camera;
                    if (!st || st.resolved !== 'portrait') return 'сцена Огрина не в портретной рамке: ' + (st && st.resolved);
                    if (st.eff.tilt !== -2.2 || st.eff.azim !== -11.5) return 'черновик Огрина не применился: tilt=' + st.eff.tilt + ' azim=' + st.eff.azim;
                    const fov = 0.8;
                    const dist = 600 / (2 * Math.tan(fov / 2) * Math.max(0.02, cam.zoomTarget));
                    const eye = new B.Vector3(
                        cam.target.x - Math.cos(cam.azimuth) * Math.cos(cam.pitch) * dist,
                        cam.target.h + Math.sin(cam.pitch) * dist,
                        cam.target.y - Math.sin(cam.azimuth) * Math.cos(cam.pitch) * dist);
                    const bc = new B.TargetCamera('real-cam', eye, scene);
                    bc.fov = fov; bc.minZ = 1; bc.maxZ = 9000;
                    bc.setTarget(new B.Vector3(cam.target.x, cam.target.h, cam.target.y));
                    scene.activeCamera = bc;
                    const vp = bc.viewport.toGlobal(1600, 900);
                    const viewProj = bc.getViewMatrix(true).multiply(bc.getProjectionMatrix(true));
                    let minPy = Infinity, maxPy = -Infinity;
                    for (const holder of (view.iconNodes || []).filter(nd => nd && nd.metadata && nd.metadata.iconKey)) {
                        for (const clone of holder.getChildren()) {
                            if (!clone.getVerticesData) continue;
                            clone.computeWorldMatrix(true);
                            const wm = clone.getWorldMatrix();
                            const pos = clone.getVerticesData(B.VertexBuffer.PositionKind);
                            if (!pos) continue;
                            for (let i = 0; i + 2 < pos.length; i += 3) {
                                const w = B.Vector3.TransformCoordinates(new B.Vector3(pos[i], pos[i + 1], pos[i + 2]), wm);
                                const p = B.Vector3.Project(w, B.Matrix.Identity(), viewProj, vp);
                                if (p.z < 0 || p.z > 1) continue;
                                if (p.y < minPy) minPy = p.y;
                                if (p.y > maxPy) maxPy = p.y;
                            }
                        }
                    }
                    const fullFracH = (maxPy - minPy) / 900;
                    const centreY = ((Math.max(minPy, 0) + Math.min(maxPy, 900)) / 2) / 900;
                    if (!(fullFracH > 1.3)) return 'сцена Огрина не обрезает фигуру портретом: рост ' + fullFracH.toFixed(2) + ' кадра';
                    if (centreY < 0.42 || centreY > 0.68) return 'Огрин на сцене не по центру: ' + centreY.toFixed(2);
                    const cruiser = await buildReal(FS_VIEW.FACTION_UNIT_MODELS['имперская-гвардия']['крейсеры'], 36);
                    FS_VIEW.factionModel = () => cruiser;
                    FS_VIEW.buildIconStage(app, view, 'имперская-гвардия/крейсеры');
                    FS_VIEW.frameIconStage(view);
                    const cst = view.iconStage;
                    if (!cst || Math.abs(cst.size.y - 7.63) > 0.15) return 'сцена крейсера мерится не по корпусу: size.y=' + (cst && cst.size.y);
                    if (!(cst.aimAutoY > cst.topY + 30)) return 'прицел крейсера не поднят над стойкой: ' + cst.aimAutoY;
                    return true;
                } catch (e) {
                    return 'ошибка замера: ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | ');
                } finally {
                    FS_VIEW.clearIconStage(view);
                    delete FS_VIEW.iconDraftAll;
                    globalThis.BABYLON = savedB;
                    globalThis.self = savedSelf;
                    globalThis.window = savedWin;
                }
            })();
        } catch (e) {
            globalThis.BABYLON = savedB;
            globalThis.self = savedSelf;
            globalThis.window = savedWin;
            throw e;
        } finally {
            B.DynamicTexture = originalTexture;
            FS_VIEW.factionModel = savedFactionModel;
        }
    });
});


screen('icon-final-live-1', 'живая цепочка тюнера: полёт камеры колёсиком обязан уехать в черновик и перерисовать «Финал» с той же дистанции без перестройки панели и без оглядки на фокус ползунка', () => {
    return chipScene({}, ({ B, view }) => withAltUI(({ root }) => {
        const app = view.app;
        Object.assign(app.location, { width: 800, height: 600, terrain: { heightAt: () => 5 } });
        app.camera = {
            azimuth: 0, pitch: 1, zoom: 1, zoomTarget: 1, lift: 0, free: false,
            c: { zoomMax: 3 }, setFree(on) { this.free = !!on; },
            target: { x: 0, y: 0, h: 0 },
            view: { world: { canvas: { clientHeight: 600 } } },
            lookAt(x, y) { this.target.x = x; this.target.y = y; },
            _apply() {},
        };
        const savedStore = ctx.Store, savedFactionModel = FS_VIEW.factionModel;
        const savedST = ctx.setTimeout, savedCT = ctx.clearTimeout;
        const renderObj = vm.runInContext('FSIconRender', ctx);
        const savedRenderFn = renderObj.renderFinalIcon;
        const savedActive = ctx.document && ctx.document.activeElement;
        const savedDocQuery = ctx.document && ctx.document.querySelector;
        const originalTexture = B.DynamicTexture;
        const noop = () => undefined;
        FS_VIEW.factionModel = () => null;
        B.DynamicTexture = class extends B.Texture {
            constructor(name, size, sc) { super(null, sc); this.name = name; }
            getContext() {
                return {
                    clearRect: noop, save: noop, restore: noop, translate: noop, rotate: noop, scale: noop,
                    beginPath: noop, closePath: noop, arc: noop, clip: noop, quadraticCurveTo: noop,
                    fillRect: noop, ellipse: noop, fill: noop, moveTo: noop, lineTo: noop,
                    bezierCurveTo: noop, stroke: noop, strokeText: noop, fillText: noop, setLineDash: noop,
                    measureText: t => ({ width: String(t).length * 18 }),
                    createRadialGradient: () => ({ addColorStop: noop }),
                    createLinearGradient: () => ({ addColorStop: noop }),
                };
            }
            update() {}
        };
        const storeData = new Map();
        ctx.Store = {
            get: k => storeData.get(k) || null,
            set: (k, v) => storeData.set(k, String(v)),
            remove: k => storeData.delete(k),
            getJSON: (k, fb) => { try { return storeData.has(k) ? JSON.parse(storeData.get(k)) : fb; } catch { return fb; } },
        };
        // The stub document has no querySelector of its own; the browser's
        // does — route it to the stub root the panel was built into.
        if (ctx.document) ctx.document.querySelector = sel => root.querySelector(sel);
        let game = null;
        try {
            game = Object.create(FS_GAME.prototype);
            Object.assign(game, {
                app, view, room: 'ICON', name: 'Игрок', id: 'p1', publicId: 'p1',
                faction: 'имперская-гвардия', ready: false, status: '', state: null,
                lobby: { code: 'ICON', players: LOBBY_SEATS, factions: LOBBY_FACTIONS, started: false, host: 'p1', start: { ok: false, msg: '' } },
                invites: [], palette: null, testMode: 'game', battle: { kind: 'ground', units: {}, cards: [] },
                tuneSel: { faction: '', unit: '' }, tuneNote: '',
                iconSel: { faction: '', unit: '' }, iconNote: '',
                shareLink: () => 'http://localhost/?room=ICON',
            });
            game.showLobby();
            // The public lobby offers no mode buttons; the tuner is entered programmatically.
            game.testMode = 'icons';
            game.applyModelStage();
            game.showLobby();
            if (game.testMode !== 'icons') return 'режим icons не включился';
            game.iconInfo().onFaction('имперская-гвардия');
            game.iconInfo().onUnit('огрины');
            const key = 'имперская-гвардия/огрины';
            // The stub model leaves the stage sizeless; frame by a real-sized
            // box so spanAuto (the zoom capture's reference) exists, exactly
            // as it does once the real OBJ lands in the browser.
            const st = view.iconStage;
            if (!st) return 'сцены иконок нет';
            st.size = { x: 24, y: 27, z: 24 };
            FS_VIEW.frameIconStage(view);
            if (!(st.spanAuto > 0)) return 'после постановки размера нет spanAuto';
            const cam = app.camera;
            const zoomT0 = cam.zoomTarget;
            // A painter stub that answers synchronously and records the pose.
            const rendered = [];
            renderObj.renderFinalIcon = (spec, opts) => { rendered.push(Object.assign({}, opts)); return 'data:final-' + rendered.length; };
            let lobbyShows = 0;
            const origShow = game.showLobby.bind(game);
            game.showLobby = (...a) => { lobbyShows++; return origShow(...a); };
            // Drop any real debounce timer queued before the manual clock.
            if (game._iconFinalTimer) { clearTimeout(game._iconFinalTimer); game._iconFinalTimer = null; }
            // Manual clock: the 700 ms settle debounce flushes deterministically.
            const timers = new Map();
            let tid = 0;
            ctx.setTimeout = fn => { const id = ++tid; timers.set(id, fn); return id; };
            ctx.clearTimeout = id => { timers.delete(id); };
            const flush = () => { const fns = [...timers.values()]; timers.clear(); fns.forEach(f => f()); };
            try {
                // A slider keeps focus while the owner flies the camera —
                // the final must render anyway (it patches in place now).
                if (ctx.document) ctx.document.activeElement = { type: 'range' };
                // Wheel zoom-out to roughly full height, then the watcher tick.
                cam.zoomTarget = zoomT0 / 2.2;
                cam.zoom = cam.zoomTarget;
                game._iconGrabAt = -1000; game._iconCaptureAt = -1000; game._iconCamSig = '';
                game._watchIconPreview();
                const draftZoom = FS_VIEW.iconTuneFor(key).zoom;
                if (Math.abs(draftZoom - 1 / 2.2) > 0.02) return 'полёт камеры не уехал в черновик: zoom=' + draftZoom;
                flush();
                if (!rendered.length) return 'финал не перерисовался после полёта камеры';
                if (Math.abs(rendered[0].zoom - 1 / 2.2) > 0.02) return 'финал отрисован не с полётной дистанции: zoom=' + rendered[0].zoom;
                if (lobbyShows > 0) return 'авто-рендер финала перестраивал панель ' + lobbyShows + ' раз(а)';
                const fin = root.querySelector('.fs-icon-final');
                if (!fin || fin.src !== 'data:final-1') return 'картинка «Финал» не обновилась на месте: ' + (fin && fin.src);
                const info = root.querySelector('.fs-icon-final-info');
                if (!info || !String(info.textContent || '').includes('Финал с вашей камеры: дистанция ×0.4')) return 'нет строки позы финала: ' + (info && info.textContent);
                // A slider write rebuilds the stage — that path must queue a
                // final render too, with the slider's own stance.
                rendered.length = 0;
                game.iconInfo().onPreview({ zoom: 0.8 });
                if (!timers.size) return 'перестройка сцены не поставила рендер финала в очередь';
                flush();
                if (!rendered.length) return 'финал не перерисовался после перестройки сцены';
                if (Math.abs(rendered[0].zoom - 0.8) > 0.02) return 'финал после слайдера не с его дистанции: zoom=' + rendered[0].zoom;
            } finally {
                ctx.setTimeout = savedST; ctx.clearTimeout = savedCT;
                if (ctx.document) ctx.document.activeElement = savedActive;
            }
            FS_VIEW.clearIconStage(view);
            return true;
        } finally {
            if (game && game._iconFinalTimer) { clearTimeout(game._iconFinalTimer); game._iconFinalTimer = null; }
            FS_VIEW.clearIconStage(view);
            renderObj.renderFinalIcon = savedRenderFn;
            B.DynamicTexture = originalTexture;
            ctx.Store = savedStore;
            FS_VIEW.factionModel = savedFactionModel;
            if (ctx.document) ctx.document.querySelector = savedDocQuery;
        }
    }));
});
screen('planet-stage-1', 'режим «Все планеты»: сцена выстраивает каждый мир каталога как в игре и убирает всё при очистке', () => {
    return chipScene({}, ({ B, view }) => {
        const app = view.app;
        Object.assign(app.location, { width: 2048, height: 2048, terrain: { heightAt: () => 6.5 } });
        const originalTexture = B.DynamicTexture;
        const noop = () => undefined;
        // The planet painters run for real; only the canvas itself is faked —
        // a brush that accepts every call and remembers its numeric state.
        const painter = () => {
            const store = { globalAlpha: 1, globalCompositeOperation: 'source-over' };
            const brush = new Proxy(function () {}, {
                get: (target, key) => key === 'measureText' ? () => ({ width: 10 })
                    : (key in store ? store[key] : brush),
                set: (target, key, value) => { store[key] = value; return true; },
                apply: () => brush,
            });
            return brush;
        };
        B.DynamicTexture = class extends B.Texture {
            constructor(name, size, sc) { super(null, sc); this.name = name; }
            getContext() { return painter(); }
            update() {}
        };
        try {
            if (typeof FS_VIEW.buildPlanetStage !== 'function' || typeof FS_VIEW.allWorlds !== 'function') {
                return 'нет сцены планет в FSView';
            }
            const worlds = FS_VIEW.allWorlds();
            if (worlds.length < 90) return 'каталог миров подозрительно мал: ' + worlds.length;
            FS_VIEW.buildPlanetStage(app, view);
            const stage = view.planetStage;
            if (!stage || stage.length !== worlds.length) {
                return 'на сцене не все миры каталога: ' + (stage && stage.length) + ' из ' + worlds.length;
            }
            const byId = new Map(stage.map(p => [p.id, p]));
            for (const w of worlds) {
                const p = byId.get(w.id);
                if (!p || p.name !== w.name || p.tile !== w.tile) return 'на сцене нет мира ' + w.id;
                if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) return 'мир ' + w.id + ' без места на сцене';
                const planet = view.planets.get('stage:' + w.id);
                if (!planet) return 'мир ' + w.id + ' не построен как планета';
                const mats = view.planetMaterials.get(w.tile + ':' + w.name);
                if (!mats) return 'у мира ' + w.id + ' нет игрового материала по его тайлу';
                if (!planet.mesh || planet.mesh.isPickable || planet.mesh.material !== mats.surface) {
                    return 'планета сцены ' + w.id + ' не та игровая поверхность или кликабельна';
                }
                if ((planet.layers || []).length < 5) return 'у планеты ' + w.id + ' меньше игровых слоёв: ' + (planet.layers || []).length;
                if (!planet.center || planet.center.x !== p.x || planet.center.z !== p.z) return 'планета ' + w.id + ' стоит не на своём месте сцены';
            }
            // Worlds do not overlap on the stage.
            for (let i = 0; i < stage.length; i++) {
                for (let j = i + 1; j < stage.length; j++) {
                    const d = Math.hypot(stage[i].x - stage[j].x, stage[i].z - stage[j].z);
                    if (d < FS_VIEW.PLANET_D) return 'планеты налезают друг на друга: ' + stage[i].id + ' и ' + stage[j].id;
                }
            }
            // The same name on two tiles is two different printings.
            const grindis = worlds.filter(w => w.name === 'Grindis');
            if (grindis.length >= 2) {
                const a = view.planetMaterials.get(grindis[0].tile + ':' + grindis[0].name);
                const b = view.planetMaterials.get(grindis[1].tile + ':' + grindis[1].name);
                if (!a || !b || a === b) return 'Grindis на разных тайлах делит один материал';
            }
            // The signature constructions of the board are on the stage too:
            // Sarder's ring system, Talferin's wire cage, Tolgorin's debris belt.
            const stagePlanet = name => {
                const p = stage.find(w => w.name.toLowerCase() === name);
                return p && view.planets.get('stage:' + p.id);
            };
            const sarder = stagePlanet('sarder');
            if (!sarder || !sarder.rings) return 'у Сардера на сцене нет его кольцевой системы';
            const talferin = stagePlanet('talferin');
            if (!talferin || !(talferin.features || []).length) return 'у Талферина на сцене нет проволочного каркаса';
            const tolgorin = stagePlanet('tolgorin');
            if (!tolgorin || !(tolgorin.features || []).length) return 'у Толгорина на сцене нет пояса осколков';
            // Clearing takes every stage world away and keeps the shared materials.
            const mats = view.planetMaterials.get('1A:Alco');
            FS_VIEW.clearPlanetStage(view);
            if (view.planetStage) return 'сцена планет не очистила список миров';
            if ([...view.planets.keys()].some(k => k.startsWith('stage:'))) return 'сцена планет оставила фигуры на столе';
            if (!mats || view.planetMaterials.get('1A:Alco') !== mats) return 'очистка сцены уничтожила общий материал планеты';
            return true;
        } finally {
            B.DynamicTexture = originalTexture;
            FS_VIEW.clearPlanetStage(view);
        }
    });
});

screen('space-ground-1', 'космос игры — один кусок неба на всю карту, бесшовно продолжается за край, без повторяющихся мотивов внутри куска', () => {
    return boardScene(({ B, scene }) => {
        const painter = () => {
            const store = { globalAlpha: 1, globalCompositeOperation: 'source-over' };
            const brush = new Proxy(function () {}, {
                get: (target, key) => key === 'measureText' ? () => ({ width: 10 })
                    : (key in store ? store[key] : brush),
                set: (target, key, value) => { store[key] = value; return true; },
                apply: () => brush,
            });
            return brush;
        };
        const fakeCanvas = () => ({ width: 0, height: 0, getContext: () => painter() });
        const fakeTexture = { uScale: 4, vScale: 4, wrapU: 1, wrapV: 1, updated: false, update() { this.updated = true; } };
        const terrain = {
            img: null, texture: fakeTexture, material: {}, outerMaterial: {},
            setGroundImage(img) { this.img = img; },
        };
        const fakeApp = { location: { view: { scene }, terrain, width: 2048, height: 2048 } };
        const oldCreate = ctx.document.createElement;
        ctx.document.createElement = tag => tag === 'canvas' ? fakeCanvas() : oldCreate(tag);
        try {
            FS_VIEW.spaceGround(fakeApp);
        } finally {
            ctx.document.createElement = oldCreate;
        }
        const img = terrain.img;
        if (!img) return 'небо не передано земле как её текстура';
        if (img.width !== 2048 || img.height !== 2048) return 'небо не размером с мир: ' + img.width + 'x' + img.height;
        if (fakeTexture.uScale !== 1 || fakeTexture.vScale !== 1 || fakeTexture.uOffset !== 0 || fakeTexture.vOffset !== 0) {
            return 'небо не одним куском на всю карту: масштаб ' + fakeTexture.uScale + ', сдвиг ' + fakeTexture.uOffset;
        }
        if (fakeTexture.wrapU !== B.Texture.WRAP_ADDRESSMODE || fakeTexture.wrapV !== B.Texture.WRAP_ADDRESSMODE) {
            return 'небо не продолжается за краем тайла: на границах видны склейки';
        }
        if (!terrain.material.diffuseColor || !terrain.outerMaterial.diffuseColor) return 'земля не получила оттенок неба';
        if (terrain.outerMaterial.diffuseTexture === null) return 'кольцо за картой осталось без неба: за краем карты пустота вместо космоса';
        return true;
    });
});

screen('planet-view-ui-1', 'режим «Все планеты» в лобби: карточка доком сбоку, сцена видна, список летит камерой к планете', () => {
    return chipScene({}, ({ B, view }) => withAltUI(({ root }) => {
        const app = view.app;
        Object.assign(app.location, { width: 2048, height: 2048, terrain: { heightAt: () => 5 } });
        app.camera = { focused: null, zoom: 1, zoomTarget: 1, lookAt(x, z) { this.focused = [x, z]; } };
        const savedStore = ctx.Store, savedTuningFile = FS_VIEW.tuningFile, savedFactionModel = FS_VIEW.factionModel;
        const originalTexture = B.DynamicTexture;
        FS_VIEW.factionModel = () => null;
        const painter = () => {
            const store = { globalAlpha: 1, globalCompositeOperation: 'source-over' };
            const brush = new Proxy(function () {}, {
                get: (target, key) => key === 'measureText' ? () => ({ width: 10 })
                    : (key in store ? store[key] : brush),
                set: (target, key, value) => { store[key] = value; return true; },
                apply: () => brush,
            });
            return brush;
        };
        B.DynamicTexture = class extends B.Texture {
            constructor(name, size, sc) { super(null, sc); this.name = name; }
            getContext() { return painter(); }
            update() {}
        };
        const storeData = new Map();
        ctx.Store = {
            get: k => storeData.get(k) || null,
            set: (k, v) => { storeData.set(k, String(v)); return true; },
            remove: k => storeData.delete(k),
            getJSON: (k, fb) => { try { return storeData.has(k) ? JSON.parse(storeData.get(k)) : fb; } catch { return fb; } },
        };
        FS_VIEW.tuningFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'js/fs/FSModelTuning.json'), 'utf8'));
        try {
            const game = Object.create(FS_GAME.prototype);
            Object.assign(game, {
                app, view, room: 'PLANETS', name: 'Игрок', id: 'p1', publicId: 'p1',
                faction: 'эльдары', ready: false, status: '', state: null,
                lobby: { code: 'PLANETS', players: LOBBY_SEATS, factions: LOBBY_FACTIONS, started: false, host: 'p1', start: { ok: false, msg: '' } },
                invites: [], palette: null, testMode: 'game', battle: { kind: 'ground', units: {}, cards: [] },
                tuneSel: { faction: '', unit: '' }, tuneNote: '',
                shareLink: () => 'http://localhost/?room=PLANETS',
            });
            game.showLobby();
            const modeBtn = label => buttonsOf(root).find(b => textsOf(b).includes(label));
            // No mode buttons for players any more; enter programmatically.
            game.testMode = 'planets';
            game.applyModelStage();
            game.showLobby();
            if (game.testMode !== 'planets') return 'режим planets не включился';
            // The card docks to the right edge like the tuner's: the stage of
            // worlds stays visible beside it, not behind a covering window.
            const hasClass = cls => nodesWithClass(root, cls.split(' ')[0]).some(n => cls.split(' ').every(c => (n.className || '').split(/\s+/).includes(c)));
            if (!hasClass('fs-lobby is-planets')) return 'карточка планет не встала доком сбоку (нет .fs-lobby.is-planets): ' + nodesWithClass(root, 'fs-lobby').map(n => n.className).join(';');
            if (!hasClass('fs-overlay is-stage-mode')) return 'подложка планет не прозрачна для сцены (нет .fs-overlay.is-stage-mode): ' + nodesWithClass(root, 'fs-overlay').map(n => n.className).join(';');
            if (buttonsOf(root).some(b => /fs-start-test/.test(b.className))) return 'в режиме планет показана кнопка запуска теста';
            const worlds = FS_VIEW.allWorlds();
            const stage = view.planetStage;
            if (!stage || stage.length !== worlds.length) return 'сцена планет не построена за лобби: ' + (stage && stage.length);
            const rows = nodesWithClass(root, 'fs-planet-row');
            if (rows.length !== worlds.length) return 'в списке не все планеты: ' + rows.length + ' из ' + worlds.length;
            // Entering the mode frames the whole grid: centre, widest zoom.
            if (!app.camera.focused || Math.abs(app.camera.focused[0] - 1024) > .01 || Math.abs(app.camera.focused[1] - 1024) > .01) {
                return 'камера не наведена на центр сцены планет: ' + app.camera.focused;
            }
            if (app.camera.zoomTarget !== 0.5) return 'камера не отошла на широкий зум при входе в режим: ' + app.camera.zoomTarget;
            // A list row flies the camera to its planet, close up.
            const sarder = stage.find(w => w.name === 'Sarder');
            const row = rows.find(r => textsOf(r).some(t => /Sarder/.test(t)));
            if (!row || !sarder) return 'в списке нет Сардера';
            row.click();
            if (!app.camera.focused || Math.abs(app.camera.focused[0] - sarder.x) > .01 || Math.abs(app.camera.focused[1] - sarder.z) > .01) {
                return 'клик по Сардеру не навёл камеру на его место сцены: ' + app.camera.focused;
            }
            if (app.camera.zoomTarget !== 3) return 'камера не приблизилась к планете: зум ' + app.camera.zoomTarget;
            // Switching to another mode takes the planet stage away.
            game.testMode = 'models';
            game.applyModelStage();
            game.showLobby();
            if (game.testMode !== 'models') return 'режим models не включился из планет';
            if (view.planetStage) return 'сцена планет не убрана после переключения в модели';
            if ([...view.planets.keys()].some(k => k.startsWith('stage:'))) return 'планеты сцены остались на столе после переключения';
            return true;
        } finally {
            FS_VIEW.clearPlanetStage(view);
            FS_VIEW.clearModelStage(view);
            B.DynamicTexture = originalTexture;
            ctx.Store = savedStore;
            FS_VIEW.tuningFile = savedTuningFile;
            FS_VIEW.factionModel = savedFactionModel;
        }
    }));
});

head('Модели отрядов всех фракций и загрузчики 3D');

screen('faction-unit-models-1', 'каждый отряд всех 12 фракций имеет существующий файл модели в FACTION_UNIT_MODELS', () => {
    for (const faction of FS_CATALOG_SCREENS.factions) {
        const map = FS_VIEW.FACTION_UNIT_MODELS[faction.id];
        if (!map) return 'нет таблицы FACTION_UNIT_MODELS для фракции ' + faction.id;
        for (const unit of faction.units) {
            const spec = map[unit.id];
            if (!Array.isArray(spec) || spec.length !== 2) return faction.id + '/' + unit.id + ': не задан путь модели';
            const full = path.join(ROOT, spec[0], spec[1]);
            if (!fs.existsSync(full)) return faction.id + '/' + unit.id + ': файл не найден ' + spec.join('');
        }
    }
    const de = FS_VIEW.FACTION_UNIT_MODELS['темные-эльдары'];
    if (de['каббалиты-воины'][1] !== '085F623BF953FE8A518C507DE1F4EA7D1D398B20_DET0.obj') return 'неверная модель кабалитов Тёмных Эльдар';
    if (de['крейсеры-пыток'][1] !== '8A77DA9A78BE067E7A7C14589AD184C0B4B90752_DE_0.obj') return 'неверная модель крейсеров пыток Тёмных Эльдар';
    if (de['ведьмы'][1] !== '06B4FC4DB30FB73D7ED273981FB315D4BCF14CA8_Wych3kabal1.obj') return 'неверная модель ведьм Тёмных Эльдар';
    if (de['опустошители'][1] !== 'E431D7EB8CF705C4A0F49874489FD2D98BAEDD31_DET2.obj') return 'неверная модель опустошителей Тёмных Эльдар';
    if (de['гаснущие-солнца'][1] !== '8D52815467AB422CB8E65D8EB87FA0C04340CEE9_DE_2.obj') return 'неверная модель Гаснущих Солнц Тёмных Эльдар';
    if (FS_VIEW.FACTION_UNIT_MODELS['эльдары']['фрегаты-класса-хелебор'][1] !== 'Хелебор.unity3d') return 'не подключён Хелебор.unity3d';
    if (FS_VIEW.FACTION_UNIT_MODELS['эльдары']['аспектные-воины'][1] !== 'Аспектные воины.obj') return 'не подключены обновлённые Аспектные воины.obj';
    if (FS_VIEW.FACTION_UNIT_MODELS['имперская-гвардия']['титаны'][1] !== '42C0F2AB8E2EAA44283EFCFB3F2831ED1376CC59_GIT3.obj') return 'не подключена актуальная модель титана ИГ';
    return true;
});

screen('faction-unit-models-2', 'FSModelLoaders разбирает Хелебор.unity3d и санитизирует OBJ кораблей Хаоса, Инквизиции и Механикус', () => {
    return chipScene({}, ({ B, scene }) => {
        const FS_LOADERS = vm.runInContext('FSModelLoaders', ctx);
        ctx.self = ctx;
        ctx.TextDecoder = TextDecoder;
        ctx.TextEncoder = TextEncoder;
        const savedB = globalThis.BABYLON, savedSelf = globalThis.self, savedWin = globalThis.window;
        try {
            globalThis.BABYLON = B;
            globalThis.self = ctx;
            globalThis.window = ctx;
            if (!B.SceneLoader.GetPluginForExtension('.obj') || B.SceneLoader.GetPluginForExtension('.obj').name !== 'obj') {
                vm.runInContext(fs.readFileSync(path.join(ROOT, 'libs/babylonjs.loaders.min.js'), 'utf8'), ctx, { filename: 'libs/babylonjs.loaders.min.js' });
            }
            FS_LOADERS.register();
            const u3dPlugin = B.SceneLoader.GetPluginForExtension('.unity3d');
            if (!u3dPlugin || u3dPlugin.name !== 'unity3d') return 'плагин .unity3d не зарегистрирован в SceneLoader';

            // 1. Проверяем бинарный разбор Хелебор.unity3d (UnityFS LZ4 + LZMA1 + MeshFilter) и построение Babylon-мешей.
            const heleborBuf = fs.readFileSync(path.join(ROOT, 'Warhammer/Эльдары/Хелебор.unity3d'));
            const parsed = FS_LOADERS.parseUnityBundle(heleborBuf.buffer.slice(heleborBuf.byteOffset, heleborBuf.byteOffset + heleborBuf.byteLength));
            if (!parsed || parsed.length !== 2) return 'Хелебор.unity3d: ожидались 2 меша, получено ' + (parsed && parsed.length);
            const u3dMeshes = FS_LOADERS.createBabylonMeshes(scene, parsed);
            const u3dVerts = u3dMeshes.reduce((s, m) => s + m.getTotalVertices(), 0);
            if (u3dVerts < 8000) return 'Хелебор.unity3d: слишком мало вершин после распаковки: ' + u3dVerts;

            // 2. Проверяем реальную загрузку через SceneLoader (включая _decode с санитизацией) трёх ранее падавших OBJ-кораблей, обновлённых моделей и Хелебор.unity3d.
            const objFactory = B.SceneLoader.GetPluginForExtension('.obj');
            const objLoader = objFactory.createPlugin({ obj: { skipMaterials: true } });
            const checkModels = [
                ['эльдары/фрегаты-класса-хелебор', 'Warhammer/Эльдары/Хелебор.unity3d', u3dPlugin, 8000],
                ['космодесант-хаоса/отвратительные-тяжелые-крейсеры', 'Warhammer/Хаос/httpsdrivegooglecomucexportdownloadid0BHqqb4mcF7SazZ1QzVUcTM5V3c.obj', objLoader, 10000],
                ['инквизиция/черные-корабли', 'Warhammer/Инквизиция/6F3B44EADB288257CC4D6BAF8580B791A45A6DF6_I_2.obj', objLoader, 12000],
                ['адептус-механикус/крепкие-крейсеры', 'Warhammer/Адептус механикус/3BE5D3DB99F0A3C584A3DA58B36C2CC406D931CE_AM_0.obj', objLoader, 10000],
                ['темные-эльдары/каббалиты-воины', 'Warhammer/Тёмные эльдары/085F623BF953FE8A518C507DE1F4EA7D1D398B20_DET0.obj', objLoader, 4000],
                ['темные-эльдары/крейсеры-пыток', 'Warhammer/Тёмные эльдары/8A77DA9A78BE067E7A7C14589AD184C0B4B90752_DE_0.obj', objLoader, 4000],
                ['темные-эльдары/опустошители', 'Warhammer/Тёмные эльдары/E431D7EB8CF705C4A0F49874489FD2D98BAEDD31_DET2.obj', objLoader, 25000],
                ['эльдары/аспектные-воины', 'Warhammer/Эльдары/Аспектные воины.obj', objLoader, 4000],
            ];
            return (async () => {
                try {
                    for (const [label, relPath, plugin, minVerts] of checkModels) {
                        const rawBuf = fs.readFileSync(path.join(ROOT, relPath));
                        const ab = rawBuf.buffer.slice(rawBuf.byteOffset, rawBuf.byteOffset + rawBuf.byteLength);
                        const res = await plugin.importMeshAsync('', scene, ab, '');
                        const added = (res.meshes || []).filter(m => m && m.getTotalVertices && m.getTotalVertices() > 0);
                        const verts = added.reduce((s, m) => s + m.getTotalVertices(), 0);
                        if (!added.length || verts < minVerts) return label + ': модель не загрузилась или пуста (' + verts + ' вершин)';
                    }
                    return true;
                } finally {
                    globalThis.BABYLON = savedB;
                    globalThis.self = savedSelf;
                    globalThis.window = savedWin;
                }
            })();
        } catch (e) {
            globalThis.BABYLON = savedB;
            globalThis.self = savedSelf;
            globalThis.window = savedWin;
            throw e;
        }
    });
});

// ============================================================================
//  Планетные текстуры: линии и завихрения должны жить по всей планете.
//  Обе картины рисуются на 2D-холсте, поэтому подменяем DynamicTexture
//  записывающей заглушкой и смотрим, куда легли пути и эллипсы.
// ============================================================================
screen('planet-prototypes', 'у каждого названного мира свой рецепт: Карнак — некронский город, Ан Торрен Туз — мир с поясом обломков', () => {
    const expected = { Zandirea: 'polar', Fendris: 'acid', Carnac: 'necronCity', Isthar: 'ice', Pyrrhia: 'necron', 'An Torren Tooth': 'belted' };
    for (const [name, type] of Object.entries(expected)) {
        const got = FS_VIEW.worldType(name);
        if (got !== type) return name + ' классифицирован как ' + got + ', ждали ' + type;
    }
    const profiles = vm.runInContext('FS_PLANET_PROFILES', ctx);
    if (!profiles || !profiles['carnac']) return 'у Карнака нет собственного рецепта поверхности';
    if (!profiles['an torren tooth']) return 'у Ан Торрен Туз нет собственного рецепта поверхности';
    if (profiles['carnac'].motif !== 'necropolis-rings') return 'у Карнака потерян рисунок некрополя: ' + profiles['carnac'].motif;
    if (profiles['an torren tooth'].motif !== 'impact-basin-debris') return 'у Ан Торрен Туз потерян пояс обломков: ' + profiles['an torren tooth'].motif;
    if (FS_VIEW.worldDiameter('Isthar') !== FS_VIEW.PLANET_D) return 'Isthar ошибочно уменьшен до карлика';
    if (!(FS_VIEW.worldDiameter('Uzbull') < FS_VIEW.PLANET_D)) return 'карликовый Uzbull не уменьшен';
    // The belt is a set of real orbiting fragments, not a ring painted on the
    // surface. Check the meshes carry their own lane, height and speed.
    const savedBabylon = ctx.BABYLON;
    try {
        ctx.BABYLON = { MeshBuilder: { CreatePolyhedron: (name, opts) => ({
            name, opts, metadata: {}, scaling: { set: () => undefined },
            rotation: { x: 0, y: 0 }, position: { set: () => undefined },
        }) } };
        const rocks = FS_VIEW.planetDebrisMeshes({ scene: {} }, 'probe', 48, null);
        if (rocks.length < 8) return 'пояс обломков слишком редкий: ' + rocks.length;
        for (const rock of rocks) {
            const orbit = rock.metadata && rock.metadata.fsOrbit;
            if (!orbit) return 'осколок пояса не получил орбиту';
            if (orbit.radius <= 48 || orbit.radius > 48 * 1.6) return 'осколок летает не вокруг мира: ' + orbit.radius;
            if (!(orbit.speed > 0)) return 'осколок стоит на месте';
        }
    } finally {
        ctx.BABYLON = savedBabylon;
    }
    return true;
});

screen('planet-paint-1', 'у планет есть разные устойчивые формы суши; кузня выпуклая, газовые полосы, города и особые мотивы остаются', () => {
    const size = 512, R = size / 2;
    const makeCanvas = () => {
        const out = { strokes: [], fills: [], ellipses: [], rects: [] };
        let path = null, tx = 0, ty = 0, sx = 1, sy = 1;
        const stack = [];
        const gradient = () => ({ addColorStop: () => undefined });
        const c2d = {
            clearRect: () => undefined,
            save: () => { stack.push([tx, ty, sx, sy]); },
            restore: () => { const v = stack.pop(); if (v) [tx, ty, sx, sy] = v; },
            beginPath: () => { path = { pts: [] }; },
            closePath: () => { if (path) path.closed = true; },
            moveTo: (x, y) => { if (path) path.pts.push([x, y]); },
            lineTo: (x, y) => { if (path) path.pts.push([x, y]); },
            bezierCurveTo: (...a) => { if (path) path.pts.push([a[a.length - 2], a[a.length - 1]]); },
            quadraticCurveTo: (...a) => { if (path) path.pts.push([a[a.length - 2], a[a.length - 1]]); },
            translate: (x, y) => { tx += x * sx; ty += y * sy; },
            rotate: () => undefined,
            scale: (a, b) => { sx *= a; sy *= b || a; },
            arc: (x, y, r) => out.ellipses.push({ x: tx + x * sx, y: ty + y * sy, rx: r * sx, ry: r * sy, rot: 0 }),
            clip: () => undefined,
            fillRect: (x, y, w, h) => out.rects.push({ x, y, w, h, kind: 'fill' }),
            strokeRect: (x, y, w, h) => out.rects.push({ x, y, w, h, kind: 'stroke' }),
            ellipse: (x, y, rx, ry, rot) => out.ellipses.push({ x, y, rx, ry, rot }),
            fill: () => { if (path) out.fills.push(path); path = null; },
            stroke: () => { if (path) out.strokes.push(path); path = null; },
            createRadialGradient: gradient, createLinearGradient: gradient,
            measureText: () => ({ width: 0 }), fillText: () => undefined, strokeText: () => undefined,
            setLineDash: () => undefined,
        };
        return { out, c2d };
    };
    const saved = ctx.BABYLON.DynamicTexture;
    const icons = vm.runInContext('FSIcons', ctx);
    const savedIcon = icons && icons.canvas;
    if (icons) icons.canvas = () => undefined;
    const canvases = [];
    ctx.BABYLON.DynamicTexture = function () {
        const made = makeCanvas();
        canvases.push(made.out);
        this.hasAlpha = false;
        this.getContext = () => made.c2d;
        this.update = () => undefined;
        this.vScale = 1; this.vOffset = 0;
    };
    const view = { scene: null, planetMaterials: new Map() };
    try {
        // 1. Обычный мир: поверхность больше не покрыта декоративными
        //    синусоидами и случайными линиями.
        FS_VIEW.planetTexture(view, 'Testworld', null);
        const lines = canvases.at(-1).strokes.filter(p => p.pts.length >= 20 && !p.closed);
        if (lines.length) return 'на обычном мире остались случайные линии: ' + lines.length;

        // 2. Газовый мир: каждая полоса — длинная волна через весь диск,
        //    полосы покрывают почти всю высоту.
        FS_VIEW.planetTexture(view, 'Vigilus', null);
        const bands = canvases.at(-1).fills.filter(p => p.pts.length >= 100);
        if (bands.length < 10) return 'полос газового мира слишком мало: ' + bands.length;
        for (const band of bands) {
            const xs = band.pts.map(p => p[0]);
            if (Math.min(...xs) > 2 || Math.max(...xs) < size - 2) return 'полоса не проходит через всю планету';
        }
        const bandYs = bands.map(p => p.pts[0][1]);
        if (Math.min(...bandYs) > 40 || Math.max(...bandYs) < size - 40) return 'полосы собрались в середине: y ' + Math.min(...bandYs) + '…' + Math.max(...bandYs);

        // 3. Облака: центры распределены по площади диска, а не сидят клубком
        //    в середине; край тоже получает свою погоду.
        FS_VIEW.planetCloudTexture(view, 'Testcloud');
        const clouds = canvases.at(-1).ellipses;
        if (clouds.length < 24) return 'облаков слишком мало: ' + clouds.length;
        const radii = clouds.map(c => Math.hypot(c.x - R, c.y - R));
        if (Math.max(...radii) < R * .78) return 'облака не доходят до края: максимум ' + Math.round(Math.max(...radii));
        if (radii.filter(r => r < R * .25).length > 3) return 'облака сбились в клубок в середине';
        const quadrants = [0, 0, 0, 0];
        for (const c of clouds) quadrants[(c.x >= R ? 1 : 0) + (c.y >= R ? 2 : 0)]++;
        if (quadrants.some(n => n < 3)) return 'облака не во всех четвертях: ' + quadrants.join('/');
        // Even a dry, rocky world keeps a thin high veil; the planet should
        // never become a dead printed disc.
        FS_VIEW.planetCloudTexture(view, 'Umar', null, '?');
        if (canvases.at(-1).ellipses.length < 4) return 'у сухого мира Умар нет высоких облаков';
        FS_VIEW.planetCloudTexture(view, 'Eisen', null, '?');
        if (canvases.at(-1).ellipses.length < 8) return 'у Эйзена слишком мало облаков';

        // 4. Мир-кузня: плита выложена по широте и долготе и спроецирована на
        //    шар. Клетки у края обязаны быть уже, чем в центре, — иначе это
        //    просто фотография, наклеенная на круг.
        FS_VIEW.planetTexture(view, 'Alco', { name: 'Alco', capacity: 3, materiel: 1, assets: ['forge'] });
        const forge = canvases.at(-1);
        const box = pts => {
            const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
            return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys),
                w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys),
                cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2 };
        };
        const plates = forge.fills.map(p => box(p.pts)).filter(b => b.w > 12 && b.h > 7);
        if (plates.length < 50) return 'у мира-кузни нет плиты: клеток ' + plates.length;
        const plateQuads = [0, 0, 0, 0];
        for (const c of plates) plateQuads[(c.cx >= R ? 1 : 0) + (c.cy >= R ? 2 : 0)]++;
        if (plateQuads.some(n => n < 5)) return 'плита кузни не покрывает диск: ' + plateQuads.join('/');
        // Меридианы на шаре не вертикальны: у каждой плиты левый и правый
        // шов сходятся к полюсу, поэтому x нижнего угла не равен x верхнего.
        // Плоская сетка дала бы прямоугольники с постоянным x.
        const cells = forge.fills.filter(f => f.pts.length >= 9);
        let curved = 0;
        for (const fill of cells) {
            const a = fill.pts[0], z = fill.pts[fill.pts.length - 1];
            if (Math.abs(a[0] - z[0]) > 1.5 || Math.abs(a[1] - z[1]) > 1.5) curved++;
        }
        if (curved < 20) return 'швы кузни не изгибаются: ' + curved + ' плит из ' + cells.length;
        if (cells.length < 90) return 'на кузне слишком мало плит: ' + cells.length;
        const blocks = forge.rects.filter(r => r.kind === 'fill' && r.w >= 3 && r.w <= 44 && r.h >= 3 && r.h <= 34);
        if (blocks.length < 12) return 'у мира-кузни нет заводских кварталов: ' + blocks.length;

        // 5. Индивидуальный мир: Карнак рисует собственный некрополь, а не
        //    общий набор континентов. Рецепт должен давать плотную застройку.
        FS_VIEW.planetTexture(view, 'Carnac', null, '13A');
        const carnac = canvases.at(-1);
        if (carnac.rects.length < 100) return 'у Карнака слишком мало городских кварталов: ' + carnac.rects.length;
        FS_VIEW.planetTexture(view, 'An Torren Tooth', null, '11A');
        const torren = canvases.at(-1);
        if (!torren.fills.length) return 'у Ан Торрен Туз нет поверхности';

        // 6. Eisен и Dysunn попадали в случайные ледяные трещины и штормовые
        //    дуги. Теперь у них только широкая фактура поверхности.
        FS_VIEW.planetTexture(view, 'Eisen', null, '?');
        if (canvases.at(-1).strokes.some(p => p.pts.length >= 20 && !p.closed)) return 'у Eisen остались случайные ломаные линии';
        FS_VIEW.planetTexture(view, 'Dysunn', null, '?');
        if (canvases.at(-1).strokes.some(p => p.pts.length >= 20 && !p.closed)) return 'у Dysunn остались случайные завихрения';
        const drawEisenIslands = () => {
            FS_VIEW.planetTexture(view, 'Eisen', null, '?');
            return canvases.at(-1).fills.filter(p => p.closed && p.pts.length === 11);
        };
        const eisenIslands = drawEisenIslands();
        if (eisenIslands.length !== 25) return 'у Эйзена должно быть двадцать пять островов: ' + eisenIslands.length;
        const islandTooLarge = eisenIslands.some(p => {
            const xs = p.pts.map(point => point[0]), ys = p.pts.map(point => point[1]);
            return Math.max(...xs) - Math.min(...xs) > 70 || Math.max(...ys) - Math.min(...ys) > 70;
        });
        if (islandTooLarge) return 'острова Эйзена стали слишком крупными';
        const islandShape = spots => JSON.stringify(spots.map(p => p.pts));
        if (islandShape(drawEisenIslands()) !== islandShape(eisenIslands)) return 'архипелаг Эйзена меняется при повторной отрисовке';

        // 7. Настоящий рельеф не трогаем: лавовые разломы Нараки остаются.
        FS_VIEW.planetTexture(view, 'Naraka', null, '?');
        if (!canvases.at(-1).strokes.length) return 'у Нараки пропали лавовые разломы';

        // 8. Голубые миры больше не сводятся к одному большому силуэту:
        //    три континента, обломанные материки и водные ленты дают разные карты.
        const sampleLand = name => {
            const calls = [], original = ctx.fsPaintLand;
            ctx.fsPaintLand = function (...args) {
                calls.push({ x: args[3], y: args[4], scale: args[5], fill: args[6],
                    aspect: args[7] && args[7].aspect, single: args[7] && args[7].single });
                return original.apply(this, args);
            };
            try { FS_VIEW.planetTexture(view, name, null, '?'); }
            finally { ctx.fsPaintLand = original; }
            return calls;
        };
        const separated = spots => spots.every((a, i) => spots.slice(i + 1).every(b =>
            Math.hypot(a.x - b.x, a.y - b.y) > (a.scale + b.scale) * 1.35));
        const zaridge = sampleLand('Zaridge');
        if (zaridge.length !== 3 || !separated(zaridge)) return 'у Зариджа должно быть три отдельных материка: ' + zaridge.length;
        if (new Set(zaridge.map(spot => spot.fill)).size !== 3) return 'три материка Зариджа должны отличаться цветом';
        const tyllerca = sampleLand('Tyllerca');
        if (tyllerca.length !== 4 || !separated(tyllerca)) return 'у Тиллерки пропали обломанные материки: ' + tyllerca.length;
        const braid = sampleLand('Caerfridous');
        if (braid.length !== 3 || braid.some(p => p.aspect >= .5)) return 'у Кэрфридуса пропала узкая водная коса';
        const western = sampleLand('Smgrna');
        if (western.length !== 1 || western[0].scale < R * 1.05 || western[0].single !== false
            || Math.abs(western[0].x - R) > R * .2 || Math.abs(western[0].y - R) > R * .2) {
            return 'у Смгрны нет почти сплошного материка';
        }
        FS_VIEW.planetTexture(view, 'Smgrna', null, '?');
        const smgrnaMap = canvases.at(-1);
        const lakeX = .32 * size + 68, lakeY = .36 * size + 27;
        const lake = smgrnaMap.ellipses.some(e => Math.abs(e.x - lakeX) < .01 && Math.abs(e.y - lakeY) < .01
            && e.rx === 15 && e.ry === 9);
        const lakeShore = smgrnaMap.ellipses.some(e => Math.abs(e.x - lakeX) < .01 && Math.abs(e.y - lakeY) < .01
            && e.rx === 18 && e.ry === 12);
        if (!lake || !lakeShore) return 'на материке Смгрны пропало небольшое озеро с берегом';
        const sanctuary = sampleLand('Antique Sanctuary');
        if (sanctuary.length !== 2 || !separated(sanctuary) || sanctuary[0].fill === sanctuary[1].fill) {
            return 'континенты Святилища Древних должны быть отдельными и разных цветов';
        }
        const rocky = sampleLand('Umar');
        if (rocky.length !== 2) return 'скальные террасы Умара не разделены: ' + rocky.length;
        const organic = sampleLand('Darutha');
        if (organic.length !== 2) return 'живая суша Даруты не обрамляет внутренние моря: ' + organic.length;
        const ice = sampleLand('Lemmos');
        if (ice.length !== 3) return 'ледяные языки Леммоса не распались на отдельные шельфы: ' + ice.length;
        const lavaField = sampleLand('Tanvonne');
        if (lavaField.length !== 4) return 'базальтовая корка Танвонна не расколота: ' + lavaField.length;
        const forgeWorld = sampleLand('Machtraumung');
        const forgeProfile = vm.runInContext("FS_PLANET_PROFILES['machtraumung']", ctx);
        if (forgeWorld.length !== 2 || FS_VIEW.worldType('Machtraumung', null, '?') !== 'volcanic'
            || !forgeProfile || forgeProfile.motif !== 'orbital-forge') {
            return 'у мира-кузни Махтраумунг пропали базальтовые плиты или его особый мотив';
        }
        const impact = sampleLand('An Torren Tooth');
        if (impact.length !== 1) return 'у Ан Торрен Туза изменён особый ударный ландшафт';
        // Снимки владельца: сплошной ледок, разломы, кратер на всю планету.
        {
            const boxOf = p => {
                const xs = p.pts.map(q => q[0]), ys = p.pts.map(q => q[1]);
                return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys),
                    cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2 };
            };
            const canvasOf = name => { FS_VIEW.planetTexture(view, name, null, '?'); return canvases.at(-1); };
            const zand = canvasOf('Zandirea');
            const riverOf = cv => cv.fills.some(p => {
                if (!p.closed) return false;
                const b = boxOf(p);
                return b.w > 400 && b.h > 60 && Math.abs(b.cy - R) < 70 && p.pts.length < 40;
            });
            if (riverOf(zand)) return 'у Зандииры осталась река по экватору';
            const cracks = zand.strokes.filter(p => p.pts.length >= 3 && p.pts.length <= 8);
            if (cracks.length < 6) return 'у Зандииры нет серых разломов: ' + cracks.length;
            const isth = canvasOf('Isthar');
            if (riverOf(isth)) return 'у Истара осталась река по экватору';
            // Большой кратер: широкая эллиптическая чаша с ободом у центра.
            const torrenNow = canvasOf('An Torren Tooth');
            const craters = torrenNow.ellipses.filter(e => e.rx >= 74 && e.rx <= 84 && e.ry / e.rx > .7 && e.ry / e.rx < .95);
            if (!craters.length || !craters.some(e => Math.hypot(e.x - R, e.y - R) < R * .55)) return 'у Ан Торрен Туза нет заметного кратера: ' + craters.length;
            const rim = torrenNow.ellipses.filter(e => e.rx >= 82 && e.rx <= 92 && e.ry / e.rx > .7 && e.ry / e.rx < .95);
            if (!rim.length) return 'у Ан Торрен Туза нет обода кратера';
            // Линии от кратера не уходят тонкой струёй к какому-то краю диска.
            const streams = torrenNow.strokes.filter(p => p.pts.length >= 3 && boxOf(p).w < 60 && boxOf(p).h > 150);
            if (streams.length) return 'у Ан Торрен Туза остались линии от кратера: ' + streams.length;
            // Barracha и Tanvonne: лавовых рек через планету нет — только корка и кратеры.
            const limbOf = q => Math.hypot(q[0] - R, q[1] - R) > R - 14;
            for (const name of ['Barracha', 'Tanvonne']) {
                const rivers = canvasOf(name).strokes.filter(p => p.pts.length === 2
                    && limbOf(p.pts[0]) && limbOf(p.pts[1])
                    && Math.hypot(p.pts[0][0] - p.pts[1][0], p.pts[0][1] - p.pts[1][1]) > R * 1.2);
                if (rivers.length) return 'у ' + name + ' остались лавовые реки через всю планету: ' + rivers.length;
            }
            // Лавовые реки: русло от лимба до лимба с притоками, а не веер штрихов.
            for (const name of ['Ferricus', 'Fidis Alte']) {
                const paths = canvasOf(name).strokes.filter(p => p.pts.length >= 3);
                const main = paths.filter(p => p.pts.length >= 4
                    && limbOf(p.pts[0]) && limbOf(p.pts[p.pts.length - 1])
                    && Math.hypot(p.pts[0][0] - p.pts[p.pts.length - 1][0], p.pts[0][1] - p.pts[p.pts.length - 1][1]) > R * 1.2);
                if (main.length < 2) return 'у ' + name + ' нет главного русла от края до края: ' + main.length;
                if (paths.length < 12) return 'у ' + name + ' русло без притоков: путей ' + paths.length;
            }
            // Сильварис: жилы расходятся от одной горячей точки ветвящимся рисунком.
            const sylPaths = canvasOf('Sylvaris').strokes.filter(p => p.pts.length >= 4);
            if (sylPaths.length < 6) return 'у Сильвариса жилы не ветвятся от горячей точки: ' + sylPaths.length;
        }
        const isthar = sampleLand('Isthar');
        if (isthar.length !== 1) return 'у Истара потерян цельный шельф';
        const naraka = sampleLand('Naraka');
        if (naraka.length !== 1 || !canvases.at(-1).strokes.length) return 'у Нараки нарушен особый лавовый край';
        const layouts = [zaridge, tyllerca, braid, western, rocky, organic, ice, lavaField, forgeWorld]
            .map(layout => JSON.stringify(layout));
        if (new Set(layouts).size !== layouts.length) return 'разные мотивы суши свелись к одной композиции';
        const blueWaterWorlds = ['Et Glor BH', 'Twyll', 'Tiltora', 'Andelis', 'Aelonia',
            'Albrechts Hold', 'Echolysis', 'Haamus Foor', 'Salissa', 'Sarder', 'Antique Sanctuary',
            'Poenitentiarium', 'Aterarium 10'];
        for (const name of blueWaterWorlds) {
            if (sampleLand(name).length < 2) return name + ': named coastline fell back to a single landmass';
        }
        if (JSON.stringify(sampleLand('Zaridge')) !== JSON.stringify(zaridge)) return 'форма суши Зариджа меняется при повторной отрисовке';
        return true;
    } finally {
        ctx.BABYLON.DynamicTexture = saved;
        if (icons) icons.canvas = savedIcon;
    }
});

// ============================================================================
//  Миры-корабли: столица-улей Тиранид и крафтворлд Эльдар — это арт на
//  планетном диске, а не 3D-корпус. Проверяем лицо, высоту и данные мира.
// ============================================================================
screen('ship-world-1', 'корабль-улей и крафтворлд — это арт на планетном диске, а не 3D-корпус', () => {
    if (!realBabylon) realBabylon = createRequire(import.meta.url)(path.join(ROOT, 'libs/babylon.js'));
    const B = realBabylon;
    const oldBabylon = ctx.BABYLON;
    ctx.BABYLON = B;
    let World3D;
    try { World3D = vm.runInContext('World3D', ctx); } catch (e) {
        vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/World3D.js'), 'utf8'), ctx, { filename: 'js/World3D.js' });
        World3D = vm.runInContext('World3D', ctx);
    }
    const savedAdd = World3D.addObject;
    World3D.addObject = () => undefined;
    const icons = vm.runInContext('FSIcons', ctx);
    const savedIcon = icons && icons.canvas;
    if (icons) icons.canvas = () => undefined;
    const engine = new B.NullEngine();
    const scene = new B.Scene(engine);
    const drawn = { fills: 0, strokes: 0, arcs: 0 };
    const fakeCtx = {
        clearRect: () => undefined, fillRect: () => { drawn.fills++; }, strokeRect: () => undefined,
        save: () => undefined, restore: () => undefined, clip: () => undefined,
        translate: () => undefined, rotate: () => undefined, scale: () => undefined,
        beginPath: () => undefined, closePath: () => undefined, moveTo: () => undefined,
        lineTo: () => undefined, quadraticCurveTo: () => undefined, bezierCurveTo: () => undefined,
        arc: () => { drawn.arcs++; }, ellipse: () => undefined,
        fill: () => { drawn.fills++; }, stroke: () => { drawn.strokes++; }, rect: () => undefined,
        roundRect: () => undefined,
        createLinearGradient: () => ({ addColorStop: () => undefined }),
        createRadialGradient: () => ({ addColorStop: () => undefined }),
        measureText: () => ({ width: 0 }), fillText: () => undefined, strokeText: () => undefined,
        set font(v) { this._font = v; }, get font() { return this._font; },
    };
    const savedDT = B.DynamicTexture;
    B.DynamicTexture = function (name) {
        this.name = name;
        this.hasAlpha = false;
        this.getContext = () => fakeCtx;
        this.update = () => undefined;
    };
    const view = {
        scene, materials: new Map(), planetMaterials: new Map(),
        material(name, hex, opts) {
            const key = name + '|' + hex + '|' + JSON.stringify(opts || {});
            if (!this.materials.has(key)) {
                const m = new B.StandardMaterial('test-' + key, scene);
                m.diffuseColor = B.Color3.FromHexString(hex);
                if (opts && opts.emissive) m.emissiveColor = B.Color3.FromHexString(hex).scale(.6);
                if (opts && opts.alpha != null) m.alpha = opts.alpha;
                this.materials.set(key, m);
            }
            return this.materials.get(key);
        },
    };
    try {
        // Capital ships are not a separate kind of visual object. They use the
        // ordinary planet recipe (bioship / craftworld), the same clouds, the
        // same dossier and the same disc as every rocky world.
        const expected = {
            'Hive Fleet Leviathan': 'bioship',
            'Sunken': 'craftworld',
            'Emilien': 'craftworld',
        };
        for (const [name, type] of Object.entries(expected)) {
            if (!FS_VIEW.isShipWorld(name, { assets: [] })) return name + ' не признан миром-кораблём';
            if (FS_VIEW.worldType(name, { assets: [] }, '?') !== type) {
                return name + ': неверный тип мира ' + FS_VIEW.worldType(name, { assets: [] }, '?');
            }
            if (FS_VIEW.shipWorldTexture || FS_VIEW.shipWorldArt || FS_VIEW.paintShipWorldPainting) {
                return 'у миров-кораблей остался отдельный арт вместо планетного рецепта';
            }
            drawn.fills = 0; drawn.strokes = 0; drawn.arcs = 0;
            const mats = FS_VIEW.planetMaterial(view, name, { name, capacity: 4, materiel: 2, assets: ['forge'] }, '?');
            if (!mats || !mats.surface || !mats.surface.diffuseTexture) return name + ': нет планетной текстуры';
            if (!/^fs-planet-disc-/.test(mats.surface.diffuseTexture.name)) {
                return name + ': на диск попала не планетная текстура — ' + mats.surface.diffuseTexture.name;
            }
            if (drawn.fills < 2) return name + ': планетный рецепт не нарисовался';
            if (mats.clouds.alpha === 0 || mats.clouds2.alpha === 0) return name + ': у мира-корабля отключены облака';
            if (view.planetMaterials.has('?:' + name + ':ship')) return name + ': остался отдельный материал корабля';
        }
        // On the board it is the same disc, body, halo and picking data as a
        // planet — no hull meshes and no separate label plate.
        const app = { location: { terrain: { heightAt: () => 0 }, view: {} } };
        const mapView = {
            scene, materials: view.materials, planetMaterials: new Map(), planets: new Map(),
            material: (...args) => view.material(...args),
        };
        const world = { name: 'Hive Fleet Leviathan', capacity: 4, materiel: 2, assets: ['forge'] };
        FS_VIEW.updatePlanets(app, mapView, {
            systems: [{ id: 'sys', row: 0, col: 0, areas: [{ pos: 'TL', world }] }],
        });
        const placed = mapView.planets.get('sys:TL');
        if (!placed || !placed.ship) return 'корабль не попал на карту';
        if (!placed.mesh || !placed.mesh.name.startsWith('fs-world-')) return 'на карте построен не планетный диск';
        if (!placed.mesh.isPickable) return 'диск корабля не нажимается';
        if (!placed.layers.some(m => m.name.startsWith('fs-world-body'))) return 'у диска нет тела мира';
        if (placed.layers.some(m => /fs-ship-hull|fs-ship-spine|fs-ship-dome/.test(m.name))) return 'на карте остался 3D-корпус';
        if (placed.mesh.metadata.ship !== true || placed.mesh.metadata.world !== world.name) return 'у диска нет данных мира';
        if (!placed.layers.filter(m => m !== placed.mesh).every(m => !m.isPickable)) return 'части диска перехватывают нажатие';
        if (Math.abs(placed.mesh.position.y - (6.5 + FS_VIEW.PLANET_H + .12)) > .2) return 'диск стоит не на высоте мира: ' + placed.mesh.position.y;
        return true;
    } finally {
        B.DynamicTexture = savedDT;
        World3D.addObject = savedAdd;
        if (icons) icons.canvas = savedIcon;
        ctx.BABYLON = oldBabylon;
        scene.dispose();
        engine.dispose();
    }
});

// ============================================================================
//  Флаги фракций: лицо закрытого жетона приказа и полотно флага цели рисуются
//  векторами, без буквенных сокращений и без шрифта вообще.
// ============================================================================
screen('faction-textures-1', 'флаги всех 12 фракций рисуются векторами, без двухбуквенных подписей', () => {
    if (!realBabylon) realBabylon = createRequire(import.meta.url)(path.join(ROOT, 'libs/babylon.js'));
    const B = realBabylon;
    const oldBabylon = ctx.BABYLON;
    ctx.BABYLON = B;
    const engine = new B.NullEngine();
    const scene = new B.Scene(engine);
    const drawn = [];
    const brush = new Proxy(function () {}, {
        get: (target, key) => {
            if (key === 'fillText' || key === 'strokeText') return (...args) => drawn.push([key, ...args]);
            if (key === 'measureText') return () => ({ width: 10 });
            if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => brush;
            return () => brush;
        },
        set: () => true,
        apply: () => brush,
    });
    const savedTexture = B.DynamicTexture;
    B.DynamicTexture = function (name) {
        this.name = name;
        this.hasAlpha = false;
        this.getContext = () => brush;
        this.update = () => undefined;
    };
    const view = { scene, factionTex: new Map(), factionFlagTex: new Map() };
    try {
        for (const f of FS_CATALOG_SCREENS.factions) {
            const face = FS_VIEW.factionTexture(view, f.id);
            const flag = FS_VIEW.factionFlagTexture(view, f.id);
            if (!face || !flag) return f.id + ': флаг не создался';
        }
        if (drawn.length) return 'на флаге появилась буквенная подпись: ' + drawn.slice(0, 3).join('|');
        if (view.factionTex.size !== FS_CATALOG_SCREENS.factions.length) return 'не у всех фракций свой жетон';
        return true;
    } finally {
        B.DynamicTexture = savedTexture;
        ctx.BABYLON = oldBabylon;
        scene.dispose();
        engine.dispose();
    }
});

screen('battle-card-art-1', 'картинки боевых карт заполняют отведённое окно с обрезкой, а не уменьшаются целиком до нечитаемого вида', () => {
    const css = fs.readFileSync(path.join(ROOT, 'js/fs/FSUI.css'), 'utf8');
    for (const name of ['fs-battle-card-art', 'fs-event-hand-art', 'fs-card-preview-art']) {
        const rule = new RegExp('\\.' + name + '\\{([^}]*)\\}').exec(css);
        if (!rule) return 'нет правила .' + name;
        const body = rule[1];
        if (!/object-fit:cover/.test(body)) return name + ' всё ещё уменьшает картинку целиком вместо обрезки: ' + body;
        if (/object-fit:contain/.test(body)) return name + ' оставил contain рядом с cover: ' + body;
        const h = /height:(\d+)px/.exec(body);
        if (!h || Number(h[1]) < 48) return name + ' слишком низкая';
    }
    return true;
});

screen('battle-hand-size-1', 'на широком экране карты руки крупнее, а не уменьшены до нечитаемого вида', () => {
    const css = fs.readFileSync(path.join(ROOT, 'js/fs/FSUI.css'), 'utf8');
    const wide = css.match(/@media\(min-width:1000px\)\{\.fs-shell:not\(\.is-mobile\) \.fs-battle-hand\{([^}]*)\}\}/);
    if (!wide) return 'нет крупного масштаба руки для широкого экрана';
    const scale = Number((/--fs-hand-scale:([\d.]+)/.exec(wide[1]) || [])[1] || 0);
    if (scale < .8) return 'карты на широком экране всё ещё мелкие: ' + scale;
    return true;
});

screen('battle-hover-1', 'увеличенная карта в руке расставляет соседей, а не накрывает их собой', () => {
    const css = fs.readFileSync(path.join(ROOT, 'js/fs/FSUI.css'), 'utf8');
    const base = css.match(/\.fs-battle-card\{([^}]*)\}/);
    if (!base || !/transform-origin:0 100%/.test(base[1])) return 'место карты не совпадает с её видимой шириной';
    const hover = css.match(/\.fs-battle-card:hover:not\(:disabled\)\{([^}]*)\}/);
    if (!hover) return 'нет правила наведения на карту';
    const body = hover[1];
    const scale = Number((/scale\(([\d.]+)\)/.exec(body) || [])[1] || 0);
    if (!scale || scale > 1.25) return 'карта всё ещё накрывает соседей: scale ' + scale;
    if (/margin-(left|right):/.test(body)) return 'наведение меняет раскладку соседних карт вместо стабильного промежутка';
    const alt = css.match(/\.fs-battle-hand\.is-alt \.fs-battle-card:hover:not\(:disabled\)\{([^}]*)\}/);
    const altScale = Number((alt && /scale\(([\d.]+)\)/.exec(alt[1]) || [])[1] || 0);
    if (altScale < 1.3) return 'alt не увеличивает карту заметно сильнее: scale ' + altScale;
    return true;
});

screen('card-art-unique-1', 'у каждой карты своя картинка: ни одна пара карт не делит один и тот же файл', () => {
    const source = fs.readFileSync(path.join(ROOT, 'js/fs/FSCardArt.js'), 'utf8');
    const byHash = new Map();
    for (const m of source.matchAll(/^\s*"([^"]+)":\s*"([^"]+)",?$/gm)) {
        const [, name, rel] = m;
        const file = path.join(ROOT, rel);
        if (!fs.existsSync(file)) return name + ': нет файла ' + rel;
        const hash = crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex');
        if (!byHash.has(hash)) byHash.set(hash, []);
        byHash.get(hash).push(name);
    }
    const dup = [...byHash.values()].find(names => names.length > 1);
    if (dup) return 'одна картинка у нескольких карт: ' + dup.join(' = ');
    return true;
});

screen('faction-crests-1', 'гербы фракций — двенадцать разных печатных знаков с собственными цветами, без силуэта-заглушки', () => {
    const ids = FS_CATALOG_SCREENS.factions.map(f => f.id);
    if (ids.length !== 12) return 'фракций не двенадцать: ' + ids.length;
    const seen = new Set();
    for (const id of ids) {
        const name = FS_ICONS_SCREENS.factionSigil(id);
        const shape = FS_ICONS_SCREENS.shape(name);
        if (!shape || !shape.parts || shape.parts.length < 4) return id + ': герб пуст или слишком прост';
        // A crest is printed in its own colours; a recolourable mono silhouette
        // is exactly the invented placeholder this check exists to catch.
        const fixed = shape.parts.filter(p => typeof p.fill === 'string' && /^#/.test(p.fill)
            && !['main', 'light', 'dark', 'ink', 'paper'].includes(p.fill));
        if (fixed.length < 2) return id + ': у герба нет собственных цветов';
        const key = JSON.stringify(shape.parts);
        if (seen.has(key)) return id + ': герб совпал с другим';
        seen.add(key);
        if (id !== 'имперская-гвардия' && name === 'faction.guard') return id + ': остался запасной герб гвардии';
        const svg = FS_ICONS_SCREENS.svg(name);
        if (!svg || /<text|<tspan/i.test(svg)) return id + ': герб рисуется буквами';
    }
    return true;
});

screen('faction-crest-drawer-1', 'в карточке фракции нарисован её герб, а не первая буква названия', () => {
    return withAltUI(() => {
        const st = party('drawer-crest');
        const p = st.players[0];
        FSUI.factionSeat = 0;
        FSUI.drawerMounted = false;
        const drawer = FSUI.renderFactionDrawer(FS_RULES.view(st, 0));
        if (!drawer) return 'карточка фракции не собралась';
        const crest = nodesWithClass(drawer, 'fs-drawer-crest')[0];
        if (!crest) return 'в заголовке нет места под герб';
        const icon = crest.getAttribute('data-icon');
        if (!icon) return 'в заголовке осталась буква: ' + (crest.textContent || '');
        const wanted = FS_ICONS_SCREENS.factionSigil(p.faction);
        if (icon !== wanted) return 'показан не герб фракции: ' + icon + ' вместо ' + wanted;
        if (crest.textContent) return 'рядом с гербом осталась буквенная подпись: ' + crest.textContent;
        return true;
    });
});

screen('faction-crests-2', 'исправленные гербы держат печатные признаки планшетов, а не прежние выдуманные фигуры', () => {
    const parts = id => FS_ICONS_SCREENS.shape(FS_ICONS_SCREENS.factionSigil(id)).parts;
    // Chaos: eight black five-point blades inside the gold ring, not a cog.
    const chaos = parts('космодесант-хаоса');
    const blades = chaos.filter(p => p.t === 'p' && p.fill === '#1b1714' && p.pts.length === 5);
    if (blades.length !== 8) return 'у Хаоса не восемь лучей звезды: ' + blades.length;
    if (!chaos.some(p => p.fill === '#efe6d0')) return 'у звезды Хаоса нет черепа';
    // T'au: the planchet prints a black sept mark on a bone disc.
    const tau = parts('империя-тау');
    if (tau[0].fill !== '#efe6d0') return 'диск Тау не костяной, как на планшете';
    if (!tau.some(p => p.fill === '#171310')) return 'у Тау пропал чёрный знак септа';
    // Inquisition: green I and wings, not the old red cross with scrolls.
    const inq = parts('инквизиция');
    if (inq.some(p => p.fill === '#531b1b')) return 'у Инквизиции остался старый красный крест';
    if (!inq.some(p => p.fill === '#1d6b3a')) return 'у Инквизиции нет зелёной «I»';
    // Necrons: an open ring and the two legs of the ankh.
    const nec = parts('некроны');
    if (!nec.some(p => p.t === 'c' && p.fill === 'none' && p.ring > 2)) return 'некронское кольцо снова залито, а не открыто';
    if (nec.filter(p => p.t === 'p').length < 5) return 'у некронов пропали ноги анха';
    // Tyranids: the smooth coil has no invented spikes past the disc.
    const tyr = parts('тираниды');
    const far = tyr.flatMap(p => (p.pts || []).map(q => q[0]));
    if (far.some(x => x > 28)) return 'у тиранидов снова выдуманные шипы за диском';
    if (tyr.filter(p => p.fill === '#3a1a63').length < 7) return 'у тиранидов нет выкусов на спирали';
    return true;
});

// ============================================================================
// Forbidden Stars: catalogue badges, room dossiers and action-aware board UI.

screen('unit-icons-catalog-1', 'у каждого отряда всех фракций есть своя векторная тематическая иконка без текста-заглушки', () => {
    let count = 0;
    for (const faction of FS_CATALOG_SCREENS.factions) {
        const signatures = new Set();
        for (const def of faction.units || []) {
            const icon = FS_ICONS_SCREENS.unitIcon(faction.id, def.id, def);
            if (!icon || !icon.startsWith('unit.')) return faction.id + '/' + def.id + ': осталась общая метка ' + icon;
            const shape = FS_ICONS_SCREENS.shape(icon);
            if (!shape || !shape.parts || !shape.parts.length) return faction.id + '/' + def.id + ': иконка не нарисована';
            const svg = FS_ICONS_SCREENS.svg(icon);
            if (!svg || /<text|undefined/i.test(svg)) return faction.id + '/' + def.id + ': иконка содержит текст или пустые значения';
            const signature = JSON.stringify(shape.parts) + '|' + ((shape.model && shape.model.img) || '');
            if (signatures.has(signature)) return faction.id + ': у разных отрядов совпала иконка ' + def.name;
            signatures.add(signature);
            count++;
        }
    }
    if (count < 60) return 'проверено только ' + count + ' отрядов';
    return true;
});

screen('unit-icons-catalog-2', 'иконки отрядов — портреты их собственных моделей: файл существует, уникален и не устарел', () => {
    const models = UNIT_ICON_GEN.factionUnitModels();
    const types = UNIT_ICON_GEN.unitTypes();
    const imgs = new Map();
    let withModel = 0, total = 0;
    for (const faction of FS_CATALOG_SCREENS.factions) {
        for (const def of faction.units || []) {
            total++;
            const shape = FS_ICONS_SCREENS.shape(FS_ICONS_SCREENS.unitIcon(faction.id, def.id, def));
            if (!shape) return faction.id + '/' + def.id + ': иконка не нарисована';
            const key = faction.id + '/' + def.id;
            if (!shape.model) continue;
            withModel++;
            // The provenance: a real model file and its painted portrait.
            if (!/\.(obj|unity3d)$/i.test(shape.model.src)) return key + ': источник иконки не модель: ' + shape.model.src;
            if (!shape.model.img || !/^docs\/forbidden-stars\/unit-icons\/[0-9a-f]{32}\.png$/.test(shape.model.img)) {
                return key + ': портрет указан не путём к PNG: ' + shape.model.img;
            }
            const full = path.join(ROOT, shape.model.img);
            if (!fs.existsSync(full)) return key + ': файл портрета потерян: ' + shape.model.img;
            const png = fs.readFileSync(full);
            if (png.length < 100 || png[0] !== 0x89 || png[1] !== 0x50) return key + ': портрет не PNG';
            if (imgs.has(shape.model.img)) return 'один портрет на два отряда: ' + imgs.get(shape.model.img) + ' и ' + key;
            imgs.set(shape.model.img, key);
            // The DOM really shows the portrait, not a glyph.
            const url = FS_ICONS_SCREENS.url(FS_ICONS_SCREENS.unitIcon(faction.id, def.id, def));
            if (!url.includes(shape.model.img)) return key + ': иконка в панелях показывает не портрет';
        }
    }
    if (total < 71) return 'проверено только ' + total + ' отрядов';
    if (withModel < 71) return 'портреты моделей есть только у ' + withModel + ' из ' + total;
    // The DOM clip: every painted portrait must announce its baked tier
    // frame, or the panel rounds it back into a disc whatever the tier.
    const frameWant = { 'имперская-гвардия/огрины': 'square', 'имперская-гвардия/крейсеры': 'trap', 'некроны/ктан': 'cross', 'имперская-гвардия/танки-леман-русс': 'hexagon', 'некроны/воины': 'circle' };
    for (const [k, want] of Object.entries(frameWant)) {
        const [f, u] = k.split('/');
        const got = FS_ICONS_SCREENS.portraitShape(FS_ICONS_SCREENS.unitIcon(f, u));
        if (got !== want) return k + ': рамка портрета «' + got + '», ожидалась «' + want + '»';
        const storedFrame = FS_ICONS_SCREENS.shape(FS_ICONS_SCREENS.unitIcon(f, u)).model.frame;
        if (storedFrame !== want) return k + ': модельная рамка портрета «' + storedFrame + '», ожидалась «' + want + '»';
    }
    // Freshness: the model on disk must still render into the stored portrait.
    for (const key of ['имперская-гвардия/гвардейцы', 'имперская-гвардия/танки-леман-русс', 'эльдары/фрегаты-класса-хелебор']) {
        const [f, u] = key.split('/');
        const spec = models[f] && models[f][u];
        if (!spec) return key + ': модель не найдена в FACTION_UNIT_MODELS';
        const stored = FS_ICONS_SCREENS.shape(FS_ICONS_SCREENS.unitIcon(f, u)).model;
        const P = UNIT_ICON_GEN.portraitParams(key, types[key] || 'ground');
        let portrait = UNIT_ICON_GEN.unitPortrait(spec, types[key] || 'ground', P.yaw, P.framing, P.tier, P.zoom, P.tilt, P.panY, P.panX);
        if (portrait) portrait = UNIT_ICON_GEN.applyFrameMask(portrait, UNIT_ICON_GEN.shapeFor(types[key] || 'ground', P.tier));
        if (!portrait || !stored) return key + ': модель или её портрет не читается';
        const fresh = UNIT_ICON_GEN.encodePng(portrait, 96, 96);
        const onDisk = fs.readFileSync(path.join(ROOT, stored.img));
        if (!onDisk.equals(fresh)) return key + ': портрет устарел — модель на диске другая, перезапустите node tools/fs-unit-icons.mjs';
    }
    // Structures: one shared portrait per kind (the same model for every
    // faction), framed per the owner's sketch — city in a triangle, factory
    // in a wide rectangle, bastion in a square. The DOM clip must announce
    // the same frame the PNG wears.
    for (const [type, sp] of Object.entries(UNIT_ICON_GEN.STRUCTURE_PORTRAITS)) {
        const name = FS_ICONS_SCREENS.structureIcon(type);
        if (name !== 'struct.' + type) return 'structure/' + type + ': иконка не struct.*: ' + name;
        const shaped = FS_ICONS_SCREENS.shape(name);
        if (!shaped || !shaped.model || !shaped.model.img) return 'structure/' + type + ': у иконки нет портрета';
        if (shaped.model.frame !== sp.shape) return 'structure/' + type + ': рамка портрета «' + shaped.model.frame + '», ожидалась «' + sp.shape + '»';
        if (FS_ICONS_SCREENS.portraitShape(name) !== sp.shape) return 'structure/' + type + ': portraitShape не отдаёт «' + sp.shape + '»';
        let portrait = UNIT_ICON_GEN.unitPortrait(sp.spec, 'ground', sp.yaw || 0, 'full', 1, sp.zoom || 1, 0);
        if (portrait) portrait = UNIT_ICON_GEN.applyFrameMask(portrait, sp.shape);
        if (!portrait) return 'structure/' + type + ': модель не читается';
        const fresh = UNIT_ICON_GEN.encodePng(portrait, 96, 96);
        const onDisk = fs.readFileSync(path.join(ROOT, shaped.model.img));
        if (!onDisk.equals(fresh)) return 'structure/' + type + ': портрет устарел — перезапустите node tools/fs-unit-icons.mjs';
    }
    return true;
});
screen('lobby-faction-drawer-1', 'герб фракции в лобби открывает досье с отрядами, стартовой колодой и событиями и не протекает в партию', () => {
    return withAltUI(({ root }) => {
        let chosen = '';
        drawLobby({
            players: LOBBY_SEATS, factions: LOBBY_FACTIONS, faction: 'эльдары', name: 'Хозяин', me: 'p1',
            host: 'p1', isHost: true, onFaction: id => { chosen = id; },
        });
        const crestOf = () => nodesWithClass(root, 'fs-faction-crest')
            .find(n => n.getAttribute('data-icon') === FS_ICONS_SCREENS.factionSigil('эльдары'));
        const crest = crestOf();
        if (!crest) return 'у плитки эльдар нет герба';
        const adapted = FSUI.lobbyFactionState('эльдары', LOBBY_SEATS[0]);
        if (!adapted || adapted.players[0].supply || adapted.players[0].eventHand || adapted.players[0].decksCombatKnown) {
            return 'адаптер лобби выдумал игровые данные игрока';
        }
        crest.click();
        if (chosen) return 'клик по гербу тоже выбрал фракцию';
        let drawer = nodesWithClass(root, 'fs-faction-drawer')[0];
        if (!drawer) return 'герб не открыл досье фракции';
        const tabs = nodesWithClass(drawer, 'fs-drawer-tab');
        const labels = tabs.map(t => t.textContent).join('|');
        if (labels !== 'Фракция|Стартовая колода|События') return 'вкладки лобби не такие: ' + labels;
        let text = textsOf(drawer).join(' ');
        if (!text.includes('Аспектные воины') || !text.includes('Способность фракции')) return 'досье не показывает каталог отрядов и способность';
        if (/В резерве|у вас на руке|Колода пуста/.test(text) || nodesWithClass(drawer, 'fs-unit-count').length) {
            return 'в лобби показаны счётчики запаса или руки';
        }
        // The starting deck is the printed recipe: five base cards, two copies.
        const base = FS_CATALOG_SCREENS.baseCombatCards('эльдары');
        tabs.find(t => /Стартовая колода/.test(t.textContent)).click();
        drawer = nodesWithClass(root, 'fs-faction-drawer')[0];
        if (!drawer) return 'вкладка стартовой колоды закрыла досье';
        text = textsOf(drawer).join(' ');
        if (!text.includes('Стартовая колода') || !text.includes('Всего карт: 10')) return 'стартовая колода не объясняет свой состав';
        for (const card of base) if (!text.includes(card.name)) return 'в стартовой колоде нет карты ' + card.name;
        const counts = nodesWithClass(drawer, 'fs-deck-count');
        if (counts.length !== base.length || !counts.every(c => c.textContent === '×2')) return 'у карт стартовой колоды нет счётчика ×2';
        if (/В резерве|у вас на руке|Колода пуста/.test(text) || nodesWithClass(drawer, 'fs-unit-count').length) {
            return 'стартовая колода показала игровые счётчики';
        }
        // The event deck is the complete printed set, no game state inside.
        const events = FS_CATALOG_SCREENS.eventCards('эльдары');
        nodesWithClass(drawer, 'fs-drawer-tab').find(t => t.textContent === 'События').click();
        drawer = nodesWithClass(root, 'fs-faction-drawer')[0];
        if (!drawer) return 'вкладка колоды событий закрыла досье';
        text = textsOf(drawer).join(' ');
        if (!text.includes('События фракции')) return 'вкладка событий не названа';
        for (const card of events) if (!text.includes(card.name)) return 'в колоде событий нет карты ' + card.name;
        if (nodesWithClass(drawer, 'fs-event-row').length !== events.length) return 'колода событий показала не все карты';
        if (/у вас на руке|План в игре|Сейчас играет|скрытых карт на руке/.test(text)) return 'в лобби показано состояние событий партии';
        if (/В резерве|Колода пуста/.test(text)) return 'колода событий показала игровые счётчики';
        nodesWithClass(drawer, 'fs-drawer-close')[0].click();
        if (nodesWithClass(root, 'fs-faction-drawer').length || FSUI.lobbyFactionId !== null || FSUI.factionSeat !== null) {
            return 'закрытие досье не вернуло состояние лобби';
        }
        if (!nodesWithClass(root, 'fs-lobby').length) return 'после закрытия досье лобби пропало';
        const reopened = crestOf();
        if (!reopened) return 'после закрытия герб не вернулся';
        reopened.dispatch('keydown', { key: 'Enter' });
        if (!nodesWithClass(root, 'fs-faction-drawer').length) return 'Enter на гербе не открыл досье';
        FSUI.update(party('lobby-drawer-exit'), SCREEN_CTX);
        if (nodesWithClass(root, 'fs-faction-drawer').length || FSUI.factionSeat !== null) return 'лоббное досье осталось поверх первой отрисовки партии';
        return true;
    });
});

screen('drawer-escape-1', 'Escape закрывает досье, не отменяя выбор на доске под ним', () => {
    return withAltUI(({ fireWindow }) => {
        const st = party('drawer-escape');
        st.phase = 'operations'; st.turn = 0; st.order = null; st.combat = null;
        FSUI.factionSeat = 0; FSUI.lobbyFactionId = null; FSUI.drawerMounted = true;
        FSUI.renderState = null; FSUI.renderCtx = null; FSUI.currentLobby = null;
        let cancelled = 0;
        const game = Object.assign(Object.create(FS_GAME.prototype), {
            state: FS_RULES.view(st, 0), mode: 'placeOrder',
            cancelChoice: () => { cancelled++; },
        });
        // Use the real UI mount handler and the real game undo handler. The
        // drawer must consume Escape even when the UI listener runs first.
        game.bindUndoKey();
        const event = fireWindow('keydown', { key: 'Escape', code: 'Escape' });
        if (!event.defaultPrevented) return 'Escape не помечен как обработанный досье';
        if (cancelled) return 'закрытие досье одновременно отменило выбор игрока';
        if (FSUI.factionSeat !== null || FSUI.lobbyFactionId !== null || FSUI.drawerMounted) {
            return 'досье осталось открытым после Escape';
        }
        return true;
    });
});

screen('drawer-deck-visibility-1', 'публичный состав колоды виден всем, а отсутствующий серверный список не превращается в стартовую колоду чужого игрока', () => {
    return withAltUI(() => {
        const st = party('deck-visibility');
        const ownerView = FS_RULES.view(st, 0), observerView = FS_RULES.view(st, 1);
        const read = (view, seat) => {
            FSUI.factionSeat = seat; FSUI.drawerTab = 'deck'; FSUI.drawerMounted = false;
            const drawer = FSUI.renderFactionDrawer(view);
            if (!drawer) return null;
            return {
                text: textsOf(drawer).join(' '),
                rows: nodesWithClass(drawer, 'fs-upgrade-row').map(row => ({
                    name: nodesWithClass(row, 'fs-upgrade-name').flatMap(textsOf).join(''),
                    count: nodesWithClass(row, 'fs-deck-count').flatMap(textsOf).join(''),
                })),
            };
        };
        const owner = read(ownerView, 0), observer = read(observerView, 0);
        if (!owner || !observer || !owner.rows.length) return 'публичная колода не отрисовалась';
        if (JSON.stringify(owner.rows) !== JSON.stringify(observer.rows)) return 'серверный публичный состав колоды зависит от зрителя';
        const hiddenView = JSON.parse(JSON.stringify(observerView));
        delete hiddenView.players[0].decksCombatKnown;
        const hidden = read(hiddenView, 0);
        if (!hidden || hidden.rows.length || !/Состав колоды недоступен/.test(hidden.text)) {
            return 'без server-known списка чужая колода не показана как недоступная';
        }
        if (hidden.rows.some(row => /×2/.test(row.count))) return 'fallback выдумал чужие карты';
        const ownView = JSON.parse(JSON.stringify(ownerView));
        delete ownView.players[0].decksCombatKnown;
        const ownFallback = read(ownView, 0);
        if (!ownFallback || !ownFallback.rows.length) return 'собственная старая партия потеряла fallback колоды';
        const total = ownFallback.rows.reduce((n, row) => n + Number(String(row.count).replace(/\D/g, '')), 0);
        if (total !== 10) return 'собственный fallback не даёт десять карт: ' + total;
        return true;
    });
});

screen('damage-unit-icons-1', 'цель урона показывает иконку отряда, включая жетон подкрепления, а не общий маркер', () => {
    const st = FS_RULES.newBattleTest({ seed: 31, kind: 'ground', players: [
        { faction: 'имперская-гвардия', name: 'Гвардия', id: 'p0' },
        { faction: 'орки', name: 'Орки', id: 'p1' },
    ], units: { 'гвардейцы': 2 }, foeUnits: { 'бойзы': 2 } });
    for (const seat of [0, 1]) {
        const result = FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 1 });
        if (!result.ok) return 'не удалось поставить подкрепление: ' + result.error;
    }
    st.combat.step = 'damage-defender';
    st.combat.dice.attacker = ['att']; st.combat.dice.defender = [];
    const game = Object.assign(Object.create(FS_GAME.prototype), {
        state: FS_RULES.view(st, 1), damageTargets: [], mode: 'idle', hand: [],
        net: { cmd: () => ({ ok: false }) },
    });
    const panel = { actions: [], status: '', title: '', text: '' };
    game.panelCombat(game.state, panel);
    const rows = panel.battle && panel.battle.damage && panel.battle.damage.rows || [];
    const unit = st.units.find(u => u.seat === 1);
    const unitRow = rows.find(row => row.id === unit.id);
    const tokenRow = rows.find(row => row.id === 'reinforce-defender-0');
    if (!unitRow || !tokenRow) return 'в панели урона нет модели или жетона подкрепления';
    const unitDef = FS_RULES.unitOf(st, unit), tokenDef = FS_RULES.reinforceTokenDef(st, 'defender');
    const unitIcon = FS_ICONS_SCREENS.unitIcon('орки', unit.unit, unitDef);
    const tokenIcon = FS_ICONS_SCREENS.unitIcon('орки', tokenDef.id, tokenDef);
    if (unitRow.unit?.faction !== 'орки' || unitRow.unit?.unit !== unit.unit) return 'у цели урона потеряна модель';
    if (tokenRow.unit?.faction !== 'орки' || tokenRow.unit?.unit !== tokenDef.id) return 'у жетона урона потерян профиль отряда';
    const picks = panel.actions.filter(action => action.kind === 'pick');
    for (const row of [unitRow, tokenRow]) {
        const expected = row === unitRow ? unitIcon : tokenIcon;
        const action = picks.find(item => item.label === row.name && item.unit?.unit === row.unit.unit
            && item.count === String(row.health));
        if (!action || FSUI.actionIcon(action) !== expected) return 'кнопка цели урона не использует иконку ' + row.unit.unit;
    }
    const rendered = FSUI.renderBattle(panel.battle);
    const icons = nodesWithClass(rendered, 'fs-battle-target-icon').map(node => node.getAttribute('data-icon'));
    if (icons.filter(icon => icon === unitIcon).length < 2 || !icons.includes(tokenIcon)) {
        return 'DOM цели урона показывает общие маркеры вместо иконок отрядов';
    }
    return true;
});

screen('action-guards-1', 'чужой ход не зажигает кольца и не принимает клики размещения и движения', () => {
    const st = party('action-guards');
    st.phase = 'planning'; st.turn = 0; st.order = null; st.combat = null;
    const sent = [];
    const waiting = Object.assign(Object.create(FS_GAME.prototype), {
        state: FS_RULES.view(st, 1), mode: 'placeOrder', pending: { order: 'advance' }, selected: [],
        app: {}, view: { metrics: {}, highlights: [], scene: { pick: () => ({ hit: true, pickedPoint: null,
            pickedMesh: { metadata: { fs: 'area', system: st.systems[0].id, pos: st.systems[0].areas[0].pos } } }) } },
        net: { cmd: cmd => { sent.push(cmd); } }, refresh: nothing,
    });
    const active = Object.assign(Object.create(FS_GAME.prototype), { state: FS_RULES.view(st, 0) });
    if (waiting.canActNow()) return 'чужой игрок помечен активным';
    if (!active.canActNow()) return 'активный игрок потерял право хода';
    const saved = FS_VIEW.highlight;
    let lit = 0;
    try {
        FS_VIEW.highlight = () => { lit++; };
        waiting.highlightOrders();
        if (lit) return 'чужой ход зажёг кольца размещения';
        waiting.onClick(0, 0);
        if (sent.length) return 'чужой клик по системе отправил команду: ' + JSON.stringify(sent[0]);
            waiting.mode = 'move';
            waiting.clickMove({ fs: 'unit', unit: 'not-yours' }, { system: st.systems[0].id, pos: st.systems[0].areas[0].pos });
            if (sent.length) return 'чужой клик движения отправил команду';
            // The planning panel must fall into its waiting branch before it
            // reaches the order buttons — even with a stale placeOrder mode.
            waiting.mode = 'placeOrder';
            waiting.pending = { order: 'advance' };
            waiting.panelPlanning(waiting.state, { actions: [], tokens: [] });
            if (lit) return 'панель планирования чужого хода зажгла кольца';
        } finally { FS_VIEW.highlight = saved; }
    return true;
});

screen('question-rings-waiting-1', 'ожидающий игрок не видит кольца вопроса, а отвечающий видит все законные области', () => {
    const st = party('question-waiting');
    const sys = st.systems[0], area = sys.areas[0];
    st.pending = { seat: 0, answerSeat: 0, question: { kind: 'areas', options: [{ system: sys.id, pos: area.pos }] } };
    const make = seat => Object.assign(Object.create(FS_GAME.prototype), {
        state: FS_RULES.view(st, seat), app: { location: { terrain: { heightAt: () => 0 } } },
        view: { metrics: {}, highlights: [], scene: { pick: () => null } }, effectPick: [], effectDie: null,
    });
    const saved = { show: FS_VIEW.showSelection, high: FS_VIEW.highlight, disc: FS_VIEW.discAt };
    let selected = [], highlighted = [];
    try {
        FS_VIEW.showSelection = (app, view, list) => { selected = list.slice(); };
        FS_VIEW.highlight = (view, list) => { highlighted = list.slice(); };
        FS_VIEW.discAt = () => ({ x: 1, y: 2, z: 3 });
        make(1).updateQuestionMarkers();
        if (selected.length || highlighted.length) return 'ожидающий игрок видит кольца чужого вопроса';
        make(0).updateQuestionMarkers();
        if (highlighted.length !== 1) return 'отвечающий игрок не видит законную область: ' + highlighted.length;
    } finally { Object.assign(FS_VIEW, saved); }
    return true;
});

screen('unit-chips-outside-combat-1', 'плашки существ работают вне боя: профиль отряда виден, выбор обновляется без изменения здоровья', () => {
    // A selected plate stays readable without Alt: only the unselected layer
    // is hidden by default.
    const selRule = cssRules('js/fs/FSUI.css').find(([sel]) => sel === '.fs-unit-chip.is-selected');
    if (!selRule || !/visibility:\s*visible/.test(selRule[1])) return 'выбранная плашка не видна без Alt';
    const st = party('outside-chips');
    st.combat = null; st.order = null; st.phase = 'operations'; st.turn = 0;
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    const sys = st.systems[0], pos = (sys.areas.find(a => a.world) || sys.areas[0]).pos;
    const guard = FS_RULES.addUnit(st, 0, 'гвардейцы', sys.id, pos);
    const warrior = FS_RULES.addUnit(st, 1, 'воины', sys.id, pos);
    return chipScene({}, ({ scene, view }) => {
        view.unitPositions = new Map([[guard.id, { x: 20, y: 0, z: 20 }], [warrior.id, { x: 60, y: 0, z: 20 }]]);
        view.markers = []; view.reinforceAnchors = [];
        FS_VIEW.drawUnitChips(null, view, st);
        if (view.unitChips.length !== 2) return 'вне боя нарисовано не все плашки: ' + view.unitChips.length;
        for (const unit of [guard, warrior]) {
            const item = view.unitChips.find(c => c.unitId === unit.id);
            if (!item) return 'у отряда ' + unit.id + ' нет плашки вне боя';
            const def = FS_RULES.unitOf(st, unit);
            // The chip shows the dice instead of the portrait (combat-chip-1).
            if (item.hp !== def.health || item.dice !== def.combat || item.morale !== def.morale) {
                return 'плашка вне боя показывает неверный профиль: ' + JSON.stringify([item.dice, item.hp, item.morale]);
            }
        }
        scene.render(); // update the real camera matrices before projecting chips
        view.selectedUnitIds = [guard.id];
        FS_VIEW.chipTick(view);
        const index = view.unitChips.findIndex(c => c.unitId === guard.id);
        const node = view.unitChipNodes[index], key = node && node.dataset.key;
        if (!node || !/is-selected/.test(node.className)) return 'выбранная плашка не подсвечена: ' + JSON.stringify({ index, nodes: view.unitChipNodes.length, items: view.unitChips.length, selected: view.selectedUnitIds, className: node && node.className, display: node && node.style.display });
        view.selectedUnitIds = [];
        FS_VIEW.chipTick(view);
        const after = view.unitChipNodes[index];
        if (!after || after.dataset.key !== key || /is-selected/.test(after.className)) return 'выбор не обновился при неизменном ключе здоровья';
        return true;
    });
});

screen('march-group-foreign-1', 'чужое существо, взятое для осмотра в покое, не попадает в группу марша', () => {
    let st = party('march-group');
    st.phase = 'operations'; st.turn = 0;
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    const sys = st.systems[0];
    const pos = (sys.areas.find(a => a.world) || sys.areas[0]).pos;
    FS_RULES.addUnit(st, 0, 'гвардейцы', sys.id, pos);
    FS_RULES.addUnit(st, 1, 'воины', sys.id, pos);
    st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
    st = JSON.parse(JSON.stringify(st));
    const mineId = st.units.find(u => u.seat === 0).id;
    const theirsId = st.units.find(u => u.seat === 1).id;
    const game = Object.assign(Object.create(FS_GAME.prototype), {
        state: FS_RULES.view(st, 0), mode: 'idle', pending: null, status: '', warn: '',
        // The mark of a previous march on this system: the group would survive
        // the panel entry, so only the own-team filter keeps the foreign out.
        moveFor: '0:' + sys.id + ':0', moveKind: null,
        selected: [mineId, theirsId], refresh: nothing,
        view: { highlights: [], selection: [], metrics: null },
    });
    const panel = { actions: [], title: '', text: '', status: '', note: '' };
    game.panelAdvance(game.state, panel);
    if (game.selected.includes(theirsId)) return 'чужое существо осталось в группе марша';
    if (!game.selected.includes(mineId)) return 'свой отряд выпал из группы вместе с чужим';
    if (game.mode !== 'move') return 'панель не перевела игру в режим марша';
    return true;
});

// ============================================================================
await Promise.all(pendingScreens);
console.log('\n' + (failed.length
    ? C.red + C.b + '  Экраны: ' + failed.length + ' провалов из ' + done + '.' + C.r
    : C.grn + C.b + '  Экраны сходятся: ' + done + ' проверок, 0 провалов.' + C.r) + '\n');
for (const f of failed) console.log('   ' + C.red + '· ' + f.id + C.r + ' — ' + f.why);
process.exit(failed.length ? 1 : 0);
