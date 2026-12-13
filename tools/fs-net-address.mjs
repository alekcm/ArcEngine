// ============================================================================
//  fs-net-address.mjs — какие адреса этого компьютера годятся для друзей
// ----------------------------------------------------------------------------
//  Сервер локальной сети печатает ссылку-приглашение, и хозяин отправляет её
//  друзьям. Значит, адрес в ссылке обязан быть тем, до которого друзья реально
//  дотянутся. Здесь — единственное место, которое решает, какие адреса вообще
//  показывать и в каком порядке: печать в консоли (tools/fs-server.mjs),
//  ссылки в лобби (invites) и проверка (tools/fs-lan-check.mjs) читают один и
//  тот же список.
//
//  Две ловушки, каждая ломала подключение по-своему:
//
//  1. os.networkInterfaces() отдаёт семейство адреса по-разному:
//     Node 18.0–18.3 — число 4, начиная с 18.4 — строку 'IPv4'
//     (nodejs/node#43054). Строгое сравнение с 'IPv4' на Node 18.0–18.3
//     отбрасывало ВСЕ адреса: сервер поднимался, печатал только localhost и
//     молча не показывал друзьям ни одной ссылки — подключиться некуда.
//     Поэтому семейство сравнивается с учётом обоих видов.
//
//  2. Кроме настоящего сетевого адаптера Windows заводит служебные:
//     VirtualBox Host-Only (192.168.56.x), vEthernet (WSL, 172.x),
//     Hyper-V Default Switch. Раньше приоритет был по диапазону (192.168.*
//     первым), и ссылка вела на host-only сеть виртуальной машины — друг
//     получал адрес, которого в его сети нет. Поэтому адаптеры виртуальных
//     машин, петля и прочие нерабочие адреса уходят в конец.
// ============================================================================
import os from 'node:os';
import net from 'node:net';

// Адаптеры, ведущие внутрь виртуальной машины или служебного коммутатора:
// друзьям такой адрес не подходит никогда. Регистр не важен.
const VIRTUAL_ADAPTER = /virtualbox|vmware|vmnet|hyper-v|vethernet|default switch|\bwsl\b|docker|loopback|bridge\d|bluetooth|npcap|teredo|isatap/i;

// Оверлеи для игры через интернет: Radmin VPN (26.x), Tailscale
// (100.64–127.x), Hamachi, ZeroTier, WireGuard. Их адреса РАБОТАЮТ — но только
// для того, кто уже в той же частной сети, поэтому они показываются с
// пометкой, а не выбрасываются. Молча выбросить Radmin значило убрать
// единственный путь между разными домашними сетями.
const VPN_ADAPTER = /radmin|tailscale|hamachi|zerotier|wireguard|openvpn|\bvpn\b/i;
const VPN_RANGE = /^(26\.|25\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;

// Семейство адреса в любом виде, в каком его отдаёт Node: строка 'IPv4'
// (18.4 и новее) или число 4 (18.0–18.3).
function isIPv4(family) {
    return family === 'IPv4' || family === 4 || String(family) === '4';
}

function isIPv6(family) {
    return family === 'IPv6' || family === 6 || String(family) === '6';
}

// Что это за адрес: 'lan' (домашняя сеть), 'vpn' (оверлей, в котором друг тоже
// должен быть) или 'vm' (виртуальная машина — не показываем).
export function addressKind(iface, ip) {
    if (VIRTUAL_ADAPTER.test(iface || '')) return 'vm';
    if (VPN_ADAPTER.test(iface || '') || VPN_RANGE.test(ip)) return 'vpn';
    return 'lan';
}

// Насколько адрес годится для ссылки друзьям: меньше — лучше.
function addressRank(ip, iface) {
    const kind = addressKind(iface, ip);
    if (kind === 'vm') return 9;                      // адаптер виртуальной машины
    if (kind === 'vpn') return 3;                     // только внутри той же сети
    if (ip.startsWith('192.168.')) return 0;          // домашние сети роутеров
    if (ip.startsWith('10.')) return 1;               // офисные и крупные домашние
    if (/^172\.(1[6-9]|2[0-9]|3[01])\./.test(ip)) return 2;
    if (ip.startsWith('169.254.')) return 8;          // link-local: без DHCP, редко доступен
    return 5;                                          // публичный адрес
}

// Все IPv4-адреса этого компьютера, годные для ссылки, лучший первым.
//   opts.interfaces — подмена os.networkInterfaces() для проверки;
//   opts.includeVirtual — показать и виртуальные адаптеры (диагностика).
// Which address to hand out, given what actually answered. A home-network one
// always wins: it is the shortest path between two machines in the same flat.
// A VPN address is offered only as the fallback, and the report labels it — the
// friend must be in the same VPN, which is not something to discover afterwards.
// Pure, so the choice is tested without a network.
export function pickInvite(addresses, reachable) {
    const up = new Set(reachable || []);
    const best = (addresses || []).find(i => i.kind === 'lan' && up.has(i.address))
        || (addresses || []).find(i => up.has(i.address));
    const vpnOnly = (addresses || []).filter(i => i.kind === 'vpn').map(i => i.address);
    return { best: best || null, vpnOnly };
}
export function lanAddresses(opts) {
    const o = opts || {};
    const ifaces = (o.interfaces || os.networkInterfaces)();
    const out = [];
    for (const [name, list] of Object.entries(ifaces || {})) {
        for (const i of list || []) {
            if (!isIPv4(i.family) || i.internal) continue;
            const kind = addressKind(name, i.address);
            if (!o.includeVirtual && kind === 'vm') continue;
            out.push({ address: i.address, iface: name, kind, rank: addressRank(i.address, name) });
        }
    }
    // The same address on several adapters (a VPN tunnelling over Wi-Fi) is one
    // address for friends: the best label wins, otherwise the report prints it
    // twice and offers a VPN link that is really the home-network one.
    const byIp = new Map();
    for (const item of out) {
        const seen = byIp.get(item.address);
        if (!seen) { byIp.set(item.address, item); continue; }
        const iface = seen.iface.includes(item.iface) ? seen.iface : seen.iface + ' / ' + item.iface;
        // Same address seen on two adapters (a VPN tunnelling over Wi-Fi): keep
        // the better rank AND the better kind together. Mixing them would label
        // a link "только для тех, кто в этой VPN" while printing the Wi-Fi one.
        const keep = item.rank < seen.rank ? item : seen;
        const kind = seen.kind === 'lan' || item.kind === 'lan' ? 'lan' : keep.kind;
        byIp.set(item.address, { ...keep, kind, iface });
    }
    return [...byIp.values()].sort((a, b) => a.rank - b.rank);
}

// Адреса IPv6 (только для подсказки: ссылки строятся по IPv4).
export function lanAddresses6(opts) {
    const o = opts || {};
    const ifaces = (o.interfaces || os.networkInterfaces)();
    const out = [];
    for (const [name, list] of Object.entries(ifaces || {})) {
        for (const i of list || []) {
            if (!isIPv6(i.family) || i.internal) continue;
            if (!o.includeVirtual && addressKind(name, i.address) === 'vm') continue;
            out.push({ address: i.address, iface: name, kind: addressKind(name, i.address) });
        }
    }
    return out;
}

// Ссылка-приглашение в комнату на один адрес.
export function inviteLink(ip, port, room) {
    return 'http://' + ip + ':' + port + '/?room=' + room;
}

// --- the firewall rule parser ------------------------------------------------
// A line like "LocalPort:  8080" / "Локальный порт:  8080" / "Порт: 80,443".
// netsh prints rules in the local language, so the label is matched in both and
// the digits are read after the colon. Lives here because the diagnosis tool and
// the LAN check must agree on what "the port is open" means.
export const PORT_LINE = /^[ \t]*[^:\n]*(?:localport|локальный порт|порт)[^:\n]*:[ \t]*([0-9][0-9,\- ]*)/gim;

// Does one netsh port spec ("8080", "80,443", "8000-8100") cover the port?
export function portMatches(spec, wanted) {
    const s = String(spec).trim();
    if (/^\d+$/.test(s)) return Number(s) === wanted;
    const range = /^(\d+)-(\d+)$/.exec(s);
    return !!range && wanted >= Number(range[1]) && wanted <= Number(range[2]);
}

// --- the firewall rules ------------------------------------------------------
// netsh prints rules in the local language, so the blocks are matched by the
// technology (TCP), the action (allow/разрешить) and the port numbers, never by
// field order. Shared by the diagnosis tool and by the launcher (fs.bat asks
// this module whether the port is actually open before the friends arrive).
import { spawn } from 'node:child_process';

export function netshOpenCommand(port) {
    return `netsh advfirewall firewall add rule name="FS LAN ${port}" dir=in action=allow protocol=TCP localport=${port} profile=private`;
}

// { allow: [rule names], any: [other ports opened], error }: does an inbound
// rule open `port`? An empty `allow` is the answer that mattered in the bug
// report: Nemesis on 8090 had a rule, Forbidden Stars on 8080 never did.
export function firewallRules(port) {
    return new Promise(resolve => {
        let child;
        try {
            child = spawn('netsh', ['advfirewall', 'firewall', 'show', 'rule', 'dir=in'], { windowsHide: true });
        } catch (error) { return resolve({ error: error.message, allow: [], any: [] }); }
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
                if (ports.some(spec => portMatches(spec, port))) {
                    const name = /(?:rule name|имя правила)\s*:\s*([^\n]+)/i.exec(block);
                    allow.push(name ? name[1].trim().slice(0, 60) : 'правило на порт ' + port);
                } else other.push(...ports);
            }
            resolve({ allow: [...new Set(allow)], any: [...new Set(other)].slice(0, 6) });
        });
    });
}

// The firewall group the launcher's rule lives in — one toggle for both profiles
// (a Wi-Fi network Windows marks as public would otherwise still block).
export const FIREWALL_GROUP = 'Forbidden Stars (ArcEngine)';

// Add the inbound rules. This is a no-op on other platforms.
// The rule name contains spaces, so it must be one quoted argument: passing it
// as `name=` + separate words makes Windows create a rule literally named "FS".
export function openPort(port) {
    return runNetsh([
        ['advfirewall', 'firewall', 'add', 'rule', `name=FS LAN ${port}`, 'dir=in', 'action=allow',
            'protocol=TCP', `localport=${port}`, 'profile=private'],
        ['advfirewall', 'firewall', 'add', 'rule', `name=FS LAN ${port} (all profiles)`, 'dir=in',
            'action=allow', 'protocol=TCP', `localport=${port}`, 'profile=domain,private,public'],
    ]);
}

export function closePort(port) {
    return runNetsh([
        ['advfirewall', 'firewall', 'delete', 'rule', `name=FS LAN ${port}`],
        ['advfirewall', 'firewall', 'delete', 'rule', `name=FS LAN ${port} (all profiles)`],
    ]);
}

function runNetsh(argsList) {
    return new Promise(resolve => {
        let index = 0;
        const next = () => {
            if (index >= argsList.length) return resolve({ ok: true });
            const args = argsList[index++];
            let child;
            try { child = spawn('netsh', args, { windowsHide: true }); }
            catch (error) { return resolve({ ok: false, error: error.message }); }
            let err = '';
            child.stderr.on('data', d => { err += d.toString(); });
            child.once('error', error => resolve({ ok: false, error: error.message }));
            child.once('close', code => {
                // Deleting a rule that does not exist is not a failure.
                if (code === 0 || /не найден|not found|No rules/i.test(err)) { next(); return; }
                resolve({ ok: false, error: err.trim().split('\n').pop() || ('код ' + code) });
            });
        };
        next();
    });
}

// The whole decision fs.bat needs before the friends arrive, as data:
//   { state: 'not-windows' | 'unreadable' | 'open' | 'opened' | 'closed' | 'failed',
//     allow: [...], any: [...], error }
// The launcher only prints this; the LAN check calls it with a fake netsh, so the
// rule that "Nemesis works but Forbidden Stars does not" is pinned by a test.
export async function ensureFirewallPort(port, opts) {
    const o = opts || {};
    if (!o.windows) return { state: 'not-windows', allow: [], any: [] };
    const rules = await firewallRules(port);
    if (rules.error) return { state: 'unreadable', allow: [], any: [], error: rules.error };
    if (rules.allow.length) return { state: 'open', allow: rules.allow, any: rules.any };
    if (!o.admin) return { state: 'closed', allow: [], any: rules.any };
    const res = await openPort(port);
    if (!res.ok) return { state: 'failed', allow: [], any: rules.any, error: res.error };
    // Trust, but verify: netsh can accept the command and still not have the
    // rule (a policy, a read-only store). The next launch would happily report
    // "opened" again while friends still cannot connect.
    const after = await firewallRules(port);
    if (!after.error && !after.allow.length) {
        return { state: 'failed', allow: [], any: rules.any, error: 'правило не появилось после добавления' };
    }
    return { state: 'opened', allow: [], any: rules.any };
}

// The first free port from `start` up: does anybody accept a connection there?
// Note what this does NOT catch: on Windows a port already listening on 0.0.0.0
// can still be bound again, so a "free" answer is a hint, not a promise — the
// server is started with --strict-port and reports a real collision instead of
// quietly moving the game to a port whose firewall rule nobody opened.
export function probePort(port, host = '127.0.0.1') {
    return new Promise(resolve => {
        const socket = net.connect({ host, port });
        const done = free => { socket.destroy(); resolve(free); };
        socket.setTimeout(600);
        socket.once('connect', () => done(false));
        socket.once('timeout', () => done(true));
        socket.once('error', error => done(error.code === 'ECONNREFUSED'));
    });
}

export async function firstFreePort(start, tries = 20) {
    for (let i = 0; i < tries; i++) if (await probePort(start + i)) return start + i;
    return start;
}

// ---------------------------------------------------------------------------
//  The rule that actually keeps working: allow the PROGRAM, not a port.
// ---------------------------------------------------------------------------
//  This is what nemesis relies on. Windows asks once, «Разрешить Node.js
//  обмениваться данными…», and from then on every port that node.exe listens on
//  is reachable — 8090, 8080, anything. A port rule only covers the one port it
//  was written for, and after the launcher moves to a free port the old rule is
//  worthless. So the launcher allows node.exe itself, on every network profile
//  (Windows often marks a home Wi-Fi as «Общедоступная»).
export function netshProgramCommand(programPath, profile) {
    return `netsh advfirewall firewall add rule name="FS LAN node" dir=in action=allow `
        + `program="${programPath}" profile=${profile || 'domain,private,public'} enable=yes`;
}
export function openProgram(programPath) {
    return runNetsh([
        ['advfirewall', 'firewall', 'add', 'rule', 'name=FS LAN node', 'dir=in', 'action=allow',
            `program=${programPath}`, 'profile=domain,private,public', 'enable=yes'],
    ]);
}
