import {snapshotRun,validRun} from './run-history.js';
import {careerRecord} from './career.js';
export const MAX_BACKUPS = 20;
// Keep every distinct preserved copy. The first stays under the original backup
// key; later copies take numbered keys instead of overwriting it. A full set
// throws, so callers treat it like any other failed backup.
export function preserveBackup(storage,key,raw){
  for(let n=1;n<=MAX_BACKUPS;n++){
    const target=n===1?key:`${key}:${n}`,existing=storage.getItem(target);
    if(existing===raw)return target;
    if(existing===null){storage.setItem(target,raw);return target;}
  }
  throw new Error('Too many preserved backups.');
}
// Every stored copy under a backup key, oldest first.
export function preservedBackups(storage,key){
  const copies=[];
  for(let n=1;n<=MAX_BACKUPS;n++){const raw=storage.getItem(n===1?key:`${key}:${n}`);if(raw===null)break;copies.push(raw);}
  return copies;
}
// A completed tournament saved under older rules or another catalogue still
// becomes an independent report, labelled with its recorded identity, before
// the save is replaced. Anything that cannot form a valid report returns null.
export function completedReport(saved,completedAt){
  try{
    if(saved?.phase!=='results')return null;
    const run=snapshotRun(saved,completedAt);
    return validRun(run)?run:null;
  }catch{return null;}
}
// Report IDs include current catalogue and trait descriptions, so a recovered
// save can receive a new ID. Match the recorded tournament itself as well.
const same=(a,b,keys)=>keys.every(key=>JSON.stringify(a[key])===JSON.stringify(b[key]));
const roundScores=run=>run.rounds.map(({match})=>[match.a,match.b,match.points,match.boards.map(board=>board.score)]);
export const sameReport=(a,b)=>a.id===b.id||same(a,b,['seed','rulesVersion','catalogueRelease','difficulty','format','teamName','rank','summary'])&&
  JSON.stringify(roundScores(a))===JSON.stringify(roundScores(b));
export const sameCareerRecord=(a,b)=>a.id===b.id||same(a,b,['seed','format','difficulty','rank','teams','summary','boards']);
// The report and Career record still to add for an incompatible completed save;
// either is null once already recorded. Null overall when no valid report exists.
export function recoverCompletedSave(saved,runs=[],records=[],completedAt){
  const run=completedReport(saved,completedAt);
  if(!run)return null;
  const record=careerRecord(run);
  return {run:runs.some(r=>sameReport(r,run))?null:run,record:records.some(r=>sameCareerRecord(r,record))?null:record};
}
// A storage adapter with optimistic conflict detection and a serialized write queue.
// The browser supplies a Web Lock shared by tabs; tests supply an in-memory lock.
export function createSaveStore(storage,key,initialRaw,withLock=fn=>fn()){
  let base=initialRaw,queue=Promise.resolve();
  const changed=()=>storage.getItem(key)!==base;
  return {
    get raw(){return base;},changed,
    adopt(raw){base=raw;},
    flush(){return queue;},
    write(raw){
      const next=queue.then(()=>withLock(()=>{
        if(changed())return {ok:false,conflict:true};
        if(raw!==base){storage.setItem(key,raw);base=raw;}
        return {ok:true,conflict:false};
      }));
      queue=next.catch(()=>{});return next;
    },
  };
}
