// ship.mjs — the Nemesis ship: room tiles, the original board graph and a random ship generator.
// Coordinates are abstract board units (the original board is ~1400 x 950); the client scales them.

import { shuffle, randInt, rand, pick, seedFromString } from './rng.mjs';

// ---------------------------------------------------------------------------------------------
// Room tiles. `slot` — which stack the tile belongs to ('1' basic, '2' additional).
// `items` — item icons for the Search action, `computer` — has a Computer.
// ---------------------------------------------------------------------------------------------
export const ROOM_TILES = {
    archives:     { name: 'Архив',                     slot: '1', items: ['red', 'red', 'red'],         computer: true,
                    action: 'Только при неактивном жетоне знаний: получите 2 знания и переверните жетон знаний на активную сторону.' },
    comms:        { name: 'Пункт связи',               slot: '1', items: ['red', 'yellow'],         computer: true,
                    action: 'Отправить сигнал — отметьте «Сигнал» на планшете персонажа.' },
    emergency:    { name: 'Медпункт',                  slot: '1', items: ['green', 'green'], computer: false,
                    action: 'Сбросьте 1 тяжёлую травму ИЛИ восстановите 3 здоровья.' },
    evacA:        { name: 'Эвакуационный отсек A',     slot: '1', items: ['green', 'red'],            computer: false,
                    action: 'Если есть разблокированная капсула секции A со свободным местом: бросок шума, затем войти в капсулу.' },
    evacB:        { name: 'Эвакуационный отсек B',     slot: '1', items: ['green', 'yellow'],            computer: false,
                    action: 'Если есть разблокированная капсула секции B со свободным местом: бросок шума, затем войти в капсулу.' },
    fireControl:  { name: 'Пожарный пост',             slot: '1', items: ['yellow', 'yellow', 'yellow'],         computer: true,
                    action: 'Выберите комнату: уберите оттуда огонь; все чужие в ней уходят в соседние комнаты.' },
    generator:    { name: 'Генератор',                 slot: '1', items: ['yellow', 'yellow', 'yellow'],  computer: true,
                    action: 'Запустить самоуничтожение (жетон на 3 деления впереди времени) ИЛИ остановить жёлтый отсчёт.' },
    laboratory:   { name: 'Лаборатория',               slot: '1', items: ['green', 'green', 'green'], computer: true,
                    action: 'Проанализируйте тяжёлый объект в комнате или у себя: +2 знания. Если тип объекта ещё не анализировали — положите его над выбранной адаптацией и сбросьте её, иначе сбросьте объект.' },
    nest:         { name: 'Гнездо',                    slot: '1', items: [],                 computer: false,
                    action: 'Взять или уничтожить 1 яйцо, затем бросок шума. Первооткрыватель получает +1 знание.' },
    surgery:      { name: 'Операционная',              slot: '1', items: ['green', 'green', 'green'], computer: false,
                    action: 'Сбросьте все карты действий из колоды и руки. Уберите все заражения из сброса без проверки. Уберите личинку. Потеряйте 1 здоровье и спасуйте.' },
    repository:   { name: 'Хранилище снаряжения',      slot: '1', items: ['red', 'red', 'red'],            computer: false,
                    action: 'Раз за игру: возьмите 3 карты из колоды поддержки, оставьте 1.' },

    airlock:      { name: 'Шлюзовой контроль',         slot: '2', items: ['green', 'red'],            computer: false,
                    action: 'Выберите комнату с входом в тех. коридоры, чужим и без уничтоженных дверей рядом: закройте все соседние двери и начните процедуру шлюзования. Персонажи там считаются пасующими до конца хода.' },
    armory:       { name: 'Оружейная',                 slot: '2', items: ['red', 'red', 'red'],     computer: false,
                    action: 'Зарядите до 2 патронов в одно дальнобойное оружие, которое несёте.' },
    cafeteria:    { name: 'Столовая',                  slot: '2', items: ['green', 'green', 'green'], computer: false,
                    action: 'Восстановите 2 здоровья и/или уберите 1 заражение из руки без проверки. Пассивно: в начале раунда берите 1 дополнительную карту.' },
    commandCenter:{ name: 'Командный центр',           slot: '2', items: ['red', 'yellow'],  computer: true,
                    action: 'Выберите комнату: откройте и/или закройте любые двери в коридорах, соединённых с ней.' },
    containment:  { name: 'Изолятор',                  slot: '2', items: ['green', 'yellow'],computer: true,
                    action: 'Поместите взрослого чужого в любую комнату с входом в тех. коридоры и без чужого. Затем положите поломку в Изоляторе.' },
    contaminated: { name: 'Заражённая комната',        slot: '2', items: ['green', 'red', 'yellow'],computer: false,
                    action: 'Нет действия. Пассивно: получив предмет здесь, получаете заражение.' },
    decon:        { name: 'Дезинфекция',               slot: '2', items: ['green', 'green', 'green'],computer: false,
                    action: 'Уберите все заражения из руки без проверки. Уберите личинку.' },
    engineRoom:   { name: 'Машинное отделение',        slot: '2', items: ['yellow', 'yellow', 'yellow'],computer: true,
                    action: 'Тайно посмотрите верхний жетон каждого двигателя.' },
    hatchControl: { name: 'Контроль шлюзов капсул',    slot: '2', items: ['green', 'red', 'yellow'],  computer: false,
                    action: 'Переверните 1 жетон спасательной капсулы на сторону «заблокирована» или «разблокирована».' },
    server:       { name: 'Серверная',                 slot: '2', items: ['yellow', 'yellow', 'yellow'],         computer: true,
                    action: 'Используйте действие комнаты любой 1 другой разведанной комнаты с компьютером (даже с поломкой). Откройте новую карту компьютера; «Блокировку» разыграйте в этой комнате.' },
    storage:      { name: 'Склад',                     slot: '2', items: ['red', 'red', 'red'],computer: false,
                    action: 'Возьмите по 1 предмету каждого цвета, оставьте 1. Затем бросок шума.' },
    defense:      { name: 'Отсек обороны',             slot: '2', items: [], computer: false, aftermathOnly: true,
                    action: 'Измените статус любой турели на поле.' },

    // Aftermath p. 5 «Отсек оповещения»: a real '2' Room of the expansion (printed cost 1, green name
    // band, one green item icon and a Computer mark). Its action is «Создать шум» — a Noise roll in
    // another Room that holds no Character; a spawned Intruder never gets a Surprise Attack.
    alarmControl: { name: 'Управление системой оповещения', slot: '2', items: ['green'], computer: true,
                    aftermathOnly: true, roomCost: 1,
                    action: 'Создайте шум: выберите любой другой отсек без персонажей и проведите в нём бросок шума. Если в нём появится чужой, внезапной атаки не будет.' },

    // Visual-only rooms printed for the original rules: the Aftermath rooms whose actions are not
    // wired yet plus the base-game rooms that have no Redux counterpart. They are never dealt by the
    // engine (it still uses the Redux tile pool) — the gallery and the prop test build them, and
    // original games swap in the server version. Actions are kept so a gallery room shows its printed
    // icons and Computer mark.
    workshop:     { name: 'Мастерская',                slot: 'visual', items: ['red', 'yellow', 'green'], computer: false, visualOnly: true,
                    roomCost: 1, action: 'Создайте особый предмет.' },
    originalServer:{ name: 'Серверная',     slot: 'visual', items: ['yellow', 'yellow', 'yellow'], computer: true, visualOnly: true,
                    action: 'Используйте действие любой другой разведанной комнаты с компьютером.' },
    shower:       { name: 'Душевая',                  slot: 'visual', items: ['yellow', 'green'], computer: false, visualOnly: true,
                    action: 'Примите душ: сбросьте маркер Слизи и отсканируйте карты Заражения.' },
    cabins:       { name: 'Каюты',                    slot: 'visual', items: ['yellow', 'green'], computer: false, visualOnly: true,
                    action: 'Переместите жетон экипажа.' },
    slimeRoom:    { name: 'Комната, покрытая Слизью', slot: 'visual', items: [], computer: false, visualOnly: true,
                    action: 'Пассивно: получив предмет здесь, получите Заражение.' },
    doorLock:     { name: 'Система блокировки дверей', slot: 'visual', items: ['red', 'green'], computer: false, visualOnly: true,
                    action: 'Закройте или разблокируйте дверь в комнату.' },
    observation:  { name: 'Комната наблюдения',       slot: 'visual', items: ['red'], computer: true, visualOnly: true,
                    action: 'Посмотрите 1 жетон Исследования.' },
    radioRoom:    { name: 'Радиорубка',               slot: 'visual', items: ['yellow'], computer: true, visualOnly: true,
                    action: 'Отправить сигнал.' },

    cockpit:      { name: 'Рубка',                     slot: 'special', items: [], computer: true,
                    action: 'Проверить координаты ИЛИ изменить пункт назначения.' },
    hibernatorium:{ name: 'Гибернаторий',              slot: 'special', items: [], computer: false,
                    action: 'Только когда время в синей зоне: бросок шума; если чужой не появился — уйти в гибернацию.' },
    engine:       { name: 'Двигатель',                 slot: 'special', items: [], computer: false,
                    action: 'Проверить состояние двигателя. Починить/сломать — картой «Ремонт» или инструментами.' },
};

export const BASIC_TILES = Object.keys(ROOM_TILES).filter(k => ROOM_TILES[k].slot === '1');
export const ADDITIONAL_TILES = Object.keys(ROOM_TILES).filter(k => ROOM_TILES[k].slot === '2' && !ROOM_TILES[k].aftermathOnly);
export const AFTERMATH_ADDITIONAL_TILES = [...ADDITIONAL_TILES, ...Object.keys(ROOM_TILES).filter(k => ROOM_TILES[k].slot === '2' && ROOM_TILES[k].aftermathOnly)];
export const ADDITIONAL_IN_PLAY = 5;
/** Aftermath p. 5 adds four new '2' Rooms to the pool. Only the Alarm System is wired into play so
 *  far: the Workshop's special crafting and the Aftermath Server are still gallery tiles. */
export const AFTERMATH_PLAYABLE_TILES = ['alarmControl'];
// Original (2018) rulebook, pp. 24–25: 11 Basic Rooms «1» (all in play) and 9 Additional Rooms «2»
// (5 dealt). Tiles that share a Redux counterpart reuse its key (Radio Room = `comms`, Slime-covered
// Room = `contaminated`); the others are original-only tiles. Names/texts come from ORIGINAL_ROOM_TEXT.
export const ORIGINAL_BASIC_TILES = ['armory', 'comms', 'emergency', 'evacA', 'evacB', 'fireControl', 'generator', 'laboratory', 'nest', 'storage', 'surgery'];
export const ORIGINAL_ADDITIONAL_TILES = ['airlock', 'cabins', 'cafeteria', 'commandCenter', 'engineRoom', 'hatchControl', 'observation', 'contaminated', 'shower'];
export const ORIGINAL_ROOM_TEXT = {
    armory:       { action: 'Перезарядите энергооружие: добавьте 2 боезапаса одному вашему энергооружию (не выше максимума карты).' },
    comms:        { name: 'Радиорубка', action: 'Отправьте сигнал: поместите маркер Сигнала на планшет персонажа.' },
    emergency:    { name: 'Лазарет', action: 'Первая помощь: обработайте все ваши тяжёлые травмы ИЛИ вылечите 1 обработанную тяжёлую травму ИЛИ вылечите все лёгкие травмы.' },
    evacA:        { name: 'Спасательный отсек A', action: 'Если есть разблокированная капсула со свободным местом и в комнате нет чужих: бросок шума; если чужой не появился — войдите в капсулу.' },
    evacB:        { name: 'Спасательный отсек B', action: 'Если есть разблокированная капсула со свободным местом и в комнате нет чужих: бросок шума; если чужой не появился — войдите в капсулу.' },
    fireControl:  { name: 'Комната пожарной безопасности', action: 'Запустите пожаротушение: выберите любую комнату — уберите из неё огонь; все чужие в ней отступают (случайное направление по карте события).' },
    generator:    { action: 'Запустите/остановите самоуничтожение. Нельзя запустить, пока кто-то в анабиозе. На жёлтых полях отсчёт не остановить, капсулы разблокируются.' },
    laboratory:   { action: 'Изучите 1 объект (труп персонажа, останки чужого или яйцо) в комнате или в руках: раскройте 1 карту слабости чужих. Объект остаётся.' },
    nest:         { name: 'Улей', action: 'Возьмите 1 яйцо с планшета чужих, затем бросок шума. Яйца также можно уничтожать стрельбой/рукопашной. Поиск в Улье невозможен.' },
    storage:      { name: 'Склад', action: 'Выберите колоду предметов (красную, жёлтую или зелёную): вытяните 2 карты, одну возьмите, другую положите под низ колоды.' },
    surgery:      { name: 'Операционная', action: 'Просканируйте все ваши карты заражения (колода, рука, сброс), удалите инфицированные и личинку. Затем 1 лёгкая травма, пас и замешивание всех карт в колоду.' },
    airlock:      { name: 'Контроль воздушных шлюзов', action: 'Экстренная декомпрессия: выберите любую другую комнату без разрушенных дверей рядом — закройте её двери; если в конце фазы игроков они закрыты, все в ней погибают. Огонь там гаснет.' },
    cabins:       { name: 'Каюты', action: 'Переведите дух: если в начале фазы игроков вы здесь и в комнате нет чужих (и нет неисправности), доберите на 1 карту больше (до 6).' },
    cafeteria:    { name: 'Столовая', action: 'Перекусите: вылечите 1 лёгкую травму. Также можно просканировать заражения в руке: чистые удаляются, инфекция — личинка (вторая личинка — смерть).' },
    commandCenter:{ name: 'Центр управления', action: 'Выберите любую комнату и откройте/закройте любые двери в коридорах, ведущих в неё.' },
    engineRoom:   { name: 'Машинное отделение', action: 'Проверьте состояние всех 3 двигателей (даже при неисправности в комнате). Менять состояние здесь нельзя.' },
    hatchControl: { name: 'Система блокировки капсул', action: 'Переверните 1 спасательную капсулу на заблокированную или разблокированную сторону.' },
    observation:  { name: 'Комната наблюдения', action: 'Тайно посмотрите оборот любой неисследованной комнаты и жетон исследования на ней. Говорить правду не обязательно.' },
    contaminated: { name: 'Комната, покрытая слизью', action: 'Вы вляпались в слизь! Входя сюда, получаете маркер Слизи. Поиск невозможен.' },
    shower:       { name: 'Душевая', action: 'Примите душ: сбросьте маркер Слизи. Также можно просканировать заражения в руке: чистые удаляются, инфекция — личинка (вторая личинка — смерть).' },
};
// Original (2018) rooms, read off the printed tiles: the colour of the NAME BAND (that colour is the
// room's colour — «Цвет Комнаты — это цвет фона с названием этой Комнаты», base rulebook p. 23) and
// the item icons in the corner. A white Room has no colour, so a Search there takes cards from any
// of the three decks; the Nest and the slime-covered Room cannot be searched at all.
// `accent` is the same colour as a hex for the 3D room, `style` the wall palette it implies.
// `Command Center` has no tile scan in this repository (`docs/texts/TILES_ORIGINAL_ROOMS_RU.md`), so
// it keeps the gameplay tile's data and is marked as unverified.
export const ORIGINAL_ROOM_INFO = {
    armory:       { color: 'red',    accent: '#e05252', style: 'military', items: ['red'] },
    comms:        { color: 'yellow', accent: '#f1c40f', style: 'tech',     items: ['yellow'] },
    emergency:    { color: 'green',  accent: '#4fcf7a', style: 'medical',  items: ['green'] },
    evacA:        { color: 'white',  accent: '#dfe6ee', style: 'steel',    items: ['red', 'yellow', 'green'] },
    evacB:        { color: 'white',  accent: '#dfe6ee', style: 'steel',    items: ['red', 'yellow', 'green'] },
    fireControl:  { color: 'yellow', accent: '#f1c40f', style: 'tech',     items: ['yellow'] },
    generator:    { color: 'yellow', accent: '#f1c40f', style: 'tech',     items: ['yellow'] },
    laboratory:   { color: 'green',  accent: '#4fcf7a', style: 'medical',  items: ['green'] },
    nest:         { color: 'dark',   accent: '#b26bd6', style: 'nest',     items: [] },
    storage:      { color: 'red',    accent: '#e05252', style: 'military', items: ['red'] },
    surgery:      { color: 'green',  accent: '#4fcf7a', style: 'medical',  items: ['green'] },
    airlock:      { color: 'yellow', accent: '#f1c40f', style: 'tech',     items: ['yellow'] },
    cabins:       { color: 'white',  accent: '#dfe6ee', style: 'steel',    items: ['red', 'yellow', 'green'] },
    cafeteria:    { color: 'green',  accent: '#4fcf7a', style: 'medical',  items: ['green'] },
    engineRoom:   { color: 'yellow', accent: '#f1c40f', style: 'tech',     items: ['yellow'] },
    hatchControl: { color: 'white',  accent: '#dfe6ee', style: 'steel',    items: ['red', 'yellow', 'green'] },
    observation:  { color: 'red',    accent: '#e05252', style: 'military', items: ['red'] },
    contaminated: { color: 'dark',   accent: '#9cff3b', style: 'toxic',    items: [] },
    shower:       { color: 'white',  accent: '#dfe6ee', style: 'steel',    items: ['red', 'yellow', 'green'] },
    // no tile scan: keep the Redux gameplay tile's numbers until one is found
    commandCenter:{ color: 'red',    accent: '#f1c40f', style: 'bridge',   items: ['red', 'yellow'], unverified: true },
    // Aftermath '2' Rooms (rulebook p. 5 + the tiles in Оригинальная игра/Комнаты): the Defense bay
    // has a red band and no item icon, the Alarm System a green band and one green icon.
    defense:      { color: 'red',    accent: '#e05252', style: 'military', items: [], aftermath: true },
    alarmControl: { color: 'green',  accent: '#4fcf7a', style: 'medical',  items: ['green'], aftermath: true },
};
/** The printed room description for the given ruleset (falls back to the Redux tile data). */
export function roomInfo(tile, rules) {
    if (rules === 'original' && ORIGINAL_ROOM_INFO[tile]) return ORIGINAL_ROOM_INFO[tile];
    const t = ROOM_TILES[tile];
    return t ? { color: null, accent: null, style: null, items: t.items, printed: true } : null;
}
/** Decks a Search may draw from in this room: one deck per printed icon, or all three in a white Room. */
export function searchDecks(tile, rules) {
    if (rules !== 'original') return (ROOM_TILES[tile] ? ROOM_TILES[tile].items : []);
    const info = ORIGINAL_ROOM_INFO[tile];
    if (!info || info.color === 'dark') return [];
    return info.color === 'white' ? ['red', 'green', 'yellow'] : info.items;
}

/** Printed name of a tile under the given ruleset. */
export function tileName(tile, rules) {
    const o = rules === 'original' && ORIGINAL_ROOM_TEXT[tile];
    return (o && o.name) || (ROOM_TILES[tile] ? ROOM_TILES[tile].name : tile);
}
// Rooms with art but no rules slot: they exist for the gallery and the 3D prop test only.
export const VISUAL_TILES = Object.keys(ROOM_TILES).filter(k => ROOM_TILES[k].visualOnly);

export const EXPLORATION_TOKENS = [
    ...Array(8).fill('malfunction'), 'fire', 'fire', 'corpse', 'corpse', 'door', 'door', 'door', 'door',
];

export const ORIGINAL_EXPLORATION_TOKENS = [
    // Original exploration tokens include three Turrets with their printed Search counters.
    // The Aftermath p. 5 no-counter rule applies to Epilogue research tokens, not these base-game tokens.
    { effect: 'turret', items: 1, label: 'Турель (1 предм.)' },
    { effect: 'turret', items: 2, label: 'Турель (2 предм.)' },
    { effect: 'turret', items: 3, label: 'Турель (3 предм.)' },
    { effect: 'silence', items: 1, label: 'Тишина (1 предм.)' },
    { effect: 'silence', items: 1, label: 'Тишина (1 предм.)' },
    { effect: 'danger', items: 2, label: 'Опасность (2 предм.)' },
    { effect: 'danger', items: 3, label: 'Опасность (3 предм.)' },
    { effect: 'slime', items: 3, label: 'Слизь (3 предм.)' },
    { effect: 'slime', items: 4, label: 'Слизь (4 предм.)' },
    { effect: 'fire', items: 1, label: 'Пожар (1 предм.)' },
    { effect: 'fire', items: 2, label: 'Пожар (2 предм.)' },
    { effect: 'door', items: 1, label: 'Дверь (1 предм.)' },
    { effect: 'door', items: 2, label: 'Дверь (2 предм.)' },
    { effect: 'door', items: 3, label: 'Дверь (3 предм.)' },
    { effect: 'door', items: 4, label: 'Дверь (4 предм.)' },
    { effect: 'malfunction', items: 1, label: 'Поломка (1 предм.)' },
    { effect: 'malfunction', items: 1, label: 'Поломка (1 предм.)' },
    { effect: 'malfunction', items: 2, label: 'Поломка (2 предм.)' },
    { effect: 'malfunction', items: 2, label: 'Поломка (2 предм.)' },
    { effect: 'malfunction', items: 2, label: 'Поломка (2 предм.)' },
    { effect: 'malfunction', items: 2, label: 'Поломка (2 предм.)' },
    { effect: 'malfunction', items: 3, label: 'Поломка (3 предм.)' },
    { effect: 'malfunction', items: 4, label: 'Поломка (4 предм.)' },
];

// ---------------------------------------------------------------------------------------------
// Original board. Positions were read off the game board; corridor numbers follow the rule
// "exits numbered 1..4 clockwise from the top" (the printed board uses the same scheme in most
// rooms — verify against your copy if you need a 1:1 match).
// ---------------------------------------------------------------------------------------------
const ORIGINAL_ROOMS = [
    ['001', 'cockpit',       95, 460],
    ['002', 'slot1',        330, 240],
    ['003', 'slot1',        300, 470],
    ['004', 'slot1',        330, 730],
    ['005', 'slot1',        590, 110],
    ['006', 'slot2',        600, 290],
    ['007', 'slot2',        465, 470],
    ['008', 'slot2',        600, 640],
    ['009', 'slot1',        590, 820],
    ['010', 'slot1',        790, 170],
    ['011', 'hibernatorium',745, 470],
    ['012', 'slot1',        790, 780],
    ['013', 'slot1',       1030, 180],
    ['014', 'slot2',        930, 330],
    ['015', 'slot2',        930, 590],
    ['016', 'slot1',       1030, 760],
    ['017', 'slot1',       1120, 330],
    ['018', 'slot1',       1120, 600],
    ['019', 'engine',      1270, 180],
    ['020', 'engine',      1270, 470],
    ['021', 'engine',      1270, 760],
];
const ORIGINAL_EDGES = [
    ['001', '002'], ['001', '003'], ['001', '004'],
    ['002', '006'],
    ['003', '007'],
    ['004', '008'],
    ['005', '006'], ['005', '010'],
    ['006', '007'], ['006', '011'],
    ['007', '008'],
    ['008', '009'], ['008', '011'],
    ['009', '012'],
    ['010', '013'],
    ['011', '014'], ['011', '015'],
    ['012', '016'],
    ['013', '014'], ['013', '019'],
    ['014', '017'],
    ['015', '016'], ['015', '018'],
    ['016', '021'],
    ['017', '019'], ['017', '020'],
    ['018', '020'], ['018', '021'],
];
// Intermediate waypoints (board units) for corridors that bend on the original board.
const ORIGINAL_PATHS = {
    '001-002': [[150, 330]], '001-004': [[150, 600]],
    '002-006': [[430, 230], [520, 300]], '004-008': [[470, 735]],
    '006-011': [[690, 330]], '008-011': [[690, 610]],
    '011-014': [[850, 380]], '011-015': [[850, 560]],
    '012-016': [[900, 800]], '013-014': [[1010, 270]],
    '003-007': [[380, 520]],
};
const ORIGINAL_TECH = ['002', '004', '005', '009', '014', '015', '019', '021'];
const ORIGINAL_ENGINE_NUMBERS = { '021': 1, '020': 2, '019': 3 };

function buildShip(roomsSpec, edges, techRooms, engineNumbers, mode, paths = {}, pinned = {}) {
    const rooms = {};
    for (const [id, kind, x, y] of roomsSpec) {
        rooms[id] = { id, kind, x, y, tech: techRooms.includes(id), exits: [] };
        if (kind === 'engine') rooms[id].engineNo = engineNumbers[id];
    }
    const corridors = {};
    for (const [a, b] of edges) {
        const id = a < b ? a + '-' + b : b + '-' + a;
        corridors[id] = { id, a, b, door: 'open', noise: false, path: paths[id] || [] };
        rooms[a].exits.push({ to: b, corridor: id, num: 0 });
        rooms[b].exits.push({ to: a, corridor: id, num: 0 });
    }
    numberExits(rooms);
    // Printed door numbers, where they are known, then one agreed set per corridor for every other
    // door (see agreeNumbers): the same digits on both sides of a passage.
    for (const r of Object.values(rooms)) for (const e of r.exits) { const p = pinned[e.corridor]; if (p) { e.nums = p.slice(); e.num = p[0]; } }
    for (const r of Object.values(rooms)) { const p = pinned['t:' + r.id]; if (p) r.techNums = p.slice(); }
    const agreed = agreeNumbers(rooms, pinned);
    if (!agreed && mode === 'random') return null;
    const ship = { mode, rooms, corridors, techNoise: false };
    computeBounds(ship);
    return ship;
}

/**
 * Noise-die numbers 1..4 for every room. As on the printed board, the four numbers go clockwise from
 * "up" and are all used: a room with fewer than four corridors has corridors that carry two numbers
 * (printed "1 2", "3 4" on the board). Each number goes to the corridor closest to its ideal direction
 * (1 = up, 2 = right, 3 = down, 4 = left). In a room with a technical-corridor hatch the hatch takes
 * the direction farthest from all real corridors (`room.techNums`).
 */
function numberExits(rooms) {
    for (const r of Object.values(rooms)) {
        r.exits.sort((e1, e2) => angleOf(r, rooms[e1.to]) - angleOf(r, rooms[e2.to]));
        const slots = r.exits.map(e => ({ e, a: angleOf(r, rooms[e.to]), nums: [] }));
        const dist = (a, b) => { const d = Math.abs(a - b) % (Math.PI * 2); return Math.min(d, Math.PI * 2 - d); };
        let tech = null;
        if (r.tech && slots.length < 4) {
            let best = -1, ba = 0;
            for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; const d = Math.min(...slots.map(s => dist(s.a, a)), 9); if (d > best) { best = d; ba = a; } }
            tech = { e: null, a: ba, nums: [] }; slots.push(tech);
        }
        // clockwise from the slot nearest to "up"; the four numbers are dealt out consecutively, slots that
        // span the widest angular gap take two numbers (so pairs read "1 2" / "3 4" like the printed board)
        slots.sort((x, y) => x.a - y.a);
        if (slots.length) {
            let startIdx = 0, bd = 1e9; slots.forEach((sl, i) => { const d = dist(sl.a, 0); if (d < bd) { bd = d; startIdx = i; } });
            const ordered = slots.slice(startIdx).concat(slots.slice(0, startIdx));
            const n = ordered.length, counts = ordered.map(() => (n >= 4 ? 1 : Math.floor(4 / n)));
            let extra = n >= 4 ? 0 : 4 - counts.reduce((x, y) => x + y, 0);
            const span = ordered.map((sl, i) => { const nx = ordered[(i + 1) % n]; let g = nx.a - sl.a; if (g <= 0) g += Math.PI * 2; const pv = ordered[(i + n - 1) % n]; let gp = sl.a - pv.a; if (gp <= 0) gp += Math.PI * 2; return g + gp; });
            while (extra-- > 0) { let bi = 0; for (let i = 1; i < n; i++) if (span[i] > span[bi]) bi = i; counts[bi]++; span[bi] = -1; }
            let num = 1;
            ordered.forEach((sl, i) => { for (let k = 0; k < counts[i]; k++) sl.nums.push(num <= 4 ? num : 4), num++; });
        }
        for (const s of slots) if (s.e) { s.e.nums = s.nums; s.e.num = s.nums[0]; }
        r.techNums = tech ? tech.nums : [];
    }
}
/**
 * One set of numbers per corridor. Noise is rolled in a room and the corridor it points to is the one
 * printed with that number; on the board the same passage carries the same digits on both of its ends.
 * The two ends used to be numbered independently, so a corridor could read "1 2" from one room and
 * "4" from the other — a roll of 4 in the second room then lit a different corridor, and the board
 * disagreed with itself. Here the doors are agreed globally: every room still deals out 1..4 exactly
 * once, but each corridor carries a single set, the same set for both rooms it joins.
 * `pinned` fixes the corridors whose printed numbers are known (see ORIGINAL_DOOR_NUMBERS).
 */
function agreeNumbers(rooms, pinned = {}) {
    const roomList = Object.values(rooms);
    const doorKeys = new Set();
    for (const r of roomList) { for (const e of r.exits) doorKeys.add(e.corridor); if (r.tech) doorKeys.add('t:' + r.id); }
    const before = new Map();
    for (const r of roomList) {
        for (const e of r.exits) { if (!before.has(e.corridor)) before.set(e.corridor, []); before.get(e.corridor).push((e.nums || [e.num]).slice()); }
        if (r.tech) before.set('t:' + r.id, [r.techNums.slice()]);
    }
    const sets = [[1], [2], [3], [4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]];
    const wide = sets.concat([[1, 2, 3], [1, 2, 4], [1, 3, 4], [2, 3, 4]]);
    const cost = (k, v) => {
        const o = before.get(k) || [];
        let best = 9;
        for (const c of o) best = Math.min(best, c.length + v.length - 2 * c.filter(n => v.includes(n)).length);
        return best;
    };
    const doors = roomList.map(r => ({ id: r.id, list: r.exits.map(e => e.corridor).concat(r.tech ? ['t:' + r.id] : []) }));
    const solve = (domain) => {
        const dom = new Map([...doorKeys].map(k => {
            const pin = pinned[k];
            if (pin) return [k, [pin]];
            const base = domain.slice().sort((x, y) => cost(k, x) - cost(k, y));
            return [k, base];
        }));
        const assign = new Map();
        let nodes = 0;
        const combos = (rd, un) => {
            const used = new Set();
            for (const k of rd.list) if (assign.has(k)) for (const n of assign.get(k)) used.add(n);
            const rest = [1, 2, 3, 4].filter(n => !used.has(n));
            const out = [];
            const walk = (i, left, cur) => {
                if (i === un.length) { if (!left.length) out.push([...cur.entries()]); return; }
                const k = un[i];
                for (const v of dom.get(k)) if (v.every(n => left.includes(n))) { cur.set(k, v); walk(i + 1, left.filter(n => !v.includes(n)), cur); cur.delete(k); }
            };
            walk(0, rest, new Map());
            return out;
        };
        const go = () => {
            if (++nodes > 800) return false;
            for (const rd of doors) {
                const seen = new Set();
                for (const k of rd.list) if (assign.has(k)) for (const n of assign.get(k)) { if (seen.has(n)) return false; seen.add(n); }
            }
            let pick = null, opts = null;
            for (const rd of doors) {
                const un = rd.list.filter(k => !assign.has(k));
                if (!un.length) { if (new Set(rd.list.flatMap(k => assign.get(k))).size !== 4) return false; continue; }
                const c = combos(rd, un);
                if (!c.length) return false;
                if (!opts || c.length < opts.length) { pick = rd; opts = c; }
            }
            if (!pick) return true;
            for (const opt of opts) {
                for (const [k, v] of opt) assign.set(k, v);
                if (go()) return true;
                for (const [k] of opt) assign.delete(k);
            }
            return false;
        };
        return go() ? assign : null;
    };

    // Fast MRV-based solver for random ships where all doors must receive numbers 1..4 (never empty or 1/2/3/4)
    const solveMRV = () => {
        const corridors = [];
        const seenCors = new Set();
        const corridorRooms = new Map();
        for (const r of roomList) {
            for (const e of r.exits) {
                if (!seenCors.has(e.corridor)) { seenCors.add(e.corridor); corridors.push(e.corridor); }
                if (!corridorRooms.has(e.corridor)) corridorRooms.set(e.corridor, []);
                corridorRooms.get(e.corridor).push(r);
            }
        }
        const candidateOptions = new Map();
        for (const cid of corridors) {
            const pin = pinned[cid];
            if (pin) { candidateOptions.set(cid, [pin]); continue; }
            const rList = corridorRooms.get(cid) || [];
            let allowedSizes = [1, 2];
            for (const r of rList) {
                if (!r.tech && r.exits.length === 4) allowedSizes = allowedSizes.filter(s => s === 1);
                else if (!r.tech && r.exits.length === 2) allowedSizes = allowedSizes.filter(s => s === 2);
            }
            if (!allowedSizes.length) return null;
            const domain = sets.filter(opt => allowedSizes.includes(opt.length));
            const scored = domain.sort((x, y) => cost(cid, x) - cost(cid, y));
            candidateOptions.set(cid, scored);
        }
        const assign = new Map();
        const roomPossible = (r) => {
            const present = new Set();
            let unassigned = 0;
            for (const e of r.exits) {
                if (assign.has(e.corridor)) {
                    for (const n of assign.get(e.corridor)) {
                        if (present.has(n)) return false;
                        present.add(n);
                    }
                }
                else unassigned++;
            }
            if (unassigned === 0) {
                const missing = [1, 2, 3, 4].filter(n => !present.has(n));
                if (!r.tech) return missing.length === 0;
                return missing.length >= 1 && missing.length <= 2;
            }
            const remMin = r.tech ? (4 - present.size - 2) : (4 - present.size);
            const remMax = r.tech ? (4 - present.size - 1) : (4 - present.size);
            if (unassigned * 1 > remMax) return false;
            if (unassigned * 2 < remMin) return false;
            return true;
        };
        let nodes = 0;
        const bt = () => {
            if (++nodes > 600) return false;
            let bestC = null, bestOpts = null;
            for (const cid of corridors) {
                if (assign.has(cid)) continue;
                const rPair = corridorRooms.get(cid);
                const valid = [];
                for (const opt of candidateOptions.get(cid)) {
                    assign.set(cid, opt);
                    if (rPair.every(roomPossible)) valid.push(opt);
                    assign.delete(cid);
                }
                if (!valid.length) return false;
                if (!bestOpts || valid.length < bestOpts.length) {
                    bestC = cid; bestOpts = valid;
                    if (valid.length === 1) break;
                }
            }
            if (!bestC) {
                for (const r of roomList) {
                    const present = new Set();
                    for (const e of r.exits) {
                        for (const n of assign.get(e.corridor)) {
                            if (present.has(n)) return false;
                            present.add(n);
                        }
                    }
                    const missing = [1, 2, 3, 4].filter(n => !present.has(n));
                    if (missing.length > 0 && (!r.tech || missing.length > 2)) return false;
                }
                return true;
            }
            for (const opt of bestOpts) {
                assign.set(bestC, opt);
                if (bt()) return true;
                assign.delete(bestC);
            }
            return false;
        };
        return bt() ? assign : null;
    };

    const isPinned = pinned && Object.keys(pinned).length > 0;
    const done = isPinned ? (solve(sets) || solve(wide) || solveMRV()) : solveMRV();
    if (!done) return false;
    for (const r of roomList) {
        for (const e of r.exits) {
            const v = done.get(e.corridor);
            if (!v || !v.length) continue;
            e.nums = v.slice(); e.num = v[0];
        }
        if (r.tech) {
            const v = done.get('t:' + r.id);
            if (v && v.length) r.techNums = v.slice();
            else {
                const present = new Set();
                for (const e of r.exits) for (const n of e.nums) present.add(n);
                r.techNums = [1, 2, 3, 4].filter(n => !present.has(n));
            }
        }
    }

    // Invariant: in every room, no corridors can share identical noise digits.
    // Each digit 1..4 must trigger exactly one corridor (or tech hatch).
    for (const r of roomList) {
        const present = new Set();
        for (const e of r.exits) {
            for (const n of (e.nums || [])) {
                if (present.has(n)) return false;
                present.add(n);
            }
        }
        if (r.tech) {
            for (const n of (r.techNums || [])) {
                if (present.has(n)) return false;
                present.add(n);
            }
        }
        if (present.size !== 4) return false;
    }
    return true;
}

function angleOf(from, to) {
    // clockwise angle from "up"; screen Y grows downward
    let a = Math.atan2(to.x - from.x, -(to.y - from.y));
    if (a < 0) a += Math.PI * 2;
    return a;
}

function computeBounds(ship) {
    const xs = Object.values(ship.rooms).map(r => r.x), ys = Object.values(ship.rooms).map(r => r.y);
    ship.bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

/**
 * Numbers printed on the board for doors that were read off the scan (the rest are derived). Keyed by
 * corridor id, plus `t:<room>` for a technical-corridor hatch. Both rooms of a corridor share the set.
 */
const ORIGINAL_DOOR_NUMBERS = {
    // Rubka (001) — 001-002 "3", 001-003 the pair "1 2", 001-004 "4".
    '001-002': [3], '001-003': [1, 2], '001-004': [4],
    '002-006': [4], 't:002': [1, 2],
    '003-007': [3, 4],
    '004-008': [1], 't:004': [2, 3],
    '005-006': [3], '005-010': [1, 2], 't:005': [4],
    '006-007': [1], '006-011': [2],
    '007-008': [2],
    '008-009': [4], '008-011': [3],
    '009-012': [1, 2], 't:009': [3],
    '010-013': [3, 4],
    '011-014': [4], '011-015': [1],
    '012-016': [3, 4],
    '013-014': [1], '013-019': [2],
    '014-017': [2], 't:014': [3],
    '015-016': [2], '015-018': [3], 't:015': [4],
    '016-021': [1],
    '017-019': [1], '017-020': [3, 4],
    '018-020': [1, 2], '018-021': [4],
    't:019': [3, 4],
    't:021': [2, 3],
};

export function originalShip() {
    return buildShip(ORIGINAL_ROOMS, ORIGINAL_EDGES, ORIGINAL_TECH, ORIGINAL_ENGINE_NUMBERS, 'original', ORIGINAL_PATHS, ORIGINAL_DOOR_NUMBERS);
}

// ---------------------------------------------------------------------------------------------
// Random ship: 21 rooms in a horizontally symmetrical ship layout.
// - Strictly symmetrical across the horizontal centerline (Y = 470).
// - Divided into:
//   * Inner ring (circle 2): exactly 5 rooms of slot2 (006, 007, 008, 014, 015) surrounding Hibernatorium (011).
//   * Outer ring (circle 1): exactly 11 rooms of slot1 (002, 003, 004, 005, 009, 010, 012, 013, 016, 017, 018).
//   * Special mandatory rooms: Hibernatorium (011, starting room), 3 Engines (019 top, 020 center, 021 bottom),
//     and Cockpit (001 front). All open from the start of the game.
// - Symmetrical corridor generation respecting noise-die degree limits (max 4 per room, max 3 if tech).
// ---------------------------------------------------------------------------------------------
const BASE_ROOM_COORDS = {
    '001': [95, 470],
    '002': [330, 240],
    '003': [300, 470],
    '004': [330, 700],
    '005': [590, 110],
    '006': [600, 290],
    '007': [465, 470],
    '008': [600, 650],
    '009': [590, 830],
    '010': [790, 170],
    '011': [745, 470],
    '012': [790, 770],
    '013': [1030, 180],
    '014': [930, 330],
    '015': [930, 610],
    '016': [1030, 760],
    '017': [1120, 330],
    '018': [1120, 610],
    '019': [1270, 180],
    '020': [1270, 470],
    '021': [1270, 760],
};

const SYMMETRIC_ROOM_KINDS = {
    '001': 'cockpit',
    '011': 'hibernatorium',
    '019': 'engine', '020': 'engine', '021': 'engine',
    // Inner ring (5 rooms of slot2):
    '006': 'slot2', '007': 'slot2', '008': 'slot2', '014': 'slot2', '015': 'slot2',
    // Outer ring (11 rooms of slot1):
    '002': 'slot1', '003': 'slot1', '004': 'slot1', '005': 'slot1', '009': 'slot1',
    '010': 'slot1', '012': 'slot1', '013': 'slot1', '016': 'slot1', '017': 'slot1', '018': 'slot1',
};

const SYMMETRIC_CANDIDATE_GROUPS = [
    // Cockpit
    { id: 'cockpit_wings', edges: [['001', '002'], ['001', '004']], weight: 1.0 },
    { id: 'cockpit_center', edges: [['001', '003']], weight: 0.5 },

    // Front section
    { id: 'front_wings_to_inner', edges: [['002', '006'], ['004', '008']], weight: 0.85 },
    { id: 'front_center_to_inner', edges: [['003', '007']], weight: 0.8 },
    { id: 'front_wings_to_center', edges: [['002', '003'], ['004', '003']], weight: 0.65 },
    { id: 'front_center_to_inner_wings', edges: [['003', '006'], ['003', '008']], weight: 0.4 },
    { id: 'outer_front_to_mid1', edges: [['002', '005'], ['004', '009']], weight: 0.6 },
    { id: 'mid1_outer_to_inner', edges: [['005', '006'], ['009', '008']], weight: 0.8 },

    // Mid section & perimeter
    { id: 'outer_mid1_to_mid2', edges: [['005', '010'], ['009', '012']], weight: 0.8 },
    { id: 'outer_mid2_to_inner_front', edges: [['006', '010'], ['008', '012']], weight: 0.45 },
    { id: 'outer_mid2_to_rear1', edges: [['010', '013'], ['012', '016']], weight: 0.8 },
    { id: 'outer_mid2_to_inner_rear', edges: [['010', '014'], ['012', '015']], weight: 0.4 },

    // Inner ring & Hibernatorium
    { id: 'inner_front_loop', edges: [['006', '007'], ['008', '007']], weight: 0.85 },
    { id: 'hiber_to_inner_front', edges: [['006', '011'], ['008', '011']], weight: 0.8 },
    { id: 'hiber_to_inner_rear', edges: [['011', '014'], ['011', '015']], weight: 0.85 },
    { id: 'hiber_to_inner_center', edges: [['007', '011']], weight: 0.5 },
    { id: 'inner_bypass', edges: [['006', '014'], ['008', '015']], weight: 0.5 },
    { id: 'inner_rear_cross', edges: [['014', '015']], weight: 0.35 },

    // Rear outer & inner
    { id: 'outer_rear1_to_inner_rear', edges: [['013', '014'], ['016', '015']], weight: 0.8 },
    { id: 'outer_rear1_to_rear2', edges: [['013', '017'], ['016', '018']], weight: 0.6 },
    { id: 'outer_rear2_to_inner_rear', edges: [['014', '017'], ['015', '018']], weight: 0.85 },

    // Engines
    { id: 'engine_wings_outer_rear1', edges: [['013', '019'], ['016', '021']], weight: 0.65 },
    { id: 'engine_wings_outer_rear2', edges: [['017', '019'], ['018', '021']], weight: 0.8 },
    { id: 'engine_mid_outer_rear2', edges: [['017', '020'], ['018', '020']], weight: 0.8 },
    { id: 'engine_mid_inner_rear', edges: [['014', '020'], ['015', '020']], weight: 0.45 },
    { id: 'engine_wings_to_mid', edges: [['019', '020'], ['021', '020']], weight: 0.35 },
];

export function randomShip(holder) {
    if (!holder) holder = { rng: (Math.random() * 0x100000000) >>> 0 };
    else if (typeof holder === 'string') holder = { seed: holder, rng: seedFromString(holder) };
    else if (holder.rng === undefined) {
        holder.rng = holder.seed ? seedFromString(String(holder.seed)) : ((Math.random() * 0x100000000) >>> 0);
    }
    for (let attempt = 0; attempt < 120; attempt++) {
        const ship = tryRandomShip(holder);
        if (ship) return ship;
    }
    return originalShip();
}

function tryRandomShip(holder) {
    const Y_c = 470;

    // Archetype selection gives ships distinct architectural silhouettes:
    // 0: Cruiser (wide swept wings, broad lateral silhouette)
    // 1: Arrowhead (elongated streamlined forward hull)
    // 2: Hammerhead (expanded forward wings & bridge modules)
    // 3: Heavy freighter (staggered engines, bulky midsection)
    // 4: Balanced
    const archetype = randInt(holder, 5);

    let xScale = 0.94 + rand(holder) * 0.12;
    let yScale = 0.88 + rand(holder) * 0.22;
    if (archetype === 0) { yScale = 1.04 + rand(holder) * 0.12; xScale = 0.93 + rand(holder) * 0.08; }
    else if (archetype === 1) { xScale = 1.02 + rand(holder) * 0.10; yScale = 0.85 + rand(holder) * 0.10; }
    else if (archetype === 2) { yScale = 1.02 + rand(holder) * 0.12; }

    const coords = {};
    const PAIR_KEYS = [
        ['002', '004'], ['005', '009'], ['006', '008'], ['010', '012'],
        ['014', '015'], ['013', '016'], ['017', '018'], ['019', '021'],
    ];
    const CENTER_KEYS = ['001', '003', '007', '011', '020'];

    const cJitter = {
        '001': Math.round((rand(holder) - 0.5) * 30),
        '003': Math.round((rand(holder) - 0.5) * 30),
        '007': Math.round((rand(holder) - 0.5) * 30),
        '011': Math.round((rand(holder) - 0.5) * 30),
        '020': Math.round((rand(holder) - 0.5) * 30),
    };
    if (archetype === 1) cJitter['001'] -= 15;
    if (archetype === 3) cJitter['020'] += 15;

    for (const id of CENTER_KEYS) {
        coords[id] = [Math.round(BASE_ROOM_COORDS[id][0] * xScale + cJitter[id]), Y_c];
    }
    for (const [topId, botId] of PAIR_KEYS) {
        let dx = Math.round((rand(holder) - 0.5) * 35);
        let dy = Math.round((rand(holder) - 0.5) * 28);
        if (archetype === 0 && (topId === '005' || topId === '010')) dy -= 18;
        if (archetype === 2 && topId === '002') { dx -= 18; dy -= 18; }
        if (archetype === 3 && topId === '019') dx -= 20;

        const x = Math.round(BASE_ROOM_COORDS[topId][0] * xScale + dx);
        const yTop = Math.round(Y_c - (Y_c - BASE_ROOM_COORDS[topId][1]) * yScale + dy);
        const yBot = 2 * Y_c - yTop;
        coords[topId] = [x, yTop];
        coords[botId] = [x, yBot];
    }

    // Minimum clearance between room centers to prevent overlapping hexes
    const roomKeys = Object.keys(coords);
    for (let i = 0; i < roomKeys.length; i++) {
        for (let j = i + 1; j < roomKeys.length; j++) {
            const d = Math.hypot(coords[roomKeys[i]][0] - coords[roomKeys[j]][0], coords[roomKeys[i]][1] - coords[roomKeys[j]][1]);
            if (d < 145) return null;
        }
    }

    // Technical corridor entrances: pick 3 to 4 pairs symmetrically (6 to 8 tech rooms total)
    const TECH_CANDIDATE_PAIRS = [
        ['002', '004'], ['005', '009'], ['010', '012'], ['013', '016'],
        ['014', '015'], ['019', '021'],
    ];
    const techPairsShuffled = shuffle(holder, [...TECH_CANDIDATE_PAIRS]);
    const techCount = 3 + randInt(holder, 2); // 3 or 4 pairs
    const techRooms = techPairsShuffled.slice(0, techCount).flat();

    // Degree limits:
    // Engines <= 2 exits
    // Cockpit <= 3 exits
    // Rooms with tech hatch <= 3 exits (so exits + tech <= 4 noise slots)
    // Other rooms <= 4 exits
    const maxDeg = id => {
        if (id === '019' || id === '020' || id === '021') return 2;
        if (id === '001') return 3;
        if (techRooms.includes(id)) return 3;
        return 4;
    };

    const deg = {};
    for (let r = 1; r <= 21; r++) deg[String(r).padStart(3, '0')] = 0;

    const selectedEdges = [];
    const addedGroups = new Set();

    const addGroup = g => {
        if (!g || addedGroups.has(g.id)) return false;
        const delta = {};
        for (const [a, b] of g.edges) {
            delta[a] = (delta[a] || 0) + 1;
            delta[b] = (delta[b] || 0) + 1;
        }
        for (const [id, count] of Object.entries(delta)) {
            if (deg[id] + count > maxDeg(id)) return false;
        }
        for (const [a, b] of g.edges) {
            selectedEdges.push([a, b]);
            deg[a]++; deg[b]++;
        }
        addedGroups.add(g.id);
        return true;
    };

    // 1. Mandatory anchor: Cockpit needs wings
    addGroup(SYMMETRIC_CANDIDATE_GROUPS.find(g => g.id === 'cockpit_wings'));

    // 2. Select Engine 2 route:
    // Strategy A: outer rear 2 (017/018)
    // Strategy B: inner rear (014/015)
    // Strategy C: inter-engine catwalks (019/021)
    const engine2Options = [
        SYMMETRIC_CANDIDATE_GROUPS.find(g => g.id === 'engine_mid_outer_rear2'),
        SYMMETRIC_CANDIDATE_GROUPS.find(g => g.id === 'engine_mid_inner_rear'),
        SYMMETRIC_CANDIDATE_GROUPS.find(g => g.id === 'engine_wings_to_mid'),
    ];
    addGroup(engine2Options[randInt(holder, engine2Options.length)]);

    // Ensure Engines 1 & 3 (019/021) have an exit
    if (deg['019'] === 0) {
        const e13Options = [
            SYMMETRIC_CANDIDATE_GROUPS.find(g => g.id === 'engine_wings_outer_rear2'),
            SYMMETRIC_CANDIDATE_GROUPS.find(g => g.id === 'engine_wings_outer_rear1'),
        ];
        shuffle(holder, e13Options);
        for (const opt of e13Options) {
            if (addGroup(opt)) break;
        }
    }

    // Anchor Hibernatorium (011): max 2 corridors to front of ship.
    // Either 2 to front (006, 008) and 2 to rear (014, 015) if 4 exits;
    // Or 1 to front (007) and 2 to rear (014, 015) if 3 exits.
    addGroup(SYMMETRIC_CANDIDATE_GROUPS.find(g => g.id === 'hiber_to_inner_rear'));
    const hiberFrontChoice = randInt(holder, 2) === 0 ? 'hiber_to_inner_front' : 'hiber_to_inner_center';
    addGroup(SYMMETRIC_CANDIDATE_GROUPS.find(g => g.id === hiberFrontChoice));

    // 3. Target density: varied corridor network size (strictly <= 30 corridors)
    const targetMaxCorridors = 24 + randInt(holder, 7); // 24 to 30

    const remaining = SYMMETRIC_CANDIDATE_GROUPS.filter(g => !addedGroups.has(g.id) &&
        !g.edges.some(([a, b]) => a === '011' || b === '011') &&
        (hiberFrontChoice !== 'hiber_to_inner_center' || g.id !== 'front_center_to_inner'));
    shuffle(holder, remaining);
    remaining.sort((a, b) => (b.weight + rand(holder) * 0.4) - (a.weight + rand(holder) * 0.4));

    for (const g of remaining) {
        if (selectedEdges.length + g.edges.length > targetMaxCorridors) continue;
        addGroup(g);
    }

    // 4. Ensure all non-engine rooms have at least degree 2 (no dead-ends)
    for (let r = 1; r <= 21; r++) {
        const id = String(r).padStart(3, '0');
        if (id === '019' || id === '020' || id === '021') continue;
        if (deg[id] < 2) {
            const candidates = SYMMETRIC_CANDIDATE_GROUPS.filter(g => !addedGroups.has(g.id) &&
                g.edges.some(([a, b]) => a === id || b === id) &&
                !g.edges.some(([a, b]) => a === '011' || b === '011') &&
                (hiberFrontChoice !== 'hiber_to_inner_center' || g.id !== 'front_center_to_inner'));
            for (const g of candidates) {
                if (selectedEdges.length + g.edges.length <= 30) {
                    if (addGroup(g)) {
                        if (deg[id] >= 2) break;
                    }
                }
            }
        }
        if (deg[id] < 2) return null;
    }

    if (deg['011'] !== 3 && deg['011'] !== 4) return null;

    if (selectedEdges.length > 30) return null;

    // 5. Verify graph connectivity across all 21 rooms
    const adj = {};
    for (let r = 1; r <= 21; r++) adj[String(r).padStart(3, '0')] = [];
    for (const [a, b] of selectedEdges) {
        adj[a].push(b); adj[b].push(a);
    }
    const visited = new Set(['001']);
    const q = ['001'];
    while (q.length) {
        const u = q.pop();
        for (const v of adj[u]) {
            if (!visited.has(v)) { visited.add(v); q.push(v); }
        }
    }
    if (visited.size !== 21) return null;

    // Room specification
    const roomsSpec = [];
    for (let r = 1; r <= 21; r++) {
        const id = String(r).padStart(3, '0');
        const [x, y] = coords[id];
        roomsSpec.push([id, SYMMETRIC_ROOM_KINDS[id], x, y]);
    }

    const engineNumbers = { '021': 1, '020': 2, '019': 3 };

    // Symmetrical curved paths for corridors that curve
    const paths = {};
    for (const [aId, bId] of selectedEdges) {
        const id = aId < bId ? aId + '-' + bId : bId + '-' + aId;
        const [ax, ay] = coords[aId], [bx, by] = coords[bId];
        if (id === '001-002' || id === '001-004') {
            const ym = Math.round(ay + (by - ay) * 0.6);
            paths[id] = [[Math.round(ax + (bx - ax) * 0.25), ym]];
        } else if (id === '006-011' || id === '008-011') {
            const ym = Math.round(ay + (by - ay) * 0.35);
            paths[id] = [[Math.round(ax + (bx - ax) * 0.6), ym]];
        } else if (id === '011-014' || id === '011-015') {
            const ym = Math.round(ay + (by - ay) * 0.65);
            paths[id] = [[Math.round(ax + (bx - ax) * 0.55), ym]];
        } else if (id === '002-006' || id === '004-008') {
            const sign = id === '002-006' ? -1 : 1;
            paths[id] = [[Math.round((ax + bx) / 2), Math.round((ay + by) / 2 + sign * 20)]];
        } else if (id === '014-020' || id === '015-020') {
            const sign = id === '014-020' ? -1 : 1;
            paths[id] = [[Math.round(ax + (bx - ax) * 0.4), Math.round(ay + sign * 15)]];
        }
    }

    return buildShip(roomsSpec, selectedEdges, techRooms, engineNumbers, 'random', paths);
}

// ---------------------------------------------------------------------------------------------
// Test ship for the room gallery. A normal game lays out only 11 basic + 5 additional tiles, so
// many rooms never appear on the table. This board holds *every* tile at once — the original 5x5
// grid, the optional Aftermath room and the original-rule visual rooms. The rules never build it:
// the client opens it from the lobby to inspect every room model.
// ---------------------------------------------------------------------------------------------
const SPECIAL_TILES = ['cockpit', 'hibernatorium', 'engine'];
const GALLERY_ALL = [...SPECIAL_TILES, ...BASIC_TILES, ...AFTERMATH_ADDITIONAL_TILES, ...VISUAL_TILES];
export const GALLERY_TILES = GALLERY_ALL.slice();
const GALLERY_COLS = 5;
const GALLERY_GAP_X = 230, GALLERY_GAP_Y = 210;
// row, column of the visual-only rooms beyond the original board: a 3x3 block hanging off the
// Aftermath berth. Joining them to each other leaves every room of the 5x5 grid untouched.
const EXTRA_SPOTS = [[2, 6], [3, 6], [4, 6], [2, 7], [3, 7], [4, 7], [2, 8], [3, 8], [4, 8]];

export function galleryShip() {
    const roomsSpec = [], tiles = {}, tech = [], engineNumbers = {}, at = {};
    GALLERY_ALL.forEach((tile, i) => {
        // Preserve the old 5x5 gallery room ids so saved board-edit keys still map to the same tile.
        // The Aftermath room keeps its old berth at (2,5). The original-rule visuals form a 3x3 block
        // beside it, joined only among themselves and to that berth: no room of the 5x5 grid gains
        // or loses an exit, so the saved board edits of those rooms stay valid.
        const extra = i < 26 ? -1 : i - 26;
        const ry = extra < 0 ? (i === 25 ? 2 : Math.floor(i / GALLERY_COLS)) : EXTRA_SPOTS[extra][0];
        const rx = extra < 0 ? (i === 25 ? GALLERY_COLS : i % GALLERY_COLS) : EXTRA_SPOTS[extra][1];
        const id = String(i + 1).padStart(3, '0');
        const kind = SPECIAL_TILES.includes(tile) ? tile : BASIC_TILES.includes(tile) ? 'slot1' : 'slot2';
        roomsSpec.push([id, kind, rx * GALLERY_GAP_X, ry * GALLERY_GAP_Y]);
        tiles[id] = tile;
        at[ry + ',' + rx] = id;
        if (kind === 'engine') engineNumbers[id] = 1;
        else if (i % 3 === 2) tech.push(id);           // a few technical-corridor hatches to look at
    });
    const edges = [];
    for (const [key, id] of Object.entries(at)) {
        const [ry, rx] = key.split(',').map(Number);
        if (at[ry + ',' + (rx + 1)]) edges.push([id, at[ry + ',' + (rx + 1)]]);   // left → right
        if (at[(ry + 1) + ',' + rx]) edges.push([id, at[(ry + 1) + ',' + rx]]);   // top → bottom
    }
    if (at['2,5']) {
        // The original Aftermath berth keeps its two diagonal joins into the 5x5 board.
        edges.push([at['1,4'], at['2,5']], [at['2,5'], at['3,4']]);
    }
    const ship = buildShip(roomsSpec, edges, tech, engineNumbers, 'gallery');
    ship.galleryTiles = tiles;                        // room id → tile key (the ids are layout order)
    return ship;
}

/**
 * Bring a saved board-edits file up to the current part ids.
 *
 * A part's editor id is "<owner>#<build order>" and the shell of a room is built from the room's
 * tile, so shells are owned as "tile:<tile>:shell". Files written before that change key a shell by
 * the number of the room on the *gallery* board ("room:013:shell#7"). Such a key is exact only on
 * that gallery: a session puts other tiles into those room numbers, so the same key used to move or
 * hide an unrelated part (or nothing at all). Converting the key to its tile is what lets a saved
 * edit reach the room in a real game.
 */
export function tileKeyedEdits(edits) {
    const map = galleryShip().galleryTiles;
    const out = {};
    for (const [id, e] of Object.entries(edits || {})) {
        const m = /^room:(\d{3}):shell#(\d+)$/.exec(id);
        const tile = m && map[m[1]];
        out[tile ? 'tile:' + tile + ':shell#' + m[2] : id] = e;
    }
    return out;
}

// ---------------------------------------------------------------------------------------------
// Graph helpers (used by the rules engine and the client)
// ---------------------------------------------------------------------------------------------
export function neighbors(ship, roomId) {
    return ship.rooms[roomId].exits.map(e => e.to);
}
export function corridorBetween(ship, a, b) {
    const id = a < b ? a + '-' + b : b + '-' + a;
    return ship.corridors[id] || null;
}
/** Shortest path lengths from `from`, ignoring doors (intruders destroy them). */
export function distances(ship, from) {
    const dist = { [from]: 0 };
    const queue = [from];
    while (queue.length) {
        const cur = queue.shift();
        for (const e of ship.rooms[cur].exits) {
            if (dist[e.to] === undefined) { dist[e.to] = dist[cur] + 1; queue.push(e.to); }
        }
    }
    return dist;
}
export function engineRooms(ship) {
    return Object.values(ship.rooms).filter(r => r.kind === 'engine').sort((a, b) => a.engineNo - b.engineNo);
}
export function roomOfKind(ship, kind) {
    return Object.values(ship.rooms).find(r => r.kind === kind) || null;
}
