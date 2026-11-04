'use strict';
window.KennedDailyReportsUI = {
  create(ctx) {
    const $ = selector => document.querySelector(selector);
    const e = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
    const state = { loaded: null, dirty: false, busy: false, loading: false, error: '', epoch: 0, lastLoadAt: 0, referenceDate: '' };
    const labels = { queued: 'Aguardando envio', processing: 'Enviando', accepted: 'Aceito pelo WhatsApp — entrega não confirmada', delivered: 'Entregue — recibo confirmado', read: 'Lido — recibo confirmado', failed: 'Falhou', uncertain: 'Não confirmado — revisão necessária', cancelled: 'Cancelado' };
    const actions = {
      refresh: ['Atualizar', 'Atualiza os resultados e a programação do relatório diário.'],
      preview: ['Prévia do relatório', 'Gera uma prévia com os registros reais da data escolhida, sem enviar.'],
      generate: ['Gerar relatório agora', 'Exibe o relatório e os destinatários antes do envio manual.'],
      test: ['Enviar relatório de teste', 'Envia um teste aos destinatários salvos, usando a fila real de mensagens.'],
      send: ['Enviar relatório', 'Confirma o envio do relatório exibido somente aos destinatários da configuração salva.']
    };
    const button = (action, style = '', date = '') => `<button type="button" class="button ${e(style)}" data-action="daily-report-${e(action)}"${date ? ` data-date="${e(date)}"` : ''} title="${e(actions[action][1])}" aria-label="${e(actions[action][1])}">${e(actions[action][0])}</button>`;
    const canManage = () => ctx.can('settings.edit') && ctx.can('notifications.manage');
    const formatAt = (value, timezone) => value ? new Date(value).toLocaleString('pt-BR', { timeZone: timezone, dateStyle: 'short', timeStyle: 'short' }) : '—';
    const today = timezone => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map(v => [v.type, v.value])); return `${p.year}-${p.month}-${p.day}`; };
    async function safeCall(action, payload) {
      const epoch = state.epoch, actor = ctx.auth()?.user?.id, mode = ctx.data()?.storageMode;
      let timer;
      try {
        const result = await Promise.race([ctx.call(action, payload), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('A consulta demorou além do esperado. Tente atualizar e consulte o diagnóstico.')), 15000); })]);
        if (epoch !== state.epoch || actor !== ctx.auth()?.user?.id || mode !== ctx.data()?.storageMode) throw new Error('A sessão ou o modo de operação mudou. Atualize a tela.');
        return result;
      } finally { clearTimeout(timer); }
    }
    async function load() {
      if (state.loading) return;
      state.loading = true;
      try { state.loaded = await safeCall('dailyReportState'); state.lastLoadAt = Date.now(); state.error = ''; }
      catch (failure) { state.error = failure.message; throw failure; }
      finally { state.loading = false; }
    }
    function render() {
      const report = state.loaded;
      if (!report) return `<section id="daily-report-page"><h1>Relatório diário</h1>${state.error ? `<div class="warning-note" role="alert">${e(state.error)}</div>${button('refresh')}` : '<p role="status">Carregando a programação…</p>'}</section>`;
      const config = report.config, timezone = config.timezone || 'America/Sao_Paulo', selected = new Set(config.targets), rows = report.history?.items || [], lastAccepted = rows.find(row => ['accepted', 'delivered', 'read'].includes(row.status)), privateTargets = config.targets.filter(target => !target.endsWith('@g.us') && !target.endsWith('@simulation'));
      const days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
      const groups = ctx.groups().filter(group => group.authorized && Boolean(group.simulation) === (ctx.data()?.storageMode === 'simulated'));
      const sections = [['whatsapp', 'Conexão e indisponibilidade'], ['campaigns', 'Campanhas e envios'], ['opportunities', 'Oportunidades e contatos privados'], ['system', 'Funcionamento e erros']];
      return `<section id="daily-report-page">
        <div class="page-heading"><div><div class="eyebrow">RESUMO OPERACIONAL</div><h1>Relatório diário</h1><p class="subtitle">Atividades reais do período, com programação independente do UPTIME.</p></div>${button('refresh')}</div>
        ${state.error ? `<div class="warning-note" role="alert">${e(state.error)}</div>` : ''}
        <div class="info-note"><strong>${config.enabled ? 'Agendamento ativado' : 'Agendamento desativado'}</strong><br>Próxima execução: ${e(formatAt(report.nextAt, timezone))}<br>Último envio aceito: ${e(formatAt(lastAccepted?.resultAt, timezone))}<br>Fila não comprova envio. Entrega e leitura só aparecem com recibo disponível.</div>
        <div class="panel"><div class="panel-header"><h2>Configuração</h2></div><div class="panel-body"><form id="daily-report-form">
          <label class="check-label"><input name="enabled" type="checkbox"${config.enabled ? ' checked' : ''}${canManage() ? '' : ' disabled'}>Ativar relatório diário automático</label>
          <div class="field-grid"><label class="field">Horário de envio<input name="time" type="time" value="${e(config.time)}" required></label><label class="field">Fuso horário<input name="timezone" value="${e(timezone)}" maxlength="100" placeholder="America/Sao_Paulo" required></label><label class="field">Formato<select name="format"><option value="compact"${config.format === 'compact' ? ' selected' : ''}>Resumido</option><option value="detailed"${config.format === 'detailed' ? ' selected' : ''}>Detalhado</option></select></label><label class="field">Particulares autorizados<textarea name="phones" rows="3" placeholder="Um número com país e DDD por linha">${e(privateTargets.join('\n'))}</textarea></label></div>
          <fieldset><legend>Dias de envio</legend><div class="row-actions">${days.map((day, index) => `<label class="check-label"><input type="checkbox" name="days" value="${index}"${config.days.includes(index) ? ' checked' : ''}>${day}</label>`).join('')}</div></fieldset>
          <fieldset><legend>Grupos autorizados — seleção explícita</legend>${groups.map(group => `<label class="check-label"><input type="checkbox" name="group" value="${e(group.id)}"${selected.has(group.id) ? ' checked' : ''}>${e(group.name)}</label>`).join('') || '<p class="soft-text">Nenhum grupo autorizado disponível neste modo.</p>'}</fieldset>
          <fieldset><legend>Informações incluídas</legend>${sections.map(([id, label]) => `<label class="check-label"><input type="checkbox" name="section" value="${id}"${config.sections.includes(id) ? ' checked' : ''}>${label}</label>`).join('')}</fieldset>
          <p class="soft-text">Horário 00:00 resume o dia anterior; os demais horários resumem o dia atual até a geração. Os particulares precisam ser administradores autorizados. Ao escolher um grupo, você autoriza compartilhar nele esse resumo operacional interno.</p>
          <p class="soft-text">O aplicativo deve estar em execução. Não há envio acumulado de todos os dias perdidos. Períodos sem monitoramento são identificados; desligamento ou suspensão não viram tempo fictício de funcionamento ou indisponibilidade.</p>
          ${canManage() ? `<div class="row-actions"><button class="button primary" type="submit" title="Salva dias, horário, fuso, destinatários e conteúdo do relatório sem enviar imediatamente.">Salvar configuração</button>${button('test')}</div>` : '<p class="soft-text">Seu perfil permite consultar, mas não alterar a programação.</p>'}
        </form></div></div>
        <div class="panel"><div class="panel-header"><h2>Consultar e gerar</h2></div><div class="panel-body"><label class="field">Data de referência<input id="daily-report-reference-date" type="date" value="${e(state.referenceDate || today(timezone))}"></label><div class="row-actions">${button('preview')}${canManage() ? button('generate', 'primary') : ''}</div></div></div>
        <div class="panel"><div class="panel-header"><h2>Histórico por destinatário</h2></div><div class="table-scroll"><table><thead><tr><th>Data do relatório</th><th>Destinatário</th><th>Horário</th><th>Resultado</th></tr></thead><tbody>${rows.map(row => `<tr><td>${e(row.metadata?.referenceDate || '—')}${row.metadata?.test ? '<small>Teste solicitado</small>' : row.metadata?.updated ? '<small>Atualizado manualmente</small>' : ''}</td><td>${e(row.target)}</td><td>${e(formatAt(row.resultAt || row.createdAt, timezone))}</td><td>${e(labels[row.status] || row.status)}${row.error ? `<small>${e(row.error)}</small>` : ''}<details><summary>Detalhes do envio</summary><small>${e(row.code || 'Sem falha registrada')}</small><small class="trace-id">${e(row.traceId)}</small>${row.messageId ? `<small class="trace-id">${e(row.messageId)}</small>` : ''}</details></td></tr>`).join('') || '<tr><td colspan="4">Nenhum relatório enviado ou enfileirado.</td></tr>'}</tbody></table></div></div>
      </section>`;
    }
    function referenceDate() { return $('#daily-report-reference-date')?.value || state.referenceDate || undefined; }
    async function preview(sendable) {
      if (state.dirty) throw new Error('Salve a configuração antes de conferir o relatório e os destinatários.');
      const result = await safeCall('dailyReportPreview', { date: referenceDate() });
      ctx.showModal('daily-report-preview', 'Prévia do relatório diário', `${result.targets.length} destinatário(s) na configuração salva. Nenhuma mensagem foi enviada.`, `<p><strong>Destinatários:</strong> ${e(result.targets.join(', ') || 'Nenhum configurado')}</p><pre class="summary-pre">${e(result.text)}</pre>`, `${sendable ? button('send', 'primary', result.referenceDate) : ''}<button type="button" class="button ghost" data-action="close-modal">Fechar</button>`);
    }
    async function onAction(action, element) {
      if (state.busy) return;
      state.busy = true; element.disabled = true;
      try {
        if (action === 'daily-report-refresh') {
          if (state.dirty && !confirm('Atualizar e descartar alterações não salvas do relatório diário?')) return;
          state.dirty = false; await load(); ctx.render(true);
        } else if (action === 'daily-report-preview') await preview(false);
        else if (action === 'daily-report-generate') await preview(true);
        else if (action === 'daily-report-send') {
          await safeCall('dailyReportGenerate', { date: element.dataset.date }); ctx.closeModal(); await load(); ctx.render(true); ctx.toast('Relatório registrado na fila. Consulte a confirmação individual no histórico.');
        } else if (action === 'daily-report-test') {
          if (state.dirty) throw new Error('Salve a configuração antes de testar os destinatários.');
          await safeCall('dailyReportTest', { date: referenceDate() }); await load(); ctx.render(true); ctx.toast('Teste registrado na fila. Isso ainda não comprova envio ou entrega.');
        }
      } finally { state.busy = false; if (element.isConnected) element.disabled = false; }
    }
    async function onSubmit(form) {
      if (state.busy) return;
      state.busy = true; const submit = form.querySelector('[type=submit]'); if (submit) submit.disabled = true;
      try {
        const phones = form.elements.phones.value.split(/[\n,;]/).map(value => value.trim()).filter(Boolean);
        const checked = name => [...form.querySelectorAll(`[name="${name}"]:checked`)].map(input => input.value);
        await safeCall('dailyReportSave', { config: { enabled: form.elements.enabled.checked, time: form.elements.time.value, timezone: form.elements.timezone.value.trim(), format: form.elements.format.value, targets: [...phones, ...checked('group')], days: checked('days').map(Number), sections: checked('section') } });
        state.dirty = false; await load(); ctx.render(true); ctx.toast('Relatório diário salvo. Nenhuma mensagem é enviada só por salvar.');
      } finally { state.busy = false; if (submit?.isConnected) submit.disabled = false; }
    }
    function onInput(element) { if (element.closest('#daily-report-form')) state.dirty = true; if (element.id === 'daily-report-reference-date') state.referenceDate = element.value; }
    async function sync() { if ($('#daily-report-page') && !state.dirty && !state.busy && !state.loading && Date.now() - state.lastLoadAt >= 15000) await load(); }
    function reset() { state.epoch++; state.loaded = null; state.dirty = false; state.error = ''; state.referenceDate = ''; }
    return { render, load, sync, onAction, onSubmit, onInput, reset, hasUnsaved: () => state.dirty, shouldPreserveDOM: () => state.dirty || state.busy || state.loading };
  }
};
