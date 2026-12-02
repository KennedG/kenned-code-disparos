'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {EventEmitter}=require('node:events');
const {createAppService}=require('../src/backend/service.cjs');
const {createStore,seed}=require('../src/core/store.cjs');
const {createStore:createCommunityStore}=require('../src/community/core/store.cjs');
const {createLicenseFixture}=require('./fixtures/license.cjs');
const {Scheduler}=require('../src/core/scheduler.cjs');
const {SharedCommunityAdapter,outcome}=require('../src/community/shared-adapter.cjs');
const {InviteQueue}=require('../src/community/core/queue.cjs');
const {validateCampaign}=require('../src/community/core/models.cjs');
const PASSWORD='Senha-Segura-Integracao-2026';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function fixture(t,{legacy=null}={}){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kenned-integrado-'));let at=Date.now();
 const store=await createStore(dir);seed(store);store.setSetting('integrationMode','simulated');store.close();
 const licensing=createLicenseFixture({clock:()=>at}),native=[];
 const service=await createAppService({dir,licenseService:licensing,runtimePlatform:'linux',now:()=>at,host:async(action,payload)=>{native.push({action,payload});return action==='legacyCommunityPath'?legacy:{canceled:true};}});
 await service.call('setupOwner',{name:'Dono autorizado de teste',username:'dono',password:PASSWORD});
 const call=(action,payload={})=>service.call('communityCall',{action,payload});
 t.after(async()=>{await service.shutdown();fs.rmSync(dir,{recursive:true,force:true});});
 return{dir,service,licensing,call,native,advance(ms){at+=ms;}};
}
async function setupCampaign(f,{index=0,intervalValue=3}={}){
 await f.call('refreshGroups');const groups=await f.call('listGroups'),group=groups.items[index];assert(group);
 await f.call('refreshParticipants',{groupId:group.id});
 const contacts=await f.call('listContacts');assert.equal(contacts.total,3);
 assert(contacts.items.every(c=>!c.authorized));
 const contact=contacts.items[index];await f.call('updateContact',{id:contact.id,changes:{authorized:true,consentNote:'Autorização explícita para o convite controlado'}});
 const campaign=await f.call('saveCampaign',{campaign:{name:`Convite controlado ${index}`,groupIds:[group.id],contactIds:[contact.id],message:'Olá {nome}\n{link_comunidade}',communityLink:'https://chat.whatsapp.com/ControlledTestOnly',intervalValue,intervalUnit:'seconds',dailyLimit:20,executionLimit:20}});
 const preview=await f.call('previewCampaign',{id:campaign.id});assert.equal(preview.total,1);
 const run=await f.call('activateCampaign',{id:campaign.id,previewToken:preview.token});
 return{campaign,run,contact,group};
}
test('one app uses the same connection, groups and manual disconnect for both panels',async t=>{
 const f=await fixture(t),root=f.service.snapshot(),community=await f.call('snapshot');
 assert.equal(root.connection.mode,'simulated');assert.equal(community.connection.state,root.connection.state);assert.equal(community.sharedConnection,true);
 await f.call('refreshGroups');assert.deepEqual((await f.call('listGroups')).items.map(g=>g.id).sort(),root.groups.map(g=>g.id).sort());
 await f.service.call('disconnect');assert.equal((await f.call('snapshot')).connection.state,'disconnected');
 await f.service.call('connect');assert.equal((await f.call('snapshot')).connection.state,'connected');
 assert.equal(fs.existsSync(path.join(f.dir,'community','credentials')),false);
 for(let i=0;i<6;i++)await f.call('snapshot');
 assert.equal((await f.call('snapshot')).connection.ownAccountId,f.service.snapshot().connection.ownAccountId);
});
test('activation is idempotent, invite proof persists after restart and visible history deletion cannot permit resending',async t=>{
 const f=await fixture(t),{campaign}=await setupCampaign(f);
 const preview=await f.call('previewCampaign',{id:campaign.id}); // a running campaign cannot start twice even with another preview
 await assert.rejects(f.call('activateCampaign',{id:campaign.id,previewToken:preview.token}),/execução ativa|pausada/i);
 // Queue clock recovery requires a real configured interval after startup.
 f.advance(4000);await pause(1100);
 const history=await f.call('listHistory');assert.equal(history.total,1);assert.equal(history.items[0].status,'accepted');assert.equal(history.items[0].confirmationScope,'simulation-only');
 await f.call('clearHistory',{confirmation:'APAGAR'});assert.equal((await f.call('listHistory')).total,0);
 const duplicate=await f.call('duplicateCampaign',{id:campaign.id});assert.equal((await f.call('previewCampaign',{id:duplicate.id})).total,0);
 await f.service.shutdown();
 const restarted=await createAppService({dir:f.dir,licenseService:createLicenseFixture(),runtimePlatform:'linux',host:async()=>({canceled:true})});
 try{await restarted.call('login',{username:'dono',password:PASSWORD});const call=(a,p)=>restarted.call('communityCall',{action:a,payload:p});assert.equal((await call('previewCampaign',{id:duplicate.id})).total,0);}finally{await restarted.shutdown();}
});
test('local campaign pause and local stop do not pause Disparo; global stop blocks both and expiry revokes backend access',async t=>{
 const f=await fixture(t),{campaign}=await setupCampaign(f),rootBefore=f.service.snapshot().campaigns;
 await f.call('pauseCampaign',{id:campaign.id});assert.equal((await f.call('listCampaigns')).items[0].status,'paused');assert.deepEqual(f.service.snapshot().campaigns,rootBefore);
 await f.call('stopAll');assert.equal(f.service.snapshot().automation.stopped,false);
 await f.service.call('stopAll');assert.equal(f.service.snapshot().automation.stopped,true);assert.equal((await f.call('snapshot')).queue.automationStopped,true);
 await assert.rejects(f.call('resumeAutomation'),/parada geral/i);
 await f.service.call('resumeAutomation');await f.call('resumeAutomation');assert.notEqual((await f.call('listCampaigns')).items[0].status,'active');
 f.licensing.set({allowed:false,status:'expired',reasonCode:'LICENSE_EXPIRED',expiresAt:Date.now()-1000});await pause(10);
 await assert.rejects(f.call('snapshot'),/licença|vencid|ativ/i);assert.equal(f.service.snapshot().licenseOnly,true);
});
test('backend rejects unauthenticated and own-scope access and independent connection settings',async t=>{
 const f=await fixture(t);await assert.rejects(f.call('saveSettings',{settings:{integrationMode:'whatsapp'}}),/área comum/i);
 await assert.rejects(f.call('windowQuit'),/não permitida/i);
 await f.service.call('createUser',{user:{name:'Vendedor',username:'vendedor',password:PASSWORD,roleId:'role-seller',requirePasswordChange:false}});
 await f.service.call('logout');await assert.rejects(f.call('snapshot'),/login/i);
 await f.service.call('login',{username:'vendedor',password:PASSWORD});await assert.rejects(f.call('snapshot'),{code:'AUTH_DENIED'});
});
test('legacy database import preserves both modes, templates and ledger, pauses jobs, and never modifies the original',async t=>{
 const legacyDir=fs.mkdtempSync(path.join(os.tmpdir(),'community-legacy-'));t.after(()=>fs.rmSync(legacyDir,{recursive:true,force:true}));
 const old=createCommunityStore(legacyDir);old.setMode('simulated');
 const contact=old.save('contacts',{id:'legacy-contact',externalId:'5511900000999@s.whatsapp.net',phone:'5511900000999',name:'Legítimo',authorized:true,authorizedAt:Date.now(),consentNote:'Autorização registrada no aplicativo anterior'});old.markRecipient(contact,'old-job','accepted',{at:Date.now(),messageId:'OLD-ACCEPTED'});
 old.save('templates',{id:'legacy-template',name:'Meu modelo',message:'Olá {link_comunidade}'});old.save('campaigns',{id:'legacy-campaign',name:'Preservada',status:'active'});
 old.setMode('whatsapp');old.save('contacts',{id:'real-contact',phone:'5511900000888',name:'Contato real'});old.close();const original=fs.readFileSync(path.join(legacyDir,'automacao-comunidade.sqlite'));
 const f=await fixture(t,{legacy:path.join(legacyDir,'automacao-comunidade.sqlite')});
 assert.equal((await f.call('listTemplates')).items[0].id,'legacy-template');assert.equal((await f.call('listCampaigns')).items[0].status,'paused');
 assert.equal((await f.call('listContacts')).items[0].previouslyInvited,true);assert.equal((await f.call('snapshot')).queue.automationStopped,true);
 assert(fs.readdirSync(path.join(f.dir,'backups')).some(n=>n.startsWith('automacao-original-')));assert(f.native.some(n=>n.action==='disableLegacyCommunityStartup'));
 assert.equal(Buffer.compare(original,fs.readFileSync(path.join(legacyDir,'automacao-comunidade.sqlite'))),0);
 await f.service.call('saveSettings',{settings:{integrationMode:'whatsapp',unofficialAcknowledged:true}});assert.equal((await f.call('listContacts')).items[0].id,'real-contact');
 await f.service.shutdown();const reopened=await createAppService({dir:f.dir,licenseService:createLicenseFixture(),runtimePlatform:'linux',host:async action=>action==='legacyCommunityPath'?path.join(legacyDir,'automacao-comunidade.sqlite'):{canceled:true}});try{await reopened.call('login',{username:'dono',password:PASSWORD});const c=await reopened.call('communityCall',{action:'listContacts'});assert.equal(c.items[0].id,'real-contact');}finally{await reopened.shutdown();}
});
async function controlled(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shared-submission-'));const store=createCommunityStore(dir);const settings=new Map();let time=Date.now();
 const rootStore=await createStore(path.join(dir,'disparo'));seed(rootStore);
 const adapter=new EventEmitter();adapter.status={state:'connected',ready:true,mode:'simulated'};adapter.minimumSpacingSeconds=0.001;adapter.getConnectionReadiness=()=>({ready:true});adapter.reconcile=async id=>({status:'uncertain',messageId:id});adapter.listGroups=async()=>[];
 const scheduler=new Scheduler({store:rootStore,adapter,now:()=>time,sleep:async ms=>{time+=ms;}});
 const facade=new SharedCommunityAdapter({adapter,scheduler,assertSend:()=>{}});
 t.after(async()=>{facade.close();await scheduler.shutdown();store.close();rootStore.close();fs.rmSync(dir,{recursive:true,force:true});});
 return{store,scheduler,facade,adapter,advance:n=>{time+=n},now:()=>time};
}
test('campaign and community submissions share one transport turn, spacing and stable origin; aborting queued work cannot submit later',async t=>{
 const f=await controlled(t);let release;const first=f.scheduler.runExternalSubmission(async()=>{await new Promise(r=>release=r);return 'disparo';});await pause(1);
 let sent=0;f.adapter.sendPrivate=async(_phone,_text,options)=>{options.beforeSubmit();sent++;return{status:'confirmed',messageId:options.clientMessageId,confirmationScope:'controlled-ack'};};
 const abort=new AbortController();const queued=f.facade.sendInvite({phone:'5511900000001'},'convite',{jobId:'j1',clientMessageId:'AC1',signal:abort.signal,beforeSubmit(){}});abort.abort();await assert.rejects(queued,/cancelad|interromp/i);
 release();assert.equal(await first,'disparo');await pause(2);assert.equal(sent,0);
 const turn=f.scheduler._acquireSubmissionTurn('campaign',new AbortController().signal);let turnRelease=await turn;const invite=f.facade.sendInvite({phone:'5511900000001'},'convite',{jobId:'j2',clientMessageId:'AC2',beforeSubmit(){}});await pause(2);assert.equal(sent,0);turnRelease();assert.equal((await invite).status,'accepted');assert.equal(sent,1);
});
test('uncertain community send frees shared queue; late authenticated delivery is recorded without duplicate submission',async t=>{
 const f=await controlled(t);let resolve;f.adapter.sendPrivate=async(_p,_t,o)=>{o.beforeSubmit();return new Promise(r=>resolve=r);};
 const receipts=[];f.facade.on('receipt',r=>receipts.push(r));f.scheduler.attemptTimeoutMs=15;
 // Explicit wrapper bound for this isolated timeout exercise.
 const run=f.scheduler.runExternalSubmission(attempt=>f.adapter.sendPrivate('5511900000001','x',{beforeSubmit:attempt.beforeSubmit}),{timeoutMs:15,onLateResult:r=>f.facade.emit('receipt',outcome(r))});
 await assert.rejects(run,{code:'SUBMISSION_TIMEOUT'});assert.equal(await f.scheduler.runExternalSubmission(async()=>42),42);
 resolve({status:'confirmed',messageId:'LATE1',confirmationScope:'whatsapp-delivered',delivered:true});await pause(2);assert.equal(receipts[0].status,'delivered');
 const before=f.adapter.listenerCount('status');for(let i=0;i<8;i++)f.facade.setSource(f.adapter);assert.equal(f.adapter.listenerCount('status'),before);f.facade.close();assert.equal(f.adapter.listenerCount('status'),before-1);
});
test('receipt conversion never calls queued, uncertain or acceptance a delivery confirmation',()=>{
 assert.equal(outcome({status:'queued'}).status,'queued');assert.equal(outcome({status:'uncertain'}).status,'uncertain');assert.equal(outcome({status:'confirmed',confirmationScope:'whatsapp-server'}).status,'accepted');assert.equal(outcome({status:'confirmed',confirmationScope:'whatsapp-read'}).status,'delivered');
});

test('production participant query uses real group IDs and authenticated mappings; unresolved LIDs never become phones',async()=>{
 const {WhatsAppAdapter}=require('../src/adapters/whatsapp.cjs');
 const source=Object.create(WhatsAppAdapter.prototype);source.contacts=new Map();source.generation=1;
 source.getConnectionReadiness=()=>({ready:true});source._ownAccount=()=>({id:'5511900000001@s.whatsapp.net',phone:'5511900000001'});source._boundedControl=async fn=>fn();
 source.socket={groupMetadata:async id=>({id,participants:[
  {id:'5511900000001@s.whatsapp.net',notify:'Eu'},
  {id:'200000000001@lid',notify:'Com vínculo'},
  {id:'200000000002@lid',notify:'Sem telefone'},
  {id:'200000000003@lid',phoneNumber:'5511900000003@s.whatsapp.net'}
 ]}),signalRepository:{lidMapping:{getPNForLID:async id=>id==='200000000001@lid'?'5511900000002@s.whatsapp.net':id==='200000000003@lid'?'5511900000004@s.whatsapp.net':null}}};
 const result=await source.listParticipants('120000000000001@g.us');assert.equal(result[0].self,true);assert.equal(result[1].phone,'5511900000002');assert.equal(result[2].phone,null);assert.equal(result[3].phone,null);assert.equal(result[3].ambiguous,true);
 await assert.rejects(source.listParticipants('Nome do grupo'),{code:'WA_INVALID_GROUP'});
});

test('migration runs once across real/simulated mode even when the initially selected partition has only new templates',async t=>{
 const legacyDir=fs.mkdtempSync(path.join(os.tmpdir(),'community-real-only-'));t.after(()=>fs.rmSync(legacyDir,{recursive:true,force:true}));
 const original=createCommunityStore(legacyDir);original.save('contacts',{id:'legacy-real-only',phone:'5511900000777',name:'Legado real'});original.close();
 const legacy=path.join(legacyDir,'automacao-comunidade.sqlite'),f=await fixture(t,{legacy});
 await f.call('saveTemplate',{template:{name:'Criado depois da integração',message:'Meu texto novo {link_comunidade}'}});await f.service.shutdown();
 const reopened=await createAppService({dir:f.dir,licenseService:createLicenseFixture(),runtimePlatform:'linux',host:async action=>action==='legacyCommunityPath'?legacy:{canceled:true}});
 try{await reopened.call('login',{username:'dono',password:PASSWORD});const result=await reopened.call('communityCall',{action:'listTemplates'});assert.equal(result.items[0].name,'Criado depois da integração');assert.equal(result.total,1);}finally{await reopened.shutdown();}
});
