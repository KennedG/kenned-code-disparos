'use strict';

const { EventEmitter } = require('node:events');
const { randomUUID } = require('node:crypto');
const { normalizePhone } = require('./phone.cjs');
const { localParts, localEpoch, nextOccurrence } = require('./reminders.cjs');

const SECTIONS = ['whatsapp', 'campaigns', 'opportunities', 'system'];
const MINUTE = 60000;
const MAX_OBSERVATION_GAP = MINUTE;
const dateKey = p => `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
const shiftedDay = (p, days) => { const d = new Date(Date.UTC(p.year, p.month - 1, p.day + days)); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }; };
const error = (message, code = 'DAILY_REPORT_INVALID') => Object.assign(new Error(message), { code, submitted: false });
function parseDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw error('Informe uma data válida no formato AAAA-MM-DD.');
  const [year, month, day] = value.split('-').map(Number), result = { year, month, day };
  if (year < 2000 || year > 2200 || dateKey(shiftedDay(result, 0)) !== value) throw error('Informe uma data de referência válida.');
  return result;
}
function timezoneValid(value) {
  if (typeof value !== 'string' || value.length > 100) return false;
  try { new Intl.DateTimeFormat('pt-BR', { timeZone: value }).format(0); return true; } catch { return false; }
}
function dayPeriod(day, timezone = 'America/Sao_Paulo') {
  if (!timezoneValid(timezone)) throw error('Fuso inválido. Use, por exemplo, America/Sao_Paulo.');
  const firstInstant=parts=>{for(let minute=0;minute<360;minute++){const at=localEpoch(parts,`${String(Math.floor(minute/60)).padStart(2,'0')}:${String(minute%60).padStart(2,'0')}`,timezone);if(at!=null)return at;}return null;};
  const parts = parseDay(day), from = firstInstant(parts), to = firstInstant(shiftedDay(parts, 1));
  if (from == null || to == null || to <= from) throw error('Este dia não tem limites de horário disponíveis no fuso selecionado.');
  return { date: day, timezone, from, to };
}
function nextDailyOccurrence(config, after) {
  return nextOccurrence({ repeat: 'weekdays', weekdays: config.days, time: config.time, timezone: config.timezone }, after);
}
function referenceDate(slot, config) {
  const parts = localParts(slot, config.timezone);
  return dateKey(config.time === '00:00' ? shiftedDay(parts, -1) : parts);
}
const readablePhase = value => ({ connected: 'Conectado', 'connected-with-problems': 'Conectado com problemas', connecting: 'Reconectando', authenticating: 'Autenticando', synchronizing: 'Sincronizando', disconnected: 'Desconectado', restricted: 'Restrito', 'awaiting-manual-authentication': 'Aguardando autenticação' })[value] || 'Indisponível';
const number = value => Number.isFinite(value) && value >= 0 ? String(Math.floor(value)) : 'Não disponível';
const duration = value => Number.isFinite(value) && value >= 0 ? `${Math.floor(value / 3600000)}h ${Math.floor(value % 3600000 / MINUTE)}min` : 'Não disponível';
const defaultConfig = () => ({ enabled: false, time: '23:59', timezone: 'America/Sao_Paulo', days: [0, 1, 2, 3, 4, 5, 6], targets: [], sections: [...SECTIONS], format: 'compact', actorId: null, revision: null });

class DailyReportService extends EventEmitter {
  constructor({ store, outbox, adapter, authorize = () => true, stopped = () => false, now = () => Date.now(), getMetrics = () => ({}) } = {}) {
    super();
    if (!store?.getSetting || !outbox?.reserve) throw error('Armazenamento e fila de relatórios são obrigatórios.');
    Object.assign(this, { store, outbox, adapter, authorize, stopped, now, getMetrics });
    this.closed = false; this.timer = null; this.running = false; this.nextAt = null;
    this.activeMode = this.mode(); this.observations = new Map(); this.dirtyDays = new Set();
    this.lastAt = null; this.lastFlushAt = now(); this.previousReady = null; this.hadDisconnect = false;
    this.statusListener = () => { if (!this.closed) { const previous=this.previousReady;this.observe();if(previous!==this.previousReady||this.now()-this.lastFlushAt>=MINUTE)this.flushObservations(); } };
  }
  mode() { return this.store.getStorageMode?.() || this.outbox.mode(); }
  key(name, mode = this.mode()) { return `dailyReport:${mode}:${name}`; }
  config() { return { ...defaultConfig(), ...this.store.getSetting(this.key('config'), {}) }; }
  validate(input, actorId) {
    this.authorize(actorId, 'manage');
    if (!input || typeof input !== 'object' || !Array.isArray(input.targets) || input.targets.length > 20) throw error('Selecione até 20 destinatários autorizados.');
    const time = input.time || '23:59', timezone = input.timezone || 'America/Sao_Paulo';
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw error('Informe o horário no formato HH:mm.');
    if (!timezoneValid(timezone)) throw error('Fuso horário inválido.');
    if (!Array.isArray(input.days) || !input.days.length || input.days.some(n => !Number.isInteger(n) || n < 0 || n > 6)) throw error('Selecione os dias de envio.');
    const targets = [...new Set(input.targets.map(value => {
      const phone = normalizePhone(value);
      if (phone) return phone;
      if (typeof value === 'string' && (/^[0-9-]+@g\.us$/.test(value) || this.mode() === 'simulated' && /^[\w-]+@simulation$/.test(value))) return value;
      throw error('Destinatário inválido. Use país + DDD ou selecione um grupo real autorizado.');
    }))];
    if (input.enabled === true && !targets.length) throw error('Selecione pelo menos um destinatário.');
    if (!['compact', 'detailed'].includes(input.format || 'compact')) throw error('Formato de relatório inválido.');
    const sections = [...new Set(input.sections || SECTIONS)];
    if (!sections.length || sections.some(value => !SECTIONS.includes(value))) throw error('Selecione informações válidas para o relatório.');
    for (const target of targets) this.authorize(actorId, 'target', target);
    return { enabled: input.enabled === true, time, timezone, days: [...new Set(input.days)].sort(), targets, sections, format: input.format || 'compact', actorId, revision: randomUUID(), updatedAt: this.now() };
  }
  save(input, actorId) {
    const config = this.validate(input, actorId);
    this.store.setSetting(this.key('config'), config);
    this.setNext(config.enabled ? nextDailyOccurrence(config, this.now()) : null, config);
    this.emit('change'); return config;
  }
  setNext(nextAt, config = this.config()) {
    this.nextAt = nextAt;
    this.store.setSetting(this.key('schedule'), { revision: config.revision, nextAt, updatedAt: this.now() });
  }
  ready() { return this.adapter?.status?.state === 'connected' && (this.adapter?.getConnectionReadiness?.().ready ?? this.adapter?.status?.ready !== false); }
  observationDay(at) { return new Date(at).toISOString().slice(0, 10); }
  bucket(at, mode = this.activeMode) {
    const key = this.observationDay(at), full = `${mode}:${key}`;
    if (!this.observations.has(full)) this.observations.set(full, { ...this.store.getSetting(this.key(`observed:${key}`, mode), { bins: {} }), date: key, mode });
    return this.observations.get(full);
  }
  bin(at) {
    const bucket = this.bucket(at), minute = Math.floor(at / MINUTE);
    bucket.bins[minute] ||= [0, 0, 0, 0, 0]; // observed active ms, down ms, disconnects, reconnects, restarts
    this.dirtyDays.add(`${this.activeMode}:${bucket.date}`);
    return bucket.bins[minute];
  }
  observe() {
    if (this.closed) return;
    const at = this.now(), ready = this.ready();
    if (this.lastAt != null && at >= this.lastAt && at - this.lastAt <= MAX_OBSERVATION_GAP) {
      for (let cursor = this.lastAt; cursor < at;) {
        const end = Math.min(at, (Math.floor(cursor / MINUTE) + 1) * MINUTE), bin = this.bin(cursor), elapsed = Math.min(end - cursor, MINUTE - bin[0]);
        bin[0] += elapsed; if (!this.previousReady) bin[1] = Math.min(bin[0], bin[1] + elapsed);
        cursor = end;
      }
    }
    if (this.previousReady === true && !ready) { this.bin(at)[2]++; this.hadDisconnect = true; }
    else if (this.previousReady === false && ready && this.hadDisconnect) { this.bin(at)[3]++; this.hadDisconnect = false; }
    this.lastAt = at; this.previousReady = ready;
  }
  flushObservations() {
    if (!this.dirtyDays.size) return;
    const indexKey = this.key('observation-index', this.activeMode), old = this.store.getSetting(indexKey, []), index = new Set(old);
    this.store.transaction(() => {
      for (const full of this.dirtyDays) {
        const bucket = this.observations.get(full); if (!bucket) continue;
        this.store.setSetting(this.key(`observed:${bucket.date}`, bucket.mode), { bins: bucket.bins });
        if (bucket.mode === this.activeMode) index.add(bucket.date);
      }
      const sorted = [...index].sort();
      for (const day of sorted.slice(0, Math.max(0, sorted.length - 366))) this.store.setSetting(this.key(`observed:${day}`, this.activeMode), null);
      this.store.setSetting(indexKey, sorted.slice(-366));
    });
    this.dirtyDays.clear(); this.lastFlushAt = this.now();
    // Retain only the current/previous UTC day in memory, not a whole year of bins.
    for (const [key, bucket] of this.observations) if (bucket.date < this.observationDay(this.now() - 86400000)) this.observations.delete(key);
  }
  observed(period) {
    this.observe(); this.flushObservations();
    const result = { activeMs: 0, downtimeMs: 0, disconnections: 0, reconnections: 0, restarts: 0, available: false };
    for (let at = period.from; at < period.to; at = Math.min(period.to, Date.parse(this.observationDay(at) + 'T00:00:00Z') + 86400000)) {
      const bucket = this.store.getSetting(this.key(`observed:${this.observationDay(at)}`), null);
      if (!bucket) continue;
      result.available = true;
      for (const [raw, values] of Object.entries(bucket.bins || {})) {
        const minute = Number(raw) * MINUTE;
        if (minute < period.from || minute >= period.to) continue;
        result.activeMs += values[0] || 0; result.downtimeMs += values[1] || 0;
        result.disconnections += values[2] || 0; result.reconnections += values[3] || 0; result.restarts += values[4] || 0;
      }
    }
    result.unobservedMs = Math.max(0, period.to - period.from - result.activeMs); return result;
  }
  metrics(day) {
    const config = this.config(), period = dayPeriod(day, config.timezone);
    if (period.from > this.now()) throw error('Não há atividades futuras para relatar.');
    const to = Math.min(period.to, this.now()), query = { ...period, to, mode: this.mode() };
    return { period: query, observations: this.observed(query), connection: this.adapter?.status?.operationalState || this.adapter?.status?.state || 'disconnected', ...this.getMetrics(query) };
  }
  report(day, { test = false, updated = false } = {}) {
    const config = this.config(), metrics = this.metrics(day), { period, observations = {}, campaigns = {}, opportunities = {}, system = {} } = metrics;
    const date = at => new Date(at).toLocaleString('pt-BR', { timeZone: config.timezone, dateStyle: 'short', timeStyle: 'short' });
    const lines = [test ? '🧪 TESTE — RELATÓRIO DIÁRIO' : '📊 RELATÓRIO DIÁRIO', `📅 Data: ${day.split('-').reverse().join('/')}`, `🕒 Período: ${date(period.from)} até ${date(period.to)}`, `🌎 ${config.timezone}`, ...(updated ? ['🔄 Relatório atualizado por solicitação.'] : []), ''];
    if (config.sections.includes('whatsapp')) lines.push('📱 WHATSAPP', `• Estado atual: ${readablePhase(metrics.connection)}`, `• Desconexões observadas: ${number(observations.available ? observations.disconnections : null)}`, `• Reconexões observadas: ${number(observations.available ? observations.reconnections : null)}`, `• Indisponibilidade observada: ${duration(observations.available ? observations.downtimeMs : null)}`, '');
    if (config.sections.includes('campaigns')) {
      lines.push('📨 CAMPANHAS', `• Executadas: ${number(campaigns.executed)}`, `• Envios aceitos pelo WhatsApp: ${number(campaigns.accepted)}`, `• Falhas confirmadas: ${number(campaigns.failed)}`, `• Pendentes no momento: ${number(campaigns.pending)}`);
      if (config.format === 'detailed') lines.push(`• Itens processados: ${number(campaigns.processed)}`, `• Entregas confirmadas: ${number(campaigns.delivered)}`, `• Incertos para revisão: ${number(campaigns.uncertain)}`, `• Concluídas: ${number(campaigns.completed)}`);
      lines.push('');
    }
    if (config.sections.includes('opportunities')) {
      lines.push('🎯 OPORTUNIDADES', `• Mensagens monitoradas: ${number(opportunities.monitored)}`, `• Mensagens analisadas: ${number(opportunities.analyzed)}`, `• Identificadas: ${number(opportunities.identified)}`, `• Respondidas com aceitação: ${number(opportunities.responded)}`, `• Pendentes no momento: ${number(opportunities.pending)}`);
      if (config.format === 'detailed') lines.push(`• Novas no período: ${number(opportunities.new)}`, `• Falhas no contato privado: ${number(opportunities.privateFailed)}`);
      lines.push('');
    }
    if (config.sections.includes('system')) lines.push('🖥️ SISTEMA', `• Funcionamento observado: ${duration(observations.available ? observations.activeMs : null)}`, `• Reinicializações observadas: ${number(observations.available ? observations.restarts : null)}`, `• Erros nos registros retidos: ${number(system.errors)}`, `• Automação: ${this.stopped() ? 'Interrompida' : 'Conforme configuração'}`, '');
    lines.push('✅ Relatório finalizado.', '', 'Envio aceito não significa entrega ou leitura. Totais usam os registros retidos do período; pendências e conexão são o estado atual.');
    if (!observations.available || observations.unobservedMs > MINUTE) lines.push('Há períodos sem monitoramento. Computador desligado, suspensão e registros anteriores à ativação não são contados como tempo observado.');
    return { text: lines.join('\n'), metrics };
  }
  state() { return { config: this.config(), nextAt: this.nextAt, lastCheckAt: this.lastCheckAt || null, history: this.outbox.list({ type: 'daily-report', limit: 50 }), monitoringStartedAt: this.store.getSetting(this.key('monitoring-start'), null) }; }
  preview({ date } = {}, actorId) {
    this.authorize(actorId, 'view');
    const config = this.config(), day = date || dateKey(localParts(this.now(), config.timezone));
    return { ...this.report(day), referenceDate: day, targets: config.targets };
  }
  enqueue({ test = false, date, actorId, scheduledAt } = {}) {
    const config = this.config(), actor = actorId || config.actorId;
    this.authorize(actor, 'send');
    if (this.stopped()) throw error('Retome explicitamente as automações antes de enviar o relatório.', 'AUTOMATION_STOPPED');
    if (!config.targets.length) throw error('Configure destinatários autorizados antes do envio.');
    for (const target of config.targets) this.authorize(actor, 'target', target);
    const automatic = scheduledAt != null, day = date || (automatic ? referenceDate(scheduledAt, config) : dateKey(localParts(this.now(), config.timezone)));
    const generated = this.store.getSetting(this.key(`generated:${day}`), 0), updated = !test && !automatic && generated > 0;
    const { text, metrics } = this.report(day, { test, updated });
    const uniqueKey = automatic ? `daily:${day}` : `${test ? 'test' : 'manual'}:${day}:${randomUUID()}`;
    try{return this.store.transaction(() => {
      const rows = config.targets.map(target => this.outbox.reserve({ type: 'daily-report', uniqueKey, target, text, actorId: actor, manual: !automatic, metadata: { configRevision: config.revision, referenceDate: day, from: metrics.period.from, to: metrics.period.to, test, updated, scheduledAt: scheduledAt || null } }));
      if (!test && rows.some(row => !row.duplicate)) this.store.setSetting(this.key(`generated:${day}`), generated + 1);
      return rows;
    });}catch(failure){this.outbox.refreshIndex?.();throw failure;}
  }
  tick() {
    if (this.closed || this.running) return;
    this.running = true;
    try {
      if (this.activeMode !== this.mode()) this.activateMode();
      this.observe(); if (this.now() - this.lastFlushAt >= MINUTE) this.flushObservations();
      const config = this.config(), at = this.now(); this.lastCheckAt = at;
      if (!config.enabled || this.stopped()) { if (this.nextAt != null) this.setNext(null, config); return; }
      if (this.nextAt == null) { this.setNext(nextDailyOccurrence(config, at), config); return; }
      if (at < this.nextAt) return;
      const due = this.nextAt;
      if (at - due <= MINUTE) {
        try { this.enqueue({ scheduledAt: due }); }
        catch (failure) { this.store.addDiagnostic?.({ id: randomUUID(), at, stage: 'daily-report.schedule', code: /^[A-Z0-9_]{1,80}$/.test(failure.code || '') ? failure.code : 'DAILY_REPORT_QUEUE_FAILED', description: 'Não foi possível colocar o relatório diário na fila. Confira permissões, destinatários e armazenamento.' }); }
      } else this.store.addDiagnostic?.({ id: randomUUID(), at, stage: 'daily-report.schedule', code: 'DAILY_REPORT_MISSED', description: 'Horário de relatório perdido durante indisponibilidade. Próximo horário agendado, sem acumular envios antigos.' });
      this.setNext(nextDailyOccurrence(config, at), config); this.emit('change');
    } finally { this.running = false; }
  }
  activateMode({recordLaunch=false}={}) {
    this.flushObservations(); this.activeMode = this.mode(); this.lastAt = null; this.previousReady = null; this.hadDisconnect = false;
    const config = this.config(), persisted = this.store.getSetting(this.key('schedule'), null), at = this.now();
    this.setNext(config.enabled ? persisted?.revision === config.revision && persisted.nextAt > at ? persisted.nextAt : nextDailyOccurrence(config, at) : null, config);
    this.store.setSetting(this.key('monitoring-start'), this.store.getSetting(this.key('monitoring-start'), at));
    if(recordLaunch){const launches = this.store.getSetting(this.key('launches'), 0);if (launches > 0)this.bin(at)[4]++;this.store.setSetting(this.key('launches'), launches + 1);}
    this.observe(); this.flushObservations();
  }
  start() {
    if (this.timer || this.closed) return;
    this.activateMode({recordLaunch:true}); this.adapter?.on?.('status', this.statusListener);
    this.timer = setInterval(() => { try { this.tick(); } catch { this.emit('errorHandled', error('Falha ao persistir o monitoramento diário.', 'DAILY_REPORT_STORAGE')); } }, 15000); this.timer.unref?.();
  }
  setAdapter(adapter) {
    this.observe(); this.flushObservations(); this.adapter?.off?.('status', this.statusListener); this.adapter = adapter;
    this.activateMode(); if (this.timer) adapter?.on?.('status', this.statusListener);
  }
  stop() {
    if (this.closed) return;
    this.observe(); this.flushObservations(); this.closed = true; clearInterval(this.timer); this.timer = null;
    this.adapter?.off?.('status', this.statusListener);
  }
}
module.exports = { DailyReportService, dayPeriod, nextDailyOccurrence, referenceDate };
