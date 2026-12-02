'use strict';
const {chromium,expect}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const http=require('node:http');
const {createAppService}=require('../src/backend/service.cjs');
const {createStore,seed}=require('../src/core/store.cjs');
const {createLicenseFixture}=require('../test/fixtures/license.cjs');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'community-ui-')),errors=[];
 const store=await createStore(dir);seed(store);store.setSetting('integrationMode','simulated');store.close();
 const license=createLicenseFixture();const service=await createAppService({dir,licenseService:license,runtimePlatform:'linux',host:async()=>({canceled:true})});
 await service.call('setupOwner',{name:'Dono de teste',username:'dono',password:'Senha-Segura-Teste-2026'});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--allow-file-access-from-files']});
 const staticRoot=path.resolve('.');const server=http.createServer((req,res)=>{const file=path.resolve(staticRoot,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(staticRoot+path.sep)){res.writeHead(403);return res.end();}const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'}[path.extname(file)]||'application/octet-stream';fs.readFile(file,(e,bytes)=>{if(e){res.writeHead(404);res.end();}else{res.setHeader('content-type',type);res.end(bytes);}});});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const page=await browser.newPage({viewport:{width:1440,height:1080}});page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.exposeFunction('__communityTestCall',async(action,payload)=>{try{const result=await service.call(action,payload);return result;}catch(error){console.log('RPC_FAILURE_TEST',action,payload?.action,error.message);return{error:error.message,code:error.code}}});
 await page.addInitScript(()=>{if(window!==top)return;window.mega={call:(action,payload)=>window.__communityTestCall(action,payload),onUpdate:fn=>{window.__acceptTestSnapshot=fn;return()=>{}}};});
 const update=snapshot=>{page.evaluate(s=>window.__acceptTestSnapshot?.(s),snapshot).catch(()=>{});};service.on('update',update);
 try{
  await page.goto(`http://127.0.0.1:${server.address().port}/src/ui/index.html`);await page.getByRole('heading',{name:'Tudo sob controle'}).waitFor();
  const nav=id=>page.locator(`#navigation [data-id="${id}"][data-action=navigate]`).first().click();
  await expect(page.locator('#navigation [data-nav-main]')).toHaveCount(8);
  await nav('community');await page.getByRole('heading',{name:'Painel de Automação'}).waitFor();
  const frame=page.frameLocator('#community-frame');await frame.getByRole('heading',{name:'Convites com organização.'}).waitFor();
  const connection=await service.call('communityCall',{action:'snapshot'});assert.equal(connection.connection.state,'connected');
  await frame.locator('#navigation a[href="#grupos"]').click();await frame.getByRole('button',{name:'Sincronizar grupos'}).click();await expect(frame.locator('button[data-action=refresh-participants]')).toHaveCount(15);
  await frame.locator('button[data-action=refresh-participants]').first().click();await expect.poll(async()=>(await service.call('communityCall',{action:'listContacts'})).total).toBe(3);
  await frame.locator('#navigation a[href="#modelos"]').click();await frame.locator('[data-action=new-template]').first().click();await frame.locator('#template-name').fill('Convite integrado');await frame.locator('#template-message').fill('Olá {nome}!\nEntre: {link_comunidade}');
  // Background events must not remount the iframe or close an open editor.
  const contentWindowId=await page.locator('#community-frame').evaluate(el=>el.contentWindow.location.href);
  await service.call('communityCall',{action:'refreshGroups'});await page.waitForTimeout(900);await expect(frame.locator('#template-name')).toHaveValue('Convite integrado');await expect(frame.locator('#modal')).toBeVisible();
  await frame.locator('[data-action=save-template]').click();await expect.poll(async()=>(await service.call('communityCall',{action:'listTemplates'})).total).toBe(1);
  await nav('campaigns');await nav('community');await expect(frame.getByRole('heading',{name:'Convites com organização.'})).toBeVisible();
  assert.equal((await service.call('communityCall',{action:'snapshot'})).connection.state,'connected');
  await frame.locator('#navigation a[href="#configuracoes"]').click();await frame.locator('#default-interval-value').fill('45');await frame.getByRole('button',{name:'Salvar preferências'}).click();await expect.poll(async()=>(await service.call('communityCall',{action:'snapshot'})).settings.defaultIntervalValue).toBe(45);
  await frame.locator('button[data-action=shared-connection]').click();await expect(page.locator('#settings-form')).toBeVisible();
  await nav('community');await page.locator('.topbar [data-action=stop-all]').click();await expect.poll(async()=>(await service.call('communityCall',{action:'snapshot'})).queue.automationStopped).toBe(true);
  await expect(frame.locator('#global-pause')).toBeVisible();
  fs.mkdirSync('/workspace/delivery-integracao/evidencias',{recursive:true});await page.screenshot({path:'/workspace/delivery-integracao/evidencias/painel-automacao.png',fullPage:true});
  license.set({allowed:false,status:'expired',reasonCode:'LICENSE_EXPIRED',expiresAt:Date.now()-1});await expect(page.locator('#community-frame')).toHaveCount(0);await expect(page.locator('#navigation [data-id=community]')).toBeDisabled();
  assert.deepEqual(errors,[]);console.log('PASS: interface real Chromium + backend SQLite; navegação entre painéis; grupos; participantes; modelo persistido; editor preservado durante eventos; preferências; conexão comum; parada geral; licença. Sem envios reais.');
 }finally{service.off('update',update);await browser.close();await new Promise(r=>server.close(r));await service.shutdown();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1});
