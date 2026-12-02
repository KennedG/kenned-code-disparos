'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),{EventEmitter}=require('node:events');
const {resolveProtocolVersion,VERSION_URL,RELEASE_PROTOCOL_VERSION}=require('../src/core/whatsapp-protocol-version.cjs');
const {WhatsAppAdapter}=require('../src/adapters/whatsapp.cjs');
const {createAppService}=require('../src/backend/service.cjs');
const {createStore,seed}=require('../src/core/store.cjs');
const {createLicenseFixture}=require('./fixtures/license.cjs');
const PASSWORD='Senha-Segura-QR-2026';
const response=(version=[2,3000,1056491763])=>({ok:true,text:async()=>`// A new line above does not break parsing\nexport const version = [${version.join(', ')}];`});
const prefs=()=>{const values=new Map();return{getSetting:(k,d)=>values.get(k)??d,setSetting:(k,v)=>values.set(k,v),values}};

test('QR protocol uses the current Baileys version and caches a bounded public tuple, without changing application version',async()=>{
 const store=prefs();let calls=0;const result=await resolveProtocolVersion({store,bundled:[2,3000,1],fetchImpl:async(url,opts)=>{calls++;assert.equal(url,VERSION_URL);assert.equal(opts.redirect,'error');return response();}});
 assert.deepEqual(result.version,[2,3000,1056491763]);assert.equal(result.source,'baileys-upstream');
 const cached=await resolveProtocolVersion({store,bundled:[2,3000,1],fetchImpl:async()=>{throw new Error('No duplicate request')}});assert.equal(calls,1);assert.equal(cached.source,'verified-cache');
});
test('expired or future protocol cache is refreshed, and malformed data cannot select an invented version',async()=>{
 for(const at of [1,Date.now()+86400000]){const store=prefs();store.setSetting('wa.protocolVersionCache',{at,version:[2,3000,1]});const r=await resolveProtocolVersion({store,bundled:[2,3000,2],fetchImpl:async()=>response()});assert.deepEqual(r.version,[2,3000,1056491763]);}
 for(const version of [[99,3000,1],[2,3000,9007199254740991]]){const diagnostics=[];const r=await resolveProtocolVersion({bundled:[2,3000,2],fetchImpl:async()=>response(version),diagnostic:code=>diagnostics.push(code)});assert.deepEqual(r.version,[...RELEASE_PROTOCOL_VERSION]);assert.deepEqual(diagnostics,['WA_PROTOCOL_VERSION_FALLBACK']);}
});
test('protocol lookup is bounded and cancelled; network failure is a diagnostic fallback, not a QR success',async()=>{
 let signal;const diagnostics=[];const r=await resolveProtocolVersion({bundled:[2,3000,2],timeoutMs:15,fetchImpl:async(_url,options)=>{signal=options.signal;return new Promise(()=>{})},diagnostic:code=>diagnostics.push(code)});
 assert.equal(signal.aborted,true);assert.equal(r.source,'release-fallback');assert.equal(diagnostics[0],'WA_PROTOCOL_VERSION_FALLBACK');
 const controller=new AbortController();controller.abort();await assert.rejects(resolveProtocolVersion({bundled:[2,3000,2],signal:controller.signal,fetchImpl:async()=>response()}),{code:'VERSION_CANCELLED'});
});
async function adapterFixture(t){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'qr-recovery-'));let socket,options;
 const library={BufferJSON:{replacer:(_k,v)=>v,reviver:(_k,v)=>v},initAuthCreds:()=>({registered:false}),DisconnectReason:{loggedOut:401,restartRequired:515},proto:{Message:{AppStateSyncKeyData:{fromObject:v=>v}}},DEFAULT_CONNECTION_CONFIG:{version:[2,3000,1]},default:config=>{options=config;socket={ev:new EventEmitter(),ws:new EventEmitter(),end(){},logout:async()=>{}};return socket;}};
 const safeStorage={isEncryptionAvailable:()=>true,encryptString:async s=>Buffer.from('protected:'+s),decryptString:async b=>{if(!b.toString().startsWith('protected:'))throw new Error('bad protected file');return b.toString().slice(10)}};
 const store={dir,...prefs()},adapter=new WhatsAppAdapter({store,credentialsDir:path.join(dir,'credentials'),safeStorage,loadLibrary:async()=>library,runtimePlatform:'win32',protocolVersionResolver:async()=>({version:[2,3000,1056491763],source:'controlled-current'})});
 t.after(async()=>{await adapter.disconnect();await fs.rm(dir,{recursive:true,force:true})});return{dir,store,library,adapter,get socket(){return socket},get options(){return options}};
}
test('socket receives resolved protocol; QR image is published without false connected state or leaking its content in diagnostics',async t=>{
 const f=await adapterFixture(t),diagnostics=[];f.adapter.on('transportDiagnostic',r=>diagnostics.push(r));await f.adapter.connect();assert.deepEqual(f.options.version,[2,3000,1056491763]);
 await f.adapter._connectionUpdate({qr:'CONTROLLED_QR_SECRET_NEVER_LOG'},f.socket,f.adapter.generation);
 assert(f.adapter.status.qr.startsWith('data:image/png;base64,'));assert.equal(f.adapter.status.ready,false);assert.equal(f.adapter.status.state,'connecting');assert(diagnostics.some(r=>r.code==='WA_QR_READY'));assert(!JSON.stringify(diagnostics).includes('CONTROLLED_QR_SECRET_NEVER_LOG'));
});
test('405 invalidates cached protocol and preserves a clear error code for the next recovery',async t=>{
 const f=await adapterFixture(t);await f.adapter.connect();f.store.setSetting('wa.protocolVersionCache',{version:[2,3000,1],at:Date.now()});await f.adapter._connectionUpdate({connection:'close',lastDisconnect:{error:{output:{statusCode:405}}}},f.socket,f.adapter.generation);
 assert.equal(f.store.values.get('wa.protocolVersionCache'),null);assert.equal(f.adapter.status.errorCode,'WA_405');assert.equal(f.adapter.status.state,'disconnected');
});
test('unreadable Windows session is preserved until explicit recovery; recovery archives only encrypted WhatsApp data',async t=>{
 const f=await adapterFixture(t);await fs.mkdir(path.join(f.dir,'credentials'));const original=Buffer.from('protected bytes from another Windows account');const session=path.join(f.dir,'credentials','session.dpapi');await fs.writeFile(session,original);await fs.writeFile(path.join(f.dir,'mega.sqlite'),'KEEP_DATABASE');await fs.writeFile(path.join(f.dir,'license.json'),'KEEP_LICENSE');
 await assert.rejects(f.adapter.connect(),{code:'WA_SESSION_UNREADABLE'});assert.deepEqual(await fs.readFile(session),original);
 const reset=await f.adapter.prepareNewQr();assert.equal(reset.encryptedBackupCreated,true);const archived=(await fs.readdir(path.join(f.dir,'credentials'))).filter(x=>x.startsWith('session-before-new-qr-'));assert.equal(archived.length,1);assert.deepEqual(await fs.readFile(path.join(f.dir,'credentials',archived[0])),original);assert.equal(await fs.readFile(path.join(f.dir,'mega.sqlite'),'utf8'),'KEEP_DATABASE');assert.equal(await fs.readFile(path.join(f.dir,'license.json'),'utf8'),'KEEP_LICENSE');
 await f.adapter.connect();assert.equal(f.options.auth.creds.registered,false);
});
test('disconnect during preparation prevents the old operation from creating a late socket',async t=>{
 const f=await adapterFixture(t);let release,calls=0;const original=f.library.default;f.library.default=c=>{calls++;return original(c)};f.adapter.loadLibrary=()=>new Promise(r=>release=r);
 const pending=f.adapter.connect();await new Promise(r=>setImmediate(r));await f.adapter.disconnect();release(f.library);await pending;assert.equal(calls,0);assert.equal(f.adapter.socket,null);assert.equal(f.adapter.status.state,'disconnected');
});
async function backendFixture(t,{answer=1}={}){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'backend-new-qr-'));const store=await createStore(dir);seed(store);store.setSetting('integrationMode','whatsapp');store.saveCampaign({id:'keep-qr-campaign',name:'Campanha preservada',state:'draft',mode:'repeat',intervalMinutes:10,spacingSeconds:5,schedule:{days:[0,1,2,3,4,5,6],startTime:'08:00',endTime:'18:00'},dailyRoundLimit:0,dailySendLimit:0,groupIds:[],items:[{id:'keep-qr-text',type:'text',text:'Mensagem que deve permanecer'}],groupOverrides:{},nextRunAt:null,roundIndex:0});store.saveEntity('contacts',{id:'keep-contact',name:'Contato de teste preservado',phone:'5511900000999'});store.close();
 const oldConnect=WhatsAppAdapter.prototype._connect,oldProtection=WhatsAppAdapter.prototype._ensureProtection;let starts=0;
 WhatsAppAdapter.prototype._ensureProtection=async()=>{};WhatsAppAdapter.prototype._connect=async function(){starts++;this._status('connecting','Aguardando QR de teste.');return this.status;};
 const service=await createAppService({dir,licenseService:createLicenseFixture(),host:async(action)=>action==='showMessageBox'?{response:answer}:{canceled:true},runtimePlatform:'linux'});
 await service.call('setupOwner',{name:'Dono de teste',username:'dono.qr',password:PASSWORD});await fs.mkdir(path.join(dir,'credentials'),{recursive:true});await fs.writeFile(path.join(dir,'credentials','session.dpapi'),'ENCRYPTED_TEST_SESSION');
 t.after(async()=>{await service.shutdown();WhatsAppAdapter.prototype._connect=oldConnect;WhatsAppAdapter.prototype._ensureProtection=oldProtection;await fs.rm(dir,{recursive:true,force:true});});return{dir,service,starts:()=>starts};
}
test('new QR backend stops both modules, keeps registration data and requires explicit resume after pairing',async t=>{
 const f=await backendFixture(t),before=f.service.snapshot();const r=await f.service.call('prepareNewWhatsAppQr');assert.equal(r.encryptedBackupCreated,true);assert.equal(r.automaticResume,false);assert.equal(f.starts(),1);assert.equal(f.service.snapshot().automation.stopped,true);assert.equal(before.campaigns.length,1);assert.deepEqual(f.service.snapshot().campaigns,before.campaigns);assert.deepEqual(f.service.snapshot().contacts,before.contacts);assert.equal((await f.service.call('communityCall',{action:'snapshot'})).queue.automationStopped,true);
});
test('cancelled new QR confirmation does not stop work or move the protected session',async t=>{
 const f=await backendFixture(t,{answer:0});const r=await f.service.call('prepareNewWhatsAppQr');assert.equal(r.cancelled,true);assert.equal(f.starts(),0);assert.equal(await fs.readFile(path.join(f.dir,'credentials','session.dpapi'),'utf8'),'ENCRYPTED_TEST_SESSION');assert.equal(f.service.snapshot().automation.stopped,false);
});
test('new QR backend rejects callers without connection and automation permissions',async t=>{
 const f=await backendFixture(t);await f.service.call('createUser',{user:{name:'Vendedor',username:'vendedor.qr',password:PASSWORD,roleId:'role-seller',requirePasswordChange:false}});await f.service.call('logout');await f.service.call('login',{username:'vendedor.qr',password:PASSWORD});await assert.rejects(f.service.call('prepareNewWhatsAppQr'),{code:'AUTH_DENIED'});assert.equal(f.starts(),0);assert.equal(await fs.readFile(path.join(f.dir,'credentials','session.dpapi'),'utf8'),'ENCRYPTED_TEST_SESSION');
});
