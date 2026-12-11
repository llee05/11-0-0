import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {configureCatalogue,initialState,quickSim,dailyState} from '../dist/engine.js';
import {snapshotRun} from '../dist/run-history.js';
import {CAREER_KEY,emptyCareer,careerRecord,achievementTriggers,addCareerRecord,careerStats,parseCareer,readCareer,writeCareer} from '../dist/career.js';
const db=openDatabase(':memory:');configureCatalogue(await readCatalogue(db));db.close();
const run=snapshotRun(quickSim(initialState(),831),'2026-12-11T00:00:00Z');
const record=careerRecord(run);
const memory=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};};

test('curated achievements use completed play and game base ratings, with exact boundaries',()=>{
  const fixture={rank:2,summary:{l:1},squad:[{year:1972}],rounds:[{match:{a:'YOU',points:3.5,boards:[{score:1,a:{baseRating:2700},b:{baseRating:2849}}]}}]};
  assert.deepEqual(achievementTriggers(fixture),[]);
  fixture.rounds[0].match.boards[0].b.baseRating=2850;
  assert.deepEqual(achievementTriggers(fixture),['upset']);
  fixture.rank=1;fixture.summary.l=0;fixture.squad[0].year=1971;fixture.rounds[0].match.points=4;
  assert.deepEqual(achievementTriggers(fixture),['champion-swiss','unbeaten','historic-squad','perfect-match','upset']);
  fixture.format='round-robin';assert.equal(achievementTriggers(fixture)[0],'champion-round-robin');
  fixture.rounds=[{match:{a:'OTHER',b:'YOU',points:0,boards:[{score:0,a:{baseRating:2850},b:{baseRating:2700}}]}}];
  assert.ok(achievementTriggers(fixture).includes('upset'));assert.ok(achievementTriggers(fixture).includes('perfect-match'));
  fixture.rounds[0].match.boards[0].score=0.5;assert.ok(!achievementTriggers(fixture).includes('upset'));
});
test('career totals accumulate every match and board, retain best finish and deduplicate reloads',()=>{
  const before=structuredClone(run),one=addCareerRecord(emptyCareer(),record);
  assert.strictEqual(addCareerRecord(one,record),one);
  const second=careerRecord(snapshotRun(quickSim(initialState(),832),'2026-12-12T00:00:00Z'));
  const career=addCareerRecord(one,second),stats=careerStats(career);
  assert.equal(stats.played,2);assert.equal(stats.matches.w+stats.matches.d+stats.matches.l,22);
  assert.equal(stats.boards.w+stats.boards.d+stats.boards.l,88);
  assert.equal(stats.boards.w+stats.boards.d/2,run.summary.bp+second.summary.bp);
  assert.equal(stats.matches.w,run.summary.w+second.summary.w);
  assert.equal(stats.best.swiss.rank,Math.min(record.rank,second.rank));
  assert.deepEqual(parseCareer(JSON.stringify(career)),career);assert.deepEqual(run,before);
  assert.deepEqual(parseCareer(null),emptyCareer());
});
test('daily results record the first completion once per UTC date, even after a different replay',()=>{
  const daily=careerRecord(snapshotRun(quickSim(dailyState('2026-12-11'))));
  const one=addCareerRecord(emptyCareer(),daily);
  assert.strictEqual(addCareerRecord(one,{...daily,id:'different-rotation',rank:1}),one);
  const stored=memory();writeCareer(stored,[daily]);writeCareer(stored,[{...daily,id:'replay'}]);
  assert.equal(readCareer(stored).records.length,1);assert.equal(readCareer(stored).records[0].id,daily.id);
});
test('existing best reports migrate once; independent saves remain untouched and unknown data is preserved',()=>{
  const storage=memory();storage.setItem('11-0-0:save:v4','existing game');
  assert.deepEqual(writeCareer(storage,[record,record]).records,[record]);
  assert.deepEqual(writeCareer(storage,[record]).records,[record]);
  assert.equal(storage.getItem('11-0-0:save:v4'),'existing game');
  storage.setItem(CAREER_KEY,'{broken');
  assert.deepEqual(writeCareer(storage,[record]).records,[record]);
  assert.equal(storage.getItem(`${CAREER_KEY}:backup`),'{broken');
  const refused=memory();refused.setItem(CAREER_KEY,'{broken');
  const set=refused.setItem;refused.setItem=(key,value)=>{if(key.endsWith(':backup'))throw Error('quota');set(key,value);};
  assert.throws(()=>writeCareer(refused,[record]),/quota/);assert.equal(refused.getItem(CAREER_KEY),'{broken');
});
test('locked read-merge-write preserves other tabs and avoids unchanged writes',()=>{
  const storage=memory();let writes=0;const set=storage.setItem;
  storage.setItem=(k,v)=>{writes++;set(k,v);};
  const other={...record,id:'other-tab'};
  writeCareer(storage,[record]);writeCareer(storage,[other]);assert.equal(writes,2);
  assert.equal(readCareer(storage).records.length,2);
  writeCareer(storage,[record]);assert.equal(writes,2);
});
test('malformed career summaries and unknown versions reject before rendering',()=>{
  for(const change of [r=>r.boards.w++,r=>r.summary.mp++,r=>r.rank=0,r=>r.format='missing',r=>delete r.format,r=>r.achievements=['invented'],r=>r.daily={date:'2026-02-30',seed:1}]){
    const bad=structuredClone(record);change(bad);assert.throws(()=>parseCareer(JSON.stringify({version:1,records:[bad]})));
  }
  assert.throws(()=>parseCareer('{"version":2,"records":[]}'));
  assert.throws(()=>careerRecord({...run,rounds:[]}));
});
