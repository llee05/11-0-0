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
      const next=queue.then(()=>{
        // A read-only comparison needs no Web Lock. Wait for earlier local
        // writes first, and still check the stored base for a cross-tab change.
        if(raw===base){
          const conflict=changed();
          return {ok:!conflict,conflict};
        }
        return withLock(()=>{
          if(changed())return {ok:false,conflict:true};
          storage.setItem(key,raw);
          base=raw;
          return {ok:true,conflict:false};
        });
      });
      queue=next.catch(()=>{});return next;
    },
  };
}
// A full browser store (about five million characters in Chromium) cannot hold
// a late-tournament save, its backup and the Best runs together. Backups that do
// not fit are kept gzip-compressed and base64-encoded behind this prefix, about
// a tenth of the size; readBackup returns the original text.
export const COMPRESSED_BACKUP = '11-0-0:gzip-base64:';
export const quotaExceeded = error => ['QuotaExceededError', 'NS_ERROR_DOM_QUOTA_REACHED'].includes(error?.name) ||
  [22, 1014].includes(error?.code);
const canCompress = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
const piped = async (bytes, stream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
// TextEncoder substitutes a replacement character for a lone surrogate.
const encodable = raw => !/[\uD800-\uDFFF]/u.test(raw);
export async function compressBackup(raw) {
  if (!encodable(raw)) throw new Error('Backup cannot be preserved as UTF-8.');
  const bytes = await piped(new TextEncoder().encode(raw), new CompressionStream('gzip'));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return COMPRESSED_BACKUP + btoa(binary);
}
export async function readBackup(value) {
  if (typeof value !== 'string' || !value.startsWith(COMPRESSED_BACKUP)) return value;
  const bytes = Uint8Array.from(atob(value.slice(COMPRESSED_BACKUP.length)), c => c.charCodeAt(0));
  return new TextDecoder('utf-8', {ignoreBOM:true}).decode(await piped(bytes, new DecompressionStream('gzip')));
}
// Replace each uncompressed copy under these backup keys with its compressed
// form when that is smaller. Nothing is removed and every copy stays readable.
export async function compactBackups(storage, keys) {
  if (!canCompress()) return 0;
  let released = 0;
  for (const key of keys) for (let n = 1; n <= MAX_BACKUPS; n++) {
    const target = n === 1 ? key : `${key}:${n}`, raw = storage.getItem(target);
    if (raw === null) break;
    if (raw.startsWith(COMPRESSED_BACKUP) || !encodable(raw)) continue;
    const compressed = await compressBackup(raw);
    // Backup slots are only ever filled, never rewritten, by other tabs.
    if (compressed.length < raw.length && storage.getItem(target) === raw) {
      storage.setItem(target, compressed);
      released += raw.length - compressed.length;
    }
  }
  return released;
}
// preserveBackup for a store that is full: compact the existing backups, then
// keep this copy uncompressed if it now fits, otherwise compressed. A copy that
// is already kept in either form is not stored again.
export async function preserveCompactBackup(storage, key, raw, keys = [key]) {
  if (!canCompress()) return preserveBackup(storage, key, raw);
  await compactBackups(storage, keys);
  for (let n = 1; n <= MAX_BACKUPS; n++) {
    const target = n === 1 ? key : `${key}:${n}`, existing = storage.getItem(target);
    if (existing === null) break;
    if (existing === raw || await readBackup(existing) === raw) return target;
  }
  try {
    return preserveBackup(storage, key, raw);
  } catch (error) {
    if (!quotaExceeded(error)) throw error;
    return preserveBackup(storage, key, await compressBackup(raw));
  }
}
