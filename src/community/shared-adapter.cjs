'use strict';

const { EventEmitter } = require('node:events');

const failure = (message, code) => Object.assign(new Error(message), { code, submitted: false, confirmedFailure: true, safeToRetry: false });
function outcome(result) {
  if (!result) return { status: 'uncertain', errorCode: 'NO_ACCEPTANCE_PROOF' };
  const scope = result.confirmationScope;
  const delivered = result.delivered === true || ['whatsapp-delivered', 'whatsapp-read'].includes(scope);
  return { ...result, status: delivered ? 'delivered' : ['confirmed', 'accepted'].includes(result.status) ? 'accepted' : result.status };
}

// This is a view of the main adapter, never a WhatsApp client. No credentials,
// QR generation, connection timer, or reconnect loop belongs to this module.
class SharedCommunityAdapter extends EventEmitter {
  constructor({ adapter, scheduler, assertSend, isBlocked = () => false, connect, disconnect }) {
    super(); Object.assign(this, { scheduler, assertSend, isBlocked, connectShared: connect, disconnectShared: disconnect });
    this.listeners = []; this.setSource(adapter);
  }
  get status() {
    const state = this.source.status;
    const ready = this.source.getConnectionReadiness?.().ready ?? state.state === 'connected';
    return { ...state, ready, shared: true };
  }
  get minimumSpacingMs() { return Math.max(3000, this.source.minimumSpacingMs || 0, (this.source.minimumSpacingSeconds || 0) * 1000); }
  setSource(source) {
    for (const [event, listener] of this.listeners) this.source?.off(event, listener);
    this.listeners = []; this.source = source;
    for (const event of ['status', 'receipt', 'incoming']) {
      const listener = value => this.emit(event, event === 'receipt' ? outcome(value) : event === 'status' ? this.status : value);
      source.on(event, listener); this.listeners.push([event, listener]);
    }
    this.emit('status', this.status);
  }
  connect() { return this.connectShared(); }
  reconnect() { return this.connectShared(); }
  disconnect() { return this.disconnectShared(); }
  testConnection() { return this.source.testConnection?.() ?? Promise.resolve({ ...this.status, verified: false }); }
  listGroups() { return this.source.listGroups(); }
  listParticipants(id) {
    if (typeof this.source.listParticipants !== 'function') throw failure('Esta integração não disponibiliza participantes.', 'PARTICIPANTS_UNSUPPORTED');
    return this.source.listParticipants(id);
  }
  async sendInvite(contact, text, options) {
    const source = this.source;
    const check = () => {
      if (options.signal?.aborted) throw failure('Tentativa cancelada antes da submissão.', 'COMMUNITY_ABORTED');
      if (source !== this.source) throw failure('A sessão mudou; a tarefa precisa ser reavaliada.', 'COMMUNITY_SESSION_CHANGED');
      if (this.isBlocked()) throw failure('Envios automáticos interrompidos na parada geral.', 'AUTOMATION_STOPPED');
      if (!this.status.ready) throw Object.assign(failure('Aguardando conexão compartilhada.', 'WHATSAPP_DISCONNECTED'), { hold: true });
      this.assertSend(options.jobId);
    };
    check();
    try {
      return outcome(await this.scheduler.runExternalSubmission(attempt => {
        check();
        return source.sendPrivate(contact.phone, text, {
          clientMessageId: options.clientMessageId, traceId: options.jobId,
          signal: attempt.signal, timeoutMs: attempt.timeoutMs,
          beforeSubmit: () => { attempt.beforeSubmit(); check(); options.beforeSubmit(); }
        });
      }, { signal: options.signal, origin: 'community', spacingMs: this.minimumSpacingMs, onLateResult: value => this.emit('receipt', outcome(value)) }));
    } catch (error) {
      // Only an explicit transport proof of non-submission allows retry.
      if (error.submitted === false) {
        error.confirmedFailure = true;
        error.retryable = error.safeToRetry === true;
      }
      throw error;
    }
  }
  async reconcile(id) { return outcome(await this.source.reconcile(id)); }
  close() { for (const [event, listener] of this.listeners) this.source.off(event, listener); this.listeners = []; this.removeAllListeners(); }
}
module.exports = { SharedCommunityAdapter, outcome };
