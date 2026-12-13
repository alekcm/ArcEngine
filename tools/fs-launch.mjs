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
import { lanAddresses, ensureFirewallPort, netshOpenCommand } from './fs-net-address.mjs';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const C = { r: '\x1b[0m', b: '\x1b[1m', dim: '\x1b[2m', red: '\x1b[31m', grn: '\x1b[32m', ylw: '\x1b[33m', cyn: '\x1b[36m' };

const args = process.argv.slice(2);
const argPort = args.find(a => /^--port=\d+$/.test(a));
const port = argPort ? Number(argPort.split('=')[1]) : (Number(process.env.PORT) || 8080);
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
        console.log(`${C.grn}  Брандмауэр: порт ${port} был закрыт — открыл его для входящих.${C.r}`);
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

if (args.includes('--diag')) {
    // The full diagnosis, same code the old fs-diag.bat ran.
    const child = spawn(process.execPath, [path.join(HERE, 'fs-net-diagnose.mjs'), String(port)], { stdio: 'inherit' });
    child.once('exit', code => process.exit(code || 0));
} else {
    await ensureFirewall();
    const addresses = printAddresses();
    if (addresses.length) {
        console.log(`${C.dim}  Ссылка для друзей появится ниже, после запуска сервера:${C.r}`
            + ` ${C.grn}${C.dim}http://${addresses[0].address}:${port}/${C.r}`);
    }
    const server = spawn(process.execPath, [path.join(HERE, 'fs-server.mjs'), '--port=' + port,
        ...(args.includes('--no-open') ? ['--no-open'] : [])], { stdio: 'inherit' });
    // The console belongs to the server from here: q+Enter stops it, Ctrl+C is
    // left alone (it is the copy shortcut), exactly as before.
    server.once('exit', code => process.exit(code || 0));
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { /* the server owns the console */ });
}
