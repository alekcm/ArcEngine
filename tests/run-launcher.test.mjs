import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { test } from 'node:test';
import { ROOT } from './browser-scripts.mjs';

// A port nobody may listen on (1..1023 on Linux/macOS as a plain user, and as
// an administrator on Windows) reproduces the EACCES a Windows user sees when
// Hyper-V has excluded the port range: the server must step forward, not die.
function refusedPort() {
  if (process.platform === 'win32' || process.getuid?.() === 0) return 0;
  return 80;
}

function startServer(t, args = [], env = {}) {
  const child = spawn(process.execPath, ['tools/dev-server.mjs', ...args], {
    cwd: ROOT,
    env: { ...process.env, PORT: '', HOST: '', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const closed = new Promise(resolve => {
    child.once('close', resolve);
    child.once('error', resolve);
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
  });

  let output = '';
  const ready = new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => finish(new Error(`Server did not start:\n${output}`)), 8000);
    function finish(error, port) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error); else resolve(port);
    }
    child.stdout.on('data', chunk => {
      output += chunk;
      const match = /http:\/\/localhost:(\d+)\//.exec(output);
      if (match) finish(null, Number(match[1]));
    });
    child.stderr.on('data', chunk => { output += chunk; });
    child.once('error', error => finish(error));
    child.once('exit', (code, signal) => finish(new Error(`Server exited (${code ?? signal}):\n${output}`)));
  });
  return { ready, get output() { return output; } };
}

function get(port, pathname) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path: pathname }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      res.on('error', reject);
    });
    req.on('error', reject);
  });
}

function occupyPort(t) {
  const server = net.createServer();
  t.after(() => new Promise(resolve => server.close(resolve)));
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

test('Windows launcher is in the root, uses CRLF and forwards arguments to the existing server', () => {
  const batch = fs.readFileSync(path.join(ROOT, 'run.bat'), 'utf8');
  assert.match(batch, /\r\n/);
  assert.doesNotMatch(batch, /(?<!\r)\n/);
  assert.ok(batch.includes('cd /d "%~dp0"'));
  assert.ok(batch.includes('node tools\\dev-server.mjs %*'));
  assert.match(batch, /--no-open/);
  assert.match(batch, /8090/);
  assert.ok(fs.existsSync(path.join(ROOT, 'tools', 'dev-server.mjs')));
});

test('the default is 8090, or the next free port, as in the Windows launcher', async t => {
  const server = startServer(t, ['--no-open']);
  const port = await server.ready;
  assert.ok(port >= 8090 && port <= 8110);
  assert.equal((await get(port, '/')).status, 200);
});

test('a positional port from run.bat starts the project page and scripts without caching', async t => {
  const server = startServer(t, ['0', '--no-open']);
  const port = await server.ready;
  assert.ok(port > 0);
  const page = await get(port, '/');
  assert.equal(page.status, 200);
  assert.match(page.headers['content-type'], /text\/html/);
  assert.match(page.headers['cache-control'], /no-store/);
  assert.match(page.body, /<title>Dune/);
  assert.match(page.body, /dune\/model\.js/);
  assert.match(page.body, /dune\/game\.js/);
  assert.match(page.body, /dune\/table3d\.js/);
  assert.match(page.body, /dune\/hud\.js/);
  assert.match(page.body, /dune\/table\.css/);
  assert.doesNotMatch(page.body, /js\/main\.js/);
  const game = await get(port, '/dune/game.js');
  assert.equal(game.status, 200);
  assert.match(game.headers['content-type'], /javascript/);
  assert.match(game.body, /DuneModel/);
  const world = await get(port, '/dune/table3d.js');
  assert.equal(world.status, 200);
  assert.match(world.body, /BABYLON\.Engine/);
  const hud = await get(port, '/dune/hud.js');
  assert.equal(hud.status, 200);
  assert.match(hud.body, /DuneHud/);
  const css = await get(port, '/dune/table.css');
  assert.equal(css.status, 200);
  assert.match(css.headers['content-type'], /text\/css/);
  const board = await get(port, '/assets/dune-board.png');
  assert.equal(board.status, 200);
  assert.match(board.headers['content-type'], /image\/png/);
  const demo = await get(port, '/arcengine-demo.html');
  assert.equal(demo.status, 200);
  assert.match(demo.body, /js\/main\.js/);
});

test('the named port takes precedence over PORT and the environment can supply a port', async t => {
  const named = startServer(t, ['--port=0', '--no-open'], { PORT: '1' });
  assert.ok(await named.ready > 1);
  const env = startServer(t, ['--no-open'], { PORT: '0' });
  assert.ok(await env.ready > 0);
});

test('a busy port falls forward and --host can expose the server to a preview', async t => {
  const busyPort = await occupyPort(t);
  const server = startServer(t, [String(busyPort), '--no-open', '--host=0.0.0.0']);
  const port = await server.ready;
  assert.ok(port > busyPort);
  assert.match(server.output, new RegExp(`порт ${busyPort} занят`));
  assert.equal((await get(port, '/')).status, 200);
});

test('a port refused by the system (EACCES) is skipped like a busy one', async t => {
  const refused = refusedPort();
  const server = startServer(t, [String(refused), '--no-open']);
  const port = await server.ready;
  assert.notEqual(port, refused);
  assert.equal((await get(port, '/')).status, 200);
  assert.match(server.output, /запрещён системой/);
});
