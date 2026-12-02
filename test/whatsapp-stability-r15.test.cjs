'use strict';
// Production adapter with controlled protocol sockets; no paired account and no real sends.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { WhatsAppAdapter } = require('../src/adapters/whatsapp.cjs');

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'kc-stability-'));
  const sockets = [], diagnostics = [], settings = new Map();
  const library = {
    BufferJSON: { replacer: (_k, v) => v, reviver: (_k, v) => v },
    initAuthCreds: () => ({ registered: true }),
    DisconnectReason: { loggedOut: 401, restartRequired: 515, connectionReplaced: 440 },
    default: () => {
      const socket = { ev: new EventEmitter(), ws: new EventEmitter(), user: { id: '5511999990001@s.whatsapp.net' },
        ended: 0, end() { this.ended++; this.ws.isOpen = false; }, logout: async () => {},
        sendMessage: async () => { throw Error('Tests must never send messages'); }, fetchBlocklist: async () => [] };
      socket.ws.isOpen = true;
      sockets.push(socket);
      return socket;
    }
  };
  const adapter = new WhatsAppAdapter({ store: { dir, getSetting: (k, v) => settings.get(k) ?? v, setSetting: (k, v) => settings.set(k, v) }, credentialsDir: dir,
    runtimePlatform: 'win32', safeStorage: { isEncryptionAvailable: () => true, encryptString: s => Buffer.from(s), decryptString: b => b.toString() },
    loadLibrary: async () => library, controlTimeoutMs: 40 });
  adapter.on('transportDiagnostic', d => diagnostics.push(d));
  t.after(async () => { await adapter.disconnect(); await fs.rm(dir, { recursive: true, force: true }); });
  await adapter.connect();
  await adapter._connectionUpdate({ connection: 'open', receivedPendingNotifications: true }, adapter.socket, adapter.generation);
  assert.equal(adapter.getConnectionReadiness().ready, true);
  const health = () => { adapter.lastHealthProbeAt = Date.now() - 120001; return adapter.checkOperationalHealth(); };
  return { adapter, sockets, diagnostics, health, get socket() { return adapter.socket; } };
}

test('R15 one failed health query preserves the verified session, records the failure and retries without reconnecting', async t => {
  const f = await fixture(t), socket = f.socket, verifiedAt = f.adapter.status.serverVerifiedAt;
  socket.fetchBlocklist = async () => { throw Error('Transient timeout'); };
  assert.equal(await f.health(), false);
  assert.equal(f.socket, socket);
  assert.equal(socket.ended, 0);
  assert.equal(f.adapter.status.operationalState, 'connected-with-problems');
  assert.equal(f.adapter.status.serverVerifiedAt, verifiedAt);
  assert.equal(f.diagnostics.filter(d => d.code === 'WA_HEALTH_CHECK_FAILED').length, 1);
  socket.fetchBlocklist = async () => [];
  assert.equal(await f.health(), true);
  assert.equal(f.adapter.status.operationalState, 'connected');
  assert.equal(f.adapter.healthFailures, 0);
  assert.equal(socket.ended, 0);
  assert(f.diagnostics.some(d => d.code === 'WA_HEALTH_RECOVERED'));
});

test('R15 repeated health failures eventually release a dead transport, without deleting credentials', async t => {
  const f = await fixture(t), socket = f.socket;
  const before = await fs.readFile(path.join(f.adapter.credentialsDir, 'session.dpapi'));
  socket.fetchBlocklist = async () => { throw Error('Timeout'); };
  await f.health(); await f.health();
  assert.equal(socket.ended, 0);
  await f.health();
  assert.equal(socket.ended, 1);
  assert.equal(f.adapter.status.state, 'disconnected');
  assert.equal(f.adapter.getConnectionReadiness().ready, false);
  assert.deepEqual(await fs.readFile(path.join(f.adapter.credentialsDir, 'session.dpapi')), before);
});

test('R15 health checks use an authenticated ping when supported, with no blocklist read or contact message', async t => {
  const f = await fixture(t);
  let pings = 0;
  f.socket.fetchBlocklist = () => { throw Error('Must use protocol ping'); };
  f.socket.query = async node => { pings++; assert.equal(node.attrs.to, 's.whatsapp.net'); assert.equal(node.attrs.xmlns, 'w:p'); assert.equal(node.content[0].tag, 'ping'); return { tag: 'iq', attrs: { type: 'result' } }; };
  assert.equal(await f.health(), true);
  assert.equal(pings, 1);
  assert.equal(f.adapter.checkOperationalHealth(), null);
  assert.equal(pings, 1);
});

test('R15 concurrent heartbeats share one bounded probe; query timeout alone does not tear down the socket', async t => {
  const f = await fixture(t), socket = f.socket;
  let calls = 0;
  socket.fetchBlocklist = async () => { calls++; return new Promise(() => {}); };
  const pending = f.health();
  for (let i = 0; i < 100; i++) assert.equal(f.adapter.checkOperationalHealth(), pending);
  assert.equal(await pending, false);
  assert.equal(calls, 1);
  assert.equal(socket.ended, 0);
});

test('R15 a late failed probe cannot close a replacement connection or overwrite its health', async t => {
  const f = await fixture(t);
  let reject;
  f.socket.fetchBlocklist = () => new Promise((_r, fail) => { reject = fail; });
  const probe = f.health();
  await f.adapter.connect({ reconnect: true });
  await f.adapter._connectionUpdate({ connection: 'open', receivedPendingNotifications: true }, f.socket, f.adapter.generation);
  const replacement = f.socket;
  reject(Error('Old timeout'));
  assert.equal(await probe, false);
  assert.equal(f.socket, replacement);
  assert.equal(replacement.ended, 0);
  assert.equal(f.adapter.status.operationalState, 'connected');
});

test('R15 pairing restart holds the common connection lock while credentials flush, even with manual and automatic requests', async t => {
  const f = await fixture(t), oldSocket = f.socket, statuses = [];
  f.adapter.on('status', value => statuses.push(value.state));
  let release;
  f.adapter.authStore.writeChain = new Promise(r => { release = r; });
  const restart = f.adapter._connectionUpdate({ connection: 'close', lastDisconnect: { error: { output: { statusCode: 515 } } } }, oldSocket, f.adapter.generation);
  const requests = Array.from({ length: 30 }, () => f.adapter.connect({ reconnect: true }));
  await new Promise(r => setImmediate(r));
  assert.equal(f.sockets.length, 1);
  assert.equal(f.adapter.status.state, 'connecting');
  release();
  await Promise.all([restart, ...requests]);
  assert.equal(f.sockets.length, 2);
  assert(!statuses.includes('disconnected'));
  assert.equal(f.diagnostics.filter(d => d.code === 'WA_PAIRING_RESTART').length, 1);
});

test('R15 disconnect during credential flush cancels the pairing restart without generating a new socket', async t => {
  const f = await fixture(t), socket = f.socket;
  let release;
  f.adapter.authStore.writeChain = new Promise(r => { release = r; });
  const restart = f.adapter._connectionUpdate({ connection: 'close', lastDisconnect: { error: { output: { statusCode: 515 } } } }, socket, f.adapter.generation);
  const disconnect = f.adapter.disconnect();
  release();
  await Promise.all([restart, disconnect]);
  assert.equal(f.sockets.length, 1);
  assert.equal(f.adapter.status.manual, true);
});

test('R15 replaced session is not retried automatically and does not clear the authenticated session', async t => {
  const f = await fixture(t), session = f.adapter.authStore;
  await f.adapter._connectionUpdate({ connection: 'close', lastDisconnect: { error: { output: { statusCode: 440 } } } }, f.socket, f.adapter.generation);
  assert.equal(f.adapter.status.errorCode, 'WA_440');
  assert.equal(f.adapter.status.reasonCode, 'session_replaced');
  assert.equal(f.adapter.status.retryable, false);
  assert.equal(f.adapter.authStore, session);
  assert.match(f.adapter.status.detail, /outras instâncias/);
  await f.adapter.connect({ reconnect: true });
  assert.equal(f.sockets.length, 2);
});

test('R15 duplicate close events and events from replaced sockets cannot restart the current session', async t => {
  const f = await fixture(t), oldSocket = f.socket, generation = f.adapter.generation;
  const event = { connection: 'close', lastDisconnect: { error: { output: { statusCode: 515 } } } };
  await Promise.all([f.adapter._connectionUpdate(event, oldSocket, generation), f.adapter._connectionUpdate(event, oldSocket, generation)]);
  assert.equal(f.sockets.length, 2);
  await f.adapter._connectionUpdate({ connection: 'close', lastDisconnect: { error: { output: { statusCode: 428 } } } }, oldSocket, generation);
  assert.equal(f.adapter.socket, f.sockets[1]);
});

test('R15 WA_428 reuses saved credentials and becomes ready only after authentication and synchronization', async t => {
  const f = await fixture(t), before = await fs.readFile(path.join(f.adapter.credentialsDir, 'session.dpapi'));
  await f.adapter._connectionUpdate({ connection: 'close', lastDisconnect: { error: { output: { statusCode: 428 } } } }, f.socket, f.adapter.generation);
  assert.equal(f.adapter.status.errorCode, 'WA_428');
  assert.equal(f.adapter.status.retryable, true);
  await f.adapter.connect({ reconnect: true });
  assert.equal(f.adapter.getConnectionReadiness().ready, false);
  let finishProbe;
  f.socket.fetchBlocklist = () => new Promise(r => { finishProbe = r; });
  const opening = f.adapter._connectionUpdate({ connection: 'open', receivedPendingNotifications: true }, f.socket, f.adapter.generation);
  assert.equal(f.adapter.getConnectionReadiness().ready, false);
  await new Promise(r => setImmediate(r));
  finishProbe([]); await opening;
  assert.equal(f.adapter.getConnectionReadiness().ready, true);
  assert.deepEqual(await fs.readFile(path.join(f.adapter.credentialsDir, 'session.dpapi')), before);
});

test('R15 one hundred controlled network recoveries do not multiply listeners or active sockets', async t => {
  const f = await fixture(t), events = f.socket.ev.eventNames().map(name => [name, f.socket.ev.listenerCount(name)]);
  const adapterListeners = f.adapter.eventNames().map(name => [name, f.adapter.listenerCount(name)]);
  for (let i = 0; i < 100; i++) {
    const old = f.socket, generation = f.adapter.generation;
    old.ws.isOpen = false;
    await f.adapter._connectionUpdate({ connection: 'close', lastDisconnect: { error: { output: { statusCode: 428 } } } }, old, generation);
    await Promise.all([f.adapter.connect({ reconnect: true }), f.adapter.connect({ reconnect: true })]);
    await f.adapter._connectionUpdate({ connection: 'open', receivedPendingNotifications: true }, f.socket, f.adapter.generation);
    old.ev.emit('connection.update', { connection: 'open', receivedPendingNotifications: true });
    assert.equal(f.adapter.getConnectionReadiness().ready, true);
    assert.equal(f.sockets.filter(s => s.ws.isOpen).length, 1);
    assert.deepEqual(f.socket.ev.eventNames().map(name => [name, f.socket.ev.listenerCount(name)]), events);
    assert.deepEqual(f.adapter.eventNames().map(name => [name, f.adapter.listenerCount(name)]), adapterListeners);
  }
  assert.equal(f.sockets.length, 101);
});
