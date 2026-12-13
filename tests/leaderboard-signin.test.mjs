import test from 'node:test';
import assert from 'node:assert/strict';
import {ui} from '../dist/app-state.js';
import {save} from '../dist/app-storage.js';
import {createSaveStore} from '../dist/browser-saves.js';
import {leaderboardEvent} from '../dist/app-leaderboard.js';

test('sign-in leaves only when the latest game survives queued saves and the auth handoff',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const status={hidden:true,innerHTML:''},toast={textContent:'',classList:{add(){},remove(){}}};
  const navigations=[];
  let duringAuth=()=>{};
  const globals={document:{querySelector(selector){
    if(selector==='meta[name="leaderboard-api"]')return {content:'https://example.workers.dev'};
    if(selector==='#save-status')return status;
    if(selector==='#toast')return toast;
    return null;
  }},window:{location:{assign:url=>navigations.push(url)}},location:{href:'https://owner.github.io/11-0-0/'},
  sessionStorage:{setItem(){duringAuth();},getItem(){return null;},removeItem(){}}};
  const descriptors=new Map(Object.keys(globals).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  for(const [key,value] of Object.entries(globals))Object.defineProperty(globalThis,key,{value,configurable:true});
  try{
    for(const scenario of ['saved','queued','unsaved','missing-store','write-failure','lock-failure','changed-during-auth','conflict']){
      const original={phase:'draft',teamName:'Original'},current={...original,teamName:'Current'};
      let raw=JSON.stringify(original),release;
      const gate=new Promise(resolve=>{release=resolve;});
      const storage={getItem:()=>raw,setItem(_key,value){if(scenario==='write-failure')throw new Error('quota');raw=value;}};
      ui.state=original;ui.backupBlocked=false;ui.storageFailed=false;
      ui.saveStore=createSaveStore(storage,'save',raw,async fn=>{
        await gate;
        if(scenario==='lock-failure')throw new Error('lock unavailable');
        return fn();
      });
      status.hidden=true;status.innerHTML='';navigations.length=0;
      duringAuth=()=>{};
      if(['queued','write-failure','lock-failure','conflict'].includes(scenario)){
        ui.state=current;save();
      }
      if(scenario==='unsaved')ui.state=current;
      if(scenario==='missing-store')ui.saveStore=null;
      if(scenario==='changed-during-auth')duringAuth=()=>{ui.state=current;};
      const signingIn=leaderboardEvent('leaderboard-login');
      if(scenario==='conflict')raw=JSON.stringify({...original,teamName:'Other tab'});
      release();
      await signingIn;
      if(['saved','queued'].includes(scenario)){
        assert.equal(navigations.length,1,scenario);
        assert.equal(new URL(navigations[0]).pathname,'/v1/auth/start');
        assert.equal(raw,JSON.stringify(ui.state));
      }else{
        assert.deepEqual(navigations,[],scenario);
        assert.equal(status.hidden,false,scenario);
        assert.match(status.innerHTML,/data-action="export-backup"/,scenario);
        assert.equal(ui.state,scenario==='missing-store'?original:current,scenario);
      }
    }
  }finally{
    for(const [key,descriptor] of descriptors){
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
    }
  }
});
