// ============================================================================
//  fs-mutate-lan.mjs — prove the LAN identity checks catch broken safeguards
// ----------------------------------------------------------------------------
//  node tools/fs-mutate-lan.mjs             all mutations, sequentially
//  node tools/fs-mutate-lan.mjs --list      show the table without editing
//
//  This temporarily edits the server file and starts a fresh server per case.
//  Do not run it in parallel with other checks. The original file is restored
//  after every mutation; both unmutated baselines must pass.
//  The rows named "Команды 2×2: …" and "Коалиция: …" cover the team lobby of
//  docs/forbidden-stars/18-team-play.md and 19-coalition.md.
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'tools/fs-server.mjs');
// The invite addresses live in their own module: the two mutations below edit it.
const ADDR_FILE = path.join(ROOT, 'tools/fs-net-address.mjs');
// The diagnosis prints what the host reads, so its wording is protected too.
const DIAG_FILE = path.join(ROOT, 'tools/fs-net-diagnose.mjs');
const TABLE = [
    {
        name: 'Страница не знает комнату по умолчанию',
        old: "html = html.split('__FS_DEFAULT_ROOM__').join(defaultRoom.code);",
        replacement: '/* mutation: omit the default room */',
        expected: /код комнаты по умолчанию/,
    },
    {
        name: 'Секрет выбирает клиент',
        old: "id: crypto.randomBytes(24).toString('base64url'),",
        replacement: "id: id || ('p' + this.nextId++),",
        expected: /секреты непредсказуемы/,
    },
    {
        name: 'Секрет опубликован в комнате',
        old: "id: p.publicId || 'bot',",
        replacement: 'id: p.id,',
        expected: /секрет не входит в список комнаты/,
    },
    {
        name: 'Старый сокет может командовать',
        old: 'if (ws.player && ws.player.ws !== ws) {',
        replacement: 'if (false) {',
        expected: /заменено/,
    },
    {
        name: 'Закрытие старого сокета отрывает новый',
        old: 'if (!room || !player || player.ws !== ws) return;',
        replacement: 'if (!room || !player) return;',
        expected: /новый сокет не отключился/,
    },
    {
        name: 'Секрет попадает в диагностический журнал',
        old: "const debug = msg.t === 'hello' ? { ...msg, id: msg.id ? '[private]' : '' } : msg;",
        replacement: 'const debug = msg;',
        expected: /диагностический журнал не раскрывает секрет/,
    },
    {
        name: 'Публичный id бота считается секретом',
        old: 'const known = requestedId ? room.players.find(p => !p.bot && p.id === requestedId) : null;',
        replacement: 'const known = requestedId ? room.players.find(p => p.bot ? p.publicId === requestedId : p.id === requestedId) : null;',
        expected: /публичный id бота не открывает тестовую партию/,
    },
    {
        name: 'Нестроковый id приводится к строке',
        old: "const requestedId = typeof msg.id === 'string' ? msg.id : '';",
        replacement: "const requestedId = msg.id ? String(msg.id) : '';",
        expected: /нестроковый id не открывает место/,
    },
    {
        name: 'Неизвестный режим теста запускается как бой',
        old: "if (msg.mode !== 'map' && msg.mode !== 'battle') return { ok: false, error: 'Неизвестный режим теста.' };",
        replacement: '/* mutation: accept any test mode */',
        expected: /неизвестный режим не запускает партию|объяснён неверный режим/,
    },
    {
        name: 'Ошибка создания теста оставляет бота в лобби',
        old: 'const { players, foePlayer } = testSeats(host);',
        replacement: 'const { players, foePlayer } = testSeats(host); room.players.push(foePlayer);',
        expected: /ошибка создания боя не оставляет бота в лобби/,
    },
    {
        name: 'Соло-тест запускается в общем лобби',
        old: "    if (room.players.length !== 1 || room.players[0] !== host) {\n        return { ok: false, error: 'Тест доступен одному игроку: откройте отдельную комнату через ?room=КОД.' };\n    }",
        replacement: '    /* mutation: allow the test to claim a shared lobby */',
        expected: /тест для одного не запускается в общем лобби/,
    },
    {
        name: 'Отключённые участники теряют место при соло-тесте',
        old: 'room.players.length !== 1 || room.players[0] !== host',
        replacement: 'room.players.filter(p => p.ws).length !== 1 || room.players[0] !== host',
        expected: /отключённые места также нельзя заменить ботом/,
    },
    {
        name: 'Места лобби не перенумеровываются после выхода',
        old: 'this.players.forEach((p, seat) => { p.seat = seat; });',
        replacement: '/* mutation: retain gaps in lobby seats */',
        expected: /места лобби перенумерованы после выхода/,
    },
    {
        name: 'Вышедший из лобби сокет может отменять ход',
        old: '        player.ws = null;\n        ws.player = null;\n        ws.room = null;\n        sendRoomInfo(room);',
        replacement: '        /* mutation: leave the socket attached */\n        sendRoomInfo(room);',
        expected: /покинувший лобби не может отменять ход теста/,
    },
    {
        name: 'Вышедший из партии сокет может отменять ход',
        old: '        player.ws = null;\n        ws.player = null;\n        ws.room = null;\n        sendRoomInfo(room);',
        replacement: '        if (!room.started) { player.ws = null; ws.player = null; ws.room = null; }\n        sendRoomInfo(room);',
        expected: /сокет после выхода не отменил ход/,
    },
    {
        name: 'Комната по умолчанию разделяется после выхода',
        old: 'if (!room.players.length && room !== defaultRoom) rooms.delete(room.code);',
        replacement: 'if (!room.players.length) rooms.delete(room.code);',
        expected: /после выхода последнего игрока адрес и код/,
    },
    {
        name: 'Семейство адреса сравнивается только строкой (Node 18.0–18.3 теряет адреса)',
        file: 'addresses',
        old: "return family === 'IPv4' || family === 4 || String(family) === '4';",
        replacement: "return family === 'IPv4';",
        expected: /Node 18\.0–18\.3|ссылками-приглашениями для друзей/,
    },
    {
        name: 'Правило открывается для запрошенного порта, а сервер уходит на другой',
        file: 'addresses',
        old: "export async function firstFreePort(start, tries = 20) {\n    for (let i = 0; i < tries; i++) if (await probePort(start + i)) return start + i;\n    return start;\n}",
        replacement: "export async function firstFreePort(start, tries = 20) {\n    return start;\n}",
        expected: /занятый порт пропускается|освободившийся порт|!==/,
    },
    {
        name: 'Открытие порта не проверяется: «открыл» без правила',
        file: 'addresses',
        old: "    const after = await firewallRules(port);",
        replacement: "    const after = { allow: ['не проверяем'] };",
        expected: /если правило не появилось, это не «открыто»/,
    },
    {
        name: 'Запуск не открывает порт, хотя его нет (друзья не зайдут)',
        file: 'addresses',
        old: "    if (!o.admin) return { state: 'closed', allow: [], any: rules.any };",
        replacement: "    return { state: 'closed', allow: [], any: rules.any };",
        expected: /если правило не появилось, это не «открыто»|fs\.bat сам открывает закрытый порт/,
    },
    {
        name: 'Имя правила брандмауэра разбито на отдельные аргументы',
        file: 'addresses',
        old: "['advfirewall', 'firewall', 'add', 'rule', `name=FS LAN ${port}`, 'dir=in', 'action=allow',",
        replacement: "['advfirewall', 'firewall', 'add', 'rule', 'name=', `FS LAN ${port}`, 'dir=in', 'action=allow',",
        expected: /имя правила/,
    },
    {
        name: 'Правило брандмауэра на любой порт считается открытым',
        file: 'addresses',
        old: "if (/^\\d+$/.test(s)) return Number(s) === wanted;",
        replacement: "if (/^\\d+$/.test(s)) return true;",
        expected: /чужой порт не считается своим|правило на порт 8080 найдено|fs\.bat сам открывает закрытый порт|'open' !== 'opened'/,
    },
    {
        name: 'Адрес виртуальной машины предлагается друзьям',
        file: 'addresses',
        old: "if (!o.includeVirtual && kind === 'vm') continue;\n            out.push({ address: i.address, iface: name, kind, rank: addressRank(i.address, name) });",
        replacement: "out.push({ address: i.address, iface: name, kind, rank: addressRank(i.address, name) });",
        expected: /host-only сети виртуальной машины не предлагается друзьям|адрес VPN \(Radmin\) предлагается, а виртуальной машины — нет/,
    },
    // The bug from the report: a VPN overlay (Radmin 26.x) sorted into the
    // virtual-machine bucket and silently dropped — the one address a friend in
    // another home network could have used.
    {
        name: 'VPN-адрес выброшен как виртуальный',
        file: 'addresses',
        old: "if (!o.includeVirtual && kind === 'vm') continue;",
        replacement: "if (!o.includeVirtual && kind !== 'lan') continue;",
        expected: /Radmin помечен как vpn|адрес VPN \(Radmin\) предлагается/,
    },
    {
        name: 'Каждый адрес назван домашним (VPN неотличим)',
        file: 'addresses',
        old: "if (VPN_ADAPTER.test(iface || '') || VPN_RANGE.test(ip)) return 'vpn';",
        replacement: "if (VPN_ADAPTER.test(iface || '') || VPN_RANGE.test(ip)) return 'lan';",
        expected: /Radmin помечен как vpn/,
    },
    {
        name: 'Диагностика молчит о брандмауэре при выключенном сервере',
        file: 'diagnose',
        old: 'if (addresses.length) {\n    if (isUp) {\n        const local = await get(\'127.0.0.1\');',
        replacement: 'if (addresses.length && isUp) {\n    if (isUp) {\n        const local = await get(\'127.0.0.1\');',
        expected: /правила брандмауэра читаются и при выключенном сервере/,
    },
    // --- Командная игра 2×2: лобби хозяина, рассадка, отказы (docs/forbidden-stars/18-team-play.md) ---
    {
        name: "Команды 2×2: стол не пересаживается А, Б, А, Б",
        old: "        if (this.teams) {\n            this.players = Teams.seatOrder(this.players.map(p => p.team), this.coalition).map(index => this.players[index]);",
        replacement: "        if (this.teams && this.coalition) {\n            this.players = Teams.seatOrder(this.players.map(p => p.team), this.coalition).map(index => this.players[index]);",
        expected: /за столом команды чередуются/,
    },
    {
        name: "Команды 2×2: три против одного запускается",
        old: "if (!Teams.valid(this.players.map(p => p.team), this.players.length)) {",
        replacement: "if (false) {",
        expected: /три против одного/,
    },
    {
        name: "Команды 2×2: партия начинается без команд",
        old: "            teams: this.teams ? Teams.tableTeams(this.players.length, this.coalition) : undefined,",
        replacement: "            teams: this.teams && this.coalition ? Teams.tableTeams(this.players.length, this.coalition) : undefined,",
        expected: /партия командная/,
    },
    {
        name: "Команды 2×2: место без выбора садится всегда в А",
        old: "            p.team = sizes.indexOf(Math.min(...sizes));",
        replacement: "            p.team = this.coalition ? sizes.indexOf(Math.min(...sizes)) : 0;",
        expected: /игроки разошлись по командам/,
    },
    {
        name: "Команды 2×2: партия запускается не вчетвером",
        old: "if (this.players.length !== need) {",
        replacement: "if (false) {",
        expected: /причина названа словами/,
    },
    {
        name: "Команды 2×2: отказанная длина партии всё же включает режим",
        old: "        let rounds;\n        if (msg.rounds !== undefined) {",
        replacement: "        let rounds;\n        if (msg.teams !== undefined) room.setTeams(msg.teams === true);\n        if (msg.rounds !== undefined) {",
        expected: /режим включился от отказанной длины/,
    },
    {
        name: "Одновременный выбор карты: бот ждёт, пока шаг назовёт его сторону",
        old: "const turn = FS_BOT.turn(state, s => room.bots.has(s), s => room.bots.get(s), (seat, e) => {",
        replacement: "const turn = FS_BOT.turn(state, s => room.bots.has(s) && s === FS_RULES.activeSeat(state), s => room.bots.get(s), (seat, e) => {",
        expected: /бот-защитник сам кладёт карту/,
    },
    // --- Коалиция (docs/forbidden-stars/19-coalition.md): лобби хозяина, места, команды, партия ---
    {
        name: "Коалиция: мест за столом четыре, а не восемь",
        old: "        return this.coalition ? FS_RULES.COALITION_TEAMS_MAX * FS_RULES.COALITION_TEAM_SIZE : 4;",
        replacement: "        return 4;",
        expected: /режим один: «Коалиция»|человек 5/,
    },
    {
        name: "Коалиция: команд две, В и Г выбрать нельзя",
        old: "        return this.coalition ? FS_RULES.COALITION_TEAMS_MAX : 2;",
        replacement: "        return 2;",
        expected: /гость выбрал команду Г/,
    },
    {
        name: "Коалиция: нужных команд всегда две",
        old: "        return this.coalition ? Math.max(FS_RULES.COALITION_TEAMS_MIN, Math.ceil(this.players.length / FS_RULES.COALITION_TEAM_SIZE)) : 2;",
        replacement: "        return 2;",
        expected: /три команды по двое/,
    },
    {
        name: "Коалиция: нечётное число мест — партия",
        old: "            if (n < FS_RULES.COALITION_TEAMS_MIN * FS_RULES.COALITION_TEAM_SIZE || n % FS_RULES.COALITION_TEAM_SIZE) {",
        replacement: "            if (n < FS_RULES.COALITION_TEAMS_MIN * FS_RULES.COALITION_TEAM_SIZE) {",
        expected: /пять мест — причина названа/,
    },
    {
        name: "Коалиция: неровные команды запускаются",
        old: "            if (!Teams.valid(picks, n, true)) {",
        replacement: "            if (false) {",
        expected: /трое в одной команде/,
    },
    {
        name: "Коалиция: неизвестный режим принимается",
        old: "            if (!['ffa', 'teams', 'coalition'].includes(msg.mode)) {",
        replacement: "            if (false) {",
        expected: /неизвестный режим/,
    },
    {
        name: "Коалиция: любая карта принимается",
        old: "            if (msg.map !== 1 && msg.map !== 2) {",
        replacement: "            if (false) {",
        expected: /неизвестная карта/,
    },
    {
        name: "Коалиция: партия начинается без признака «Коалиции»",
        old: "            coalition: this.coalition ? { map: this.map } : undefined });",
        replacement: "            coalition: undefined });",
        expected: /партия командная/,
    },
    {
        name: "Коалиция: партия всегда на первой карте",
        old: "            coalition: this.coalition ? { map: this.map } : undefined });",
        replacement: "            coalition: this.coalition ? { map: 1 } : undefined });",
        expected: /признак «Коалиции» и карта/,
    },
    {
        name: "Коалиция: стол не рассажен по командам А, Б, В, Г, А, Б, В, Г",
        old: "        if (this.teams) {\n            this.players = Teams.seatOrder(this.players.map(p => p.team), this.coalition).map(index => this.players[index]);",
        replacement: "        if (this.teams && !this.coalition) {\n            this.players = Teams.seatOrder(this.players.map(p => p.team), this.coalition).map(index => this.players[index]);",
        expected: /места по порядку|команды мест: А, Б, В, Г|партия командная/,
    },
    {
        name: "Коалиция: команды мест в партии считаются на две",
        old: "            teams: this.teams ? Teams.tableTeams(this.players.length, this.coalition) : undefined,",
        replacement: "            teams: this.teams ? Teams.tableTeams(this.players.length) : undefined,",
        expected: /партия командная/,
    },
    {
        name: "Коалиция: пятого человека в комнату не пускают",
        old: "        if (!known && room.players.length >= room.maxSeats()) {",
        replacement: "        if (!known && room.players.length >= 4) {",
        expected: /человек 5|получил место/,
    },
    {
        name: "Коалиция: девятый бот принимается",
        old: "        if (room.players.length >= room.maxSeats()) {\n            ws.send({ t: 'err', msg: room.coalition ? 'В Коалиции",
        replacement: "        if (room.players.length >= room.maxSeats() + (room.coalition ? 1 : 0)) {\n            ws.send({ t: 'err', msg: room.coalition ? 'В Коалиции",
        expected: /девятый бот/,
    },
    {
        name: "Коалиция: место без выбора садится не в самую короткую команду",
        old: "            p.team = sizes.indexOf(Math.min(...sizes));",
        replacement: "            p.team = 0;",
        expected: /игроки разошлись по командам|бот садится в самую короткую/,
    },
];

const args = process.argv.slice(2);
const filter = (args.find(arg => !arg.startsWith('--')) || '').toLowerCase();
const rows = TABLE.filter(row => row.name.toLowerCase().includes(filter));
if (args.includes('--list')) {
    for (const row of rows) console.log(row.name);
    process.exit(0);
}
if (!rows.length) {
    console.error('Не выбрана ни одна мутация.');
    process.exit(1);
}

function run() {
    const result = spawnSync(process.execPath, ['tools/fs-lan-check.mjs'], {
        cwd: ROOT, encoding: 'utf8', timeout: 60000,
    });
    return { status: result.status, error: result.error, text: (result.stdout || '') + (result.stderr || '') };
}
function clean(label) {
    const result = run();
    if (result.status !== 0 || result.error || !result.text.includes('LAN: закрытые id')) {
        console.error('  красно ' + label + '\n' + result.text);
        return false;
    }
    console.log('  зелено ' + label);
    return true;
}

console.log('  Мутации LAN: сломанная приватность и переподключение обязаны обнаруживаться');
let failures = clean('до мутаций') ? 0 : 1;
let caught = 0;
for (const row of rows) {
    const file = row.file === 'addresses' ? ADDR_FILE
        : row.file === 'diagnose' ? DIAG_FILE : FILE;
    const original = fs.readFileSync(file, 'utf8');
    const count = original.split(row.old).length - 1;
    if (count !== 1) {
        console.error('  якорь ' + row.name + ': найдено ' + count + ' раз');
        failures++;
        continue;
    }
    fs.writeFileSync(file, original.replace(row.old, row.replacement));
    let result;
    try { result = run(); } finally { fs.writeFileSync(file, original); }
    if (result.status === 1 && !result.error && result.text.includes('LAN: FAIL') && row.expected.test(result.text)) {
        caught++;
        console.log('  ловит ' + row.name);
    } else {
        failures++;
        console.error('  выжила или ошибка проверки: ' + row.name + '\n' + result.text);
    }
}
if (!clean('после мутаций')) failures++;
console.log('\n  Мутаций: ' + rows.length + ', поймано: ' + caught + ', ошибок: ' + failures);
process.exit(failures ? 1 : 0);
