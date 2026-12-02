'use strict';
// Isolated test host only. Not part of build.files and never a licensing fallback.
const {app,BrowserWindow,ipcMain}=require('electron'),path=require('node:path');
const {Worker}=require('node:worker_threads');
const {WorkerClient}=require('../src/core/worker-client.cjs');
const {createStore,seed}=require('../src/core/store.cjs');
let client,win,closing=false;
app.whenReady().then(async()=>{
 const dir=process.env.KENNED_INTEGRATION_TEST_PROFILE;if(!dir)throw new Error('Test profile required');
 app.setPath('userData',path.join(dir,'electron-profile'));
 const store=await createStore(dir);seed(store);store.setSetting('integrationMode','simulated');store.close();
 const worker=new Worker(path.resolve('src/backend/worker.cjs'),{workerData:{dir,version:'2.3.2',runtimePlatform:'linux'}});
 client=new WorkerClient(worker,{host:async action=>action==='licenseStatus'?{allowed:true,status:'trial',plan:'trial',expiresAt:Date.now()+86400000,remainingMs:86400000,offlineRemainingMs:86400000,serverConfigured:true}:action==='legacyCommunityPath'?null:{canceled:true}});
 await client.ready;await client.call('setupOwner',{name:'Dono de teste Electron',username:'electron.test',password:'Senha-Segura-Teste-2026'});
 win=new BrowserWindow({width:1440,height:1100,show:true,webPreferences:{preload:path.resolve('src/preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 ipcMain.handle('mega:call',async(event,action,payload)=>{if(event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame)throw new Error('Origin denied');return client.call(action,payload);});
 client.on('update',snapshot=>{if(!win.isDestroyed())win.webContents.send('mega:update',snapshot);});
 await win.loadFile(path.resolve('src/ui/index.html'));
}).catch(error=>{console.error(error);app.exit(1);});
app.on('before-quit',event=>{if(closing)return;event.preventDefault();closing=true;Promise.resolve(client?.shutdown()).finally(()=>app.quit());});
