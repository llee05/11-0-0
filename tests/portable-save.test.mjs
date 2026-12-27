import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {configureCatalogue,initialState,quickSim} from '../dist/engine.js';
import {emptyCareer,careerRecord,addCareerRecord} from '../dist/career.js';
import {snapshotRun} from '../dist/run-history.js';
import {serializeBackup,parseBackup,MAX_BACKUP_SIZE} from '../dist/portable-save.js';
const db=openDatabase(':memory:');configureCatalogue(await readCatalogue(db));db.close();
const game=quickSim(initialState(),33),run=snapshotRun(game),backup=serializeBackup(game,[run]);
test('portable backups round-trip the active game and independent reports without modifying either',()=>{
  const before=structuredClone(game),parsed=parseBackup(backup);assert.deepEqual(game,before);assert.deepEqual(parsed.game,game);assert.deepEqual(parsed.runs,[run]);assert.equal(parsed.compatible,true);
  const report=parseBackup(serializeBackup(null,[run]));assert.equal(report.hasGame,false);assert.deepEqual(report.runs,[run]);
});
test('reports remain importable when the active game uses older rules or another catalogue',()=>{
  for(const field of ['rulesVersion','catalogueRelease']){
    const file=JSON.parse(backup);file.game[field]='retired';const parsed=parseBackup(JSON.stringify(file));assert.equal(parsed.game,null);assert.equal(parsed.hasGame,true);assert.deepEqual(parsed.runs,[run]);
  }
});
test('malformed, oversized and forged backups fail before any browser storage change',()=>{
  for(const raw of ['{','null','{}', ' '.repeat(MAX_BACKUP_SIZE+1)])assert.throws(()=>parseBackup(raw));
  for(const mutate of [f=>f.runs[0].rounds.pop(),f=>f.game.tournament.teams.pop(),f=>f.version=3,f=>f.exportedAt='bad',f=>delete f.game]){
    const file=JSON.parse(backup);mutate(file);assert.throws(()=>parseBackup(JSON.stringify(file)));
  }
});

test('version-two backups preserve every Career record and accept report-only and old backups',()=>{
  const career=addCareerRecord(emptyCareer(),careerRecord(run));
  const raw=serializeBackup(game,[run],'2026-12-13T00:00:00Z',career);
  const parsed=parseBackup(raw);
  assert.deepEqual(parsed.career,career);assert.deepEqual(parsed.game,game);assert.deepEqual(parsed.runs,[run]);
  assert.deepEqual(parseBackup(serializeBackup(null,[],'2026-12-13T00:00:00Z',career)).career,career);
  const old=JSON.parse(raw);old.version=1;delete old.career;
  assert.equal(parseBackup(JSON.stringify(old)).career,null);
  for(const ledger of [null,{}, {version:2,records:[{}]}]){
    const forged=JSON.parse(raw);forged.career=ledger;assert.throws(()=>parseBackup(JSON.stringify(forged)));
  }
  const incompatible=JSON.parse(raw);incompatible.game.catalogueRelease='retired';
  assert.deepEqual(parseBackup(JSON.stringify(incompatible)).career,career);
  assert.equal(parseBackup(JSON.stringify(incompatible)).game,null);
});
test('browser downloads keep complete ledgers only for full and records backups',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {ui}=await import('../dist/app-state.js');
  const {downloadBackup}=await import('../dist/app-storage.js');
  const {writeCareer,CAREER_KEY}=await import('../dist/career.js');
  const base=careerRecord(run),career={version:2,records:[base,{...base,id:'unrelated-completion'}]};
  ui.state=game;ui.bestRuns=[run];ui.career=career;
  const blobs=[];
  t.mock.method(URL,'createObjectURL',blob=>{blobs.push(blob);return 'blob:backup';});
  const oldDocument=globalThis.document;
  globalThis.document={body:{append(){}},createElement(){return {click(){},remove(){}};}};
  try{
    downloadBackup(ui.state,ui.bestRuns,ui.career);
    downloadBackup(null,ui.bestRuns,ui.career);
    downloadBackup(null,[run]);
    const [full,records,single]=await Promise.all(blobs.map(async blob=>parseBackup(await blob.text())));
    assert.deepEqual(full.game,game);
    for(const backup of [full,records])assert.deepEqual(backup.career,career);
    assert.equal(records.game,null);
    assert.equal(single.game,null);assert.deepEqual(single.runs,[run]);assert.deepEqual(single.career,emptyCareer());
    for(const [backup,count] of [[full,2],[records,2],[single,0]]){
      const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
      writeCareer(storage,backup.career.records);
      assert.equal(JSON.parse(storage.getItem(CAREER_KEY)??'{"records":[]}').records.length,count);
    }
  }finally{globalThis.document=oldDocument;}
});
test('full backup carries discarded Career completions and browser import preserves them and the old ledger',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {ui}=await import('../dist/app-state.js');
  const {previewBackup,importBackup}=await import('../dist/app-storage.js');
  const {initialState}=await import('../dist/engine.js');
  const {createSaveStore}=await import('../dist/browser-saves.js');
  const {CAREER_KEY,writeCareer,parseCareer}=await import('../dist/career.js');
  const {HISTORY_KEY}=await import('../dist/run-history.js');
  const base=careerRecord(run),career={version:2,records:Array.from({length:20},(_,i)=>({...base,id:`extra-${i}`}))};
  const raw=serializeBackup(initialState(),[run],'2026-12-13T00:00:00Z',career);
  const current=initialState(),oldCareer={version:2,records:[{...base,id:'existing'}]};
  const values=new Map([['11-0-0:save:v4',JSON.stringify(current)],[CAREER_KEY,JSON.stringify(oldCareer)],[HISTORY_KEY,JSON.stringify({version:1,runs:[]})]]);
  let failBackup=true;
  const storage={getItem:key=>values.get(key)??null,setItem(key,value){if(failBackup&&key===`${CAREER_KEY}:backup`)throw new Error('quota');values.set(key,value);}};
  const elements=new Map();const element=()=>({innerHTML:'',textContent:'',disabled:false,hidden:false,classList:{add(){},remove(){},toggle(){}},setAttribute(name,value){this[name]=value;},close(){},focus(){}});
  const oldDocument=globalThis.document,oldStorage=globalThis.localStorage;
  globalThis.document={querySelector(selector){if(!elements.has(selector))elements.set(selector,element());return elements.get(selector);},querySelectorAll(){return [];}};
  globalThis.localStorage=storage;
  const oldNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  Object.defineProperty(globalThis,'navigator',{value:{locks:{request:async(_key,fn)=>fn()}},configurable:true});
  try{
    ui.state=current;ui.career=oldCareer;ui.bestRuns=[];ui.saveStore=createSaveStore(storage,'11-0-0:save:v4',JSON.stringify(current));
    await previewBackup({size:raw.length,text:async()=>raw});await importBackup(true);
    assert.equal(storage.getItem('11-0-0:save:v4'),JSON.stringify(current));assert.equal(ui.state,current);
    assert.deepEqual(parseCareer(storage.getItem(CAREER_KEY)),oldCareer);
    failBackup=false;
    await previewBackup({size:raw.length,text:async()=>raw});await importBackup(true);
    const teamButton=elements.get('#scorebook-team-name');
    assert.ok(teamButton['aria-label'].startsWith(teamButton.textContent));
    assert.deepEqual(parseBackup(serializeBackup(ui.state,ui.bestRuns,'2026-12-13T00:00:00Z',ui.career)).career.records,[...oldCareer.records,...career.records]);
    assert.equal(ui.career.records.length,21);assert.equal(ui.bestRuns.length,1);
    assert.deepEqual(parseCareer(storage.getItem(`${CAREER_KEY}:backup`)),oldCareer);
    writeCareer(storage,career.records);assert.equal(parseCareer(storage.getItem(CAREER_KEY)).records.length,21);
  }finally{
    globalThis.document=oldDocument;globalThis.localStorage=oldStorage;
    if(oldNavigator)Object.defineProperty(globalThis,'navigator',oldNavigator);else delete globalThis.navigator;
  }
});

test('changing or clearing a file selection discards an earlier import that finishes late',async()=>{
  const {previewBackup}=await import('../dist/app-storage.js');
  const preview={textContent:'',innerHTML:''},original=globalThis.document;
  globalThis.document={querySelector:()=>preview};
  try{
    for(const cancel of [true,false]){
      let resolve;
      const old=previewBackup({size:1,text:()=>new Promise(r=>{resolve=r;})});
      if(cancel)await previewBackup(null);
      else await previewBackup({size:1,text:async()=>'invalid JSON'});
      const visible={...preview};
      resolve(serializeBackup(game,[]));
      await old;
      assert.deepEqual(preview,visible);
    }
  }finally{globalThis.document=original;}
});
