'use strict';
// Controlled event/transport tests. No WhatsApp account or handset is used.
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { AlertService, alertText, localCopy } = require('../src/core/alerts.cjs');
const AT = Date.parse('2026-11-04T18:00:00Z');
function fixture(t, reconnect = {}) {
  const records = new Map(), settings = new Map([['reconnect', { enabled: true, maxAttempts: 2, delaySeconds: 3, maxDelaySeconds: 6, ...reconnect }]]);
  const table = name => { if (!records.has(name)) records.set(name, new Map()); return records.get(name); };
  const store = {
    getSetting: (id, fallback) => settings.has(id) ? structuredClone(settings.get(id)) : fallback,
    setSetting: (id, value) => settings.set(id, structuredClone(value)),
    listCampaigns: () => [], listJobs: () => [],
    listEntities: name => [...table(name).values()].map(row => structuredClone(row)),
    getEntity: (name, id) => table(name).get(id),
    saveEntity: (name, row) => { table(name).set(row.id, structuredClone(row)); return row; },
    addDiagnostic: row => store.saveEntity('diagnostics', row), addAudit: row => store.saveEntity('audit', row)
  };
  store.saveEntity('alert_recipients', { id: 'responsible', name: 'Administrador de teste', phone: '5562999990001', enabled: true });
  const adapter = new EventEmitter(), scheduler = new EventEmitter(), sent = [], local = [], timers = new Map(); let timerId = 0, now = AT;
  adapter.status = { state: 'connected', mode: 'simulated' };
  adapter.getConnectionReadiness = () => ({ ready: adapter.status.state === 'connected' && adapter.status.ready !== false });
  adapter.sendPrivate = async (phone, text, options) => { options.beforeSubmit?.(); sent.push({ phone, text }); return { status: 'accepted', messageId: options.clientMessageId, confirmationScope: 'whatsapp-server' }; };
  adapter.connect = async () => { throw Object.assign(Error('Conexão sem resposta.'), { code: 'WA_428' }); };
  scheduler.holdSubmissions = () => () => {};
  scheduler.waitForIdle = async () => {};
  scheduler.recoverAfterConnection = async () => ({ recovered: [], skipped: [] });
  scheduler.blockOnPersistenceFailure = () => { scheduler.persistenceFailed = true; };
  const service = new AlertService({ store, scheduler, adapter, now: () => now, sleep: async ms => { now += ms; }, setTimer: (fn, delay) => { const id = ++timerId; timers.set(id, { fn, delay }); return id; }, clearTimer: id => timers.delete(id) });
  service.on('localAlert', notice => local.push(notice)); service.start();
  const status = async value => { adapter.status = { mode: 'simulated', ...value }; adapter.emit('status', adapter.status); await new Promise(resolve => setImmediate(resolve)); };
  t.after(() => service.shutdown());
  return { store, adapter, scheduler, service, sent, local, timers, status };
}

test('R12 public connection copy never exposes internal code or claims automatic recovery when disabled', () => {
  const base = { event: 'disconnect', at: AT, code: 'WA_428', reason: 'Error: WebSocket closed WA_428 12345@lid', automaticRecovery: false };
  const text = alertText(base);
  assert.match(text, /WhatsApp desconectado/); assert.match(text, /precisa de atenção/);
  assert.doesNotMatch(text, /WA_428|WebSocket|12345@lid|tentando restabelecer|funcionando normalmente/);
  assert.match(alertText({ ...base, automaticRecovery: true }), /tentando restabelecer/);
  assert.match(alertText({ ...base, needsAuthentication: true }), /nova autenticação/);
});

test('R12 recovered copy follows readiness without promising all automations resumed', () => {
  const text = alertText({ event: 'disconnect', at: AT, recoveredAt: AT + 60000, automaticRecovery: true, affectedCampaigns: [{ name: 'Campanha de teste', pending: 3 }] });
  assert.match(text, /WhatsApp reconectado/); assert.match(text, /Conexão recuperada/);
  assert.match(text, /Ocorrência original/); assert.match(text, /horários e autorizações/);
  assert.match(text, /Campanha de teste — 3 mensagens pendentes/);
  assert.doesNotMatch(text, /funcionando normalmente|todas.*reativadas|entregue|Build|Release|Versão/);
});

test('R12 unknown transport detail stays in diagnosis while human group permission remains actionable', () => {
  const raw = { event: 'destination', at: AT, groupId: '120363000000001@g.us', groupName: 'Grupo de teste', campaignName: 'Lista', itemLabel: '📱 iPhone 15', code: 'WA_GROUP_ADMIN_ONLY', reason: 'SQLITE_ERROR socket token=not-a-real-secret', connectionAvailable: true };
  const text = alertText(raw);
  assert.match(text, /não é administradora/); assert.match(text, /Grupo de teste/); assert.match(text, /demais grupos elegíveis/);
  assert.doesNotMatch(text, /120363000000001|WA_GROUP_ADMIN_ONLY|SQLITE|socket|token|📱 📱/);
  assert.match(alertText({ ...raw, automationSuppressed: true }), /envios automáticos estão pausados/);
  assert.doesNotMatch(alertText({ ...raw, automationSuppressed: true }), /demais grupos elegíveis continuarão/);
  const unknown = alertText({ ...raw, code: 'UNKNOWN_TRANSPORT' }); assert.match(unknown, /Motivo não identificado/); assert.doesNotMatch(unknown, /not-a-real-secret/);
});

test('R12 pending-content message remains honest and requests observation rather than inventing original text', () => {
  const text = alertText({ event: 'synchronization', at: AT, code: 'WA_DECRYPTION_UNAVAILABLE', reason: 'Internal error: protobuf decode' });
  assert.match(text, /Mensagem ainda indisponível/); assert.match(text, /continuará acompanhando/);
  assert.doesNotMatch(text, /protobuf|WA_DECRYPTION|recuperada com sucesso/);
  assert.deepEqual(localCopy({ reason: 'Connection Error: WA_428' }, 'synchronization'), { title: 'Mensagem ainda indisponível', body: 'O WhatsApp ainda não disponibilizou o conteúdo. O sistema continuará acompanhando sua recuperação.' });
});

test('R12 QR historical warning does not request scanning again after proved recovery', () => {
  const before = alertText({ event: 'qr-required', at: AT }); assert.match(before, /leia o QR Code/);
  const after = alertText({ event: 'qr-required', at: AT, recoveredAt: AT + 60000 }); assert.match(after, /QR Code foi solicitado durante a falha/); assert.match(after, /Sessão recuperada/); assert.doesNotMatch(after, /Abra o painel e leia/);
});

test('R12 each incident creates one disconnect notice and one exhaustion notice, not one per attempt', async t => {
  const f = fixture(t);
  await f.status({ state: 'disconnected', reasonCode: 'unexpected', errorCode: 'WA_428', retryable: true, at: AT });
  for (let attempt = 0; attempt < 2; attempt++) {
    const [id, timer] = [...f.timers][0]; f.timers.delete(id); timer.fn(); await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(f.service.reconnectAttempts, 2); assert.equal(f.timers.size, 0);
  assert.equal(f.local.filter(row => row.event === 'disconnect').length, 1);
  assert.equal(f.local.filter(row => row.event === 'reconnection-failed').length, 1);
  const count = f.local.length; for (let i = 0; i < 10; i++) f.service.checkRecoveryHealth(); assert.equal(f.local.length, count);
  assert.equal(f.sent.length, 0); assert.equal(f.store.listEntities('alerts').length, 1);
  const diagnostic = f.store.listEntities('diagnostics'); assert.equal(diagnostic.filter(row => row.code === 'WA_RECONNECT_ATTEMPT').length, 2); assert(diagnostic.some(row => row.code === 'WA_428'));
  assert(f.local.every(row => !/WA_428|WA_RECONNECT/.test(row.title + ' ' + row.body)));
  await f.status({ state: 'connected', ready: false }); assert.equal(f.sent.length, 0);
  await f.status({ state: 'connected', ready: true }); await f.service.flush();
  assert.equal(f.sent.length, 1); assert.match(f.sent[0].text, /WhatsApp reconectado/);
  assert.equal(f.store.listEntities('alerts')[0].status, 'confirmed');
  assert.equal(f.store.listEntities('alerts')[0].deliveredAt, undefined);
  await f.status({ state: 'connected', ready: true }); await f.service.flush(); assert.equal(f.sent.length, 1);
});
