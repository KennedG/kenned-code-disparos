'use strict';
const {chromium,expect}=require('@playwright/test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const {createAppService}=require('../src/backend/service.cjs'),{createStore,seed}=require('../src/core/store.cjs'),{WhatsAppAdapter}=require('../src/adapters/whatsapp.cjs');
const {createLicenseFixture}=require('../test/fixtures/license.cjs');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qr-ui-'));const store=await createStore(dir);seed(store);store.setSetting('integrationMode','whatsapp');store.setSetting('reconnect',{enabled:false});store.close();
 const originalConnect=WhatsAppAdapter.prototype._connect,originalProtection=WhatsAppAdapter.prototype._ensureProtection;
 const qr=await require('qrcode').toDataURL('CONTROLLED UI TEST - NOT A REAL WHATSAPP SESSION');
 WhatsAppAdapter.prototype._ensureProtection=async()=>{};WhatsAppAdapter.prototype._connect=async function(){this.requestedDisconnect=false;this._status('connecting','Preparando QR de teste controlado.');await new Promise(r=>setTimeout(r,200));this._status('connecting','Leia o QR de teste controlado.',{qr});return this.status;};
 const service=await createAppService({dir,licenseService:createLicenseFixture(),runtimePlatform:'linux',host:async action=>action==='showMessageBox'?{response:1}:{canceled:true}});
 await service.call('setupOwner',{name:'Dono QR UI',username:'qr.teste',password:'Senha-Segura-Teste-2026'});fs.mkdirSync(path.join(dir,'credentials'),{recursive:true});fs.writeFileSync(path.join(dir,'credentials','session.dpapi'),'PROTECTED_TEST_SESSION');
 const root=path.resolve('.'),server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}fs.readFile(file,(error,bytes)=>{if(error){res.writeHead(404);res.end();}else{res.setHeader('content-type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(bytes);}});});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']}),page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.exposeFunction('__qrCall',async(a,p)=>{try{return await service.call(a,p)}catch(e){return{error:e.message,code:e.code}}});await page.addInitScript(()=>{if(window!==top)return;window.mega={call:(a,p)=>window.__qrCall(a,p),onUpdate:fn=>{window.__qrUpdate=fn;return()=>{}}};});
 const update=snapshot=>{page.evaluate(s=>window.__qrUpdate?.(s),snapshot).catch(()=>{});};service.on('update',update);
 try{
  await page.goto(`http://127.0.0.1:${server.address().port}/src/ui/index.html`);await page.getByRole('heading',{name:'Tudo sob controle'}).waitFor();await page.locator('[data-action=connection]').first().click();
  await expect(page.getByRole('button',{name:'Gerar novo QR Code'})).toBeVisible();await page.locator('#modal-root [data-action=connect]').click();await expect(page.locator('.qr-card img')).toBeVisible();
  assert.equal(await page.locator('.qr-card img').evaluate(el=>el.complete&&el.naturalWidth>0),true);assert.equal(service.snapshot().connection.state,'connecting');assert.equal(service.snapshot().connection.ready,false);
  await page.getByRole('button',{name:'Gerar novo QR Code'}).click();await expect(page.locator('.qr-card img')).toBeVisible();await expect.poll(()=>service.snapshot().automation.stopped).toBe(true);assert(fs.readdirSync(path.join(dir,'credentials')).some(f=>f.startsWith('session-before-new-qr-')));assert.deepEqual(errors,[]);
  console.log('PASS: interface Chromium + backend SQLite; abrir conexão, QR assíncrono legível, estado não conectado, geração de novo QR, sessão arquivada e parada global. QR controlado, sem autenticação ou envio real.');
 }finally{service.off('update',update);await browser.close();await new Promise(r=>server.close(r));await service.shutdown();WhatsAppAdapter.prototype._connect=originalConnect;WhatsAppAdapter.prototype._ensureProtection=originalProtection;fs.rmSync(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1});
