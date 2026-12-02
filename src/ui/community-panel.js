'use strict';
window.KennedCommunityPanel = {
  create({ call, data, navigate }) {
    let dirty = false, identity = '';
    const frame = () => document.querySelector('#community-frame');
    const send = (target, value) => target?.postMessage({ channel: 'kenned-community', ...value }, '*');
    const receive = async event => {
      const current = frame();
      if (!current || event.source !== current.contentWindow || event.data?.channel !== 'kenned-community') return;
      const request = event.data;
      if(request.kind==='ready'){send(event.source,{kind:'update',theme:document.body.dataset.theme||'light'});return;}
      if (request.kind === 'dirty') { dirty = request.value === true; return; }
      if (request.kind === 'connection') { navigate('settings'); return; }
      if (request.kind !== 'call' || typeof request.id !== 'string' || request.id.length > 80 || typeof request.action !== 'string') return;
      const target = event.source;
      try {
        const result = await call('communityCall', { action: request.action, payload: request.payload || {} });
        if (frame()?.contentWindow === target) send(target, { kind: 'result', id: request.id, result });
      } catch (error) {
        if (frame()?.contentWindow === target) send(target, { kind: 'result', id: request.id, error: { message: error.message || 'Operação não concluída.', code: error.code || 'COMMUNITY_ERROR' } });
      }
    };
    window.addEventListener('message', receive);
    window.addEventListener('pagehide', () => window.removeEventListener('message', receive), { once: true });
    return {
      render() { return '<section class="community-shell"><div class="community-heading"><div><span class="eyebrow">MESMA CONTA · FILA COORDENADA</span><h1>Painel de Automação</h1><p>Convites da comunidade, contatos autorizados e acompanhamento independente dos disparos.</p></div></div><iframe id="community-frame" src="../community/ui/index.html" title="Painel de Automação Comunidade" sandbox="allow-scripts allow-same-origin allow-modals allow-forms" referrerpolicy="no-referrer"></iframe></section>'; },
      shouldPreserveDOM() { return !!frame(); },
      hasUnsaved() { return dirty; },
      reset() { dirty = false; frame()?.remove(); },
      sync(snapshot) {
        const next = `${snapshot.auth?.user?.id || ''}:${snapshot.storageMode || ''}`;
        if (identity && identity !== next || snapshot.licenseOnly || !snapshot.auth?.authenticated) this.reset();
        identity = next;
        if (frame()) { send(frame().contentWindow, { kind: 'update', theme: document.body.dataset.theme || snapshot.settings?.theme || 'light' }); }
      }
    };
  }
};
