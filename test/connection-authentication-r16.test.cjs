'use strict';
// Production adapter with isolated storage and controlled protocol sockets.
// These tests do not authenticate a real account or contact real recipients.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {EventEmitter}=require('node:events');
const {WhatsAppAdapter}=require('../src/adapters/whatsapp.cjs');
const turn=()=>new Promise(r=>setImmediate(r));
async function fixture(t,{probe=async()=>({tag:'iq',attrs:{type:'result'}}),legacy=true,timeout=80}={}){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'kc-auth-r16-')),diagnostics=[],settings=new Map();let socket,probes=0,blocklistReads=0;
 const library={BufferJSON:{replacer:(_k,v)=>v,reviver:(_k,v)=>v},initAuthCreds:()=>({registered:true}),default:()=>{
  socket={user:{id:'5511999990001@s.whatsapp.net'},ws:new EventEmitter(),ev:new EventEmitter(),ended:0,end(){this.ended++;},logout:async()=>{},sendMessage:()=>{throw Error('Real/test sends are forbidden');},query:async(node,deadline)=>{assert.equal(node.attrs.xmlns,'w:p');assert.equal(node.content[0].tag,'ping');assert(deadline>0&&deadline<=15000);return probe(++probes);},
  ...(legacy?{fetchBlocklist:async()=>{blocklistReads++;throw Object.assign(Error('Unrelated block-list service failure'),{statusCode:403});}}:{})};socket.ws.isOpen=true;return socket;
 }};
 const adapter=new WhatsAppAdapter({store:{dir,getSetting:(k,f)=>settings.get(k)??f,setSetting:(k,v)=>settings.set(k,v)},credentialsDir:dir,runtimePlatform:'win32',safeStorage:{isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s),decryptString:b=>b.toString()},loadLibrary:async()=>library,controlTimeoutMs:timeout});
 adapter.on('transportDiagnostic',r=>diagnostics.push(r));
 t.after(async()=>{await adapter.disconnect();await fs.rm(dir,{recursive:true,force:true});});
 await adapter.connect();
 return {adapter,socket,dir,diagnostics,settings,get probes(){return probes;},get blocklistReads(){return blocklistReads;},open:(pending=true)=>adapter._connectionUpdate({connection:'open',receivedPendingNotifications:pending},socket,adapter.generation)};
}

test('R16 native authenticated ping works without a blocklist API; socket creation never means ready',async t=>{
 const f=await fixture(t,{legacy:false});
 assert.equal(f.adapter.status.ready,false);assert.match(f.adapter.status.detail,/Aguardando resposta/);
 await f.open();assert.equal(f.adapter.getConnectionReadiness().ready,true);assert.equal(f.probes,1);
 const created=f.diagnostics.find(r=>r.code==='WA_SOCKET_CREATED');assert.equal(created.detail.applicationRevision,require('../package.json').releaseRevision);
 assert(f.diagnostics.some(r=>r.code==='WA_AUTH_PROBE_CONFIRMED'));assert(f.diagnostics.some(r=>r.code==='WA_SESSION_OPERATIONAL'));
});

test('R16 unrelated blocklist failure cannot reject a session verified by the native protocol',async t=>{
 const f=await fixture(t);await f.open();assert.equal(f.adapter.status.state,'connected');assert.equal(f.blocklistReads,0);assert.equal(f.probes,1);
});

test('R16 one transient startup probe failure is retried without replacing or losing the session',async t=>{
 const f=await fixture(t,{probe:async attempt=>{if(attempt===1)throw Object.assign(Error('Temporary query failure'),{code:'ETIMEDOUT'});return{tag:'iq',attrs:{type:'result'}};}});
 const before=await fs.readFile(path.join(f.dir,'session.dpapi'));await f.open();
 assert.equal(f.probes,2);assert.equal(f.socket.ended,0);assert.equal(f.adapter.getConnectionReadiness().ready,true);
 assert.deepEqual(await fs.readFile(path.join(f.dir,'session.dpapi')),before);
 assert.equal(f.diagnostics.filter(r=>r.code==='WA_AUTH_PROBE_RETRY').length,1);
});

test('R16 repeated authentication failures preserve credentials and expose the actual stage without raw secrets',async t=>{
 const secret='token=DO_NOT_EXPOSE_THIS_TOKEN';
 const f=await fixture(t,{probe:async()=>{throw Object.assign(Error(secret),{code:'ECONNRESET'});}});
 const before=await fs.readFile(path.join(f.dir,'session.dpapi'));await f.open();
 assert.equal(f.adapter.status.errorCode,'WA_AUTH_PROBE_FAILED');assert.equal(f.adapter.getConnectionReadiness().ready,false);assert.equal(f.probes,2);
 const row=f.diagnostics.find(r=>r.code==='WA_AUTH_PROBE_FAILED');assert.equal(row.detail.errorCode,'ECONNRESET');assert.equal(row.traceId,f.diagnostics[0].traceId);
 assert(!JSON.stringify(f.diagnostics).includes(secret));assert.deepEqual(await fs.readFile(path.join(f.dir,'session.dpapi')),before);
});

test('R16 a server query deadline is not mislabeled as a group permission error',async t=>{
 const f=await fixture(t,{timeout:25,probe:async()=>new Promise(()=>{})});await f.open();
 assert.equal(f.probes,2);assert.equal(f.adapter.status.errorCode,'WA_AUTH_PROBE_FAILED');
 assert.equal(f.diagnostics.find(r=>r.code==='WA_AUTH_PROBE_FAILED').detail.errorCode,'WA_SERVER_PROBE_TIMEOUT');
});

test('R16 missing sync confirmation remains blocked and identifies sync as the failure stage',async t=>{
 const f=await fixture(t,{timeout:40});await f.open(false);
 assert.equal(f.adapter.status.errorCode,'WA_INITIAL_SYNC_TIMEOUT');assert.equal(f.adapter.status.ready,false);
 assert(f.diagnostics.some(r=>r.code==='WA_AUTH_PROBE_CONFIRMED'));assert(f.diagnostics.some(r=>r.code==='WA_SYNC_WAITING'));assert(!f.diagnostics.some(r=>r.code==='WA_SESSION_OPERATIONAL'));
});

test('R16 startup, manual test and health use the same authenticated protocol probe',async t=>{
 const f=await fixture(t);await f.open();
 assert.equal((await f.adapter.testConnection()).verified,true);
 f.adapter.lastHealthProbeAt=Date.now()-120001;assert.equal(await f.adapter.checkOperationalHealth(),true);
 assert.equal(f.probes,3);assert.equal(f.blocklistReads,0);
});

test('R16 disconnect during a retry does not allow a delayed authentication to revive the old transport',async t=>{
 const f=await fixture(t,{probe:async()=>{throw Error('Temporary');}});const opening=f.open();await turn();await f.adapter.disconnect();await opening;
 assert.equal(f.probes,1);assert.equal(f.adapter.status.manual,true);assert.equal(f.adapter.getConnectionReadiness().ready,false);
});

test('R16 synchronization can complete after the old 25-second cut-off, within the configured phase budget',async t=>{
 const f=await fixture(t,{timeout:90000});let buffering=true;f.socket.ev.isBuffering=()=>buffering;f.socket.fetchBlocklist=async()=>[];
 t.mock.timers.enable({apis:['Date','setTimeout'],now:Date.now()});
 try{
  const opening=f.open();await turn();assert.equal(f.adapter.status.operationalState,'synchronizing');
  t.mock.timers.tick(26000);await turn();assert.equal(f.adapter.status.state,'connecting');assert.equal(f.adapter.getConnectionReadiness().ready,false);
  buffering=false;t.mock.timers.tick(25);await opening;
  assert.equal(f.adapter.getConnectionReadiness().ready,true);assert.equal(f.socket.ended,0);
 }finally{t.mock.timers.reset();}
});

test('R16 a stalled handshake records the failure under the same trace as socket creation',async t=>{
 const f=await fixture(t);const created=f.diagnostics.find(r=>r.code==='WA_SOCKET_CREATED');
 f.adapter.abortConnectionAttempt();
 const failed=f.diagnostics.find(r=>r.code==='WA_RECOVERY_DEADLINE');
 assert(failed);assert.equal(failed.traceId,created.traceId);assert.equal(failed.stage,'connection.failed');assert.equal(f.adapter.status.ready,false);
});

test('R16 a fulfilled query without the protocol confirmation is never treated as authentication',async t=>{
 for(const response of [undefined,{}, {tag:'iq',attrs:{type:'error'}}]){
  const f=await fixture(t,{probe:async()=>response,timeout:10});await f.open();
  assert.equal(f.adapter.status.ready,false);assert.equal(f.adapter.status.errorCode,'WA_AUTH_PROBE_FAILED');
  assert.equal(f.diagnostics.find(r=>r.code==='WA_AUTH_PROBE_FAILED').detail.errorCode,'WA_AUTH_PROBE_INVALID_RESPONSE');
 }
});
