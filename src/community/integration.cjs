'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { createService } = require('./backend/service.cjs');
const { SharedCommunityAdapter } = require('./shared-adapter.cjs');

// Reuse existing backend permissions. Contacts/campaigns in the imported
// application have no per-seller ownership, so own-scope roles cannot see them.
const permissions = {
  snapshot: 'campaign.view', listCampaigns: 'campaign.view', listRuns: 'campaign.view', previewCampaign: 'campaign.view',
  saveCampaign: 'campaign.edit', duplicateCampaign: 'campaign.create', deleteCampaign: 'campaign.delete',
  activateCampaign: 'campaign.start', resumeCampaign: 'campaign.start', pauseCampaign: 'campaign.pause', stopCampaign: 'campaign.stop',
  stopAll: 'automation.control', resumeAutomation: 'automation.control',
  listGroups: 'groups.view', refreshGroups: 'groups.view', refreshParticipants: 'groups.view', listParticipants: 'contacts.view',
  listContacts: 'contacts.view', updateContact: 'contacts.edit', authorizeContacts: 'contacts.edit',
  listTemplates: 'media.view', saveTemplate: 'media.create', duplicateTemplate: 'media.create', deleteTemplate: 'media.delete',
  listHistory: 'history.view', clearHistory: 'history.clear', exportHistory: 'history.export', reconcileJob: 'history.view', retryJob: 'campaign.start',
  saveSettings: 'settings.edit', backup: 'settings.edit', restore: 'settings.edit', openDataFolder: 'settings.edit',
  connect: 'connection.manage', reconnect: 'connection.manage', disconnect: 'connection.manage', testConnection: 'connection.manage',
  testSimulation: 'settings.edit'
};
function assertCommunityAccess(auth, store, actorId, permission) {
  for(const required of new Set([permission,'campaign.view','contacts.view','groups.view','connection.view']))auth.assertFor(actorId,required);
  const actor = store.getEntity('users', actorId), role = actor && store.getEntity('roles', actor.roleId);
  if (!actor || actor.active === false || (!role?.isOwner && (actor.campaignScope || role?.campaignScope || 'own') !== 'all'))
    throw Object.assign(new Error('Automação exige um usuário ativo com acesso a todas as campanhas. Revise o perfil em Usuários.'), { code: 'AUTH_DENIED' });
}

async function createIntegratedCommunity({ dir, adapter, scheduler, auth, store, automation, assertLicense, host, connect, disconnect, now, mode }) {
  let service, facade;
  const authorize = (action, payload, actorId) => {
    if (!permissions[action]) throw Object.assign(new Error('Ação da Automação não permitida.'), { code: 'COMMUNITY_ACTION_DENIED' });
    assertLicense(`community.${action}`);
    if (auth.currentUser()?.id !== actorId) throw Object.assign(new Error('A sessão de acesso mudou. Entre novamente.'), { code: 'AUTH_DENIED' });
    assertCommunityAccess(auth, store, actorId, action === 'saveCampaign' && !payload.campaign?.id && !payload.id ? 'campaign.create' : permissions[action]);
    if (['activateCampaign', 'resumeCampaign', 'retryJob', 'resumeAutomation'].includes(action) && automation.isStopped())
      throw Object.assign(new Error('Retome primeiro o sistema na parada geral do Disparo.'), { code: 'AUTOMATION_STOPPED' });
  };
  const assertJob = id => {
    assertLicense('community.send');
    if (automation.isStopped()) throw Object.assign(new Error('Parada geral ativa.'), { code: 'AUTOMATION_STOPPED', submitted: false });
    const job = service?.store.get('jobs', id), run = job && service.store.get('runs', job.runId);
    if (!run?.integrationActorId) throw Object.assign(new Error('Execução importada: revise e retome com um usuário autorizado.'), { code: 'COMMUNITY_ACTOR_REQUIRED', submitted: false });
    assertCommunityAccess(auth, store, run.integrationActorId, 'campaign.start');
  };
  const native = async (action, payload) => {
    if (action === 'dialogs.saveBackup' || action === 'dialogs.saveHistory') {
      const result = await host('showSaveDialog', { title: action === 'dialogs.saveBackup' ? 'Backup da Automação' : 'Exportar histórico da Automação', defaultPath: payload.suggestedName, filters: [{ name: 'Arquivo', extensions: [action === 'dialogs.saveBackup' ? 'sqlite' : 'json'] }] });
      return result.canceled ? null : result.filePath;
    }
    if (action === 'dialogs.openBackup') {
      const result = await host('showOpenDialog', { title: 'Importar ou restaurar dados da Automação Comunidade', properties: ['openFile'], filters: [{ name: 'Backup Automação Comunidade', extensions: ['sqlite'] }] });
      return result.canceled ? null : result.filePaths[0];
    }
    if (action === 'openDataFolder') return host('openDataFolder');
    throw Object.assign(new Error('Configuração disponível na área comum do Disparo.'), { code: 'SHARED_SETTINGS_ONLY' });
  };
  let legacyPath = null;
  try { legacyPath = await host('legacyCommunityPath', {}); } catch { /* Explicit restore remains available. */ }
  // The desktop returns only the fixed legacy DB path, never credentials.
  if (typeof legacyPath !== 'string' || !fs.existsSync(legacyPath)) legacyPath = null;
  const communityDir = path.join(dir, 'community');
  if (legacyPath && !fs.existsSync(path.join(communityDir, 'automacao-comunidade.sqlite'))) {
    // A consistent read-only SQLite snapshot, including committed WAL content,
    // is preserved before importing. The original application data is untouched.
    const { DatabaseSync } = require('node:sqlite');
    const target = path.join(dir, 'backups', `automacao-original-${now()}-${require('node:crypto').randomUUID()}.sqlite`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const db = new DatabaseSync(legacyPath, { readOnly: true });
    try { db.prepare('VACUUM INTO ?').run(target); } finally { db.close(); }
  }
  try {
    service = await createService({ dir: communityDir, initialMode: mode, now, host: native, legacyPath, authorize,
      guard: job => assertJob(job?.id),
      adapterFactory: () => (facade = new SharedCommunityAdapter({ adapter, scheduler, assertSend: assertJob, isBlocked: () => automation.isStopped(), connect, disconnect }))
    });
  } catch (error) { facade?.close(); throw error; }
  const imported = service.store.getIntegrationState();
  if (imported?.source && !imported.legacyStartupDisabled) {
    try {
      const result = await host('disableLegacyCommunityStartup', {});
      if (result?.disabled === true) service.store.setIntegrationState({ ...imported, legacyStartupDisabled: true });
    } catch {
      service.store.diagnostics({ at: now(), stage: 'integration.startup', code: 'LEGACY_STARTUP_REVIEW', description: 'Confira os aplicativos de inicialização do Windows e desative a Automação Comunidade independente. A conexão deve ser iniciada apenas pelo Disparo.' });
    }
  }
  const unregister = automation.register('community', () => service.systemCall('stopAll'));
  return {
    service, call: (action, payload, actorId) => service.call(action, payload, actorId),
    async changeAdapter(next, nextMode) { await service.changeSharedMode(nextMode); facade.setSource(next); service.notifySharedChange(); },
    async prepareModeChange() { await service.prepareSharedChange(); },
    async shutdown() { unregister(); await service.shutdown(); }
  };
}
module.exports = { createIntegratedCommunity, assertCommunityAccess, permissions };
