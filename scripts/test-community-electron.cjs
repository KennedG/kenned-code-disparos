'use strict';
const {_electron,expect}=require('@playwright/test'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kenned-electron-integration-'));let app;const errors=[];
 try{
  app=await _electron.launch({executablePath:require('electron'),args:['--no-sandbox','--disable-gpu',path.resolve('scripts/community-electron-host.cjs')],env:{...process.env,KENNED_INTEGRATION_TEST_PROFILE:dir},timeout:20000});
  const page=await app.firstWindow();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.getByRole('heading',{name:'Tudo sob controle'}).waitFor();
  const snap=()=>page.evaluate(()=>window.mega.call('snapshot'));const before=await snap();
  await page.locator('#navigation [data-id=community]').click();const frame=page.frameLocator('#community-frame');await frame.getByRole('heading',{name:'Convites com organização.'}).waitFor();
  await frame.locator('#navigation [href="#grupos"]').click();await frame.locator('[data-action=refresh-groups]').click();await expect(frame.locator('[data-action=refresh-participants]')).toHaveCount(15);
  await frame.locator('[data-action=refresh-participants]').first().click();
  await frame.locator('#navigation [href="#modelos"]').click();await frame.locator('[data-action=new-template]').first().click();await frame.locator('#template-name').fill('Modelo Electron');await frame.locator('#template-message').fill('Olá {nome}! {link_comunidade}');
  await page.evaluate(()=>window.mega.call('communityCall',{action:'refreshGroups'}));await page.waitForTimeout(600);await expect(frame.locator('#template-name')).toHaveValue('Modelo Electron');await frame.locator('[data-action=save-template]').click();
  await expect.poll(async()=>page.evaluate(async()=>{const p=await window.mega.call('communityCall',{action:'listTemplates'});return p.total;})).toBe(1);
  await page.locator('#navigation [data-id=campaigns]').click();await page.locator('#navigation [data-id=community]').click();await frame.getByRole('heading',{name:'Convites com organização.'}).waitFor();
  const after=await snap();assert.equal(after.connection.state,'connected');assert.equal(after.connection.mode,before.connection.mode);
  assert(await app.evaluate(({app})=>Boolean(app.getName())));
  await page.screenshot({path:'/workspace/delivery-integracao/evidencias/electron-integrado-linux.png',fullPage:true});
  assert.deepEqual(errors,[]);console.log('PASS: Electron real em Linux + preload real + IPC real + WorkerClient/worker reais + SQLite; dois painéis, participantes, modelo persistido, editor preservado, sessão simulada compartilhada. Nenhum envio real. Não equivale a teste Windows.');
 }finally{await app?.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1});
