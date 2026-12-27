// A full browser store must not strand a save: backups that do not fit are
// kept compressed. Uses a fake localStorage with a character quota like
// Chromium's (about 5.2 million characters per origin); no browser is involved.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {COMPRESSED_BACKUP,compressBackup,readBackup,compactBackups,preserveCompactBackup,preserveBackup,quotaExceeded}
  from '../dist/browser-saves.js';
import {loadCatalogue} from '../scripts/ruleset-guard.mjs';

const quotaError=()=>Object.assign(new Error('The quota has been exceeded.'),{name:'QuotaExceededError',code:22});
function limitedStorage(limit,entries=[]){
  const values=new Map(entries);let writes=0;
  const used=()=>[...values].reduce((sum,[k,v])=>sum+k.length+v.length,0);
  return {values,get writes(){return writes;},used,
    getItem:key=>values.get(key)??null,
    setItem(key,value){
      value=String(value);
      if(used()-(values.has(key)?key.length+values.get(key).length:0)+key.length+value.length>limit)throw quotaError();
      values.set(key,value);writes++;
    },
    removeItem:key=>values.delete(key)};
}
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/polish-pass-saves.json.gz',import.meta.url))));
const late=fixture.saves.late,completed=fixture.saves.completed;

test('compressed backups are much smaller and read back exactly',async()=>{
  const compressed=await compressBackup(late);
  assert.ok(compressed.startsWith(COMPRESSED_BACKUP));
  assert.ok(compressed.length*5<late.length,`${compressed.length} of ${late.length} characters`);
  assert.equal(await readBackup(compressed),late);
  for(const raw of ['', 'not json', '{"é":"✦ 11–0–0"}'])assert.equal(await readBackup(await compressBackup(raw)),raw);
  assert.equal(await readBackup('{"plain":true}'),'{"plain":true}');
  assert.ok(quotaExceeded(quotaError())&&quotaExceeded({name:'NS_ERROR_DOM_QUOTA_REACHED'})&&!quotaExceeded(new Error('Locked')));
});

test('a full store keeps every backup, compacting and compressing instead of failing',async()=>{
  const key='11-0-0:save:v4:backup';
  const storage=limitedStorage(late.length*2+completed.length/2,[[key,completed],['11-0-0:save:v4',late]]);
  assert.throws(()=>preserveBackup(storage,key,late),error=>quotaExceeded(error));
  const target=await preserveCompactBackup(storage,key,late);
  assert.equal(target,`${key}:2`);
  // The earlier uncompressed copy was compacted in place, never removed.
  assert.ok(storage.getItem(key).startsWith(COMPRESSED_BACKUP));
  assert.equal(await readBackup(storage.getItem(key)),completed);
  assert.equal(await readBackup(storage.getItem(target)),late);
  // An identical copy is recognised in either form and stored once.
  assert.equal(await preserveCompactBackup(storage,key,completed),key);
  assert.equal(await preserveCompactBackup(storage,key,late),target);
  assert.equal(storage.getItem(`${key}:3`),null);
  assert.equal(await compactBackups(storage,[key]),0);
  assert.equal(await readBackup(storage.getItem(target)),late);
});

test('a save too large to back up beside itself is still backed up and replaced',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  await loadCatalogue();
  const {ui}=await import('../dist/app-state.js');
  const {initializeStorage}=await import('../dist/app-storage.js');
  // The active save is a late tournament under rules this release no longer plays.
  const SAVE='11-0-0:save:v4',old=JSON.stringify({...JSON.parse(late),rulesVersion:'earlier-rules'});
  const storage=limitedStorage(old.length*1.6,[[SAVE,old]]);
  const element=()=>({innerHTML:'',textContent:'',hidden:true,disabled:false,dataset:{},setAttribute(){},focus(){},
    classList:{add(){},remove(){},toggle(){}}});
  const nodes=new Map();
  const globals={localStorage:storage,navigator:{},window:{addEventListener(){}},
    document:{activeElement:null,querySelector:selector=>nodes.get(selector)??nodes.set(selector,element()).get(selector),querySelectorAll:()=>[]}};
  const descriptors=new Map(Object.keys(globals).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  for(const [key,value] of Object.entries(globals))Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
  try{
    initializeStorage();
    // The uncompressed backup does not fit, so the original is protected first.
    assert.equal(ui.backupBlocked,true);
    assert.equal(storage.getItem(SAVE),old);
    const until=Date.now()+20000;
    while(ui.backupBlocked&&Date.now()<until)await new Promise(resolve=>setImmediate(resolve));
    assert.equal(ui.backupBlocked,false);
    assert.equal(await readBackup(storage.getItem(`${SAVE}:backup`)),old);
    assert.equal(ui.saveNotice.length>0,true);
    // The fresh game replaces the original only after its backup exists.
    await ui.saveStore.flush();
    const initial=ui.state;
    assert.equal(storage.getItem(SAVE),JSON.stringify(ui.state));
    assert.equal(ui.state.phase,'draft');
    // Later, the game outgrows the store beside an old uncompressed backup:
    // saving compacts that backup and succeeds instead of failing.
    storage.values.set(`${SAVE}:backup`,completed);
    ui.storageFailed=false;
    const before=storage.used();
    ui.state=JSON.parse(late);
    assert.ok(before-JSON.stringify(initial).length+late.length>old.length*1.6,'the save would not fit without compaction');
    const {save}=await import('../dist/app-storage.js');
    save();
    const deadline=Date.now()+20000;
    while(storage.getItem(SAVE)!==late&&Date.now()<deadline)await new Promise(resolve=>setImmediate(resolve));
    assert.equal(storage.getItem(SAVE),late);
    assert.equal(ui.storageFailed,false);
    assert.equal(await readBackup(storage.getItem(`${SAVE}:backup`)),completed);
    storage.values.clear();
    storage.values.set(SAVE,old);
    initializeStorage();
    assert.equal(ui.backupBlocked,true);
    ui.state={...ui.state,teamName:'Edited during recovery'};
    const retryUntil=Date.now()+20000;
    while(ui.backupBlocked&&Date.now()<retryUntil)await new Promise(resolve=>setImmediate(resolve));
    assert.equal(ui.backupBlocked,false);
    await ui.saveStore.flush();
    assert.equal(JSON.parse(storage.getItem(SAVE)).teamName,'Edited during recovery');
    // The next in-place edit must also reach storage.
    ui.state.teamName='Second edit';
    save();
    await ui.saveStore.flush();
    assert.equal(JSON.parse(storage.getItem(SAVE)).teamName,'Second edit');
    assert.equal(await readBackup(storage.getItem(`${SAVE}:backup`)),old);
  }finally{
    for(const [key,descriptor] of descriptors)descriptor?Object.defineProperty(globalThis,key,descriptor):delete globalThis[key];
  }
});

test('compaction preserves a leading BOM and leaves malformed UTF-16 backups intact',async()=>{
  const bom='\ufeff'+'♟'.repeat(1500), malformed='x'.repeat(2000)+'\ud800';
  const storage=limitedStorage(5000,[['backup',malformed],['backup:2',bom]]);
  assert.ok(await compactBackups(storage,['backup'])>0);
  assert.equal(storage.getItem('backup'),malformed);
  assert.equal(await readBackup(storage.getItem('backup:2')),bom);
  await assert.rejects(compressBackup(malformed));
});
