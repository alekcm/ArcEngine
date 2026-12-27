// The four approved editable sources -> generated JSON -> the shared runtime.
// These tests check facts and broken-input failures, not NPR ownership guesses.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { ROOT, loadScripts } from './browser-scripts.mjs';
import { page } from './eu-page.mjs';
import { build, write } from '../tools/eu-extract.mjs';
import { buildGeography, validateGeography, resolveProvince, resolveArea, nameKey, SOURCES } from '../tools/eu-geography.mjs';
import { CODE_FILES } from '../tools/asset-scan.mjs';

const sources = Object.fromEntries(Object.entries(SOURCES).map(([key, rel]) => [key, fs.readFileSync(path.join(ROOT, rel), 'utf8')]));
const book = buildGeography(ROOT);
const snap = year => book.years[year];
const province = (name, year = 1444) => snap(year).provinces[name];
const area = (name, year = 1444) => snap(year).areas.find(a => a.name === name);
const runtime = () => loadScripts(['js/eu/EUData.js', 'js/eu/EUGeography.js']).get('EUGeography');
const plain = value => JSON.parse(JSON.stringify(value));

function changed(source, from, to) {
    assert.ok(sources[source].includes(from), 'the mutation must actually change an input');
    return { ...sources, [source]: sources[source].replace(from, to) };
}

test('география: ровно четыре редактируемых источника, без старых таблиц', () => {
    // With all four input texts supplied, no other file is needed at all.
    assert.deepEqual(buildGeography('/no-generated-files-here', sources), book);
    assert.deepEqual(book.sources, SOURCES);
    for (const [year, provinces, territories] of [[1444, 377, 35], [1618, 381, 19]]) {
        assert.equal(snap(year).areas.length, 194);
        assert.equal(Object.keys(snap(year).provinces).length, provinces);
        assert.equal(snap(year).areas.filter(a => a.territory).length, territories);
        assert.equal(Object.keys(snap(year).ports).length, 197);
        assert.deepEqual(validateGeography(book), []);
    }
    assert.deepEqual(plain(runtime().book()), book, 'клиентская копия — именно результат текущего парсера');
});

test('годы: без слеша — оба; со слешем — 1444/1618, включая исчезающие провинции', () => {
    for (const year of [1444, 1618]) {
        assert.equal(province('London', year).size, 'large');
        assert.equal(province('Nürnberg', year).area, 'SAXONY');
        assert.equal(province('Wien', year).crown, true);
        assert.equal(province('Rudohori', year).gold, true);
    }
    for (const name of ['Lancashire', 'Wessex', 'Nante', 'Provence', 'Amsterdam', 'Warszawa', 'Katsina', 'Burma']) {
        assert.equal(province(name).size, 'small', name);
        assert.equal(province(name, 1618).size, 'large', name);
    }
    for (const name of ['Kraków', 'Novgorod', 'Hüdavendigar', 'Songhai', 'Nogai', 'Oirat', 'Tyumen']) {
        assert.equal(province(name).size, 'large', name);
        assert.equal(province(name, 1618).size, 'small', name);
    }
    for (const name of ['Neumark', 'Koslin', 'Zaporoze']) {
        assert.equal(province(name), undefined);
        assert.ok(province(name, 1618), name);
    }
    for (const name of ['Kaunas', 'Sandomierz', 'Smederevo', 'Kasimov', 'Ryazan', 'Bitlis', 'Konya']) {
        assert.ok(province(name), name);
        assert.equal(province(name, 1618), undefined);
    }
});

test('территории: числа, золото и превращение в провинцию не смешиваются', () => {
    assert.equal(area('MINAS GERAIS').territory, 3);
    assert.equal(area('MINAS GERAIS', 1618).territory, 2);
    assert.equal(area('MINAS GERAIS', 1618).gold, true);
    assert.equal(area('MISSISSIPPI').territory, 2);
    assert.equal(area('MISSISSIPPI', 1618).territory, 1);
    assert.equal(area('ANTILLES').territory, 1);
    assert.deepEqual(area('ANTILLES').provinces, []);
    assert.equal(area('ANTILLES', 1618).territory, undefined);
    assert.equal(province('Antilles', 1618).tax, 1);
    assert.equal(area('NEW GRANADA').gold, true);
    assert.equal(province('New Grenada', 1618).gold, true);
    assert.equal(province('La Plata', 1618).gold, true);
    const P = page(), colonies = P.env.get('EUColonies');
    assert.equal(colonies.territories(1444).length, 35);
    assert.equal(colonies.territories(1618).length, 19);
    assert.equal(colonies.territoryNumber('ANTILLES', 1618), null);
});

test('столицы: смена метки Edirne/Constantinople; неизвестные не достраиваются', () => {
    assert.equal(province('Edirne').capital, true);
    assert.equal(province('Edirne', 1618).capital, false);
    assert.equal(province('Edirne', 1618).size, 'small');
    assert.equal(province('Constantinople').capital, false);
    assert.equal(province('Constantinople', 1618).capital, true);
    assert.equal(province('Constantinople', 1618).size, 'large');
    const P = page(), npr = P.env.get('EUNpr');
    assert.equal(npr.capitalProvince('castile'), 'Madrid');
    assert.equal(npr.capitalProvince('papal-states'), 'Roma');
    assert.equal(npr.capitalProvince('saxony'), null, 'старая догадка о Dresden не возвращается');
    assert.equal(npr.capitalProvince('muscovy'), null, 'столичная область не задаёт столичную провинцию');
});

test('религии: общие метки наследуются в обоих годах; отсутствие не заменяется догадкой', () => {
    for (const name of ['OSTROBOTHNIA', 'NORRLAND', 'VESTLANDET', 'TRØNDELAG']) {
        assert.equal(area(name).religion, 'catholic');
        assert.equal(area(name, 1618).religion, 'protestant');
        assert.ok(area(name).religionFrom);
    }
    for (const name of ['CYRENAICA', 'TRIPOLITANIA', 'NORTH SAHARA', 'KAZAN']) {
        assert.equal(area(name).religion, 'muslim');
        assert.equal(area(name, 1618).religion, 'muslim');
    }
    assert.equal(area('POMORYE').religion, 'orthodox');
    assert.equal(area('LANGUEDOC', 1618).religion, 'diverse');
    assert.equal(area('ANDALUCIA').religion, 'diverse');
    assert.equal(area('ANDALUCIA', 1618).religion, 'counter-reformed');
    assert.equal(area('MEXICO').religion, null);
    const P = page(), rules = P.env.get('EURules');
    const state = P.State.create({ startYear: 1618 });
    assert.equal(rules.faithOf('CASTILE', state), 'counter-reformed');
    rules.setFaith(state, 'CASTILE', 'protestant');
    assert.equal(rules.faithOf('CASTILE', state), 'protestant');
    assert.equal(rules.faithOf('CASTILE'), 'catholic', 'жетон не переписывает другой год');
    assert.equal(P.env.get('EUGeography').area('CASTILE', 1618).religion, 'counter-reformed');
});

test('СРИ: вся область, разделённая область и граница 1618 — разные данные', () => {
    const g = runtime();
    for (const year of [1444, 1618]) {
        assert.equal(snap(year).hre.wholeAreas.length, 13);
        assert.equal(snap(year).hre.electors.length, 5);
        for (const name of ['Holstein', 'Gent', 'Franche-Comté', 'Savoie', 'Silesia', 'Krain', 'Genova']) {
            assert.equal(g.inHre(name, year), true, name);
        }
        for (const name of ['Slesvig', 'Brugge', 'Bourgogne', 'Lyon', 'Treviso', 'Venezia', 'Roma', 'Ancona', 'Pozsony']) {
            assert.equal(g.inHre(name, year), false, name);
        }
    }
    for (const name of ['Ferrara', 'Firenze', 'Pisa', 'Siena']) {
        assert.equal(g.inHre(name, 1444), true);
        assert.equal(g.inHre(name, 1618), false);
    }
    assert.equal(g.inHre('Köslin', 1618), true);
    assert.equal(g.inHre('Neumark', 1618), true);
    assert.equal(g.inHre('Kärnten'), true);
    assert.equal(g.inHre('unknown'), null);
    assert.equal(snap(1444).hre.provinces.length, 70);
    assert.equal(snap(1618).hre.provinces.length, 68);
    assert.equal(area('CENTRAL ITALY').hre, 'partial');
    assert.equal(area('CENTRAL ITALY', 1618).hre, 'outside');
    assert.equal(Object.hasOwn(area('LOMBARDY'), 'owner'), false, 'граница не задаёт владельца/членство');
    assert.deepEqual(plain(page().env.get('EURulesData.HRE.ELECTOR_AREAS')).sort(), [...snap(1444).hre.electors].sort());
});

test('соседство: все 336 связей взаимны, типы границ не теряются', () => {
    assert.equal(book.edges.length, 336);
    assert.deepEqual(Object.fromEntries(['ordinary', 'mountain', 'cross-map'].map(kind =>
        [kind, book.edges.filter(e => e.kind === kind).length])), { ordinary: 266, mountain: 47, 'cross-map': 23 });
    const g = runtime();
    for (const pair of [['TRØNDELAG', 'ØSTLANDET'], ['VESTLANDET', 'ØSTLANDET'],
        ['LANGUEDOC', 'ARAGON'], ['LANGUEDOC', 'LOMBARDY'], ['AYDIN', 'NORTHERN ANATOLIA']]) {
        assert.equal(g.border(...pair).kind, 'mountain');
        assert.equal(g.border(...pair.reverse()).kind, 'mountain');
    }
    assert.equal(g.border('AQUITAINE', 'LOIRE').kind, 'ordinary');
    assert.equal(g.border('LANGUEDOC', 'LOIRE').kind, 'ordinary');
    assert.equal(g.border('BEIJING', 'MANCHU').kind, 'cross-map');
    for (const [from, to] of [['GÖTALAND & SKÅNE', 'ØSTLANDET'], ['OSTROBOTHNIA', 'KARELIA'], ['BEIJING', 'MANCHU']]) {
        assert.ok(book.adjacency[from].includes(to));
        assert.ok(book.adjacency[to].includes(from));
    }
    for (const old of ['NAVARRA', 'OTTOMAN CORE', 'RANDENBURG', 'HEJD', 'ARMENIA', 'SAMARKANT']) {
        assert.equal(book.adjacency[old], undefined, old);
    }
    assert.equal(g.province('Navarra').area, 'ARAGON');
    for (const z of book.seas.zones) assert.equal(book.adjacency[z.name], undefined, 'море не становится сухопутным соседом');
});

test('моря: буквенные переходы A–I, взаимный граф и дополнительная власть G/H/I', () => {
    const g = runtime();
    assert.equal(book.seas.zones.length, 30);
    assert.equal(book.seas.connections.map(c => c.letter).join(''), 'ABCDEFGHI');
    assert.equal(g.seaLink('Northeastern Atlantic', 'Northwestern Atlantic').extraMonarchPower, 0);
    assert.equal(g.seaLink('East African Coast', 'Indian Ocean').letters.join(''), 'D');
    assert.equal(book.seas.adjacency['INDIAN OCEAN'].filter(n => n === 'EAST AFRICAN COAST').length, 1);
    assert.equal(g.seaLink('Sea of Okhotsk', 'Sea of Japan').letters.join(''), 'F');
    for (const [from, to, letter] of [['Eastern Pacific', 'Sea of Japan', 'G'],
        ['Eastern Pacific', 'East Indies', 'H'], ['Southeastern Pacific', 'East Indies', 'H'],
        ['Southeastern Pacific', 'Great Australian Bight', 'I']]) {
        assert.equal(g.seaLink(from, to).extraMonarchPower, 1);
        assert.equal(g.seaLink(to, from).letters.join(''), letter);
    }
    assert.equal(book.seas.connections.find(c => c.letter === 'C').from.length, 3);
    assert.equal(g.seaLink('Sea of Japan', 'Black Sea'), null, 'не все моря соседствуют');
});

test('порты: явные варианты имён, острова и порты территорий обоих годов', () => {
    const g = runtime();
    for (const [spelling, canonical] of [['Ulaidh', 'Ulaith'], ['Nantes', 'Nante'], ['Canaries', 'Canarias'],
        ['Valencia', 'València'], ['Mentese', 'Menteşe'], ['Iskandariya', 'Iskandariyya'], ['Tripoli', 'Tripolis']]) {
        assert.equal(g.provinceName(spelling), canonical);
        assert.ok(g.port(spelling).seas.length, spelling);
    }
    assert.equal(g.port('Gibraltar').island, true, 'сохранена отметка источника, не географическая догадка');
    assert.equal(g.port('London').island, false);
    assert.equal(g.port('Antilles', 1444).province, null);
    assert.equal(g.port('Antilles', 1444).area, 'ANTILLES');
    assert.equal(g.port('Antilles', 1618).province, 'Antilles');
    assert.equal(g.port('New Granada', 1618).province, 'New Grenada');
    assert.equal(g.port('Madrid'), null, 'нет точки порта — нет морской связи');
    assert.equal(g.provinceName('Nanets'), null, 'опечатку не подбираем по расстоянию');
});

test('морская торговля: слоты и названия узлов импортированы; движение кораблей включено (naval)', () => {
    const P = page(), g = P.env.get('EUGeography'), trade = P.env.get('EUTrade');
    assert.equal(g.sea('SEA OF OKHOTSK').slots, null);
    assert.equal(g.sea('EASTERN PACIFIC').slots, 0);
    assert.equal(g.sea('Skagerrak').slots, 3);
    assert.deepEqual(plain(trade.SHIP_ZONES['n-america']), ['NORTHWESTERN ATLANTIC', 'CARIBBEAN SEA']);
    assert.ok(trade.SHIP_ZONES['indian-ocean'].includes('INDIAN OCEAN'));
    assert.equal(trade.nodeId(null, 'North America'), 'n-america');
    assert.equal(trade.nodeId(null, 'Indian Ocn.'), 'indian-ocean');
    assert.equal(P.env.get('EURulesData.TRADE.SHIP_MOVE'), true, 'корабли ходят командой naval (§9b)');
    const node = trade.node(trade.card('T08-1'), 'sevilla');
    // Merchant (1) and the Light Ships on the slots of the Sea Zones next to the node (9).
    assert.equal(trade.power(node, { hasMerchant: () => true, ownsProvince: () => false, shipsFor: () => 9 }), 10);
});

test('серверные комнаты и клиент: граф общий по источнику, но копии состояния независимы', () => {
    const P = page(), g = P.env.get('EUGeography');
    const a = P.State.create(), b = P.State.create();
    assert.deepEqual(plain(a.adjacency), book.adjacency);
    a.adjacency.CASTILE.pop();
    assert.deepEqual(plain(b.adjacency), book.adjacency);
    assert.deepEqual(plain(g.book().adjacency), book.adjacency);
    assert.equal(g.year({ turn: { age: 4 } }), 1444, 'ход эпох не меняет стартовую сторону');
    for (const year of [1444, 1618, 1444]) {
        assert.equal(g.provinceName('Neumark', year), year === 1618 ? 'Neumark' : null, 'кэш не смешивает годы');
        assert.equal(g.provinceName('Kaunas', year), year === 1444 ? 'Kaunas' : null);
    }
    assert.throws(() => g.snapshot(1700), /Нет географии/);
    assert.throws(() => loadScripts(['js/eu/EUGeography.js']).get('EUGeography').book(), /не импортирована/);
});

test('старт 1618: держава без карты 1618 не садится, невыбранная пара Netherlands ждёт выбора', () => {
    const P = page(), rules = P.env.get('EURules');
    // A 1618 table whose only seat holds a Realm this build has no 1618 card for
    // is refused by the card rule, and nothing is written (§3).
    for (const opts of [{ startYear: 1618 }, { scenario: 'S3-08' }]) {
        const state = P.State.create(opts);
        // ›Byzantium has no 1618 card (the sheet 001-2 … 018-2 does not print one).
        state.seats.push({ seat: 0, name: 'Host', host: true, realm: 'byzantium', ready: true });
        const before = JSON.stringify(state);
        const result = rules.apply(state, { t: 'start' }, { seat: 0 });
        assert.equal(result.ok, false, JSON.stringify(opts));
        assert.equal(JSON.stringify(state), before);
    }
    // The mat of a Realm with no card for the side throws; the 1444 mat of the
    // same Realm builds as before, and NPR land is a fact of that side.
    const france = P.env.get('EUPlayers').realmById('france');
    // France has a 1618 card (004-2), so its 1618 mat builds; the Realm with
    // no card of that side is the one that throws (Byzantium).
    assert.ok(P.env.get('EUPlayers').mat(france, undefined, 1618).towns.length > 0);
    const byzantium = P.env.get('EUPlayers').realmById('byzantium');
    assert.throws(() => P.env.get('EUPlayers').mat(byzantium, undefined, 1618), /комплекта стартов/);
    const npr = P.env.get('EUNpr');
    assert.ok(npr.allProvinces(P.State.create(), 'france').length > 0);
    assert.ok(npr.allProvinces(P.State.create({ startYear: 1618 }), 'france').some(p => p.name === 'Paris'));
    assert.ok(npr.allProvinces(P.State.create({ startYear: 1618 }), 'france').some(p => p.name === 'Provence'));
    // A 1444 table with the Dutch still asks for the printed Province pair.
    const state = P.State.create();
    state.seats.push({ seat: 0, name: 'Host', host: true, realm: 'netherlands', ready: true });
    assert.match(rules.apply(state, { t: 'start' }, { seat: 0 }).reason, /выберите стартовые провинции/);
});

test('старты: канонические имена, размеры, столицы по годам и отдельные альтернативы', () => {
    const P = page(), g = P.env.get('EUGeography'), players = P.env.get('EUPlayers');
    const realms = P.env.get('EU_DATA.realms.realms');
    for (const r of realms.filter(r => r.setup)) {
        const mat = players.mat(r);
        for (const p of mat.towns.concat(mat.vassals)) {
            assert.equal(p.area, g.province(p.name).area, r.id + '/' + p.name);
            assert.equal(p.size, g.province(p.name).size, r.id + '/' + p.name);
        }
    }
    for (const [id, a, b] of [['knights', 'AEGEAN ARCHIPELAGO', 'SICILY'],
        ['nogai', 'NOGAI', 'ASTRAKHAN'], ['vijayanagar', 'DECCAN', 'COROMANDEL'], ['bijapur', 'GOA', 'DECCAN']]) {
        const realm = realms.find(r => r.id === id);
        assert.equal(g.capitalArea(realm, 1444), a);
        assert.equal(g.capitalArea(realm, 1618), b);
    }
    assert.equal(g.capitalArea(realms.find(r => r.id === 'yarkand'), 1618), 'CHAGATAI');
    const neth = realms.find(r => r.id === 'netherlands').setup;
    assert.equal(neth.provinces.length, 0);
    assert.deepEqual(plain(neth.provinceOptions).map(pair => pair.map(p => p.name)),
        [['Amsterdam', 'Zeeland'], ['Brugge', 'Gent'], ['Antwerpen', 'Breda']]);
    const mamluks = players.mat(realms.find(r => r.id === 'mamluks'));
    assert.equal(mamluks.towns.find(t => t.name === 'Upper Egypt').size, 'large');
    assert.equal(mamluks.vassals.find(v => v.name === 'Hejaz').area, 'HEJAZ');
    for (const id of ['denmark', 'sweden']) {
        assert.ok(players.mat(realms.find(r => r.id === id)).influence.some(i => i.area === 'østlandet'));
    }
});

test('импорт и runtime одинаково разрешают варианты имён, а не подбирают похожие', () => {
    const g = runtime();
    for (const year of [1444, 1618]) {
        for (const name of Object.keys(snap(year).provinces).concat(Object.keys(book.provinceAliases))) {
            assert.equal(g.provinceName(name, year), resolveProvince(name, snap(year)), name);
            assert.equal(g.nameKey(name), nameKey(name));
        }
        const names = snap(year).areas.map(a => a.name);
        for (const name of names.concat(['Cro. & Bosn.', 'C. Italy', 'Moscow & R.', 'Yarkand', 'LOMBARDI', 'S', 'not on map'])) {
            assert.equal(g.areaName(name, year), resolveArea(name, names, book.areaAliases), name);
        }
    }
});

test('редактирование справочника действительно меняет оба года, а не скрытую таблицу', () => {
    const updated = buildGeography(ROOT, changed('areas', 'London (крупная; столица)', 'London (столица)'));
    assert.equal(updated.years[1444].provinces.London.size, 'small');
    assert.equal(updated.years[1618].provinces.London.size, 'small');
    assert.equal(updated.years[1444].provinces.London.capital, true);
    assert.equal(book.years[1444].provinces.London.size, 'large');
});

test('извлекатель не читает ранее сгенерированные JSON даже для держав и событий', () => {
    const read = fs.readFileSync;
    fs.readFileSync = (file, ...args) => {
        assert.ok(!String(file).includes('/transcription/data/'), 'generated JSON used as source: ' + file);
        return read(file, ...args);
    };
    try {
        const data = build();
        assert.deepEqual(data['geography.json'], book);
        const ids = new Set(data['realms.json'].realms.map(r => r.id));
        for (const c of data['events.json'].cards) if (c.realm) assert.ok(ids.has(c.realm), c.realm);
    } finally { fs.readFileSync = read; }
});

for (const [label, source, from, to, error] of [
    ['unknown property', 'areas', 'London (крупная; столица)', 'London (огромная; столица)', /неизвестное свойство/],
    ['unknown sentence', 'areas', 'Католичество/Протестантизм.', 'Католичество/Протестантизм. Придуманный признак.', /неразобранное свойство/],
    ['third year', 'areas', 'Lancashire(обычная/крупная)', 'Lancashire(обычная/крупная/обычная)', /неверная пара лет/],
    ['one-sided edge', 'adjacency', 'EAST ANGLIA — NORTHUMBRIA, WALES & WESSEX.', 'EAST ANGLIA — NORTHUMBRIA.', /обратной связи/],
    ['wrong edge kind', 'adjacency', 'AYDIN — NORTHERN ANATOLIA (горы)', 'AYDIN — NORTHERN ANATOLIA (болото)', /неизвестная граница/],
    ['lost HRE partition', 'hre', '- Внутри: Holstein.', '', /неполная граница/],
    ['unknown HRE province', 'hre', '- Внутри: Holstein.', '- Внутри: Elsewhere.', /не в JUTLAND/],
    ['unknown port', 'seas', 'Порты: Ulaidh', 'Порты: InventedPort', /порт InventedPort не найден/],
    ['missing sea field', 'seas', 'Узлы: North Sea слоты: 2', '', /неполная морская зона/],
    ['unknown sea', 'seas', 'Смежные: Gulf of Bothnia, Skagerrak', 'Смежные: Atlantis, Skagerrak', /неизвестное море/],
]) test('парсер отвергает повреждённый источник: ' + label, () => {
    assert.throws(() => buildGeography(ROOT, changed(source, from, to)), error);
});

test('проверка целостности замечает повреждение сохранённых данных', () => {
    const cases = [
        b => b.years[1444].capitals.pop(),
        b => { b.years[1444].provinces.Wien.hre = false; },
        b => { b.years[1618].faiths.CASTILE = 'muslim'; },
        b => b.adjacency.CASTILE.pop(),
        b => { b.years[1444].ports.London.seas = []; },
        b => { b.seas.zones[0].slots = -1; },
        b => { b.seas.connections.find(c => c.letter === 'G').extraMonarchPower = 0; },
        b => { b.seas.tradeZones['north-sea'] = []; },
    ];
    for (const mutate of cases) {
        const bad = structuredClone(book); mutate(bad);
        assert.ok(validateGeography(bad).length > 0, mutate.toString());
    }
});

test('браузер запускает только 3D-клиент, а его скрипты включены в архив', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const browser = [...html.matchAll(/src="js\/eu\/([^"/]+\.js)"/g)].map(m => m[1]);
    assert.ok(browser.includes('EUMap.js'));
    assert.ok(browser.includes('EUWorld3D.js'));
    assert.ok(browser.includes('EUNet.js'));
    assert.ok(browser.includes('EUClient.js'));
    assert.ok(browser.includes('EUGame3D.js'));
    assert.ok(browser.includes('main_eu3d.js'));
    assert.ok(!browser.includes('EUApp.js'), 'старое табличное приложение не загружается');
    for (const name of browser) assert.ok(CODE_FILES.includes('js/eu/' + name), name + ' missing from build');
    const server = fs.readFileSync(path.join(ROOT, 'tools/eu-server.mjs'), 'utf8');
    assert.match(server, /'EUView\.js'/, 'сервер сохраняет построитель авторитетного view');
});

test('сохранения: старая география и неизвестный год не загружаются под видом новых', () => {
    const P = page(), state = P.State.create();
    const legacy = JSON.parse(P.State.toSave(state));
    legacy.v = 1;
    assert.match(P.State.fromSave(JSON.stringify(legacy)).why, /версии 1/);
    for (const mutate of [s => { s.v = 1; }, s => { delete s.opts.startYear; }, s => { s.opts.startYear = 1700; }]) {
        const broken = JSON.parse(P.State.toSave(state)); mutate(broken.state);
        assert.match(P.State.fromSave(JSON.stringify(broken)).why, /версия состояния|сторона поля/);
    }
    const valid = P.State.fromSave(P.State.toSave(state));
    assert.equal(valid.ok, true);
    assert.deepEqual(plain(valid.state.adjacency), book.adjacency);
});

test('проверка дрейфа замечает любое изменение географии и не пишет его на диск', () => {
    const data = build();
    data['geography.json'].years[1444].provinces.London.gold = true;
    assert.deepEqual(write(data, { check: true }), ['geography.json']);
    assert.equal(JSON.parse(fs.readFileSync(path.join(ROOT, 'EU4/transcription/data/geography.json'))).years[1444].provinces.London.gold, false);
});
