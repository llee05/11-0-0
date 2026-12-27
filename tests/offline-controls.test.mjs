// Offline preparation messages with a fake service-worker registration. No
// browser or network is involved; every message comes from copy.offline.
import test from 'node:test';
import assert from 'node:assert/strict';
import {copy} from '../dist/content.js';

const c=copy.offline;
const element=()=>({innerHTML:'',textContent:'',classList:{add(){},remove(){}}});
const controls=element(),toast=element(),saveStatus=element();
class Worker extends EventTarget {
  constructor(){super();this.state='installing';}
  become(state){this.state=state;this.dispatchEvent(new Event('statechange'));}
}
const registration=Object.assign(new EventTarget(),{installing:null,waiting:null,active:null,update:async()=>{}});
const globals={
  document:{querySelector:selector=>({'#offline-controls':controls,'#toast':toast,'#save-status':saveStatus})[selector]??null},
  navigator:{serviceWorker:{getRegistration:async()=>registration,register:async()=>registration}},
  location:{href:'https://owner.github.io/11-0-0/'},
};
for(const [key,value] of Object.entries(globals))Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
const {offlineControls,initializeOffline}=await import('../dist/app-offline.js');
const status=()=>controls.innerHTML.match(/<p id="offline-status" role="status">(.*?)<\/p>/)[1];

test('controls use the offline copy for the first preparation',()=>{
  const html=offlineControls();
  for(const text of [c.title,c.help,c.prepare,c.note])assert.ok(html.includes(text),text);
});

test('a background install that fails is reported even though the registration clears it first',async()=>{
  registration.active=new Worker();registration.active.state='activated';
  initializeOffline();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(status(),c.ready);
  assert.ok(controls.innerHTML.includes(c.checkUpdates));
  const update=new Worker();registration.installing=update;
  registration.dispatchEvent(new Event('updatefound'));
  // The registration drops a failed installing worker before it turns redundant.
  registration.installing=null;update.become('redundant');
  assert.equal(status(),c.unfinished);
  const next=new Worker();registration.installing=next;
  registration.dispatchEvent(new Event('updatefound'));
  registration.installing=null;registration.waiting=next;next.become('installed');
  assert.equal(status(),c.updateWaiting);
  assert.ok(controls.innerHTML.includes(c.reload));
});

test('offline activation requires the current game to have reached storage',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {useOfflineUpdate}=await import('../dist/app-offline.js');
  const {ui}=await import('../dist/app-state.js');
  const messages=[];
  registration.waiting={postMessage:message=>messages.push(message)};
  initializeOffline();
  await new Promise(resolve=>setImmediate(resolve));
  ui.state={teamName:'Edited before update'};
  ui.saveStore={flush:async()=>{},changed:()=>false,raw:'{}'};
  navigator.serviceWorker.addEventListener=()=>{};
  await useOfflineUpdate();
  assert.deepEqual(messages,[]);
  assert.equal(toast.textContent,c.saveFirst);
  ui.saveStore.raw=JSON.stringify(ui.state);
  ui.storageFailed=false;
  await useOfflineUpdate();
  assert.deepEqual(messages,[{type:'ACTIVATE_UPDATE'}]);
});
