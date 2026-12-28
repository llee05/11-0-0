import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue,MINIMUM_TOP_RATING} from '../server/catalog.mjs';
import {rankEquivalent,ERA_ADJUSTMENT_CAP} from '../dist/rating-rules.js';
import {CAREER_PROFILES,TRAITS} from '../dist/trait-data.js';
import {PLAYER_BIOS} from '../dist/player-bios-data.js';
import {copy} from '../dist/content.js';

// Integrity of the assembled SQL catalogue and the browser records keyed by its
// canonical people. Source facts are checked against the checked-in observations;
// reports/data-audit-2026-12-25.md records the audit these checks came from.
const json=path=>JSON.parse(readFileSync(new URL(`../data/${path}`,import.meta.url)));
const fide=json('fide-snapshots.json'),historical=json('historical-snapshots.json'),legends=json('legends-observations.json');
const manifest=json('rating-sources.json'),links=json('identity-links.json'),affiliations=json('historical-affiliations.json');
const audit=json('identity-audit.json');
const db=openDatabase(':memory:');const catalogue=await readCatalogue(db);db.close();
const nations=[...new Map([...catalogue.nations,...catalogue.opponentPool.nations].map(n=>[n.id,n])).values()],editions=[...catalogue.players,...catalogue.opponentPool.players];
const edition=new Map(editions.map(p=>[p.id,p])),draftNations=new Set(catalogue.nations.map(n=>n.id));
const people=new Map();for(const p of editions){if(!people.has(p.personId))people.set(p.personId,[]);people.get(p.personId).push(p);}
const normalized=name=>name.normalize('NFKD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const url=value=>typeof value==='string'&&/^https?:\/\/\S+$/.test(value),secure=value=>typeof value==='string'&&/^https:\/\/\S+$/.test(value);
const sameNameGroups=()=>{
  const groups=new Map();
  for(const [id,list] of people){const key=normalized(list[0].name);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(id);}
  return new Map([...groups].filter(([,ids])=>ids.length>1).map(([key,ids])=>[key,ids.sort()]));
};

test('every edition cites a dated source with a pinned checksum that matches its observation file',()=>{
  const archives=new Map(Object.values(manifest).map(a=>[a.url,a.sha256]));
  const historicalHashes=new Map(historical.snapshots.map(s=>[s.year,s.source.archiveSha256]));
  const legendHashes=new Set(legends.map(list=>list.sourceSha256));
  for(const p of editions){
    const s=p.source;
    assert.ok(url(s.url)&&/^[a-f0-9]{64}$/.test(s.sha256)&&/^\d{4}-\d{2}-\d{2}$/.test(s.date),p.id);
    if(s.kind==='archived-fide'||s.kind==='official-fide')continue;
    if(p.offerKind==='legends')assert.ok(legendHashes.has(s.sha256),p.id);
    else assert.equal(s.sha256,historicalHashes.get(p.year),p.id);
  }
  for(const period of fide.snapshots){
    assert.equal(archives.get(period.source.url),period.source.archiveSha256,`${period.year} archive`);
    assert.ok(url(period.source.archiveUrl),`${period.year} archive page`);
  }
  for(const n of nations)assert.ok(url(n.source.url)&&/^[a-f0-9]{64}$/.test(n.source.sha256),n.id);
});

test('edition, snapshot and person identities are unique and consistent',()=>{
  assert.equal(edition.size,editions.length);assert.equal(new Set(nations.map(n=>n.id)).size,nations.length);
  for(const p of editions)assert.equal(p.id,`${p.nation}:${p.personId}`);
  for(const [id,list] of people){
    assert.equal(new Set(list.map(p=>p.name)).size,1,`${id} has one display name`);
    assert.equal(new Set(list.map(p=>p.nation)).size,list.length,`${id} appears once per snapshot`);
    const country=list.filter(p=>p.offerKind==='country');
    assert.equal(new Set(country.map(p=>p.year)).size,country.length,`${id} has one federation per list year`);
    if(id.startsWith('fide:'))assert.ok(list.every(p=>p.fideId===id.slice(5)),id);
  }
});

test('identity crosswalks are sourced, used and never merge documented namesakes',()=>{
  const claimed=new Map();
  for(const link of links.links){
    assert.ok(link.sources.length&&link.sources.every(url),link.personId);
    assert.ok(people.has(link.personId),`${link.personId} is in the catalogue`);
    for(const name of link.names){
      assert.ok(!claimed.has(normalized(name)),`${name} is claimed by one link`);claimed.set(normalized(name),link.personId);
    }
    // Crosswalks resolve FIDE list names, so each must attach at least one FIDE-sourced edition.
    assert.ok(people.get(link.personId).some(p=>!p.estimated),`${link.personId} link is used`);
  }
  for(const namesake of links.namesakes){
    const ids=namesake.separateIds.map(id=>`fide:${id}`);
    assert.ok(ids.every(id=>people.has(id)));assert.equal(new Set(ids).size,ids.length);
  }
  for(const [source,identity] of Object.entries(affiliations.identities)){
    assert.ok(people.has(identity.personId),`${source} → ${identity.personId}`);
    assert.ok(identity.sources.every(s=>secure(s.url)&&s.note),source);
  }
});

test('every snapshot is a complete source-ranked top five on the correct side of the 2700 draft cutoff',()=>{
  for(const n of nations){
    const players=n.players.map(id=>edition.get(id));
    assert.deepEqual(players.map(p=>p.rank),[1,2,3,4,5],n.id);
    assert.ok(players.every((p,i)=>!i||players[i-1].rawRating>=p.rawRating),n.id);
    assert.ok(players.every(p=>p.nation===n.id&&p.year>=1800),n.id);
    if(n.kind!=='country')continue;
    const top=players[0].rawRating;
    assert.equal(draftNations.has(n.id),top>=MINIMUM_TOP_RATING,`${n.id} top ${top}`);
  }
  for(const n of nations.filter(n=>n.kind==='country'))assert.ok(n.name&&n.name!==n.code,`${n.id} has a federation name`);
  assert.equal(catalogue.nations.filter(n=>n.kind==='legends').length,8);
  assert.ok(catalogue.players.filter(p=>p.offerKind==='legends').every(p=>p.federation===null&&p.estimated));
});

test('era-balanced game ratings follow the capped rank mapping from each source distribution',()=>{
  const reference=fide.snapshots.find(s=>s.year===2026).reference.top100Ratings;
  const distributions=new Map([...fide.snapshots,...historical.snapshots].map(s=>[s.year,s.reference.top100Ratings]));
  const legendLists=new Map(legends.map(list=>[list.sourceSha256,list.players.map(p=>p.sourceRating)]));
  let capped=0;
  for(const p of editions){
    assert.equal(p.rating,p.rawRating+p.eraAdjustment,p.id);
    assert.ok(Math.abs(p.eraAdjustment)<=ERA_ADJUSTMENT_CAP,p.id);
    const source=p.offerKind==='legends'?legendLists.get(p.source.sha256):distributions.get(p.year);
    assert.equal(p.rating,rankEquivalent(p.rawRating,source,reference),p.id);
    if(Math.abs(p.eraAdjustment)===ERA_ADJUSTMENT_CAP)capped++;
  }
  assert.ok(capped>0,'the cap binds for some early editions');
});

test('career profiles and biographies refer to catalogue people and cite every field',()=>{
  const traits=new Set(TRAITS.map(t=>t.id));
  assert.equal(new Set(CAREER_PROFILES.map(p=>p.personId)).size,CAREER_PROFILES.length);
  for(const p of CAREER_PROFILES){
    assert.ok(people.has(p.personId),p.personId);assert.ok(secure(p.source),p.personId);
    assert.ok(traits.has(p.trait),p.personId);assert.ok(p.reason.length>20,p.personId);
  }
  const fields=(value,path)=>Array.isArray(value)?value.flatMap((v,i)=>fields(v,`${path}[${i}]`)):
    value&&typeof value==='object'?('sources' in value?[[path,value]]:Object.entries(value).flatMap(([k,v])=>fields(v,`${path}.${k}`))):[];
  for(const [id,locales] of Object.entries(PLAYER_BIOS.players)){
    assert.ok(people.has(id),id);
    for(const [locale,bio] of Object.entries(locales)){
      for(const [key,value] of Object.entries(bio)){
        if(key==='portrait')continue;
        for(const item of Array.isArray(value)?value:[value])assert.ok(item&&typeof item==='object'&&'sources' in item,`${id}.${locale}.${key} is sourced`);
      }
      for(const [path,field] of fields(bio,id))
        if(!path.includes('.portrait'))assert.ok(field.sources.length&&field.sources.every(secure),path);
      const birth=bio.birthDate?.value,death=bio.deathDate?.value;
      if(birth&&death)assert.ok(birth<death,id);
      for(const p of people.get(id)){
        if(birth)assert.ok(p.source.date>birth,`${p.id} after birth`);
        if(death)assert.ok(p.source.date<=death,`${p.id} before death`);
      }
      if(bio.peakRating){
        const fideEditions=people.get(id).filter(p=>!p.estimated);
        assert.ok(fideEditions.every(p=>p.rawRating<=bio.peakRating.value),`${id} peak is not below a catalogue rating`);
        for(const p of fideEditions.filter(p=>p.source.date===bio.peakRating.date))assert.equal(p.rawRating,bio.peakRating.value,id);
      }
      for(const o of bio.olympiads??[]){
        if(birth)assert.ok(o.year>Number(birth.slice(0,4))+8,`${id} ${o.year}`);
        if(death)assert.ok(o.year<=Number(death.slice(0,4)),`${id} ${o.year}`);
      }
    }
  }
  for(const game of copy.playerRecords.notableGames)for(const side of [game.white,game.black])assert.ok(people.has(side.id),side.id);
});

test('separate people with the same name are reviewed, and Legends share national identities',()=>{
  const groups=sameNameGroups(),reviewed=new Map(audit.separate.map(g=>[g.name,[...g.personIds].sort()]));
  assert.equal(reviewed.size,audit.separate.length);
  assert.deepEqual([...groups.keys()].sort(),[...reviewed.keys()].sort(),'every same-name group is reviewed and every reviewed group exists');
  for(const [name,ids] of groups)assert.deepEqual(ids,reviewed.get(name),name);
  for(const list of people.values())
    if(list.some(p=>p.offerKind==='legends'))
      assert.equal(groups.get(normalized(list[0].name)),undefined,`${list[0].name} has one identity across Legends and national editions`);
});

test('no person appears twice in the all-time field, including under a reviewed separate identity',()=>{
  const reviewed=new Set(audit.separate.map(g=>g.name)),seen=new Map();
  for(const team of catalogue.opponents)for(const id of team.players){
    const p=edition.get(id),name=normalized(p.name);
    assert.ok(!seen.has(p.personId),`${p.personId} once in the field`);
    if(seen.has(`name:${name}`))assert.ok(reviewed.has(name),`${p.name} in ${seen.get(`name:${name}`)} and ${team.id}`);
    seen.set(p.personId,team.id);seen.set(`name:${name}`,team.id);
  }
});

test('two identically named entries in the 1998 Thai and Tajik lists retain their source slots', () => {
  // Each pair is printed in a single national list. Resolving the names by similarity would drop a board.
  for (const [nationId, pair] of [
    ['THA-1998', ['6200184', '6200192']],
    ['TJK-1998', ['14700069', '14700123']],
  ]) {
    const team = nations.find(n => n.id === nationId);
    const listed = team.players.map(id => edition.get(id));
    const sameName = listed.filter(p => pair.includes(p.fideId));
    assert.deepEqual(sameName.map(p => p.fideId).sort(), pair);
    assert.equal(new Set(sameName.map(p => p.personId)).size, 2);
    assert.equal(new Set(sameName.map(p => p.rank)).size, 2);
  }
});
