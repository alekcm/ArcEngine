// ============================================================================
//  fs-net-diagnose.mjs — почему друзья не подключаются (запуск у ХОЗЯИНА)
// ----------------------------------------------------------------------------
//  node tools/fs-net-diagnose.mjs            проверить запущенный сервер на :8080
//  node tools/fs-net-diagnose.mjs 9000       другой порт
//  fs-diag.bat                               то же самое двойным щелчком (Windows)
//
//  Проверка идёт С ЭТОГО компьютера и отвечает на вопрос, который иначе видно
//  только со стороны друга: какой адрес реально слушается, пускает ли сервер
//  WebSocket, доходит ли до него запрос по сетевому адресу (а не только по
//  localhost) и не режет ли соединение брандмауэр.
//
//  Важно понимать, чего этот инструмент НЕ делает: он не проверяет сеть друга.
//  Если у вас всё зелёное, а у друга не открывается — проблема между машинами:
//  разные сети (гостевая Wi-Fi, мобильный интернет), изоляция клиентов на
//  роутере, VPN или брандмауэр.
// ============================================================================
import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';
import * as childProcess from 'node:child_process';
import { lanAddresses, pickInvite, portMatches, PORT_LINE } from './fs-net-address.mjs';

const port = Number(process.argv[2]) || 8080;
// Windows-only branches, but testable anywhere: FS_FORCE_WIN=1 pretends to be
// Windows so the LAN check can exercise the netsh parsing without Windows.
const ON_WINDOWS = process.platform === 'win32' || process.env.FS_FORCE_WIN === '1';
const C = { r: '\x1b[0m', b: '\x1b[1m', dim: '\x1b[2m', red: '\x1b[31m', grn: '\x1b[32m', ylw: '\x1b[33m', cyn: '\x1b[36m' };
let problems = 0;

const ok = (text, detail) => console.log(`  ${C.grn}ok  ${C.r}${text}${detail ? '  ' + C.dim + detail + C.r : ''}`);
const bad = (text, hint) => { problems++; console.log(`  ${C.red}FAIL${C.r} ${text}${hint ? '\n       ' + C.ylw + hint + C.r : ''}`); };
const note = (text, hint) => console.log(`  ${C.ylw}!!  ${C.r}${text}${hint ? '\n       ' + C.dim + hint + C.r : ''}`);
const head = text => console.log('\n' + C.b + '  ' + text + C.r);

// The one command that really opens the port — quoted once and reused.
function firewallHint() {
    return 'Открыть порт: запустите fs-open-port.bat от имени администратора (или в PowerShell от администратора: '
        + netshCommand() + ').';
}
function netshCommand() {
    return `netsh advfirewall firewall add rule name="FS LAN ${port}" dir=in action=allow protocol=TCP localport=${port} profile=private`;
}

// Which inbound rules open this TCP port? netsh prints rules in the local
// language, so ports are matched by number and the action by either word.
function firewallRules(wantedPort) {
    return new Promise(resolve => {
        const child = childProcess.spawn('netsh', ['advfirewall', 'firewall', 'show', 'rule', 'dir=in'], { windowsHide: true });
        let out = '', err = '';
        child.stdout.on('data', d => { out += d.toString(); });
        child.stderr.on('data', d => { err += d.toString(); });
        child.once('error', error => resolve({ error: error.message, allow: [], any: [] }));
        child.once('close', () => {
            if (err.trim()) return resolve({ error: err.trim().split('\n')[0], allow: [], any: [] });
            const allow = [], other = [];
            for (const block of out.split(/\n\s*\n/)) {
                if (!/\bTCP\b/i.test(block)) continue;
                if (!/(allow|разреш)/i.test(block)) continue;
                const ports = [...block.matchAll(PORT_LINE)]
                    .flatMap(m => m[1].split(',').map(x => x.trim())).filter(Boolean);
                if (!ports.length) continue;
                if (ports.some(spec => portMatches(spec, wantedPort))) {
                    const name = /(?:rule name|имя правила)\s*:\s*([^\n]+)/i.exec(block);
                    allow.push(name ? name[1].trim().slice(0, 60) : 'правило на порт ' + wantedPort);
                } else other.push(...ports);
            }
            resolve({ allow: [...new Set(allow)], any: [...new Set(other)].slice(0, 6) });
        });
    });
}


// A plain GET to a given host — the same request a friend's browser makes first.
function get(host, path = '/', timeout = 3000) {
    return new Promise(resolve => {
        const req = http.get({ host, port, path, timeout }, res => {
            let body = '';
            res.setEncoding('utf8');
            res.on('data', chunk => { if (body.length < 200000) body += chunk; });
            res.on('end', () => resolve({
                ok: true, status: res.statusCode, body, headers: res.headers,
                // Our own address reached through the loopback: the request never
                // touched the network and never met the firewall. Any claim about
                // "the network address works" must be qualified by this flag.
                loopback: !req.socket.remoteAddress || req.socket.remoteAddress === req.socket.localAddress,
            }));
        });
        req.on('timeout', () => { req.destroy(); resolve({ ok: false, error: 'таймаут ' + timeout + ' мс' }); });
        req.on('error', error => resolve({ ok: false, code: error.code, error: error.message }));
    });
}

// A WebSocket upgrade: the server must answer 101, otherwise the lobby cannot
// even say hello (this is where "connected but nothing happens" comes from).
function upgrade(host, timeout = 3000) {
    return new Promise(resolve => {
        const key = crypto.randomBytes(16).toString('base64');
        const req = http.request({
            host, port, path: '/ws', timeout,
            headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': key },
        });
        req.once('upgrade', (res, socket) => {
            const expected = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
            const good = res.headers['sec-websocket-accept'] === expected;
            socket.destroy();
            resolve({ ok: good, status: 101, error: good ? '' : 'неверный Sec-WebSocket-Accept' });
        });
        req.once('response', res => { res.resume(); resolve({ ok: false, status: res.statusCode, error: 'HTTP ' + res.statusCode }); });
        req.once('timeout', () => { req.destroy(); resolve({ ok: false, error: 'таймаут ' + timeout + ' мс' }); });
        req.once('error', error => resolve({ ok: false, code: error.code, error: error.message }));
        req.end();
    });
}

// Is anybody listening on the port at all (any interface)?
function listening() {
    return new Promise(resolve => {
        const socket = net.connect({ host: '127.0.0.1', port });
        socket.setTimeout(2000);
        socket.once('connect', () => { socket.destroy(); resolve(true); });
        socket.once('timeout', () => { socket.destroy(); resolve(false); });
        socket.once('error', () => resolve(false));
    });
}

console.log(`\n${C.cyn}${C.b}  Forbidden Stars${C.r} ${C.dim}— проверка подключения по сети (порт ${port})${C.r}`);
console.log(`${C.dim}  ${'-'.repeat(56)}${C.r}`);

// 1. The server process and the page itself.
head('сервер и страница');
const isUp = await listening();
if (!isUp) {
    bad(`на порту ${port} никто не слушает`, 'Запущен ли сервер? Запустите fs.bat в этом же окне и повторите проверку.');
} else {
    ok(`порт ${port} слушается`);
    const local = await get('127.0.0.1');
    if (!local.ok) bad('страница не открывается по localhost 127.0.0.1', local.error);
    else if (local.status !== 200) bad('localhost ответил HTTP ' + local.status);
    else {
        ok('страница открывается по localhost', 'HTTP 200');
        const room = /<meta name="fs-default-room" content="([A-Z0-9]{4})">/.exec(local.body);
        ok('сервер отдаёт страницу игры', room ? 'комната по умолчанию ' + room[1] : 'код комнаты не найден');
        if (!room) note('страница без кода комнаты', 'Возможно, на порту висит другой сервер (не fs-server.mjs).');
    }
    const ws = await upgrade('127.0.0.1');
    if (!ws.ok) bad('WebSocket не поднимается по localhost', ws.error + ' — лобби не сможет подключиться даже у вас.');
    else ok('WebSocket поднимается по localhost', 'HTTP 101');
}

// 2. The addresses friends would actually use.
head('сетевые адреса для друзей');
const addresses = lanAddresses();
// Only an address that actually answered is a link worth sending: printing a
// link to a closed port is exactly the "looks fine but nobody can join" state.
const reachable = [];
// Set only if some non-loopback address answered — see the firewall section.
// Until then this report cannot claim that friends get in.
let provedRemote = false;
if (!addresses.length) {
    bad('нет ни одного сетевого адреса', 'Компьютер не в сети или не получил адрес (ipconfig / ifconfig). Друзьям некуда подключаться.');
} else if (!isUp) {
    // Nothing is listening, so every address would fail for the same reason the
    // first line already states. Probing here would add three red lines that say
    // "the server is not started" in a different wording — and blame the network.
    for (const item of addresses) {
        const kindText = item.kind === 'vpn' ? ' (VPN: только для тех, кто в ней же)' : '';
        console.log(`  ${C.dim}  • ${item.address}${C.r} ${C.dim}· ${item.iface}${kindText}${C.r}`);
    }
    note('адреса, которые получат друзья, — выше; отвечает ли по ним сервер, станет видно после запуска');
} else {
    for (const item of addresses) {
        const ip = item.address;
        const via = await get(ip);
        const kindText = item.kind === 'vpn' ? ' · VPN-сеть: друг должен быть в ней же' : '';
        if (!via.ok) {
            bad(`по сетевому адресу ${ip} сервер не отвечает`, (via.error || via.code) + ' · адаптер: ' + item.iface + kindText);
        } else {
            ok(`адрес ${ip} отвечает`, 'HTTP ' + via.status + ' · адаптер: ' + item.iface + kindText);
            reachable.push(ip);
            // Our own address answers through the loopback, bypassing the
            // firewall. A private (RFC1918) address is ours beyond doubt; only a
            // carrier-grade/VPN one could, in theory, be forwarded by the system.
            if (!via.loopback && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(item.address)) {
                provedRemote = true;
            }
        }
    }
    // Which address to send: a home-network one first. A VPN address only works
    // for somebody already in that VPN — say it, do not pretend otherwise.
    const { best, vpnOnly } = pickInvite(addresses, reachable);
    // Transparency: an address that is filtered out can still be the RIGHT one
    // (a second router, a phone hotspot named oddly). Say what was skipped, with
    // the exact way to test it, instead of silently hiding it.
    const all = lanAddresses({ includeVirtual: true }).map(i => i.address);
    const skipped = all.filter(a => !addresses.some(i => i.address === a));
    if (skipped.length) {
        note('не предлагаю друзьям адреса: ' + skipped.join(', '),
            'Это адаптеры виртуальных машин или без DHCP — обычно они недоступны другим. '
            + 'Если это ваша настоящая сеть, проверьте вручную: откройте у друга http://' + skipped[0] + ':' + port + '/');
    }
    if (best) console.log(`\n  ${C.dim}ссылка для друзей: ${C.r}${C.grn}http://${best.address}:${port}/${C.r}`
        + (best.kind === 'vpn' ? `  ${C.ylw}только для тех, кто в этой VPN${C.r}` : ''));
    // Only say "no link" when there really is none: with a link printed above
    // this line would contradict the screen the host is looking at.
    if (!best && isUp) {
        note('ссылки для друзей нет: ни один сетевой адрес не принял подключение',
            'Ссылку отправлять некуда, пока не исправлено то, что выше (обычно брандмауэр).');
    } else if (best && best.kind === 'vpn') {
        note('кроме VPN-адреса предложить нечего',
            'Друзья должны войти в ту же VPN (Radmin/Hamachi/Tailscale) — иначе этот адрес им недоступен.');
    } else if (best && best.kind === 'lan' && vpnOnly.length) {
        note('есть и адрес VPN: ' + vpnOnly.join(', '),
            'Друзьям из другой домашней сети отправляйте его — но сначала все должны войти в ту же VPN (Radmin/Hamachi/Tailscale).');
    }
}

// 3. The firewall. A request from this machine to its OWN address proves
//    nothing here (see the note at the top of the file): Windows routes it
//    through the loopback and never shows it to the firewall. So on Windows the
//    REAL rules are read: the only thing that lets a friend in is a rule that
//    opens this TCP port for inbound connections.
head('брандмауэр');
let refused = '';
// The rules are worth reading even when the server is not running: that is
// exactly when the host looks at this report. The connectivity test is skipped
// then (nothing to connect to), the rule itself is not.
if (addresses.length) {
    if (isUp) {
        const local = await get('127.0.0.1');
        // A VPN address that is not in use, or a 169.254 one, refuses the
        // connection for its own reasons — that is not evidence about the
        // firewall, and blaming it sent the host to open a port already open.
        // Only a home-network address can be the witness here.
        const witness = addresses.find(a => a.kind === 'lan' && !a.address.startsWith('169.254.'));
        const remote = witness ? await get(witness.address) : { ok: false, skipped: true };
        if (!witness) {
            note('входящее соединение не на чем проверить',
                'Нет домашнего сетевого адреса — только VPN или 169.254.x.x. Судите по правилу ниже.');
        } else if (local.ok && !remote.ok) {
            // Kept aside: if a rule for this port exists, the refusal is the
            // VPN/link-local adapter talking, not the firewall.
            refused = witness.address;
        } else if (remote.ok && !remote.loopback) {
            note('адрес ' + witness.address + ' отвечает не через петлю',
                'Это уже похоже на настоящее входящее соединение — проверьте у друга.');
        }
    } else {
        note('сервер не запущен — проверяю только правила брандмауэра',
            'Запустите fs.bat, чтобы проверить и само подключение.');
    }
    if (ON_WINDOWS) {
        const rules = await firewallRules(port);
        if (rules.error) note('не удалось прочитать правила брандмауэра', rules.error);
        else if (rules.allow.length) {
            ok('есть правило, открывающее порт ' + port, rules.allow.join('; '));
            if (refused) {
                // The rule is there, so do not send the host to open it again.
                note('адрес ' + refused + ' не принял подключение, хотя порт открыт',
                    'Так бывает, когда этот адрес ведёт в VPN, к которой сейчас никто не подключён, '
                    + 'или сеть не выдала адрес. Порт трогать не нужно.');
            }
        }
        else bad('нет правила, открывающего порт ' + port + ' для входящих',
            'По умолчанию Windows блокирует входящие, и друг не достучится, хотя у вас всё открывается.'
            + ' ' + firewallHint() + (rules.any.length ? ' (открыты другие порты: ' + rules.any.join(', ') + ')' : ''));
    } else {
        note('брандмауэр этой системы не проверяется', 'На Linux/macOS посмотрите правила файрвола вручную.');
    }
    if (addresses[0].address.startsWith('169.254.')) {
        note('адрес 169.254.x.x — DHCP не ответил', 'Компьютер в сети, но адреса нет. Друзьям такой адрес не подходит: переподключите Wi-Fi/кабель.');
    }
}

// 4. What this check cannot see.
head('если у вас всё зелёное, а у друга не открывается');
console.log(`  ${C.dim}  • друг в другой сети: гостевая Wi-Fi, мобильный интернет, другой роутер —${C.r}`);
console.log(`  ${C.dim}    адрес 192.168.x.x работает только внутри вашей домашней сети;${C.r}`);
console.log(`  ${C.dim}  • на роутере включена изоляция клиентов (AP isolation / «гостевая сеть»);${C.r}`);
console.log(`  ${C.dim}  • у кого-то из вас включён VPN — он уводит трафик мимо домашней сети;${C.r}`);
console.log(`  ${C.dim}  • сеть Windows помечена как «Общедоступная» — правило для «частной» не действует;${C.r}`);
console.log(`  ${C.dim}  • ссылку открыли со старой вкладки: обновите страницу (Ctrl+F5).${C.r}`);

// The server being down is one problem, not five. Say what it is and what to
// do, instead of pointing at the firewall for something the host can fix by
// starting the game. Real firewall problems are still listed above.
let summary;
if (!isUp && problems === 1) {
    summary = C.ylw + C.b + '  Сервер не запущен — это единственная находка.'
        + C.r + '\n' + `${C.dim}  Запустите fs.bat и повторите: fs.bat --diag${C.r}`;
} else if (!isUp) {
    summary = C.red + C.b + `  Проблем: ${problems}, одна из них — сервер не запущен. Смотрите FAIL выше.` + C.r;
} else if (problems) {
    summary = C.red + C.b + `  Проблем: ${problems}. Смотрите FAIL выше.` + C.r;
} else if (provedRemote) {
    summary = C.grn + C.b + '  Этот компьютер к игре готов: сервер отвечает по сетевому адресу.' + C.r;
} else {
    // Asking our own address from our own machine never tests the firewall,
    // so a green run here is NOT "friends can join". Say only what is known.
    summary = C.grn + C.b + '  Сервер запущен и правило брандмауэра на месте.' + C.r + '\n'
        + `${C.dim}  Проверить по-настоящему может только другой компьютер: отправьте другу ссылку выше.${C.r}`;
}
console.log('\n' + summary + '\n');
process.exitCode = problems ? 1 : 0;
