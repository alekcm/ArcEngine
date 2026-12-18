// The browser is served by tools/server.mjs and by nothing else: it hands out /client/, /shared/
// and /libs/ and answers everything else with 403. So every path the client asks for has to live
// under one of those three roots — a stray '/assets/...' is not a warning, it is a black hole that
// Babylon fills with its red-and-black error texture. This test is that gate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const WITHER = path.resolve(HERE, '..');
const REPO = path.resolve(WITHER, '..');
const CLIENT = path.join(WITHER, 'client');

/** Exactly the roots server.mjs serves, and the prefix each one is mounted on. */
const ROOTS = [
    ['/client/', CLIENT],
    ['/shared/', path.join(WITHER, 'shared')],
    ['/libs/', path.join(REPO, 'libs')],
];

const clientFiles = fs.readdirSync(CLIENT).filter(f => /\.(m?js|css)$/.test(f));

/** Every path-looking string literal in the client, with the file it came from. */
function refs() {
    const out = [];
    for (const name of clientFiles) {
        // Comments talk about paths too ('/assets/…' in a note is not a request); drop them first.
        const text = fs.readFileSync(path.join(CLIENT, name), 'utf8')
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
        const seen = new Set();
        for (const m of text.matchAll(/['"`]([^'"`\n]+)['"`]/g)) {
            const s = m[1];
            if (s.includes('${') || seen.has(s)) continue;
            // only things that look like a path to a served file or a served directory
            if (!/(^|\/)(assets|art|fonts)\//.test(s) && !/^\/(client|shared|libs)\//.test(s)) continue;
            seen.add(s);
            out.push({ name, ref: s });
        }
        // CSS points at its own files with url('…')
        for (const m of text.matchAll(/url\('([^']+)'\)/g)) {
            if (!m[1].includes('${') && !out.some(o => o.name === name && o.ref === m[1])) out.push({ name, ref: m[1] });
        }
    }
    return out;
}

test('every path the client asks for is served by the LAN server', () => {
    const all = refs();
    assert.ok(all.length >= 3, 'the client is expected to reference its own assets');
    const bad = [];
    for (const { name, ref } of all) {
        if (ref.startsWith('/')) {
            // Absolute: the page lives at /client/, so only the three mounted roots exist.
            const root = ROOTS.find(([prefix]) => ref.startsWith(prefix));
            if (!root) { bad.push(`${name}: '${ref}' — the server answers only /client/, /shared/ and /libs/`); continue; }
            const file = path.join(root[1], ref.slice(root[0].length));
            if (!fs.existsSync(file)) bad.push(`${name}: '${ref}' — no such file (${path.relative(REPO, file)})`);
            continue;
        }
        // Relative: resolved against the page, which is /client/index.html.
        const file = path.join(CLIENT, ref);
        const dir = ref.endsWith('/');
        if (!fs.existsSync(file)) bad.push(`${name}: '${ref}' — ${dir ? 'no such directory' : 'no such file'} in client/`);
    }
    assert.deepEqual(bad, [], 'unreachable client assets:\n  ' + bad.join('\n  '));
});

test('the board scan is a page-relative path, not a request to the repository root', () => {
    // The one texture the whole 3D board hangs on. Its failure is silent and spectacular (Babylon
    // draws a red-and-black checker across the map), so it is pinned down explicitly.
    const relief = fs.readFileSync(path.join(CLIENT, 'relief.js'), 'utf8');
    const m = /const SCAN_URL = '([^']+)'/.exec(relief);
    assert.ok(m, 'relief.js still declares SCAN_URL');
    assert.ok(!m[1].startsWith('/'), `SCAN_URL '${m[1]}' must be relative to the page (/client/)`);
    const file = path.join(CLIENT, m[1]);
    assert.ok(fs.existsSync(file), `SCAN_URL '${m[1]}' must exist in client/`);
    assert.ok(fs.statSync(file).size > 100000, 'the board scan looks truncated');
});
