'use strict';
(() => {
  const pending = new Map(), listeners = new Set(); let sequence = 0;
  const send = value => parent.postMessage({ channel: 'kenned-community', ...value }, '*');
  window.community = {
    call(action, payload = {}) {
      const id = `community-${++sequence}`;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { pending.delete(id); reject(new Error('A operação excedeu o prazo de acompanhamento. Confira o histórico antes de repetir.')); }, 90000);
        pending.set(id, { resolve, reject, timer, action }); send({ kind: 'call', id, action, payload });
      });
    },
    onUpdate(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    openConnection() { send({ kind: 'connection' }); }
  };
  window.addEventListener('message', event => {
    if (event.source !== parent || event.data?.channel !== 'kenned-community') return;
    const data = event.data;
    if (data.kind === 'result') {
      const request = pending.get(data.id); if (!request) return;
      pending.delete(data.id); clearTimeout(request.timer);
      if (data.error) request.reject(Object.assign(new Error(data.error.message), { code: data.error.code })); else { if (['saveCampaign','saveTemplate','saveSettings','updateContact'].includes(request.action)) send({kind:'dirty',value:false}); request.resolve(data.result); }
    } else if (data.kind === 'update') {
      document.body.dataset.theme = data.theme;
      for (const fn of listeners) fn({ changed: true });
    }
  });
  send({kind:'ready'});
  const mark = event => {if(event.target.closest('form'))send({ kind: 'dirty', value: true });};
  document.addEventListener('input', mark); document.addEventListener('change', mark);
  window.addEventListener('pagehide', () => { for (const request of pending.values()) { clearTimeout(request.timer); request.reject(new Error('Painel fechado. Confira o resultado no histórico antes de repetir.')); } pending.clear(); listeners.clear(); });
})();
