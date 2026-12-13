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

// Имена адаптеров, которые ведут не в домашнюю сеть, а внутрь виртуальной
// машины или служебного коммутатора. Регистр не важен: у Windows это
// «VirtualBox Host-Only Network», «vEthernet (WSL)», «vEthernet (Default
// Switch)» и т. п.
const VIRTUAL_ADAPTER = /virtualbox|vmware|vmnet|hyper-v|vethernet|default switch|\bwsl\b|docker|loopback|tap-|tun\d|tailscale|zerotier|hamachi|bluetooth|npcap|teredo|isatap|radmin/i;

// Семейство адреса в любом виде, в каком его отдаёт Node: строка 'IPv4'
// (18.4 и новее) или число 4 (18.0–18.3).
function isIPv4(family) {
    return family === 'IPv4' || family === 4 || String(family) === '4';
}

function isIPv6(family) {
    return family === 'IPv6' || family === 6 || String(family) === '6';
}

// Насколько адрес годится для ссылки друзьям: меньше — лучше.
function addressRank(ip, iface) {
    if (VIRTUAL_ADAPTER.test(iface || '')) return 9;   // адаптер виртуальной машины
    if (ip.startsWith('192.168.')) return 0;          // домашние сети роутеров
    if (ip.startsWith('10.')) return 1;               // офисные и крупные домашние
    if (/^172\.(1[6-9]|2[0-9]|3[01])\./.test(ip)) return 2;
    if (ip.startsWith('169.254.')) return 8;          // link-local: без DHCP, редко доступен
    return 5;                                          // публичный адрес
}

// Все IPv4-адреса этого компьютера, годные для ссылки, лучший первым.
//   opts.interfaces — подмена os.networkInterfaces() для проверки;
//   opts.includeVirtual — показать и виртуальные адаптеры (диагностика).
export function lanAddresses(opts) {
    const o = opts || {};
    const ifaces = (o.interfaces || os.networkInterfaces)();
    const out = [];
    for (const [name, list] of Object.entries(ifaces || {})) {
        for (const i of list || []) {
            if (!isIPv4(i.family) || i.internal) continue;
            if (!o.includeVirtual && VIRTUAL_ADAPTER.test(name)) continue;
            out.push({ address: i.address, iface: name, rank: addressRank(i.address, name) });
        }
    }
    out.sort((a, b) => a.rank - b.rank);
    return out;
}

// Адреса IPv6 (только для подсказки: ссылки строятся по IPv4).
export function lanAddresses6(opts) {
    const o = opts || {};
    const ifaces = (o.interfaces || os.networkInterfaces)();
    const out = [];
    for (const [name, list] of Object.entries(ifaces || {})) {
        for (const i of list || []) {
            if (!isIPv6(i.family) || i.internal) continue;
            if (!o.includeVirtual && VIRTUAL_ADAPTER.test(name)) continue;
            out.push({ address: i.address, iface: name });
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
