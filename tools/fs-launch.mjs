// ============================================================================
//  fs-launch.mjs — the one entrance: firewall, then the game server
// ----------------------------------------------------------------------------
//  fs.bat calls this file, so a host never has to know about a second script:
//
//      node tools/fs-launch.mjs [--port=8090] [--no-open] [--diag] [--no-firewall]
//
//  What it does before the party:
//
//   1. Opens the port in Windows Firewall — the same way nemesis does, minus the
//      talk: the rule is added and the game starts. No check, no verdict, no
//      «порт закрыт/открыт» in the console. A host who wants that detail asks
//      for it with --diag; a host who wants to play just plays. Adding a rule
//      that already exists only replaces it, so this is safe to do every time.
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
import { lanAddresses, openPort, openProgram, firstFreePort } from './fs-net-address.mjs';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const C = { r: '\x1b[0m', b: '\x1b[1m', dim: '\x1b[2m', red: '\x1b[31m', grn: '\x1b[32m', ylw: '\x1b[33m', cyn: '\x1b[36m' };

const args = process.argv.slice(2);
const argPort = args.find(a => /^--port=\d+$/.test(a));
const wanted = argPort ? Number(argPort.split('=')[1]) : (Number(process.env.PORT) || 8090);
// The firewall rule must be for the port the game will ACTUALLY use, so the
// free port is chosen here, once, and the server is told not to move.
const port = await firstFreePort(wanted);
const withFirewall = !args.includes('--no-firewall');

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

// Exactly what nemesis does: add the rule, say nothing. No read-back, no
// «порт закрыт/открыт» — a correct rule was reported as missing once, and that
// line sent the host to open a port that was already open. The rule is added
// anyway (adding it twice just replaces it), the game starts, the host plays.
async function openFirewallQuietly() {
    if (!ON_WINDOWS || !withFirewall) return true;
    // Nemesis relies on Windows having allowed node.exe once: that permission
    // covers EVERY port, while a port rule dies with the port. So the program is
    // allowed (all profiles — Windows marks a home Wi-Fi «Общедоступная»), and
    // the port rule stays as a second line for older setups. Silent either way.
    await openProgram(process.execPath);
    await openPort(port);
    return true;
}

// --link: the host runs the game already and only wants the address to send the
// friends. Printing it here (instead of "copy selected text" and accidentally
// returning the localhost line) keeps their own tab in place.
if (args.includes('--link')) {
    const list = lanAddresses();
    // --link only prints addresses; the port was opened by the launch that is
    // already running, so there is nothing to report or repeat here.
    console.log('');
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
    await openFirewallQuietly();
    printAddresses();
    const server = spawn(process.execPath, [path.join(HERE, 'fs-server.mjs'), '--port=' + port, '--strict-port',
        ...(args.includes('--no-open') ? ['--no-open'] : [])], { stdio: 'inherit' });
    // The console belongs to the server from here: q+Enter stops it, Ctrl+C is
    // left alone (it is the copy shortcut), exactly as before.
    server.once('exit', code => process.exit(code || 0));
    process.on('SIGINT', () => { /* the server owns the console */ });
    // A direct termination of the launcher is different: on Windows SIGTERM
    // kills the process outright, but on Linux it is a catchable signal. If the
    // launcher just swallows it, the server keeps the inherited stdio pipes
    // open forever and whoever stopped the launcher waits for a `close` that
    // never comes (the LAN check hung here). Stop both, in that order.
    process.on('SIGTERM', () => {
        server.kill('SIGTERM');
        process.exit(0);
    });
}
