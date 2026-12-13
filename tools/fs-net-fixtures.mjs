// ============================================================================
//  fs-net-fixtures.mjs — a made-up network, so the diagnosis can be tested
// ----------------------------------------------------------------------------
//  Only ever loaded explicitly, by the LAN check:
//
//    node --import ./tools/fs-net-fixtures.mjs tools/fs-net-diagnose.mjs 8080
//
//  It replaces os.networkInterfaces() with the machine from the bug report:
//  a home Wi-Fi adapter and a Radmin VPN one, plus a virtual machine adapter
//  that must stay hidden. Without this the report can only be checked on the
//  machine it was written on — and the bugs found there (a VPN address dropped,
//  a firewall section printed empty, the server-down case counted as several
//  problems) are exactly the kind that only show up on somebody else's box.
//
//  FS_FIXTURE_NET picks the shape: 'home+radmin' (default) or 'radmin' (a
//  machine that is reachable only through the VPN). The addresses belong to the
//  documentation ranges and nothing listens on them, so probes are meant to fail.
// ============================================================================
import http from 'node:http';
import os from 'node:os';

const defaultGet = http.get;
const defaultRequest = http.request;

const networks = {
    'home+radmin': {
        'Беспроводная сеть': [{ address: '192.168.0.122', netmask: '255.255.255.0', family: 'IPv4', mac: '02:00:00:00:00:01', internal: false }],
        'Radmin VPN': [{ address: '26.192.168.118', netmask: '255.0.0.0', family: 'IPv4', mac: '02:00:00:00:00:02', internal: false }],
        'VirtualBox Host-Only Network': [{ address: '192.168.56.1', netmask: '255.255.255.0', family: 'IPv4', mac: '02:00:00:00:00:03', internal: false }],
    },
    // Only a VPN: this machine is reachable from another home network and
    // nowhere else, so the offered link must say so instead of pretending.
    // The nastiest real shape: DHCP never answered, so the home adapter has a
    // 169.254 address and the VPN one sorts first. The firewall cross-check used
    // to take the FIRST address as its witness and blame the firewall on the
    // VPN's refusal — while the rule was open all along.
    'linklocal+radmin': {
        'Беспроводная сеть': [{ address: '169.254.0.21', netmask: '255.255.0.0', family: 'IPv4', mac: '02:00:00:00:00:01', internal: false }],
        'Radmin VPN': [{ address: '26.192.168.118', netmask: '255.0.0.0', family: 'IPv4', mac: '02:00:00:00:00:02', internal: false }],
    },
    radmin: {
        'Radmin VPN': [{ address: '26.192.168.118', netmask: '255.0.0.0', family: 'IPv4', mac: '02:00:00:00:00:02', internal: false }],
    },
};

// FS_FIXTURE_NET=current borrows the real adapter list: the check that runs on
// THIS machine then exercises whatever network it happens to have, instead of a
// made-up one that always looks the same.
const wanted = process.env.FS_FIXTURE_NET || 'home+radmin';
const chosen = wanted === 'current' ? null : (networks[wanted] || networks['home+radmin']);
if (chosen) {
    os.networkInterfaces = () => chosen;
}

// Nothing listens on the made-up addresses, so a probe of them could only ever
// fail. FS_FIXTURE_ANSWER=127.0.0.1 lets them "answer": the request is rewritten
// to that host and stays a real TCP connection to the real server. Only fixture
// addresses are rewritten — the machine's own addresses are left alone.
// A comma-separated list rewrites only those hosts, which is how the partial
// case is built: one address answers, another does not.
const answerAt = new Set((process.env.FS_FIXTURE_ANSWER || '').split(',').filter(Boolean));
if (chosen && answerAt.size) {
    const fake = new Set(Object.values(networks).flatMap(net => Object.values(net).flat().map(i => i.address)));
    const rewrite = options => (options && answerAt.has(options.host) && fake.has(options.host)
        ? { ...options, host: '127.0.0.1' } : options);
    http.get = (options, ...rest) => defaultGet(rewrite(options), ...rest);
    http.request = (options, ...rest) => defaultRequest(rewrite(options), ...rest);
}
