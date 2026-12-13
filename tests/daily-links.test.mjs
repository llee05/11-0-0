import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
import {configureCatalogue,initialState,dailyState,drawOffer,selectPlayer,quickSim,restoreSave} from '../dist/engine.js';
import {dailyLinkTarget,dailyLinkForGame,encodeDailyLink,decodeDailyLink,dailyLinkDecision} from '../dist/daily-links.js';
import {DIFFICULTIES} from '../dist/tournament-difficulties.js';
import {dailySeed} from '../dist/daily-challenge.js';
import {CAREER_KEY,emptyCareer,careerRecord,readCareer,writeCareer} from '../dist/career.js';
import {snapshotRun} from '../dist/run-history.js';
import {ui} from '../dist/app-state.js';
import {dailyTargetView,confirmDaily,openDailyLink,replayControls,tournamentStamp} from '../dist/app-replay.js';
import {share,shareDaily} from '../dist/app-actions.js';
import {copy} from '../dist/content.js';

const db = openDatabase(':memory:');
configureCatalogue(await readCatalogue(db));
db.close();
const targetFor = (date = '2026-12-11', difficulty = 'normal') =>
  dailyLinkTarget(date,difficulty,initialState().catalogueRelease);
const roundTrip = target => decodeDailyLink(encodeDailyLink('https://chess.test/repo/',target));

test('links round-trip every difficulty and retain root, static subpath and index.html URLs', () => {
  for (const difficulty of DIFFICULTIES) for (const path of ['/', '/11-0-0/', '/repo/index.html']) {
    const target = targetFor('2024-02-29',difficulty), before = structuredClone(target);
    const link = encodeDailyLink(`https://chess.test${path}?old=1#rules`,target);
    const url = new URL(link);
    assert.equal(url.pathname,path); assert.equal(url.search,'');
    assert.deepEqual(decodeDailyLink(link),target);
    assert.equal(url.hash.includes('rules='),true);
    assert.deepEqual(target,before);
  }
  assert.equal(decodeDailyLink('https://chess.test/repo/#rules'),null);
  assert.equal(decodeDailyLink('https://chess.test/repo/'),null);
});

test('malformed and ambiguous links cannot fall back to a different date or difficulty', () => {
  const link = encodeDailyLink('https://chess.test/',targetFor());
  for (const fragment of ['daily=1', 'daily=0', 'daily=01', 'daily=1000000'])
    assert.deepEqual(decodeDailyLink(`https://chess.test/#${fragment}`),{invalid:true});
  for (const [key,value] of [['date','2026-02-30'],['difficulty',''],['difficulty','expert'],
    ['catalogue',''],['rules','<script>'],['daily','1.0'],['field','x'.repeat(257)]]) {
    const url = new URL(link), params = new URLSearchParams(url.hash.slice(1));
    params.set(key,value); url.hash = params.toString();
    assert.deepEqual(decodeDailyLink(url),{invalid:true},key);
  }
  for (const suffix of ['&date=2026-12-12','&daily=2','&extra=value','&rules=another'])
    assert.deepEqual(decodeDailyLink(link+suffix),{invalid:true});
  for (const patch of [{difficulty:undefined},{date:'invalid'},{version:1000000}])
    assert.throws(() => encodeDailyLink('https://chess.test/',{...targetFor(),...patch}));
});

test('every challenge identity version must match, even when replacement is confirmed', () => {
  const game = dailyState(), before = structuredClone(game);
  for (const patch of [{catalogueRelease:'older'},{rulesVersion:'older'},
    {opponentPolicy:'historical-fields-1'},{version:2}]) {
    const target = roundTrip({...targetFor(),...patch});
    assert.equal(dailyLinkDecision(target,game,emptyCareer()).status,'mismatch');
    assert.equal(dailyLinkDecision(target,game,emptyCareer(),true).status,'mismatch');
  }
  assert.equal(dailyLinkDecision({invalid:true},game,emptyCareer(),true).status,'invalid');
  assert.deepEqual(game,before);
});

test('linked drafting preserves the exact daily seed, offers, traits, profiles and existing saves', () => {
  for (const difficulty of DIFFICULTIES) {
    const target = roundTrip(targetFor('2026-12-11',difficulty));
    let linked = dailyState(target.date,target.difficulty), direct = dailyState('2026-12-11',difficulty);
    const raw = JSON.stringify(direct);
    assert.equal(linked.challenge.seed,dailySeed(target.date,difficulty));
    assert.deepEqual(linked,direct);
    for (let slot = 0; slot < 5; slot++) {
      linked = drawOffer(restoreSave(JSON.parse(JSON.stringify(linked)))); direct = drawOffer(direct);
      assert.deepEqual(linked.offer,direct.offer);
      const id = linked.offer.players.find(id => selectPlayer(linked,id,slot) !== linked);
      linked = selectPlayer(linked,id,slot); direct = selectPlayer(direct,id,slot);
    }
    assert.deepEqual(linked,direct);
    assert.equal(JSON.stringify(restoreSave(JSON.parse(raw))),raw);
    assert.deepEqual(dailyLinkForGame(linked),target);
  }
  const ordinary = initialState(), raw = JSON.stringify(ordinary);
  assert.equal(dailyLinkForGame(ordinary),null);
  assert.equal(JSON.stringify(restoreSave(ordinary)),raw);
  const legacy = {...dailyState('2026-12-11','grandmaster'),recordCatalogueRelease:'original'};
  delete legacy.challenge.difficulty;
  assert.equal(dailyLinkForGame(legacy).difficulty,'grandmaster');
  assert.equal(dailyLinkForGame(legacy).catalogueRelease,'original');
});

test('linked replays keep the first stored result for each date and difficulty', () => {
  const map = new Map(), storage = {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};
  const target = roundTrip(targetFor()), completed = quickSim(dailyState(target.date,target.difficulty));
  const record = careerRecord(snapshotRun(completed,'2026-12-11T00:00:00Z'));
  writeCareer(storage,[record]);
  const saved = storage.getItem(CAREER_KEY), career = readCareer(storage);
  assert.equal(dailyLinkDecision(target,initialState(),career).recorded.id,record.id);
  writeCareer(storage,[{...record,id:'another-linked-replay'}]);
  assert.equal(storage.getItem(CAREER_KEY),saved);
  for (const other of [targetFor('2026-12-12'),targetFor('2026-12-11','master')])
    assert.equal(dailyLinkDecision(roundTrip(other),initialState(),career).recorded,undefined);
  // A link carries no result or ledger key; different URL/version representations
  // cannot establish a second result for the original date and difficulty.
  writeCareer(storage,[{...record,id:'different-release',completedAt:'2026-12-12T00:00:00Z'}]);
  assert.equal(storage.getItem(CAREER_KEY),saved);
});

function stubGlobal(t, key, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(() => {
    if (previous) Object.defineProperty(globalThis,key,previous);
    else delete globalThis[key];
  });
}
function markupHarness(t) {
  const nodes = new Map();
  stubGlobal(t,'document',{activeElement:null,querySelector(selector) {
    if (!nodes.has(selector)) nodes.set(selector,{innerHTML:'',textContent:'',open:false,
      classList:{toggle(){},add(){},remove(){}},focus(){},select(){},showModal(){this.open=true;}});
    return nodes.get(selector);
  }});
  ui.state = initialState(); ui.career = emptyCareer(); ui.dailyTarget = null; ui.dailyConfirmation = null;
  return () => nodes.get('#dialog-content').innerHTML;
}

test('entry previews without mutation; each kind of progress requires explicit replacement confirmation', t => {
  const html = markupHarness(t), target = roundTrip(targetFor());
  for (const game of [drawOffer(initialState()),dailyState(),
    {...initialState(),squad:['picked',null,null,null,null]},
    {...initialState(),phase:'tournament'},{...initialState(),phase:'results'}]) {
    ui.state = game; const before = structuredClone(game);
    dailyTargetView(target);
    assert.equal(confirmDaily(true),undefined,'a start event alone is not confirmation');
    assert.equal(confirmDaily(),undefined);
    assert.match(html(),/data-action="daily-start"/);
    assert.ok(html().includes(copy.replay.dailyLink.replace));
    assert.deepEqual(game,before);
    assert.deepEqual(confirmDaily(true),target);
    assert.equal(confirmDaily(true),undefined,'confirmation is consumed');
  }
  ui.state = initialState(); dailyTargetView(target);
  assert.deepEqual(confirmDaily(),target);
  ui.state = drawOffer(initialState()); dailyTargetView(target); confirmDaily();
  dailyTargetView(targetFor('2026-12-12'));
  assert.equal(confirmDaily(true),undefined,'opening another invitation discards confirmation');
  confirmDaily(); ui.state = drawOffer(initialState());
  assert.equal(confirmDaily(true),undefined,'a changed game discards confirmation');
});

test('invalid or mismatched entry explains the problem and never offers to start', t => {
  const html = markupHarness(t), before = structuredClone(ui.state);
  for (const target of [{invalid:true},...['catalogueRelease','rulesVersion','opponentPolicy'].map(key=>({...targetFor(),[key]:'older'})),{...targetFor(),version:2}]) {
    dailyTargetView(target);
    assert.doesNotMatch(html(),/data-action="daily-(?:start|confirm)"/);
    assert.ok(html().includes(target.invalid ? copy.replay.dailyLink.invalid : copy.replay.dailyLink.mismatch));
    assert.equal(confirmDaily(),undefined); assert.equal(confirmDaily(true),undefined);
    assert.deepEqual(ui.state,before);
  }
});

test('opening a fragment preserves active progress and consumes only the invitation URL', t => {
  const html = markupHarness(t), target = targetFor('2026-12-10','master');
  const href = encodeDailyLink('https://chess.test/repo/',target), replacements = [];
  stubGlobal(t,'location',{href,pathname:'/repo/',search:''});
  stubGlobal(t,'history',{state:{kept:1},replaceState:(...args)=>replacements.push(args)});
  const before = JSON.stringify(ui.state);
  openDailyLink();
  assert.ok(html().includes('2026-12-10')); assert.ok(html().includes('Master'));
  assert.equal(JSON.stringify(ui.state),before);
  assert.deepEqual(replacements,[[{kept:1},'','/repo/']]);
  assert.deepEqual(ui.dailyTarget,target);
});

test('challenge and result sharing use the exact active challenge with clipboard fallback', async t => {
  const html = markupHarness(t), values = [];
  stubGlobal(t,'location',{href:'https://chess.test/repo/?tracking=1#rules',origin:'https://chess.test',pathname:'/repo/'});
  stubGlobal(t,'navigator',{clipboard:{writeText:async value=>values.push(value)}});
  t.mock.timers.enable({apis:['setTimeout']});
  ui.state = quickSim(dailyState('2026-12-10','master'));
  const target = dailyLinkForGame(ui.state), before = JSON.stringify(ui.state);
  await shareDaily(); assert.deepEqual(decodeDailyLink(values.at(-1)),target);
  await share();
  assert.ok(values.at(-1).includes(copy.replay.dailyLabel(target.date,ui.state.challenge.seed)));
  assert.deepEqual(decodeDailyLink(values.at(-1).split(' ').at(-1)),target);
  assert.match(tournamentStamp(),/data-action="share-daily"/);
  ui.state = dailyState('2026-12-10','master');
  assert.match(replayControls(),/data-action="share-daily"/);
  ui.state = JSON.parse(before);
  navigator.clipboard.writeText = async () => {throw Error('Unavailable');};
  await shareDaily();
  assert.ok(html().includes(copy.replay.dailyLink.toCopy));
  assert.ok(html().includes('&amp;date=2026-12-10'));
  assert.equal(JSON.stringify(ui.state),before);
});
