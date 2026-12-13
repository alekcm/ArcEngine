// ============================================================================
//  fs-launch.mjs — the one entrance: firewall, then the game server
// ----------------------------------------------------------------------------
//  fs.bat calls this file, so a host never has to know about a second script:
//
//      node tools/fs-launch.mjs [--port=8080] [--no-open] [--diag] [--no-firewall]
//
//  What it does before the party:
//
//   1. Windows Firewall allows Node.js only on the ports it was asked about
//      once. A game that already works on another port (Nemesis on 8090) keeps
//      its rule while Forbidden Stars on 8080 stays closed — and on the host's
//      own machine everything looks fine, because localhost goes through the
//      loopback and never reaches the firewall. So the port is checked here and
//      opened when it is missing. Opening needs administrator rights; without
//      them the launch continues and says plainly what the friends will face.
//
//   2. The server itself is started exactly as before (tools/fs-server.mjs), in
//      this same console, so q+Enter still stops it and the banner is unchanged.
//
//  --diag runs the full connection diagnosis (tools/fs-net-diagnose.mjs) instead
//  of the game — the second entrance is gone, the knowledge is not.
// ============================================================================
import { spawn } from 'node:child_process';
import path from 'node:path';
import url from 'node:url';
import { lanAddresses, ensureFirewallPort, netshOpenCommand, firstFreePort } from './fs-net-address.mjs';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const C = { r: '\x1b[0m', b: '\x1b[1m', dim: '\x1b[2m', red: '\x1b[31m', grn: '\x1b[32m', ylw: '\x1b[33m', cyn: '\x1b[36m' };

const args = process.argv.slice(2);
const argPort = args.find(a => /^--port=\d+$/.test(a));
const wanted = argPort ? Number(argPort.split('=')[1]) : (Number(process.env.PORT) || 8080);
// The firewall rule must be for the port the game will ACTUALLY use, so the
// free port is chosen here, once, and the server is told not to move.
const port = await firstFreePort(wanted);
const withFirewall = !args.includes('--no-firewall');

// Is this console already elevated? `net session` succeeds only for an
// administrator; that is also the check fs.bat itself uses before elevating.
function isAdmin() {
    if (!ON_WINDOWS) return false;
    return new Promise(resolve => {
        const child = spawn('net', ['session'], { windowsHide: true });
        child.once('error', () => resolve(false));
        child.once('close', code => resolve(code === 0));
    });
}

// A short, honest picture of the network before the game starts.
function printAddresses() {
    const list = lanAddresses();
    if (list.length) return list;
    console.log(`${C.ylw}  Не нашёл сетевого адреса: друзьям некуда подключаться.${C.r}`);
    console.log(`${C.dim}  Проверьте, что компьютер в сети (ipconfig), и что адрес получен по DHCP.${C.r}`);
    return list;
}

// The checks below are Windows-specific, but the launcher must be testable on
// any machine: FS_FORCE_WIN=1 pretends to be Windows (the LAN check uses it).
const ON_WINDOWS = process.platform === 'win32' || process.env.FS_FORCE_WIN === '1';

async function ensureFirewall() {
    if (!ON_WINDOWS || !withFirewall) return true;
    const res = await ensureFirewallPort(port, { windows: ON_WINDOWS, admin: await isAdmin() });
    if (res.state === 'open') {
        console.log(`${C.dim}  Брандмауэр: порт ${port} открыт (${res.allow[0]}).${C.r}`);
        return true;
    }
    if (res.state === 'opened') {
        console.log(`${C.grn}  Брандмауэр: порт ${port} был закрыт — открыл его для входящих (проверено).${C.r}`);
        return true;
    }
    if (res.state === 'unreadable') {
        console.log(`${C.dim}  Правила брандмауэра прочитать не удалось (${res.error}) — пропускаю.${C.r}`);
        return true;
    }
    if (res.state === 'not-windows') return true;
    // 'closed' or 'failed': the party starts, but the friends cannot join.
    console.log(`${C.ylw}  Брандмауэр: порта ${port} нет в разрешённых — друзья не зайдут.${C.r}`
        + (res.any.length ? `${C.dim} (другие игры открыли ${res.any.join(', ')} — поэтому они и работают)${C.r}` : ''));
    if (res.state === 'failed') {
        console.log(`${C.red}  Не удалось открыть порт: ${res.error}${C.r}`);
    } else {
        console.log(`${C.dim}  Открыть может только администратор. Запустите fs.bat от имени администратора${C.r}`);
        console.log(`${C.dim}  или один раз выполните в PowerShell от администратора:${C.r}`);
    }
    console.log(`    ${C.grn}${netshOpenCommand(port)}${C.r}`);
    console.log(`${C.dim}  Игра всё равно запустится: у вас по localhost всё работает, у друзей — нет.${C.r}`);
    return false;
}

// --link: the host runs the game already and only wants the address to send the
// friends. Printing it here (instead of "copy selected text" and accidentally
// returning the localhost line) keeps their own tab in place.
if (args.includes('--link')) {
    const list = lanAddresses();
    const fw = await ensureFirewallPort(port, { windows: ON_WINDOWS, admin: await isAdmin() });
    console.log('');
    if (fw.state === 'closed' || fw.state === 'failed') {
        console.log(`${C.ylw}  Брандмауэр: порт ${port} закрыт — друзья по ссылке не зайдут.${C.r}`);
        console.log(`${C.dim}  Запустите fs.bat (он попросит права и откроет порт).${C.r}`);
    } else if (fw.state === 'opened') {
        console.log(`${C.grn}  Брандмауэр: порт ${port} открыт.${C.r}`);
    }
    if (!list.length) {
        console.log(`${C.red}  Сетевого адреса нет — отправлять нечего.${C.r}`);
    } else {
        console.log(`${C.b}  Ссылка для друзей (отправьте её в чат):${C.r}`);
        for (const item of list) {
            console.log(`    ${C.grn}${C.b}http://${item.address}:${port}/${C.r} ${C.dim}(${item.iface})${C.r}`);
        }
        console.log(`${C.dim}  Откройте её у себя только для проверки: друзьям она откроет тот же общий зал.${C.r}`);
        console.log(`${C.dim}  Свой код комнаты виден в вашем окне игры — добавьте ?room=КОД, если играете не в общей.${C.r}`);
    }
    console.log('');
    process.exit(0);
} else if (args.includes('--diag')) {
    // The full diagnosis, same code the old fs-diag.bat ran.
    const child = spawn(process.execPath, [path.join(HERE, 'fs-net-diagnose.mjs'), String(port)], { stdio: 'inherit' });
    child.once('exit', code => process.exit(code || 0));
} else {
    await ensureFirewall();
    printAddresses();
    const server = spawn(process.execPath, [path.join(HERE, 'fs-server.mjs'), '--port=' + port, '--strict-port',
        ...(args.includes('--no-open') ? ['--no-open'] : [])], { stdio: 'inherit' });
    // The console belongs to the server from here: q+Enter stops it, Ctrl+C is
    // left alone (it is the copy shortcut), exactly as before.
    server.once('exit', code => process.exit(code || 0));
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { /* the server owns the console */ });
}
